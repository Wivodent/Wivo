-- ============================================================================
-- 201_natural_shade.sql
--
-- Smile preview v1 (Kevin, 2026-12-04; docs/PLAN-SMILE-PREVIEW.md): the
-- patient's mouth record gets a "Natural shade": the VITA shade of the
-- patient's own teeth, as the doctor recorded it. The plan's smile
-- illustration draws the natural teeth in it ("Now", and "After" for every
-- tooth the option does not change); with none recorded it draws A3.
--
-- 1. patients.natural_shade: a VITA classical code (A1-A4, A3.5, B1-B4, C1-C4, D2-D4) or a
--    bleach shade (BL1 .. BL4); null: not recorded. Read with patients.read
--    and written with patients.write, as the rest of the mouth record
--    (patient_teeth). It is a code, never free text. Never to a partner (a
--    partner reads no patient), never across clinics.
-- 2. audit_field_rules() redefined (as sql/181) with the new column, recorded
--    by its value (a shade code names nobody).
--
-- OLD BUILDS keep working: `select *` on patients returns one more column,
-- which they ignore; they never send it, so they never empty it.
--
-- The skin tone and the face of the illustration are NOT stored here or on
-- any patient (GDPR Art. 9): only with the plan's presentation.
--
-- No new table. New functions: lock_anon_functions(). ASCII only.
-- Tests: sql/test/naturalShade.test.ts. Read-only check:
-- sql/maintenance/check-natural-shade.sql.
-- ============================================================================

set lock_timeout = '10s';

-- -- 1. The column -----------------------------------------------------------------------

alter table public.patients add column if not exists natural_shade text;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'patients_natural_shade_valid') then
    alter table public.patients add constraint patients_natural_shade_valid
      check (natural_shade is null or natural_shade ~ '^(A[1-4]|A3\.5|B[1-4]|C[1-4]|D[2-4]|BL[1-4])$');
  end if;
end $$;

-- -- 2. The audit's field rules (as sql/181, plus natural_shade) -------------------------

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
    -- patients (sql/201): the natural shade of the teeth, a VITA code
    ('patients', 'natural_shade', 'value'),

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
