-- ============================================================================
-- READ ONLY. Is sql/175 there (treatment plans: the builder)? Paste whole into
-- the SQL Editor (the test copy first). It changes nothing. One row per check;
-- ok = false is missing. It shows no plan, no patient and no price.
-- ============================================================================

select 'the four tables are there, with row security on' as check,
       (select count(*) from pg_class c join pg_namespace n on n.oid = c.relnamespace
         where n.nspname = 'public' and c.relrowsecurity
           and c.relname in ('treatment_plans', 'treatment_plan_options', 'treatment_plan_items', 'treatment_plan_snapshots')) = 4 as ok
union all
select 'each has the second-factor policy (sql/098)',
       (select count(distinct tablename) from pg_policies
         where schemaname = 'public' and policyname = 'mfa_required'
           and tablename in ('treatment_plans', 'treatment_plan_options', 'treatment_plan_items', 'treatment_plan_snapshots')) = 4
union all
select 'reading needs treatment_plans.read, writing treatment_plans.write',
       (select count(*) from pg_policies
         where schemaname = 'public'
           and tablename in ('treatment_plans', 'treatment_plan_options', 'treatment_plan_items', 'treatment_plan_snapshots')
           and ((cmd = 'SELECT' and qual like '%treatment_plans.read%')
                or (cmd in ('INSERT', 'UPDATE', 'DELETE') and coalesce(qual, with_check) like '%treatment_plans.write%'))) = 13
union all
select 'only a draft is deleted',
       exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'treatment_plans'
                 and policyname = 'treatment_plans_delete' and qual like '%draft%')
union all
select 'anon has no privilege on any of them',
       not exists (select 1 from (values ('treatment_plans'), ('treatment_plan_options'), ('treatment_plan_items'), ('treatment_plan_snapshots')) t(n)
                    where has_table_privilege('anon', to_regclass('public.' || t.n), 'select')
                       or has_table_privilege('anon', to_regclass('public.' || t.n), 'insert'))
union all
select 'snapshots: signed-in users read them, never write them',
       coalesce(has_table_privilege('authenticated', to_regclass('public.treatment_plan_snapshots'), 'select')
                and not has_table_privilege('authenticated', to_regclass('public.treatment_plan_snapshots'), 'insert')
                and not has_table_privilege('authenticated', to_regclass('public.treatment_plan_snapshots'), 'update')
                and not has_table_privilege('authenticated', to_regclass('public.treatment_plan_snapshots'), 'delete'), false)
union all
select 'the four guards (the freeze, the clinic, the hash) are there',
       (select count(*) from pg_trigger t join pg_class c on c.oid = t.tgrelid
         where not t.tgisinternal
           and t.tgname in ('treatment_plans_guard', 'treatment_plan_options_guard', 'treatment_plan_items_guard', 'treatment_plan_snapshots_guard')) = 4
union all
select 'at most one "Doctor recommends" per plan',
       exists (select 1 from pg_indexes where schemaname = 'public' and indexname = 'treatment_plan_options_one_recommendation')
union all
select 'present_treatment_plan: signed-in users may run it, anon may not',
       coalesce((select has_function_privilege('authenticated', p.oid, 'execute')
                        and not has_function_privilege('anon', p.oid, 'execute')
                   from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                  where n.nspname = 'public' and p.proname = 'present_treatment_plan'), false)
union all
select 'the audit log takes the four plan actions',
       coalesce((select pg_get_constraintdef(c.oid) like '%''plan_present''%'
                        and pg_get_constraintdef(c.oid) like '%''plan_accept''%'
                        and pg_get_constraintdef(c.oid) like '%''plan_version''%'
                        and pg_get_constraintdef(c.oid) like '%''plan_cancel''%'
                   from pg_constraint c
                  where c.conrelid = to_regclass('public.audit_log') and c.conname = 'audit_log_action_valid'), false);
