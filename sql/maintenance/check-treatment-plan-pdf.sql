-- ============================================================================
-- READ ONLY. Is sql/176 there (the treatment plan PDF is a recorded export)?
-- Paste whole into the SQL Editor (the test copy first). It changes nothing.
-- One row per check; ok = false is missing. It shows no plan, no patient and
-- no price.
-- ============================================================================

select 'the treatment plan PDF is a known export' as check,
       'treatment_plan_pdf' = any (public.export_kinds()) as ok
union all
select 'every earlier export is still known',
       array['audit_log', 'jobs', 'customers', 'invoices', 'patient_contacts', 'payouts', 'payout_lines',
             'revision_repricing', 'pay_people', 'pay_lines'] <@ public.export_kinds()
union all
select 'presenting a plan is there (sql/175)',
       to_regprocedure('public.present_treatment_plan(uuid, jsonb)') is not null
union all
select 'the audit log accepts plan_present',
       exists (select 1 from pg_constraint where conname = 'audit_log_action_valid'
                 and pg_get_constraintdef(oid) like '%plan_present%');
