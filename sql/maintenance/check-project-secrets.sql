-- ============================================================================
-- READ ONLY. Is sql/171 there (secrets made inside the clinic's own project)?
-- Paste whole into the SQL Editor (the test copy first, then the clinic's
-- project). It changes nothing. One row per check; ok = false is missing.
-- It names Vault entries only by whether they exist, never their values.
-- ============================================================================

select 'wivo_make_secrets and wivo_first_install_finish: no app role may run them' as check,
       (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
         where n.nspname = 'public' and p.proname in ('wivo_make_secrets', 'wivo_first_install_finish')
           and not has_function_privilege('anon', p.oid, 'execute')
           and not has_function_privilege('authenticated', p.oid, 'execute')
           and not has_function_privilege('service_role', p.oid, 'execute')) = 2 as ok
union all
select 'wivo_is_job_secret and wivo_push_keys: the service role only',
       (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
         where n.nspname = 'public' and p.proname in ('wivo_is_job_secret', 'wivo_push_keys')
           and has_function_privilege('service_role', p.oid, 'execute')
           and not has_function_privilege('anon', p.oid, 'execute')
           and not has_function_privilege('authenticated', p.oid, 'execute')) = 2
union all
select 'vapid_public_key: signed-in users may run it, anon may not, it only reads',
       coalesce((select has_function_privilege('authenticated', p.oid, 'execute')
                        and not has_function_privilege('anon', p.oid, 'execute')
                        and p.provolatile = 's'
                   from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                  where n.nspname = 'public' and p.proname = 'vapid_public_key'), false)
union all
select 'the push pair in the Vault: both or neither',
       (select count(*) from vault.secrets where name in ('wivo_vapid_public_key', 'wivo_vapid_private_key')) in (0, 2)
union all
select 'no stand-in key left from a first install',
       not exists (select 1 from vault.decrypted_secrets
                    where name = 'wivo_service_role_key' and decrypted_secret = 'eyJ.wivo-first-install.no-key');
