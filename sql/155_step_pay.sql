-- ============================================================================
-- Wivo — migration 155: work steps are paid from the clinic's table
-- Run AFTER sql/154. Then, as a SEPARATE query:  notify pgrst, 'reload schema';
-- ============================================================================
--
-- docs/WORK-STEPS-PLAN.md (Kevin, 2026-11-29), release 2.3.2.
--
-- A lab pays per production step (design, milling, layering, glazing …), each
-- step on its own price list, and different work types run different steps.
-- Wivo already has the steps (sql/122–124: the step library, workflows, a
-- job's own steps). What this adds is the money:
--
--   step_rate         the clinic's table: steps × work types (work_type null =
--                     the step's default), each an amount per tooth / per job
--                     (implant and item are accepted for later). profile_id
--                     set = one person's exception to the table.
--   step_pay_setting  per step: pay again when it is done again after the job
--                     went back to it (a redo). Off by default.
--   job_stage         + step_pay: a clinic rate existed for this step and one
--                     of the job's work types (or the step's default) WHEN
--                     THE STAGE WAS MADE. Stages made before this migration
--                     stay false, so a job half way through never starts
--                     paying by step.
--                     + work_item_ids: the work items the step covers; null =
--                     all of them (every job until 2.3.3).
--   job_step_pay      a pay line, made when a step-paid step is marked done,
--                     with the rate fixed at that moment. Written only by the
--                     functions below; frozen once a payout holds it
--                     (worker_payout_lines.line_key = 'step:' || id).
--
-- ADDITIVE, NEVER SUPPRESSING (docs/WORK-STEPS-PLAN.md §1.1). Worker rules
-- (worker_rates) pay exactly as before; a step line is added on top. Where a
-- person's own rule and a step rate would both pay for one job, the app says
-- so (Pay rates, and on the payout line). With no step rate in the clinic,
-- nothing here makes a single row, which is the proof that existing totals do
-- not change.
--
-- Who a step pays: its people (job_stage_person, split equally in cents, the
-- leftover cents one each to the first ids) → else whoever pressed "Started"
-- → else whoever marked it done. Each is priced by their own exception or the
-- table, times their rush factor (profiles.kiirtoo_kordaja) on a rush job.
-- A skipped step pays nothing.
--
-- "Mark step done" (mark_job_stage_done): the step's doer marks it done
-- without moving the job. A later forward move keeps that mark; before this,
-- the move always re-stamped done_by with whoever moved the job, which under
-- the stage rule (sql/123 §5) can be the NEXT step's person pulling it.
--
-- Convert to step (convert_work_type_to_step): a work type that is really a
-- step (Dentiks: "Ceramic Glazing") becomes a library step in one go — the
-- type archived, its people's rules copied into step rates, its customer price
-- an option on the chosen work types, the step added to the chosen workflows.
--
-- Tests: sql/test/stepPay.test.ts.
-- ============================================================================

set lock_timeout = '10s';

-- ── 1. The clinic's table and one person's exceptions ───────────────────────

create table if not exists public.step_rate (
  id          uuid primary key default gen_random_uuid(),
  org_id      uuid not null references public.clinics(id) on delete cascade,
  stage_key   text not null,
  work_type   text,
  profile_id  uuid references public.profiles(id) on delete cascade,
  unit        text not null default 'tooth',
  amount      numeric(10,2) not null,
  created_by  uuid references public.profiles(id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  constraint step_rate_unit_valid check (unit in ('tooth', 'job', 'implant', 'item')),
  constraint step_rate_amount_valid check (amount >= 0 and amount <= 100000),
  constraint step_rate_stage_valid check (length(btrim(stage_key)) between 1 and 80),
  constraint step_rate_work_type_valid check (work_type is null or length(btrim(work_type)) between 1 and 200)
);
-- One cell per step, work type (or default) and person (or the clinic).
create unique index if not exists step_rate_once on public.step_rate (
  org_id, stage_key, lower(btrim(coalesce(work_type, ''))),
  coalesce(profile_id, '00000000-0000-0000-0000-000000000000'::uuid));

alter table public.step_rate enable row level security;
drop policy if exists "step_rate_select" on public.step_rate;
create policy "step_rate_select" on public.step_rate for select to authenticated
  using (org_id = public.my_clinic_id() and (public.can_manage_payroll() or profile_id = auth.uid()));
drop policy if exists "step_rate_manage" on public.step_rate;
create policy "step_rate_manage" on public.step_rate for all to authenticated
  using (org_id = public.my_clinic_id() and public.can_manage_payroll())
  with check (org_id = public.my_clinic_id() and public.can_manage_payroll()
              and (profile_id is null or public.is_clinic_member(org_id, profile_id)));
revoke all on public.step_rate from public, anon, authenticated;
grant select, insert, update, delete on public.step_rate to authenticated;

create table if not exists public.step_pay_setting (
  org_id       uuid not null references public.clinics(id) on delete cascade,
  stage_key    text not null,
  pay_on_redo  boolean not null default false,
  updated_at   timestamptz not null default now(),
  primary key (org_id, stage_key),
  constraint step_pay_setting_stage_valid check (length(btrim(stage_key)) between 1 and 80)
);
alter table public.step_pay_setting enable row level security;
drop policy if exists "step_pay_setting_select" on public.step_pay_setting;
create policy "step_pay_setting_select" on public.step_pay_setting for select to authenticated
  using (org_id = public.my_clinic_id() and public.can_manage_payroll());
drop policy if exists "step_pay_setting_manage" on public.step_pay_setting;
create policy "step_pay_setting_manage" on public.step_pay_setting for all to authenticated
  using (org_id = public.my_clinic_id() and public.can_manage_payroll())
  with check (org_id = public.my_clinic_id() and public.can_manage_payroll());
revoke all on public.step_pay_setting from public, anon, authenticated;
grant select, insert, update, delete on public.step_pay_setting to authenticated;

-- ── 2. A job's step: paid by step, and which items it covers ────────────────

alter table public.job_stage
  add column if not exists step_pay boolean not null default false,
  add column if not exists work_item_ids text[];

-- ── 3. Pay lines ────────────────────────────────────────────────────────────

create table if not exists public.job_step_pay (
  id               uuid primary key default gen_random_uuid(),
  org_id           uuid not null references public.clinics(id) on delete cascade,
  -- SET NULL, never CASCADE: deleting a job must not quietly take back pay
  -- (the same rule as worker_payout_lines.job_id, sql/022).
  job_id           uuid references public.jobs(id) on delete set null,
  job_stage_id     uuid references public.job_stage(id) on delete set null,
  stage_key        text not null,
  profile_id       uuid not null references public.profiles(id) on delete cascade,
  round            int not null default 1,
  unit             text not null,
  qty              numeric(10,2) not null default 1,
  rate             numeric(12,2) not null default 0,
  amount           numeric(12,2) not null,
  rush             numeric(5,2) not null default 1,
  detail           jsonb not null default '{}'::jsonb,
  earned_on        date not null,
  source           text not null default 'auto',
  reason           text,
  voided_at        timestamptz,
  voided_by        uuid references public.profiles(id) on delete set null,
  void_reason      text,
  reassigned_from  uuid references public.profiles(id) on delete set null,
  reassigned_by    uuid references public.profiles(id) on delete set null,
  created_at       timestamptz not null default now(),
  created_by       uuid references public.profiles(id) on delete set null,
  constraint job_step_pay_unit_valid check (unit in ('tooth', 'job', 'implant', 'item', 'mixed')),
  constraint job_step_pay_source_valid check (source in ('auto', 'manual')),
  constraint job_step_pay_amount_valid check (amount >= 0 and amount <= 1000000),
  constraint job_step_pay_round_valid check (round >= 0),
  constraint job_step_pay_reason_valid check (reason is null or length(reason) <= 500),
  constraint job_step_pay_void_reason_valid check (void_reason is null or length(void_reason) <= 500),
  constraint job_step_pay_void_has_reason check (voided_at is null or void_reason is not null),
  constraint job_step_pay_manual_has_reason check (source = 'auto' or reason is not null)
);
-- One automatic line per step, person and round: a redo never pays twice by itself.
create unique index if not exists job_step_pay_once on public.job_step_pay (job_stage_id, profile_id, round)
  where voided_at is null and source = 'auto';
create index if not exists job_step_pay_profile_idx on public.job_step_pay (profile_id, earned_on desc);
create index if not exists job_step_pay_job_idx on public.job_step_pay (job_id);

alter table public.job_step_pay enable row level security;
-- What someone is paid is their own business and the payroll manager's (sql/027).
drop policy if exists "job_step_pay_select" on public.job_step_pay;
create policy "job_step_pay_select" on public.job_step_pay for select to authenticated
  using (org_id = public.my_clinic_id() and (profile_id = auth.uid() or public.can_manage_payroll()));
revoke all on public.job_step_pay from public, anon, authenticated;
grant select on public.job_step_pay to authenticated;

-- The audit log's actions (last set in sql/149), plus this migration's three:
-- a step marked done, a step pay line changed by hand, a work type converted.
alter table public.audit_log drop constraint if exists audit_log_action_valid;
alter table public.audit_log add constraint audit_log_action_valid
  check (action in ('view', 'download', 'upload', 'share', 'unshare', 'stage_move',
                    'partnership', 'export', 'question', 'delete', 'restore', 'stock_override',
                    'mfa_added', 'mfa_removed', 'mfa_reset', 'account_deleted',
                    'create', 'edit', 'permission', 'file_deleted', 'update',
                    'stage_start', 'stage_edit', 'password_set', 'purge', 'cancel', 'credit',
                    'stage_done', 'step_pay_edit', 'convert_step'));

-- ── 4. Helpers ──────────────────────────────────────────────────────────────

/**
 * The job's work items as jsonb objects. A job written before work items
 * existed yields one, from its legacy too / hambad, as lib/earnings does.
 */
create or replace function public.job_items(p_job uuid)
returns setof jsonb
language sql
stable
security definer
set search_path = public
as $$
  select i
    from public.jobs j,
         jsonb_array_elements(
           case when jsonb_typeof(j.work_items) = 'array' and jsonb_array_length(j.work_items) > 0
                then j.work_items
                else jsonb_build_array(jsonb_build_object('id', 'legacy', 'too', coalesce(j.too, ''), 'hambad', coalesce(j.hambad, '')))
           end) i
   where j.id = p_job
$$;
revoke execute on function public.job_items(uuid) from public, anon, authenticated;

/** The distinct work type names on a job (trimmed, empty ones left out). */
create or replace function public.job_work_types(p_job uuid)
returns text[]
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(array_agg(distinct btrim(i->>'too')) filter (where coalesce(btrim(i->>'too'), '') <> ''), '{}')
    from public.job_items(p_job) i
$$;
revoke execute on function public.job_work_types(uuid) from public, anon, authenticated;

/** The number of non-empty entries in a comma list of teeth ("13,12,11" → 3). */
create or replace function public.tooth_count(p_list text)
returns int
language sql
immutable
set search_path = public
as $$
  select count(*)::int from unnest(string_to_array(coalesce(p_list, ''), ',')) t where btrim(t) <> ''
$$;

/**
 * The rate for one step, work type and person, in this order: the person's
 * exception for the work type, the person's exception for the step, the
 * clinic's rate for the work type, the clinic's default for the step.
 * shared/workflow/stepPay.ts `stepRateFor` is the same order.
 */
create or replace function public.step_rate_for(p_org uuid, p_stage text, p_type text, p_profile uuid)
returns table (unit text, amount numeric, source text)
language sql
stable
security definer
set search_path = public
as $$
  select r.unit, r.amount,
         case when r.profile_id is not null and r.work_type is not null then 'person_type'
              when r.profile_id is not null then 'person'
              when r.work_type is not null then 'clinic_type'
              else 'clinic' end
    from public.step_rate r
   where r.org_id = p_org and r.stage_key = p_stage
     and (r.work_type is null or lower(btrim(r.work_type)) = lower(btrim(coalesce(p_type, ''))))
     and (r.profile_id is null or r.profile_id = p_profile)
   order by (r.profile_id is not null) desc, (r.work_type is not null) desc
   limit 1
$$;
revoke execute on function public.step_rate_for(uuid, text, text, uuid) from public, anon, authenticated;

/** Does the clinic's table pay this step for one of these work types (or by default)? */
create or replace function public.stage_has_clinic_rate(p_org uuid, p_stage text, p_types text[])
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.step_rate r
     where r.org_id = p_org and r.stage_key = p_stage and r.profile_id is null
       and (r.work_type is null
            or lower(btrim(r.work_type)) = any (select lower(btrim(x)) from unnest(coalesce(p_types, '{}')) x)))
$$;
revoke execute on function public.stage_has_clinic_rate(uuid, text, text[]) from public, anon, authenticated;

-- ── 5. The snapshot: a new job stage is step-paid if the table pays it ──────

create or replace function public.job_stage_step_pay_snapshot()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  -- Always computed, never taken from the insert: the table decides.
  new.step_pay := public.stage_has_clinic_rate(new.org_id, new.stage_key, public.job_work_types(new.job_id));
  return new;
end;
$$;
revoke execute on function public.job_stage_step_pay_snapshot() from public, anon, authenticated;

drop trigger if exists job_stage_step_pay on public.job_stage;
create trigger job_stage_step_pay before insert on public.job_stage
  for each row execute function public.job_stage_step_pay_snapshot();

-- ── 6. The amount for one person on one step ────────────────────────────────

/**
 * What one step of a job pays one person, before the split and the rush:
 * per covered item, that person's rate (exception or table) times the item's
 * teeth, implants or 1; a per-job rate is paid once for the step (the highest
 * among the covered items). Returns the line's unit, qty, rate, amount and the
 * per-item breakdown. shared/workflow/stepPay.ts `stepAmount` is the twin.
 */
create or replace function public.step_pay_amount(p_stage uuid, p_profile uuid)
returns table (unit text, qty numeric, rate numeric, amount numeric, detail jsonb)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  s        public.job_stage;
  it       jsonb;
  r        record;
  v_q      numeric;
  v_items  jsonb := '[]'::jsonb;
  v_units  text[] := '{}';
  v_rates  numeric[] := '{}';
  v_sum    numeric := 0;
  v_qty    numeric := 0;
  v_job    numeric := null;
begin
  select * into s from public.job_stage where id = p_stage;
  if s.id is null then return; end if;
  for it in select * from public.job_items(s.job_id) loop
    if s.work_item_ids is not null and not (coalesce(it->>'id', '') = any (s.work_item_ids)) then
      continue;
    end if;
    select * into r from public.step_rate_for(s.org_id, s.stage_key, it->>'too', p_profile);
    if r.unit is null then continue; end if;
    v_q := case r.unit
             when 'tooth'   then public.tooth_count(it->>'hambad')
             when 'implant' then public.tooth_count(it->>'implantaadid')
             else 1 end;
    v_items := v_items || jsonb_build_object(
      'id', it->>'id', 'too', it->>'too', 'teeth', public.tooth_count(it->>'hambad'),
      'unit', r.unit, 'rate', r.amount, 'qty', v_q, 'source', r.source);
    if r.unit = 'job' then
      v_job := greatest(coalesce(v_job, 0), r.amount);
    elsif v_q > 0 then
      v_sum := v_sum + v_q * r.amount;
      v_qty := v_qty + v_q;
      v_units := v_units || r.unit;
      v_rates := v_rates || r.amount;
    end if;
  end loop;

  if v_job is not null then
    v_units := v_units || 'job'::text;
    v_rates := v_rates || v_job;
    v_sum := v_sum + v_job;
  end if;
  if v_sum <= 0 then return; end if;

  -- One unit throughout: its real count and rate. Several: one "mixed" line
  -- whose qty × rate still reaches the amount.
  if (select count(distinct u) from unnest(v_units) u) = 1 then
    unit := v_units[1];
    qty := case when v_units[1] = 'job' then 1 else v_qty end;
    rate := case when (select count(distinct x) from unnest(v_rates) x) = 1 then v_rates[1]
                 else round(v_sum / nullif(qty, 0), 2) end;
  else
    unit := 'mixed';
    qty := 1;
    rate := round(v_sum, 2);
  end if;
  amount := round(v_sum, 2);
  detail := jsonb_build_object('items', v_items);
  return next;
end;
$$;
revoke execute on function public.step_pay_amount(uuid, uuid) from public, anon, authenticated;

-- ── 7. The line, when a step-paid step is done ──────────────────────────────

/**
 * Makes the pay lines of one done step. Nothing when the step is not
 * step-paid, is skipped, or the job is deleted. A step that already has its
 * lines is a redo: paid again (round + 1) only where the step says so.
 * Returns how many lines were made.
 */
create or replace function public.make_step_pay(p_stage uuid)
returns int
language plpgsql
security definer
set search_path = public
as $$
declare
  s        public.job_stage;
  j        public.jobs;
  v_round  int;
  v_redo   boolean;
  v_people uuid[];
  v_n      int;
  v_k      int;
  v_p      uuid;
  a        record;
  v_rush   numeric;
  v_full   numeric;
  v_cents  bigint;
  v_part   bigint;
  v_made   int := 0;
begin
  select * into s from public.job_stage where id = p_stage;
  if s.id is null or not s.step_pay or s.skipped_at is not null or s.done_at is null then
    return 0;
  end if;
  select * into j from public.jobs where id = s.job_id;
  if j.id is null or j.deleted_at is not null then return 0; end if;

  select coalesce(max(round), 0) into v_round
    from public.job_step_pay
   where job_stage_id = s.id and source = 'auto' and voided_at is null;
  if v_round > 0 then
    select ps.pay_on_redo into v_redo from public.step_pay_setting ps
     where ps.org_id = s.org_id and ps.stage_key = s.stage_key;
    if not coalesce(v_redo, false) then return 0; end if;
  end if;
  v_round := v_round + 1;

  select array_agg(sp.profile_id order by sp.profile_id) into v_people
    from public.job_stage_person sp where sp.job_stage_id = s.id;
  if v_people is null then
    v_people := case when s.started_by is not null then array[s.started_by]
                     when s.done_by is not null then array[s.done_by] end;
  end if;
  if v_people is null then return 0; end if;
  v_n := array_length(v_people, 1);

  for v_k in 1 .. v_n loop
    v_p := v_people[v_k];
    select * into a from public.step_pay_amount(s.id, v_p);
    if a.amount is null or a.amount <= 0 then continue; end if;
    v_rush := 1;
    if coalesce(j.kiirtoo, false) then
      select coalesce(pr.kiirtoo_kordaja, 1) into v_rush from public.profiles pr where pr.id = v_p;
      v_rush := coalesce(v_rush, 1);
    end if;
    v_full := a.amount * v_rush;
    -- Equal parts in whole cents; the leftover cents one each to the first ids.
    v_cents := round(v_full * 100);
    v_part := v_cents / v_n + case when v_k <= (v_cents % v_n) then 1 else 0 end;
    if v_part <= 0 then continue; end if;
    insert into public.job_step_pay (
      org_id, job_id, job_stage_id, stage_key, profile_id, round, unit, qty, rate, amount, rush,
      detail, earned_on, source, created_by)
    values (
      s.org_id, s.job_id, s.id, s.stage_key, v_p, v_round, a.unit,
      round(a.qty / v_n, 2), case when v_rush = 1 then a.rate else round(a.rate * v_rush, 2) end,
      v_part / 100.0, v_rush,
      a.detail || jsonb_build_object('job_code', j.job_code, 'people', v_n),
      (s.done_at at time zone 'Europe/Riga')::date, 'auto', auth.uid())
    on conflict do nothing;
    v_made := v_made + 1;
  end loop;
  return v_made;
end;
$$;
revoke execute on function public.make_step_pay(uuid) from public, anon, authenticated;

create or replace function public.on_job_stage_done_pay()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.make_step_pay(new.id);
  return new;
end;
$$;
revoke execute on function public.on_job_stage_done_pay() from public, anon, authenticated;

drop trigger if exists job_stage_step_pay_done on public.job_stage;
create trigger job_stage_step_pay_done after update of done_at on public.job_stage
  for each row when (old.done_at is null and new.done_at is not null and new.step_pay)
  execute function public.on_job_stage_done_pay();

-- ── 8. "Mark step done", and a move keeps the mark ──────────────────────────

/**
 * The job's current step, marked done by its doer, without moving the job.
 * Who: that step's people and the owner; on a job with nobody on its steps,
 * whoever may edit jobs (jobs.write) — the same rule as "I started".
 */
create or replace function public.mark_job_stage_done(p_job uuid)
returns public.job_stage
language plpgsql
security definer
set search_path = public
as $$
declare
  j  public.jobs;
  s  public.job_stage;
begin
  select * into j from public.jobs where id = p_job;
  if j.id is null or j.deleted_at is not null or not public.can_read_own_job(p_job) then
    raise exception 'Job not found' using errcode = '42501';
  end if;
  select * into s from public.job_stage where job_id = p_job and stage_key = j.status for update;
  if s.id is null or s.skipped_at is not null then
    raise exception 'The job is not at a step that can be marked done' using errcode = '22023';
  end if;
  if public.job_has_stage_people(p_job) then
    if not (auth.uid() = any(public.job_stage_people(p_job, s.stage_key)) or public.my_role() = 'owner') then
      raise exception 'This step is not yours' using errcode = '42501';
    end if;
  elsif not public.has_perm('jobs.write') then
    raise exception 'No permission to edit jobs' using errcode = '42501';
  end if;
  if s.done_at is null then
    update public.job_stage set done_at = now(), done_by = auth.uid() where id = s.id returning * into s;
    perform public.audit(j.clinic_id, 'stage_done', 'job:' || p_job, jsonb_build_object('stage', s.stage_key));
  end if;
  return s;
end;
$$;
revoke execute on function public.mark_job_stage_done(uuid) from public, anon;
grant execute on function public.mark_job_stage_done(uuid) to authenticated;

/** sql/123's move trigger, with one change: a step already marked done keeps its mark and its doer. */
create or replace function public.on_job_stage_progress()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_from int;
  v_to   int;
begin
  if new.status is not distinct from old.status or new.deleted_at is not null or new.clinic_id is null then
    return new;
  end if;
  select position into v_from from public.job_stage where job_id = new.id and stage_key = old.status;
  select position into v_to from public.job_stage where job_id = new.id and stage_key = new.status;
  if v_to is null and coalesce(btrim(new.status), '') <> '' then
    -- A stage the job did not have (a job of today's rule, moved to a stage
    -- added since): it joins the end, as in the backfill.
    v_to := coalesce((select max(position) + 1 from public.job_stage where job_id = new.id), 0);
    insert into public.job_stage (org_id, job_id, stage_key, position)
    values (new.clinic_id, new.id, new.status, v_to)
    on conflict (job_id, stage_key) do nothing;
  end if;
  if v_from is not null and v_to is not null and v_to > v_from then
    update public.job_stage set done_at = now(), done_by = auth.uid()
     where job_id = new.id and stage_key = old.status and done_at is null;
  end if;
  update public.job_stage set done_at = null, done_by = null
   where job_id = new.id and stage_key = new.status and done_at is not null;
  return new;
end;
$$;
revoke execute on function public.on_job_stage_progress() from public, anon, authenticated;

-- ── 9. Reading lines, and the payroll manager's corrections ─────────────────

/** Is this step line already in a payout? Then it is frozen. */
create or replace function public.step_pay_frozen(p_line uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.worker_payout_lines l where l.line_key = 'step:' || p_line::text)
$$;
revoke execute on function public.step_pay_frozen(uuid) from public, anon, authenticated;

/**
 * The step lines the caller may see — their own, or everyone's for a payroll
 * manager — with the job's code, whether the job was cancelled (deleted), and
 * whether the line is frozen in a payout. Patients are not read.
 */
create or replace function public.my_step_pay_lines()
returns table (
  id uuid, job_id uuid, job_stage_id uuid, stage_key text, profile_id uuid, round int,
  unit text, qty numeric, rate numeric, amount numeric, rush numeric, detail jsonb,
  earned_on date, source text, reason text, voided_at timestamptz, void_reason text,
  reassigned_from uuid, created_at timestamptz,
  job_code text, job_cancelled boolean, frozen boolean)
language sql
stable
security definer
set search_path = public
as $$
  select p.id, p.job_id, p.job_stage_id, p.stage_key, p.profile_id, p.round,
         p.unit, p.qty, p.rate, p.amount, p.rush, p.detail,
         p.earned_on, p.source, p.reason, p.voided_at, p.void_reason,
         p.reassigned_from, p.created_at,
         coalesce(j.job_code, p.detail->>'job_code'),
         (j.id is null or j.deleted_at is not null),
         public.step_pay_frozen(p.id)
    from public.job_step_pay p
    left join public.jobs j on j.id = p.job_id
   where p.org_id = public.my_clinic_id()
     and (p.profile_id = auth.uid() or public.can_manage_payroll())
   order by p.earned_on desc, p.created_at desc
$$;
revoke execute on function public.my_step_pay_lines() from public, anon;
grant execute on function public.my_step_pay_lines() to authenticated;

/** The line, checked: this clinic, a payroll manager, not voided, not frozen. */
create or replace function public.step_pay_line_for_edit(p_line uuid)
returns public.job_step_pay
language plpgsql
security definer
set search_path = public
as $$
declare
  l public.job_step_pay;
begin
  if not public.can_manage_payroll() then
    raise exception 'No permission to change pay' using errcode = '42501';
  end if;
  select * into l from public.job_step_pay where id = p_line and org_id = public.my_clinic_id() for update;
  if l.id is null then
    raise exception 'Pay line not found' using errcode = '42501';
  end if;
  if l.voided_at is not null then
    raise exception 'This pay line was already removed' using errcode = '22023';
  end if;
  if public.step_pay_frozen(l.id) then
    raise exception 'This pay line is already in a payout' using errcode = '22023';
  end if;
  return l;
end;
$$;
revoke execute on function public.step_pay_line_for_edit(uuid) from public, anon, authenticated;

/** Give a step line to someone else (before payout). */
create or replace function public.reassign_step_pay(p_line uuid, p_profile uuid)
returns public.job_step_pay
language plpgsql
security definer
set search_path = public
as $$
declare
  l public.job_step_pay;
begin
  l := public.step_pay_line_for_edit(p_line);
  if p_profile is null or not public.is_clinic_member(l.org_id, p_profile) then
    raise exception 'Not a member of this clinic' using errcode = '22023';
  end if;
  if p_profile = l.profile_id then return l; end if;
  if l.source = 'auto' and exists (
       select 1 from public.job_step_pay x
        where x.job_stage_id = l.job_stage_id and x.profile_id = p_profile and x.round = l.round
          and x.source = 'auto' and x.voided_at is null) then
    raise exception 'That person already has this step''s line' using errcode = '23505';
  end if;
  update public.job_step_pay
     set profile_id = p_profile, reassigned_from = l.profile_id, reassigned_by = auth.uid()
   where id = l.id returning * into l;
  perform public.audit(l.org_id, 'step_pay_edit', 'job:' || coalesce(l.job_id::text, ''),
    jsonb_build_object('line', l.id, 'change', 'reassign', 'stage', l.stage_key));
  return l;
end;
$$;
revoke execute on function public.reassign_step_pay(uuid, uuid) from public, anon;
grant execute on function public.reassign_step_pay(uuid, uuid) to authenticated;

/** Take a step line back (before payout), with a reason. It stays visible as removed. */
create or replace function public.void_step_pay(p_line uuid, p_reason text)
returns public.job_step_pay
language plpgsql
security definer
set search_path = public
as $$
declare
  l public.job_step_pay;
begin
  if coalesce(btrim(p_reason), '') = '' then
    raise exception 'A reason is needed' using errcode = '22023';
  end if;
  l := public.step_pay_line_for_edit(p_line);
  update public.job_step_pay
     set voided_at = now(), voided_by = auth.uid(), void_reason = left(btrim(p_reason), 500)
   where id = l.id returning * into l;
  perform public.audit(l.org_id, 'step_pay_edit', 'job:' || coalesce(l.job_id::text, ''),
    jsonb_build_object('line', l.id, 'change', 'void', 'stage', l.stage_key));
  return l;
end;
$$;
revoke execute on function public.void_step_pay(uuid, text) from public, anon;
grant execute on function public.void_step_pay(uuid, text) to authenticated;

/** A line by hand, on a job's step: a paid redo, or a correction. Needs a reason. */
create or replace function public.add_step_pay(p_job uuid, p_stage text, p_profile uuid, p_amount numeric, p_reason text)
returns public.job_step_pay
language plpgsql
security definer
set search_path = public
as $$
declare
  j public.jobs;
  s public.job_stage;
  l public.job_step_pay;
begin
  if not public.can_manage_payroll() then
    raise exception 'No permission to change pay' using errcode = '42501';
  end if;
  if coalesce(btrim(p_reason), '') = '' then
    raise exception 'A reason is needed' using errcode = '22023';
  end if;
  if p_amount is null or p_amount <= 0 or p_amount > 1000000 then
    raise exception 'Enter an amount' using errcode = '22023';
  end if;
  select * into j from public.jobs where id = p_job and clinic_id = public.my_clinic_id();
  if j.id is null then
    raise exception 'Job not found' using errcode = '42501';
  end if;
  select * into s from public.job_stage where job_id = p_job and stage_key = p_stage;
  if s.id is null then
    raise exception 'The job has no such step' using errcode = '22023';
  end if;
  if p_profile is null or not public.is_clinic_member(j.clinic_id, p_profile) then
    raise exception 'Not a member of this clinic' using errcode = '22023';
  end if;
  insert into public.job_step_pay (
    org_id, job_id, job_stage_id, stage_key, profile_id, round, unit, qty, rate, amount,
    detail, earned_on, source, reason, created_by)
  values (
    j.clinic_id, j.id, s.id, s.stage_key, p_profile, 0, 'job', 1, round(p_amount, 2), round(p_amount, 2),
    jsonb_build_object('job_code', j.job_code), (now() at time zone 'Europe/Riga')::date, 'manual',
    left(btrim(p_reason), 500), auth.uid())
  returning * into l;
  perform public.audit(j.clinic_id, 'step_pay_edit', 'job:' || j.id,
    jsonb_build_object('line', l.id, 'change', 'add', 'stage', s.stage_key));
  return l;
end;
$$;
revoke execute on function public.add_step_pay(uuid, text, uuid, numeric, text) from public, anon;
grant execute on function public.add_step_pay(uuid, text, uuid, numeric, text) to authenticated;

-- ── 10. Convert a work type into a step ─────────────────────────────────────

/**
 * Turns a work type that is really a production step into a library step, in
 * one transaction (docs/WORK-STEPS-PLAN.md §2.5):
 *   1. the step joins the clinic's steps before the last one (or the existing
 *      step of the same name is used);
 *   2. the work type is archived (`arhiivis`) and taken off the client
 *      catalogue — kept for the old jobs, invoices and rules that name it;
 *   3. the per-tooth and per-job rules naming the type are copied into step
 *      rates: one clinic rate when everybody had the same amount and unit,
 *      else one exception per person. The rules stay: they still pay old jobs;
 *   4. the type's customer price becomes an option in the option library,
 *      added to the chosen work types under the group p_group_name;
 *   5. the step is added to the chosen workflows before their last step.
 * Who: the owner or an admin. Returns what was done.
 */
create or replace function public.convert_work_type_to_step(
  p_type        text,
  p_label       text,
  p_templates   uuid[] default '{}',
  p_option_types text[] default '{}',
  p_group_name  text default 'Steps'
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_org     uuid := public.my_clinic_id();
  cs        public.clinic_settings;
  v_types   jsonb;
  v_type    jsonb;
  v_idx     int;
  v_stages  jsonb;
  v_key     text;
  v_base    text;
  v_n       int := 1;
  v_label   text := btrim(coalesce(p_label, ''));
  v_pricing jsonb;
  v_opts    jsonb;
  v_opt_id  text;
  v_rules   int := 0;
  v_rates   int := 0;
  v_tpl     uuid;
  v_last    int;
  v_added   int := 0;
  v_distinct int;
  v_name    text;
  v_wt      jsonb;
  v_groups  jsonb;
  v_gi      int;
  v_opt_n   int := 0;
begin
  if v_org is null or not (public.my_role() = 'owner' or public.is_org_admin()) then
    raise exception 'Only the owner or an admin can do this' using errcode = '42501';
  end if;
  if v_label = '' or length(v_label) > 60 then
    raise exception 'Give the step a name' using errcode = '22023';
  end if;
  select * into cs from public.clinic_settings where clinic_id = v_org for update;
  if cs.clinic_id is null then
    raise exception 'Settings not found' using errcode = '22023';
  end if;

  -- The work type.
  v_types := coalesce(cs.work_types, '[]'::jsonb);
  select (ord - 1)::int, e into v_idx, v_type
    from jsonb_array_elements(v_types) with ordinality as t(e, ord)
   where e->>'nimi' = p_type
   limit 1;
  if v_type is null then
    raise exception 'Work type not found' using errcode = '22023';
  end if;

  -- 1. The step: an existing one of the same name, else a new key.
  v_stages := coalesce(cs.pipeline_stages, '[]'::jsonb);
  select e->>'key' into v_key from jsonb_array_elements(v_stages) e
   where lower(btrim(e->>'label')) = lower(v_label) limit 1;
  if v_key is null then
    v_base := left(regexp_replace(regexp_replace(lower(v_label), '\s+', '_', 'g'), '[^a-z0-9_]', '', 'g'), 20);
    if v_base = '' then v_base := 'stage'; end if;
    v_key := v_base;
    while exists (select 1 from jsonb_array_elements(v_stages) e where e->>'key' = v_key) loop
      v_key := v_base || '_' || v_n;
      v_n := v_n + 1;
    end loop;
    if jsonb_array_length(v_stages) = 0 then
      v_stages := jsonb_build_array(jsonb_build_object('key', v_key, 'label', v_label, 'hex', '#A855F7',
        'color', 'text-purple-700', 'bg', 'bg-purple-100', 'border', 'border-purple-400'));
    else
      -- Before the last step, which is "done".
      select coalesce(jsonb_agg(e order by ord), '[]'::jsonb) into v_stages from (
        select e, ord::numeric from jsonb_array_elements(v_stages) with ordinality as t(e, ord)
        union all
        select jsonb_build_object('key', v_key, 'label', v_label, 'hex', '#A855F7',
                 'color', 'text-purple-700', 'bg', 'bg-purple-100', 'border', 'border-purple-400'),
               jsonb_array_length(v_stages) - 0.5
      ) x;
    end if;
  end if;

  -- 2. The work type, archived and off the client catalogue.
  v_types := jsonb_set(v_types, array[v_idx::text], v_type || jsonb_build_object('arhiivis', true, 'klientidele', false));

  -- 4. The customer price, as an option on the chosen work types.
  v_pricing := coalesce(cs.pricing, '{}'::jsonb);
  if (v_type ? 'hind') and jsonb_typeof(v_type->'hind') = 'number' and cardinality(coalesce(p_option_types, '{}')) > 0 then
    v_opt_id := 'step-' || v_key;
    v_opts := coalesce(v_pricing->'tooValikud', '[]'::jsonb);
    if not exists (select 1 from jsonb_array_elements(v_opts) o where o->>'id' = v_opt_id) then
      v_opts := v_opts || jsonb_build_array(jsonb_build_object(
        'id', v_opt_id, 'nimi', v_label, 'lisahind', (v_type->>'hind')::numeric,
        'yhik', case when v_type->>'hinnaTyyp' = 'hammas' then 'hammas' else 'too' end));
      v_pricing := jsonb_set(v_pricing, '{tooValikud}', v_opts);
    end if;
    foreach v_name in array p_option_types loop
      select (ord - 1)::int, e into v_gi, v_wt
        from jsonb_array_elements(v_types) with ordinality as t(e, ord)
       where e->>'nimi' = v_name and e->>'nimi' <> p_type limit 1;
      if v_wt is null then continue; end if;
      v_groups := coalesce(v_wt->'valikuGrupid', '[]'::jsonb);
      if exists (select 1 from jsonb_array_elements(v_groups) g where g->>'key' = 'steps') then
        select jsonb_agg(case when g->>'key' = 'steps' and not (g->'valikud' ? v_opt_id)
                              then jsonb_set(g, '{valikud}', coalesce(g->'valikud', '[]'::jsonb) || to_jsonb(v_opt_id))
                              else g end order by ord)
          into v_groups from jsonb_array_elements(v_groups) with ordinality as t(g, ord);
      else
        v_groups := v_groups || jsonb_build_array(jsonb_build_object(
          'key', 'steps', 'nimi', left(coalesce(nullif(btrim(p_group_name), ''), 'Steps'), 60),
          'mitu', true, 'valikud', jsonb_build_array(v_opt_id)));
      end if;
      v_types := jsonb_set(v_types, array[v_gi::text, 'valikuGrupid'], v_groups);
      v_opt_n := v_opt_n + 1;
      v_wt := null;
    end loop;
  end if;

  update public.clinic_settings
     set pipeline_stages = v_stages, work_types = v_types, pricing = v_pricing
   where clinic_id = v_org;

  -- 3. People's rules naming the type → step rates.
  create temporary table if not exists pg_temp.convert_rules (profile_id uuid, unit text, amount numeric, priority int) on commit drop;
  truncate pg_temp.convert_rules;
  insert into pg_temp.convert_rules
  select r.profile_id, case when r.kind = 'hammas' then 'tooth' else 'job' end, r.amount, r.priority
    from public.worker_rates r
   where r.clinic_id = v_org
     and r.kind in ('hammas', 'too')
     and coalesce(r.applies_to, 'too') in ('too', 'disain', 'mudel')
     and coalesce(btrim(r.option_key), '') = ''
     and (r.active_to is null or r.active_to >= current_date)
     and lower(btrim(p_type)) = any (select lower(btrim(x)) from unnest(string_to_array(coalesce(r.work_type, ''), '|')) x);
  get diagnostics v_rules = row_count;
  if v_rules > 0 then
    select count(distinct (unit, amount)) into v_distinct from pg_temp.convert_rules;
    if v_distinct = 1 then
      insert into public.step_rate (org_id, stage_key, work_type, profile_id, unit, amount, created_by)
      select v_org, v_key, null, null, unit, amount, auth.uid() from pg_temp.convert_rules limit 1
      on conflict do nothing;
      get diagnostics v_rates = row_count;
    else
      insert into public.step_rate (org_id, stage_key, work_type, profile_id, unit, amount, created_by)
      select distinct on (profile_id) v_org, v_key, null, profile_id, unit, amount, auth.uid()
        from pg_temp.convert_rules order by profile_id, priority desc, amount desc
      on conflict do nothing;
      get diagnostics v_rates = row_count;
    end if;
  end if;

  -- 5. The chosen workflows (the default one follows the step list itself).
  foreach v_tpl in array coalesce(p_templates, '{}') loop
    if not exists (select 1 from public.workflow_template t where t.id = v_tpl and t.org_id = v_org) then
      continue;
    end if;
    if exists (select 1 from public.workflow_template_stage ts where ts.template_id = v_tpl and ts.stage_key = v_key) then
      continue;
    end if;
    select max(position) into v_last from public.workflow_template_stage where template_id = v_tpl;
    if v_last is null then
      insert into public.workflow_template_stage (org_id, template_id, stage_key, position)
      values (v_org, v_tpl, v_key, 0);
    else
      -- Make room before the last step without breaking unique (template, position).
      update public.workflow_template_stage set position = -(position + 1)
       where template_id = v_tpl and position >= v_last;
      update public.workflow_template_stage set position = -position
       where template_id = v_tpl and position < 0;
      insert into public.workflow_template_stage (org_id, template_id, stage_key, position)
      values (v_org, v_tpl, v_key, v_last);
    end if;
    update public.workflow_template set updated_at = now() where id = v_tpl;
    v_added := v_added + 1;
  end loop;

  perform public.audit(v_org, 'convert_step', 'work_type:' || p_type,
    jsonb_build_object('stage', v_key, 'rules', v_rules, 'rates', v_rates, 'templates', v_added,
                       'option', v_opt_id, 'option_types', v_opt_n));
  return jsonb_build_object('stage_key', v_key, 'rules', v_rules, 'rates', v_rates,
                            'templates', v_added, 'option_id', v_opt_id, 'option_types', v_opt_n);
end;
$$;
revoke execute on function public.convert_work_type_to_step(text, text, uuid[], text[], text) from public, anon;
grant execute on function public.convert_work_type_to_step(text, text, uuid[], text[], text) to authenticated;

select public.ensure_mfa_policies();
select public.lock_anon_functions();

-- ── Read-only checks (run after, each on its own) ───────────────────────────
-- select count(*) from public.step_rate;                       -- 0 until the table is filled
-- select count(*) filter (where step_pay) as step_paid, count(*) from public.job_stage;  -- step_paid = 0
-- select count(*) from public.job_step_pay;                     -- 0
