-- ============================================================================
-- Wivo — migration 159: the case flow (a job's steps per item, several at once)
-- Run AFTER sql/158. Then, as a SEPARATE query:  notify pgrst, 'reload schema';
-- ============================================================================
--
-- docs/WORK-STEPS-PLAN.md §13 (Kevin, 2026-11-30). A job with several items
-- runs each item's own steps: Design for the veneers by Mari and Design for
-- the crown by Jaan, Layering and Milling at the same time.
--
-- THE DECISION (§13.2): a NODE of the flow IS a job_stage row: its step
-- (stage_key), its place (position), the items it covers (work_item_ids,
-- sql/155), its people (job_stage_person) and its own skipped / started /
-- done. Nothing stores the lines between nodes: an item's path is the nodes
-- that cover it, in position order.
--
--   - A job may hold the same step more than once: job_stage_key_unique is
--     dropped (an index on (job_id, stage_key) takes its place), and a node
--     covers at least one item when it names any (job_stage_items_valid).
--   - A FLOW JOB is a job with at least one row whose work_item_ids is set
--     (job_is_flow). Every job made before this has none and keeps today's
--     rules exactly: every function below takes its old path for it.
--   - NOW (job_node_is_now): a node that is not done or skipped, and every
--     node before it (by position) that shares one of its items is done or
--     skipped. A node without items (null) shares every item. Several nodes
--     can be now at once. On a job that is not a flow job, the node at the
--     job's status is the one that is now, as before.
--   - jobs.status always names the step of the earliest node that is neither
--     done nor skipped (or the last node not skipped, when all are done):
--     sync_flow_status, after every change below. The board, the reports,
--     the notifications and older screens keep reading status.
--
-- WHAT THIS ADDS
--   create_job(p_job, p_switches, p_flow)   a third argument: the flow's
--       nodes in order, [{stage_key, items[], people[], skipped}]. The job's
--       insert trigger writes exactly these nodes instead of the template's
--       plan (position = index; a skipped node is skipped from the start; the
--       task text is the job template's for that step). The job's status is
--       the first node not skipped: a status sent with a flow is replaced.
--       The two-argument form is unchanged (the third argument has no default,
--       so a call with p_job and p_switches still reaches it).
--   start_job_node(stage)          "I started" on one node; it must be now.
--   mark_job_node_done(stage)      the node's people or the owner (on a job
--       with nobody on any step: jobs.write); it must be now. Pays its step
--       (sql/155 trigger), syncs status, and tells the people of every node
--       that BECAME now "your turn" (stage_reached, as a move does).
--   set_job_node_people(stage, people), set_job_node_skipped(stage, skipped)
--       as their step-name siblings (may_edit_job_stages, members only, a bell
--       for whoever is new, a done node is never skipped). On a flow job a
--       node that is now may be skipped, and the job's last unskipped node may
--       not; nodes that become now hear "your turn" (a skip is nobody's
--       work, so the skipped node's own people hear it too).
--   save_job_flow(job, nodes)      Edit flow: the whole list in its new order,
--       [{id?, stage_key, items[], people[], skipped}]. Nodes not yet done are
--       rewritten in one go (kept by id, new ones added, absent ones deleted).
--       Every done node must be in the list with its step and its items (a
--       done node without items may be given some); otherwise the save is
--       refused. A done node keeps its people and is never skipped (people
--       sent for it are ignored). A node sent with its id but another step
--       is replaced by a new node (its pay snapshot is its own step's). One
--       audit entry; whoever is new on a node hears it in the bell. This also
--       turns a job of today's rules into a flow job.
--
-- THE STEP-NAME FUNCTIONS ON A FLOW JOB (older builds)
--   mark_job_stage_done(job), start_job_stage(job): act on a now node of the
--       job's status step, the caller's own first, else the earliest.
--   move_job_stage, and a direct change of jobs.status by a signed-in user:
--       REFUSED with errcode 55000 (object_not_in_prerequisite_state),
--       "This job's steps are marked done one by one". can_move_stage says
--       false for a flow job, so an older build's move buttons are off.
--   set_job_stage_people, set_job_stage_skipped, add_job_stage: refused for
--       a step the job holds more than once ("The job holds step X more than
--       once", 22023); otherwise they act on that one node.
--
-- THE STATUS SYNC is an update of jobs.status under two transaction-local
-- flags: wivo.flow_status = 'yes' (guard_stage_change and on_job_stage_progress
-- let it through without their legacy logic; on_job_team_notify does not send
-- its "moved" notifications, the node functions send theirs) and the existing
-- wivo.stage_move_checked = 'yes' (audit_job_change records no "edit" for it:
-- the node function made its own entry). The partner hand-over notice
-- (sql/075) and the client's "ready" notice (sql/142) follow status as before.
--
-- STEP PAY: unchanged per row (sql/155): step_pay_amount pays only the items
-- in work_item_ids. The snapshot (job_stage_step_pay_snapshot) now looks at
-- the work types of the items a new row covers, when it names any. A node's
-- step_pay stays as it was made when Edit flow changes its items (the
-- snapshot rule: a row is step-paid from when it is made).
--
-- Also redefined, so a repeated step behaves: notify_stage_assigned names a
-- step once; job_skipped_stages calls a step skipped only when every node of
-- it is; add_step_pay takes the first node of the step; on_job_stage_progress
-- and on_job_created_stages no longer rely on the dropped constraint.
--
-- Decided here: Edit flow is audited as 'stage_edit' with change 'flow' (no
-- new audit action, so every build's audit screen names it); an item has each
-- step once in a flow (two nodes of one step never share an item).
--
-- Tests: sql/test/caseFlow.test.ts. Read-only check: sql/maintenance/check-case-flow.sql.
-- ============================================================================

set lock_timeout = '10s';

-- ── 1. A job may hold a step more than once ─────────────────────────────────

alter table public.job_stage drop constraint if exists job_stage_key_unique;
create index if not exists job_stage_job_key_idx on public.job_stage (job_id, stage_key);
alter table public.job_stage drop constraint if exists job_stage_items_valid;
alter table public.job_stage add constraint job_stage_items_valid
  check (work_item_ids is null or cardinality(work_item_ids) >= 1);

-- ── 2. Flow jobs, and which nodes are now ───────────────────────────────────

/** Is this a flow job: does one of its steps name the items it covers? */
create or replace function public.job_is_flow(p_job uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.job_stage where job_id = p_job and work_item_ids is not null)
$$;
revoke execute on function public.job_is_flow(uuid) from public, anon, authenticated;

/**
 * Is this node now? Not done, not skipped, and on a flow job every earlier
 * node sharing one of its items (null = every item) is done or skipped; on
 * any other job, the node at the job's status.
 */
create or replace function public.job_node_is_now(p_stage uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.job_stage s join public.jobs j on j.id = s.job_id
     where s.id = p_stage and s.done_at is null and s.skipped_at is null
       and case when public.job_is_flow(s.job_id) then
             not exists (
               select 1 from public.job_stage e
                where e.job_id = s.job_id and e.id <> s.id
                  and (e.position < s.position or (e.position = s.position and e.id < s.id))
                  and e.done_at is null and e.skipped_at is null
                  and (e.work_item_ids is null or s.work_item_ids is null or e.work_item_ids && s.work_item_ids))
           else s.stage_key is not distinct from j.status end)
$$;
revoke execute on function public.job_node_is_now(uuid) from public, anon, authenticated;

/** The job's nodes that are now, in position order. */
create or replace function public.job_now_nodes(p_job uuid)
returns uuid[]
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(array_agg(s.id order by s.position, s.id), '{}')
    from public.job_stage s
   where s.job_id = p_job and public.job_node_is_now(s.id)
$$;
revoke execute on function public.job_now_nodes(uuid) from public, anon, authenticated;

/** The people of one node. */
create or replace function public.job_node_people(p_stage uuid)
returns uuid[]
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(array_agg(p.profile_id order by p.profile_id), '{}')
    from public.job_stage_person p where p.job_stage_id = p_stage
$$;
revoke execute on function public.job_node_people(uuid) from public, anon, authenticated;

/** The task text the job's template gives a step (a node made from a flow takes it). */
create or replace function public.template_stage_task(p_job uuid, p_stage text)
returns text
language sql
stable
security definer
set search_path = public
as $$
  select case when btrim(coalesce(ts.task, '')) <> '' then ts.task end
    from public.jobs j
    join public.workflow_template_stage ts
      on ts.template_id = coalesce(j.template_id, public.default_template(j.clinic_id))
     and ts.org_id = j.clinic_id and ts.stage_key = p_stage
   where j.id = p_job
   order by ts.position
   limit 1
$$;
revoke execute on function public.template_stage_task(uuid, text) from public, anon, authenticated;

/**
 * jobs.status := the step of the earliest node neither done nor skipped (the
 * last node not skipped when all are done). Flow jobs only. Under the flags
 * the move guard, the move trigger, the move notifications and the edit audit
 * let through (header).
 */
create or replace function public.sync_flow_status(p_job uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_key    text;
  v_status text;
  v_flow   text := coalesce(current_setting('wivo.flow_status', true), '');
  v_moved  text := coalesce(current_setting('wivo.stage_move_checked', true), '');
begin
  if not public.job_is_flow(p_job) then
    return;
  end if;
  select status into v_status from public.jobs where id = p_job;
  select s.stage_key into v_key from public.job_stage s
   where s.job_id = p_job and s.done_at is null and s.skipped_at is null
   order by s.position, s.id limit 1;
  if v_key is null then
    select s.stage_key into v_key from public.job_stage s
     where s.job_id = p_job order by (s.skipped_at is null) desc, s.position desc, s.id desc limit 1;
  end if;
  if v_key is null or v_key is not distinct from v_status then
    return;
  end if;
  perform set_config('wivo.flow_status', 'yes', true);
  perform set_config('wivo.stage_move_checked', 'yes', true);
  update public.jobs set status = v_key, updated_at = now() where id = p_job;
  perform set_config('wivo.flow_status', v_flow, true);
  perform set_config('wivo.stage_move_checked', v_moved, true);
end;
$$;
revoke execute on function public.sync_flow_status(uuid) from public, anon, authenticated;

/**
 * "Your turn" for the nodes that just became now (p_nodes), after p_from was
 * done or skipped: as notify_job_moved does for a move. Each node's people
 * (not the people of p_from, never the actor, each person once); when none of
 * them has anybody, the job's technician and designers (sql/095), else the
 * owner. Then everyone else on the job's steps who asked for every step.
 */
create or replace function public.notify_flow_turn(p_job uuid, p_from uuid, p_nodes uuid[])
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  j        public.jobs;
  f        public.job_stage;
  n        public.job_stage;
  v_prev   uuid[] := '{}';
  v_turn   uuid[] := '{}';
  v_des    uuid[];
  v_to     text;
  v_detail jsonb;
  p        uuid;
begin
  select * into j from public.jobs where id = p_job;
  if j.id is null or j.deleted_at is not null or j.clinic_id is null then
    return;
  end if;
  if p_from is not null then
    select * into f from public.job_stage where id = p_from;
    v_prev := public.job_node_people(p_from);
  end if;

  for n in select * from public.job_stage
            where id = any(coalesce(p_nodes, '{}')) and job_id = p_job and skipped_at is null
            order by position, id loop
    v_to := coalesce(v_to, n.stage_key);
    foreach p in array public.job_node_people(n.id) loop
      continue when p = any(v_turn);
      v_turn := v_turn || p;
      continue when p = any(v_prev);
      perform public.notify_member(j.clinic_id, p, p_job, 'stage_reached',
        jsonb_strip_nulls(jsonb_build_object('from', f.stage_key, 'to', n.stage_key)) || '{"role": "stage"}');
    end loop;
  end loop;

  if v_to is not null and cardinality(v_turn) = 0 then
    v_des := public.job_designers(j.designed_by, j.work_items);
    if j.assigned_to is not null or cardinality(v_des) > 0 then
      perform public.notify_stage_reached(j.clinic_id, p_job, j.assigned_to, v_des, f.stage_key, v_to, null);
    else
      for p in select o.id from public.profiles o where o.clinic_id = j.clinic_id and o.role = 'owner' loop
        if not (p = any(v_prev)) then
          perform public.notify_member(j.clinic_id, p, p_job, 'stage_reached',
            jsonb_strip_nulls(jsonb_build_object('from', f.stage_key, 'to', v_to)) || '{"role": "owner"}');
        end if;
      end loop;
    end if;
  end if;

  -- The others on the job's steps who asked for every step: bell and e-mail.
  v_detail := jsonb_strip_nulls(jsonb_build_object('from', f.stage_key, 'to', coalesce(v_to, j.status)));
  for p in
    select distinct jp.profile_id
      from public.job_stage s join public.job_stage_person jp on jp.job_stage_id = s.id
      join public.profiles pr on pr.id = jp.profile_id and pr.notify_every_stage
     where s.job_id = p_job and s.skipped_at is null and not (jp.profile_id = any(v_turn))
  loop
    continue when exists (select 1 from public.notification x
                           where x.user_id = p and x.job_id = p_job and x.kind = 'stage_reached' and x.created_at = now());
    perform public.notify_member(j.clinic_id, p, p_job, 'stage_progress', v_detail);
  end loop;
end;
$$;
revoke execute on function public.notify_flow_turn(uuid, uuid, uuid[]) from public, anon, authenticated;

-- ── 3. A flow, read and checked ─────────────────────────────────────────────

/**
 * A flow as sent by the app (create_job's third argument, save_job_flow's
 * list), checked and read: one row per node, in order. Raises on anything
 * wrong: not a list of objects, an unknown step, an item not on the job, a
 * person who is not a member of the clinic, every node skipped, an item with
 * the same step twice, an id listed twice. `n_items` is null when the node
 * names none (the callers decide whether that is allowed).
 */
create or replace function public.flow_nodes_parsed(p_org uuid, p_item_ids text[], p_nodes jsonb)
returns table (n_ord int, n_id uuid, n_key text, n_items text[], n_people uuid[], n_skipped boolean)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_order  text[] := public.stage_order(p_org);
  e        jsonb;
  i        bigint;
  x        jsonb;
  v_seen   uuid[] := '{}';
  v_pairs  text[] := '{}';
  v_any    boolean := false;
  v_item   text;
begin
  if p_nodes is null or jsonb_typeof(p_nodes) <> 'array' or jsonb_array_length(p_nodes) = 0 then
    raise exception 'A flow is a list of steps' using errcode = '22023';
  end if;
  if jsonb_array_length(p_nodes) > 200 then
    raise exception 'A flow has at most 200 steps' using errcode = '22023';
  end if;
  for e, i in select t.e, t.o from jsonb_array_elements(p_nodes) with ordinality as t(e, o) loop
    if jsonb_typeof(e) <> 'object' then
      raise exception 'A step of a flow is an object' using errcode = '22023';
    end if;
    n_ord := (i - 1)::int;

    n_id := null;
    if coalesce(e -> 'id', 'null'::jsonb) <> 'null'::jsonb then
      n_id := public.as_uuid(e ->> 'id');
      if n_id is null or jsonb_typeof(e -> 'id') <> 'string' then
        raise exception 'A step''s id is not valid' using errcode = '22023';
      end if;
      if n_id = any(v_seen) then
        raise exception 'A step is listed twice' using errcode = '22023';
      end if;
      v_seen := v_seen || n_id;
    end if;

    if jsonb_typeof(e -> 'stage_key') is distinct from 'string' or not ((e ->> 'stage_key') = any(v_order)) then
      raise exception 'Unknown stage %', coalesce(e ->> 'stage_key', '') using errcode = '22023';
    end if;
    n_key := e ->> 'stage_key';

    n_items := null;
    if coalesce(e -> 'items', 'null'::jsonb) <> 'null'::jsonb then
      if jsonb_typeof(e -> 'items') <> 'array' or jsonb_array_length(e -> 'items') = 0 then
        raise exception 'A step covers at least one item' using errcode = '22023';
      end if;
      n_items := '{}';
      for x in select * from jsonb_array_elements(e -> 'items') loop
        if jsonb_typeof(x) <> 'string' or not ((x #>> '{}') = any(coalesce(p_item_ids, '{}'))) then
          raise exception 'Unknown work item %', x #>> '{}' using errcode = '22023';
        end if;
        if not ((x #>> '{}') = any(n_items)) then
          n_items := n_items || (x #>> '{}');
        end if;
      end loop;
    end if;

    n_people := '{}';
    if coalesce(e -> 'people', 'null'::jsonb) <> 'null'::jsonb then
      if jsonb_typeof(e -> 'people') <> 'array' then
        raise exception 'A step''s people are a list' using errcode = '22023';
      end if;
      for x in select * from jsonb_array_elements(e -> 'people') loop
        if jsonb_typeof(x) <> 'string' or public.as_uuid(x #>> '{}') is null then
          raise exception 'A person on a step is not valid' using errcode = '22023';
        end if;
        if not public.is_clinic_member(p_org, public.as_uuid(x #>> '{}')) then
          raise exception 'Only members of the clinic can be put on a stage' using errcode = '42501';
        end if;
        if not (public.as_uuid(x #>> '{}') = any(n_people)) then
          n_people := n_people || public.as_uuid(x #>> '{}');
        end if;
      end loop;
      select coalesce(array_agg(y order by y), '{}') into n_people from unnest(n_people) y;
    end if;

    if coalesce(e -> 'skipped', 'null'::jsonb) = 'null'::jsonb then
      n_skipped := false;
    elsif jsonb_typeof(e -> 'skipped') = 'boolean' then
      n_skipped := (e ->> 'skipped')::boolean;
    else
      raise exception 'A step is skipped or not: true or false' using errcode = '22023';
    end if;
    v_any := v_any or not n_skipped;

    foreach v_item in array coalesce(n_items, '{}') loop
      if (n_key || '|' || v_item) = any(v_pairs) then
        raise exception 'An item has step % twice', n_key using errcode = '22023';
      end if;
      v_pairs := v_pairs || (n_key || '|' || v_item);
    end loop;
    return next;
  end loop;
  if not v_any then
    raise exception 'At least one step of the flow is not skipped' using errcode = '22023';
  end if;
end;
$$;
revoke execute on function public.flow_nodes_parsed(uuid, text[], jsonb) from public, anon, authenticated;

-- ── 4. The move guard, the move trigger and the move notifications ──────────

/**
 * sql/123, with the flow: the status sync goes through; on a flow job a
 * signed-in user's direct change of status is refused (its nodes are marked
 * done one by one). Any other job: exactly as before.
 */
create or replace function public.guard_stage_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_other boolean;
begin
  if auth.uid() is null or new.status is not distinct from old.status
     or current_setting('wivo.flow_status', true) = 'yes' then
    return new;
  end if;
  if public.job_is_flow(new.id) then
    raise exception 'This job''s steps are marked done one by one' using errcode = '55000';
  end if;
  if current_setting('wivo.stage_move_checked', true) = 'yes' then
    return new;
  end if;
  if public.stage_move_verdict(new.id, old.status, new.status, auth.uid()) = 'refused' then
    raise exception 'You may not move this job from % to %', old.status, new.status using errcode = '42501';
  end if;
  if not public.stage_move_allowed(new.clinic_id, old.status, new.status, 'owner') then
    raise exception 'Moving from % to % is not allowed', old.status, new.status using errcode = '42501';
  end if;
  begin
    v_other := public.audit_job_diff(to_jsonb(old), to_jsonb(new)) is not null;
  exception when others then
    v_other := true;  -- audit_job_change records the save as unreadable
  end;
  if not v_other then
    perform public.audit(new.clinic_id, 'stage_move', 'job:' || new.id,
      jsonb_build_object('from', old.status, 'to', new.status));
  end if;
  return new;
end;
$$;

/**
 * sql/155's move trigger. The status sync and a flow job: nothing (a flow
 * job's nodes are marked done one by one). Any other job: as before, without
 * the dropped unique constraint.
 */
create or replace function public.on_job_stage_progress()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_from int;
  v_to   int;
begin
  if new.status is not distinct from old.status or new.deleted_at is not null or new.clinic_id is null then
    return new;
  end if;
  if current_setting('wivo.flow_status', true) = 'yes' or public.job_is_flow(new.id) then
    return new;
  end if;
  select position into v_from from public.job_stage where job_id = new.id and stage_key = old.status
   order by position limit 1;
  select position into v_to from public.job_stage where job_id = new.id and stage_key = new.status
   order by position limit 1;
  if v_to is null and coalesce(btrim(new.status), '') <> '' then
    -- A stage the job did not have (a job of today's rule, moved to a stage
    -- added since): it joins the end, as in the backfill.
    v_to := coalesce((select max(position) + 1 from public.job_stage where job_id = new.id), 0);
    insert into public.job_stage (org_id, job_id, stage_key, position)
    select new.clinic_id, new.id, new.status, v_to
     where not exists (select 1 from public.job_stage where job_id = new.id and stage_key = new.status);
  end if;
  if v_from is not null and v_to is not null and v_to > v_from then
    update public.job_stage set done_at = now(), done_by = auth.uid()
     where job_id = new.id and stage_key = old.status and done_at is null;
  end if;
  update public.job_stage set done_at = null, done_by = null
   where job_id = new.id and stage_key = new.status and done_at is not null;
  return new;
end;
$$;
revoke execute on function public.on_job_stage_progress() from public, anon, authenticated;

/** sql/123, without the "moved" notifications for the status sync (the node functions tell). */
create or replace function public.on_job_team_notify()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_new  uuid[];
  v_old  uuid[] := '{}';
  v_tech boolean := false;
  d      uuid;
  r      jsonb;
  o      jsonb;
begin
  if new.deleted_at is not null then
    return new;
  end if;
  v_new := public.job_designers(new.designed_by, new.work_items);
  if tg_op = 'UPDATE' then
    v_old := public.job_designers(old.designed_by, old.work_items);
  end if;

  -- Made technician or designer (someone made both hears it once).
  if new.assigned_to is not null and (tg_op = 'INSERT' or new.assigned_to is distinct from old.assigned_to) then
    perform public.notify_member(new.clinic_id, new.assigned_to, new.id, 'assigned', '{"role": "technician"}');
    v_tech := true;
  end if;
  foreach d in array v_new loop
    if not (d = any(v_old)) and not (v_tech and d = new.assigned_to) then
      perform public.notify_member(new.clinic_id, d, new.id, 'assigned', '{"role": "designer"}');
    end if;
  end loop;

  if tg_op = 'INSERT' then
    return new;
  end if;

  -- The job moved (§3). A flow job's status sync is not a move: its nodes told.
  if new.status is distinct from old.status
     and coalesce(current_setting('wivo.flow_status', true), '') <> 'yes' then
    perform public.notify_job_moved(new.id, old.status, new.status);
  end if;

  -- A remake moved: its own people, else the job's.
  if new.revisions is distinct from old.revisions and jsonb_typeof(new.revisions) = 'array' then
    for r in select * from jsonb_array_elements(new.revisions) loop
      o := null;
      select x into o
        from jsonb_array_elements(case when jsonb_typeof(old.revisions) = 'array' then old.revisions else '[]'::jsonb end) x
       where x ->> 'id' = r ->> 'id';
      if o is not null and (r ->> 'status') is not null and (r ->> 'status') is distinct from (o ->> 'status') then
        perform public.notify_stage_reached(
          new.clinic_id, new.id,
          coalesce(public.as_uuid(r ->> 'assigned_to'), new.assigned_to),
          case when public.as_uuid(r ->> 'designed_by') is not null then array[public.as_uuid(r ->> 'designed_by')] else v_new end,
          o ->> 'status', r ->> 'status', r ->> 'id');
      end if;
    end loop;
  end if;
  return new;
end;
$$;

/** sql/123's move, refused on a flow job (55000). Any other job: exactly as before. */
create or replace function public.move_job_stage(p_job uuid, p_to text)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_org     uuid := public.my_org_id();
  v_owner   uuid;
  v_verdict text;
  j         public.jobs;
  s         public.job_share;
begin
  select clinic_id into v_owner from public.jobs where id = p_job;
  if v_owner is null then
    raise exception 'Job not found' using errcode = '42501';
  end if;
  if v_owner = v_org then
    if not public.has_perm('jobs.write') and not public.on_job_stage(p_job) and public.my_role() <> 'owner' then
      raise exception 'No permission to move jobs' using errcode = '42501';
    end if;
  else
    s := public.my_share(p_job);
    if s.id is null then
      raise exception 'Job not found' using errcode = '42501';
    end if;
    if not public.has_perm('jobs.write') then
      raise exception 'No permission to move jobs' using errcode = '42501';
    end if;
    if not public.share_is_active(s) then
      raise exception 'The partnership is not active' using errcode = '42501';
    end if;
  end if;

  select * into j from public.jobs where id = p_job for update;
  if j.deleted_at is not null then
    raise exception 'Job not found' using errcode = '42501';
  end if;
  if public.job_is_flow(p_job) then
    raise exception 'This job''s steps are marked done one by one' using errcode = '55000';
  end if;
  if j.status = p_to then
    return p_to;
  end if;
  if v_owner = v_org then
    v_verdict := public.stage_move_verdict(p_job, j.status, p_to, auth.uid());
    if v_verdict = 'refused' then
      raise exception 'You may not move this job from % to %', j.status, p_to using errcode = '42501';
    elsif v_verdict = 'legacy' then
      if not public.has_perm('jobs.write') then
        raise exception 'No permission to move jobs' using errcode = '42501';
      end if;
      if not (p_to = any(public.stage_order(j.clinic_id))) then
        raise exception 'Unknown stage %', p_to using errcode = '22023';
      end if;
    end if;
    if not public.stage_move_allowed(v_org, j.status, p_to, 'owner') then
      raise exception 'Moving from % to % is not allowed', j.status, p_to using errcode = '42501';
    end if;
  else
    if not (p_to = any(public.stage_order(j.clinic_id))) then
      raise exception 'Unknown stage %', p_to using errcode = '22023';
    end if;
    if not (j.status = any(s.assigned_stages)) then
      raise exception 'Stage % is not yours to move', j.status using errcode = '42501';
    end if;
    if not public.stage_move_allowed(j.clinic_id, j.status, p_to, 'partner') then
      raise exception 'Moving from % to % is not allowed', j.status, p_to using errcode = '42501';
    end if;
  end if;

  perform set_config('wivo.stage_move_checked', 'yes', true);
  update public.jobs set status = p_to, updated_at = now() where id = p_job;
  perform set_config('wivo.stage_move_checked', '', true);

  perform public.audit(j.clinic_id, 'stage_move', 'job:' || p_job,
    jsonb_build_object('from', j.status, 'to', p_to, 'by_org', v_org));
  if v_org <> j.clinic_id then
    perform public.audit(v_org, 'stage_move', 'job:' || p_job, jsonb_build_object('from', j.status, 'to', p_to));
  end if;
  return p_to;
end;
$$;
revoke execute on function public.move_job_stage(uuid, text) from public, anon;
grant execute on function public.move_job_stage(uuid, text) to authenticated;

/** sql/123: false for a flow job (it is not moved, its nodes are marked done). */
create or replace function public.can_move_stage(p_job uuid, p_to text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce((
    select case v.verdict
             when 'allowed' then public.stage_move_allowed(j.clinic_id, j.status, p_to, 'owner')
             when 'refused' then false
             else public.has_perm('jobs.write') and j.status is distinct from p_to
                  and p_to = any(public.stage_order(j.clinic_id))
                  and public.stage_move_allowed(j.clinic_id, j.status, p_to, 'owner')
           end
      from public.jobs j
     cross join lateral (select public.stage_move_verdict(j.id, j.status, p_to, auth.uid()) as verdict) v
     where j.id = p_job and public.can_read_own_job(j.id) and not public.job_is_flow(j.id)), false)
$$;
revoke execute on function public.can_move_stage(uuid, text) from public, anon;
grant execute on function public.can_move_stage(uuid, text) to authenticated;

-- ── 5. A new job's steps: the template's plan, or the flow ──────────────────

/** sql/126, naming a step once when the job holds it more than once. */
create or replace function public.notify_stage_assigned(p_org uuid, p_job uuid, p_user uuid, p_stage text, p_new boolean)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_stages text[];
  n        public.notification;
  v_all    text[];
begin
  -- Nobody is told what they did themselves (as notify_member).
  if p_user is not distinct from auth.uid() then
    return;
  end if;

  if p_new then
    -- A new job: every stage the person is on, in the job's order.
    select coalesce(array_agg(k.stage_key order by k.pos), '{}') into v_stages
      from (select s.stage_key, min(s.position) as pos
              from public.job_stage s
              join public.job_stage_person jp on jp.job_stage_id = s.id
             where s.job_id = p_job and jp.profile_id = p_user and s.skipped_at is null
             group by s.stage_key) k;
    if cardinality(v_stages) = 0 then
      v_stages := array[p_stage];
    end if;
  else
    v_stages := array[p_stage];
  end if;

  -- The same person, the same job, a moment ago, not read yet: one notification.
  select * into n from public.notification
   where user_id = p_user and job_id = p_job and org_id = p_org and kind = 'stage_assigned'
     and read_at is null and created_at > now() - interval '2 minutes'
   order by created_at desc
   limit 1
   for update;

  if n.id is not null then
    v_all := coalesce(
      (select array_agg(x order by o) from jsonb_array_elements_text(n.detail -> 'stages') with ordinality as e(x, o)),
      array[n.detail ->> 'stage']);
    v_all := v_all || array(select x from unnest(v_stages) x where not (x = any(v_all)));
    -- In the job's order, whichever call came first.
    select coalesce(array_agg(x order by coalesce(s.pos, 2147483647), x), v_all) into v_all
      from unnest(v_all) x
      left join (select stage_key, min(position) as pos from public.job_stage
                  where job_id = p_job group by stage_key) s on s.stage_key = x;
    update public.notification
       set detail = jsonb_build_object('stage', v_all[1], 'new', coalesce((n.detail ->> 'new')::boolean, false) or p_new)
                    || case when cardinality(v_all) > 1 then jsonb_build_object('stages', to_jsonb(v_all)) else '{}'::jsonb end
     where id = n.id;
    return;
  end if;

  perform public.notify_member(p_org, p_user, p_job, 'stage_assigned',
    jsonb_build_object('stage', v_stages[1], 'new', p_new)
    || case when cardinality(v_stages) > 1 then jsonb_build_object('stages', to_jsonb(v_stages)) else '{}'::jsonb end);
end;
$$;
revoke execute on function public.notify_stage_assigned(uuid, uuid, uuid, text, boolean) from public, anon, authenticated;

/**
 * sql/123's insert trigger. With a flow from create_job (wivo.job_flow, this
 * transaction only): exactly its nodes. Without: the template's plan, as before.
 */
create or replace function public.on_job_created_stages()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_template uuid;
  v_switches jsonb;
  v_flow     jsonb;
  v_archived timestamptz;
  v_stage    uuid;
  v_items    text[];
  r          record;
  v_told     uuid[];
  p          uuid;
  v_first    text;
begin
  if new.clinic_id is null or new.deleted_at is not null
     or exists (select 1 from public.job_stage where job_id = new.id) then
    return new;
  end if;
  v_template := coalesce(new.template_id, public.default_template(new.clinic_id));
  select archived_at into v_archived from public.workflow_template where id = v_template;
  if v_archived is not null then
    raise exception 'This template is archived' using errcode = '22023';
  end if;
  begin
    v_switches := nullif(current_setting('wivo.job_switches', true), '')::jsonb;
  exception when others then
    v_switches := null;
  end;
  begin
    v_flow := nullif(current_setting('wivo.job_flow', true), '')::jsonb;
  exception when others then
    v_flow := null;
  end;

  if v_flow is not null then
    -- The case flow (§13.4): the nodes as sent, each covering its items.
    v_items := array(select e ->> 'id'
                       from jsonb_array_elements(case when jsonb_typeof(new.work_items) = 'array'
                                                      then new.work_items else '[]'::jsonb end) e
                      where jsonb_typeof(e) = 'object' and coalesce(e ->> 'id', '') <> '');
    for r in select * from public.flow_nodes_parsed(new.clinic_id, v_items, v_flow) loop
      if r.n_items is null then
        raise exception 'A step covers at least one item' using errcode = '22023';
      end if;
      insert into public.job_stage (org_id, job_id, stage_key, position, task, work_item_ids, skipped_at)
      values (new.clinic_id, new.id, r.n_key, r.n_ord, public.template_stage_task(new.id, r.n_key),
              r.n_items, case when r.n_skipped then now() end)
      returning id into v_stage;
      insert into public.job_stage_person (job_stage_id, profile_id, org_id, added_by)
      select v_stage, x, new.clinic_id, auth.uid() from unnest(r.n_people) x;
    end loop;
  else
    for r in select * from public.job_stage_plan(new.clinic_id, v_template, new.impression_type, new.implant_count,
                                                 new.production_method, new.printed_model,
                                                 coalesce(v_switches, '{}'::jsonb), new.ordered_by) loop
      insert into public.job_stage (org_id, job_id, stage_key, position, task)
      values (new.clinic_id, new.id, r.stage_key, r.position, r.task)
      returning id into v_stage;
      insert into public.job_stage_person (job_stage_id, profile_id, org_id, added_by)
      select v_stage, x, new.clinic_id, auth.uid() from unnest(r.people) x;
    end loop;
  end if;

  -- The job's stage must be one of its stages (as the backfill, sql/122).
  if coalesce(btrim(new.status), '') <> '' and not exists (
       select 1 from public.job_stage where job_id = new.id and stage_key = new.status) then
    insert into public.job_stage (org_id, job_id, stage_key, position)
    values (new.clinic_id, new.id, new.status,
            coalesce((select max(position) + 1 from public.job_stage where job_id = new.id), 0));
  end if;

  -- "New job, you are on stage X" (§3.1): the bell only, once per person,
  -- naming their first stage. Not the creator (notify_member), and not who
  -- this insert already told as technician or designer ('assigned', sql/095).
  -- Not for a step skipped from the start.
  v_told := array_append(public.job_designers(new.designed_by, new.work_items), new.assigned_to);
  for p in select distinct jp.profile_id from public.job_stage s
             join public.job_stage_person jp on jp.job_stage_id = s.id
            where s.job_id = new.id and s.skipped_at is null loop
    continue when p = any(v_told);
    select s.stage_key into v_first from public.job_stage s join public.job_stage_person jp on jp.job_stage_id = s.id
     where s.job_id = new.id and jp.profile_id = p and s.skipped_at is null order by s.position limit 1;
    perform public.notify_stage_assigned(new.clinic_id, new.id, p, v_first, true);
  end loop;
  return new;
end;
$$;
revoke execute on function public.on_job_created_stages() from public, anon, authenticated;

/**
 * create_job with the case flow (§13.4): `p_flow` is the nodes in order,
 * [{stage_key, items[], people[], skipped}]. The job's status is the first
 * node not skipped. The same insert as the two-argument form (which this
 * calls), with the flow handed to the insert trigger for this transaction;
 * the trigger checks it (steps, items, members) and writes it.
 */
create or replace function public.create_job(p_job jsonb, p_switches jsonb, p_flow jsonb)
returns public.jobs
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_job    jsonb := coalesce(p_job, '{}'::jsonb);
  v_status text;
  r        public.jobs;
begin
  if jsonb_typeof(v_job) <> 'object' then
    raise exception 'A job and its switches are objects' using errcode = '22023';
  end if;
  if p_flow is null or jsonb_typeof(p_flow) <> 'array' or jsonb_array_length(p_flow) = 0 then
    raise exception 'A flow is a list of steps' using errcode = '22023';
  end if;
  if exists (select 1 from jsonb_array_elements(p_flow) e where jsonb_typeof(e) <> 'object') then
    raise exception 'A step of a flow is an object' using errcode = '22023';
  end if;
  select e ->> 'stage_key' into v_status
    from jsonb_array_elements(p_flow) with ordinality as t(e, o)
   where coalesce(e -> 'skipped', 'false'::jsonb) <> 'true'::jsonb
   order by o limit 1;
  if v_status is null then
    raise exception 'At least one step of the flow is not skipped' using errcode = '22023';
  end if;
  v_job := (v_job - 'status') || jsonb_build_object('status', v_status);

  perform set_config('wivo.job_flow', p_flow::text, true);
  r := public.create_job(v_job, coalesce(p_switches, '{}'::jsonb));
  perform set_config('wivo.job_flow', '', true);
  return r;
end;
$$;
revoke execute on function public.create_job(jsonb, jsonb, jsonb) from public, anon;
grant execute on function public.create_job(jsonb, jsonb, jsonb) to authenticated;

-- ── 6. The snapshot: the items a node covers ────────────────────────────────

/** sql/155: a node that names its items is step-paid by those items' work types. */
create or replace function public.job_stage_step_pay_snapshot()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  -- Always computed, never taken from the insert: the table decides.
  new.step_pay := public.stage_has_clinic_rate(new.org_id, new.stage_key,
    case when new.work_item_ids is null then public.job_work_types(new.job_id)
         else (select coalesce(array_agg(distinct btrim(i->>'too')) filter (where coalesce(btrim(i->>'too'), '') <> ''), '{}')
                 from public.job_items(new.job_id) i
                where coalesce(i->>'id', '') = any(new.work_item_ids)) end);
  return new;
end;
$$;
revoke execute on function public.job_stage_step_pay_snapshot() from public, anon, authenticated;

-- ── 7. The node functions ───────────────────────────────────────────────────

/**
 * "I started" on one node. It must be now (on a job of today's rules: the
 * node at the job's status, not skipped). Who: the node's people and the
 * owner; on a job with nobody on its steps, jobs.write.
 */
create or replace function public.start_job_node(p_stage uuid)
returns public.job_stage
language plpgsql
security definer
set search_path = public
as $$
declare
  j       public.jobs;
  s       public.job_stage;
  v_flow  boolean;
  v_first boolean;
begin
  select * into s from public.job_stage where id = p_stage;
  if s.id is null or not public.can_read_own_job(s.job_id) then
    raise exception 'Job not found' using errcode = '42501';
  end if;
  select * into j from public.jobs where id = s.job_id;
  select * into s from public.job_stage where id = p_stage for update;
  v_flow := public.job_is_flow(j.id);
  if s.skipped_at is not null
     or (v_flow and not public.job_node_is_now(s.id))
     or (not v_flow and s.stage_key is distinct from j.status) then
    raise exception 'The job is not at a stage that can be started' using errcode = '22023';
  end if;
  if public.job_has_stage_people(j.id) then
    if not (auth.uid() = any(public.job_node_people(s.id)) or public.my_role() = 'owner') then
      raise exception 'This stage is not yours' using errcode = '42501';
    end if;
  elsif not public.has_perm('jobs.write') then
    raise exception 'No permission to edit jobs' using errcode = '42501';
  end if;
  v_first := s.started_at is null;
  if v_first then
    update public.job_stage set started_at = now(), started_by = auth.uid() where id = s.id returning * into s;
  end if;
  perform public.audit(j.clinic_id, 'stage_start', 'job:' || j.id,
    jsonb_build_object('stage', s.stage_key, 'first', v_first)
    || case when v_flow then jsonb_build_object('node', s.id) else '{}'::jsonb end);
  return s;
end;
$$;
revoke execute on function public.start_job_node(uuid) from public, anon;
grant execute on function public.start_job_node(uuid) to authenticated;

/**
 * One node, marked done by its doer. It must be now. Who: the node's people
 * and the owner; on a job with nobody on its steps, jobs.write. On a flow job
 * the status follows and the nodes that became now hear "your turn"; on a job
 * of today's rules it is mark_job_stage_done (the job does not move).
 */
create or replace function public.mark_job_node_done(p_stage uuid)
returns public.job_stage
language plpgsql
security definer
set search_path = public
as $$
declare
  j        public.jobs;
  s        public.job_stage;
  v_flow   boolean;
  v_before uuid[];
  v_after  uuid[];
begin
  select * into s from public.job_stage where id = p_stage;
  if s.id is null or not public.can_read_own_job(s.job_id) then
    raise exception 'Job not found' using errcode = '42501';
  end if;
  select * into j from public.jobs where id = s.job_id for update;
  if j.deleted_at is not null then
    raise exception 'Job not found' using errcode = '42501';
  end if;
  select * into s from public.job_stage where id = p_stage for update;
  v_flow := public.job_is_flow(j.id);
  if s.skipped_at is not null or (not v_flow and s.stage_key is distinct from j.status) then
    raise exception 'The job is not at a step that can be marked done' using errcode = '22023';
  end if;
  if public.job_has_stage_people(j.id) then
    if not (auth.uid() = any(public.job_node_people(s.id)) or public.my_role() = 'owner') then
      raise exception 'This step is not yours' using errcode = '42501';
    end if;
  elsif not public.has_perm('jobs.write') then
    raise exception 'No permission to edit jobs' using errcode = '42501';
  end if;
  if s.done_at is not null then
    return s;
  end if;
  if v_flow and not public.job_node_is_now(s.id) then
    raise exception 'This step waits for an earlier step' using errcode = '22023';
  end if;

  if v_flow then
    v_before := public.job_now_nodes(j.id);
  end if;
  update public.job_stage set done_at = now(), done_by = auth.uid() where id = s.id returning * into s;
  perform public.audit(j.clinic_id, 'stage_done', 'job:' || j.id,
    jsonb_build_object('stage', s.stage_key)
    || case when v_flow then jsonb_build_object('node', s.id) else '{}'::jsonb end);
  if v_flow then
    perform public.sync_flow_status(j.id);
    v_after := public.job_now_nodes(j.id);
    perform public.notify_flow_turn(j.id, s.id, array(select x from unnest(v_after) x where not (x = any(v_before))));
  end if;
  return s;
end;
$$;
revoke execute on function public.mark_job_node_done(uuid) from public, anon;
grant execute on function public.mark_job_node_done(uuid) to authenticated;

/**
 * The people of one node, replaced (set_job_stage_people by row). Members of
 * the job's clinic only; whoever is new on it hears it in the bell.
 */
create or replace function public.set_job_node_people(p_stage uuid, p_people uuid[])
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_org     uuid := public.my_org_id();
  s         public.job_stage;
  v_old     uuid[];
  v_new     uuid[];
  v_flow    boolean;
  p         uuid;
begin
  select * into s from public.job_stage where id = p_stage;
  if s.id is null or not public.may_edit_job_stages(s.job_id) then
    raise exception 'Not allowed to change this job''s stages' using errcode = '42501';
  end if;
  select * into s from public.job_stage where id = p_stage for update;
  v_flow := public.job_is_flow(s.job_id);
  select coalesce(array_agg(distinct x order by x), '{}') into v_new from unnest(coalesce(p_people, '{}')) x where x is not null;
  if exists (select 1 from unnest(v_new) x where not public.is_clinic_member(v_org, x)) then
    raise exception 'Only members of the clinic can be put on a stage' using errcode = '42501';
  end if;
  v_old := public.job_node_people(s.id);
  if v_old = v_new then
    return;
  end if;
  delete from public.job_stage_person where job_stage_id = s.id and not (profile_id = any(v_new));
  insert into public.job_stage_person (job_stage_id, profile_id, org_id, added_by)
  select s.id, x, v_org, auth.uid() from unnest(v_new) x where not (x = any(v_old));
  perform public.audit(v_org, 'stage_edit', 'job:' || s.job_id, jsonb_build_object(
    'stage', s.stage_key, 'change', 'people',
    'added', to_jsonb(array(select x from unnest(v_new) x where not (x = any(v_old)))),
    'removed', to_jsonb(array(select x from unnest(v_old) x where not (x = any(v_new)))))
    || case when v_flow then jsonb_build_object('node', s.id) else '{}'::jsonb end);
  if s.skipped_at is null then
    foreach p in array v_new loop
      if not (p = any(v_old)) then
        perform public.notify_stage_assigned(v_org, s.job_id, p, s.stage_key, false);
      end if;
    end loop;
  end if;
end;
$$;
revoke execute on function public.set_job_node_people(uuid, uuid[]) from public, anon;
grant execute on function public.set_job_node_people(uuid, uuid[]) to authenticated;

/**
 * Skip a node, or take it back (set_job_stage_skipped by row). Never a done
 * node. A job of today's rules: never the stage the job is at. A flow job: a
 * node that is now may be skipped, the last node not skipped may not; the
 * status follows, and the nodes that became now hear "your turn".
 */
create or replace function public.set_job_node_skipped(p_stage uuid, p_skipped boolean)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  s        public.job_stage;
  j        public.jobs;
  v_flow   boolean;
  v_before uuid[];
  v_after  uuid[];
begin
  select * into s from public.job_stage where id = p_stage;
  if s.id is null or not public.may_edit_job_stages(s.job_id) then
    raise exception 'Not allowed to change this job''s stages' using errcode = '42501';
  end if;
  select * into j from public.jobs where id = s.job_id for update;
  select * into s from public.job_stage where id = p_stage for update;
  if coalesce(p_skipped, false) = (s.skipped_at is not null) then
    return;
  end if;
  v_flow := public.job_is_flow(j.id);
  if p_skipped and not v_flow and s.stage_key = j.status then
    raise exception 'The stage the job is at cannot be skipped' using errcode = '22023';
  end if;
  if p_skipped and s.done_at is not null then
    raise exception 'A done stage cannot be skipped' using errcode = '22023';
  end if;
  if p_skipped and v_flow and not exists (
       select 1 from public.job_stage x where x.job_id = j.id and x.id <> s.id and x.skipped_at is null) then
    raise exception 'At least one step of the flow is not skipped' using errcode = '22023';
  end if;
  if v_flow then
    v_before := public.job_now_nodes(j.id);
  end if;
  update public.job_stage set skipped_at = case when p_skipped then now() end where id = s.id;
  perform public.audit(s.org_id, 'stage_edit', 'job:' || j.id, jsonb_build_object(
    'stage', s.stage_key, 'change', case when p_skipped then 'skipped' else 'unskipped' end)
    || case when v_flow then jsonb_build_object('node', s.id) else '{}'::jsonb end);
  if v_flow then
    perform public.sync_flow_status(j.id);
    v_after := public.job_now_nodes(j.id);
    -- A skip is nobody's work: the skipped node's own people hear it too.
    perform public.notify_flow_turn(j.id, null, array(select x from unnest(v_after) x where not (x = any(v_before))));
  end if;
end;
$$;
revoke execute on function public.set_job_node_skipped(uuid, boolean) from public, anon;
grant execute on function public.set_job_node_skipped(uuid, boolean) to authenticated;

/**
 * Edit flow (§13.4): the job's nodes, the whole list in its new order,
 * [{id?, stage_key, items[], people[], skipped}]. Header for the rules.
 */
create or replace function public.save_job_flow(p_job uuid, p_nodes jsonb)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  j        public.jobs;
  s        public.job_stage;
  r        record;
  v_items  text[];
  v_list   jsonb;
  v_ids    uuid[];
  v_rekey  uuid[] := '{}';
  v_id     uuid;
  v_old    uuid[];
  v_tell   jsonb := '[]'::jsonb;
  t        jsonb;
begin
  if not public.may_edit_job_stages(p_job) then
    raise exception 'Not allowed to change this job''s stages' using errcode = '42501';
  end if;
  select * into j from public.jobs where id = p_job for update;
  v_items := array(select i ->> 'id' from public.job_items(p_job) i where coalesce(i ->> 'id', '') <> '');

  select coalesce(jsonb_agg(to_jsonb(x) order by x.n_ord), '[]'::jsonb) into v_list
    from public.flow_nodes_parsed(j.clinic_id, v_items, p_nodes) x;
  v_ids := array(select (e ->> 'n_id')::uuid from jsonb_array_elements(v_list) e where e ->> 'n_id' is not null);

  if exists (select 1 from unnest(v_ids) x
              where not exists (select 1 from public.job_stage js where js.id = x and js.job_id = p_job)) then
    raise exception 'A step of another job' using errcode = '22023';
  end if;
  if exists (select 1 from public.job_stage js
              where js.job_id = p_job and js.done_at is not null and not (js.id = any(v_ids))) then
    raise exception 'A done step cannot be taken out of the flow' using errcode = '22023';
  end if;

  for r in select * from jsonb_to_recordset(v_list)
                  as x(n_ord int, n_id uuid, n_key text, n_items text[], n_people uuid[], n_skipped boolean) loop
    if r.n_id is not null then
      select * into s from public.job_stage where id = r.n_id;
      if s.done_at is not null then
        if r.n_key is distinct from s.stage_key
           or (s.work_item_ids is not null and (r.n_items is null
               or not (r.n_items @> s.work_item_ids and r.n_items <@ s.work_item_ids))) then
          raise exception 'A done step cannot be changed' using errcode = '22023';
        end if;
        if r.n_skipped then
          raise exception 'A done stage cannot be skipped' using errcode = '22023';
        end if;
        continue;
      end if;
      -- A node turned into another step is a new node (its pay snapshot is its step's).
      if r.n_key is distinct from s.stage_key then
        v_rekey := v_rekey || r.n_id;
      end if;
    end if;
    if r.n_items is null then
      raise exception 'A step covers at least one item' using errcode = '22023';
    end if;
  end loop;
  v_ids := array(select x from unnest(v_ids) x where not (x = any(v_rekey)));

  -- Nodes not done and not in the list go (their people with them).
  delete from public.job_stage js
   where js.job_id = p_job and js.done_at is null and not (js.id = any(v_ids));

  for r in select * from jsonb_to_recordset(v_list)
                  as x(n_ord int, n_id uuid, n_key text, n_items text[], n_people uuid[], n_skipped boolean) loop
    if r.n_id is not null and not (r.n_id = any(v_rekey)) then
      select * into s from public.job_stage where id = r.n_id for update;
      if s.done_at is not null then
        -- A done node: only its place, and its items when it had none.
        update public.job_stage set position = r.n_ord, work_item_ids = coalesce(work_item_ids, r.n_items)
         where id = s.id;
        continue;
      end if;
      update public.job_stage
         set position = r.n_ord, work_item_ids = r.n_items,
             skipped_at = case when r.n_skipped then coalesce(skipped_at, now()) end
       where id = s.id;
      v_id := s.id;
      v_old := public.job_node_people(s.id);
      delete from public.job_stage_person where job_stage_id = s.id and not (profile_id = any(r.n_people));
    else
      insert into public.job_stage (org_id, job_id, stage_key, position, task, work_item_ids, skipped_at)
      values (j.clinic_id, p_job, r.n_key, r.n_ord, public.template_stage_task(p_job, r.n_key),
              r.n_items, case when r.n_skipped then now() end)
      returning id into v_id;
      v_old := '{}';
    end if;
    insert into public.job_stage_person (job_stage_id, profile_id, org_id, added_by)
    select v_id, x, j.clinic_id, auth.uid() from unnest(r.n_people) x where not (x = any(v_old));
    if not r.n_skipped then
      v_tell := v_tell || coalesce((select jsonb_agg(jsonb_build_object('p', x, 'k', r.n_key))
                                      from unnest(r.n_people) x where not (x = any(v_old))), '[]'::jsonb);
    end if;
  end loop;

  perform public.audit(j.clinic_id, 'stage_edit', 'job:' || p_job,
    jsonb_build_object('change', 'flow', 'nodes', jsonb_array_length(v_list)));
  perform public.sync_flow_status(p_job);
  -- One bell per person (notify_stage_assigned folds a person's steps into one).
  for t in select distinct e from jsonb_array_elements(v_tell) e loop
    perform public.notify_stage_assigned(j.clinic_id, p_job, (t ->> 'p')::uuid, t ->> 'k', false);
  end loop;
end;
$$;
revoke execute on function public.save_job_flow(uuid, jsonb) from public, anon;
grant execute on function public.save_job_flow(uuid, jsonb) to authenticated;

-- ── 8. The step-name functions ──────────────────────────────────────────────

/**
 * sql/123's "I started". On a flow job: a now node of the job's status step
 * (the caller's own first, else the earliest), by start_job_node.
 */
create or replace function public.start_job_stage(p_job uuid)
returns public.job_stage
language plpgsql
security definer
set search_path = public
as $$
declare
  j       public.jobs;
  s       public.job_stage;
  v_node  uuid;
  v_first boolean;
begin
  select * into j from public.jobs where id = p_job;
  if j.id is null or not public.can_read_own_job(p_job) then
    raise exception 'Job not found' using errcode = '42501';
  end if;
  if public.job_is_flow(p_job) then
    select x.id into v_node from public.job_stage x
     where x.job_id = p_job and x.stage_key = j.status and public.job_node_is_now(x.id)
     order by (auth.uid() = any(public.job_node_people(x.id))) desc, x.position limit 1;
    if v_node is null then
      raise exception 'The job is not at a stage that can be started' using errcode = '22023';
    end if;
    return public.start_job_node(v_node);
  end if;
  select * into s from public.job_stage where job_id = p_job and stage_key = j.status
   order by position limit 1 for update;
  if s.id is null or s.skipped_at is not null then
    raise exception 'The job is not at a stage that can be started' using errcode = '22023';
  end if;
  if public.job_has_stage_people(p_job) then
    if not (auth.uid() = any(public.job_stage_people(p_job, s.stage_key)) or public.my_role() = 'owner') then
      raise exception 'This stage is not yours' using errcode = '42501';
    end if;
  elsif not public.has_perm('jobs.write') then
    raise exception 'No permission to edit jobs' using errcode = '42501';
  end if;
  v_first := s.started_at is null;
  if v_first then
    update public.job_stage set started_at = now(), started_by = auth.uid() where id = s.id returning * into s;
  end if;
  perform public.audit(j.clinic_id, 'stage_start', 'job:' || p_job,
    jsonb_build_object('stage', s.stage_key, 'first', v_first));
  return s;
end;
$$;
revoke execute on function public.start_job_stage(uuid) from public, anon;
grant execute on function public.start_job_stage(uuid) to authenticated;

/**
 * sql/155's "Mark step done". On a flow job: a now node of the job's status
 * step (the caller's own first, else the earliest), by mark_job_node_done.
 */
create or replace function public.mark_job_stage_done(p_job uuid)
returns public.job_stage
language plpgsql
security definer
set search_path = public
as $$
declare
  j      public.jobs;
  s      public.job_stage;
  v_node uuid;
begin
  select * into j from public.jobs where id = p_job;
  if j.id is null or j.deleted_at is not null or not public.can_read_own_job(p_job) then
    raise exception 'Job not found' using errcode = '42501';
  end if;
  if public.job_is_flow(p_job) then
    select x.id into v_node from public.job_stage x
     where x.job_id = p_job and x.stage_key = j.status and public.job_node_is_now(x.id)
     order by (auth.uid() = any(public.job_node_people(x.id))) desc, x.position limit 1;
    if v_node is null then
      raise exception 'The job is not at a step that can be marked done' using errcode = '22023';
    end if;
    return public.mark_job_node_done(v_node);
  end if;
  select * into s from public.job_stage where job_id = p_job and stage_key = j.status
   order by position limit 1 for update;
  if s.id is null or s.skipped_at is not null then
    raise exception 'The job is not at a step that can be marked done' using errcode = '22023';
  end if;
  if public.job_has_stage_people(p_job) then
    if not (auth.uid() = any(public.job_stage_people(p_job, s.stage_key)) or public.my_role() = 'owner') then
      raise exception 'This step is not yours' using errcode = '42501';
    end if;
  elsif not public.has_perm('jobs.write') then
    raise exception 'No permission to edit jobs' using errcode = '42501';
  end if;
  if s.done_at is null then
    update public.job_stage set done_at = now(), done_by = auth.uid() where id = s.id returning * into s;
    perform public.audit(j.clinic_id, 'stage_done', 'job:' || p_job, jsonb_build_object('stage', s.stage_key));
  end if;
  return s;
end;
$$;
revoke execute on function public.mark_job_stage_done(uuid) from public, anon;
grant execute on function public.mark_job_stage_done(uuid) to authenticated;

/** The one node of a step on a job: none or several is refused (by name, older builds). */
create or replace function public.job_single_node(p_job uuid, p_stage text)
returns uuid
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_n  int;
  v_id uuid;
begin
  select count(*), min(id::text)::uuid into v_n, v_id from public.job_stage where job_id = p_job and stage_key = p_stage;
  if v_n = 0 then
    raise exception 'The job has no stage %', p_stage using errcode = '22023';
  end if;
  if v_n > 1 then
    raise exception 'The job holds step % more than once', p_stage using errcode = '22023';
  end if;
  return v_id;
end;
$$;
revoke execute on function public.job_single_node(uuid, text) from public, anon, authenticated;

/** sql/123, by its node; a step the job holds more than once is refused. */
create or replace function public.set_job_stage_people(p_job uuid, p_stage text, p_people uuid[])
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.may_edit_job_stages(p_job) then
    raise exception 'Not allowed to change this job''s stages' using errcode = '42501';
  end if;
  perform public.set_job_node_people(public.job_single_node(p_job, p_stage), p_people);
end;
$$;
revoke execute on function public.set_job_stage_people(uuid, text, uuid[]) from public, anon;
grant execute on function public.set_job_stage_people(uuid, text, uuid[]) to authenticated;

/** sql/123, by its node; a step the job holds more than once is refused. */
create or replace function public.set_job_stage_skipped(p_job uuid, p_stage text, p_skipped boolean)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.may_edit_job_stages(p_job) then
    raise exception 'Not allowed to change this job''s stages' using errcode = '42501';
  end if;
  perform public.set_job_node_skipped(public.job_single_node(p_job, p_stage), p_skipped);
end;
$$;
revoke execute on function public.set_job_stage_skipped(uuid, text, boolean) from public, anon;
grant execute on function public.set_job_stage_skipped(uuid, text, boolean) to authenticated;

/**
 * sql/123: add one of the clinic's stages right after `p_after` (null:
 * first). After a step the job holds more than once: refused. On a flow job
 * the new node covers every item, and the status follows.
 */
create or replace function public.add_job_stage(p_job uuid, p_stage text, p_after text, p_task text default null)
returns public.job_stage
language plpgsql
security definer
set search_path = public
as $$
declare
  v_org uuid := public.my_org_id();
  v_pos int;
  r     public.job_stage;
begin
  if not public.may_edit_job_stages(p_job) then
    raise exception 'Not allowed to change this job''s stages' using errcode = '42501';
  end if;
  if not (p_stage = any(public.stage_order(v_org))) then
    raise exception 'Unknown stage %', p_stage using errcode = '22023';
  end if;
  if exists (select 1 from public.job_stage where job_id = p_job and stage_key = p_stage) then
    raise exception 'The job already has stage %', p_stage using errcode = '22023';
  end if;
  perform 1 from public.jobs where id = p_job for update;
  if p_after is null then
    v_pos := 0;
  else
    select position + 1 into v_pos from public.job_stage
     where id = public.job_single_node(p_job, p_after);
  end if;
  update public.job_stage set position = position + 1 where job_id = p_job and position >= v_pos;
  insert into public.job_stage (org_id, job_id, stage_key, position, task)
  values (v_org, p_job, p_stage, v_pos, case when btrim(coalesce(p_task, '')) <> '' then p_task end)
  returning * into r;
  perform public.audit(v_org, 'stage_edit', 'job:' || p_job, jsonb_build_object(
    'stage', p_stage, 'change', 'added', 'after', p_after));
  perform public.sync_flow_status(p_job);
  return r;
end;
$$;
revoke execute on function public.add_job_stage(uuid, text, text, text) from public, anon;
grant execute on function public.add_job_stage(uuid, text, text, text) to authenticated;

-- ── 9. Reading and pay, when a step repeats ─────────────────────────────────

/** sql/139: a step is skipped on the board only when every node of it is. */
create or replace function public.job_skipped_stages(p_jobs uuid[])
returns table (job_id uuid, stage_key text)
language sql
stable
security invoker
set search_path = public
as $$
  select s.job_id, s.stage_key
    from public.job_stage s
   where s.job_id = any(coalesce(p_jobs, '{}'::uuid[]))
   group by s.job_id, s.stage_key
  having bool_and(s.skipped_at is not null)
   order by s.job_id, min(s.position)
$$;

/** sql/155: a line by hand, on the first node of the step when the job holds it more than once. */
create or replace function public.add_step_pay(p_job uuid, p_stage text, p_profile uuid, p_amount numeric, p_reason text)
returns public.job_step_pay
language plpgsql
security definer
set search_path = public
as $$
declare
  j public.jobs;
  s public.job_stage;
  l public.job_step_pay;
begin
  if not public.can_manage_payroll() then
    raise exception 'No permission to change pay' using errcode = '42501';
  end if;
  if coalesce(btrim(p_reason), '') = '' then
    raise exception 'A reason is needed' using errcode = '22023';
  end if;
  if p_amount is null or p_amount <= 0 or p_amount > 1000000 then
    raise exception 'Enter an amount' using errcode = '22023';
  end if;
  select * into j from public.jobs where id = p_job and clinic_id = public.my_clinic_id();
  if j.id is null then
    raise exception 'Job not found' using errcode = '42501';
  end if;
  select * into s from public.job_stage where job_id = p_job and stage_key = p_stage order by position limit 1;
  if s.id is null then
    raise exception 'The job has no such step' using errcode = '22023';
  end if;
  if p_profile is null or not public.is_clinic_member(j.clinic_id, p_profile) then
    raise exception 'Not a member of this clinic' using errcode = '22023';
  end if;
  insert into public.job_step_pay (
    org_id, job_id, job_stage_id, stage_key, profile_id, round, unit, qty, rate, amount,
    detail, earned_on, source, reason, created_by)
  values (
    j.clinic_id, j.id, s.id, s.stage_key, p_profile, 0, 'job', 1, round(p_amount, 2), round(p_amount, 2),
    jsonb_build_object('job_code', j.job_code), (now() at time zone 'Europe/Riga')::date, 'manual',
    left(btrim(p_reason), 500), auth.uid())
  returning * into l;
  perform public.audit(j.clinic_id, 'step_pay_edit', 'job:' || j.id,
    jsonb_build_object('line', l.id, 'change', 'add', 'stage', s.stage_key));
  return l;
end;
$$;
revoke execute on function public.add_step_pay(uuid, text, uuid, numeric, text) from public, anon;
grant execute on function public.add_step_pay(uuid, text, uuid, numeric, text) to authenticated;

select public.lock_anon_functions();

-- ── Read-only check (run after): sql/maintenance/check-case-flow.sql ────────
