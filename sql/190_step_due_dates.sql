-- ============================================================================
-- Wivo - migration 190: a due date per step (Kevin, 2026-12-03)
-- Run this ON ITS OWN, in a separate query, AFTER 189.
-- Then, as a SEPARATE query:  notify pgrst, 'reload schema';
-- ============================================================================
--
-- Each node of a job's flow (a job_stage row, sql/159) may have its own due
-- date: a moment, as the job's due date (jobs.valmis_aeg) is one (the app
-- takes a date and an optional time, 17:00 when none is given, as Add Job
-- does for the job). The app proposes the dates BACKWARDS from the job's due
-- date with the lab's own step times (shared/schedule/stepDue.ts), and every
-- date can be changed by hand.
--
-- 1. job_stage gets three columns:
--      due_at      the step's due date (null: none)
--      due_manual  true: set by hand, kept when the job's due date changes;
--                  false: proposed, it follows the job's due date
--      due_told_at when the step's people and the owner were told it is
--                  overdue (once per step; null again when its date moves
--                  into the future)
--    job_stage is written only by database functions (sql/122): no build
--    writes these columns directly. Read with the job (job_stage_select).
--
-- 2. WHO SETS THEM: whoever may change the job's steps (may_edit_job_stages,
--    as Edit flow), and whoever creates the job (create_job's flow):
--      create_job(job, switches, flow)   each node of the flow may carry
--          due_at and due_manual: the insert trigger below reads them from
--          the flow being made (sql/159's own insert trigger is unchanged).
--      save_job_flow(job, nodes)         the same keys per node (redefined
--          from sql/162). A node sent WITHOUT the key keeps its date: an
--          older build's Edit flow never sends it, so it never wipes one.
--          A node turned into another step (a new row, sql/159) takes the
--          date of the node it replaces when none is sent.
--      set_job_step_dues(job, dues)      [{id, due_at, due_manual}]: Edit
--          job's proposal after the job's due date is set, and any later
--          change; one audit entry ('stage_edit', change 'due').
--    A done node's date never changes.
--
-- 3. THE JOB'S DUE DATE MOVES (any build, any screen: a trigger on jobs):
--    every PROPOSED date of a step not done and not skipped moves with it,
--    keeping its distance before the job's due date in the lab's working
--    hours (lab_seconds, sql/185, and lab_sub_seconds below). A date set by
--    hand stays. The job's due date cleared: the proposed dates go too.
--
-- 4. WHAT THE PROPOSAL READS: step_plan_hours(), stable. The lab-wide
--    typical time of each step, kind and item count, the same medians the
--    ready-date estimate uses (sql/186 ready_expected without a person: the
--    lab's median work time plus the lab's median wait for the step, else the
--    lab's median lead time; at least 5 done steps of the last 180 days, the
--    outliers left out). NO person, no job, no count: anyone who may make a
--    job or change its steps may read it (jobs.write, pipeline.write, owners
--    and organisation admins). The ready-date estimate itself stays owners
--    and admins only (sql/186). The app adds the clinic's "usually takes"
--    (calendar.stepHours, already in clinic_settings) where there is none.
--
-- 5. OVERDUE: a step not done and not skipped whose due date has passed.
--    step_due_reminders() (every 15 minutes by pg_cron, where the project has
--    it, as sql/145's delivery reminders) tells the step's people and the
--    clinic's owners once ('step_overdue': the job's code and the step's key,
--    nothing about the patient, never to another organisation: only profiles
--    of the job's own clinic). Once per step: due_told_at. A date moved into
--    the future may be told again when it passes; a date set or moved to a
--    moment already past is not told (whoever set it sees it red at once).
--
-- 6. THE ESTIMATE (ready_estimates, job_ready_estimate, sql/186, redefined;
--    two more columns, so dropped and made again):
--      - a step with no history and no "usually takes" but a due date is no
--        longer unknown: it is planned to take the working time from the
--        due date of the step before it on its items' paths (or the job's
--        creation) to its own, less what it has had since it became current
--        ('due', counted in from_due);
--      - an OVERDUE step not done is never assumed done before now: it ends
--        now at the earliest, and the steps after it keep their own time
--        after it, so the job's estimate moves later by the delay and the
--        "Ready ~N days late" warning follows;
--      - overdue_steps: how many of the job's open steps are past their due
--        date.
--    Older builds read the columns they know.
--
-- Wivo is not a medical device: these are the lab's own planned dates.
-- New functions: lock_anon_functions(). No new table. ASCII only.
-- Tests: sql/test/stepDueDates.test.ts. Read-only check:
-- sql/maintenance/check-step-due-dates.sql.
-- ============================================================================

set lock_timeout = '10s';

-- -- 1. The columns -------------------------------------------------------------

alter table public.job_stage add column if not exists due_at timestamptz;
alter table public.job_stage add column if not exists due_manual boolean not null default false;
alter table public.job_stage add column if not exists due_told_at timestamptz;

-- The reminder finds the steps whose date passed and that nobody was told of.
create index if not exists job_stage_due_open_idx on public.job_stage (due_at)
  where due_at is not null and done_at is null and skipped_at is null and due_told_at is null;

/**
 * A node made by create_job's flow takes the due date sent with it: the flow
 * being made is in wivo.job_flow for that transaction (sql/159 create_job),
 * and a node's position is its place in the flow, so sql/159's insert
 * trigger stays as it is. Then: a date cleared is not "set by hand" and not
 * told; a date moved into the future may be told again; a date set or moved
 * to a moment already past counts as told (header, section 5).
 */
create or replace function public.job_stage_due_keep()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_flow jsonb;
  v_node jsonb;
begin
  if tg_op = 'INSERT' and new.due_at is null and new.work_item_ids is not null
     and coalesce(current_setting('wivo.job_flow', true), '') <> '' then
    begin
      v_flow := current_setting('wivo.job_flow', true)::jsonb;
    exception when others then
      v_flow := null;
    end;
    if jsonb_typeof(v_flow) = 'array' and new.position >= 0 and new.position < jsonb_array_length(v_flow) then
      v_node := v_flow -> new.position;
      if jsonb_typeof(v_node) = 'object' and v_node ? 'due_at' then
        new.due_at := public.step_due_parse(v_node -> 'due_at');
        new.due_manual := new.due_at is not null and coalesce(v_node -> 'due_manual', 'false'::jsonb) = 'true'::jsonb;
      end if;
    end if;
  end if;
  if tg_op = 'INSERT' or new.due_at is distinct from old.due_at then
    if new.due_at is null then
      new.due_manual := false;
      new.due_told_at := null;
    elsif new.due_at > now() then
      new.due_told_at := null;
    else
      new.due_told_at := coalesce(case when tg_op = 'UPDATE' then old.due_told_at end, new.due_told_at, now());
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists job_stage_due_keep on public.job_stage;
create trigger job_stage_due_keep before insert or update of due_at on public.job_stage
  for each row execute function public.job_stage_due_keep();

/** A due date as sent (a JSON string or null), or 22023 when it is not one. */
create or replace function public.step_due_parse(p jsonb)
returns timestamptz
language plpgsql
stable
set search_path = public
as $$
declare
  v timestamptz;
begin
  if p is null or jsonb_typeof(p) = 'null' then
    return null;
  end if;
  if jsonb_typeof(p) <> 'string' then
    raise exception 'A step''s due date is not valid' using errcode = '22023';
  end if;
  begin
    v := (p #>> '{}')::timestamptz;
  exception when others then
    raise exception 'A step''s due date is not valid' using errcode = '22023';
  end;
  if v < timestamptz '2000-01-01 00:00+00' or v > timestamptz '2200-01-01 00:00+00' then
    raise exception 'A step''s due date is not valid' using errcode = '22023';
  end if;
  return v;
end;
$$;

-- -- 2. Working time backwards ----------------------------------------------------

/**
 * The moment p_secs working seconds BEFORE p_to (sql/185 lab_add_seconds the
 * other way). A moment that would fall on the start of a working day is the
 * end of the working day before it. Calendar seconds without working hours.
 */
create or replace function public.lab_sub_seconds(p_to timestamptz, p_secs numeric, p_hours jsonb, p_tz text)
returns timestamptz
language plpgsql
stable
set search_path = public
as $$
declare
  v_left  numeric := greatest(coalesce(p_secs, 0), 0);
  v_start time;
  v_end   time;
  v_days  int[];
  v_day   date;
  v_ws    timestamptz;
  v_we    timestamptz;
  v_cur   timestamptz;
  v_avail numeric;
begin
  if p_to is null or p_secs is null then
    return null;
  end if;
  if v_left = 0 then
    return p_to;
  end if;
  if not public.lab_hours_valid(p_hours) then
    return p_to - make_interval(secs => v_left::double precision);
  end if;
  v_start := (p_hours ->> 'start')::time;
  v_end := (p_hours ->> 'end')::time;
  v_days := array(select (e)::int from jsonb_array_elements_text(p_hours -> 'days') e);
  v_day := (p_to at time zone p_tz)::date;
  for i in 0 .. 3700 loop
    if extract(isodow from v_day)::int = any (v_days) then
      v_ws := (v_day + v_start) at time zone p_tz;
      v_we := (v_day + v_end) at time zone p_tz;
      v_cur := least(p_to, v_we);
      if v_cur > v_ws then
        v_avail := extract(epoch from (v_cur - v_ws))::numeric;
        if v_left < v_avail then
          return v_cur - make_interval(secs => v_left::double precision);
        end if;
        v_left := v_left - v_avail;
      end if;
    end if;
    v_day := v_day - 1;
  end loop;
  return null;
end;
$$;

-- -- 3. The job's due date moves: the proposed dates move with it -------------------

create or replace function public.jobs_shift_step_dues()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_hours jsonb;
  v_tz    text;
begin
  if new.valmis_aeg is not distinct from old.valmis_aeg then
    return null;
  end if;
  if new.valmis_aeg is null then
    update public.job_stage set due_at = null
     where job_id = new.id and due_at is not null and not due_manual and done_at is null and skipped_at is null;
    return null;
  end if;
  if old.valmis_aeg is null then
    return null;
  end if;
  v_hours := public.lab_hours_of(new.clinic_id);
  v_tz := public.clinic_timezone(new.clinic_id);
  update public.job_stage s
     set due_at = coalesce(public.lab_sub_seconds(new.valmis_aeg,
                             coalesce(public.lab_seconds(s.due_at, old.valmis_aeg, v_hours, v_tz), 0), v_hours, v_tz),
                           s.due_at)
   where s.job_id = new.id and s.due_at is not null and not s.due_manual and s.done_at is null and s.skipped_at is null;
  return null;
end;
$$;

drop trigger if exists jobs_shift_step_dues on public.jobs;
create trigger jobs_shift_step_dues after update of valmis_aeg on public.jobs
  for each row execute function public.jobs_shift_step_dues();

-- -- 4. Setting the dates ------------------------------------------------------------

/**
 * The due dates of some of a job's steps: [{id, due_at, due_manual}].
 * Whoever may change the job's steps. A done step is left as it is.
 */
create or replace function public.set_job_step_dues(p_job uuid, p_dues jsonb)
returns void
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  j      public.jobs;
  e      jsonb;
  v_id   uuid;
  v_due  timestamptz;
  v_n    int := 0;
begin
  if not public.may_edit_job_stages(p_job) then
    raise exception 'Not allowed to change this job''s stages' using errcode = '42501';
  end if;
  if p_dues is null or jsonb_typeof(p_dues) <> 'array' then
    raise exception 'The due dates are a list' using errcode = '22023';
  end if;
  if jsonb_array_length(p_dues) > 200 then
    raise exception 'A flow has at most 200 steps' using errcode = '22023';
  end if;
  select * into j from public.jobs where id = p_job for update;
  for e in select * from jsonb_array_elements(p_dues) loop
    if jsonb_typeof(e) <> 'object' or jsonb_typeof(e -> 'id') is distinct from 'string' then
      raise exception 'A step''s id is not valid' using errcode = '22023';
    end if;
    v_id := public.as_uuid(e ->> 'id');
    if v_id is null or not exists (select 1 from public.job_stage s where s.id = v_id and s.job_id = p_job) then
      raise exception 'A step of another job' using errcode = '22023';
    end if;
    v_due := public.step_due_parse(e -> 'due_at');
    update public.job_stage
       set due_at = v_due,
           due_manual = v_due is not null and coalesce(e -> 'due_manual', 'false'::jsonb) = 'true'::jsonb
     where id = v_id and done_at is null
       and (due_at is distinct from v_due
            or due_manual is distinct from (v_due is not null and coalesce(e -> 'due_manual', 'false'::jsonb) = 'true'::jsonb));
    if found then
      v_n := v_n + 1;
    end if;
  end loop;
  if v_n > 0 then
    perform public.audit(j.clinic_id, 'stage_edit', 'job:' || p_job,
      jsonb_build_object('change', 'due', 'nodes', v_n));
  end if;
end;
$$;
revoke execute on function public.set_job_step_dues(uuid, jsonb) from public, anon;
grant execute on function public.set_job_step_dues(uuid, jsonb) to authenticated;

/** sql/162's Edit flow; a node may carry its due date, and one sent without it keeps its own (header, section 2). */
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
  v_node   jsonb;
  v_due    timestamptz;
  v_manual boolean;
  v_kept   jsonb := '{}'::jsonb;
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
      -- A node turned into another step is a new node (its pay snapshot is its step's); its due date goes with it.
      if r.n_key is distinct from s.stage_key then
        v_rekey := v_rekey || r.n_id;
        v_kept := v_kept || jsonb_build_object(r.n_id::text, jsonb_build_object('due', s.due_at, 'manual', s.due_manual));
      end if;
    end if;
    if r.n_items is null then
      raise exception 'A step covers at least one item' using errcode = '22023';
    end if;
    -- Every due date sent is read before anything is written (22023 for one that is not a date).
    v_node := p_nodes -> r.n_ord;
    if v_node ? 'due_at' then
      perform public.step_due_parse(v_node -> 'due_at');
    end if;
  end loop;
  v_ids := array(select x from unnest(v_ids) x where not (x = any(v_rekey)));

  -- Nodes not done and not in the list go (their people with them).
  delete from public.job_stage js
   where js.job_id = p_job and js.done_at is null and not (js.id = any(v_ids));

  for r in select * from jsonb_to_recordset(v_list)
                  as x(n_ord int, n_id uuid, n_key text, n_items text[], n_people uuid[], n_skipped boolean) loop
    v_node := p_nodes -> r.n_ord;
    v_due := case when v_node ? 'due_at' then public.step_due_parse(v_node -> 'due_at') end;
    v_manual := v_due is not null and coalesce(v_node -> 'due_manual', 'false'::jsonb) = 'true'::jsonb;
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
             skipped_at = case when r.n_skipped then coalesce(skipped_at, now()) end,
             due_at = case when v_node ? 'due_at' then v_due else due_at end,
             due_manual = case when v_node ? 'due_at' then v_manual else due_manual end
       where id = s.id;
      v_id := s.id;
      v_old := public.job_node_people(s.id);
      delete from public.job_stage_person where job_stage_id = s.id and not (profile_id = any(r.n_people));
    else
      if not (v_node ? 'due_at') and r.n_id is not null and v_kept ? r.n_id::text then
        v_due := (v_kept -> r.n_id::text ->> 'due')::timestamptz;
        v_manual := v_due is not null and coalesce((v_kept -> r.n_id::text ->> 'manual')::boolean, false);
      end if;
      insert into public.job_stage (org_id, job_id, stage_key, position, task, work_item_ids, skipped_at, due_at, due_manual)
      values (j.clinic_id, p_job, r.n_key, r.n_ord, public.template_stage_task(p_job, r.n_key),
              r.n_items, case when r.n_skipped then now() end, v_due, v_manual)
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

-- -- 5. What the proposal reads: the lab's typical step times -------------------------

/**
 * The lab-wide typical working hours of each step, kind and item count (header,
 * section 4): the median work time plus the lab's median wait for the step,
 * else the median lead time. No person, no job, no count.
 */
create or replace function public.step_plan_hours()
returns table (stage_key text, kind text, item_count int, plan_hours numeric, source text)
language plpgsql
stable
security definer
set search_path = public
as $$
#variable_conflict use_column
declare
  v_org uuid := public.my_org_id();
  v_now timestamptz := now();
begin
  if auth.uid() is null or v_org is null then
    raise exception 'Sign in first' using errcode = '42501';
  end if;
  if not public.has_mfa() then
    raise exception 'Sign in with your second factor first' using errcode = '42501', hint = 'mfa_required';
  end if;
  if public.my_role() is not distinct from 'patient'
     or not (public.my_role() = 'owner' or public.is_org_admin()
             or public.has_perm('jobs.write') or public.has_perm('pipeline.write')) then
    raise exception 'No permission to plan steps' using errcode = '42501';
  end if;
  return query
    with h as (
      select * from public.step_duration_marked(v_org, v_now - interval '180 days', v_now + interval '1 second')
    ), w as (
      select h.stage_key, h.kind, h.item_count, count(*) as n,
             percentile_cont(0.5) within group (order by h.work_s::float8) as med
        from h where h.work_s is not null and not h.work_outlier
       group by h.stage_key, h.kind, h.item_count
    ), l as (
      select h.stage_key, h.kind, h.item_count, count(*) as n,
             percentile_cont(0.5) within group (order by h.lead_s::float8) as med
        from h where h.lead_s is not null and not h.lead_outlier
       group by h.stage_key, h.kind, h.item_count
    ), x as (
      select h.stage_key, count(*) as n,
             percentile_cont(0.5) within group (order by h.wait_s::float8) as med
        from h where h.wait_s is not null and not h.wait_outlier
       group by h.stage_key
    ), g as (
      select coalesce(w.stage_key, l.stage_key) as stage_key, coalesce(w.kind, l.kind) as kind,
             coalesce(w.item_count, l.item_count) as item_count,
             case when coalesce(w.n, 0) >= 5 then w.med + case when coalesce(x.n, 0) >= 5 then x.med else 0 end
                  when coalesce(l.n, 0) >= 5 then l.med end as secs,
             case when coalesce(w.n, 0) >= 5 then 'work' when coalesce(l.n, 0) >= 5 then 'lead' end as source
        from w
        full join l on l.stage_key = w.stage_key and l.kind = w.kind and l.item_count = w.item_count
        left join x on x.stage_key = coalesce(w.stage_key, l.stage_key)
    )
    select g.stage_key, g.kind, g.item_count, round((g.secs / 3600)::numeric, 2), g.source
      from g where g.secs is not null
     order by g.stage_key, g.kind, g.item_count;
end;
$$;
revoke execute on function public.step_plan_hours() from public, anon;
grant execute on function public.step_plan_hours() to authenticated;

-- -- 6. Overdue: told once ------------------------------------------------------------

alter table public.notification drop constraint if exists notification_kind_valid;
alter table public.notification add constraint notification_kind_valid
  check (kind in ('job_shared', 'stage_handover', 'question', 'files_added', 'stage_reached', 'assigned',
                  'mfa_removed', 'mfa_reset', 'update_installed', 'update_failed', 'update_stale',
                  'stage_progress', 'stage_assigned', 'mail_quota', 'option_assigned',
                  'client_order', 'client_request', 'client_message', 'client_review',
                  'job_adjust', 'client_fit',
                  'delivery_problem', 'problem_resolved', 'received_reminder',
                  'invoice_ready', 'client_price',
                  'mention', 'step_message', 'step_handover',
                  'step_overdue'));

/**
 * Every step whose due date has passed, not done, not skipped, on a job not
 * deleted, nobody told yet: its people and the clinic's owners hear it once
 * (header, section 5). Returns how many steps were told of.
 */
create or replace function public.step_due_reminders()
returns int
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  s    record;
  n    int := 0;
begin
  for s in
    select st.id, st.org_id, st.job_id, st.stage_key, st.due_at, j.job_code
      from public.job_stage st join public.jobs j on j.id = st.job_id
     where st.due_at is not null and st.due_at < now() and st.due_told_at is null
       and st.done_at is null and st.skipped_at is null
       and j.deleted_at is null and j.clinic_id = st.org_id
     order by st.due_at, st.id
     for update of st skip locked
  loop
    if exists (select 1 from public.job_open_nodes(s.job_id) o where o.id = s.id) then
      insert into public.notification (org_id, user_id, job_id, job_code, kind, detail)
      select s.org_id, q.who, s.job_id, s.job_code, 'step_overdue',
             jsonb_build_object('stage_key', s.stage_key, 'node', s.id, 'due_at', s.due_at)
        from (select jp.profile_id as who from public.job_stage_person jp
                join public.profiles p on p.id = jp.profile_id
               where jp.job_stage_id = s.id and p.clinic_id = s.org_id
              union
              select p.id from public.profiles p where p.clinic_id = s.org_id and p.role = 'owner') q;
      n := n + 1;
    end if;
    update public.job_stage set due_told_at = now() where id = s.id;
  end loop;
  return n;
end;
$$;

-- -- 7. The estimate: a step's due date, and an overdue step ----------------------------

drop function if exists public.job_ready_estimate(uuid);
drop function if exists public.ready_estimates(uuid[]);

/** sql/186's estimate with the steps' due dates (header, section 6). Owners and admins only. */
create or replace function public.ready_estimates(p_jobs uuid[])
returns table (job_id uuid, estimate_at timestamptz, latest_at timestamptz, due_at timestamptz,
               open_steps int, from_work int, from_lead int, from_usual int, unknown_steps int,
               calendar_hours boolean, from_due int, overdue_steps int)
language plpgsql
stable
security definer
set search_path = public
as $$
#variable_conflict use_column
declare
  v_org     uuid := public.my_org_id();
  v_now     timestamptz := now();
  v_hours   jsonb;
  v_tz      text;
  v_usual   jsonb;
  v_stats   jsonb;
  v_queue   jsonb;
  v_walk    jsonb;
  j         record;
  n         record;
  e         record;
  p         uuid;
  v_pred_m  numeric;
  v_pred_8  numeric;
  v_rem_m   numeric;
  v_rem_8   numeric;
  v_q_m     numeric;
  v_q_8     numeric;
  v_waited  numeric;
  v_end_m   numeric;
  v_end_8   numeric;
  v_try_m   numeric;
  v_try_8   numeric;
  v_src     text;
  v_ready_m numeric;
  v_ready_8 numeric;
  v_plan    numeric;
  c_open    int;
  c_work    int;
  c_lead    int;
  c_usual   int;
  c_unknown int;
  c_due     int;
  c_over    int;
begin
  if auth.uid() is null or v_org is null then
    raise exception 'Sign in first' using errcode = '42501';
  end if;
  if not public.has_mfa() then
    raise exception 'Sign in with your second factor first' using errcode = '42501', hint = 'mfa_required';
  end if;
  if not public.sees_step_people() then
    raise exception 'Only owners and admins see the ready estimate' using errcode = '42501';
  end if;
  if p_jobs is null or cardinality(p_jobs) = 0 then
    return;
  end if;
  if cardinality(p_jobs) > 500 then
    raise exception 'At most 500 jobs at once' using errcode = '22023';
  end if;

  v_hours := public.lab_hours_of(v_org);
  v_tz := public.clinic_timezone(v_org);
  v_usual := coalesce((select case when jsonb_typeof(cs.calendar -> 'stepHours') = 'object' then cs.calendar -> 'stepHours' end
                         from public.clinic_settings cs where cs.clinic_id = v_org), '{}'::jsonb);

  -- The lab's history: the last 180 days, the outliers left out (sql/186 step 2).
  v_stats := (
    with h as (
      select * from public.step_duration_marked(v_org, v_now - interval '180 days', v_now + interval '1 second')
    )
    select coalesce(jsonb_object_agg(z.k, z.v), '{}'::jsonb) from (
      select 'wp|' || h.stage_key || '|' || h.kind || '|' || h.item_count || '|' || h.person::text as k,
             jsonb_build_object('n', count(*),
                                'med', percentile_cont(0.5) within group (order by h.work_s::float8),
                                'p80', percentile_cont(0.8) within group (order by h.work_s::float8)) as v
        from h where h.work_s is not null and not h.work_outlier and h.person is not null
       group by h.stage_key, h.kind, h.item_count, h.person
      union all
      select 'wl|' || h.stage_key || '|' || h.kind || '|' || h.item_count,
             jsonb_build_object('n', count(*),
                                'med', percentile_cont(0.5) within group (order by h.work_s::float8),
                                'p80', percentile_cont(0.8) within group (order by h.work_s::float8))
        from h where h.work_s is not null and not h.work_outlier
       group by h.stage_key, h.kind, h.item_count
      union all
      select 'll|' || h.stage_key || '|' || h.kind || '|' || h.item_count,
             jsonb_build_object('n', count(*),
                                'med', percentile_cont(0.5) within group (order by h.lead_s::float8),
                                'p80', percentile_cont(0.8) within group (order by h.lead_s::float8))
        from h where h.lead_s is not null and not h.lead_outlier
       group by h.stage_key, h.kind, h.item_count
      union all
      select 'xs|' || h.stage_key,
             jsonb_build_object('n', count(*),
                                'med', percentile_cont(0.5) within group (order by h.wait_s::float8),
                                'p80', percentile_cont(0.8) within group (order by h.wait_s::float8))
        from h where h.wait_s is not null and not h.wait_outlier
       group by h.stage_key
    ) z);

  -- Every current node of the clinic with a person on it: the queues (sql/186 step 3).
  v_queue := (
    select coalesce(jsonb_agg(jsonb_build_object(
             'p', q.profile_id, 'job', q.job_id, 'b', q.became, 'due', q.valmis_aeg, 'm', q.rem_m, 'e', q.rem_8)), '[]'::jsonb)
      from (
        select jp.profile_id, s.job_id, s.became, s.valmis_aeg,
               public.ready_left(x.med, x.source, s.started_at, s.became, v_now, v_hours, v_tz) as rem_m,
               public.ready_left(x.p80, x.source, s.started_at, s.became, v_now, v_hours, v_tz) as rem_8
          from (select o.id, o.job_id, o.stage_key, o.work_item_ids, o.started_at, jb.valmis_aeg,
                       public.node_became_now(o.id) as became
                  from public.jobs jb
                  cross join lateral public.job_open_nodes(jb.id) o
                 where jb.clinic_id = v_org and jb.deleted_at is null and public.job_has_open_work(jb.id)
                   and o.org_id = v_org and public.job_node_is_now(o.id)) s
          join public.job_stage_person jp on jp.job_stage_id = s.id
          cross join lateral public.node_items_kind(s.job_id, s.work_item_ids) k
          cross join lateral public.ready_expected(v_stats, v_usual, s.stage_key, k.kind, k.item_count, jp.profile_id) x
         where x.med is not null
      ) q);

  for j in select jb.id, jb.valmis_aeg, jb.created_at from public.jobs jb
            where jb.id = any (p_jobs) and jb.clinic_id = v_org and jb.deleted_at is null
            order by jb.id loop
    v_walk := '[]'::jsonb;
    v_ready_m := 0; v_ready_8 := 0;
    c_open := 0; c_work := 0; c_lead := 0; c_usual := 0; c_unknown := 0; c_due := 0; c_over := 0;

    for n in select o.id, o.stage_key, o.work_item_ids, o.started_at, o.due_at,
                    public.job_node_is_now(o.id) as is_now, public.node_became_now(o.id) as became,
                    k.kind, k.item_count,
                    array(select jp.profile_id from public.job_stage_person jp
                           where jp.job_stage_id = o.id order by jp.profile_id) as people,
                    (select max(b.due_at) from public.job_stage b
                      where b.job_id = j.id and b.id <> o.id and b.skipped_at is null and b.due_at is not null
                        and (b.position < o.position or (b.position = o.position and b.id < o.id))
                        and (b.work_item_ids is null or o.work_item_ids is null or b.work_item_ids && o.work_item_ids)) as prev_due
               from public.job_open_nodes(j.id) o
               cross join lateral public.node_items_kind(j.id, o.work_item_ids) k
              order by o.position, o.id loop
      c_open := c_open + 1;
      if n.due_at is not null and n.due_at < v_now then
        c_over := c_over + 1;
      end if;
      -- The open nodes before it on its items' paths.
      select coalesce(max((w ->> 'm')::numeric), 0), coalesce(max((w ->> 'e')::numeric), 0)
        into v_pred_m, v_pred_8
        from jsonb_array_elements(v_walk) w
       where n.work_item_ids is null or jsonb_typeof(w -> 'i') = 'null'
          or exists (select 1 from jsonb_array_elements_text(w -> 'i') i where i = any (n.work_item_ids));
      v_end_m := null; v_end_8 := null; v_src := null;

      if cardinality(n.people) = 0 then
        select * into e from public.ready_expected(v_stats, v_usual, n.stage_key, n.kind, n.item_count, null);
        if e.med is not null then
          v_rem_m := public.ready_left(e.med, e.source, n.started_at, n.became, v_now, v_hours, v_tz);
          v_rem_8 := public.ready_left(e.p80, e.source, n.started_at, n.became, v_now, v_hours, v_tz);
          if e.source = 'lead' then
            v_q_m := 0; v_q_8 := 0;
          else
            -- Nobody yet: the lab's typical wait for the step, less what it has waited.
            v_waited := case when n.is_now then coalesce(public.lab_seconds(n.became, v_now, v_hours, v_tz), 0) else 0 end;
            v_q_m := case when coalesce((v_stats -> ('xs|' || n.stage_key) ->> 'n')::int, 0) >= 5
                          then greatest(0, (v_stats -> ('xs|' || n.stage_key) ->> 'med')::numeric - v_waited) else 0 end;
            v_q_8 := case when coalesce((v_stats -> ('xs|' || n.stage_key) ->> 'n')::int, 0) >= 5
                          then greatest(0, (v_stats -> ('xs|' || n.stage_key) ->> 'p80')::numeric - v_waited) else 0 end;
          end if;
          v_end_m := greatest(v_pred_m, v_q_m) + v_rem_m;
          v_end_8 := greatest(v_pred_8, v_q_8) + v_rem_8;
          v_src := e.source;
        end if;
      else
        foreach p in array n.people loop
          select * into e from public.ready_expected(v_stats, v_usual, n.stage_key, n.kind, n.item_count, p);
          continue when e.med is null;
          v_rem_m := public.ready_left(e.med, e.source, n.started_at, n.became, v_now, v_hours, v_tz);
          v_rem_8 := public.ready_left(e.p80, e.source, n.started_at, n.became, v_now, v_hours, v_tz);
          if e.source = 'lead' then
            v_q_m := 0; v_q_8 := 0;
          else
            select coalesce(sum((qq ->> 'm')::numeric), 0), coalesce(sum((qq ->> 'e')::numeric), 0)
              into v_q_m, v_q_8
              from jsonb_array_elements(v_queue) qq
             where qq ->> 'p' = p::text and qq ->> 'job' <> j.id::text
               and (not n.is_now
                    or (qq ->> 'b')::timestamptz < n.became
                    or ((qq ->> 'b')::timestamptz = n.became and qq ->> 'due' is not null
                        and (j.valmis_aeg is null or (qq ->> 'due')::timestamptz < j.valmis_aeg)));
          end if;
          v_try_m := greatest(v_pred_m, v_q_m) + v_rem_m;
          v_try_8 := greatest(v_pred_8, v_q_8) + v_rem_8;
          if v_end_m is null or v_try_m < v_end_m then
            v_end_m := v_try_m;
            v_src := e.source;
          end if;
          if v_end_8 is null or v_try_8 < v_end_8 then
            v_end_8 := v_try_8;
          end if;
        end loop;
      end if;

      -- No history and no "usually takes", but a due date: the time the plan gives it, less what it has had.
      -- Overdue, that is nothing left: it ends now at the earliest, never before (header, section 6).
      if v_end_m is null and n.due_at is not null then
        v_plan := coalesce(public.lab_seconds(coalesce(n.prev_due, j.created_at), n.due_at, v_hours, v_tz), 0);
        v_rem_m := greatest(0, v_plan - case when n.is_now then coalesce(public.lab_seconds(n.became, v_now, v_hours, v_tz), 0) else 0 end);
        v_end_m := v_pred_m + v_rem_m;
        v_end_8 := v_pred_8 + v_rem_m;
        v_src := 'due';
      end if;

      if v_end_m is null then
        c_unknown := c_unknown + 1;
        v_end_m := v_pred_m; v_end_8 := v_pred_8;
      elsif v_src = 'work' then
        c_work := c_work + 1;
      elsif v_src = 'lead' then
        c_lead := c_lead + 1;
      elsif v_src = 'due' then
        c_due := c_due + 1;
      else
        c_usual := c_usual + 1;
      end if;
      v_walk := v_walk || jsonb_build_array(jsonb_build_object('i', to_jsonb(n.work_item_ids), 'm', v_end_m, 'e', v_end_8));
      v_ready_m := greatest(v_ready_m, v_end_m);
      v_ready_8 := greatest(v_ready_8, v_end_8);
    end loop;

    job_id := j.id;
    due_at := j.valmis_aeg;
    open_steps := c_open;
    from_work := c_work;
    from_lead := c_lead;
    from_usual := c_usual;
    unknown_steps := c_unknown;
    calendar_hours := v_hours is null;
    from_due := c_due;
    overdue_steps := c_over;
    if c_open = 0 or c_unknown > 0 then
      estimate_at := null;
      latest_at := null;
    else
      estimate_at := public.lab_add_seconds(v_now, round(v_ready_m), v_hours, v_tz);
      latest_at := greatest(estimate_at, public.lab_add_seconds(v_now, round(v_ready_8), v_hours, v_tz));
    end if;
    return next;
  end loop;
end;
$$;
revoke execute on function public.ready_estimates(uuid[]) from public, anon;
grant execute on function public.ready_estimates(uuid[]) to authenticated;

/** The job page: one job's estimate (ready_estimates' rules). */
create or replace function public.job_ready_estimate(p_job uuid)
returns table (job_id uuid, estimate_at timestamptz, latest_at timestamptz, due_at timestamptz,
               open_steps int, from_work int, from_lead int, from_usual int, unknown_steps int,
               calendar_hours boolean, from_due int, overdue_steps int)
language sql
stable
set search_path = public
as $$
  select * from public.ready_estimates(array[p_job])
$$;
revoke execute on function public.job_ready_estimate(uuid) from public, anon;
grant execute on function public.job_ready_estimate(uuid) to authenticated;

-- -- Who may run what ------------------------------------------------------------------
do $$
declare f text;
begin
  foreach f in array array[
    'public.job_stage_due_keep()', 'public.step_due_parse(jsonb)',
    'public.lab_sub_seconds(timestamptz, numeric, jsonb, text)', 'public.jobs_shift_step_dues()',
    'public.step_due_reminders()'
  ] loop
    execute format('revoke execute on function %s from public, anon, authenticated', f);
  end loop;
end $$;

-- -- Every 15 minutes: the overdue steps (pg_cron, where the project has it) ------------
do $$
begin
  if exists (select 1 from pg_namespace where nspname = 'cron') then
    execute $c$select cron.unschedule('wivo-step-due-reminders') where exists (select 1 from cron.job where jobname = 'wivo-step-due-reminders')$c$;
    execute $c$select cron.schedule('wivo-step-due-reminders', '4,19,34,49 * * * *', 'select public.step_due_reminders();')$c$;
  end if;
end $$;

select public.lock_anon_functions();

-- -- Verify (read only) ------------------------------------------------------------------
-- sql/maintenance/check-step-due-dates.sql