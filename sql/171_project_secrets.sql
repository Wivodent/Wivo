-- ============================================================================
-- Wivo - migration 171: secrets made inside the clinic's own project
-- Run this ON ITS OWN, in a separate query, AFTER 170.
-- Then, as a SEPARATE query:  notify pgrst, 'reload schema';
-- ============================================================================
--
-- docs/PLAN-SELF-SERVE-ONBOARDING.md 6.0 and 6.3, docs/ARCHITECTURE-INSTANCES.md
-- 5c ("a function reads its settings from the database (Vault), not from
-- function secrets"). NOTHING CHANGES FOR ANYONE TODAY: every function below
-- reads a Vault entry that only `wivo-update` makes, and only on a new
-- clinic's first install (the scheduled jobs' secret also when it adopts a
-- hand-built database). Projects without them work exactly as before.
--
-- The rule (product principle, onboarding 1): no secret is ever copied into
-- a clinic's project from outside. `wivo-update` makes them in the project,
-- and none is ever returned to anyone.
--
-- 1. wivo_make_secrets(functions_url, vapid_public, vapid_private): for
--    `wivo-update` only. Makes, each only where it is missing (never
--    replaced):
--      wivo_functions_url       this project's functions address (sql/077);
--      wivo_job_secret          a random secret for the scheduled jobs, made
--                               here by the database (64 hex characters);
--      wivo_vapid_public_key    the phone-push key pair, made by `wivo-update`
--      wivo_vapid_private_key   in this project (both, or neither).
--
-- 2. wivo_is_job_secret(token): is this the project's job secret? Compared as
--    SHA-256 digests. For `wivo-update` (over its own database connection)
--    and `send-notifications` (with the service key): a scheduled job proves
--    itself with the Vault's secret instead of a Supabase key.
--
-- 3. wivo_push_keys(): the push pair from the Vault, for `send-notifications`
--    (the service role only). Null when the Vault has none: the function then
--    uses its function secrets, as before.
--
-- 4. vapid_public_key(): the public push key from the Vault, for the apps,
--    which fall back to the key built into them when it is null. A public
--    value; read only (stable).
--
-- 5. wivo_first_install_finish(): for `wivo-update`'s first install on an
--    empty project, after every migration ran: removes the invoice job that
--    sql/052 points at Wivo's old production project, removes the stand-in
--    value sql/052 and 056 were given (a first install has no key to paste),
--    and schedules the notification job and the daily check with the job
--    secret.
--
-- No new table. Ends with lock_anon_functions().
-- Tests: sql/test/dbPackages.test.ts, supabase/functions/_shared/wivoUpdate.test.ts.
-- ============================================================================

set lock_timeout = '10s';

-- -- 1. Made inside the project -----------------------------------------------

/** The secrets a project makes for itself. Each only where it is missing; nothing is returned. */
create or replace function public.wivo_make_secrets(
  p_functions_url text, p_vapid_public text default null, p_vapid_private text default null)
returns void
language plpgsql
set search_path = public
as $$
begin
  if p_functions_url is not null
     and not exists (select 1 from vault.secrets where name = 'wivo_functions_url') then
    if p_functions_url !~ '^https://[a-z0-9.-]+(:[0-9]{1,5})?(/[A-Za-z0-9._/-]*)?$' then
      raise exception 'not a functions address' using errcode = '22023';
    end if;
    perform vault.create_secret(rtrim(p_functions_url, '/'), 'wivo_functions_url');
  end if;

  if not exists (select 1 from vault.secrets where name = 'wivo_job_secret') then
    perform vault.create_secret(encode(extensions.gen_random_bytes(32), 'hex'), 'wivo_job_secret');
  end if;

  if p_vapid_public is not null or p_vapid_private is not null then
    -- A P-256 public key (65 bytes) and private scalar (32 bytes), base64url.
    if coalesce(p_vapid_public !~ '^[A-Za-z0-9_-]{87}$' or p_vapid_private !~ '^[A-Za-z0-9_-]{43}$', true) then
      raise exception 'not a push key pair' using errcode = '22023';
    end if;
    if not exists (select 1 from vault.secrets where name in ('wivo_vapid_public_key', 'wivo_vapid_private_key')) then
      perform vault.create_secret(p_vapid_public, 'wivo_vapid_public_key');
      perform vault.create_secret(p_vapid_private, 'wivo_vapid_private_key');
    end if;
  end if;
end;
$$;

-- -- 2. The scheduled jobs' secret --------------------------------------------

/** Is `p_token` this project's job secret? False when there is none. */
create or replace function public.wivo_is_job_secret(p_token text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(length(p_token) between 32 and 200 and exists (
    select 1 from vault.decrypted_secrets s
     where s.name = 'wivo_job_secret'
       and extensions.digest(s.decrypted_secret, 'sha256') = extensions.digest(p_token, 'sha256')), false)
$$;

-- -- 3 and 4. The push keys -----------------------------------------------------

/** The push pair for send-notifications: null without both in the Vault. */
create or replace function public.wivo_push_keys()
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select case when k.pub is not null and k.priv is not null
              then jsonb_build_object('public', k.pub, 'private', k.priv) end
    from (select (select decrypted_secret from vault.decrypted_secrets where name = 'wivo_vapid_public_key' limit 1) as pub,
                 (select decrypted_secret from vault.decrypted_secrets where name = 'wivo_vapid_private_key' limit 1) as priv) k
$$;

/** The public push key the apps subscribe with. Null: the app uses the one built into it. */
create or replace function public.vapid_public_key()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select decrypted_secret from vault.decrypted_secrets where name = 'wivo_vapid_public_key' limit 1
$$;

-- -- 5. The end of a first install ----------------------------------------------

/**
 * After a first install ran every migration on an empty project. Only where
 * this project is an instance and its job secret exists, so it changes
 * nothing on a database set up by hand.
 */
create or replace function public.wivo_first_install_finish()
returns void
language plpgsql
set search_path = public
as $fn$
begin
  if not exists (select 1 from public.wivo_instance)
     or not exists (select 1 from vault.secrets where name = 'wivo_job_secret') then
    raise exception 'not a first install' using errcode = '42501';
  end if;

  -- sql/052 wrote Wivo's old production address into this job.
  perform cron.unschedule('wivo-send-invoices')
    where exists (select 1 from cron.job where jobname = 'wivo-send-invoices');

  -- The stand-in sql/052 and 056 were given in place of a pasted key.
  delete from vault.secrets
   where id in (select id from vault.decrypted_secrets
                 where name = 'wivo_service_role_key' and decrypted_secret = 'eyJ.wivo-first-install.no-key');

  -- sql/077's job, with the project's own job secret.
  perform cron.unschedule('wivo-send-notifications')
    where exists (select 1 from cron.job where jobname = 'wivo-send-notifications');
  perform cron.schedule(
    'wivo-send-notifications',
    '* * * * *',
    $job$
    select net.http_post(
      url := (select decrypted_secret from vault.decrypted_secrets where name = 'wivo_functions_url') || '/send-notifications',
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'wivo_job_secret')
      ),
      body := '{}'::jsonb,
      timeout_milliseconds := 30000
    )
    where exists (select 1 from vault.decrypted_secrets where name = 'wivo_functions_url');
    $job$
  );

  perform public.wivo_schedule_update_check();
end;
$fn$;

-- -- Who may run what ---------------------------------------------------------

revoke execute on function public.wivo_make_secrets(text, text, text) from public, anon, authenticated, service_role;
revoke execute on function public.wivo_first_install_finish() from public, anon, authenticated, service_role;
revoke execute on function public.wivo_is_job_secret(text) from public, anon, authenticated;
grant execute on function public.wivo_is_job_secret(text) to service_role;
revoke execute on function public.wivo_push_keys() from public, anon, authenticated;
grant execute on function public.wivo_push_keys() to service_role;
revoke execute on function public.vapid_public_key() from public, anon;
grant execute on function public.vapid_public_key() to authenticated;

select public.lock_anon_functions();

-- -- Verify (read only) ----------------------------------------------------------
-- sql/maintenance/check-project-secrets.sql
