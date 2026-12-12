-- ============================================================================
-- READ ONLY. Is sql/199 there (the package discount's cap held by the
-- database; an owner or admin goes above it with a reason, audited)?
-- Paste whole into the SQL Editor (the test copy first), AFTER 199. It
-- changes nothing. One row per check; ok = false is missing or wrong.
-- ============================================================================

select 'treatment_plan_options has discount_reason' as check,
       exists (select 1 from information_schema.columns
                where table_schema = 'public' and table_name = 'treatment_plan_options' and column_name = 'discount_reason') as ok
union all
select 'the reason is 3 to 200 characters',
       exists (select 1 from pg_constraint where conname = 'treatment_plan_options_discount_reason_len'
                  and conrelid = 'public.treatment_plan_options'::regclass)
union all
select 'the check runs after each insert and update of an option',
       exists (select 1 from pg_trigger t where t.tgname = 'treatment_plan_options_discount_check'
                  and t.tgrelid = 'public.treatment_plan_options'::regclass and not t.tgisinternal)
union all
select 'the check refuses everyone but an owner or admin, and asks for a reason',
       coalesce((select pg_get_functiondef(p.oid) like '%is_org_admin()%' and pg_get_functiondef(p.oid) like '%discount_reason_required%'
                   from pg_proc p where p.oid = to_regprocedure('public.treatment_plan_options_discount_check()')), false)
union all
select 'the audit log takes plan_discount_over',
       coalesce((select pg_get_constraintdef(c.oid) like '%plan_discount_over%'
                   from pg_constraint c where c.conname = 'audit_log_action_valid' and c.conrelid = 'public.audit_log'::regclass), false)
union all
select 'neither function runs for a signed-in user or anon',
       not has_function_privilege('authenticated', 'public.treatment_plan_discount_max(uuid)', 'execute')
       and not has_function_privilege('anon', 'public.treatment_plan_discount_max(uuid)', 'execute')
       and not has_function_privilege('authenticated', 'public.treatment_plan_options_discount_check()', 'execute')
union all
select 'options above the clinic''s cap now: '
       || (select count(*) from public.treatment_plan_options o
            where o.discount_pct > public.treatment_plan_discount_max(o.org_id))::text, true;
