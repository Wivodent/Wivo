-- ============================================================================
-- READ ONLY. Is sql/197 there (accepting a plan without the authenticator
-- code; the code for cancelling after a payment and for deleting a draft)?
-- Paste whole into the SQL Editor (the test copy first), AFTER 197. It
-- changes nothing. One row per check; ok = false is missing or wrong.
-- ============================================================================

select 'accept_treatment_plan asks for a code only when the clinic says so' as check,
       coalesce((select pg_get_functiondef(p.oid) like '%planAcceptCode%'
                   from pg_proc p where p.oid = to_regprocedure('public.accept_treatment_plan(uuid, uuid, text, text, boolean)')), false) as ok
union all
select 'cancel_treatment_plan asks for a code once the plan has a payment',
       coalesce((select pg_get_functiondef(p.oid) like '%fresh_second_factor(120)%' and pg_get_functiondef(p.oid) like '%public.payments%'
                   from pg_proc p where p.oid = to_regprocedure('public.cancel_treatment_plan(uuid, text)')), false)
union all
select 'deleting a draft plan needs a fresh code',
       coalesce((select pg_get_expr(pol.polqual, pol.polrelid) like '%fresh_second_factor(300)%'
                   from pg_policy pol where pol.polname = 'treatment_plans_delete'
                    and pol.polrelid = 'public.treatment_plans'::regclass), false)
union all
select 'both functions for signed-in users, not anon',
       has_function_privilege('authenticated', 'public.accept_treatment_plan(uuid, uuid, text, text, boolean)', 'execute')
       and has_function_privilege('authenticated', 'public.cancel_treatment_plan(uuid, text)', 'execute')
       and not has_function_privilege('anon', 'public.accept_treatment_plan(uuid, uuid, text, text, boolean)', 'execute')
       and not has_function_privilege('anon', 'public.cancel_treatment_plan(uuid, text)', 'execute')
union all
select 'clinics that ask for a code when accepting: '
       || (select count(*) from public.clinic_settings s where s.pricing->>'planAcceptCode' = 'true')::text, true;
