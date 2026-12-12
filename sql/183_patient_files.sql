-- ============================================================================
-- Wivo - migration 183: files of the patient, not of a job
-- Run this ON ITS OWN, in a separate query, AFTER 182.
-- Then, as a SEPARATE query:  notify pgrst, 'reload schema';
-- ============================================================================
--
-- docs/PLAN-PATIENT-CARD.md, "What needs a migration" 5. An OPG, an X-ray, a
-- photo or a signed consent belongs to the patient, not to one job. Until
-- now the only files were a job's (sql/072). This adds the patient's own,
-- under the same rules as a job's files:
--
-- 1. patient_files: one row per stored file.
--      kind         xray | opg | photo | consent | other
--      teeth        the FDI teeth it shows (optional; a tooth's card lists it)
--      taken_on     the day it was taken or signed (optional; not in the future)
--      file_name    made here (the kind, the day and a short id), never the
--                   name the file had on the computer (it may name the patient)
--      sha256, size, mime_type, storage_path, uploaded_by / _at,
--      completed_at (the bytes are in Storage), deleted_at / deleted_by.
--    org_id is the patient's clinic, set by register_patient_file.
-- 2. STORAGE: the same private bucket as the job files ('job-files'), under
--    patients/<clinic>/<patient>/<file id> (as sql/138 put a Network order's
--    files under client-orders/...). No new bucket, so no new bucket setting;
--    the bucket's size limit (500 MB) and its privacy are the job files'.
--      - Upload: register_patient_file (rights, the path) -> the app uploads
--        to exactly that path -> confirm_patient_file. The insert policy
--        patient_files_insert accepts only a path this user registered and has
--        not filled; nothing else can be written, nothing overwritten.
--      - No select, update or delete policy on storage.objects for these
--        objects (as sql/137 for job files): nobody signed in reads, signs,
--        replaces or removes them through the API.
--      - Download ONLY through the file-link Edge Function ({ patientFileId }):
--        it calls request_patient_file_download AS THE USER (the rights, the
--        audit entry, a two-minute grant as a record) and only then signs a
--        60-second link with the service key.
-- 3. WHO: listing and downloading need patients.read; adding and deleting
--    need patients.write. Never a patient-role login, another clinic, anon or
--    a password-only session (ensure_mfa_policies on the table; has_mfa() in
--    every function, besides file-link's own check). No partner ever reads
--    them: a partner reaches only a shared job's files (sql/092).
-- 4. RETENTION as the job files' (sql/072, 089): nothing is deleted for real.
--    "Delete" marks the row deleted (deleted_at / deleted_by) and the file
--    stays in Storage. Deleting the patient keeps the rows (patient_id set to
--    null, as jobs.patient_id), so the stored objects are never orphaned
--    without a record; such a row is shown to nobody. Only the clinic's own
--    deletion (organisation exit, service key) removes the rows.
-- 5. AUDIT: every upload, download and deletion is in the audit log under
--    the patient ('patient:<id>'), with the file's id and kind, never its name
--    ('upload', 'download', 'file_deleted': actions that already exist).
-- 6. Realtime: in the publication, so the card's Files block updates live.
--
-- OLD BUILDS (2.4.0) never read the table; the new storage policy only adds
-- a way to write a registered path. Nothing they do changes.
--
-- New table: org_id, RLS, ensure_mfa_policies(). New functions:
-- lock_anon_functions(). ASCII only.
-- Tests: sql/test/patientFiles.test.ts. Read-only check:
-- sql/maintenance/check-patient-files.sql.
-- ============================================================================

set lock_timeout = '10s';

-- -- 1. The table ------------------------------------------------------------------

create table if not exists public.patient_files (
  id            uuid primary key default gen_random_uuid(),
  org_id        uuid not null references public.clinics(id) on delete cascade,
  patient_id    uuid references public.patients(id) on delete set null,
  kind          text not null check (kind in ('xray', 'opg', 'photo', 'consent', 'other')),
  teeth         smallint[] not null default '{}'
                check (teeth <@ array[11,12,13,14,15,16,17,18,21,22,23,24,25,26,27,28,
                                      31,32,33,34,35,36,37,38,41,42,43,44,45,46,47,48]::smallint[]),
  taken_on      date,
  sha256        text not null check (sha256 ~ '^[0-9a-f]{64}$'),
  size          bigint not null check (size >= 0),
  mime_type     text check (mime_type is null or char_length(mime_type) <= 120),
  file_name     text not null,
  storage_path  text not null unique,
  uploaded_by   uuid references auth.users(id) on delete set null,
  uploaded_at   timestamptz not null default now(),
  completed_at  timestamptz,
  deleted_at    timestamptz,
  deleted_by    uuid references auth.users(id) on delete set null
);
create index if not exists patient_files_patient_idx on public.patient_files (patient_id) where deleted_at is null;
create index if not exists patient_files_org_idx on public.patient_files (org_id);

-- -- 2. Row level security: read only, the writes through the functions -------------

alter table public.patient_files enable row level security;
revoke all on public.patient_files from anon;
revoke all on public.patient_files from authenticated;
grant select on public.patient_files to authenticated;

drop policy if exists "patient_files_select" on public.patient_files;
create policy "patient_files_select" on public.patient_files for select to authenticated
  using (org_id = public.my_org_id() and patient_id is not null
         and public.my_role() is distinct from 'patient' and public.has_perm('patients.read'));
-- No insert, update or delete policy (and no grant): register, confirm and
-- delete go through the functions below.

-- -- 3. The rights --------------------------------------------------------------------

/** May the signed-in person see this patient's files (and download them)? */
create or replace function public.may_read_patient_files(p_patient uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select auth.uid() is not null
     and public.has_mfa()
     and public.my_role() is distinct from 'patient'
     and exists (select 1 from public.patients p where p.id = p_patient and p.clinic_id = public.my_org_id())
     and public.has_perm('patients.read')
$$;

/** May the signed-in person add (or delete) this patient's files? */
create or replace function public.may_write_patient_files(p_patient uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select auth.uid() is not null
     and public.has_mfa()
     and public.my_role() is distinct from 'patient'
     and exists (select 1 from public.patients p where p.id = p_patient and p.clinic_id = public.my_org_id())
     and public.has_perm('patients.write')
$$;

-- -- 4. Upload: register, the bytes, confirm --------------------------------------------

/**
 * Step 1: the row and the exact path the bytes must go to. The name is made
 * here: "<kind>_<day>_<short id>.<ext>", never the original file name.
 */
create or replace function public.register_patient_file(
  p_patient   uuid,
  p_kind      text,
  p_sha256    text,
  p_size      bigint,
  p_mime      text,
  p_extension text,
  p_teeth     smallint[] default '{}',
  p_taken_on  date default null
) returns public.patient_files
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  v_org  uuid;
  v_id   uuid := gen_random_uuid();
  v_ext  text := left(lower(regexp_replace(coalesce(p_extension, ''), '[^A-Za-z0-9]', '', 'g')), 10);
  v_day  date := coalesce(p_taken_on, current_date);
  r      public.patient_files;
begin
  if not public.may_write_patient_files(p_patient) then
    raise exception 'Not allowed to add a file to this patient' using errcode = '42501';
  end if;
  if p_taken_on is not null and p_taken_on > current_date + 1 then
    raise exception 'A file cannot be dated in the future' using errcode = '23514';
  end if;
  select p.clinic_id into v_org from public.patients p where p.id = p_patient;

  insert into public.patient_files (id, org_id, patient_id, kind, teeth, taken_on, sha256, size, mime_type,
                                    file_name, storage_path, uploaded_by)
  values (v_id, v_org, p_patient, p_kind, coalesce(p_teeth, '{}'), p_taken_on, lower(p_sha256), p_size, left(p_mime, 120),
          p_kind || '_' || to_char(v_day, 'YYYY-MM-DD') || '_' || left(v_id::text, 8)
            || case when v_ext <> '' then '.' || v_ext else '' end,
          'patients/' || v_org || '/' || p_patient || '/' || v_id,
          auth.uid())
  returning * into r;

  perform public.audit(v_org, 'upload', 'patient:' || p_patient,
    jsonb_build_object('patient_file', v_id, 'kind', p_kind, 'size', p_size));
  return r;
end;
$$;

/** The storage insert policy's question: is this a slot this user registered and has not filled? */
create or replace function public.patient_upload_slot_open(p_path text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.patient_files f
     where f.storage_path = p_path and f.uploaded_by = auth.uid()
       and f.completed_at is null and f.deleted_at is null)
$$;

drop policy if exists "patient_files_insert" on storage.objects;
create policy "patient_files_insert" on storage.objects
  for insert to authenticated with check (
    bucket_id = 'job-files' and public.patient_upload_slot_open(name)
  );
-- No select, update or delete policy for these objects (sql/137): read only
-- through file-link, never replaced, never removed through the API.

/** Step 3: the bytes are in Storage. */
create or replace function public.confirm_patient_file(p_file uuid)
returns void
language plpgsql
volatile
security definer
set search_path = public
as $$
declare f public.patient_files;
begin
  select * into f from public.patient_files where id = p_file and uploaded_by = auth.uid() and deleted_at is null;
  if f.id is null then
    raise exception 'File not found' using errcode = '42501';
  end if;
  if not exists (select 1 from storage.objects where bucket_id = 'job-files' and name = f.storage_path) then
    raise exception 'The upload has not finished' using errcode = '22023';
  end if;
  update public.patient_files set completed_at = coalesce(completed_at, now()) where id = p_file;
end;
$$;

-- -- 5. Delete: marked, never removed ------------------------------------------------------

/** Soft delete (sql/072's rule): the row and the stored file stay; the audit names the kind, never the name. */
create or replace function public.delete_patient_file(p_file uuid)
returns void
language plpgsql
volatile
security definer
set search_path = public
as $$
declare f public.patient_files;
begin
  select * into f from public.patient_files where id = p_file;
  if f.id is null or f.patient_id is null or f.org_id <> public.my_org_id()
     or not public.may_write_patient_files(f.patient_id) then
    raise exception 'Not allowed to delete this file' using errcode = '42501';
  end if;
  if f.deleted_at is null then
    update public.patient_files set deleted_at = now(), deleted_by = auth.uid() where id = p_file;
    perform public.audit(f.org_id, 'file_deleted', 'patient:' || f.patient_id,
      jsonb_build_object('patient_file', f.id, 'kind', f.kind));
  end if;
end;
$$;

-- -- 6. Download: only through file-link -------------------------------------------------

/**
 * The audited way to a patient's file: the rights, the audit entry, a
 * two-minute grant (a record only: nothing reads grants for access since
 * sql/137), and the path. file-link calls it as the user, then signs.
 */
create or replace function public.request_patient_file_download(p_file uuid)
returns text
language plpgsql
volatile
security definer
set search_path = public
as $$
declare f public.patient_files;
begin
  select * into f from public.patient_files
   where id = p_file and deleted_at is null and completed_at is not null and patient_id is not null;
  if f.id is null or f.org_id <> public.my_org_id() or not public.may_read_patient_files(f.patient_id) then
    raise exception 'File not found' using errcode = '42501';
  end if;
  perform public.audit(f.org_id, 'download', 'patient:' || f.patient_id,
    jsonb_build_object('patient_file', f.id, 'kind', f.kind));
  insert into public.file_download_grant (org_id, user_id, storage_path)
  values (f.org_id, auth.uid(), f.storage_path);
  return f.storage_path;
end;
$$;

/** The name file-link gives the download, with the same rights. */
create or replace function public.patient_file_name(p_file uuid)
returns text
language sql
stable
security definer
set search_path = public
as $$
  select f.file_name from public.patient_files f
   where f.id = p_file and f.deleted_at is null and f.patient_id is not null
     and f.org_id = public.my_org_id() and public.may_read_patient_files(f.patient_id)
$$;

-- -- 7. Who may run what ----------------------------------------------------------------------

do $$
declare f text;
begin
  foreach f in array array[
    'public.may_read_patient_files(uuid)', 'public.may_write_patient_files(uuid)',
    'public.register_patient_file(uuid, text, text, bigint, text, text, smallint[], date)',
    'public.patient_upload_slot_open(text)', 'public.confirm_patient_file(uuid)',
    'public.delete_patient_file(uuid)', 'public.request_patient_file_download(uuid)',
    'public.patient_file_name(uuid)'
  ] loop
    execute format('revoke execute on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;

-- -- 8. Live updates ---------------------------------------------------------------------------

do $$
begin
  if not exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    create publication supabase_realtime;
  end if;
  if not exists (select 1 from pg_publication_tables
                  where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'patient_files') then
    alter publication supabase_realtime add table public.patient_files;
  end if;
end $$;

select public.ensure_mfa_policies();
select public.lock_anon_functions();

-- -- Verify (read only) ------------------------------------------------------------------
-- sql/maintenance/check-patient-files.sql
