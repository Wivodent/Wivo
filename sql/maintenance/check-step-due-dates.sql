-- ============================================================================
-- READ ONLY. Is sql/190 there (a due date per step)? Paste whole into the
-- SQL Editor (the test copy first), AFTER 190. It changes nothing.
-- One row per check; ok = false is missing or wrong.
-- ============================================================================

select 'job_stage has due_at, due_manual (not null, default false) and due_told_at' as check,
       (select count(*) = 3 from information_schema.columns
         where table_schema = 'public' and table_name = 'job_stage'
           and ((column_name = 'due_at' and data_type = 'timestamp with time zone')
                or (column_name = 'due_manual' and data_type = 'boolean' and is_nullable = 'NO' and column_default = 'false')
                or (column_name = 'due_told_at' and data_type = 'timestamp with time zone'))) as ok
union all
select 'job_stage is still written only by database functions (no permissive insert, update or delete policy)',
       not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'job_stage'
                     and permissive = 'PERMISSIVE' and cmd <> 'SELECT')
union all
select 'the triggers are there (job_stage_due_keep on job_stage, jobs_shift_step_dues on jobs)',
       (select count(*) = 2 from pg_trigger
         where not tgisinternal and tgname in ('job_stage_due_keep', 'jobs_shift_step_dues'))
union all
select 'set_job_step_dues(uuid, jsonb) and step_plan_hours(): signed-in users may call them, anon may not',
       coalesce(has_function_privilege('authenticated', 'public.set_job_step_dues(uuid, jsonb)', 'execute')
                and has_function_privilege('authenticated', 'public.step_plan_hours()', 'execute')
                and not has_function_privilege('anon', 'public.set_job_step_dues(uuid, jsonb)', 'execute')
                and not has_function_privilege('anon', 'public.step_plan_hours()', 'execute'), false)
union all
select 'step_plan_hours() only reads (stable)',
       exists (select 1 from pg_proc p join pg_namespace s on s.oid = p.pronamespace
                where s.nspname = 'public' and p.proname = 'step_plan_hours' and p.provolatile = 's')
union all
select 'the helpers are nobody''s to call (step_due_reminders, lab_sub_seconds, step_due_parse)',
       coalesce(not has_function_privilege('authenticated', 'public.step_due_reminders()', 'execute')
                and not has_function_privilege('authenticated', 'public.lab_sub_seconds(timestamptz, numeric, jsonb, text)', 'execute')
                and not has_function_privilege('authenticated', 'public.step_due_parse(jsonb)', 'execute'), false)
union all
select 'ready_estimates and job_ready_estimate return from_due and overdue_steps',
       (select count(*) = 2 from pg_proc p join pg_namespace s on s.oid = p.pronamespace
         where s.nspname = 'public' and p.proname in ('ready_estimates', 'job_ready_estimate')
           and pg_get_function_result(p.oid) like '%from_due integer, overdue_steps integer%')
union all
select 'a notice may be ''step_overdue''',
       exists (select 1 from pg_constraint where conname = 'notification_kind_valid'
                and pg_get_constraintdef(oid) like '%step_overdue%')
union all
select 'working time backwards: 2 working hours before Tuesday 10:00 (08:00-16:00, Monday to Friday) is Monday 16:00',
       public.lab_sub_seconds(timestamptz '2026-12-08 10:00 Europe/Tallinn', 7200,
                              '{"days": [1,2,3,4,5], "start": "08:00", "end": "16:00"}'::jsonb, 'Europe/Tallinn')
         = timestamptz '2026-12-07 16:00 Europe/Tallinn'
union all
select 'the reminder runs every 15 minutes (pg_cron, as sql/170''s update check)',
       exists (select 1 from cron.job where jobname = 'wivo-step-due-reminders')
union all
select 'steps with a due date now: ' || count(*) || ', overdue and open: '
       || count(*) filter (where due_at < now() and done_at is null and skipped_at is null),
       true
  from public.job_stage where due_at is not null;