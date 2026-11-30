-- ============================================================================
-- Wivo — migration 161: a step's doer attaches files; mentions follow who can
-- open the job ("Give access")
-- Run AFTER sql/160. Then, as a SEPARATE query:  notify pgrst, 'reload schema';
-- ============================================================================
--
-- docs/WORK-STEPS-PLAN.md §14 (Kevin's decisions, 2026-11-30).
--
-- 1. FILES BY THE STEP'S DOER
--    register_job_file gets a last argument p_stage (default null). The
--    7-argument function is DROPPED and the 8-argument one made, so a
--    PostgREST call by name is never ambiguous; an older build calling with
--    the 7 named arguments (or positionally, with 6 or 7) still resolves.
--    With p_stage:
--      - the node must be a job_stage row of p_job (22023), and the caller a
--        member of the job's own clinic (a partner is refused, 42501: steps
--        are the clinic's own, as in sql/160);
--      - allowed when may_upload_job_file(job, type) allows it (unchanged), OR
--        the caller is one of THAT node's people (job_stage_person), the node
--        not skipped (may_add_step_file). A DONE node is allowed: the handover
--        file is attached right before, or while, the node is marked done, and
--        an upload that finishes a moment after the mark must not fail;
--      - the new row's job_file.job_stage_id = p_stage.
--    Without p_stage: exactly as sql/123. A new version (p_supersedes) still
--    needs jobs.write in the job's own clinic, with or without p_stage.
--    upload_slot_open / preview_slot_open (the Storage insert) accept the same
--    doer for a file registered on their node (not a new version), so the
--    bytes can follow the row; the slot still closes with the right.
--    may_upload_job_file(uuid, text) is unchanged (other functions use it).
--    post_job_message / mark_job_node_done_handover keep sql/160's tagging
--    rule: a file already tagged with a step keeps its step.
--
-- 2. WHO MAY BE MENTIONED, AND "GIVE ACCESS"
--    job_viewer (job, profile, org, granted_by, granted_at): someone given
--    access to one job. Read by the clinic's members who can read that job;
--    written only by grant_job_access. Whoever is in it OPENS the job as a
--    jobs.read reader does: jobs_select (my_viewer_jobs(), every other branch
--    kept exactly) and can_read_own_job get the branch, so the job's stages,
--    their people, its files (job_files, request_file_download, previews) and
--    its thread (job_thread, may_use_job_thread; a reader may post, as for
--    jobs.read) follow, since all of them ask can_read_own_job. No write right
--    widens: editing the job (jobs_update) needs jobs.write, files need
--    jobs.write / files.write / a node, a step's moves need its people.
--    Clinic-wide lists keyed on jobs.read (delivery problems, fits, workflow
--    templates) stay as they are: a viewer sees one job, not the board.
--
--    job_can_open(job, profile)   can_read_own_job for another profile
--                                 (profile_has_perm is has_perm's twin).
--    job_mention_people(job)      the job's clinic members (owner / worker,
--                                 the set notify_member accepts), the caller
--                                 left out, with can_open; for a caller who
--                                 can read the job, refused otherwise.
--    may_grant_job_access(job)    the owner, an organisation admin, or whoever
--                                 may_edit_job_stages(job).
--    grant_job_access(job, who)   may_grant required; a member of the job's
--                                 clinic only; idempotent. A new grant is in
--                                 the audit log ('permission', granted
--                                 ['job_access'], the job) and DELIVERS the
--                                 person's pending mentions on this job: one
--                                 'mention' per message naming them with no
--                                 'mention' for it yet (a handover put on two
--                                 next nodes is one handover: told once), with
--                                 sql/160's detail {message, stage, stage_key}.
--                                 Granting again sends nothing.
--    post_job_message and mark_job_node_done_handover (sql/160, every rule
--    kept): a mentioned person who cannot open the job is STILL stored in
--    messages.mentions (checked_mentions still refuses non-members) but is not
--    told, neither 'mention' nor 'step_message' / 'step_handover'; nobody who
--    cannot open the job gets a step notice either.
--
-- Tests: sql/test/mentionAccess.test.ts. Read-only check:
-- sql/maintenance/check-mention-access.sql.
-- ============================================================================

set lock_timeout = '10s';

-- ── 1. Who can open a job: the viewer table ─────────────────────────────────

create table if not exists public.job_viewer (
  job_id     uuid not null references public.jobs(id) on delete cascade,
  profile_id uuid not null references public.profiles(id) on delete cascade,
  org_id     uuid not null references public.clinics(id) on delete cascade,
  granted_by uuid,
  granted_at timestamptz not null default now(),
  primary key (job_id, profile_id)
);
create index if not exists job_viewer_profile_idx on public.job_viewer (profile_id);
create index if not exists job_viewer_org_idx on public.job_viewer (org_id);

alter table public.job_viewer enable row level security;

-- Written only by grant_job_access (SECURITY DEFINER): no insert, update or
-- delete policy, and no such grant.
revoke all on public.job_viewer from public, anon, authenticated;
grant select on public.job_viewer to authenticated;

/** The jobs I was given access to: for jobs_select, evaluated once per query (as my_stage_jobs). */
create or replace function public.my_viewer_jobs()
returns uuid[]
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(array_agg(v.job_id), '{}')
    from public.job_viewer v
   where auth.uid() is not null and v.profile_id = auth.uid() and v.org_id = public.my_org_id()
$$;
revoke execute on function public.my_viewer_jobs() from public, anon;
grant execute on function public.my_viewer_jobs() to authenticated;

-- sql/123, plus the viewer branch; every other condition exactly as it was.
drop policy if exists "jobs_select" on public.jobs;
create policy "jobs_select" on public.jobs
  for select using (
    clinic_id = public.my_clinic_id() and deleted_at is null
    and (public.has_perm('jobs.read')
         or public.job_is_mine(assigned_to, designed_by, work_items)
         or id = any ((select public.my_stage_jobs())::uuid[])
         or id = any ((select public.my_viewer_jobs())::uuid[]))
  );

-- sql/123, plus the viewer branch.
create or replace function public.can_read_own_job(p_job uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.jobs j
     where j.id = p_job and j.clinic_id = public.my_org_id() and j.deleted_at is null
       and (public.has_perm('jobs.read')
            or public.job_is_mine(j.assigned_to, j.designed_by, j.work_items)
            or public.on_job_stage(j.id)
            or exists (select 1 from public.job_viewer v
                        where v.job_id = j.id and v.profile_id = auth.uid() and v.org_id = j.clinic_id))
  )
$$;

drop policy if exists "job_viewer_select" on public.job_viewer;
create policy "job_viewer_select" on public.job_viewer
  for select to authenticated using (org_id = public.my_org_id() and public.can_read_own_job(job_id));

-- ── 2. The same test for another profile ────────────────────────────────────

/** has_perm(perm) for p_profile instead of the caller: owner everything, patient visits.read, a worker what is granted in their clinic. */
create or replace function public.profile_has_perm(p_profile uuid, p_perm text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce((
    select case
      when p.role = 'owner' then true
      when p.role = 'patient' then p_perm = 'visits.read'
      else exists (select 1 from public.worker_permissions w
                    where w.profile_id = p.id and w.clinic_id = p.clinic_id
                      and w.permission = p_perm and w.granted)
    end
      from public.profiles p where p.id = p_profile), false)
$$;
revoke execute on function public.profile_has_perm(uuid, text) from public, anon, authenticated;

/** can_read_own_job(p_job) as p_profile would get it: jobs.read, their own work, a step of it not skipped, or a viewer. */
create or replace function public.job_can_open(p_job uuid, p_profile uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.jobs j join public.profiles p on p.id = p_profile
     where j.id = p_job and j.clinic_id = p.clinic_id and j.deleted_at is null
       and (public.profile_has_perm(p.id, 'jobs.read')
            or j.assigned_to = p.id
            or j.designed_by = p.id
            or exists (select 1 from jsonb_array_elements(case when jsonb_typeof(j.work_items) = 'array'
                                                               then j.work_items else '[]'::jsonb end) wi
                        where wi ->> 'designed_by' = p.id::text)
            or exists (select 1 from public.job_stage s join public.job_stage_person sp on sp.job_stage_id = s.id
                        where s.job_id = j.id and s.skipped_at is null
                          and sp.profile_id = p.id and sp.org_id = p.clinic_id)
            or exists (select 1 from public.job_viewer v
                        where v.job_id = j.id and v.profile_id = p.id and v.org_id = j.clinic_id))
  )
$$;
revoke execute on function public.job_can_open(uuid, uuid) from public, anon, authenticated;

/** Of p_people, those who can open the job, in the order given. */
create or replace function public.job_openers(p_job uuid, p_people uuid[])
returns uuid[]
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(array_agg(u.x order by u.o), '{}')
    from unnest(coalesce(p_people, '{}')) with ordinality u(x, o)
   where u.x is not null and public.job_can_open(p_job, u.x)
$$;
revoke execute on function public.job_openers(uuid, uuid[]) from public, anon, authenticated;

-- ── 3. The @ list and "Give access" ─────────────────────────────────────────

/** Whom the @ list offers on this job: the clinic's members (not the caller), and whether each can open it. */
create or replace function public.job_mention_people(p_job uuid)
returns table (profile_id uuid, full_name text, can_open boolean)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_org uuid;
begin
  if not public.can_read_own_job(p_job) then
    raise exception 'Job not found' using errcode = '42501';
  end if;
  select clinic_id into v_org from public.jobs where id = p_job;
  return query
    select p.id, p.full_name, public.job_can_open(p_job, p.id)
      from public.profiles p
     where p.clinic_id = v_org and p.role in ('owner', 'worker') and p.id is distinct from auth.uid()
     order by lower(coalesce(p.full_name, '')), p.id;
end;
$$;
revoke execute on function public.job_mention_people(uuid) from public, anon;
grant execute on function public.job_mention_people(uuid) to authenticated;

/** May I give someone access to this job? The owner, an organisation admin, or whoever may edit its steps. */
create or replace function public.may_grant_job_access(p_job uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.jobs j
     where j.id = p_job and j.clinic_id = public.my_org_id() and j.deleted_at is null
       and (public.my_role() = 'owner' or public.is_org_admin() or public.may_edit_job_stages(j.id)))
$$;
revoke execute on function public.may_grant_job_access(uuid) from public, anon;
grant execute on function public.may_grant_job_access(uuid) to authenticated;

/**
 * Give one member of the job's clinic access to this job (header, 2). A new
 * grant is audited and delivers the mentions that waited for it.
 */
create or replace function public.grant_job_access(p_job uuid, p_profile uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_org  uuid;
  v_new  boolean;
  r      record;
begin
  if not public.may_grant_job_access(p_job) then
    raise exception 'Not allowed to give access to this job' using errcode = '42501';
  end if;
  select clinic_id into v_org from public.jobs where id = p_job;
  if not public.is_clinic_member(v_org, p_profile) then
    raise exception 'Only members of the clinic can be given access' using errcode = '22023';
  end if;

  insert into public.job_viewer (job_id, profile_id, org_id, granted_by)
  values (p_job, p_profile, v_org, auth.uid())
  on conflict (job_id, profile_id) do nothing;
  v_new := found;
  if not v_new then
    return;
  end if;
  perform public.audit(v_org, 'permission', 'user:' || p_profile,
    jsonb_build_object('granted', jsonb_build_array('job_access'), 'job', p_job));

  -- The mentions that waited: each message naming them, oldest first, told
  -- once. A handover on several next nodes is one handover (same author,
  -- same moment, same step it came from): told for its first node only.
  for r in
    select m.id, m.channel_id, m.job_stage_id, m.stage_key, m.kind, m.author_id, m.created_at, m.handover_from_key
      from public.messages m
      join public.channels ch on ch.id = m.channel_id and ch.kind = 'too'
      left join public.job_stage s on s.id = m.job_stage_id
     where ch.job_id = p_job and m.deleted_at is null and p_profile = any(m.mentions)
     order by m.created_at, s.position nulls last, s.id nulls last, m.id
  loop
    continue when exists (
      select 1 from public.notification n
        join public.messages m2 on m2.id::text = n.detail ->> 'message'
       where n.user_id = p_profile and n.job_id = p_job and n.kind = 'mention'
         and (m2.id = r.id
              or (r.kind = 'handover' and m2.kind = 'handover' and m2.channel_id = r.channel_id
                  and m2.author_id is not distinct from r.author_id and m2.created_at = r.created_at
                  and m2.handover_from_key is not distinct from r.handover_from_key)));
    perform public.notify_member(v_org, p_profile, p_job, 'mention',
      jsonb_strip_nulls(jsonb_build_object('message', r.id, 'stage', r.job_stage_id, 'stage_key', r.stage_key)));
  end loop;
end;
$$;
revoke execute on function public.grant_job_access(uuid, uuid) from public, anon;
grant execute on function public.grant_job_access(uuid, uuid) to authenticated;

-- ── 4. Files by the step's doer ─────────────────────────────────────────────

/** May I add a file on this node of my clinic's job as one of its people? The node not skipped (done is fine). */
create or replace function public.may_add_step_file(p_job uuid, p_stage uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select auth.uid() is not null and exists (
    select 1 from public.jobs j
      join public.job_stage s on s.job_id = j.id
      join public.job_stage_person p on p.job_stage_id = s.id
     where j.id = p_job and j.clinic_id = public.my_org_id() and j.deleted_at is null
       and s.id = p_stage and s.skipped_at is null
       and p.profile_id = auth.uid() and p.org_id = j.clinic_id)
$$;
revoke execute on function public.may_add_step_file(uuid, uuid) from public, anon, authenticated;

drop function if exists public.register_job_file(uuid, text, text, bigint, text, text, uuid);

/** sql/123, plus p_stage: the step the file is sent on, and its doer may add it (header, 1). */
create or replace function public.register_job_file(
  p_job uuid,
  p_type text,
  p_sha256 text,
  p_size bigint,
  p_mime text,
  p_extension text,
  p_supersedes uuid default null,
  p_stage uuid default null
) returns public.job_file
language plpgsql
security definer
set search_path = public
as $$
declare
  j       public.jobs;
  prev    public.job_file;
  v_id    uuid := gen_random_uuid();
  v_ver   int := 1;
  v_ext   text := lower(regexp_replace(coalesce(p_extension, ''), '[^A-Za-z0-9]', '', 'g'));
  r       public.job_file;
begin
  select * into j from public.jobs where id = p_job;
  if j.id is null or (p_stage is not null and j.clinic_id is distinct from public.my_org_id()) then
    raise exception 'Not allowed to add this file to this job' using errcode = '42501';
  end if;
  if p_stage is not null and not exists (select 1 from public.job_stage s where s.id = p_stage and s.job_id = p_job) then
    raise exception 'That step is not on this job' using errcode = '22023';
  end if;
  if not (public.may_upload_job_file(p_job, p_type)
          or (p_stage is not null and public.may_add_step_file(p_job, p_stage))) then
    raise exception 'Not allowed to add this file to this job' using errcode = '42501';
  end if;
  if p_supersedes is not null then
    if j.clinic_id = public.my_org_id() and not public.has_perm('jobs.write') then
      raise exception 'Not allowed to replace a file of this job' using errcode = '42501';
    end if;
    select * into prev from public.job_file where id = p_supersedes and job_id = p_job and deleted_at is null;
    if prev.id is null then
      raise exception 'The file to replace was not found' using errcode = '22023';
    end if;
    if prev.type <> p_type then
      raise exception 'A new version must have the same type' using errcode = '22023';
    end if;
    v_ver := prev.version + 1;
  end if;

  insert into public.job_file (id, job_id, org_id, type, version, supersedes, sha256, size, mime_type,
                               file_name, storage_path, uploaded_by, uploaded_by_org, job_stage_id)
  values (v_id, p_job, j.clinic_id, p_type, v_ver, p_supersedes, lower(p_sha256), p_size, p_mime,
          coalesce(j.job_code, j.id::text) || '_' || p_type || '_v' || v_ver
            || case when v_ext <> '' then '.' || v_ext else '' end,
          j.clinic_id || '/' || p_job || '/' || v_id,
          auth.uid(), public.my_org_id(), p_stage)
  returning * into r;

  perform public.audit(j.clinic_id, 'upload', 'file:' || v_id,
    jsonb_build_object('job', p_job, 'type', p_type, 'version', v_ver, 'size', p_size, 'by_org', public.my_org_id())
    || case when p_stage is not null then jsonb_build_object('stage', p_stage) else '{}'::jsonb end);
  if public.my_org_id() <> j.clinic_id then
    perform public.audit(public.my_org_id(), 'upload', 'file:' || v_id, jsonb_build_object('job', p_job));
  end if;
  return r;
end;
$$;
revoke execute on function public.register_job_file(uuid, text, text, bigint, text, text, uuid, uuid) from public, anon;
grant execute on function public.register_job_file(uuid, text, text, bigint, text, text, uuid, uuid) to authenticated;

/** sql/084, plus the step's doer for a file registered on their node (not a new version). */
create or replace function public.upload_slot_open(p_path text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.job_file f
     where f.storage_path = p_path and f.uploaded_by = auth.uid()
       and f.completed_at is null and f.deleted_at is null
       and f.uploaded_at > now() - interval '1 day'
       and (public.may_upload_job_file(f.job_id, f.type)
            or (f.supersedes is null and f.job_stage_id is not null
                and public.may_add_step_file(f.job_id, f.job_stage_id))))
$$;

/** sql/084, the same for the file's preview. */
create or replace function public.preview_slot_open(p_path text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.job_file f
     where f.preview_path = p_path and f.uploaded_by = auth.uid()
       and f.preview_ready_at is null and f.deleted_at is null
       and f.uploaded_at > now() - interval '1 day'
       and (public.may_upload_job_file(f.job_id, f.type)
            or (f.supersedes is null and f.job_stage_id is not null
                and public.may_add_step_file(f.job_id, f.job_stage_id))))
$$;

-- ── 5. Posting: only who can open the job is told ───────────────────────────

/** sql/160, every rule kept; the mentioned who cannot open the job are stored, not told (header, 2). */
create or replace function public.post_job_message(
  p_job uuid,
  p_body text,
  p_is_question boolean default false,
  p_file uuid default null,
  p_stage uuid default null,
  p_mentions uuid[] default '{}'
) returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id       uuid;
  v_org      uuid;
  v_key      text;
  v_mentions uuid[];
  v_detail   jsonb;
  v_told     uuid[] := '{}';
  v_people   uuid[];
begin
  if not public.may_use_job_thread(p_job, true) then
    raise exception 'Job not found' using errcode = '42501';
  end if;
  if coalesce(btrim(p_body), '') = '' and p_file is null then
    raise exception 'Empty message' using errcode = '22023';
  end if;
  if p_file is not null and not exists (
    select 1 from public.job_file f where f.id = p_file and f.job_id = p_job and f.deleted_at is null) then
    raise exception 'That file is not on this job' using errcode = '22023';
  end if;
  if p_stage is not null then
    if not public.can_read_own_job(p_job) then
      raise exception 'Step messages are for the job''s own team' using errcode = '42501';
    end if;
    select s.stage_key into v_key from public.job_stage s where s.id = p_stage and s.job_id = p_job;
    if v_key is null then
      raise exception 'That step is not on this job' using errcode = '22023';
    end if;
  end if;
  v_mentions := public.checked_mentions(p_job, p_mentions);
  select clinic_id into v_org from public.jobs where id = p_job;

  insert into public.messages (channel_id, author_id, body, is_question, file_id, job_stage_id, stage_key, mentions, kind)
  values (public.job_channel(p_job), auth.uid(), coalesce(nullif(btrim(p_body), ''), '📎'), coalesce(p_is_question, false),
          p_file, p_stage, v_key, v_mentions, 'comment')
  returning id into v_id;

  if p_file is not null and p_stage is not null then
    update public.job_file set job_stage_id = p_stage where id = p_file and job_stage_id is null;
  end if;
  if p_is_question then
    perform public.audit(v_org, 'question', 'job:' || p_job, jsonb_build_object('message', v_id));
  end if;

  v_detail := jsonb_strip_nulls(jsonb_build_object('message', v_id, 'stage', p_stage, 'stage_key', v_key));
  v_told := public.notify_members_once(v_org, p_job, public.job_openers(p_job, v_mentions), 'mention', v_detail, v_told);
  if p_stage is not null then
    v_people := public.job_node_people(p_stage)
      || coalesce((select array_agg(p.profile_id order by p.profile_id) from public.job_stage_person p
                    where p.job_stage_id = any(public.job_node_neighbours(p_stage, false, false))), '{}')
      || coalesce((select array_agg(p.profile_id order by p.profile_id) from public.job_stage_person p
                    where p.job_stage_id = any(public.job_node_neighbours(p_stage, true, false))), '{}');
    v_told := public.notify_members_once(v_org, p_job, public.job_openers(p_job, v_people), 'step_message', v_detail, v_told);
  end if;
  return v_id;
end;
$$;
revoke execute on function public.post_job_message(uuid, text, boolean, uuid, uuid, uuid[]) from public, anon;
grant execute on function public.post_job_message(uuid, text, boolean, uuid, uuid, uuid[]) to authenticated;

/** sql/160, every rule kept; only who can open the job is told (header, 2). */
create or replace function public.mark_job_node_done_handover(
  p_stage uuid,
  p_note text default null,
  p_file uuid default null,
  p_mentions uuid[] default '{}'
) returns public.job_stage
language plpgsql
security definer
set search_path = public
as $$
declare
  s          public.job_stage;
  r          public.job_stage;
  n          public.job_stage;
  v_was_done boolean;
  v_org      uuid;
  v_mentions uuid[];
  v_next     uuid[];
  v_body     text;
  v_msg      uuid;
  v_first    uuid;
  v_first_at uuid;
  v_told     uuid[] := '{}';
  v_tell     jsonb := '[]'::jsonb;
  t          jsonb;
begin
  select * into s from public.job_stage where id = p_stage;
  if s.id is null or not public.can_read_own_job(s.job_id) then
    raise exception 'Job not found' using errcode = '42501';
  end if;
  v_was_done := s.done_at is not null;
  v_org := s.org_id;
  if p_file is not null and not exists (
    select 1 from public.job_file f where f.id = p_file and f.job_id = s.job_id and f.deleted_at is null) then
    raise exception 'That file is not on this job' using errcode = '22023';
  end if;
  v_mentions := public.checked_mentions(s.job_id, p_mentions);

  r := public.mark_job_node_done(p_stage);

  if v_was_done or (coalesce(btrim(p_note), '') = '' and p_file is null) then
    return r;
  end if;
  v_body := coalesce(nullif(btrim(p_note), ''), '📎');
  v_next := public.job_node_neighbours(p_stage, true, true);
  if cardinality(v_next) = 0 then
    v_next := array[p_stage];
  end if;

  for n in select * from public.job_stage where id = any(v_next) order by position, id loop
    insert into public.messages (channel_id, author_id, body, is_question, file_id, job_stage_id, stage_key,
                                 mentions, kind, handover_from, handover_from_key)
    values (public.job_channel(s.job_id), auth.uid(), v_body, false, p_file, n.id, n.stage_key,
            v_mentions, 'handover', p_stage, s.stage_key)
    returning id into v_msg;
    if v_first is null then
      v_first := v_msg;
      v_first_at := n.id;
    end if;
    if n.id <> p_stage then
      v_tell := v_tell || jsonb_build_object('message', v_msg, 'stage', n.id, 'to', n.stage_key);
    end if;
  end loop;

  if p_file is not null then
    update public.job_file set job_stage_id = p_stage where id = p_file and job_stage_id is null;
  end if;

  v_told := public.notify_members_once(v_org, s.job_id, public.job_openers(s.job_id, v_mentions), 'mention',
    jsonb_build_object('message', v_first, 'stage', v_first_at,
                       'stage_key', (select stage_key from public.job_stage where id = v_first_at)), v_told);
  for t in select e from jsonb_array_elements(v_tell) e loop
    v_told := public.notify_members_once(v_org, s.job_id,
      public.job_openers(s.job_id, public.job_node_people((t ->> 'stage')::uuid)), 'step_handover',
      jsonb_build_object('message', t ->> 'message', 'from_key', s.stage_key, 'to_key', t ->> 'to', 'stage', t ->> 'stage'),
      v_told);
  end loop;
  return r;
end;
$$;
revoke execute on function public.mark_job_node_done_handover(uuid, text, uuid, uuid[]) from public, anon;
grant execute on function public.mark_job_node_done_handover(uuid, text, uuid, uuid[]) to authenticated;

select public.ensure_mfa_policies();
select public.lock_anon_functions();
