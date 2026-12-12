-- ============================================================================
-- Wivo - migration 192: each person's 4-digit PIN for leaving kiosk mode
-- Run this ON ITS OWN, in a separate query, AFTER 191.
-- Then, as a SEPARATE query:  notify pgrst, 'reload schema';
-- ============================================================================
--
-- Treatment plan test feedback A1 (Kevin, 2026-12-04). "Hand the tablet to
-- the patient" is the plan's only locked mode (kiosk): no doctor controls and
-- no way to other patients. It is left by tapping "Doctor" and entering a
-- 4-digit PIN that each person sets in their own profile (Settings ->
-- Security). The fallback is the account password, checked by the app
-- against the sign-in service without replacing the session; it needs
-- nothing here.
--
-- 1. staff_pins: one row per person (the signed-in profile), with the
--    person's clinic. Only a salted SHA-256 of the PIN is kept, never the
--    PIN. Nobody reads the table: no grant to anon or authenticated, RLS on
--    with no policy for them; only the functions below touch it.
-- 2. set_my_pin(pin): sets or changes the signed-in person's PIN (exactly 4
--    digits); null clears it. Needs the second factor (has_mfa()). Resets
--    the failed tries.
-- 3. my_pin_set(): stable, whether the signed-in person has a PIN ("Hand the
--    tablet to the patient" asks them to set one first when not).
-- 4. check_my_pin(pin): whether the PIN is the signed-in person's. Five wrong
--    PINs in a row lock it for 5 minutes (the answer says 'locked' and until
--    when), so 10 000 combinations cannot be tried from the tablet; a right
--    PIN resets the count. Volatile: it counts the tries.
--
-- The PIN is the person's on the device: the kiosk is left by whoever's
-- session it is (docs/OPEN-QUESTIONS.md). It opens nothing else: no other
-- screen, no fresh second factor, no accepting.
--
-- New table: org_id, RLS, ensure_mfa_policies(). New functions:
-- lock_anon_functions(). ASCII only.
-- Tests: sql/test/kioskPin.test.ts. Read-only check:
-- sql/maintenance/check-kiosk-pin.sql.
-- ============================================================================

set lock_timeout = '10s';

-- -- 1. The table ------------------------------------------------------------------

create table if not exists public.staff_pins (
  user_id       uuid primary key references public.profiles(id) on delete cascade,
  org_id        uuid not null references public.clinics(id) on delete cascade,
  salt          text not null check (char_length(salt) between 16 and 64),
  pin_hash      text not null check (pin_hash ~ '^[0-9a-f]{64}$'),
  failed        int not null default 0 check (failed >= 0),
  locked_until  timestamptz,
  updated_at    timestamptz not null default now()
);

alter table public.staff_pins enable row level security;
revoke all on public.staff_pins from public, anon, authenticated;

/** The salted hash: sha256(salt || ':' || user || ':' || pin), hex. */
create or replace function public.staff_pin_hash(p_salt text, p_user uuid, p_pin text)
returns text
language sql
immutable
set search_path = public
as $$
  select encode(sha256(convert_to(p_salt || ':' || p_user::text || ':' || p_pin, 'UTF8')), 'hex')
$$;
revoke execute on function public.staff_pin_hash(text, uuid, text) from public, anon, authenticated;

-- -- 2. Setting it ------------------------------------------------------------------

create or replace function public.set_my_pin(p_pin text)
returns boolean
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_org  uuid := public.my_org_id();
  v_salt text;
begin
  if v_user is null or v_org is null then
    raise exception 'Not signed in to a clinic' using errcode = '42501';
  end if;
  if not public.has_mfa() then
    raise exception 'The second factor is required' using errcode = '42501', hint = 'mfa_required';
  end if;
  if p_pin is null then
    delete from public.staff_pins where user_id = v_user;
    return false;
  end if;
  if p_pin !~ '^[0-9]{4}$' then
    raise exception 'A PIN is 4 digits' using errcode = '22023', hint = 'pin_format';
  end if;
  v_salt := replace(gen_random_uuid()::text, '-', '');
  insert into public.staff_pins (user_id, org_id, salt, pin_hash, failed, locked_until, updated_at)
  values (v_user, v_org, v_salt, public.staff_pin_hash(v_salt, v_user, p_pin), 0, null, now())
  on conflict (user_id) do update
    set org_id = excluded.org_id, salt = excluded.salt, pin_hash = excluded.pin_hash,
        failed = 0, locked_until = null, updated_at = now();
  return true;
end;
$$;
revoke execute on function public.set_my_pin(text) from public, anon;
grant execute on function public.set_my_pin(text) to authenticated;

-- -- 3. Whether there is one --------------------------------------------------------

create or replace function public.my_pin_set()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.staff_pins p
                  where p.user_id = auth.uid() and p.org_id = public.my_org_id())
$$;
revoke execute on function public.my_pin_set() from public, anon;
grant execute on function public.my_pin_set() to authenticated;

-- -- 4. Checking it -----------------------------------------------------------------

create or replace function public.check_my_pin(p_pin text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  v_row public.staff_pins;
  v_ok  boolean;
begin
  select * into v_row from public.staff_pins
   where user_id = auth.uid() and org_id = public.my_org_id()
   for update;
  if not found then
    return jsonb_build_object('ok', false, 'reason', 'no_pin');
  end if;
  if v_row.locked_until is not null and v_row.locked_until > now() then
    return jsonb_build_object('ok', false, 'reason', 'locked', 'until', v_row.locked_until);
  end if;
  v_ok := coalesce(p_pin, '') ~ '^[0-9]{4}$'
          and public.staff_pin_hash(v_row.salt, v_row.user_id, p_pin) = v_row.pin_hash;
  if v_ok then
    update public.staff_pins set failed = 0, locked_until = null where user_id = v_row.user_id;
    return jsonb_build_object('ok', true);
  end if;
  if v_row.failed + 1 >= 5 then
    update public.staff_pins set failed = 0, locked_until = now() + interval '5 minutes' where user_id = v_row.user_id;
    return jsonb_build_object('ok', false, 'reason', 'locked', 'until', now() + interval '5 minutes');
  end if;
  update public.staff_pins set failed = v_row.failed + 1 where user_id = v_row.user_id;
  return jsonb_build_object('ok', false, 'reason', 'wrong', 'left', 5 - (v_row.failed + 1));
end;
$$;
revoke execute on function public.check_my_pin(text) from public, anon;
grant execute on function public.check_my_pin(text) to authenticated;

select public.ensure_mfa_policies();
select public.lock_anon_functions();
