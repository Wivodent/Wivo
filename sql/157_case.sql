-- ============================================================================
-- Wivo — migration 157: the case (Add Job, CEREC-level)
-- Run AFTER sql/156. Then, as a SEPARATE query:  notify pgrst, 'reload schema';
-- ============================================================================
--
-- docs/ADD-JOB-PLAN.md §1. One column, additive. No row is rewritten.
--
-- A case item IS a work item: `jobs.work_items` (jsonb) stays the one list
-- of what a job is made of, and the new things said about an item
-- (restoration, pontics, implant per tooth, material from the catalog,
-- method, shade per item, design mode) are optional fields inside it.
-- Everything that reads work items keeps working: pricing, payroll, step pay
-- (sql/155 job_items), invoices, Network accept. An item written before this
-- is still a valid case item; the app works its restoration out on read and
-- writes the fuller item when the job is saved.
--
--   jobs.case_meta               what is not a work item: the teeth marked
--                                missing ({"missing": [25, 26]}). Null on every
--                                job until a case says something.
--
-- The clinic's case catalog (materials, implant systems, Ti bases, scan
-- bodies, the restoration → work type mapping) lives in the existing
-- clinic_settings.pricing jsonb (`caseCatalog`), not in a new column: the app
-- reads the settings columns in one request, and a column an older database
-- lacks would fail that whole read.
--
-- The column is covered by the jobs table's existing policies. Nothing here
-- changes who may do what.
--
-- The edit log (sql/114) gets a rule for the new column and for the case
-- fields of a work item, so a change to them is recorded like any other:
-- audit_field_rules() is replaced with the same list plus those rows.
--
-- Read-only check after: sql/maintenance/check-case-conversion.sql.
-- ============================================================================

set lock_timeout = '10s';

alter table public.jobs add column if not exists case_meta jsonb;
alter table public.jobs drop constraint if exists jobs_case_meta_valid;
alter table public.jobs add constraint jobs_case_meta_valid check (
  case_meta is null or (jsonb_typeof(case_meta) = 'object' and pg_column_size(case_meta) <= 8000));

comment on column public.jobs.case_meta is
  'The case beyond its work items (docs/ADD-JOB-PLAN.md): {"missing": [FDI…]}. Null: nothing to say.';

-- ── The edit log: what to record for the new column and the item fields ─────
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

    -- the patient's own tooth chart
    ('patient_teeth', 'staatus', 'value'), ('patient_teeth', 'markus', 'changed'),
    ('patient_teeth', 'patient_id', 'skip'), ('patient_teeth', 'fdi', 'skip'), ('patient_teeth', 'updated_at', 'skip')
$$;
revoke execute on function public.audit_field_rules() from public, anon, authenticated;

select public.lock_anon_functions();
