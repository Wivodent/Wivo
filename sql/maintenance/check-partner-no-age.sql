-- ============================================================================
-- READ ONLY. Is sql/167 there: does a partner get no patient age? Paste whole
-- into the SQL Editor of the TEST COPY. It changes nothing. One row per
-- check; ok = false is missing.
-- ============================================================================

select 'partner_jobs() reads no birth date' as check,
       pg_get_functiondef('public.partner_jobs()'::regprocedure) not like '%synniaeg%' as ok
union all
select 'partner_jobs() joins no patients table',
       pg_get_functiondef('public.partner_jobs()'::regprocedure) not like '%public.patients%'
union all
select 'its patient_age is always empty',
       pg_get_functiondef('public.partner_jobs()'::regprocedure) like '%null::int,  -- sql/167%';
