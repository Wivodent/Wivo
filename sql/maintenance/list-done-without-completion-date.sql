-- ============================================================================
-- READ ONLY. The done jobs with no completion date (jobs.valmis_kuupaev), so
-- their pay went by the due date. Paste whole into the SQL Editor. It changes
-- nothing, and runs before or after sql/207 (it needs no 207).
--
-- One row per job: its number, the step it is at (the clinic's done stage),
-- the due date, the day it arrived, when it was last changed, and how it got
-- there: the last stage move or step done in its History, if any. No
-- patient, no client, no price.
--
-- The completion date is put right by hand on the job (Edit -> Completion
-- date), never here. A job already in a payout: ask the payroll manager
-- first.
-- ============================================================================

select j.job_code                                   as job,
       j.status                                     as stage,
       j.valmis_aeg::date                           as due_date,
       j.kuupaev                                    as arrived,
       j.updated_at::date                           as last_changed,
       exists (select 1 from public.job_stage s
                where s.job_id = j.id and s.work_item_ids is not null) as step_by_step,
       (select a.action || ' ' || a.at::date
          from public.audit_log a
         where a.org_id = j.clinic_id and a.object = 'job:' || j.id
           and a.action in ('stage_move', 'stage_done')
         order by a.at desc limit 1)                as last_step_event
  from public.jobs j
 where j.deleted_at is null
   and j.status = (select o[array_length(o, 1)] from (select public.stage_order(j.clinic_id) as o) x)
   and j.valmis_kuupaev is null
 order by j.updated_at desc;
