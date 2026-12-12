-- ============================================================================
-- READ ONLY. Is sql/192 there (each person's kiosk PIN)? Paste whole into the
-- SQL Editor (the test copy first), AFTER 192. It changes nothing.
-- One row per check; ok = false is missing or wrong. No PIN, hash or person
-- is shown: only how many people have set one.
-- ============================================================================

select 'staff_pins is there, with row level security' as check,
       coalesce((select c.relrowsecurity from pg_class c join pg_namespace n on n.oid = c.relnamespace
                  where n.nspname = 'public' and c.relname = 'staff_pins'), false) as ok
union all
select 'nobody signed in or anon reads or writes the table itself',
       not has_table_privilege('authenticated', 'public.staff_pins', 'select')
       and not has_table_privilege('authenticated', 'public.staff_pins', 'insert')
       and not has_table_privilege('authenticated', 'public.staff_pins', 'update')
       and not has_table_privilege('anon', 'public.staff_pins', 'select')
union all
select 'set_my_pin, my_pin_set and check_my_pin for signed-in users, not anon',
       has_function_privilege('authenticated', 'public.set_my_pin(text)', 'execute')
       and has_function_privilege('authenticated', 'public.my_pin_set()', 'execute')
       and has_function_privilege('authenticated', 'public.check_my_pin(text)', 'execute')
       and not has_function_privilege('anon', 'public.check_my_pin(text)', 'execute')
       and not has_function_privilege('anon', 'public.set_my_pin(text)', 'execute')
union all
select 'my_pin_set is stable (a read), check_my_pin volatile (it counts the tries)',
       (select provolatile = 's' from pg_proc where oid = 'public.my_pin_set()'::regprocedure)
       and (select provolatile = 'v' from pg_proc where oid = 'public.check_my_pin(text)'::regprocedure)
union all
select 'every PIN is a 64-character hash, with its person''s clinic',
       not exists (select 1 from public.staff_pins s join public.profiles p on p.id = s.user_id
                    where s.pin_hash !~ '^[0-9a-f]{64}$' or s.org_id is distinct from p.clinic_id)
union all
select 'people with a PIN: ' || (select count(*) from public.staff_pins)::text, true;
