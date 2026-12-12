-- ============================================================================
-- READ ONLY. Is sql/173 there (the organisation row and the owner claim)?
-- Paste whole into the SQL Editor (the test copy first). It changes nothing.
-- One row per check; ok = false is missing. It shows no secret, no hash and
-- no data.
-- ============================================================================

select 'the claim table exists, with RLS on' as check,
       coalesce((select c.relrowsecurity from pg_class c
                  where c.oid = to_regclass('public.wivo_owner_claim')), false) as ok
union all
select 'no app role can read or write the claim table',
       to_regclass('public.wivo_owner_claim') is not null
       and not has_table_privilege('anon', 'public.wivo_owner_claim', 'select')
       and not has_table_privilege('authenticated', 'public.wivo_owner_claim', 'select')
       and not has_table_privilege('service_role', 'public.wivo_owner_claim', 'select')
       and not has_table_privilege('authenticated', 'public.wivo_owner_claim', 'update')
union all
select 'the claim table has the second-factor policy (sql/098)',
       exists (select 1 from pg_policy p where p.polrelid = to_regclass('public.wivo_owner_claim')
                 and p.polname = 'mfa_required')
union all
select 'the claim guard keeps the code and a use fixed',
       exists (select 1 from pg_trigger t where t.tgrelid = to_regclass('public.wivo_owner_claim')
                 and t.tgname = 'wivo_owner_claim_guard')
union all
select 'the six functions are there',
       (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
         where n.nspname = 'public'
           and p.proname in ('wivo_setup_clinic', 'wivo_claim_status', 'wivo_claim_try',
                             'wivo_claim_finish', 'wivo_claim_failed', 'wivo_claim_audit')) = 6
union all
select 'no app role can run them (only wivo-update, over its own connection)',
       not exists (
         select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
          cross join (values ('anon'), ('authenticated'), ('service_role')) r(role)
          where n.nspname = 'public'
            and p.proname in ('wivo_setup_clinic', 'wivo_claim_status', 'wivo_claim_try',
                              'wivo_claim_finish', 'wivo_claim_failed', 'wivo_claim_audit',
                              'wivo_claim_hash_matches')
            and has_function_privilege(r.role, p.oid, 'execute'))
union all
select 'the audit log takes setup and claim',
       coalesce((select pg_get_constraintdef(c.oid) like '%''setup''%'
                        and pg_get_constraintdef(c.oid) like '%''claim''%'
                   from pg_constraint c
                  where c.conrelid = to_regclass('public.audit_log')
                    and c.conname = 'audit_log_action_valid'), false);
