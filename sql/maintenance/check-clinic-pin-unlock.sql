-- ============================================================================
-- READ ONLY. Is sql/196 there (a colleague's PIN unlocks the kiosk and the
-- idle Accept screen)? Paste whole into the SQL Editor (the test copy first),
-- AFTER 196. It changes nothing. One row per check; ok = false is missing or
-- wrong. No PIN, hash or person is shown: only counts.
-- ============================================================================

select 'pin_unlock_tries is there, with row level security' as check,
       coalesce((select c.relrowsecurity from pg_class c join pg_namespace n on n.oid = c.relnamespace
                  where n.nspname = 'public' and c.relname = 'pin_unlock_tries'), false) as ok
union all
select 'nobody signed in or anon reads or writes the tries',
       not has_table_privilege('authenticated', 'public.pin_unlock_tries', 'select')
       and not has_table_privilege('authenticated', 'public.pin_unlock_tries', 'update')
       and not has_table_privilege('anon', 'public.pin_unlock_tries', 'select')
union all
select 'check_clinic_pin and log_password_unlock for signed-in users, not anon',
       has_function_privilege('authenticated', 'public.check_clinic_pin(text, uuid, text, uuid)', 'execute')
       and has_function_privilege('authenticated', 'public.log_password_unlock(uuid, text)', 'execute')
       and not has_function_privilege('anon', 'public.check_clinic_pin(text, uuid, text, uuid)', 'execute')
       and not has_function_privilege('anon', 'public.log_password_unlock(uuid, text)', 'execute')
union all
select 'may_write_plans_as is internal (no one calls it directly)',
       not has_function_privilege('authenticated', 'public.may_write_plans_as(uuid, uuid)', 'execute')
       and not has_function_privilege('anon', 'public.may_write_plans_as(uuid, uuid)', 'execute')
union all
select 'check_clinic_pin is volatile (it counts the tries)',
       (select provolatile = 'v' from pg_proc where oid = 'public.check_clinic_pin(text, uuid, text, uuid)'::regprocedure)
union all
select 'the audit log takes pin_unlock',
       pg_get_constraintdef((select oid from pg_constraint where conname = 'audit_log_action_valid')) like '%pin_unlock%'
union all
select 'check_my_pin (sql/192) is still there for older builds',
       to_regprocedure('public.check_my_pin(text)') is not null
union all
select 'unlocks logged so far: ' || (select count(*) from public.audit_log where action = 'pin_unlock')::text, true;
