-- ============================================================================
-- Wivo - migration 173: the clinic's organisation row and the owner claim
-- Run this ON ITS OWN, in a separate query, AFTER 172.
-- Then, as a SEPARATE query:  notify pgrst, 'reload schema';
-- ============================================================================
--
-- docs/PLAN-SELF-SERVE-ONBOARDING.md 6.3 step 6 (the organisation row and its
-- audit record) and 6.5 (the first owner). NOTHING CHANGES FOR ANYONE TODAY:
-- everything below is reached only through `wivo-update` on a project set up
-- by the first install (sql/171) with the one-time setup secret. A project
-- built by hand (Dentiks, the test copy) never gets a claim, and all of this
-- answers "nothing to claim" there.
--
-- The product rule (onboarding 1): the owner sets their own password on their
-- own computer, and Wivo never sees it. The provisioning side makes a claim
-- code, gives it to the buyer, and sends ONLY its SHA-256 here. The code
-- itself is never stored anywhere.
--
-- 1. public.wivo_owner_claim: one row per organisation that waits for its
--    first owner: the code's hash, when it was made, the wrong tries, the
--    lock, and when and by whom it was used. org_id, RLS on with no policy
--    for any app role, every privilege revoked from anon, authenticated and
--    service_role: only `wivo-update` reads or writes it, over the project's
--    own database connection, through the functions below. The hash and the
--    time it was made never change; a use is never undone.
--
-- 2. wivo_setup_clinic(org, name, code prefix, country, language, hash):
--    onboarding 6.3 step 6. Once the first install has made this project an
--    instance with no clinic yet: the organisation row with the id the
--    provisioning side chose (the licence names it), NO owner; the instance
--    claimed for it (sql/119 wivo_instance_claim); the claim's hash; and the
--    setup in the clinic's own audit log (action 'setup'). Asked again for
--    the same organisation it changes nothing and answers 'already', so a
--    retried provisioning step is harmless (onboarding 6.3).
--
-- 3. wivo_claim_status(org): 'none', 'open' (with when it expires), 'owned',
--    'locked' (with until when) or 'expired'. Read only (stable). Never the
--    hash. For the app's question before sign-in, through `wivo-update`.
--
-- 4. wivo_claim_try(org, hash): one attempt, under the claim row's lock.
--    'none' (nothing to claim: not recorded, the organisation is the
--    caller's guess), 'owned', 'locked', 'expired' (each recorded), 'wrong'
--    (recorded; the third wrong code in a row locks claiming for an hour) or
--    'match' (nothing written yet: `wivo-update` now creates the account and
--    calls 5 in the same transaction). The hashes are compared as digests of
--    digests, so the time taken says nothing about the stored one (as
--    sql/171 wivo_is_job_secret).
--
-- 5. wivo_claim_finish(org, hash, user): checks everything in 4 again, then
--    the new account becomes the organisation's owner (profile: the clinic,
--    role and org_role 'owner'), the claim is used for good, and the claim is
--    recorded with the owner as the one who did it. Refused when the
--    organisation has an owner, the claim is used, locked or expired, the
--    hash does not match, or the account is not a new one without a clinic.
--
-- 6. wivo_claim_failed(org, reason): the code was right but the account
--    could not be made (the address already has an account, the password was
--    refused, or the auth server failed). Recorded; the claim stays open.
--
-- Every attempt is in the clinic's own audit log (action 'claim', object
-- 'claim', detail.result), with no password, no code and no hash. The
-- address typed is not recorded either: an attempt that fails is anyone's.
--
-- Who may run what: the functions in 2-6 run for `wivo-update` only, over the
-- project's own database connection. NO app role may run them, not even
-- service_role, and nothing new is callable with the anon key: the claim's
-- only door before sign-in is the Edge Function.
--
-- Ends with ensure_mfa_policies() (a new table) and lock_anon_functions().
-- Tests: sql/test/ownerClaim.test.ts,
-- supabase/functions/_shared/ownerClaim.test.ts.
-- ============================================================================

set lock_timeout = '10s';

-- -- The audit actions: 'setup' (6.3 step 6) and 'claim' (6.5) --------------------

alter table public.audit_log drop constraint if exists audit_log_action_valid;
alter table public.audit_log add constraint audit_log_action_valid
  check (action in ('view', 'download', 'upload', 'share', 'unshare', 'stage_move',
                    'partnership', 'export', 'question', 'delete', 'restore', 'stock_override',
                    'mfa_added', 'mfa_removed', 'mfa_reset', 'account_deleted',
                    'create', 'edit', 'permission', 'file_deleted', 'update',
                    'stage_start', 'stage_edit', 'password_set', 'purge', 'cancel', 'credit',
                    'stage_done', 'step_pay_edit', 'convert_step', 'link_jobs',
                    'setup', 'claim'));

-- -- 1. The table -----------------------------------------------------------------

create table if not exists public.wivo_owner_claim (
  org_id        uuid primary key references public.clinics(id) on delete cascade,
  code_sha256   text not null check (code_sha256 ~ '^[0-9a-f]{64}$'),
  created_at    timestamptz not null default now(),
  wrong_count   int not null default 0 check (wrong_count between 0 and 3),
  locked_until  timestamptz,
  used_at       timestamptz,
  -- No foreign key: the record outlives the account (as sql/115).
  used_by       uuid,
  constraint wivo_owner_claim_used check ((used_at is null) = (used_by is null))
);

alter table public.wivo_owner_claim enable row level security;
revoke all on public.wivo_owner_claim from public, anon, authenticated, service_role;

/** The hash and the time it was made never change; a use is never undone. */
create or replace function public.wivo_owner_claim_guard()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.org_id is distinct from old.org_id
     or new.code_sha256 is distinct from old.code_sha256
     or new.created_at is distinct from old.created_at
     or (old.used_at is not null and (new.used_at is distinct from old.used_at
                                      or new.used_by is distinct from old.used_by)) then
    raise exception 'wivo_owner_claim: the code and its time never change, and a use is never undone'
      using errcode = '42501';
  end if;
  return new;
end;
$$;

drop trigger if exists wivo_owner_claim_guard on public.wivo_owner_claim;
create trigger wivo_owner_claim_guard before update on public.wivo_owner_claim
  for each row execute function public.wivo_owner_claim_guard();

-- -- 2. The organisation row (onboarding 6.3 step 6) --------------------------------

create or replace function public.wivo_setup_clinic(
  p_org uuid, p_name text, p_code_prefix text, p_country text, p_language text, p_code_sha256 text)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_instance_org uuid;
  v_name         text := btrim(coalesce(p_name, ''));
  v_prefix       text := nullif(upper(btrim(coalesce(p_code_prefix, ''))), '');
  v_country      text := upper(btrim(coalesce(p_country, '')));
  v_created      timestamptz;
begin
  if not exists (select 1 from public.wivo_instance) then
    raise exception 'not an instance: the first install comes first' using errcode = '42501';
  end if;
  select org_id into v_instance_org from public.wivo_instance;
  -- A retry of the same step: nothing changes.
  if v_instance_org = p_org then
    return 'already';
  end if;
  if v_instance_org is not null then
    raise exception 'this project already belongs to another clinic' using errcode = '42501';
  end if;
  if exists (select 1 from public.clinics) then
    raise exception 'this project already has a clinic' using errcode = '42501';
  end if;

  if p_org is null then
    raise exception 'no organisation id' using errcode = '22023';
  end if;
  if length(v_name) not between 1 and 200 then
    raise exception 'the name must be 1 to 200 characters' using errcode = '22023';
  end if;
  if v_prefix is not null and v_prefix !~ '^[A-Z][A-Z0-9]{1,5}$' then
    raise exception 'not a job code prefix' using errcode = '22023';
  end if;
  if v_country !~ '^[A-Z]{2}$' then
    raise exception 'not a country code' using errcode = '22023';
  end if;
  if coalesce(p_language, '') not in ('en', 'et', 'ru') then
    raise exception 'not a language Wivo has' using errcode = '22023';
  end if;
  if coalesce(p_code_sha256, '') !~ '^[0-9a-f]{64}$' then
    raise exception 'not a claim code hash' using errcode = '22023';
  end if;

  -- No owner: created_by stays empty (no one is signed in here).
  insert into public.clinics (id, name, country, default_language, code_prefix)
  values (p_org, v_name, v_country, p_language, v_prefix);
  perform public.wivo_instance_claim(p_org);
  insert into public.wivo_owner_claim (org_id, code_sha256) values (p_org, p_code_sha256)
  returning created_at into v_created;

  insert into public.audit_log (org_id, user_id, action, object, detail)
  values (p_org, null, 'setup', 'setup', jsonb_build_object(
    'step', 'clinic',
    'name', v_name,
    'country', v_country,
    'language', p_language,
    'code_prefix', (select code_prefix from public.clinics where id = p_org),
    'claim_expires', v_created + interval '14 days'));
  return 'created';
end;
$$;

-- -- 3. The state of a claim ---------------------------------------------------------

/** 'none', 'open', 'owned', 'locked' or 'expired', with the time that matters. Never the hash. */
create or replace function public.wivo_claim_status(p_org uuid)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select case
    when c.org_id is null then jsonb_build_object('state', 'none')
    when c.used_at is not null
      or exists (select 1 from public.profiles p
                  where p.clinic_id = c.org_id and (p.role = 'owner' or p.org_role = 'owner'))
      then jsonb_build_object('state', 'owned')
    when c.locked_until > now() then jsonb_build_object('state', 'locked', 'until', c.locked_until)
    when c.created_at <= now() - interval '14 days' then jsonb_build_object('state', 'expired')
    else jsonb_build_object('state', 'open', 'expires', c.created_at + interval '14 days')
  end
  from (select 1) one
  left join public.wivo_owner_claim c on c.org_id = p_org
$$;

/** One claim attempt in the clinic's audit log: the result only, never a password, code, hash or address. */
create or replace function public.wivo_claim_audit(p_org uuid, p_user uuid, p_detail jsonb)
returns void
language sql
security definer
set search_path = public
as $$
  insert into public.audit_log (org_id, user_id, action, object, detail)
  values (p_org, p_user, 'claim', 'claim', p_detail)
$$;

/** Do the two hashes match? Digests of digests: the time taken says nothing about the stored one. */
create or replace function public.wivo_claim_hash_matches(p_given text, p_stored text)
returns boolean
language sql
immutable
set search_path = public
as $$
  select coalesce(extensions.digest(p_given, 'sha256') = extensions.digest(p_stored, 'sha256'), false)
$$;

-- -- 4. One attempt -----------------------------------------------------------------

create or replace function public.wivo_claim_try(p_org uuid, p_code_sha256 text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_state  jsonb;
  v_stored text;
  v_wrong  int;
  v_until  timestamptz;
begin
  if coalesce(p_code_sha256, '') !~ '^[0-9a-f]{64}$' then
    raise exception 'not a claim code hash' using errcode = '22023';
  end if;
  -- One attempt at a time per organisation.
  select code_sha256 into v_stored from public.wivo_owner_claim where org_id = p_org for update;
  v_state := public.wivo_claim_status(p_org);

  if v_state->>'state' = 'none' then
    return jsonb_build_object('result', 'none');
  end if;
  if v_state->>'state' in ('owned', 'locked', 'expired') then
    perform public.wivo_claim_audit(p_org, null, jsonb_build_object('result', v_state->>'state'));
    return jsonb_build_object('result', v_state->>'state') || (v_state - 'state');
  end if;

  if public.wivo_claim_hash_matches(p_code_sha256, v_stored) then
    return jsonb_build_object('result', 'match');
  end if;

  update public.wivo_owner_claim set wrong_count = wrong_count + 1
   where org_id = p_org returning wrong_count into v_wrong;
  if v_wrong >= 3 then
    v_until := now() + interval '1 hour';
    update public.wivo_owner_claim set wrong_count = 0, locked_until = v_until where org_id = p_org;
    perform public.wivo_claim_audit(p_org, null,
      jsonb_build_object('result', 'wrong_code', 'locked_until', v_until));
    return jsonb_build_object('result', 'locked', 'until', v_until);
  end if;
  perform public.wivo_claim_audit(p_org, null,
    jsonb_build_object('result', 'wrong_code', 'tries_left', 3 - v_wrong));
  return jsonb_build_object('result', 'wrong', 'tries_left', 3 - v_wrong);
end;
$$;

-- -- 5. The new owner ----------------------------------------------------------------

create or replace function public.wivo_claim_finish(p_org uuid, p_code_sha256 text, p_user uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_stored text;
begin
  select code_sha256 into v_stored from public.wivo_owner_claim where org_id = p_org for update;
  if v_stored is null or public.wivo_claim_status(p_org)->>'state' <> 'open'
     or not public.wivo_claim_hash_matches(p_code_sha256, v_stored) then
    raise exception 'this clinic cannot be claimed' using errcode = '42501';
  end if;
  if not exists (select 1 from public.profiles where id = p_user and clinic_id is null) then
    raise exception 'not a new account' using errcode = '42501';
  end if;

  -- Run over the database's own connection: no one is signed in, so the
  -- profile guard (sql/070) lets this through.
  update public.profiles
     set clinic_id = p_org, role = 'owner', org_role = 'owner', removed_from = null
   where id = p_user;
  update public.clinics set created_by = p_user where id = p_org;
  update public.wivo_owner_claim
     set used_at = now(), used_by = p_user, wrong_count = 0, locked_until = null
   where org_id = p_org;
  perform public.wivo_claim_audit(p_org, p_user, jsonb_build_object('result', 'claimed'));
end;
$$;

-- -- 6. The code was right, the account could not be made ----------------------------

create or replace function public.wivo_claim_failed(p_org uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if exists (select 1 from public.wivo_owner_claim where org_id = p_org) then
    perform public.wivo_claim_audit(p_org, null, jsonb_build_object('result', 'failed',
      'reason', case when p_reason in ('email_taken', 'weak_password', 'auth', 'error') then p_reason else 'error' end));
  end if;
end;
$$;

-- -- Who may run what ---------------------------------------------------------------

revoke execute on function public.wivo_owner_claim_guard() from public, anon, authenticated, service_role;
revoke execute on function public.wivo_setup_clinic(uuid, text, text, text, text, text) from public, anon, authenticated, service_role;
revoke execute on function public.wivo_claim_status(uuid) from public, anon, authenticated, service_role;
revoke execute on function public.wivo_claim_audit(uuid, uuid, jsonb) from public, anon, authenticated, service_role;
revoke execute on function public.wivo_claim_hash_matches(text, text) from public, anon, authenticated, service_role;
revoke execute on function public.wivo_claim_try(uuid, text) from public, anon, authenticated, service_role;
revoke execute on function public.wivo_claim_finish(uuid, text, uuid) from public, anon, authenticated, service_role;
revoke execute on function public.wivo_claim_failed(uuid, text) from public, anon, authenticated, service_role;

select public.ensure_mfa_policies();
select public.lock_anon_functions();

-- -- Verify (read only) ---------------------------------------------------------------
-- sql/maintenance/check-owner-claim.sql
