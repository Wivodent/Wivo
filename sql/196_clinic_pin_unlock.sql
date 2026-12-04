-- ============================================================================
-- Wivo - migration 196: any colleague who may write plans unlocks with their PIN
-- Run this ON ITS OWN, in a separate query, AFTER 195.
-- Then, as a SEPARATE query:  notify pgrst, 'reload schema';
-- ============================================================================
--
-- Kevin's decision on docs/OPEN-QUESTIONS.md 41 (2026-12-04): the kiosk
-- ("Hand the tablet to the patient", sql/192) is unlocked by ANY member of
-- the clinic who may write treatment plans, with their own 4-digit PIN, not
-- only by the person whose session the tablet is. Every unlock goes in the
-- audit log with that person's name. The same check unlocks the Accept
-- screen after it was idle (test finding T9): one function, the reason
-- named.
--
-- 1. pin_unlock_tries: the wrong tries counted per signed-in session's
--    person (the device that is asked), so the clinic's PINs cannot be
--    tried from one tablet: five wrong in a row lock it for 5 minutes.
--    Nobody reads the table: no grant, RLS on, no policy for anyone.
-- 2. may_write_plans_as(person, clinic): internal; whether that member is
--    an owner, an admin, or holds treatment_plans.write (has_perm's rule,
--    for another person). Never a patient-role login.
-- 3. check_clinic_pin(pin, plan, why, person): whose PIN it is, among the
--    clinic's members who may write plans. The session's own person first;
--    one other match is that person; two people with the same PIN answer
--    'choose' with only those people's names, and the app asks again with
--    the chosen person (p_person). A right PIN resets the count and is
--    audited as pin_unlock (why, person, name); a wrong one counts.
--    why: 'kiosk' (leaving kiosk mode) or 'accept' (the idle Accept
--    screen). A plan named must be this clinic's.
-- 4. log_password_unlock(plan, why): the account password fallback is
--    checked by the app against the sign-in service (sql/192's note); this
--    only writes its audit entry, for the signed-in person.
-- 5. audit_log: the action pin_unlock.
--
-- check_my_pin (sql/192) stays for builds before this one. Nothing else
-- changes: a PIN opens no other screen and no second factor.
--
-- New table: org_id, RLS, ensure_mfa_policies(). New functions:
-- lock_anon_functions(). ASCII only.
-- Tests: sql/test/clinicPinUnlock.test.ts. Read-only check:
-- sql/maintenance/check-clinic-pin-unlock.sql.
-- ============================================================================

set lock_timeout = '10s';

-- -- 5. The action ------------------------------------------------------------------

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
                    'pay_rate', 'plan_schedule', 'pin_unlock'));

-- -- 1. The tries ------------------------------------------------------------------

create table if not exists public.pin_unlock_tries (
  user_id       uuid primary key references public.profiles(id) on delete cascade,
  org_id        uuid not null references public.clinics(id) on delete cascade,
  failed        int not null default 0 check (failed >= 0),
  locked_until  timestamptz,
  updated_at    timestamptz not null default now()
);

alter table public.pin_unlock_tries enable row level security;
revoke all on public.pin_unlock_tries from public, anon, authenticated;

-- -- 2. Who may write plans ---------------------------------------------------------

create or replace function public.may_write_plans_as(p_user uuid, p_org uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles p
     where p.id = p_user and p.clinic_id = p_org
       and p.role is distinct from 'patient'
       and (p.role = 'owner' or p.org_role in ('owner', 'admin')
            or exists (select 1 from public.worker_permissions w
                        where w.profile_id = p_user and w.clinic_id = p_org
                          and w.permission = 'treatment_plans.write' and w.granted)))
$$;
revoke execute on function public.may_write_plans_as(uuid, uuid) from public, anon, authenticated;

-- -- 3. The check -------------------------------------------------------------------

create or replace function public.check_clinic_pin(p_pin text, p_plan uuid, p_why text, p_person uuid default null)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  v_me     uuid := auth.uid();
  v_org    uuid := public.my_org_id();
  v_try    public.pin_unlock_tries;
  v_match  uuid[];
  v_who    uuid;
  v_name   text;
begin
  if v_me is null or v_org is null then
    raise exception 'Not signed in to a clinic' using errcode = '42501';
  end if;
  if not public.has_mfa() then
    raise exception 'The second factor is required' using errcode = '42501', hint = 'mfa_required';
  end if;
  if p_why is null or p_why not in ('kiosk', 'accept') then
    raise exception 'Unlock is for kiosk mode or the accept screen' using errcode = '22023';
  end if;
  if p_plan is not null and not exists (select 1 from public.treatment_plans t where t.id = p_plan and t.org_id = v_org) then
    raise exception 'No such treatment plan' using errcode = '42501';
  end if;

  insert into public.pin_unlock_tries (user_id, org_id) values (v_me, v_org)
  on conflict (user_id) do update set org_id = excluded.org_id;
  select * into v_try from public.pin_unlock_tries where user_id = v_me for update;
  if v_try.locked_until is not null and v_try.locked_until > now() then
    return jsonb_build_object('ok', false, 'reason', 'locked', 'until', v_try.locked_until);
  end if;

  if coalesce(p_pin, '') ~ '^[0-9]{4}$' then
    select array_agg(s.user_id order by (s.user_id = v_me) desc, s.user_id) into v_match
      from public.staff_pins s
     where s.org_id = v_org
       and (p_person is null or s.user_id = p_person)
       and public.staff_pin_hash(s.salt, s.user_id, p_pin) = s.pin_hash
       and public.may_write_plans_as(s.user_id, v_org);
  end if;

  if coalesce(cardinality(v_match), 0) = 0 then
    if v_try.failed + 1 >= 5 then
      update public.pin_unlock_tries set failed = 0, locked_until = now() + interval '5 minutes', updated_at = now()
       where user_id = v_me;
      return jsonb_build_object('ok', false, 'reason', 'locked', 'until', now() + interval '5 minutes');
    end if;
    update public.pin_unlock_tries set failed = v_try.failed + 1, updated_at = now() where user_id = v_me;
    return jsonb_build_object('ok', false, 'reason', 'wrong', 'left', 5 - (v_try.failed + 1));
  end if;

  update public.pin_unlock_tries set failed = 0, locked_until = null, updated_at = now() where user_id = v_me;

  if v_me = any(v_match) then
    v_who := v_me;
  elsif cardinality(v_match) = 1 then
    v_who := v_match[1];
  else
    -- Two colleagues with the same PIN: only their names, to pick from.
    return jsonb_build_object('ok', false, 'reason', 'choose', 'people', (
      select jsonb_agg(jsonb_build_object('id', p.id, 'name', coalesce(nullif(btrim(p.full_name), ''), '?')) order by p.full_name)
        from public.profiles p where p.id = any(v_match)));
  end if;

  select coalesce(nullif(btrim(p.full_name), ''), '?') into v_name from public.profiles p where p.id = v_who;
  perform public.audit(v_org, 'pin_unlock',
    case when p_plan is null then 'profile:' || v_who::text else 'treatment_plan:' || p_plan::text end,
    jsonb_build_object('why', p_why, 'method', 'pin', 'person', v_who, 'person_name', v_name));
  return jsonb_build_object('ok', true, 'person', v_who, 'name', v_name);
end;
$$;
revoke execute on function public.check_clinic_pin(text, uuid, text, uuid) from public, anon;
grant execute on function public.check_clinic_pin(text, uuid, text, uuid) to authenticated;

-- -- 4. The password fallback's audit entry -------------------------------------------

create or replace function public.log_password_unlock(p_plan uuid, p_why text)
returns void
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  v_me   uuid := auth.uid();
  v_org  uuid := public.my_org_id();
  v_name text;
begin
  if v_me is null or v_org is null then
    raise exception 'Not signed in to a clinic' using errcode = '42501';
  end if;
  if not public.has_mfa() then
    raise exception 'The second factor is required' using errcode = '42501', hint = 'mfa_required';
  end if;
  if p_why is null or p_why not in ('kiosk', 'accept') then
    raise exception 'Unlock is for kiosk mode or the accept screen' using errcode = '22023';
  end if;
  if p_plan is not null and not exists (select 1 from public.treatment_plans t where t.id = p_plan and t.org_id = v_org) then
    raise exception 'No such treatment plan' using errcode = '42501';
  end if;
  select coalesce(nullif(btrim(p.full_name), ''), '?') into v_name from public.profiles p where p.id = v_me;
  perform public.audit(v_org, 'pin_unlock',
    case when p_plan is null then 'profile:' || v_me::text else 'treatment_plan:' || p_plan::text end,
    jsonb_build_object('why', p_why, 'method', 'password', 'person', v_me, 'person_name', v_name));
end;
$$;
revoke execute on function public.log_password_unlock(uuid, text) from public, anon;
grant execute on function public.log_password_unlock(uuid, text) to authenticated;

select public.ensure_mfa_policies();
select public.lock_anon_functions();
