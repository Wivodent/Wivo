-- ============================================================================
-- Wivo - migration 209: a job paid by the old rules never switches to step pay
-- Run AFTER sql/208. Then, as a SEPARATE query:  notify pgrst, 'reload schema';
-- ============================================================================
--
-- Kevin, 2026-12-11: a job completed before the clinic's step pay start
-- (Dentiks: 2026-12-01, the step pay cutover), or whose own pay by the old
-- worker rules is already in a payout, never switches to step pay, not even
-- its steps never marked done (a board move jumps over them). sql/208
-- decides a step not done again when a rate or its people change; it now
-- leaves such a job's steps off.
--
-- WHAT CHANGES
--   clinic_settings.step_pay_from (date, null = no date)
--       The day the clinic's step pay starts. Every clinic with settings now
--       gets 2026-12-01 (the date of Dentiks's cutover; a clinic made later
--       has no older jobs). Nothing in the app edits it.
--   job_old_rule_pay(job)  true when the job is
--       - done (in the clinic's done stage, stage_order) and its pay date
--         (completion date, else the due date, else the day it arrived: the
--         app's jobPeriodDate) is before step_pay_from, or
--       - its own pay by the old rules (lines job:, design:, mudel:,
--         extra:...:, option:...: of the job) is in a payout.
--     The step pay cutover (sql/maintenance/dentiks-step-pay-cutover) leaves
--     exactly these jobs on the old rules.
--   stage_step_pay_now(job_stage)  false for such a job, else 208's
--       stage_pays_by_step. The snapshot when a step is added, the recheck
--       when it is started or marked done, and the refresh when its people
--       or a step rate change all use it now. A done step, and one whose own
--       line is in a payout, are still never changed.
--   A payout that takes a job's old-rule pay turns the job's steps not done
--       off (worker_payout_lines, after insert).
--   A job done, reopened, or its completion, due or arrival date changed:
--       its steps not done are decided again (jobs, after update).
--   Now: the steps not done of such jobs are turned off (sql/208's backfill
--       may have switched them in the same upgrade).
--
-- Nothing else changes: no line is made, changed or removed.
--
-- Tests: sql/test/stepPayOldJobs.test.ts.
-- ASCII only (sql/168).
-- ============================================================================

set lock_timeout = '10s';

-- -- 1. The clinic's step pay start ------------------------------------------

alter table public.clinic_settings
  add column if not exists step_pay_from date;

update public.clinic_settings set step_pay_from = date '2026-12-01' where step_pay_from is null;

-- -- 2. Is the job paid by the old rules? ------------------------------------

create or replace function public.job_old_rule_pay(p_job uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.jobs j
      left join public.clinic_settings cs on cs.clinic_id = j.clinic_id
     where j.id = p_job
       and (
         (cs.step_pay_from is not null
          and j.status = (select o[array_length(o, 1)] from (select public.stage_order(j.clinic_id) as o) x)
          and coalesce(j.valmis_kuupaev, (j.valmis_aeg at time zone 'UTC')::date, j.kuupaev) < cs.step_pay_from)
         or exists (
           select 1 from public.worker_payout_lines w
            where w.job_id = j.id
              and (w.line_key ~ ('^(job|design|mudel):' || j.id::text || '$')
                   or w.line_key ~ ('^(extra|option):[^:]+:' || j.id::text || '$')))))
$$;
revoke execute on function public.job_old_rule_pay(uuid) from public, anon, authenticated;

-- -- 3. What a step not done is now -------------------------------------------

create or replace function public.stage_step_pay_now(s public.job_stage)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select case when public.job_old_rule_pay(s.job_id) then false
              else public.stage_pays_by_step(s) end
$$;
revoke execute on function public.stage_step_pay_now(public.job_stage) from public, anon, authenticated;

create or replace function public.job_stage_step_pay_snapshot()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  -- Always computed, never taken from the insert (sql/155): the table and
  -- the people's own rates decide (208); never for a job paid by the old
  -- rules (209).
  new.step_pay := public.stage_step_pay_now(new);
  return new;
end;
$$;
revoke execute on function public.job_stage_step_pay_snapshot() from public, anon, authenticated;

create or replace function public.job_stage_step_pay_recheck()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if old.done_at is null and not public.stage_pay_held(new.id) then
    new.step_pay := public.stage_step_pay_now(new);
  end if;
  return new;
end;
$$;
revoke execute on function public.job_stage_step_pay_recheck() from public, anon, authenticated;

create or replace function public.refresh_stage_step_pay(p_stage uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  s public.job_stage;
  v boolean;
begin
  select * into s from public.job_stage where id = p_stage;
  if s.id is null or s.done_at is not null or public.stage_pay_held(s.id) then
    return;
  end if;
  v := public.stage_step_pay_now(s);
  if v is distinct from s.step_pay then
    update public.job_stage set step_pay = v where id = s.id;
  end if;
end;
$$;
revoke execute on function public.refresh_stage_step_pay(uuid) from public, anon, authenticated;

-- -- 4. A payout that takes the job's old-rule pay ---------------------------

create or replace function public.payout_line_old_rule_pay()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.job_id is not null
     and (new.line_key ~ ('^(job|design|mudel):' || new.job_id::text || '$')
          or new.line_key ~ ('^(extra|option):[^:]+:' || new.job_id::text || '$')) then
    update public.job_stage s set step_pay = false
     where s.job_id = new.job_id and s.done_at is null and s.step_pay
       and not public.stage_pay_held(s.id);
  end if;
  return null;
end;
$$;
revoke execute on function public.payout_line_old_rule_pay() from public, anon, authenticated;

drop trigger if exists payout_line_old_rule_pay on public.worker_payout_lines;
create trigger payout_line_old_rule_pay
  after insert on public.worker_payout_lines
  for each row execute function public.payout_line_old_rule_pay();

-- -- 5. The job done, reopened or its dates changed: its steps not done ------

create or replace function public.job_dates_step_pay()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
begin
  if new.status is not distinct from old.status
     and new.valmis_kuupaev is not distinct from old.valmis_kuupaev
     and new.valmis_aeg is not distinct from old.valmis_aeg
     and new.kuupaev is not distinct from old.kuupaev then
    return null;
  end if;
  for v_id in select s.id from public.job_stage s where s.job_id = new.id and s.done_at is null loop
    perform public.refresh_stage_step_pay(v_id);
  end loop;
  return null;
end;
$$;
revoke execute on function public.job_dates_step_pay() from public, anon, authenticated;

drop trigger if exists job_dates_step_pay on public.jobs;
create trigger job_dates_step_pay
  after update of status, valmis_kuupaev, valmis_aeg, kuupaev on public.jobs
  for each row execute function public.job_dates_step_pay();

-- -- 6. Now: such jobs' steps not done are off --------------------------------

update public.job_stage s set step_pay = false
 where s.done_at is null and s.step_pay
   and not public.stage_pay_held(s.id)
   and public.job_old_rule_pay(s.job_id);

select public.lock_anon_functions();

-- --- Verify (read only): sql/maintenance/check-step-pay-old-jobs.sql --------
-- Afterwards, in SQL Editor on its own: notify pgrst, 'reload schema';
