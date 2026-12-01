-- ============================================================================
-- READ ONLY. Is sql/165 there: does a patient-role login get no permission
-- and no visit? Paste whole into the SQL Editor of the TEST COPY. It changes
-- nothing. One row per check; ok = false is missing.
-- ============================================================================

select 'has_perm: patient gets nothing' as check,
       pg_get_functiondef('public.has_perm(text)'::regprocedure) like '%when public.my_role() = ''patient'' then false%' as ok
union all
select 'has_perm: no visits.read for patient',
       pg_get_functiondef('public.has_perm(text)'::regprocedure) not like '%then perm = ''visits.read''%'
union all
select 'visits_' || p.cmd || ': refuses a patient-role login',
       coalesce(p.qual, '') || coalesce(p.with_check, '') like '%''patient''%'
  from (select policyname, cmd, qual, with_check from pg_policies
         where schemaname = 'public' and tablename = 'visits' and policyname in ('visits_select', 'visits_update', 'visits_delete')) p
union all
select 'patient-role profiles today (0 expected)', not exists (select 1 from public.profiles where role = 'patient');
