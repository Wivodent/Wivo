-- ============================================================================
-- READ ONLY. Is sql/214 there (starting a free step takes it)? Paste whole
-- into the SQL Editor (the test copy first), AFTER 214. It changes nothing.
-- One row per check; ok = false is missing or wrong.
-- ============================================================================

select 'starting a free step takes it (trigger, 214)' as check,
       exists (select 1 from pg_trigger t
                where t.tgrelid = 'public.job_stage'::regclass
                  and t.tgname = 'job_stage_start_takes' and not t.tgisinternal) as ok
union all
select 'nobody runs it by hand',
       not has_function_privilege('authenticated', 'public.job_stage_start_takes()', 'execute')
       and not has_function_privilege('anon', 'public.job_stage_start_takes()', 'execute');
