-- ============================================================================
-- READ ONLY. Is sql/183 there (the patient's own files)? Paste whole into the
-- SQL Editor (the test copy first), AFTER 183. It changes nothing. One row
-- per check; ok = false is missing or wrong. Then how many patient files
-- there are (numbers only, never a patient or a file name).
-- ============================================================================

select 'patient_files is there, with row level security' as check,
       coalesce((select c.relrowsecurity from pg_class c join pg_namespace n on n.oid = c.relnamespace
                  where n.nspname = 'public' and c.relname = 'patient_files'), false) as ok
union all
select 'signed-in users may only select (the writes go through the functions); anon nothing',
       coalesce(has_table_privilege('authenticated', 'public.patient_files', 'select')
                and not has_table_privilege('authenticated', 'public.patient_files', 'insert')
                and not has_table_privilege('authenticated', 'public.patient_files', 'update')
                and not has_table_privilege('authenticated', 'public.patient_files', 'delete')
                and not has_table_privilege('anon', 'public.patient_files', 'select'), false)
union all
select 'its policies: patients.read to list; the second factor',
       (select count(*) = 2 from pg_policies
         where schemaname = 'public' and tablename = 'patient_files'
           and policyname in ('patient_files_select', 'mfa_required'))
union all
select 'the functions are there: register, confirm, delete, the audited download, the name',
       (select count(*) = 5 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
         where n.nspname = 'public'
           and p.proname in ('register_patient_file', 'confirm_patient_file', 'delete_patient_file',
                             'request_patient_file_download', 'patient_file_name'))
union all
select 'anon runs none of them',
       not exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                    where n.nspname = 'public'
                      and p.proname in ('register_patient_file', 'confirm_patient_file', 'delete_patient_file',
                                        'request_patient_file_download', 'patient_file_name', 'patient_upload_slot_open')
                      and has_function_privilege('anon', p.oid, 'execute'))
union all
select 'storage: one insert policy for a registered slot (patient_files_insert)',
       exists (select 1 from pg_policies where schemaname = 'storage' and tablename = 'objects'
                and policyname = 'patient_files_insert' and cmd = 'INSERT')
union all
select 'storage: no select, update or delete policy reads or changes the files (only file-link does)',
       not exists (select 1 from pg_policies where schemaname = 'storage' and tablename = 'objects'
                    and cmd in ('SELECT', 'UPDATE', 'DELETE', 'ALL')
                    and (policyname like 'job_files%' or policyname like 'patient_files%'
                         or coalesce(qual, '') like '%job-files%'))
union all
select 'the bucket job-files is there and private',
       coalesce((select not b.public from storage.buckets b where b.id = 'job-files'), false)
union all
select 'every patient file is with its patient''s clinic',
       not exists (select 1 from public.patient_files f join public.patients p on p.id = f.patient_id
                    where f.org_id is distinct from p.clinic_id)
union all
select 'patient_files is in the realtime publication',
       exists (select 1 from pg_publication_tables
                where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'patient_files')
union all
select 'patient files: ' || count(*) filter (where f.deleted_at is null and f.completed_at is not null)
       || ' stored, ' || count(*) filter (where f.completed_at is null and f.deleted_at is null) || ' unfinished uploads, '
       || count(*) filter (where f.deleted_at is not null) || ' deleted (kept), '
       || count(*) filter (where f.patient_id is null) || ' of deleted patients (kept)',
       true
  from public.patient_files f;
