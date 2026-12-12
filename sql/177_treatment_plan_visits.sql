-- ============================================================================
-- Wivo - migration 177: treatment plans, visits and payment
-- Run this ON ITS OWN, in a separate query, AFTER 176.
-- Then, as a SEPARATE query:  notify pgrst, 'reload schema';
-- ============================================================================
--
-- docs/PLAN-TREATMENT-PLAN.md 5.5, 8.4, release 3 step 7 (the plan's sql/173,
-- renumbered). The doctor decides the treatment; Wivo only adds up prices and
-- times. Nothing here chooses, ranks or proposes a treatment, a visit or a
-- date: the split into visits is calendar arithmetic over the clinic's own
-- steps (shared/plan), and the doctor moves every piece by hand.
--
-- A PLAN IS HEALTH DATA (GDPR Art. 9): these rows name the visits of a
-- patient's treatment and what is done at each.
--
-- 1. treatment_plan_visits: the visits of an option (the chosen one), made by
--    Auto-split and edited by hand: the order, the main kind (the chip colour
--    and the visit type), the proposed day, the time (accepting needs one on
--    every visit), the chair time, the wait note, and the booked visit
--    (visit_id, set only when accepting books it, sql/178). A time sets the
--    day, in the clinic's own clock.
-- 2. treatment_plan_steps: which piece of work happens at which visit: the
--    item, its step (number, title, kind, chair time, the wait before it),
--    whether the item's price falls due there, the visit it is placed at, and
--    the job made from it at the scan visit (job_id, set only through
--    link_plan_job, release 4).
-- 3. treatment_plan_payments: the payment schedule: the deposit first, then
--    per visit, all at once or the clinic's own instalments; the amount after
--    the discounts and the deposit, and how much of the deposit it took
--    (deposit_applied, for the "Less deposit" line of the visit's invoice).
--    Saved as a draft by the app; replaced and frozen by accepting.
-- 4. link_plan_job(steps, job): after Add Job saves the job of a scan visit,
--    its steps point at it. The job must be the plan's patient's, of the same
--    clinic; the plan must be accepted.
--
-- WHO: as the other plan tables (sql/175): reading needs treatment_plans.read,
-- writing treatment_plans.write (has_perm_or_admin), the second factor
-- (ensure_mfa_policies), nothing for anon, a patient login or another clinic.
-- No partner organisation reads any of it.
--
-- THE FREEZE (extended): once the plan is accepted (or replaced, declined,
-- cancelled), nothing of these rows changes but their links (visit_id,
-- job_id, invoice_id). A link is set only by the functions (accepting,
-- link_plan_job, invoicing a visit); it may always go back to empty, because
-- deleting the booked visit, the job or a draft invoice empties it. The app
-- itself never sets a link.
--
-- No existing table changes: plans link to visits, jobs and invoices from
-- their own side. Ends with ensure_mfa_policies() (new tables) and
-- lock_anon_functions() (new functions). ASCII only.
-- Tests: sql/test/treatmentPlanVisits.test.ts.
-- ============================================================================

set lock_timeout = '10s';

-- -- 1. The tables -------------------------------------------------------------

create table if not exists public.treatment_plan_visits (
  id          uuid primary key default gen_random_uuid(),
  org_id      uuid not null references public.clinics(id) on delete cascade,
  plan_id     uuid not null references public.treatment_plans(id) on delete cascade,
  option_id   uuid not null references public.treatment_plan_options(id) on delete cascade,
  seq         int not null default 1 check (seq between 1 and 100),
  kind        text not null default 'other'
              check (kind in ('treatment', 'surgery', 'scan', 'fit', 'check', 'other')),
  day         date not null,
  start       timestamptz,
  chair_min   int not null default 0 check (chair_min between 0 and 600),
  wait_note   text check (wait_note is null or char_length(wait_note) <= 200),
  -- The booked visit in the calendar: set only by accepting (sql/178).
  visit_id    uuid references public.visits(id) on delete set null,
  created_at  timestamptz not null default now()
);
create index if not exists treatment_plan_visits_plan_idx on public.treatment_plan_visits (plan_id);
create index if not exists treatment_plan_visits_option_idx on public.treatment_plan_visits (option_id);

create table if not exists public.treatment_plan_steps (
  id             uuid primary key default gen_random_uuid(),
  org_id         uuid not null references public.clinics(id) on delete cascade,
  plan_id        uuid not null references public.treatment_plans(id) on delete cascade,
  item_id        uuid not null references public.treatment_plan_items(id) on delete cascade,
  step_no        int not null default 0 check (step_no between 0 and 50),
  title          text not null default '' check (char_length(title) <= 200),
  kind           text not null default 'other'
                 check (kind in ('treatment', 'surgery', 'scan', 'fit', 'check', 'other')),
  chair_min      int not null default 0 check (chair_min between 0 and 600),
  -- The wait before this step, as the split counted it: days, and whether they are the lab's working days.
  wait_days      int not null default 0 check (wait_days between 0 and 3650),
  wait_lab       boolean not null default false,
  plan_visit_id  uuid references public.treatment_plan_visits(id) on delete set null,
  bills          boolean not null default false,
  -- The job made from it at the scan visit: set only through link_plan_job.
  job_id         uuid references public.jobs(id) on delete set null,
  created_at     timestamptz not null default now()
);
create index if not exists treatment_plan_steps_plan_idx on public.treatment_plan_steps (plan_id);
create unique index if not exists treatment_plan_steps_item_step on public.treatment_plan_steps (item_id, step_no);
create index if not exists treatment_plan_steps_visit_idx on public.treatment_plan_steps (plan_visit_id);

create table if not exists public.treatment_plan_payments (
  id               uuid primary key default gen_random_uuid(),
  org_id           uuid not null references public.clinics(id) on delete cascade,
  plan_id          uuid not null references public.treatment_plans(id) on delete cascade,
  seq              int not null check (seq between 1 and 200),
  kind             text not null check (kind in ('deposit', 'visit', 'instalment', 'all')),
  plan_visit_id    uuid references public.treatment_plan_visits(id) on delete set null,
  -- Empty for the deposit of a draft: it is due on accepting.
  due              date,
  amount           numeric(12,2) not null check (amount >= 0),
  deposit_applied  numeric(12,2) not null default 0 check (deposit_applied >= 0),
  -- The invoice of this payment: set only by the functions (sql/178).
  invoice_id       uuid references public.invoices(id) on delete set null,
  created_at       timestamptz not null default now()
);
create index if not exists treatment_plan_payments_plan_idx on public.treatment_plan_payments (plan_id);

-- -- 2. The guards -------------------------------------------------------------

/**
 * treatment_plan_visits: the option's plan and clinic; the freeze; the booked
 * visit only from accepting; a time sets the day in the clinic's own clock.
 */
create or replace function public.treatment_plan_visits_guard()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_direct boolean := coalesce(current_setting('wivo.plan_fn', true), '') <> 'on';
  v_plan   public.treatment_plans;
begin
  if tg_op <> 'DELETE' then
    select o.plan_id, o.org_id into new.plan_id, new.org_id from public.treatment_plan_options o where o.id = new.option_id;
    if new.plan_id is null then
      raise exception 'No such treatment plan option' using errcode = '23503';
    end if;
  end if;
  select * into v_plan from public.treatment_plans where id = coalesce(new.plan_id, old.plan_id);
  if not found then
    -- Deleted with its plan (or its patient): nothing left to guard.
    if tg_op = 'INSERT' then raise exception 'No such treatment plan' using errcode = '23503'; end if;
    return coalesce(new, old);
  end if;
  if public.treatment_plan_frozen(v_plan.status) then
    if tg_op = 'UPDATE'
       and (to_jsonb(new) - 'visit_id') = (to_jsonb(old) - 'visit_id')
       and (new.visit_id is null or not v_direct) then
      return new;
    end if;
    raise exception 'This treatment plan is accepted and can no longer be changed' using errcode = '42501', hint = 'plan_frozen';
  end if;
  if tg_op = 'DELETE' then return old; end if;
  if tg_op = 'UPDATE' and new.option_id is distinct from old.option_id then
    raise exception 'A visit stays with its option' using errcode = '42501';
  end if;
  if v_direct and new.visit_id is not null
     and new.visit_id is distinct from (case when tg_op = 'UPDATE' then old.visit_id end) then
    raise exception 'A plan visit is booked only by accepting the plan' using errcode = '42501';
  end if;
  if new.start is not null then
    new.day := (new.start at time zone public.clinic_timezone(new.org_id))::date;
  end if;
  return new;
end;
$$;
revoke execute on function public.treatment_plan_visits_guard() from public, anon, authenticated;

drop trigger if exists treatment_plan_visits_guard on public.treatment_plan_visits;
create trigger treatment_plan_visits_guard before insert or update or delete on public.treatment_plan_visits
  for each row execute function public.treatment_plan_visits_guard();

/**
 * treatment_plan_steps: the item's plan and clinic; a visit of the item's own
 * option; the freeze; the job only through link_plan_job.
 */
create or replace function public.treatment_plan_steps_guard()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_direct boolean := coalesce(current_setting('wivo.plan_fn', true), '') <> 'on';
  v_option uuid;
  v_status text;
begin
  if tg_op <> 'DELETE' then
    select i.plan_id, i.org_id, i.option_id into new.plan_id, new.org_id, v_option
      from public.treatment_plan_items i where i.id = new.item_id;
    if new.plan_id is null then
      raise exception 'No such treatment plan item' using errcode = '23503';
    end if;
  end if;
  select p.status into v_status from public.treatment_plans p where p.id = coalesce(new.plan_id, old.plan_id);
  if not found then
    if tg_op = 'INSERT' then raise exception 'No such treatment plan' using errcode = '23503'; end if;
    return coalesce(new, old);
  end if;
  if public.treatment_plan_frozen(v_status) then
    if tg_op = 'UPDATE'
       and (to_jsonb(new) - 'job_id') = (to_jsonb(old) - 'job_id')
       and (new.job_id is null or not v_direct) then
      return new;
    end if;
    raise exception 'This treatment plan is accepted and can no longer be changed' using errcode = '42501', hint = 'plan_frozen';
  end if;
  if tg_op = 'DELETE' then return old; end if;
  if new.plan_visit_id is not null
     and not exists (select 1 from public.treatment_plan_visits v where v.id = new.plan_visit_id and v.option_id = v_option) then
    raise exception 'A step goes to a visit of its own option' using errcode = '22023';
  end if;
  if v_direct and new.job_id is not null
     and new.job_id is distinct from (case when tg_op = 'UPDATE' then old.job_id end) then
    raise exception 'A step is linked to a job only when the job is made' using errcode = '42501';
  end if;
  return new;
end;
$$;
revoke execute on function public.treatment_plan_steps_guard() from public, anon, authenticated;

drop trigger if exists treatment_plan_steps_guard on public.treatment_plan_steps;
create trigger treatment_plan_steps_guard before insert or update or delete on public.treatment_plan_steps
  for each row execute function public.treatment_plan_steps_guard();

/**
 * treatment_plan_payments: the plan's clinic; a visit of the same plan; the
 * freeze; the invoice only from the functions.
 */
create or replace function public.treatment_plan_payments_guard()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_direct boolean := coalesce(current_setting('wivo.plan_fn', true), '') <> 'on';
  v_plan   public.treatment_plans;
begin
  select * into v_plan from public.treatment_plans where id = coalesce(new.plan_id, old.plan_id);
  if not found then
    if tg_op = 'INSERT' then raise exception 'No such treatment plan' using errcode = '23503'; end if;
    return coalesce(new, old);
  end if;
  if public.treatment_plan_frozen(v_plan.status) then
    if tg_op = 'UPDATE'
       and (to_jsonb(new) - 'invoice_id') = (to_jsonb(old) - 'invoice_id')
       and (new.invoice_id is null or not v_direct) then
      return new;
    end if;
    raise exception 'This treatment plan is accepted and can no longer be changed' using errcode = '42501', hint = 'plan_frozen';
  end if;
  if tg_op = 'DELETE' then return old; end if;
  if tg_op = 'UPDATE' and new.plan_id is distinct from old.plan_id then
    raise exception 'A payment stays with its plan' using errcode = '42501';
  end if;
  new.org_id := v_plan.org_id;
  if new.plan_visit_id is not null
     and not exists (select 1 from public.treatment_plan_visits v where v.id = new.plan_visit_id and v.plan_id = new.plan_id) then
    raise exception 'A payment goes to a visit of its own plan' using errcode = '22023';
  end if;
  if v_direct and new.invoice_id is not null
     and new.invoice_id is distinct from (case when tg_op = 'UPDATE' then old.invoice_id end) then
    raise exception 'A payment is invoiced only through the plan' using errcode = '42501';
  end if;
  return new;
end;
$$;
revoke execute on function public.treatment_plan_payments_guard() from public, anon, authenticated;

drop trigger if exists treatment_plan_payments_guard on public.treatment_plan_payments;
create trigger treatment_plan_payments_guard before insert or update or delete on public.treatment_plan_payments
  for each row execute function public.treatment_plan_payments_guard();

-- -- 3. Row level security -----------------------------------------------------

alter table public.treatment_plan_visits enable row level security;
alter table public.treatment_plan_steps enable row level security;
alter table public.treatment_plan_payments enable row level security;

revoke all on public.treatment_plan_visits, public.treatment_plan_steps, public.treatment_plan_payments from anon;
grant select, insert, update, delete on public.treatment_plan_visits, public.treatment_plan_steps,
                                        public.treatment_plan_payments to authenticated;

do $$
declare t text;
begin
  foreach t in array array['treatment_plan_visits', 'treatment_plan_steps', 'treatment_plan_payments'] loop
    execute format('drop policy if exists %I on public.%I', t || '_select', t);
    execute format('create policy %I on public.%I for select to authenticated using '
                   '(org_id = public.my_org_id() and public.has_perm_or_admin(''treatment_plans.read''))', t || '_select', t);
    execute format('drop policy if exists %I on public.%I', t || '_insert', t);
    execute format('create policy %I on public.%I for insert to authenticated with check '
                   '(org_id = public.my_org_id() and public.has_perm_or_admin(''treatment_plans.write''))', t || '_insert', t);
    execute format('drop policy if exists %I on public.%I', t || '_update', t);
    execute format('create policy %I on public.%I for update to authenticated using '
                   '(org_id = public.my_org_id() and public.has_perm_or_admin(''treatment_plans.write'')) with check '
                   '(org_id = public.my_org_id() and public.has_perm_or_admin(''treatment_plans.write''))', t || '_update', t);
    execute format('drop policy if exists %I on public.%I', t || '_delete', t);
    execute format('create policy %I on public.%I for delete to authenticated using '
                   '(org_id = public.my_org_id() and public.has_perm_or_admin(''treatment_plans.write''))', t || '_delete', t);
  end loop;
end $$;

-- -- 4. Linking the jobs of the scan visit (release 4 uses it) -----------------

/**
 * After Add Job saves a job made from the plan (8.4), its steps point at it.
 * The steps are one accepted plan's of the caller's clinic; the job is the
 * same clinic's and the plan's patient's. Returns how many steps it linked.
 */
create or replace function public.link_plan_job(p_step_ids uuid[], p_job uuid)
returns int
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  v_plans  uuid[];
  v_plan   public.treatment_plans;
  v_job_patient uuid;
  v_job_clinic  uuid;
  v_n      int;
begin
  if not public.has_mfa() then
    raise exception 'Sign in with your second factor first' using errcode = '42501', hint = 'mfa_required';
  end if;
  if not public.has_perm_or_admin('treatment_plans.write') then
    raise exception 'No such treatment plan' using errcode = '42501';
  end if;
  if p_step_ids is null or cardinality(p_step_ids) = 0 then
    raise exception 'No steps to link' using errcode = '22023';
  end if;
  select array_agg(distinct s.plan_id) into v_plans from public.treatment_plan_steps s where s.id = any(p_step_ids);
  if v_plans is null or cardinality(v_plans) <> 1
     or (select count(*) from public.treatment_plan_steps where id = any(p_step_ids)) <> cardinality(p_step_ids) then
    raise exception 'The steps are one plan''s' using errcode = '22023';
  end if;
  select * into v_plan from public.treatment_plans where id = v_plans[1] for update;
  if v_plan.org_id is distinct from public.my_org_id() then
    raise exception 'No such treatment plan' using errcode = '42501';
  end if;
  if v_plan.status <> 'accepted' then
    raise exception 'Jobs are made from an accepted plan' using errcode = '22023';
  end if;
  select j.patient_id, j.clinic_id into v_job_patient, v_job_clinic from public.jobs j where j.id = p_job;
  if v_job_clinic is null or v_job_clinic is distinct from v_plan.org_id then
    raise exception 'The job is not this clinic''s' using errcode = '42501';
  end if;
  if v_job_patient is distinct from v_plan.patient_id then
    raise exception 'The job is another patient''s' using errcode = '42501';
  end if;

  perform set_config('wivo.plan_fn', 'on', true);
  update public.treatment_plan_steps set job_id = p_job where id = any(p_step_ids);
  get diagnostics v_n = row_count;
  perform set_config('wivo.plan_fn', '', true);

  perform public.audit(v_plan.org_id, 'link_jobs', 'treatment_plan:' || v_plan.id::text,
    jsonb_build_object('job', p_job, 'steps', v_n));
  return v_n;
end;
$$;
revoke execute on function public.link_plan_job(uuid[], uuid) from public, anon;
grant execute on function public.link_plan_job(uuid[], uuid) to authenticated;

select public.ensure_mfa_policies();
select public.lock_anon_functions();

-- -- Verify (read only) ----------------------------------------------------------
-- sql/maintenance/check-treatment-plan-visits.sql
