-- ============================================================================
-- READ ONLY. Is sql/174 there (the patient price list for treatment plans),
-- and who has the two treatment plan permissions? Paste whole into the SQL
-- Editor (the test copy first). It changes nothing. One row per check;
-- ok = false is missing. Then one row per member who has a treatment plan
-- permission: the member's name and role, never a patient and no price.
-- ============================================================================

select 'patient_price_list() is there, read only, security definer' as check,
       coalesce((select p.provolatile = 's' and p.prosecdef
                   from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                  where n.nspname = 'public' and p.proname = 'patient_price_list'), false) as ok
union all
select 'signed-in users may run it, anon may not',
       coalesce((select has_function_privilege('authenticated', p.oid, 'execute')
                        and not has_function_privilege('anon', p.oid, 'execute')
                   from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                  where n.nspname = 'public' and p.proname = 'patient_price_list'), false)
union all
select 'granted: ' || coalesce(pr.full_name, '(no name)') || ' (' || coalesce(pr.org_role, pr.role, '?') || '): '
       || string_agg(replace(w.permission, 'treatment_plans.', ''), ', ' order by w.permission),
       true
  from public.worker_permissions w
  join public.profiles pr on pr.id = w.profile_id
 where w.permission in ('treatment_plans.read', 'treatment_plans.write') and w.granted
 group by pr.id, pr.full_name, pr.org_role, pr.role;
