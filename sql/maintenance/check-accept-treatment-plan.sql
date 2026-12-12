-- ============================================================================
-- READ ONLY. Is sql/178 there (accepting a treatment plan, its versions,
-- cancelling it, invoicing a visit)? Paste whole into the SQL Editor (the test
-- copy first). It changes nothing. One row per check; ok = false is missing.
-- It shows no plan, no patient and no price.
-- ============================================================================

select 'the four functions: signed-in users may run them, anon may not' as check,
       (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
         where n.nspname = 'public'
           and p.proname in ('accept_treatment_plan', 'new_treatment_plan_version', 'cancel_treatment_plan', 'invoice_plan_payment')
           and has_function_privilege('authenticated', p.oid, 'execute')
           and not has_function_privilege('anon', p.oid, 'execute')) = 4 as ok
union all
select 'the totals twin is there, for the functions only',
       (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
         where n.nspname = 'public'
           and p.proname in ('treatment_plan_option_totals', 'treatment_plan_schedule')
           and not has_function_privilege('authenticated', p.oid, 'execute')
           and not has_function_privilege('anon', p.oid, 'execute')) = 2
union all
select 'accepting needs a fresh code from the authenticator app',
       coalesce((select pg_get_functiondef(p.oid) like '%fresh_second_factor(120)%'
                   from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                  where n.nspname = 'public' and p.proname = 'accept_treatment_plan'), false)
union all
select 'the totals twin answers (an option that does not exist adds up to nothing)',
       coalesce((select total = 0 from public.treatment_plan_option_totals('00000000-0000-0000-0000-000000000000'::uuid)), true)
union all
select 'a plan has its closing columns',
       (select count(*) from information_schema.columns
         where table_schema = 'public' and table_name = 'treatment_plans' and column_name in ('closed_at', 'closed_reason')) = 2
union all
select 'the plan''s guard knows the closing columns',
       coalesce((select pg_get_functiondef(p.oid) like '%closed_reason%'
                   from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                  where n.nspname = 'public' and p.proname = 'treatment_plans_guard'), false)
union all
select 'sql/177 is there (visits, steps, payments)',
       to_regclass('public.treatment_plan_visits') is not null and to_regclass('public.treatment_plan_payments') is not null;
