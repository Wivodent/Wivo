-- ============================================================================
-- READ ONLY. Is sql/200 there (a plan's jobs tell the owners and admins;
-- the jobs made from plans for the board's "needs setup")?
-- Paste whole into the SQL Editor (the test copy first), AFTER 200. It
-- changes nothing. One row per check; ok = false is missing or wrong.
-- ============================================================================

select 'the bell takes plan_job' as check,
       coalesce((select pg_get_constraintdef(c.oid) like '%plan_job%'
                   from pg_constraint c where c.conname = 'notification_kind_valid' and c.conrelid = 'public.notification'::regclass), false) as ok
union all
select 'link_plan_job tells the owners and admins once per job',
       coalesce((select pg_get_functiondef(p.oid) like '%''plan_job''%' and pg_get_functiondef(p.oid) like '%v_first%'
                   from pg_proc p where p.oid = to_regprocedure('public.link_plan_job(uuid[], uuid)')), false)
union all
select 'plan_jobs() is there, read only',
       coalesce((select p.provolatile = 's' from pg_proc p where p.oid = to_regprocedure('public.plan_jobs()')), false)
union all
select 'both for signed-in users, not anon',
       has_function_privilege('authenticated', 'public.plan_jobs()', 'execute')
       and has_function_privilege('authenticated', 'public.link_plan_job(uuid[], uuid)', 'execute')
       and not has_function_privilege('anon', 'public.plan_jobs()', 'execute')
       and not has_function_privilege('anon', 'public.link_plan_job(uuid[], uuid)', 'execute')
union all
select 'jobs linked to plans now: '
       || (select count(distinct job_id) from public.treatment_plan_steps where job_id is not null)::text, true;
