-- ============================================================================
-- READ ONLY. Is sql/212 there (a job's step has one doer; several are its
-- possible doers)? Paste whole into the SQL Editor (the test copy first),
-- AFTER 212. It changes nothing. One row per check; ok = false is missing or
-- wrong. Then how many steps have possible doers, and how many older steps
-- still have several people (numbers only).
-- ============================================================================

select 'job_stage.possible_people (212)' as check,
       exists (select 1 from information_schema.columns
                where table_schema = 'public' and table_name = 'job_stage'
                  and column_name = 'possible_people' and data_type = 'ARRAY') as ok
union all
select 'a new job''s step gets one doer, several are possible doers',
       exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                where n.nspname = 'public' and p.proname = 'on_job_created_stages'
                  and p.prosrc like '%possible_people%' and p.prosrc like '%flow_node_candidates%')
union all
select 'a second person is never added to a step (trigger)',
       exists (select 1 from pg_trigger t
                where t.tgrelid = 'public.job_stage_person'::regclass
                  and t.tgname = 'job_stage_person_one_doer' and not t.tgisinternal)
union all
select 'nobody runs them by hand',
       not exists (select 1 from unnest(array[
                     'public.flow_node_candidates(uuid, jsonb)',
                     'public.job_stage_person_one_doer()']) f
                    where has_function_privilege('authenticated', f, 'execute')
                       or has_function_privilege('anon', f, 'execute'))
union all
select 'steps with possible doers: ' || count(*), true
  from public.job_stage where possible_people is not null
union all
select 'older steps with several people (kept until changed): ' || count(*), true
  from (select job_stage_id from public.job_stage_person group by job_stage_id having count(*) > 1) x;
