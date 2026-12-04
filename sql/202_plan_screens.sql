-- ============================================================================
-- Wivo - migration 202: a treatment plan on a second screen, by QR code
-- Run this ON ITS OWN, in a separate query, AFTER 201.
-- Then, as a SEPARATE query:  notify pgrst, 'reload schema';
-- ============================================================================
--
-- Test finding T2 (Kevin, 2026-12-04): in Present mode, "Show on a tablet or
-- phone" shows a QR code that opens this plan's presentation on that
-- device. The patient there may compare the options and choose one, nothing
-- else. The doctor's changes show there at once; the patient's choice shows
-- on the PC. Kiosk mode stays for the same device.
--
-- 1. plan_screens: one row per QR code. The token itself is never stored:
--    only its SHA-256. One plan, 2 hours, revocable (revoked_at), the
--    number of opens. state is what the device shows (the options as the
--    patient reads them, the maps and the smile pictures, the plan's
--    language): built by the PC from what Present mode shows, no patient
--    name, no other patient data. rev counts the PC's pushes, so the device
--    fetches the state only when it changed. chosen_option_id is the
--    device's choice; the PC makes it the plan's choice as the signed-in
--    person (treatment_plans is never written from the device).
--    Readable by the clinic's members who may read plans; written only
--    through the functions below. In the realtime publication, so the PC
--    hears the choice at once.
-- 2. start_plan_screen(plan, state): a new code for a draft or presented
--    plan of this clinic, by someone who may write plans; any other live
--    code of the plan is revoked. Returns the token once.
-- 3. push_plan_screen(screen, state): the doctor's change; rev + 1.
-- 4. stop_plan_screen(screen): revoked now (leaving Present mode does it).
-- 5. plan_screen_read(hash, since, open, agent) and
--    plan_screen_choose(hash, option): for the Edge Function plan-screen
--    ONLY (service role): nobody signed in or anonymous may call them. A
--    code that is unknown, revoked or past its 2 hours answers 'gone'.
--    Every open is audited (plan_screen: open, the device's browser name,
--    shortened), as are start, stop and choose.
-- 6. audit_log: the action plan_screen.
--
-- New table: org_id, RLS, leak test, ensure_mfa_policies(). New functions:
-- lock_anon_functions(). ASCII only.
-- Tests: sql/test/planScreens.test.ts. Read-only check:
-- sql/maintenance/check-plan-screens.sql.
-- ============================================================================

set lock_timeout = '10s';

-- -- 6. The action ------------------------------------------------------------------

alter table public.audit_log drop constraint if exists audit_log_action_valid;
alter table public.audit_log add constraint audit_log_action_valid
  check (action in ('view', 'download', 'upload', 'share', 'unshare', 'stage_move',
                    'partnership', 'export', 'question', 'delete', 'restore', 'stock_override',
                    'mfa_added', 'mfa_removed', 'mfa_reset', 'account_deleted',
                    'create', 'edit', 'permission', 'file_deleted', 'update',
                    'stage_start', 'stage_edit', 'password_set', 'purge', 'cancel', 'credit',
                    'stage_done', 'step_pay_edit', 'convert_step', 'link_jobs',
                    'setup', 'claim',
                    'plan_present', 'plan_version', 'plan_cancel', 'plan_accept',
                    'pay_rate', 'plan_schedule', 'pin_unlock', 'plan_discount_over',
                    'plan_screen'));

-- -- 1. The table -------------------------------------------------------------------

create table if not exists public.plan_screens (
  id                uuid primary key default gen_random_uuid(),
  org_id            uuid not null references public.clinics(id) on delete cascade,
  plan_id           uuid not null references public.treatment_plans(id) on delete cascade,
  token_hash        text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  state             jsonb not null default '{}'::jsonb,
  rev               int not null default 1 check (rev >= 1),
  chosen_option_id  uuid,
  chosen_at         timestamptz,
  opens             int not null default 0 check (opens >= 0),
  last_open_at      timestamptz,
  created_by        uuid references public.profiles(id) on delete set null default auth.uid(),
  created_at        timestamptz not null default now(),
  expires_at        timestamptz not null default now() + interval '2 hours',
  revoked_at        timestamptz
);
create index if not exists plan_screens_plan_idx on public.plan_screens (org_id, plan_id);

alter table public.plan_screens enable row level security;
revoke all on public.plan_screens from public, anon, authenticated;
grant select on public.plan_screens to authenticated;

drop policy if exists "plan_screens_select" on public.plan_screens;
create policy "plan_screens_select" on public.plan_screens for select
  using (org_id = public.my_org_id() and public.has_perm_or_admin('treatment_plans.read'));
-- No insert / update / delete policy: only the functions below write.

do $$
begin
  if not exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    create publication supabase_realtime;
  end if;
  if not exists (select 1 from pg_publication_tables
                  where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'plan_screens') then
    alter publication supabase_realtime add table public.plan_screens;
  end if;
end $$;

-- The largest state a PC may send (the smile pictures are small PNGs).
create or replace function public.plan_screen_state_ok(p_state jsonb)
returns boolean
language sql
immutable
set search_path = public
as $$
  select p_state is not null and jsonb_typeof(p_state) = 'object' and octet_length(p_state::text) <= 3000000
$$;
revoke execute on function public.plan_screen_state_ok(jsonb) from public, anon, authenticated;

-- -- 2. A new code --------------------------------------------------------------------

create or replace function public.start_plan_screen(p_plan uuid, p_state jsonb)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  v_org    uuid := public.my_org_id();
  v_plan   public.treatment_plans;
  v_token  text;
  v_row    public.plan_screens;
begin
  if auth.uid() is null or v_org is null then
    raise exception 'Not signed in to a clinic' using errcode = '42501';
  end if;
  if not public.has_mfa() then
    raise exception 'Sign in with your second factor first' using errcode = '42501', hint = 'mfa_required';
  end if;
  if not public.has_perm_or_admin('treatment_plans.write') then
    raise exception 'No such treatment plan' using errcode = '42501';
  end if;
  select * into v_plan from public.treatment_plans where id = p_plan;
  if v_plan.id is null or v_plan.org_id is distinct from v_org then
    raise exception 'No such treatment plan' using errcode = '42501';
  end if;
  if v_plan.status not in ('draft', 'presented') then
    raise exception 'Only a plan being presented is shown on a second screen' using errcode = '22023';
  end if;
  if not public.plan_screen_state_ok(p_state) then
    raise exception 'The screen''s content is not valid' using errcode = '22023';
  end if;

  update public.plan_screens set revoked_at = now()
   where plan_id = p_plan and revoked_at is null and expires_at > now();

  -- 244 random bits, as 64 hex characters; only the hash is kept.
  v_token := replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');
  insert into public.plan_screens (org_id, plan_id, token_hash, state)
  values (v_org, p_plan, encode(sha256(convert_to(v_token, 'UTF8')), 'hex'), p_state)
  returning * into v_row;

  perform public.audit(v_org, 'plan_screen', 'treatment_plan:' || p_plan::text,
    jsonb_build_object('event', 'start', 'screen', v_row.id, 'expires', v_row.expires_at));
  return jsonb_build_object('id', v_row.id, 'token', v_token, 'expires_at', v_row.expires_at);
end;
$$;
revoke execute on function public.start_plan_screen(uuid, jsonb) from public, anon;
grant execute on function public.start_plan_screen(uuid, jsonb) to authenticated;

-- -- 3. The doctor's change -------------------------------------------------------------

create or replace function public.push_plan_screen(p_screen uuid, p_state jsonb)
returns int
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  v_org  uuid := public.my_org_id();
  v_rev  int;
begin
  if auth.uid() is null or v_org is null then
    raise exception 'Not signed in to a clinic' using errcode = '42501';
  end if;
  if not public.has_mfa() then
    raise exception 'Sign in with your second factor first' using errcode = '42501', hint = 'mfa_required';
  end if;
  if not public.has_perm_or_admin('treatment_plans.write') then
    raise exception 'No such screen' using errcode = '42501';
  end if;
  if not public.plan_screen_state_ok(p_state) then
    raise exception 'The screen''s content is not valid' using errcode = '22023';
  end if;
  update public.plan_screens set state = p_state, rev = rev + 1
   where id = p_screen and org_id = v_org and revoked_at is null and expires_at > now()
  returning rev into v_rev;
  if v_rev is null then
    raise exception 'The screen has ended' using errcode = '22023', hint = 'screen_gone';
  end if;
  return v_rev;
end;
$$;
revoke execute on function public.push_plan_screen(uuid, jsonb) from public, anon;
grant execute on function public.push_plan_screen(uuid, jsonb) to authenticated;

-- -- 4. Ended ----------------------------------------------------------------------------

create or replace function public.stop_plan_screen(p_screen uuid)
returns void
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  v_org  uuid := public.my_org_id();
  v_row  public.plan_screens;
begin
  if auth.uid() is null or v_org is null then
    raise exception 'Not signed in to a clinic' using errcode = '42501';
  end if;
  if not public.has_mfa() then
    raise exception 'Sign in with your second factor first' using errcode = '42501', hint = 'mfa_required';
  end if;
  if not public.has_perm_or_admin('treatment_plans.write') then
    raise exception 'No such screen' using errcode = '42501';
  end if;
  update public.plan_screens set revoked_at = now()
   where id = p_screen and org_id = v_org and revoked_at is null
  returning * into v_row;
  if v_row.id is not null then
    perform public.audit(v_org, 'plan_screen', 'treatment_plan:' || v_row.plan_id::text,
      jsonb_build_object('event', 'stop', 'screen', v_row.id, 'opens', v_row.opens));
  end if;
end;
$$;
revoke execute on function public.stop_plan_screen(uuid) from public, anon;
grant execute on function public.stop_plan_screen(uuid) to authenticated;

-- -- 5. The device, through the Edge Function only -------------------------------------

create or replace function public.plan_screen_read(p_hash text, p_since int, p_open boolean, p_agent text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  v_row  public.plan_screens;
begin
  if coalesce(p_hash, '') !~ '^[0-9a-f]{64}$' then
    return jsonb_build_object('status', 'gone');
  end if;
  select * into v_row from public.plan_screens
   where token_hash = p_hash and revoked_at is null and expires_at > now();
  if v_row.id is null then
    return jsonb_build_object('status', 'gone');
  end if;
  if coalesce(p_open, false) then
    update public.plan_screens set opens = opens + 1, last_open_at = now() where id = v_row.id;
    perform public.audit(v_row.org_id, 'plan_screen', 'treatment_plan:' || v_row.plan_id::text,
      jsonb_build_object('event', 'open', 'screen', v_row.id,
        'agent', left(regexp_replace(coalesce(p_agent, ''), '[^ -~]', '', 'g'), 120)));
  end if;
  return jsonb_strip_nulls(jsonb_build_object(
    'status', 'ok',
    'rev', v_row.rev,
    'expires_at', v_row.expires_at,
    'chosen', v_row.chosen_option_id,
    'state', case when p_since is distinct from v_row.rev then v_row.state end));
end;
$$;
revoke execute on function public.plan_screen_read(text, int, boolean, text) from public, anon, authenticated;
grant execute on function public.plan_screen_read(text, int, boolean, text) to service_role;

create or replace function public.plan_screen_choose(p_hash text, p_option uuid)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  v_row  public.plan_screens;
begin
  if coalesce(p_hash, '') !~ '^[0-9a-f]{64}$' then
    return jsonb_build_object('status', 'gone');
  end if;
  select * into v_row from public.plan_screens
   where token_hash = p_hash and revoked_at is null and expires_at > now()
   for update;
  if v_row.id is null then
    return jsonb_build_object('status', 'gone');
  end if;
  if p_option is null or not exists (select 1 from public.treatment_plan_options o
                                      where o.id = p_option and o.plan_id = v_row.plan_id) then
    return jsonb_build_object('status', 'bad');
  end if;
  if not exists (select 1 from public.treatment_plans t where t.id = v_row.plan_id and t.status in ('draft', 'presented')) then
    return jsonb_build_object('status', 'gone');
  end if;
  update public.plan_screens set chosen_option_id = p_option, chosen_at = now() where id = v_row.id;
  perform public.audit(v_row.org_id, 'plan_screen', 'treatment_plan:' || v_row.plan_id::text,
    jsonb_build_object('event', 'choose', 'screen', v_row.id, 'option', p_option));
  return jsonb_build_object('status', 'ok', 'chosen', p_option);
end;
$$;
revoke execute on function public.plan_screen_choose(text, uuid) from public, anon, authenticated;
grant execute on function public.plan_screen_choose(text, uuid) to service_role;

select public.ensure_mfa_policies();
select public.lock_anon_functions();
