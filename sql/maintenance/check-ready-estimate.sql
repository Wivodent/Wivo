-- ============================================================================
-- READ ONLY. Is sql/186 there (the ready-date estimate)? Paste whole into the
-- SQL Editor (the test copy first), AFTER 185 and 186. It changes nothing.
-- One row per check; ok = false is missing or wrong. Nothing is stored: the
-- estimate is worked out when the job page or the board asks.
-- ============================================================================

select 'ready_estimates(uuid[]) and job_ready_estimate(uuid) are there, read only (stable)' as check,
       (select count(*) = 2 from pg_proc p join pg_namespace s on s.oid = p.pronamespace
         where s.nspname = 'public' and p.provolatile = 's'
           and ((p.proname = 'ready_estimates' and pg_get_function_identity_arguments(p.oid) = 'p_jobs uuid[]')
                or (p.proname = 'job_ready_estimate' and pg_get_function_identity_arguments(p.oid) = 'p_job uuid'))) as ok
union all
select 'signed-in users may call them (the function itself lets only owners and admins through); anon may not',
       coalesce(has_function_privilege('authenticated', 'public.ready_estimates(uuid[])', 'execute')
                and has_function_privilege('authenticated', 'public.job_ready_estimate(uuid)', 'execute')
                and not has_function_privilege('anon', 'public.ready_estimates(uuid[])', 'execute')
                and not has_function_privilege('anon', 'public.job_ready_estimate(uuid)', 'execute'), false)
union all
select 'the helpers are nobody''s to call (ready_expected, ready_left)',
       coalesce(not has_function_privilege('authenticated', 'public.ready_expected(jsonb, jsonb, text, text, integer, uuid)', 'execute')
                and not has_function_privilege('authenticated', 'public.ready_left(numeric, text, timestamptz, timestamptz, timestamptz, jsonb, text)', 'execute'), false)
union all
select 'sql/185 is there first (step_durations)',
       exists (select 1 from pg_proc p join pg_namespace s on s.oid = p.pronamespace
                where s.nspname = 'public' and p.proname = 'step_duration_marked')
union all
select 'the fallback is read: 2 working hours for a step with no history',
       (select x.med = 7200 and x.source = 'usual'
          from public.ready_expected('{}'::jsonb, '{"disain": 2}'::jsonb, 'disain', 'Crown', 1, null) x)
union all
select 'clinic ' || c.name || ': "usually takes" set for '
       || coalesce((select count(*) from public.clinic_settings cs, jsonb_object_keys(
                      case when jsonb_typeof(cs.calendar -> 'stepHours') = 'object' then cs.calendar -> 'stepHours' else '{}'::jsonb end) k
                     where cs.clinic_id = c.id), 0) || ' step(s)',
       true
  from public.clinics c;
