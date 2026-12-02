-- ============================================================================
-- Wivo - migration 169: Settings -> Devices
-- Run this ON ITS OWN, in a separate query, AFTER 168.
-- ============================================================================
--
-- WHAT
--   The clinic's owner and admins see every Wivo installation of their
--   clinic, desktop and phone: its version, build, where a desktop takes its
--   updates from, its platform, and when it was first and last seen
--   (docs/PLAN-SELF-SERVE-ONBOARDING.md 5.6 and 13, step 1). It is how a
--   clinic's move to the shared update channel is watched, machine by machine.
--
--   app_device_seen      one row per installation, in the clinic's own
--                        database only. Wivo cannot read it.
--   report_device_seen   "this installation is running": the app calls it at
--                        sign-in and now and then. Written at most once an
--                        hour per device, unless something it reports changed.
--   set_device_name      the owner names a device ("Reception PC").
--   remove_device        the owner removes one (it comes back if it runs again).
--
-- NO PERSONAL DATA. The installation id is a random number made by the app;
-- no user, no IP address, no host name, no browser string is kept.
--
-- An old build reports too: report_device_seen is added to
-- app_version_exempt() (sql/104), so a build below the clinic's minimum
-- version still shows on the list (that is the machine the owner is looking
-- for), and the report never turns into "Update Wivo".
--
-- Rows not seen for 365 days are deleted when a device of the same clinic
-- reports. A clinic keeps at most 500 devices; a new one beyond that is not
-- recorded.
--
-- Idempotent. Changes no existing data.

set lock_timeout = '10s';

-- -- The table -----------------------------------------------------------------
create table if not exists public.app_device_seen (
  org_id         uuid not null references public.clinics(id) on delete cascade,
  id             uuid not null,
  kind           text not null check (kind in ('desktop', 'phone')),
  version        text not null check (version ~ '^[0-9]{1,4}\.[0-9]{1,4}\.[0-9]{1,6}([-+][0-9A-Za-z.-]{1,30})?$'),
  build          text not null check (build ~ '^[a-z0-9][a-z0-9-]{0,39}$'),
  update_source  text check (update_source is null
                             or (char_length(update_source) between 1 and 200
                                 and update_source !~ '[[:cntrl:][:space:]]')),
  platform       text not null check (platform in ('win32', 'darwin', 'linux', 'ios', 'android', 'web')),
  name           text check (name is null or char_length(name) between 1 and 60),
  first_seen_at  timestamptz not null default now(),
  last_seen_at   timestamptz not null default now(),
  primary key (org_id, id)
);
create index if not exists app_device_seen_last_idx on public.app_device_seen (org_id, last_seen_at);

alter table public.app_device_seen enable row level security;

drop policy if exists "app_device_seen_select_admin" on public.app_device_seen;
create policy "app_device_seen_select_admin" on public.app_device_seen
  for select to authenticated
  using (org_id = public.my_org_id() and public.is_org_admin());
-- No insert, update or delete policy and no write grant: rows change only
-- through the three functions below, with the database's clock.

revoke all on public.app_device_seen from public, anon, authenticated;
grant select on public.app_device_seen to authenticated;

-- -- This installation is running ----------------------------------------------
/**
 * Records one installation of the caller's clinic. Returns true when a row
 * was written, false when nothing changed within the hour (or the clinic is
 * at its 500 devices and this one is new). Refuses what is not well formed.
 */
create or replace function public.report_device_seen(
  p_device uuid, p_kind text, p_version text, p_build text, p_update_source text, p_platform text)
returns boolean
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  v_org     uuid := public.my_org_id();
  v_source  text := nullif(btrim(coalesce(p_update_source, '')), '');
  v_written int;
begin
  if auth.uid() is null or v_org is null then
    raise exception 'Sign in first' using errcode = '42501';
  end if;
  if not public.has_mfa() then
    raise exception 'Sign in with your second factor first' using errcode = '42501', hint = 'mfa_required';
  end if;
  if p_device is null then
    raise exception 'A device needs its id' using errcode = '22023';
  end if;
  if p_kind is null or p_kind not in ('desktop', 'phone') then
    raise exception 'A device is a desktop or a phone' using errcode = '22023';
  end if;
  if p_version is null or p_version !~ '^[0-9]{1,4}\.[0-9]{1,4}\.[0-9]{1,6}([-+][0-9A-Za-z.-]{1,30})?$' then
    raise exception 'Not a version' using errcode = '22023';
  end if;
  if p_build is null or p_build !~ '^[a-z0-9][a-z0-9-]{0,39}$' then
    raise exception 'Not a build' using errcode = '22023';
  end if;
  if p_platform is null or p_platform not in ('win32', 'darwin', 'linux', 'ios', 'android', 'web') then
    raise exception 'Not a platform' using errcode = '22023';
  end if;
  -- A phone takes no desktop updates.
  if p_kind = 'phone' then
    v_source := null;
  elsif v_source is not null and (char_length(v_source) > 200 or v_source ~ '[[:cntrl:][:space:]]') then
    raise exception 'Not an update source' using errcode = '22023';
  end if;

  -- What has not been seen for a year goes (the index on org_id, last_seen_at).
  delete from public.app_device_seen
   where org_id = v_org and last_seen_at < now() - interval '365 days';

  -- At most 500 devices per clinic: a new one beyond that is not recorded.
  if not exists (select 1 from public.app_device_seen where org_id = v_org and id = p_device)
     and (select count(*) from public.app_device_seen where org_id = v_org) >= 500 then
    return false;
  end if;

  insert into public.app_device_seen (org_id, id, kind, version, build, update_source, platform)
  values (v_org, p_device, p_kind, p_version, p_build, v_source, p_platform)
  on conflict (org_id, id) do update
     set kind = excluded.kind, version = excluded.version, build = excluded.build,
         update_source = excluded.update_source, platform = excluded.platform,
         last_seen_at = now()
   where public.app_device_seen.last_seen_at < now() - interval '1 hour'
      or public.app_device_seen.kind is distinct from excluded.kind
      or public.app_device_seen.version is distinct from excluded.version
      or public.app_device_seen.build is distinct from excluded.build
      or public.app_device_seen.update_source is distinct from excluded.update_source
      or public.app_device_seen.platform is distinct from excluded.platform;
  get diagnostics v_written = row_count;
  return v_written > 0;
end;
$$;
revoke execute on function public.report_device_seen(uuid, text, text, text, text, text) from public, anon;
grant execute on function public.report_device_seen(uuid, text, text, text, text, text) to authenticated;

-- -- The owner names a device --------------------------------------------------
/** Owner or admin: a device's name; empty takes it away. */
create or replace function public.set_device_name(p_device uuid, p_name text)
returns void
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  v_org  uuid := public.my_org_id();
  v_name text := nullif(btrim(coalesce(p_name, '')), '');
begin
  if auth.uid() is null or v_org is null or not public.is_org_admin() then
    raise exception 'Only the owner or an admin can name a device' using errcode = '42501';
  end if;
  if not public.has_mfa() then
    raise exception 'Sign in with your second factor first' using errcode = '42501', hint = 'mfa_required';
  end if;
  if v_name is not null and char_length(v_name) > 60 then
    raise exception 'A device name has at most 60 characters' using errcode = '22023';
  end if;
  update public.app_device_seen set name = v_name where org_id = v_org and id = p_device;
  if found then
    perform public.audit(v_org, 'edit', 'device:' || p_device::text,
      jsonb_build_object('change', 'device_name', 'name', case when v_name is null then 'cleared' else 'set' end));
  end if;
end;
$$;
revoke execute on function public.set_device_name(uuid, text) from public, anon;
grant execute on function public.set_device_name(uuid, text) to authenticated;

-- -- The owner removes a device ------------------------------------------------
/** Owner or admin: a device off the list. It comes back if it runs again. */
create or replace function public.remove_device(p_device uuid)
returns void
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  v_org uuid := public.my_org_id();
begin
  if auth.uid() is null or v_org is null or not public.is_org_admin() then
    raise exception 'Only the owner or an admin can remove a device' using errcode = '42501';
  end if;
  if not public.has_mfa() then
    raise exception 'Sign in with your second factor first' using errcode = '42501', hint = 'mfa_required';
  end if;
  delete from public.app_device_seen where org_id = v_org and id = p_device;
  if found then
    perform public.audit(v_org, 'delete', 'device:' || p_device::text, jsonb_build_object('change', 'device_removed'));
  end if;
end;
$$;
revoke execute on function public.remove_device(uuid) from public, anon;
grant execute on function public.remove_device(uuid) to authenticated;

-- -- An old build still reports ------------------------------------------------
/** sql/104's list, with the device report: an old build shows on Settings -> Devices. */
create or replace function public.app_version_exempt()
returns text[]
language sql
immutable
set search_path = public
as $$
  -- An old phone keeps its notifications while it updates; an old build
  -- still says it is there (Settings -> Devices).
  select array['save_push_subscription', 'report_device_seen']
$$;

select public.ensure_mfa_policies();
select public.lock_anon_functions();

-- -- Verify (read only) ----------------------------------------------------------
-- sql/maintenance/check-app-devices.sql
