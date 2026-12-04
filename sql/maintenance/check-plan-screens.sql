-- ============================================================================
-- READ ONLY. Is sql/202 there (a treatment plan on a second screen, by QR
-- code)? Paste whole into the SQL Editor (the test copy first), AFTER 202.
-- It changes nothing. One row per check; ok = false is missing or wrong.
-- Then how many codes are live now (a number only, never a token or a plan).
-- ============================================================================

select 'plan_screens is there, with RLS on' as check,
       exists (select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace
                where n.nspname = 'public' and c.relname = 'plan_screens' and c.relrowsecurity) as ok
union all
select 'plan_screens keeps the token''s hash only (no token column)',
       exists (select 1 from information_schema.columns
                where table_schema = 'public' and table_name = 'plan_screens' and column_name = 'token_hash')
       and not exists (select 1 from information_schema.columns
                        where table_schema = 'public' and table_name = 'plan_screens' and column_name = 'token')
union all
select 'nobody signed in writes plan_screens directly',
       not has_table_privilege('authenticated', 'public.plan_screens', 'insert')
       and not has_table_privilege('authenticated', 'public.plan_screens', 'update')
       and not has_table_privilege('authenticated', 'public.plan_screens', 'delete')
       and not has_table_privilege('anon', 'public.plan_screens', 'select')
union all
select 'plan_screens is in the realtime publication',
       exists (select 1 from pg_publication_tables
                where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'plan_screens')
union all
select 'the audit log takes plan_screen',
       pg_get_constraintdef((select oid from pg_constraint where conname = 'audit_log_action_valid')) like '%plan_screen%'
union all
select 'the PC''s functions: start, push, stop (signed in only)',
       (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
         where n.nspname = 'public' and p.proname in ('start_plan_screen', 'push_plan_screen', 'stop_plan_screen')
           and has_function_privilege('authenticated', p.oid, 'execute')
           and not has_function_privilege('anon', p.oid, 'execute')) = 3
union all
select 'the device''s functions: read, choose (the Edge Function''s service key only)',
       (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
         where n.nspname = 'public' and p.proname in ('plan_screen_read', 'plan_screen_choose')
           and has_function_privilege('service_role', p.oid, 'execute')
           and not has_function_privilege('authenticated', p.oid, 'execute')
           and not has_function_privilege('anon', p.oid, 'execute')) = 2
union all
select 'every code lasts at most 2 hours',
       not exists (select 1 from public.plan_screens where expires_at > created_at + interval '2 hours')
union all
select 'codes live now: ' || count(*) filter (where revoked_at is null and expires_at > now()), true
  from public.plan_screens;
