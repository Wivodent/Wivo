-- ============================================================================
-- Wivo - migration 207: a job done through its steps gets its completion date
-- Run AFTER sql/206. Then, as a SEPARATE query:  notify pgrst, 'reload schema';
-- ============================================================================
--
-- Dentiks 2.4.2 (job DEN-26-0012, "Completion date: missing - pay went by the
-- due date"): a job that reaches the done stage through "Mark done" on its
-- last step got no completion date (jobs.valmis_kuupaev). Only the board's
-- drag stamped it (the app, with the status); the database moves a job by
-- its steps itself and never did:
--   - a flow job (sql/159): sync_flow_status, after Mark done / Undo done;
--   - a job of today's rules (sql/162): mark_job_node_done moves it on,
--     undo_job_node_done moves it back; move_job_stage (sql/123, 159).
-- Payroll counts a done job by its completion date and, without one, by the
-- due date (src/renderer/src/lib/earnings.ts).
--
-- WHAT THIS ADDS
--   stamp_step_completion()  a BEFORE UPDATE OF status trigger on jobs. Only
--       for a status change made by those functions (wivo.flow_status or
--       wivo.stage_move_checked is 'yes' in the transaction); a direct update
--       (the board, the edit form) is exactly as before.
--         into the clinic's done stage (its last, stage_order) with no
--           completion date: today's date (current_date, as the app and
--           sql/114's revisions use);
--         out of the done stage (Undo done, or moved back): cleared, so a job
--           done again later gets the date it is done again.
--       A date already there when the job reaches done is kept.
--
-- Nothing else changes: no table, column or policy; step pay, step rates and
-- the worker rules are untouched. Existing jobs are not changed:
-- sql/maintenance/check-step-completion-date.sql lists the done jobs with no
-- completion date (read only).
--
-- Tests: sql/test/stepCompletionDate.test.ts.
-- ASCII only (sql/168).
-- ============================================================================

set lock_timeout = '10s';

create or replace function public.stamp_step_completion()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order text[];
  v_done  text;
begin
  if new.status is not distinct from old.status then
    return new;
  end if;
  if coalesce(current_setting('wivo.flow_status', true), '') <> 'yes'
     and coalesce(current_setting('wivo.stage_move_checked', true), '') <> 'yes' then
    return new;
  end if;
  v_order := public.stage_order(new.clinic_id);
  v_done := v_order[array_length(v_order, 1)];
  if v_done is null then
    return new;
  end if;
  if new.status = v_done then
    if new.valmis_kuupaev is null then
      new.valmis_kuupaev := current_date;
    end if;
  elsif old.status = v_done then
    new.valmis_kuupaev := null;
  end if;
  return new;
end;
$$;
revoke execute on function public.stamp_step_completion() from public, anon, authenticated;

drop trigger if exists stamp_step_completion on public.jobs;
create trigger stamp_step_completion before update of status on public.jobs
  for each row execute function public.stamp_step_completion();

select public.lock_anon_functions();

-- --- Verify (read only): sql/maintenance/check-step-completion-date.sql -----
-- Afterwards, in SQL Editor on its own: notify pgrst, 'reload schema';
