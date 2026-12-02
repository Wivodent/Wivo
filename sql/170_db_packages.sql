-- ============================================================================
-- Wivo - migration 170: signed database packages (adopt, the desktop waits,
-- the daily check)
-- Run this ON ITS OWN, in a separate query, AFTER 169.
-- Then, as a SEPARATE query:  notify pgrst, 'reload schema';
-- ============================================================================
--
-- docs/DB-UPDATES-PLAN.md 2 and 6, docs/ARCHITECTURE-INSTANCES.md 5b.
-- NOTHING CHANGES FOR ANYONE TODAY. Until a project is a clinic's own
-- instance (wivo_instance has its row, sql/119), the two app functions below
-- answer "not set up" and the scheduled check is not scheduled.
--
-- 1. adopt_approval(): for `wivo-update`'s one-time "adopt" of a database
--    that was built by hand (Dentiks). Called with the person's own token:
--    their id, their clinic, whether they are its owner, whether their
--    authenticator code is under 5 minutes old (sql/120), and whether this
--    project is already an instance. Null without the second factor.
--    The app reads it too: Settings -> Updates shows "Set up database
--    updates" to the owner of a database that is not an instance yet.
--
-- 2. ledger_has(file): has this database installed migration `file` through
--    a signed package? A desktop update whose release needs a migration
--    (its `schema`) stays staged until the answer is yes, so the database is
--    always updated first. Null when the project is not an instance: then the
--    desktop does not wait (migrations are still applied by hand there).
--    Read only (stable): it is not a save, and works on any app version.
--
-- 3. wivo_schedule_update_check(): the daily check of Wivo's signed list
--    (pg_cron, 03:23 UTC, `{ "action": "check" }` to this project's own
--    `wivo-update`). Scheduled only on an instance: here if this project
--    already is one, else by `wivo-update` when it adopts the database or
--    makes the first install. A check installs nothing. It authenticates with
--    the project's own job secret from the Vault (sql/171), or, where that is
--    missing, the service key the other jobs use (sql/052, 077).
--
-- No new table. The functions in 3 are for `wivo-update` and the database
-- owner only: no app role may run them.
-- Tests: supabase/functions/_shared/wivoUpdate.test.ts (adopt, the check),
-- sql/test/dbPackages.test.ts.
-- ============================================================================

set lock_timeout = '10s';

-- -- 1. Who may adopt --------------------------------------------------------

/**
 * For `wivo-update`'s adopt step, called as the person. The owner of their
 * clinic, with a fresh code, and only while no instance exists.
 */
create or replace function public.adopt_approval()
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select case when public.has_mfa() then jsonb_build_object(
    'user_id',   auth.uid(),
    'clinic_id', public.my_clinic_id(),
    'owner',     exists (select 1 from public.profiles p
                          where p.id = auth.uid() and p.clinic_id is not null
                            and p.clinic_id = public.my_clinic_id()
                            and (p.role = 'owner' or p.org_role = 'owner')),
    'fresh',     public.fresh_second_factor(300),
    'instance',  exists (select 1 from public.wivo_instance)) end
$$;

-- -- 2. The desktop waits for its database ------------------------------------

/**
 * Has a signed package installed this migration here? `p_file` is a file
 * name (`170_db_packages.sql`, as a release's `schema` names it) or a
 * package path (`migrations/170_db_packages.sql`). Null when this project is
 * not an instance.
 */
create or replace function public.ledger_has(p_file text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select case
    when not exists (select 1 from public.wivo_instance) then null
    else exists (select 1 from public.wivo_schema_migration m
                  where m.file = case when p_file like 'migrations/%' then p_file
                                      else 'migrations/' || p_file end)
  end
$$;

-- -- 3. The daily check -------------------------------------------------------

/**
 * (Re)schedules the daily check, on an instance only. Idempotent. The job
 * does nothing without the functions address in the Vault (sql/077) or
 * without an instance.
 */
create or replace function public.wivo_schedule_update_check()
returns void
language plpgsql
set search_path = public
as $fn$
begin
  if not exists (select 1 from public.wivo_instance) then
    return;
  end if;
  perform cron.unschedule('wivo-update-check')
    where exists (select 1 from cron.job where jobname = 'wivo-update-check');
  perform cron.schedule(
    'wivo-update-check',
    '23 3 * * *',
    $job$
    select net.http_post(
      url := (select decrypted_secret from vault.decrypted_secrets where name = 'wivo_functions_url') || '/wivo-update',
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'Authorization', 'Bearer ' || coalesce(
          (select decrypted_secret from vault.decrypted_secrets where name = 'wivo_job_secret'),
          (select decrypted_secret from vault.decrypted_secrets where name = 'wivo_service_role_key'))
      ),
      body := '{"action":"check"}'::jsonb,
      timeout_milliseconds := 60000
    )
    where exists (select 1 from vault.decrypted_secrets where name = 'wivo_functions_url')
      and exists (select 1 from public.wivo_instance);
    $job$
  );
end;
$fn$;

-- On a project that already is an instance, the check starts now.
select public.wivo_schedule_update_check() where exists (select 1 from public.wivo_instance);

-- -- Who may run what ---------------------------------------------------------

revoke execute on function public.adopt_approval() from public, anon;
grant execute on function public.adopt_approval() to authenticated;
revoke execute on function public.ledger_has(text) from public, anon;
grant execute on function public.ledger_has(text) to authenticated;
revoke execute on function public.wivo_schedule_update_check() from public, anon, authenticated, service_role;

select public.lock_anon_functions();

-- -- Verify (read only) ----------------------------------------------------------
-- sql/maintenance/check-db-packages.sql
