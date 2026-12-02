-- ============================================================================
-- READ ONLY. Is sql/177 there (treatment plans: visits and payment)? Paste
-- whole into the SQL Editor (the test copy first). It changes nothing. One row
-- per check; ok = false is missing. It shows no plan, no patient and no price.
-- ============================================================================

select 'the three tables are there, with row security on' as check,
       (select count(*) from pg_class c join pg_namespace n on n.oid = c.relnamespace
         where n.nspname = 'public' and c.relrowsecurity
           and c.relname in ('treatment_plan_visits', 'treatment_plan_steps', 'treatment_plan_payments')) = 3 as ok
union all
select 'each has the second-factor policy (sql/098)',
       (select count(distinct tablename) from pg_policies
         where schemaname = 'public' and policyname = 'mfa_required'
           and tablename in ('treatment_plan_visits', 'treatment_plan_steps', 'treatment_plan_payments')) = 3
union all
select 'reading needs treatment_plans.read, writing treatment_plans.write',
       (select count(*) from pg_policies
         where schemaname = 'public'
           and tablename in ('treatment_plan_visits', 'treatment_plan_steps', 'treatment_plan_payments')
           and ((cmd = 'SELECT' and qual like '%treatment_plans.read%')
                or (cmd in ('INSERT', 'UPDATE', 'DELETE') and coalesce(qual, with_check) like '%treatment_plans.write%'))) = 12
union all
select 'anon has no privilege on any of them',
       not exists (select 1 from (values ('treatment_plan_visits'), ('treatment_plan_steps'), ('treatment_plan_payments')) t(n)
                    where has_table_privilege('anon', to_regclass('public.' || t.n), 'select')
                       or has_table_privilege('anon', to_regclass('public.' || t.n), 'insert'))
union all
select 'the three guards (the freeze, the clinic, the links) are there',
       (select count(*) from pg_trigger t
         where not t.tgisinternal
           and t.tgname in ('treatment_plan_visits_guard', 'treatment_plan_steps_guard', 'treatment_plan_payments_guard')) = 3
union all
select 'a step is at most once per item',
       exists (select 1 from pg_indexes where schemaname = 'public' and indexname = 'treatment_plan_steps_item_step')
union all
select 'link_plan_job: signed-in users may run it, anon may not',
       coalesce((select has_function_privilege('authenticated', p.oid, 'execute')
                        and not has_function_privilege('anon', p.oid, 'execute')
                   from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                  where n.nspname = 'public' and p.proname = 'link_plan_job'), false)
union all
select 'sql/175 is there (the plans themselves)',
       to_regclass('public.treatment_plans') is not null and to_regclass('public.treatment_plan_items') is not null;
