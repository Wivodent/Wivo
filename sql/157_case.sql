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
-- Read-only check after: sql/maintenance/check-case-conversion.sql.
-- ============================================================================

set lock_timeout = '10s';

alter table public.jobs add column if not exists case_meta jsonb;
alter table public.jobs drop constraint if exists jobs_case_meta_valid;
alter table public.jobs add constraint jobs_case_meta_valid check (
  case_meta is null or (jsonb_typeof(case_meta) = 'object' and pg_column_size(case_meta) <= 8000));

comment on column public.jobs.case_meta is
  'The case beyond its work items (docs/ADD-JOB-PLAN.md): {"missing": [FDI…]}. Null: nothing to say.';
