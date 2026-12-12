-- ============================================================================
-- Wivo - migration 214: starting a free step takes it
-- Run AFTER sql/213. Then, as a SEPARATE query:  notify pgrst, 'reload schema';
-- ============================================================================
--
-- Kevin, 2026-12-11 (2.5.0, B4): the move rule and step pay follow the doer.
--
-- Both already follow a step's people: only they (or the owner) start a step
-- and mark it done (sql/159), and step pay goes to them (sql/208). A free
-- step (sql/213) has nobody: on a job where every step is free, anyone with
-- jobs.write could start one and be paid for it as its starter without being
-- its doer, and the next person could mark it done.
--
-- WHAT CHANGES
--   trigger job_stage_start_takes  on a job run by its steps (a case flow,
--       sql/159), whoever starts a free step, and may take it (one of its
--       possible people, else jobs.write; sql/213), becomes its only doer, as
--       if they had pressed "Take this step". From then on the step is theirs
--       to mark done and to be paid for. Someone who may not take it does not
--       become its doer: its pay goes as before (sql/208). A job of the older
--       rules (moved by its status, no case flow) is not changed.
--
-- No table, column or policy. Tests: sql/test/doerRules.test.ts.
-- ASCII only (sql/168).
-- ============================================================================

set lock_timeout = '10s';

/** Starting a free step of a flow job takes it, for whoever may take it (sql/213). */
create or replace function public.job_stage_start_takes()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if old.started_at is null and new.started_at is not null and new.started_by is not null
     and public.job_is_flow(new.job_id) and public.step_may_take(new.id, new.started_by) then
    insert into public.job_stage_person (job_stage_id, profile_id, org_id, added_by)
    values (new.id, new.started_by, new.org_id, new.started_by);
    perform public.audit(new.org_id, 'stage_edit', 'job:' || new.job_id,
      jsonb_build_object('stage', new.stage_key, 'node', new.id, 'change', 'taken', 'by_start', true));
  end if;
  return new;
end;
$$;
revoke execute on function public.job_stage_start_takes() from public, anon, authenticated;

drop trigger if exists job_stage_start_takes on public.job_stage;
create trigger job_stage_start_takes after update of started_at on public.job_stage
  for each row execute function public.job_stage_start_takes();

select public.lock_anon_functions();

-- --- Verify (read only): sql/maintenance/check-start-takes-step.sql ---------
-- Afterwards, in SQL Editor on its own: notify pgrst, 'reload schema';
