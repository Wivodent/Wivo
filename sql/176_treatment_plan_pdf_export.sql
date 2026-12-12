-- ============================================================================
-- Wivo - migration 176: the treatment plan PDF is a recorded export
-- Run this ON ITS OWN, in a separate query, AFTER 175.
-- Then, as a SEPARATE query:  notify pgrst, 'reload schema';
-- ============================================================================
--
-- docs/PLAN-TREATMENT-PLAN.md 8.6 and 5.9, release 2 step 5 (the options for
-- the patient and the PDF).
--
-- Every export leaves an audit entry before the file is made (sql/106). The
-- treatment plan's PDF is one: the app calls
--   audit_export('treatment_plan_pdf', 1, {"options": n, "language": "lv"})
-- FIRST, then present_treatment_plan (sql/175: the 'presented' snapshot and
-- the audit entry 'plan_present' with its hash), and only then makes the
-- file. audit_export refuses a kind it does not know, so the new kind is
-- added to export_kinds(), with every kind it had (sql/121).
--
-- The entry records the export, the number of plans (1) and the filters
-- (the number of options and the plan's language): never a patient, a
-- tooth, a treatment or a price.
--
-- No table changes, no new table, no new function: export_kinds() is
-- redefined with the full list. Ends with lock_anon_functions().
-- Tests: sql/test/auditExports.test.ts, sql/test/treatmentPlanPdf.test.ts.
-- The plan's release 3 migrations move to 177 and 178.
-- ============================================================================

set lock_timeout = '10s';

/** The exports the app has (sql/106, 121), with the treatment plan's PDF. */
create or replace function public.export_kinds()
returns text[]
language sql
immutable
set search_path = public
as $$
  select array['audit_log', 'jobs', 'customers', 'invoices', 'patient_contacts',
               'payouts', 'payout_lines', 'revision_repricing',
               'pay_people', 'pay_lines', 'treatment_plan_pdf']
$$;

select public.lock_anon_functions();

-- -- Verify (read only) ----------------------------------------------------------
-- sql/maintenance/check-treatment-plan-pdf.sql
