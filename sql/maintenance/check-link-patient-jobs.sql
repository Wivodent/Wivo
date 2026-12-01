-- ============================================================================
-- READ ONLY. Is sql/166 there? Paste whole into the SQL Editor of the TEST
-- COPY. It changes nothing. One row per check; ok = false is missing.
-- Then, for interest: how many jobs are still linked to no patient.
-- ============================================================================

select 'function link_patient_jobs(uuid, uuid[])' as check,
       to_regprocedure('public.link_patient_jobs(uuid, uuid[])') is not null as ok
union all
select 'signed-in users may run it',
       has_function_privilege('authenticated', 'public.link_patient_jobs(uuid, uuid[])', 'execute')
union all
select 'the anon key may not',
       not has_function_privilege('anon', 'public.link_patient_jobs(uuid, uuid[])', 'execute')
union all
select 'audit_log takes link_jobs',
       pg_get_constraintdef((select oid from pg_constraint where conname = 'audit_log_action_valid')) like '%link_jobs%';

-- select count(*) as unlinked_jobs from public.jobs where patient_id is null and deleted_at is null and coalesce(btrim(patsient), '') <> '';
