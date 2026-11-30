-- ============================================================================
-- READ ONLY. After sql/162: is Undo done in place, and which step pay lines
-- were undone after they were paid?
-- Paste whole into the SQL Editor (test copy first). It changes nothing.
-- ============================================================================
--
-- Result: one row per clinic, and the first columns the same on every row.
--   undo_function      undo_job_node_done exists (true after 162)
--   flag_columns       job_step_pay has undone_at and undone_by (2)
--   lines_read_flag    my_step_pay_lines returns undone_at (true)
--   removed_by_undo    pay lines removed by Undo done before a payout held them
--   paid_then_undone   pay lines already in a payout whose step was undone (left as paid; settle by hand)
--   plain_jobs         jobs not deleted that are not flow jobs (Edit flow turns them into flow jobs)

select
  c.name as clinic,
  exists (select 1 from pg_proc p join pg_namespace s on s.oid = p.pronamespace
           where s.nspname = 'public' and p.proname = 'undo_job_node_done'
             and pg_get_function_identity_arguments(p.oid) = 'p_stage uuid') as undo_function,
  (select count(*) from information_schema.columns
    where table_schema = 'public' and table_name = 'job_step_pay' and column_name in ('undone_at', 'undone_by')) as flag_columns,
  exists (select 1 from pg_proc p join pg_namespace s on s.oid = p.pronamespace
           where s.nspname = 'public' and p.proname = 'my_step_pay_lines'
             and pg_get_function_result(p.oid) like '%undone_at%') as lines_read_flag,
  (select count(*) from public.job_step_pay l where l.org_id = c.id and l.void_reason = 'Undo done') as removed_by_undo,
  (select count(*) from public.job_step_pay l where l.org_id = c.id and l.undone_at is not null) as paid_then_undone,
  (select count(*) from public.jobs j where j.clinic_id = c.id and j.deleted_at is null
      and not exists (select 1 from public.job_stage s where s.job_id = j.id and s.work_item_ids is not null)) as plain_jobs
from public.clinics c
order by c.name;
