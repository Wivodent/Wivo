-- ============================================================================
-- Wivo - migration 180: the patient's consents, with a history that proves them
-- Run this ON ITS OWN, in a separate query, AFTER 179.
-- Then, as a SEPARATE query:  notify pgrst, 'reload schema';
-- ============================================================================
--
-- docs/PLAN-PATIENT-CARD.md, "What needs a migration" 2. The card's Consent
-- block asks for consents other than marketing: data processing (when it was
-- signed), SMS reminders and recording consultations. A consent must be
-- provable: who gave or withdrew it, when, how, and who wrote it down.
--
-- 1. patient_consents: one row per EVENT, never per consent. A consent given,
--    then withdrawn, is two rows. The current state is derived (the latest
--    event of each kind, by the date the patient gave it, then by when it was
--    recorded); nothing stores it apart, so it cannot drift from the history.
--      kind         data_processing | sms_reminders | recording
--      state        given | withdrawn
--      signed_on    the day the patient gave or withdrew it (the paper's date;
--                   not after tomorrow, for a clinic a timezone ahead)
--      method       paper | verbal | electronic (optional)
--      recorded_at  the database's clock, whatever the app sends
--      recorded_by  who was signed in, whatever the app sends; with their name
--                   as it was then (recorded_by_name), so the proof outlives
--                   the account. No foreign key on purpose (as sql/115 for
--                   the audit log): deleting an account must not empty who
--                   recorded a consent, nor be refused because of it.
--    org_id is always the patient's clinic (set here).
-- 2. APPEND-ONLY. Nobody updates or deletes a row: not through the API (no
--    grant), not as the owner, not with the service key or in the SQL Editor
--    (a trigger refuses it). A mistake is corrected by a new event. The only
--    deletion is the patient's own (or their clinic's): the cascade.
-- 3. WHO: reading needs patients.read; recording needs patients.write (as on
--    patients). A patient-role login gets nothing; another clinic gets
--    nothing; the second factor is required (ensure_mfa_policies); anon gets
--    nothing; no partner reads it. Not health data: a consent says nothing
--    about the patient's health.
-- 4. MARKETING STAYS WHERE IT IS (patients.turundusnousolek and
--    nousoleku_aeg, sql/053): every build up to 2.4.0 reads and writes it
--    there, and the marketing export reads it. The card shows it beside the
--    three new ones. No sync trigger (one more moving part for nothing the
--    patient needs: its changes are already in the audit log, old -> new).
-- 5. In the realtime publication (the Consent block updates live).
--
-- New table: org_id, RLS, ensure_mfa_policies(). New functions:
-- lock_anon_functions(). ASCII only.
-- Tests: sql/test/patientConsents.test.ts. Read-only check:
-- sql/maintenance/check-patient-consents.sql.
-- ============================================================================

set lock_timeout = '10s';

-- -- 1. The table ----------------------------------------------------------------

create table if not exists public.patient_consents (
  id                uuid primary key default gen_random_uuid(),
  org_id            uuid not null references public.clinics(id) on delete cascade,
  patient_id        uuid not null references public.patients(id) on delete cascade,
  kind              text not null check (kind in ('data_processing', 'sms_reminders', 'recording')),
  state             text not null check (state in ('given', 'withdrawn')),
  signed_on         date not null default current_date,
  method            text check (method is null or method in ('paper', 'verbal', 'electronic')),
  recorded_at       timestamptz not null default now(),
  recorded_by       uuid,
  recorded_by_name  text check (recorded_by_name is null or char_length(recorded_by_name) <= 200)
);
create index if not exists patient_consents_patient_idx on public.patient_consents (patient_id, kind, signed_on desc, recorded_at desc);
create index if not exists patient_consents_org_idx on public.patient_consents (org_id);

-- -- 2. The guard: the patient's clinic, the clock, who; never changed ---------------

create or replace function public.patient_consents_guard()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_org uuid;
begin
  if tg_op = 'UPDATE' then
    raise exception 'A consent is never changed: record a new one' using errcode = '42501';
  end if;

  if tg_op = 'DELETE' then
    -- Only with the patient (or the clinic): the cascade of their deletion.
    if exists (select 1 from public.patients p where p.id = old.patient_id)
       and exists (select 1 from public.clinics c where c.id = old.org_id) then
      raise exception 'A consent is never deleted: record a new one' using errcode = '42501';
    end if;
    return old;
  end if;

  select p.clinic_id into v_org from public.patients p where p.id = new.patient_id;
  if v_org is null then
    raise exception 'Patient not found' using errcode = '42501';
  end if;
  new.org_id := v_org;

  if new.signed_on > current_date + 1 then
    raise exception 'A consent cannot be dated in the future' using errcode = '23514';
  end if;

  if auth.uid() is not null then
    new.recorded_at := now();
    new.recorded_by := auth.uid();
    new.recorded_by_name := (select left(pr.full_name, 200) from public.profiles pr where pr.id = auth.uid());
  end if;
  return new;
end;
$$;
revoke execute on function public.patient_consents_guard() from public, anon, authenticated;

drop trigger if exists patient_consents_guard on public.patient_consents;
create trigger patient_consents_guard before insert or update or delete on public.patient_consents
  for each row execute function public.patient_consents_guard();

-- -- 3. Row level security ---------------------------------------------------------

alter table public.patient_consents enable row level security;

revoke all on public.patient_consents from anon;
revoke all on public.patient_consents from authenticated;
grant select, insert on public.patient_consents to authenticated;

drop policy if exists "patient_consents_select" on public.patient_consents;
create policy "patient_consents_select" on public.patient_consents for select to authenticated
  using (org_id = public.my_org_id() and public.my_role() is distinct from 'patient'
         and public.has_perm('patients.read'));
drop policy if exists "patient_consents_insert" on public.patient_consents;
create policy "patient_consents_insert" on public.patient_consents for insert to authenticated
  with check (org_id = public.my_org_id() and public.my_role() is distinct from 'patient'
              and public.has_perm('patients.write'));
-- No update or delete policy: nobody changes the history (section 2).

-- -- 4. Live updates ------------------------------------------------------------------

do $$
begin
  if not exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    create publication supabase_realtime;
  end if;
  if not exists (select 1 from pg_publication_tables
                  where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'patient_consents') then
    alter publication supabase_realtime add table public.patient_consents;
  end if;
end $$;

select public.ensure_mfa_policies();
select public.lock_anon_functions();

-- -- Verify (read only) ------------------------------------------------------------------
-- sql/maintenance/check-patient-consents.sql
