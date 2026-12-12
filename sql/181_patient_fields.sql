-- ============================================================================
-- Wivo - migration 181: patient fields (sex, language, preferred doctor) and
-- two health notes (anticoagulants, smoker)
-- Run this ON ITS OWN, in a separate query, AFTER 180.
-- Then, as a SEPARATE query:  notify pgrst, 'reload schema';
-- ============================================================================
--
-- docs/PLAN-PATIENT-CARD.md, "What needs a migration" 3. The board's
-- Personal and Health blocks show fields Wivo lacks.
--
-- 1. patients, three new columns, all nullable (nobody has been asked yet):
--      sex                  female | male | other
--      language             the language to speak with the patient: a code
--                           of two or three small letters (et, lv, ru, en)
--      preferred_doctor_id  the doctor the patient prefers: a member of the
--                           patient's clinic (checked here; set to null when
--                           that account is deleted). `arst` stays the
--                           REFERRING doctor, free text, as it always was.
--    Personal data, not health data: read with patients.read, written with
--    patients.write, as every other column of patients. In the audit log as
--    "changed" (sex, language) and by name (the preferred doctor).
-- 2. patient_health (sql/179), three new columns: HEALTH data (GDPR Art. 9),
--    so behind patients.health like the other six notes, by the table's own
--    row level security (unchanged):
--      anticoagulants       yes | no (null: not asked)
--      anticoagulants_note  which medicine and dose, free text
--      smoker               no | yes | former (null: not asked)
--    patient_health_guard() redefined (as sql/179) so a change to one of them
--    stamps updated_at / updated_by too. In the audit log only as "changed".
-- 3. OLD BUILDS (2.4.0 on Dentiks) keep working: `select *` on patients
--    returns three more columns, which they ignore; they save a patient with
--    the fields of their own form, never these, so they never empty them; a
--    patient they create gets nulls. They never read patient_health.
-- 4. audit_field_rules() redefined (as sql/179) with the six new columns.
--
-- No new table. New functions: lock_anon_functions(). ASCII only.
-- Tests: sql/test/patientFields.test.ts. Read-only check:
-- sql/maintenance/check-patient-fields.sql.
-- ============================================================================

set lock_timeout = '10s';

-- -- 1. patients: sex, language, preferred doctor ----------------------------------------

alter table public.patients
  add column if not exists sex text,
  add column if not exists language text,
  add column if not exists preferred_doctor_id uuid references public.profiles(id) on delete set null;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'patients_sex_valid') then
    alter table public.patients add constraint patients_sex_valid
      check (sex is null or sex in ('female', 'male', 'other'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'patients_language_valid') then
    alter table public.patients add constraint patients_language_valid
      check (language is null or language ~ '^[a-z]{2,3}$');
  end if;
end $$;

create index if not exists patients_preferred_doctor_idx on public.patients (preferred_doctor_id);

/** The preferred doctor is someone of the patient's own clinic (checked when it changes). */
create or replace function public.patients_preferred_doctor_check()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.preferred_doctor_id is not null
     and (tg_op = 'INSERT' or new.preferred_doctor_id is distinct from old.preferred_doctor_id
          or new.clinic_id is distinct from old.clinic_id)
     and not exists (select 1 from public.profiles pr
                      where pr.id = new.preferred_doctor_id and pr.clinic_id = new.clinic_id
                        and pr.role in ('owner', 'worker')) then
    raise exception 'The preferred doctor must be someone of this clinic' using errcode = '23503';
  end if;
  return new;
end;
$$;
revoke execute on function public.patients_preferred_doctor_check() from public, anon, authenticated;

drop trigger if exists patients_preferred_doctor_check on public.patients;
create trigger patients_preferred_doctor_check before insert or update on public.patients
  for each row execute function public.patients_preferred_doctor_check();

-- -- 2. patient_health: anticoagulants and smoker (health data) --------------------------

alter table public.patient_health
  add column if not exists anticoagulants text,
  add column if not exists anticoagulants_note text,
  add column if not exists smoker text;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'patient_health_anticoagulants_valid') then
    alter table public.patient_health add constraint patient_health_anticoagulants_valid
      check (anticoagulants is null or anticoagulants in ('yes', 'no'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'patient_health_anticoagulants_note_length') then
    alter table public.patient_health add constraint patient_health_anticoagulants_note_length
      check (anticoagulants_note is null or char_length(anticoagulants_note) <= 1000);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'patient_health_smoker_valid') then
    alter table public.patient_health add constraint patient_health_smoker_valid
      check (smoker is null or smoker in ('no', 'yes', 'former'));
  end if;
end $$;

-- As sql/179, with the three new notes in "what changed".
create or replace function public.patient_health_guard()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_org uuid;
begin
  if tg_op = 'UPDATE' and new.patient_id is distinct from old.patient_id then
    raise exception 'Health notes stay with their patient' using errcode = '42501';
  end if;

  select p.clinic_id into v_org from public.patients p where p.id = new.patient_id;
  if v_org is null then
    -- Only the patients trigger writes the notes of the patient it is inserting.
    if coalesce(current_setting('wivo.health_route', true), '') <> new.patient_id::text then
      raise exception 'Patient not found' using errcode = '42501';
    end if;
  else
    new.org_id := v_org;
  end if;

  if auth.uid() is not null then
    -- Checked: now, by whoever is signed in. A check is never taken back.
    if tg_op = 'INSERT' then
      if new.checked_at is not null or new.checked_by is not null then
        new.checked_at := now();
        new.checked_by := auth.uid();
      end if;
    elsif new.checked_at is distinct from old.checked_at or new.checked_by is distinct from old.checked_by then
      if new.checked_at is null then
        new.checked_at := old.checked_at;
        new.checked_by := old.checked_by;
      else
        new.checked_at := now();
        new.checked_by := auth.uid();
      end if;
    end if;
    if tg_op = 'INSERT'
       or new.ravikaart is distinct from old.ravikaart or new.allergiad is distinct from old.allergiad
       or new.eelistused is distinct from old.eelistused or new.varvi_eelistus is distinct from old.varvi_eelistus
       or new.lougad is distinct from old.lougad or new.lougaliiges is distinct from old.lougaliiges
       or new.anticoagulants is distinct from old.anticoagulants
       or new.anticoagulants_note is distinct from old.anticoagulants_note
       or new.smoker is distinct from old.smoker then
      new.updated_at := now();
      new.updated_by := auth.uid();
    elsif tg_op = 'UPDATE' then
      new.updated_at := old.updated_at;
      new.updated_by := old.updated_by;
    end if;
  end if;
  return new;
end;
$$;
revoke execute on function public.patient_health_guard() from public, anon, authenticated;

-- -- 3. The audit's field rules (as sql/179, plus the six new columns) -------------------

create or replace function public.audit_field_rules()
returns table (tbl text, col text, rule text)
language sql
immutable
set search_path = public
as $$
  values
    -- jobs: the work, the people, the dates, the links, the money
    ('jobs', 'too', 'value'), ('jobs', 'materjal', 'value'), ('jobs', 'varv', 'value'),
    ('jobs', 'kondivarv', 'value'), ('jobs', 'masina', 'value'), ('jobs', 'hambad', 'teeth'),
    ('jobs', 'kiirtoo', 'value'), ('jobs', 'mudel', 'value'), ('jobs', 'materjali_yhikud', 'value'),
    ('jobs', 'assigned_to', 'member'), ('jobs', 'designed_by', 'member'),
    ('jobs', 'kuupaev', 'value'), ('jobs', 'valmis_aeg', 'value'), ('jobs', 'valmis_kuupaev', 'value'),
    ('jobs', 'delivery_status', 'value'), ('jobs', 'delivered_at', 'value'),
    ('jobs', 'customer_id', 'value'), ('jobs', 'patient_id', 'value'),
    ('jobs', 'hind', 'value'), ('jobs', 'disain_hind', 'value'), ('jobs', 'makstud', 'value'),
    ('jobs', 'makse_kuupaev', 'value'), ('jobs', 'extras', 'value'), ('jobs', 'kulu_yle', 'value'),
    ('jobs', 'rev_hambad', 'teeth'), ('jobs', 'rev_varv', 'value'), ('jobs', 'uus_valmis', 'value'),
    ('jobs', 'status', 'stage'),
    -- jobs: typed by hand, so it could name someone
    ('jobs', 'patsient', 'changed'), ('jobs', 'kirjeldus', 'changed'), ('jobs', 'muudatused', 'changed'),
    ('jobs', 'customer_ref', 'changed'), ('jobs', 'print_id', 'changed'), ('jobs', 'disain_id', 'changed'),
    ('jobs', 'mudel_id', 'changed'), ('jobs', 'extra_costs', 'changed'), ('jobs', 'markused', 'notes'),
    ('jobs', 'work_items', 'items'), ('jobs', 'revisions', 'remakes'),
    -- jobs: the database's own, or with an entry of their own (delete, restore)
    ('jobs', 'id', 'skip'), ('jobs', 'clinic_id', 'skip'), ('jobs', 'job_code', 'skip'),
    ('jobs', 'created_at', 'skip'), ('jobs', 'updated_at', 'skip'),
    ('jobs', 'deleted_at', 'skip'), ('jobs', 'deleted_by', 'skip'),
    -- jobs: the template and the fields its rules read (sql/122). The orderer
    -- never changes (guard_job_orderer), so it has nothing to record.
    ('jobs', 'template_id', 'value'), ('jobs', 'impression_type', 'value'),
    ('jobs', 'implant_count', 'value'), ('jobs', 'production_method', 'value'),
    ('jobs', 'printed_model', 'value'), ('jobs', 'ordered_by', 'skip'),
    -- jobs: who ordered it (sql/128)
    ('jobs', 'order_source', 'value'), ('jobs', 'order_doctor', 'member'),
    -- jobs: fitted, as the doctor or the client said it (sql/144)
    ('jobs', 'fitted_at', 'value'),
    -- jobs: when it left and arrived (sql/145); the note is typed by hand
    ('jobs', 'sent_at', 'skip'), ('jobs', 'received_reminded_at', 'skip'),
    ('jobs', 'received_at', 'value'), ('jobs', 'received_via', 'value'), ('jobs', 'received_note', 'changed'),
    -- jobs: the case beyond its items, the teeth marked missing (sql/157)
    ('jobs', 'case_meta', 'value'),

    -- a work item (jobs.work_items[], and a remake's)
    ('work_item', 'too', 'value'), ('work_item', 'hambad', 'teeth'), ('work_item', 'bridge', 'value'),
    ('work_item', 'materjal', 'value'), ('work_item', 'masina', 'value'), ('work_item', 'implantaadid', 'teeth'),
    ('work_item', 'kruvi', 'value'), ('work_item', 'kruvid', 'value'), ('work_item', 'designed_by', 'member'),
    ('work_item', 'disain_hambad', 'teeth'), ('work_item', 'note', 'changed'), ('work_item', 'id', 'skip'),
    -- a work item's case fields (sql/157): the label of a catalog material is
    -- `materjal`, so its id is not recorded twice; the design mode can be
    -- typed by hand
    ('work_item', 'restoration', 'value'), ('work_item', 'pontics', 'teeth'), ('work_item', 'cantilever', 'value'),
    ('work_item', 'connector', 'value'), ('work_item', 'method', 'value'), ('work_item', 'shade', 'value'),
    ('work_item', 'implantSpecs', 'value'), ('work_item', 'materialId', 'skip'), ('work_item', 'designMode', 'changed'),

    -- a remake (jobs.revisions[])
    ('remake', 'reasons', 'value'), ('remake', 'reason', 'value'), ('remake', 'hambad', 'teeth'),
    ('remake', 'purunenud_hambad', 'teeth'), ('remake', 'varv', 'value'), ('remake', 'kondivarv', 'value'),
    ('remake', 'materjal', 'value'), ('remake', 'deadline', 'value'), ('remake', 'price', 'value'),
    ('remake', 'kiirtoo', 'value'), ('remake', 'mudel', 'value'), ('remake', 'taspidev', 'value'),
    ('remake', 'uusi_tarvikuid', 'value'), ('remake', 'materjali_yhikud', 'value'),
    ('remake', 'assigned_to', 'member'), ('remake', 'designed_by', 'member'),
    ('remake', 'valmis_kuupaev', 'value'), ('remake', 'status', 'stage'), ('remake', 'work_items', 'items'),
    ('remake', 'note', 'changed'), ('remake', 'extra_costs', 'changed'), ('remake', 'print_id', 'changed'),
    ('remake', 'disain_id', 'changed'), ('remake', 'mudel_id', 'changed'),
    ('remake', 'id', 'skip'), ('remake', 'ts', 'skip'),

    -- patients: who they are is never recorded, only that it changed
    ('patients', 'turundusnousolek', 'value'),
    ('patients', 'nimi', 'changed'), ('patients', 'synniaeg', 'changed'), ('patients', 'telefon', 'changed'),
    ('patients', 'email', 'changed'), ('patients', 'arst', 'changed'), ('patients', 'kliinik', 'changed'),
    ('patients', 'ravikaart', 'changed'), ('patients', 'allergiad', 'changed'), ('patients', 'eelistused', 'changed'),
    ('patients', 'lougad', 'changed'), ('patients', 'markmed', 'changed'), ('patients', 'varvi_eelistus', 'changed'),
    ('patients', 'markused', 'notes'), ('patients', 'lougaliiges', 'changed'), ('patients', 'nousoleku_aeg', 'changed'),
    ('patients', 'id', 'skip'), ('patients', 'clinic_id', 'skip'),
    ('patients', 'created_at', 'skip'), ('patients', 'updated_at', 'skip'),
    -- patients (sql/181): sex and language only as "changed"; the preferred
    -- doctor is a member of the clinic, recorded by name
    ('patients', 'sex', 'changed'), ('patients', 'language', 'changed'), ('patients', 'preferred_doctor_id', 'member'),

    -- the patient's health notes (sql/179): which one changed, never what it
    -- says; who checked is the entry's own author
    ('patient_health', 'ravikaart', 'changed'), ('patient_health', 'allergiad', 'changed'),
    ('patient_health', 'eelistused', 'changed'), ('patient_health', 'varvi_eelistus', 'changed'),
    ('patient_health', 'lougad', 'changed'), ('patient_health', 'lougaliiges', 'changed'),
    ('patient_health', 'checked_at', 'value'), ('patient_health', 'checked_by', 'skip'),
    ('patient_health', 'patient_id', 'skip'), ('patient_health', 'org_id', 'skip'),
    ('patient_health', 'updated_at', 'skip'), ('patient_health', 'updated_by', 'skip'),
    -- the health notes (sql/181): anticoagulants and smoking, never what they say
    ('patient_health', 'anticoagulants', 'changed'), ('patient_health', 'anticoagulants_note', 'changed'),
    ('patient_health', 'smoker', 'changed'),

    -- the patient's own tooth chart
    ('patient_teeth', 'staatus', 'value'), ('patient_teeth', 'markus', 'changed'),
    ('patient_teeth', 'patient_id', 'skip'), ('patient_teeth', 'fdi', 'skip'), ('patient_teeth', 'updated_at', 'skip')
$$;
revoke execute on function public.audit_field_rules() from public, anon, authenticated;

select public.lock_anon_functions();

-- -- Verify (read only) ------------------------------------------------------------------
-- sql/maintenance/check-patient-fields.sql
