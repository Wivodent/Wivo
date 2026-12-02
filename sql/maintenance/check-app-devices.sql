-- ============================================================================
-- READ ONLY. Is sql/169 there (Settings -> Devices)? Paste whole into the SQL
-- Editor (the test copy first, then the clinic's project). It changes
-- nothing. One row per check; ok = false is missing. It shows no device.
-- ============================================================================

select 'the table app_device_seen' as check,
       to_regclass('public.app_device_seen') is not null as ok
union all
select 'its row security is on',
       coalesce((select c.relrowsecurity from pg_class c join pg_namespace n on n.oid = c.relnamespace
                  where n.nspname = 'public' and c.relname = 'app_device_seen'), false)
union all
select 'only the owner and admins read it',
       exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'app_device_seen'
                 and policyname = 'app_device_seen_select_admin' and qual like '%is_org_admin()%')
union all
select 'nothing without the second factor (sql/098)',
       exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'app_device_seen'
                 and permissive = 'RESTRICTIVE')
union all
select 'signed-in users cannot write it directly',
       coalesce(not has_table_privilege('authenticated', to_regclass('public.app_device_seen'), 'insert')
                and not has_table_privilege('authenticated', to_regclass('public.app_device_seen'), 'update')
                and not has_table_privilege('authenticated', to_regclass('public.app_device_seen'), 'delete'), false)
union all
select 'report_device_seen: signed-in users may run it, anon may not',
       coalesce((select has_function_privilege('authenticated', p.oid, 'execute')
                        and not has_function_privilege('anon', p.oid, 'execute')
                   from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                  where n.nspname = 'public' and p.proname = 'report_device_seen'), false)
union all
select 'set_device_name and remove_device are there',
       (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
         where n.nspname = 'public' and p.proname in ('set_device_name', 'remove_device')) = 2
union all
select 'an old build still reports (app_version_exempt)',
       'report_device_seen' = any (public.app_version_exempt());
