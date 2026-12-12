-- ============================================================================
-- READ ONLY. Is sql/179 there (health notes for doctors only), and did the
-- notes move? Paste whole into the SQL Editor (the test copy first), AFTER
-- 179. It changes nothing. One row per check; ok = false is missing or
-- wrong. Then how many patients have each note (numbers only, never a
-- patient or a note), and one row per member who holds patients.health
-- (name and role). Who lost the notes: check-patient-health-access.sql.
-- ============================================================================

select 'patient_health is there, with row level security' as check,
       coalesce((select c.relrowsecurity from pg_class c join pg_namespace n on n.oid = c.relnamespace
                  where n.nspname = 'public' and c.relname = 'patient_health'), false) as ok
union all
select 'signed-in users may select, insert and update it; not delete; anon nothing',
       coalesce(has_table_privilege('authenticated', 'public.patient_health', 'select')
                and has_table_privilege('authenticated', 'public.patient_health', 'insert')
                and has_table_privilege('authenticated', 'public.patient_health', 'update')
                and not has_table_privilege('authenticated', 'public.patient_health', 'delete')
                and not has_table_privilege('anon', 'public.patient_health', 'select'), false)
union all
select 'its policies: patients.health to read, and patients.write to write; the second factor',
       (select count(*) = 4 from pg_policies
         where schemaname = 'public' and tablename = 'patient_health'
           and policyname in ('patient_health_select', 'patient_health_insert', 'patient_health_update', 'mfa_required'))
union all
select 'the old build guard is on patients (patients_health_route)',
       exists (select 1 from pg_trigger t join pg_class c on c.oid = t.tgrelid
                where c.relname = 'patients' and t.tgname = 'patients_health_route' and not t.tgisinternal)
union all
select 'no patient of a clinic has a note left in the old columns',
       not exists (select 1 from public.patients p
                    where p.clinic_id is not null
                      and (p.ravikaart is distinct from public.patient_health_moved_text()
                           or p.allergiad is distinct from public.patient_health_moved_text()
                           or p.eelistused is distinct from public.patient_health_moved_text()
                           or p.varvi_eelistus is distinct from public.patient_health_moved_text()
                           or p.lougad is distinct from public.patient_health_moved_text()
                           or p.lougaliiges is distinct from public.patient_health_moved_text()))
union all
select 'every note is with its patient''s clinic',
       not exists (select 1 from public.patient_health h join public.patients p on p.id = h.patient_id
                    where h.org_id is distinct from p.clinic_id)
union all
select 'patient_health is in the realtime publication',
       exists (select 1 from pg_publication_tables
                where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'patient_health')
union all
select 'patients with notes: ' || count(*)
       || '; treatment notes ' || count(*) filter (where nullif(btrim(h.ravikaart), '') is not null)
       || ', allergies ' || count(*) filter (where nullif(btrim(h.allergiad), '') is not null)
       || ', material ' || count(*) filter (where nullif(btrim(h.eelistused), '') is not null)
       || ', shade ' || count(*) filter (where nullif(btrim(h.varvi_eelistus), '') is not null)
       || ', occlusion ' || count(*) filter (where nullif(btrim(h.lougad), '') is not null)
       || ', TMJ ' || count(*) filter (where nullif(btrim(h.lougaliiges), '') is not null)
       || ', checked ' || count(*) filter (where h.checked_at is not null),
       true
  from public.patient_health h
union all
select 'rows of no clinic, left as they were (nobody sees them): ' || count(*), true
  from public.patients p where p.clinic_id is null
union all
select 'patients.health: ' || coalesce(pr.full_name, '(no name)') || ' (' || coalesce(pr.org_role, pr.role, '?') || ')', true
  from public.worker_permissions w
  join public.profiles pr on pr.id = w.profile_id
 where w.permission = 'patients.health' and w.granted;
