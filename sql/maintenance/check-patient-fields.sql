-- ============================================================================
-- READ ONLY. Is sql/181 there (sex, language and preferred doctor on
-- patients; anticoagulants and smoker in patient_health)? Paste whole into
-- the SQL Editor (the test copy first), AFTER 181. It changes nothing. One
-- row per check; ok = false is missing or wrong. Then how many patients have
-- each field (numbers only, never a patient or a note).
-- ============================================================================

select 'patients has sex, language and preferred_doctor_id, all nullable' as check,
       (select count(*) = 3 from information_schema.columns
         where table_schema = 'public' and table_name = 'patients'
           and column_name in ('sex', 'language', 'preferred_doctor_id') and is_nullable = 'YES') as ok
union all
select 'patient_health has anticoagulants, anticoagulants_note and smoker (behind patients.health)',
       (select count(*) = 3 from information_schema.columns
         where table_schema = 'public' and table_name = 'patient_health'
           and column_name in ('anticoagulants', 'anticoagulants_note', 'smoker'))
union all
select 'patients has no anticoagulants or smoker column (health data stays out of patients)',
       not exists (select 1 from information_schema.columns
                    where table_schema = 'public' and table_name = 'patients'
                      and column_name in ('anticoagulants', 'anticoagulants_note', 'smoker'))
union all
select 'the preferred doctor check is on patients (patients_preferred_doctor_check)',
       exists (select 1 from pg_trigger t join pg_class c on c.oid = t.tgrelid
                where c.relname = 'patients' and t.tgname = 'patients_preferred_doctor_check' and not t.tgisinternal)
union all
select 'every preferred doctor is someone of the patient''s clinic',
       not exists (select 1 from public.patients p left join public.profiles pr on pr.id = p.preferred_doctor_id
                    where p.preferred_doctor_id is not null and pr.clinic_id is distinct from p.clinic_id)
union all
select 'the audit log has a rule for each new column',
       (select count(*) = 6 from public.audit_field_rules()
         where (tbl = 'patients' and col in ('sex', 'language', 'preferred_doctor_id'))
            or (tbl = 'patient_health' and col in ('anticoagulants', 'anticoagulants_note', 'smoker')))
union all
select 'patients with sex ' || count(*) filter (where p.sex is not null)
       || ', language ' || count(*) filter (where p.language is not null)
       || ', preferred doctor ' || count(*) filter (where p.preferred_doctor_id is not null),
       true
  from public.patients p;
