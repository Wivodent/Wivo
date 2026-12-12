-- ============================================================================
-- READ ONLY. Is sql/205 there (the clinic's opening hours for booking a
-- plan's visits)? Paste whole into the SQL Editor (the test copy first),
-- AFTER 205. It changes nothing. One row per check; ok = false is missing or
-- wrong. Then whether the clinic has set its hours (yes or no only).
-- ============================================================================

select 'clinic_opening_hours() is there, read only' as check,
       exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                where n.nspname = 'public' and p.proname = 'clinic_opening_hours' and p.provolatile = 's') as ok
union all
select 'it gives the hours and chairs only, never the payment settings',
       pg_get_functiondef('public.clinic_opening_hours()'::regprocedure) like '%''tooajad''%'
       and pg_get_functiondef('public.clinic_opening_hours()'::regprocedure) like '%''kohti''%'
       and pg_get_functiondef('public.clinic_opening_hours()'::regprocedure) not like '%visiiditasu%'
       and pg_get_functiondef('public.clinic_opening_hours()'::regprocedure) not like '%tagasiUrl%'
union all
select 'only for someone who may read the calendar',
       pg_get_functiondef('public.clinic_opening_hours()'::regprocedure) like '%has_perm(''visits.read'')%'
union all
select 'signed in only',
       has_function_privilege('authenticated', 'public.clinic_opening_hours()', 'execute')
       and not has_function_privilege('anon', 'public.clinic_opening_hours()', 'execute');

select count(*) filter (where broneering ? 'tooajad') > 0 as a_clinic_has_set_its_hours
  from public.clinic_settings;
