-- ============================================================================
-- Wivo — migration 160: talk per step (step threads, @mentions, the handover)
-- Run AFTER sql/159. Then, as a SEPARATE query:  notify pgrst, 'reload schema';
-- ============================================================================
--
-- docs/WORK-STEPS-PLAN.md §14 (Kevin, 2026-11-30). It builds on the job's
-- conversation as it is (the job's channel in `messages`, job_thread,
-- post_job_comment, a question as a flag) and on the case flow (sql/159: a
-- node is a job_stage row). It is not a second chat.
--
-- COLUMNS (every one optional or defaulted: no existing row changes; every
-- message so far reads as a Whole job comment)
--   messages.job_stage_id       the node the message is on (null = Whole job);
--                               on delete set null, so Edit flow removing the
--                               node keeps the message
--   messages.stage_key          the node's step, copied on insert (the tag
--                               stays when the node is gone)
--   messages.mentions           the team members named (uuid[], default '{}')
--   messages.kind               'comment' (default) or 'handover'
--   messages.handover_from      the node it was handed from (on delete set null)
--   messages.handover_from_key  that node's step, copied on insert
--   job_file.job_stage_id       the step a file was sent on (on delete set null)
--   stamp_message_stage (trigger) copies both keys from job_stage and refuses
--   a node of another job, whoever inserts the row; on update a message's
--   step, kind and mentions do not change (only the node id going null when
--   the node is removed).
--
-- NOTIFICATION KINDS: + 'mention', 'step_message', 'step_handover' (every
-- earlier kind kept). The e-mail and the phone push send them as any other
-- kind (sql/130's filters); the detail never carries the text.
--
-- post_job_message(job, body, question, file, stage, mentions) → message id
--   - The Whole job (stage null): post_job_comment's rules exactly
--     (may_use_job_thread; a partner on a shared job may post).
--   - A STEP (stage set) is the clinic's own: only the job's own team
--     (can_read_own_job); a partner is REFUSED (42501). The node must be a
--     row of this job (22023).
--   - Mentions: deduplicated, the author dropped, at most 50; each must be a
--     member of the job's clinic (is_clinic_member) or the call is refused
--     (22023). A PARTNER MAY NOT MENTION: refused (42501), not ignored, so the
--     sender knows nobody was told.
--   - A file sent with a step is tagged with it (job_file.job_stage_id, when
--     not tagged yet).
--   - Who is told, each person once, never the author:
--       every mentioned person: 'mention' {message, stage, stage_key};
--       on a step, also the node's own people, the people of the PREVIOUS
--       node(s) and of the NEXT node(s) on its items' paths: 'step_message'
--       {message, stage, stage_key} (nobody already told 'mention').
--     Previous / next (job_node_neighbours): for each item the node covers
--     (a node without items covers every item), the nearest node before / after
--     it by position that covers that item. SKIPPED NODES ARE PASSED OVER, in
--     both directions: nobody works on them, so their people are not "the
--     step before / after" (the next node that is not skipped is). Done
--     nodes count (the person before is usually done).
--   - A question keeps today's behaviour on the Whole job. on_question_notify
--     (sql/075) now passes over a step message: a question on a step never
--     reaches a partner organisation (the step's people hear 'step_message').
--   post_job_comment stays exactly as it was (older builds).
--
-- job_thread(job): the same columns plus job_stage_id, stage_key, kind,
--   handover_from, handover_from_key, mentions (stage_key and
--   handover_from_key also when the node is gone). A partner gets no row that
--   is on a step (job_stage_id or stage_key set) and mentions come back empty;
--   everything else as sql/092 (partner_sees, every body redacted).
--
-- job_files(job): the same columns plus job_stage_id and the step's key
--   (stage_key, null when the node is gone) for the team; null for a partner.
--
-- mark_job_node_done_handover(stage, note, file, mentions) → job_stage
--   - mark_job_node_done(stage), with all its rules; its errors propagate and
--     nothing is posted (one transaction).
--   - A node that was ALREADY done: nothing is posted (a second press does not
--     hand over twice).
--   - Only when a note or a file is given: ONE handover message on each NEXT
--     node: for each item the node covers, the first later node covering it
--     that is neither done nor skipped; distinct nodes. kind 'handover', on
--     that node, handover_from = the done node, body = the note (or '📎' for a
--     file only, as post_job_comment), the file, the mentions.
--   - THE LAST STEP (no next node): the handover is put on the done node
--     itself (handover_from = the node itself), so the note is not lost and
--     reads as the step's closing note; only the mentioned are told.
--   - The file is tagged with the DONE node (job_file.job_stage_id, when not
--     tagged yet).
--   - Told, each person once, never the author: the mentioned 'mention'; each
--     next node's people 'step_handover' {message, from_key, to_key, stage}.
--     (mark_job_node_done's own "your turn" still goes as before.)
--
-- ALSO REDEFINED so a partner never learns of a step message:
--   partner_jobs()        open_questions counts Whole job questions only;
--   resolve_question(m)   a partner cannot resolve a step question;
--   on_question_notify()  above.
--
-- Not changed: guard_partner_visible_message (sql/092) still applies to every
-- message on a shared job, step messages too (the safe side: a step message's
-- node can be removed, and its text stays the clinic's).
--
-- Tests: sql/test/stepThreads.test.ts. Read-only check:
-- sql/maintenance/check-step-threads.sql.
-- ============================================================================

set lock_timeout = '10s';

-- ── 1. Columns ──────────────────────────────────────────────────────────────

alter table public.messages
  add column if not exists job_stage_id      uuid references public.job_stage(id) on delete set null,
  add column if not exists stage_key         text,
  add column if not exists mentions          uuid[] not null default '{}',
  add column if not exists kind              text not null default 'comment',
  add column if not exists handover_from     uuid references public.job_stage(id) on delete set null,
  add column if not exists handover_from_key text;

alter table public.messages drop constraint if exists messages_kind_valid;
alter table public.messages add constraint messages_kind_valid check (kind in ('comment', 'handover'));

create index if not exists messages_job_stage_idx on public.messages (job_stage_id);
create index if not exists messages_handover_from_idx on public.messages (handover_from);

alter table public.job_file
  add column if not exists job_stage_id uuid references public.job_stage(id) on delete set null;
create index if not exists job_file_job_stage_idx on public.job_file (job_stage_id);

alter table public.notification drop constraint if exists notification_kind_valid;
alter table public.notification add constraint notification_kind_valid
  check (kind in ('job_shared', 'stage_handover', 'question', 'files_added', 'stage_reached', 'assigned',
                  'mfa_removed', 'mfa_reset', 'update_installed', 'update_failed', 'update_stale',
                  'stage_progress', 'stage_assigned', 'mail_quota', 'option_assigned',
                  'client_order', 'client_request', 'client_message', 'client_review',
                  'job_adjust', 'client_fit',
                  'delivery_problem', 'problem_resolved', 'received_reminder',
                  'invoice_ready', 'client_price',
                  'mention', 'step_message', 'step_handover'));

-- ── 2. A message's step, stamped and checked on the way in ──────────────────

/**
 * On insert: the step keys are copied from the nodes, and a node of another
 * job is refused, whoever inserts the row. On update: a message stays where
 * it was posted (its step, kind and mentions do not change, so a step message
 * cannot be turned into a Whole job one); the only change let through is the
 * node's id going null when Edit flow removes the node (on delete set null),
 * and the keys stay for the tag.
 */
create or replace function public.stamp_message_stage()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_job uuid;
  v_key text;
begin
  if tg_op = 'UPDATE' then
    if (new.job_stage_id is distinct from old.job_stage_id and new.job_stage_id is not null)
       or (new.handover_from is distinct from old.handover_from and new.handover_from is not null) then
      raise exception 'A message stays on the step it was posted on' using errcode = '22023';
    end if;
    new.stage_key := old.stage_key;
    new.handover_from_key := old.handover_from_key;
    new.kind := old.kind;
    new.mentions := old.mentions;
    return new;
  end if;
  new.stage_key := null;
  new.handover_from_key := null;
  if new.job_stage_id is null and new.handover_from is null then
    return new;
  end if;
  select ch.job_id into v_job from public.channels ch where ch.id = new.channel_id and ch.kind = 'too';
  if new.job_stage_id is not null then
    select s.stage_key into v_key from public.job_stage s where s.id = new.job_stage_id and s.job_id = v_job;
    if v_key is null then
      raise exception 'That step is not on this job' using errcode = '22023';
    end if;
    new.stage_key := v_key;
  end if;
  if new.handover_from is not null then
    v_key := null;
    select s.stage_key into v_key from public.job_stage s where s.id = new.handover_from and s.job_id = v_job;
    if v_key is null then
      raise exception 'That step is not on this job' using errcode = '22023';
    end if;
    new.handover_from_key := v_key;
  end if;
  return new;
end;
$$;
revoke execute on function public.stamp_message_stage() from public, anon, authenticated;

drop trigger if exists stamp_message_stage on public.messages;
create trigger stamp_message_stage
  before insert or update of job_stage_id, stage_key, mentions, kind, handover_from, handover_from_key on public.messages
  for each row execute function public.stamp_message_stage();

-- ── 3. The nodes before and after a node ────────────────────────────────────

/**
 * The nodes next to `p_stage` on its items' paths: for each item it covers (a
 * node without items covers every item of the job), the nearest node after
 * (p_after) or before it by position that covers that item. Skipped nodes are
 * passed over; with p_open, done nodes too (the handover's "next").
 */
create or replace function public.job_node_neighbours(p_stage uuid, p_after boolean, p_open boolean)
returns uuid[]
language sql
stable
security definer
set search_path = public
as $$
  with s as (select * from public.job_stage where id = p_stage),
  u as (
    select x from s, unnest(s.work_item_ids) x
    union
    select i ->> 'id' from s, public.job_items(s.job_id) i where s.work_item_ids is null
    union
    select y from s join public.job_stage e on e.job_id = s.job_id, unnest(e.work_item_ids) y
     where s.work_item_ids is null
  )
  select coalesce(array_agg(distinct n.id), '{}')
    from s cross join u
    cross join lateral (
      select e.id from public.job_stage e
       where e.job_id = s.job_id and e.id <> s.id and e.skipped_at is null
         and (not p_open or e.done_at is null)
         and (e.work_item_ids is null or u.x = any(e.work_item_ids))
         and case when p_after then e.position > s.position or (e.position = s.position and e.id > s.id)
                  else e.position < s.position or (e.position = s.position and e.id < s.id) end
       order by (case when p_after then e.position end) asc nulls last,
                (case when not p_after then e.position end) desc nulls last,
                (case when p_after then e.id end) asc nulls last,
                (case when not p_after then e.id end) desc nulls last
       limit 1) n
$$;
revoke execute on function public.job_node_neighbours(uuid, boolean, boolean) from public, anon, authenticated;

/** Tells each of p_people (members of p_org, never the actor) who is not in p_told; returns p_told with them. */
create or replace function public.notify_members_once(
  p_org uuid, p_job uuid, p_people uuid[], p_kind text, p_detail jsonb, p_told uuid[]
) returns uuid[]
language plpgsql
security definer
set search_path = public
as $$
declare
  v_told uuid[] := coalesce(p_told, '{}');
  p      uuid;
begin
  foreach p in array coalesce(p_people, '{}') loop
    continue when p is null or p = any(v_told) or p is not distinct from auth.uid();
    v_told := v_told || p;
    perform public.notify_member(p_org, p, p_job, p_kind, p_detail);
  end loop;
  return v_told;
end;
$$;
revoke execute on function public.notify_members_once(uuid, uuid, uuid[], text, jsonb, uuid[]) from public, anon, authenticated;

/**
 * The mentions as given, checked: deduplicated, without the author, members of
 * the job's clinic only, at most 50. A partner may name nobody.
 */
create or replace function public.checked_mentions(p_job uuid, p_mentions uuid[])
returns uuid[]
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_org uuid := (select clinic_id from public.jobs where id = p_job);
  v     uuid[];
begin
  v := array(select distinct x from unnest(coalesce(p_mentions, '{}')) x
              where x is not null and x is distinct from auth.uid() order by x);
  if cardinality(v) = 0 then
    return '{}';
  end if;
  if not public.can_read_own_job(p_job) then
    raise exception 'Only the job''s own team can mention people' using errcode = '42501';
  end if;
  if cardinality(v) > 50 then
    raise exception 'Too many people mentioned' using errcode = '22023';
  end if;
  if exists (select 1 from unnest(v) x where not public.is_clinic_member(v_org, x)) then
    raise exception 'Only members of the clinic can be mentioned' using errcode = '22023';
  end if;
  return v;
end;
$$;
revoke execute on function public.checked_mentions(uuid, uuid[]) from public, anon, authenticated;

-- ── 4. Posting ──────────────────────────────────────────────────────────────

/** A message on the Whole job or on one step (header). */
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
  v_told := public.notify_members_once(v_org, p_job, v_mentions, 'mention', v_detail, v_told);
  if p_stage is not null then
    v_people := public.job_node_people(p_stage)
      || coalesce((select array_agg(p.profile_id order by p.profile_id) from public.job_stage_person p
                    where p.job_stage_id = any(public.job_node_neighbours(p_stage, false, false))), '{}')
      || coalesce((select array_agg(p.profile_id order by p.profile_id) from public.job_stage_person p
                    where p.job_stage_id = any(public.job_node_neighbours(p_stage, true, false))), '{}');
    v_told := public.notify_members_once(v_org, p_job, v_people, 'step_message', v_detail, v_told);
  end if;
  return v_id;
end;
$$;
revoke execute on function public.post_job_message(uuid, text, boolean, uuid, uuid, uuid[]) from public, anon;
grant execute on function public.post_job_message(uuid, text, boolean, uuid, uuid, uuid[]) to authenticated;

/** A question goes to the side that did NOT ask it (sql/075); a step message is the clinic's own and goes nowhere. */
create or replace function public.on_question_notify()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_job   uuid;
  v_owner uuid;
  v_asker uuid;
  s       record;
begin
  if not new.is_question or new.job_stage_id is not null or new.stage_key is not null then
    return new;
  end if;
  select ch.job_id, j.clinic_id into v_job, v_owner
    from public.channels ch join public.jobs j on j.id = ch.job_id where ch.id = new.channel_id;
  if v_job is null then
    return new;
  end if;
  select clinic_id into v_asker from public.profiles where id = new.author_id;
  if v_asker = v_owner then
    for s in select partner_org from public.job_share where job_id = v_job and revoked_at is null loop
      perform public.notify_org(s.partner_org, v_job, 'question', '{}'::jsonb);
    end loop;
  else
    perform public.notify_org(v_owner, v_job, 'question', '{}'::jsonb);
  end if;
  return new;
end;
$$;

-- ── 5. Reading ──────────────────────────────────────────────────────────────

/** As sql/092, plus each message's step, kind, handover and mentions. A partner gets Whole job messages only. */
drop function if exists public.job_thread(uuid);
create function public.job_thread(p_job uuid)
returns table (id uuid, body text, author_id uuid, author_name text, author_org text,
               is_question boolean, resolved_at timestamptz, created_at timestamptz, edited_at timestamptz,
               mine boolean, file_id uuid, file_name text, file_type text,
               job_stage_id uuid, stage_key text, kind text, handover_from uuid, handover_from_key text,
               mentions uuid[])
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_own   boolean := public.can_read_own_job(p_job);
  s       public.job_share;
  v_terms text[];
begin
  if not v_own then
    s := public.my_share(p_job);
    if s.id is null then
      raise exception 'Job not found' using errcode = '42501';
    end if;
    v_terms := public.job_identity_terms(p_job);
  end if;
  return query
    select m.id,
           case when m.deleted_at is not null then ''
                when v_own then m.body
                else public.redact_identity(m.body, v_terms) end,
           m.author_id,
           pr.full_name, c.name, m.is_question, m.resolved_at, m.created_at, m.edited_at,
           m.author_id = auth.uid(),
           f.id, f.file_name, f.type,
           m.job_stage_id, m.stage_key, m.kind, m.handover_from, m.handover_from_key,
           case when v_own then m.mentions else '{}'::uuid[] end
      from public.messages m
      join public.channels ch on ch.id = m.channel_id and ch.kind = 'too'
      left join public.profiles pr on pr.id = m.author_id
      left join public.clinics c on c.id = m.author_org
      left join public.job_file f on f.id = m.file_id and f.deleted_at is null
     where ch.job_id = p_job
       and (v_own or (m.job_stage_id is null and m.stage_key is null
                      and public.partner_sees(m.author_org, m.created_at, s)))
     order by m.created_at;
end;
$$;
revoke execute on function public.job_thread(uuid) from public, anon;
grant execute on function public.job_thread(uuid) to authenticated;

/** As sql/072, plus the step a file was sent on (the team only; null for a partner). */
drop function if exists public.job_files(uuid);
create function public.job_files(p_job uuid)
returns table (id uuid, type text, version int, is_active boolean, file_name text, size bigint,
               mime_type text, sha256 text, uploaded_at timestamptz, uploaded_by_name text,
               uploaded_by_org_name text, supersedes uuid, completed boolean,
               job_stage_id uuid, stage_key text)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_own boolean;
begin
  if not public.may_read_job_files(p_job) then
    raise exception 'Job not found' using errcode = '42501';
  end if;
  v_own := public.can_read_own_job(p_job);
  return query
    select f.id, f.type, f.version, f.is_active, f.file_name, f.size, f.mime_type, f.sha256, f.uploaded_at,
           p.full_name, c.name, f.supersedes, f.completed_at is not null,
           case when v_own then f.job_stage_id end,
           case when v_own then js.stage_key end
      from public.job_file f
      left join public.profiles p on p.id = f.uploaded_by
      left join public.clinics c on c.id = f.uploaded_by_org
      left join public.job_stage js on js.id = f.job_stage_id
     where f.job_id = p_job and f.deleted_at is null
     order by f.type, f.uploaded_at desc;
end;
$$;
revoke execute on function public.job_files(uuid) from public, anon;
grant execute on function public.job_files(uuid) to authenticated;

/** As sql/092; open_questions counts the Whole job questions a partner sees (never a step's). */
create or replace function public.partner_jobs()
returns table (
  share_id uuid, job_id uuid, job_code text, owner_org uuid, owner_org_name text, case_type text,
  visibility text, role text, assigned_stages text[], status text, can_move boolean, next_stage text,
  received_on date, due_at timestamptz, work_type text, work_items jsonb, teeth text, material text,
  shade text, stump_shade text, description text, rush boolean, model boolean, revisions jsonb,
  partner_price numeric, patient_age int, patient_sex text, patient_name text, patient_phone text,
  patient_email text, open_questions int, shared_at timestamptz
)
language sql
stable
security definer
set search_path = public
as $$
  select s.id, j.id, j.job_code, s.owner_org, c.name, s.case_type, 'partial'::text, s.role, s.assigned_stages,
         j.status,
         public.share_is_active(s) and j.status = any(s.assigned_stages) and public.has_perm('jobs.write'),
         public.next_stage(s.owner_org, j.status),
         j.kuupaev, j.valmis_aeg, public.redact_identity(j.too, t.terms),
         public.redact_identity_json(public.partner_work_items(j.work_items), t.terms),
         public.redact_identity(j.hambad, t.terms), public.redact_identity(j.materjal, t.terms),
         public.redact_identity(j.varv, t.terms), public.redact_identity(j.kondivarv, t.terms),
         public.redact_identity(j.kirjeldus, t.terms), j.kiirtoo, coalesce(j.mudel, false),
         public.redact_identity_json(public.partner_revisions(j.revisions), t.terms),
         s.partner_price,
         case when pt.synniaeg is not null then date_part('year', age(pt.synniaeg))::int end,
         null::text,
         null::text, null::text, null::text,
         (select count(*)::int from public.messages m join public.channels ch on ch.id = m.channel_id
           where ch.job_id = j.id and ch.kind = 'too' and m.is_question and m.resolved_at is null
             and m.deleted_at is null and m.job_stage_id is null and m.stage_key is null
             and public.partner_sees(m.author_org, m.created_at, s)),
         s.created_at
    from public.job_share s
    join public.partnership p on p.id = s.partnership_id
    join public.jobs j on j.id = s.job_id
    join public.clinics c on c.id = s.owner_org
    left join public.patients pt on pt.id = j.patient_id
    cross join lateral (select public.identity_terms(j.patient_id, j.patsient) as terms) t
   where s.partner_org = public.my_org_id()
     and s.revoked_at is null
     and public.has_perm('jobs.read')
     and (p.status in ('active', 'suspended') or (p.status = 'ended' and p.readonly_until > now()))
$$;

/** As sql/085; a partner cannot resolve a question on a step (it never sees one). */
create or replace function public.resolve_question(p_message uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_job     uuid;
  v_org     uuid;
  v_created timestamptz;
  v_step    boolean;
  s         public.job_share;
begin
  select ch.job_id, m.author_org, m.created_at, (m.job_stage_id is not null or m.stage_key is not null)
    into v_job, v_org, v_created, v_step
    from public.messages m join public.channels ch on ch.id = m.channel_id and ch.kind = 'too'
   where m.id = p_message and m.is_question;
  if v_job is null then
    raise exception 'Question not found' using errcode = '42501';
  end if;
  if not public.can_read_own_job(v_job) then
    s := public.my_share(v_job);
    if v_step or s.id is null or not public.share_is_active(s) or not public.partner_sees(v_org, v_created, s) then
      raise exception 'Question not found' using errcode = '42501';
    end if;
  end if;
  update public.messages set resolved_at = now(), resolved_by = auth.uid() where id = p_message and resolved_at is null;
end;
$$;

-- ── 6. Mark done with a handover ────────────────────────────────────────────

/** mark_job_node_done, then the note and file for the next person (header). */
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

  v_told := public.notify_members_once(v_org, s.job_id, v_mentions, 'mention',
    jsonb_build_object('message', v_first, 'stage', v_first_at,
                       'stage_key', (select stage_key from public.job_stage where id = v_first_at)), v_told);
  for t in select e from jsonb_array_elements(v_tell) e loop
    v_told := public.notify_members_once(v_org, s.job_id, public.job_node_people((t ->> 'stage')::uuid), 'step_handover',
      jsonb_build_object('message', t ->> 'message', 'from_key', s.stage_key, 'to_key', t ->> 'to', 'stage', t ->> 'stage'),
      v_told);
  end loop;
  return r;
end;
$$;
revoke execute on function public.mark_job_node_done_handover(uuid, text, uuid, uuid[]) from public, anon;
grant execute on function public.mark_job_node_done_handover(uuid, text, uuid, uuid[]) to authenticated;

select public.lock_anon_functions();
