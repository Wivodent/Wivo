-- ============================================================================
-- Wivo - migration 184: a tooth's history, dated entries that are never
-- overwritten
-- Run this ON ITS OWN, in a separate query, AFTER 183.
-- Then, as a SEPARATE query:  notify pgrst, 'reload schema';
-- ============================================================================
--
-- docs/PLAN-PATIENT-CARD.md, "What needs a migration" 7 (and the dates the
-- time slider of 8 needs). A tooth's card on Mouth & history has
-- "+ Note on 21", and the history from before Wivo ("Crown, metal-ceramic
-- . 2019 . imported") needs a place. patient_teeth.markus stays what it is:
-- the one note of a hand mark.
--
-- 1. tooth_history: one row per entry, per tooth.
--      fdi             the tooth (FDI)
--      happened_on     the day it happened (a note: the day it is written)
--      date_precision  day | month | year ("2019": 2019-01-01, year)
--      source          note (written in Wivo) | imported (from before Wivo)
--      state           what the tooth had then, optional: crown | veneer |
--                      inlay | implant | bridge | denture | treated |
--                      missing | healthy. The time slider draws it; a plain
--                      note has none.
--      material        optional ("metal-ceramic")
--      body            the text, always sent (empty when a state says it all)
--      created_at / created_by / created_by_name: the database's clock and
--                      the signed-in person, whatever the app sends; the name
--                      as it was then, so the entry outlives the account (no
--                      foreign key, as sql/115 and sql/180).
--    org_id is always the patient's clinic (set here).
-- 2. APPEND-ONLY. Nobody updates or deletes an entry: no grant, and a trigger
--    refuses it for the owner, the service key and the SQL Editor too. The
--    only deletion is the cascade of the patient's (or the clinic's).
--    A CORRECTION IS A NEW ENTRY: `amends` names the entry it corrects (always
--    the first one of its chain: an entry that corrects a correction is set
--    to the same original), on the same patient and tooth. The newest entry
--    of a chain is what the card shows, with "Corrected"; the earlier
--    versions stay readable. `struck` marks the entry as entered in error (it
--    must amend one). Nothing is ever lost.
-- 3. WHO: reading needs patients.read; writing needs patients.write (as
--    patient_teeth). A patient-role login gets nothing; another clinic
--    nothing; the second factor is required; anon nothing; no partner.
-- 4. In the realtime publication (the card updates live).
-- 5. In the patient's access copy (PatientExport, sql/test/
--    patientTablesInCopy.test.ts): every entry with its day, tooth, what and
--    text, imported or not, corrected or struck; never who wrote it
--    (OPEN-QUESTIONS 25's rule).
--
-- Not the clinical visit note by tooth (docs/ROADMAP-2.5.md T1). Nothing here
-- recommends or ranks a treatment: it records what was there.
--
-- OLD BUILDS (2.4.0) never read the table. Nothing they do changes.
--
-- New table: org_id, RLS, ensure_mfa_policies(). New functions:
-- lock_anon_functions(). ASCII only.
-- Tests: sql/test/toothHistory.test.ts. Read-only check:
-- sql/maintenance/check-tooth-history.sql.
-- ============================================================================

set lock_timeout = '10s';

-- -- 1. The table ------------------------------------------------------------------

create table if not exists public.tooth_history (
  id               uuid primary key default gen_random_uuid(),
  org_id           uuid not null references public.clinics(id) on delete cascade,
  patient_id       uuid not null references public.patients(id) on delete cascade,
  fdi              smallint not null check (
                     fdi between 11 and 18 or fdi between 21 and 28 or
                     fdi between 31 and 38 or fdi between 41 and 48),
  happened_on      date not null default current_date,
  date_precision   text not null default 'day' check (date_precision in ('day', 'month', 'year')),
  source           text not null default 'note' check (source in ('note', 'imported')),
  state            text check (state is null or state in ('crown', 'veneer', 'inlay', 'implant', 'bridge',
                                                          'denture', 'treated', 'missing', 'healthy')),
  material         text check (material is null or char_length(material) <= 200),
  body             text not null check (char_length(body) <= 4000),
  amends           uuid references public.tooth_history(id) on delete cascade,
  struck           boolean not null default false,
  created_at       timestamptz not null default now(),
  created_by       uuid,
  created_by_name  text check (created_by_name is null or char_length(created_by_name) <= 200),
  constraint tooth_history_struck_amends check (not struck or amends is not null),
  constraint tooth_history_says_something check (struck or state is not null or btrim(body) <> '')
);
create index if not exists tooth_history_patient_idx on public.tooth_history (patient_id, fdi, happened_on desc, created_at desc);
create index if not exists tooth_history_amends_idx on public.tooth_history (amends) where amends is not null;
create index if not exists tooth_history_org_idx on public.tooth_history (org_id);

-- -- 2. The guard: the patient's clinic, the clock, who; never changed -------------------

create or replace function public.tooth_history_guard()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_org uuid;
  v_target public.tooth_history;
begin
  if tg_op = 'UPDATE' then
    raise exception 'A tooth history entry is never changed: add a correction' using errcode = '42501';
  end if;

  if tg_op = 'DELETE' then
    -- Only with the patient (or the clinic): the cascade of their deletion.
    if exists (select 1 from public.patients p where p.id = old.patient_id)
       and exists (select 1 from public.clinics c where c.id = old.org_id) then
      raise exception 'A tooth history entry is never deleted: add a correction' using errcode = '42501';
    end if;
    return old;
  end if;

  select p.clinic_id into v_org from public.patients p where p.id = new.patient_id;
  if v_org is null then
    raise exception 'Patient not found' using errcode = '42501';
  end if;
  new.org_id := v_org;

  if new.happened_on > current_date + 1 then
    raise exception 'A tooth history entry cannot be dated in the future' using errcode = '23514';
  end if;

  if new.amends is not null then
    select * into v_target from public.tooth_history h where h.id = new.amends;
    if v_target.id is null or v_target.patient_id <> new.patient_id or v_target.fdi <> new.fdi then
      raise exception 'A correction belongs to an entry of the same patient and tooth' using errcode = '22023';
    end if;
    -- Always the chain's first entry.
    new.amends := coalesce(v_target.amends, v_target.id);
  end if;

  if auth.uid() is not null then
    new.created_at := now();
    new.created_by := auth.uid();
    new.created_by_name := (select left(pr.full_name, 200) from public.profiles pr where pr.id = auth.uid());
  end if;
  return new;
end;
$$;
revoke execute on function public.tooth_history_guard() from public, anon, authenticated;

drop trigger if exists tooth_history_guard on public.tooth_history;
create trigger tooth_history_guard before insert or update or delete on public.tooth_history
  for each row execute function public.tooth_history_guard();

-- -- 3. Row level security ---------------------------------------------------------

alter table public.tooth_history enable row level security;

revoke all on public.tooth_history from anon;
revoke all on public.tooth_history from authenticated;
grant select, insert on public.tooth_history to authenticated;

drop policy if exists "tooth_history_select" on public.tooth_history;
create policy "tooth_history_select" on public.tooth_history for select to authenticated
  using (org_id = public.my_org_id() and public.my_role() is distinct from 'patient'
         and public.has_perm('patients.read'));
drop policy if exists "tooth_history_insert" on public.tooth_history;
create policy "tooth_history_insert" on public.tooth_history for insert to authenticated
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
                  where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'tooth_history') then
    alter publication supabase_realtime add table public.tooth_history;
  end if;
end $$;

select public.ensure_mfa_policies();
select public.lock_anon_functions();

-- -- Verify (read only) ------------------------------------------------------------------
-- sql/maintenance/check-tooth-history.sql
