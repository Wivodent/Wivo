-- ============================================================================
-- READ ONLY. Is sql/170 there (signed database packages: adopt, the desktop
-- waits for its database, the daily check)? Paste whole into the SQL Editor
-- (the test copy first, then the clinic's project). It changes nothing. One
-- row per check; ok = false is missing. It shows no secret and no data.
-- ============================================================================

select 'adopt_approval: signed-in users may run it, anon may not' as check,
       coalesce((select has_function_privilege('authenticated', p.oid, 'execute')
                        and not has_function_privilege('anon', p.oid, 'execute')
                        and p.provolatile = 's'
                   from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                  where n.nspname = 'public' and p.proname = 'adopt_approval'), false) as ok
union all
select 'ledger_has: signed-in users may run it, anon may not, it only reads',
       coalesce((select has_function_privilege('authenticated', p.oid, 'execute')
                        and not has_function_privilege('anon', p.oid, 'execute')
                        and p.provolatile = 's'
                   from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                  where n.nspname = 'public' and p.proname = 'ledger_has'), false)
union all
select 'wivo_schedule_update_check: no app role may run it',
       coalesce((select not has_function_privilege('anon', p.oid, 'execute')
                        and not has_function_privilege('authenticated', p.oid, 'execute')
                        and not has_function_privilege('service_role', p.oid, 'execute')
                   from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                  where n.nspname = 'public' and p.proname = 'wivo_schedule_update_check'), false)
union all
select 'the daily check is scheduled exactly when this project is an instance',
       exists (select 1 from cron.job where jobname = 'wivo-update-check')
         = exists (select 1 from public.wivo_instance)
union all
select 'the ledger (sql/119) is still there and append-only',
       to_regclass('public.wivo_schema_migration') is not null
       and exists (select 1 from pg_trigger t where t.tgrelid = to_regclass('public.wivo_schema_migration')
                     and t.tgname = 'wivo_schema_migration_append_only');
