-- ============================================================================
-- Wivo — migration 162: Undo done, and every job's steps on the flow
-- Run AFTER sql/161. Then, as a SEPARATE query:  notify pgrst, 'reload schema';
-- ============================================================================
--
-- docs/WORK-STEPS-PLAN.md §14.10 (Kevin, 2026-11-30). The job page shows only
-- the flow, so a job made before the flow (a job of today's rules) must not
-- lose what its step bar had: Start, Next, Back and Add stage. On the flow,
-- for every job:
--
--   - the current node has Start (start_job_node, sql/159: who started is
--     what step pay falls back on: people → Started → Done) next to Mark done;
--   - a done node has Undo done (undo_job_node_done, below);
--   - Edit flow (and its Add step) is for a job of today's rules too.
--
-- WHAT THIS ADDS / CHANGES
--   undo_job_node_done(stage)   a done node back to not done; the job goes
--       back to that step. Who: whoever marked it done, its people, the owner
--       or an organisation admin (is_org_admin). Only the last done node on
--       its items' path: nothing after it that shares one of its items may be
--       done ("Undo the later step first", 22023). On a job of today's rules
--       that is the step the job is at when it is marked done, else the last
--       step before it that is not skipped: the job moves back to it (as a
--       move does; the people of that step hear it). On a flow job the status
--       follows (sync_flow_status) and the node's people hear "your turn".
--       Its pay (the node's automatic lines of its last round): a line not yet
--       in a payout is removed (voided, reason 'Undo done', it stays visible
--       as removed); a line already in a payout is left as it was and
--       flagged (job_step_pay.undone_at / undone_by), for the payroll manager
--       to settle by hand. Done again later, the step pays again by the usual
--       rule (a removed line does not count as a round; a paid line does, so
--       a paid step pays again only where "pay again on redo" is on).
--       Audited as 'stage_edit' with change 'undone' (the job's History; no
--       new audit action, so every build's audit screen names it).
--   mark_job_node_done(stage)   on a job of today's rules the job now moves
--       on to the next step that is not skipped (it was "Mark done" + "Next"
--       on the old step bar; the flow has only Mark done). The last step:
--       marked, nothing to move to. A flow job: exactly as before.
--   save_job_flow(job, nodes)   on a job of today's rules, the steps before
--       the one it is at that carry no done mark (the old rules count them
--       done; jobs moved before sql/155 have none) are marked done first,
--       without pay, so turning it into a flow job never sends it back to its
--       first step. Then exactly as before.
--   job_step_pay  + undone_at, undone_by (above).
--   my_step_pay_lines()  + undone_at (dropped and made again: its columns
--       change).
--   on_job_stage_done_pay()  makes no line under wivo.no_step_pay = 'yes'
--       (the marks above).
--
-- Tests: sql/test/undoStepDone.test.ts. Read-only check:
-- sql/maintenance/check-undo-step-done.sql.
-- ============================================================================

set lock_timeout = '10s';

-- ── 1. A paid line whose step was undone ────────────────────────────────────

alter table public.job_step_pay
  add column if not exists undone_at timestamptz,
  add column if not exists undone_by uuid references public.profiles(id) on delete set null;

-- ── 2. Marks made without pay ───────────────────────────────────────────────

create or replace function public.on_job_stage_done_pay()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if coalesce(current_setting('wivo.no_step_pay', true), '') = 'yes' then
    return new;
  end if;
  perform public.make_step_pay(new.id);
  return new;
end;
$$;
revoke execute on function public.on_job_stage_done_pay() from public, anon, authenticated;

-- ── 3. The lines, with the flag ─────────────────────────────────────────────

drop function if exists public.my_step_pay_lines();
create function public.my_step_pay_lines()
returns table (
  id uuid, job_id uuid, job_stage_id uuid, stage_key text, profile_id uuid, round int,
  unit text, qty numeric, rate numeric, amount numeric, rush numeric, detail jsonb,
  earned_on date, source text, reason text, voided_at timestamptz, void_reason text,
  reassigned_from uuid, created_at timestamptz,
  job_code text, job_cancelled boolean, frozen boolean, undone_at timestamptz)
language sql
stable
security definer
set search_path = public
as $$
  select p.id, p.job_id, p.job_stage_id, p.stage_key, p.profile_id, p.round,
         p.unit, p.qty, p.rate, p.amount, p.rush, p.detail,
         p.earned_on, p.source, p.reason, p.voided_at, p.void_reason,
         p.reassigned_from, p.created_at,
         coalesce(j.job_code, p.detail->>'job_code'),
         (j.id is null or j.deleted_at is not null),
         public.step_pay_frozen(p.id),
         p.undone_at
    from public.job_step_pay p
    left join public.jobs j on j.id = p.job_id
   where p.org_id = public.my_clinic_id()
     and (p.profile_id = auth.uid() or public.can_manage_payroll())
   order by p.earned_on desc, p.created_at desc
$$;
revoke execute on function public.my_step_pay_lines() from public, anon;
grant execute on function public.my_step_pay_lines() to authenticated;

-- ── 4. Undo done ────────────────────────────────────────────────────────────

/**
 * Is this node done as the job page shows it? Its done mark; on a job of
 * today's rules also any step before the one the job is at that is not
 * skipped (the old rules count those done without a mark).
 */
create or replace function public.job_node_counts_done(p_stage uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.job_stage s join public.jobs j on j.id = s.job_id
     where s.id = p_stage and s.skipped_at is null
       and (s.done_at is not null
            or (not public.job_is_flow(s.job_id)
                and s.position < (select min(c.position) from public.job_stage c
                                   where c.job_id = s.job_id and c.stage_key = j.status))))
$$;
revoke execute on function public.job_node_counts_done(uuid) from public, anon, authenticated;

/** Undo done (header). Returns the node as it is after. */
create or replace function public.undo_job_node_done(p_stage uuid)
returns public.job_stage
language plpgsql
security definer
set search_path = public
as $$
declare
  j        public.jobs;
  s        public.job_stage;
  l        public.job_step_pay;
  v_flow   boolean;
  v_round  int;
  v_before uuid[];
  v_after  uuid[];
  v_moved  text := coalesce(current_setting('wivo.stage_move_checked', true), '');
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
  if not public.job_node_counts_done(s.id) then
    raise exception 'This step is not done' using errcode = '22023';
  end if;
  if not (auth.uid() is not distinct from s.done_by
          or auth.uid() = any(public.job_node_people(s.id))
          or public.my_role() = 'owner' or public.is_org_admin()) then
    raise exception 'Only whoever did this step, the owner or an admin can undo it' using errcode = '42501';
  end if;
  -- Only the last done node on its path: nothing later that shares an item is done.
  if exists (
       select 1 from public.job_stage e
        where e.job_id = j.id and e.id <> s.id
          and (e.position > s.position or (e.position = s.position and e.id > s.id))
          and (e.work_item_ids is null or s.work_item_ids is null or e.work_item_ids && s.work_item_ids)
          and public.job_node_counts_done(e.id)) then
    raise exception 'Undo the later step first' using errcode = '22023';
  end if;

  if v_flow then
    v_before := public.job_now_nodes(j.id);
  end if;
  update public.job_stage set done_at = null, done_by = null where id = s.id;
  if not v_flow and s.position < coalesce((select min(c.position) from public.job_stage c
                                             where c.job_id = j.id and c.stage_key = j.status), -1) then
    -- A job of today's rules goes back to the step (a move; its people hear it).
    -- A done mark left on a step after the one the job is at (moved back on
    -- the board) is only taken off.
    perform set_config('wivo.stage_move_checked', 'yes', true);
    update public.jobs set status = s.stage_key, updated_at = now() where id = j.id;
    perform set_config('wivo.stage_move_checked', v_moved, true);
  end if;

  -- The pay of its last round: removed before payout, flagged after.
  select coalesce(max(round), 0) into v_round from public.job_step_pay
   where job_stage_id = s.id and source = 'auto' and voided_at is null;
  for l in select * from public.job_step_pay
            where job_stage_id = s.id and source = 'auto' and voided_at is null and round = v_round
            for update loop
    if public.step_pay_frozen(l.id) then
      update public.job_step_pay set undone_at = now(), undone_by = auth.uid() where id = l.id;
    else
      update public.job_step_pay set voided_at = now(), voided_by = auth.uid(), void_reason = 'Undo done' where id = l.id;
    end if;
  end loop;

  perform public.audit(j.clinic_id, 'stage_edit', 'job:' || j.id,
    jsonb_build_object('stage', s.stage_key, 'change', 'undone')
    || case when v_flow then jsonb_build_object('node', s.id) else '{}'::jsonb end);
  if v_flow then
    perform public.sync_flow_status(j.id);
    v_after := public.job_now_nodes(j.id);
    perform public.notify_flow_turn(j.id, null, array(select x from unnest(v_after) x where not (x = any(v_before))));
  end if;
  select * into s from public.job_stage where id = p_stage;
  return s;
end;
$$;
revoke execute on function public.undo_job_node_done(uuid) from public, anon;
grant execute on function public.undo_job_node_done(uuid) to authenticated;

-- ── 5. Mark done moves a job of today's rules on ────────────────────────────

/** sql/159, and on a job of today's rules the job moves on to the next step not skipped (header). */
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
  v_next   text;
  v_moved  text := coalesce(current_setting('wivo.stage_move_checked', true), '');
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
  if v_flow and s.done_at is not null then
    return s;
  end if;
  if v_flow and not public.job_node_is_now(s.id) then
    raise exception 'This step waits for an earlier step' using errcode = '22023';
  end if;

  if v_flow then
    v_before := public.job_now_nodes(j.id);
  end if;
  if s.done_at is null then
    update public.job_stage set done_at = now(), done_by = auth.uid() where id = s.id returning * into s;
    perform public.audit(j.clinic_id, 'stage_done', 'job:' || j.id,
      jsonb_build_object('stage', s.stage_key)
      || case when v_flow then jsonb_build_object('node', s.id) else '{}'::jsonb end);
  end if;
  if v_flow then
    perform public.sync_flow_status(j.id);
    v_after := public.job_now_nodes(j.id);
    perform public.notify_flow_turn(j.id, s.id, array(select x from unnest(v_after) x where not (x = any(v_before))));
  else
    -- Today's rules: on to the next step not skipped (a move: its people hear it, the mark stays).
    select n.stage_key into v_next from public.job_stage n
     where n.job_id = j.id and n.skipped_at is null and n.position > s.position
     order by n.position, n.id limit 1;
    if v_next is not null then
      perform set_config('wivo.stage_move_checked', 'yes', true);
      update public.jobs set status = v_next, updated_at = now() where id = j.id;
      perform set_config('wivo.stage_move_checked', v_moved, true);
    end if;
  end if;
  return s;
end;
$$;
revoke execute on function public.mark_job_node_done(uuid) from public, anon;
grant execute on function public.mark_job_node_done(uuid) to authenticated;

-- ── 6. Edit flow on a job of today's rules ──────────────────────────────────

/** sql/159's Edit flow; on a job of today's rules its earlier steps get their done mark first (header). */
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
  v_at     int;
  v_nopay  text := coalesce(current_setting('wivo.no_step_pay', true), '');
begin
  if not public.may_edit_job_stages(p_job) then
    raise exception 'Not allowed to change this job''s stages' using errcode = '42501';
  end if;
  select * into j from public.jobs where id = p_job for update;
  v_items := array(select i ->> 'id' from public.job_items(p_job) i where coalesce(i ->> 'id', '') <> '');

  -- A job of today's rules: the steps it is past are done, as it showed them.
  if not public.job_is_flow(p_job) then
    select min(position) into v_at from public.job_stage where job_id = p_job and stage_key = j.status;
    if v_at is not null then
      perform set_config('wivo.no_step_pay', 'yes', true);
      update public.job_stage set done_at = now()
       where job_id = p_job and position < v_at and done_at is null and skipped_at is null;
      perform set_config('wivo.no_step_pay', v_nopay, true);
    end if;
  end if;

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

select public.ensure_mfa_policies();
select public.lock_anon_functions();
