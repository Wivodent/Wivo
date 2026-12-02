-- ============================================================================
-- READ ONLY. Is sql/180 there (the patient's consents, append-only)? Paste
-- whole into the SQL Editor (the test copy first), AFTER 180. It changes
-- nothing. One row per check; ok = false is missing or wrong. Then how many
-- consents of each kind are recorded (numbers only, never a patient).
-- ============================================================================

select 'patient_consents is there, with row level security' as check,
       coalesce((select c.relrowsecurity from pg_class c join pg_namespace n on n.oid = c.relnamespace
                  where n.nspname = 'public' and c.relname = 'patient_consents'), false) as ok
union all
select 'signed-in users may select and insert; not update or delete; anon nothing',
       coalesce(has_table_privilege('authenticated', 'public.patient_consents', 'select')
                and has_table_privilege('authenticated', 'public.patient_consents', 'insert')
                and not has_table_privilege('authenticated', 'public.patient_consents', 'update')
                and not has_table_privilege('authenticated', 'public.patient_consents', 'delete')
                and not has_table_privilege('anon', 'public.patient_consents', 'select'), false)
union all
select 'its policies: patients.read to read, patients.write to record; the second factor',
       (select count(*) = 3 from pg_policies
         where schemaname = 'public' and tablename = 'patient_consents'
           and policyname in ('patient_consents_select', 'patient_consents_insert', 'mfa_required'))
union all
select 'the guard refuses every change and every deletion but the patient''s (patient_consents_guard)',
       exists (select 1 from pg_trigger t join pg_class c on c.oid = t.tgrelid
                where c.relname = 'patient_consents' and t.tgname = 'patient_consents_guard' and not t.tgisinternal)
union all
select 'every consent is with its patient''s clinic',
       not exists (select 1 from public.patient_consents k join public.patients p on p.id = k.patient_id
                    where k.org_id is distinct from p.clinic_id)
union all
select 'patient_consents is in the realtime publication',
       exists (select 1 from pg_publication_tables
                where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'patient_consents')
union all
select 'patients with a recorded consent: ' || count(distinct k.patient_id)
       || '; data processing ' || count(*) filter (where k.kind = 'data_processing')
       || ', SMS reminders ' || count(*) filter (where k.kind = 'sms_reminders')
       || ', recording ' || count(*) filter (where k.kind = 'recording')
       || ' (events, given and withdrawn)',
       true
  from public.patient_consents k;
