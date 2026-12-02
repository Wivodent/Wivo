-- ============================================================================
-- Wivo - migration 185: step durations (Reports -> Step times) and the lab's
-- working hours
-- Run this ON ITS OWN, in a separate query, AFTER 184.
-- Then, as a SEPARATE query:  notify pgrst, 'reload schema';
-- ============================================================================
--
-- docs/PLAN-STATS.md part 1 (build order 1 and 2). How long each step takes
-- in this lab, worked out from the step rows the flow already keeps
-- (job_stage, sql/122, 155, 159, 162). No new table: every number is
-- computed when it is asked for.
--
-- 1. THE LAB'S WORKING HOURS (Settings -> Calendar & mode, a clinic setting, no new
--    table): clinic_settings.calendar -> 'labHours'
--      { "days": [1,2,3,4,5], "start": "08:00", "end": "17:00" }
--    days are ISO weekdays (1 = Monday ... 7 = Sunday), the hours in the
--    clinic's own time (clinic_timezone, sql/151). Absent or not valid:
--    CALENDAR HOURS (every hour of every day counts), and the screen says so.
--    And the fallback "usually takes" per step, in working hours:
--      clinic_settings.calendar -> 'stepHours'  { "<stage_key>": 3.5, ... }
--    An older build that writes `calendar` (Settings -> Calendar) sends the
--    column without these two keys; clinic_settings_keep_step_times keeps
--    them as they were (a key sent, even as null, is taken as sent).
--      lab_hours_valid(jsonb), lab_hours_of(org), lab_day_seconds(jsonb)
--      lab_seconds(from, to, hours, tz)    the working seconds between two
--                                          moments (calendar seconds without
--                                          working hours)
--      lab_add_seconds(from, secs, hours, tz)  the moment that many working
--                                          seconds after `from` (part 2)
--
-- 2. THE DEFINITIONS (docs/PLAN-STATS.md "Definitions"), per DONE node:
--    - counted only with a real Mark done: done_by set (the steps sql/162
--      marked done in bulk have none) and not skipped; the job not deleted.
--    - became now: the latest done_at of the nodes before it on its items'
--      paths (sql/159's rule: earlier by position, sharing an item, null
--      items sharing every item; skipped nodes left out), not before the
--      node itself was made; the job's creation for the first node. Unknown
--      (no wait or lead time) when a node before it has no real Mark done.
--    - UNDONE AND REDONE (sql/162 Undo done keeps started_at): the undone
--      attempt is dropped. The node became now again at its last undo
--      (audit 'stage_edit', change 'undone'), and its start is the last
--      Start pressed after that undo (audit 'stage_start'); none: no work
--      time for the redo.
--    - work time = start -> done; wait time = became now -> start (-> done
--      when never started); lead time = became now -> done. In the lab's
--      working hours, else calendar hours.
--    - COMBINED NODES (one node for several items): one row, counted once,
--      with its kind (the work types of its items, "Crown + Veneer"), its
--      item count and its teeth, so two crowns designed together are not
--      compared with one crown.
--    - OUTLIERS, per measure: longer than 10 working days (10 x the day's
--      working hours; 10 x 24 h in calendar hours), or, in a group of the
--      same step, kind and item count with at least 20 values, above its
--      95th percentile. Kept, marked, left out of the typical values by the
--      screen and listed separately. (The 20: below it the 95th percentile
--      would mark the longest value of every small group.)
--
-- 3. step_durations(p_from date, p_to date)   stable; one row per done node
--    whose done_at falls in the period (the clinic's days, both included;
--    null from = from the start, null to = today), with its hours and
--    outlier marks. waiting_steps(): the steps that are current now, the
--    longest waiting first (Reports "Waiting longest now").
--    WHO (docs/ROADMAP-2.5.md ST1, decision 2 of the plan, conservative
--    default until Kevin decides): stats.read, owners and organisation admins
--    always (has_perm_or_admin). Who did a step (person, a step's people)
--    and which job it was are given ONLY to owners and admins; anyone else
--    with stats.read gets the lab's numbers with those left out, and a
--    member sees no numbers of their own. A patient-role login, a
--    password-only session, another clinic or a partner organisation:
--    nothing (every row is the caller's own clinic's).
--
-- 4. export_kinds() + 'step_durations': Reports' CSV goes through
--    audit_export like every export (sql/106).
--
-- OLD BUILDS never call these; the trigger keeps what they would drop.
-- Wivo is not a medical device: these are the lab's own durations and
-- dates, never about a patient or a treatment.
--
-- New functions: lock_anon_functions(). No new table. ASCII only.
-- Tests: sql/test/stepDurations.test.ts. Read-only check:
-- sql/maintenance/check-step-durations.sql.
-- ============================================================================

set lock_timeout = '10s';

-- -- 1. Working hours -------------------------------------------------------------

/** Is this a usable working-hours setting: days 1-7, "HH:MM" start before end? */
create or replace function public.lab_hours_valid(p jsonb)
returns boolean
language plpgsql
immutable
set search_path = public
as $$
declare
  d jsonb;
begin
  if p is null or jsonb_typeof(p) <> 'object' or jsonb_typeof(p -> 'days') is distinct from 'array' then
    return false;
  end if;
  if jsonb_array_length(p -> 'days') not between 1 and 7 then
    return false;
  end if;
  for d in select * from jsonb_array_elements(p -> 'days') loop
    if jsonb_typeof(d) <> 'number' or d::text !~ '^[1-7]$' then
      return false;
    end if;
  end loop;
  if coalesce(p ->> 'start', '') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
     or coalesce(p ->> 'end', '') !~ '^(([01][0-9]|2[0-3]):[0-5][0-9]|24:00)$' then
    return false;
  end if;
  return (p ->> 'start')::time < (p ->> 'end')::time;
end;
$$;

/** The clinic's working hours when set and usable, else null (calendar hours). */
create or replace function public.lab_hours_of(p_org uuid)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select case when public.lab_hours_valid(cs.calendar -> 'labHours') then cs.calendar -> 'labHours' end
    from public.clinic_settings cs
   where cs.clinic_id = p_org
$$;

/** The seconds of one working day (24 h in calendar hours). */
create or replace function public.lab_day_seconds(p_hours jsonb)
returns numeric
language plpgsql
immutable
set search_path = public
as $$
begin
  if not public.lab_hours_valid(p_hours) then
    return 86400;
  end if;
  return extract(epoch from ((p_hours ->> 'end')::time - (p_hours ->> 'start')::time))::numeric;
end;
$$;

/**
 * The working seconds from p_from to p_to: on the working days, between start
 * and end, in the clinic's time. Without working hours, every second.
 * 0 when p_to is not after p_from; null when either is null.
 */
create or replace function public.lab_seconds(p_from timestamptz, p_to timestamptz, p_hours jsonb, p_tz text)
returns numeric
language plpgsql
stable
set search_path = public
as $$
declare
  v_start time;
  v_end   time;
  v_days  int[];
begin
  if p_from is null or p_to is null then
    return null;
  end if;
  if p_to <= p_from then
    return 0;
  end if;
  if not public.lab_hours_valid(p_hours) then
    return extract(epoch from (p_to - p_from))::numeric;
  end if;
  v_start := (p_hours ->> 'start')::time;
  v_end := (p_hours ->> 'end')::time;
  v_days := array(select (e)::int from jsonb_array_elements_text(p_hours -> 'days') e);
  return coalesce((
    select sum(greatest(0::numeric, extract(epoch from (
             least(p_to, (x.d + v_end) at time zone p_tz)
             - greatest(p_from, (x.d + v_start) at time zone p_tz)))::numeric))
      from (select g::date as d
              from generate_series((p_from at time zone p_tz)::date::timestamp, (p_to at time zone p_tz)::date::timestamp,
                                    interval '1 day') g) x
     where extract(isodow from x.d)::int = any (v_days)), 0);
end;
$$;

/**
 * The moment p_secs working seconds after p_from (calendar seconds without
 * working hours). 0 seconds: p_from itself. Null for null.
 */
create or replace function public.lab_add_seconds(p_from timestamptz, p_secs numeric, p_hours jsonb, p_tz text)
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
  if p_from is null or p_secs is null then
    return null;
  end if;
  if v_left = 0 then
    return p_from;
  end if;
  if not public.lab_hours_valid(p_hours) then
    return p_from + make_interval(secs => v_left::double precision);
  end if;
  v_start := (p_hours ->> 'start')::time;
  v_end := (p_hours ->> 'end')::time;
  v_days := array(select (e)::int from jsonb_array_elements_text(p_hours -> 'days') e);
  v_day := (p_from at time zone p_tz)::date;
  for i in 0 .. 3700 loop
    if extract(isodow from v_day)::int = any (v_days) then
      v_ws := (v_day + v_start) at time zone p_tz;
      v_we := (v_day + v_end) at time zone p_tz;
      v_cur := greatest(p_from, v_ws);
      if v_cur < v_we then
        v_avail := extract(epoch from (v_we - v_cur))::numeric;
        if v_left <= v_avail then
          return v_cur + make_interval(secs => v_left::double precision);
        end if;
        v_left := v_left - v_avail;
      end if;
    end if;
    v_day := v_day + 1;
  end loop;
  return null;
end;
$$;

/**
 * An older build writes `calendar` without the keys it does not know: the
 * working hours and the usual step times are kept as they were. A key that is
 * sent (null included) is taken as sent.
 */
create or replace function public.clinic_settings_keep_step_times()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if old.calendar is not null and jsonb_typeof(old.calendar) = 'object'
     and new.calendar is distinct from old.calendar then
    if jsonb_typeof(new.calendar) is distinct from 'object' then
      new.calendar := '{}'::jsonb;
    end if;
    if old.calendar ? 'labHours' and not (new.calendar ? 'labHours') then
      new.calendar := new.calendar || jsonb_build_object('labHours', old.calendar -> 'labHours');
    end if;
    if old.calendar ? 'stepHours' and not (new.calendar ? 'stepHours') then
      new.calendar := new.calendar || jsonb_build_object('stepHours', old.calendar -> 'stepHours');
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists clinic_settings_keep_step_times on public.clinic_settings;
create trigger clinic_settings_keep_step_times before update on public.clinic_settings
  for each row execute function public.clinic_settings_keep_step_times();

-- -- 2. One node's kind, and the done nodes with their durations ------------------

/** The work types of the items a node covers ("Crown + Veneer"), how many items, how many teeth. */
create or replace function public.node_items_kind(p_job uuid, p_items text[])
returns table (kind text, item_count int, teeth int)
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(string_agg(distinct nullif(btrim(i ->> 'too'), ''), ' + ' order by nullif(btrim(i ->> 'too'), '')), ''),
         count(*)::int,
         coalesce(sum(public.tooth_count(i ->> 'hambad')), 0)::int
    from public.job_items(p_job) i
   where p_items is null or coalesce(i ->> 'id', '') = any (p_items)
$$;

/** The last Undo done of a node at or before p_at (audit 'stage_edit', change 'undone'), or null. */
create or replace function public.node_last_undo(p_org uuid, p_job uuid, p_stage uuid, p_key text, p_at timestamptz)
returns timestamptz
language sql
stable
security definer
set search_path = public
as $$
  select max(a.at) from public.audit_log a
   where a.org_id = p_org and a.object = 'job:' || p_job and a.action = 'stage_edit'
     and a.detail ->> 'change' = 'undone' and a.at <= p_at
     and (a.detail ->> 'node' = p_stage::text or (a.detail ->> 'node' is null and a.detail ->> 'stage' = p_key))
$$;

/**
 * Every done node of the clinic whose done_at is in [p_from, p_to), with its
 * durations in seconds (header, section 2). Internal: step_durations and
 * ready_estimates read it after their own checks.
 */
create or replace function public.step_duration_rows(p_org uuid, p_from timestamptz, p_to timestamptz)
returns table (node_id uuid, job_id uuid, stage_key text, kind text, item_count int, teeth int,
               person uuid, done_at timestamptz, started boolean, redone boolean,
               work_s numeric, wait_s numeric, lead_s numeric)
language sql
stable
security definer
set search_path = public
as $$
  with cfg as (
    select public.lab_hours_of(p_org) as h, public.clinic_timezone(p_org) as tz
  ), n as (
    select s.id, s.job_id, s.stage_key, s.position, s.work_item_ids, s.started_at, s.done_at, s.done_by,
           s.created_at as node_made, j.created_at as job_made,
           public.node_last_undo(p_org, s.job_id, s.id, s.stage_key, s.done_at) as undone_at
      from public.job_stage s join public.jobs j on j.id = s.job_id
     where s.org_id = p_org and j.clinic_id = p_org and j.deleted_at is null
       and s.done_at >= p_from and s.done_at < p_to
       and s.done_by is not null and s.skipped_at is null
  ), t as (
    select n.*,
           case when n.undone_at is null then case when n.started_at <= n.done_at then n.started_at end
                else (select max(a.at) from public.audit_log a
                       where a.org_id = p_org and a.object = 'job:' || n.job_id and a.action = 'stage_start'
                         and a.at > n.undone_at and a.at <= n.done_at
                         and (a.detail ->> 'node' = n.id::text
                              or (a.detail ->> 'node' is null and a.detail ->> 'stage' = n.stage_key)))
           end as start_at,
           pr.prev_n, pr.prev_unknown, pr.prev_done
      from n
      cross join lateral (
        select count(*) as prev_n,
               coalesce(bool_or(p.done_at is null or p.done_by is null or p.done_at > n.done_at), false) as prev_unknown,
               max(p.done_at) as prev_done
          from public.job_stage p
         where p.job_id = n.job_id and p.id <> n.id and p.skipped_at is null
           and (p.position < n.position or (p.position = n.position and p.id < n.id))
           and (p.work_item_ids is null or n.work_item_ids is null or p.work_item_ids && n.work_item_ids)
      ) pr
  ), b as (
    select t.*,
           case when t.prev_unknown then null
                else greatest(case when t.prev_n = 0 then t.job_made else t.prev_done end, t.node_made, t.undone_at)
           end as became
      from t
  ), c as (
    select b.*, case when b.became <= b.done_at then b.became end as became_ok from b
  )
  select c.id, c.job_id, c.stage_key, k.kind, k.item_count, k.teeth,
         c.done_by, c.done_at, c.start_at is not null, c.undone_at is not null,
         public.lab_seconds(c.start_at, c.done_at, cfg.h, cfg.tz),
         public.lab_seconds(c.became_ok, coalesce(c.start_at, c.done_at), cfg.h, cfg.tz),
         public.lab_seconds(c.became_ok, c.done_at, cfg.h, cfg.tz)
    from c
    cross join cfg
    cross join lateral public.node_items_kind(c.job_id, c.work_item_ids) k
$$;

/** step_duration_rows with each measure's outlier mark (header, section 2). Internal. */
create or replace function public.step_duration_marked(p_org uuid, p_from timestamptz, p_to timestamptz)
returns table (node_id uuid, job_id uuid, stage_key text, kind text, item_count int, teeth int,
               person uuid, done_at timestamptz, started boolean, redone boolean,
               work_s numeric, wait_s numeric, lead_s numeric,
               work_outlier boolean, wait_outlier boolean, lead_outlier boolean)
language sql
stable
security definer
set search_path = public
as $$
  with r as (
    select * from public.step_duration_rows(p_org, p_from, p_to)
  ), lim as (
    select 10 * public.lab_day_seconds(public.lab_hours_of(p_org)) as cap
  ), g as (
    select r.stage_key, r.kind, r.item_count,
           count(r.work_s) as nw, percentile_cont(0.95) within group (order by r.work_s::float8) as pw,
           count(r.wait_s) as nx, percentile_cont(0.95) within group (order by r.wait_s::float8) as px,
           count(r.lead_s) as nl, percentile_cont(0.95) within group (order by r.lead_s::float8) as pl
      from r group by r.stage_key, r.kind, r.item_count
  )
  select r.node_id, r.job_id, r.stage_key, r.kind, r.item_count, r.teeth, r.person, r.done_at, r.started, r.redone,
         r.work_s, r.wait_s, r.lead_s,
         coalesce(r.work_s > lim.cap or (g.nw >= 20 and r.work_s::float8 > g.pw), false),
         coalesce(r.wait_s > lim.cap or (g.nx >= 20 and r.wait_s::float8 > g.px), false),
         coalesce(r.lead_s > lim.cap or (g.nl >= 20 and r.lead_s::float8 > g.pl), false)
    from r
    join g on g.stage_key = r.stage_key and g.kind = r.kind and g.item_count = r.item_count
    cross join lim
$$;

-- -- 3. What Reports reads --------------------------------------------------------

/** May the caller see step times: signed in with the second factor, not a patient login, stats.read or owner/admin. */
create or replace function public.may_see_step_times()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select auth.uid() is not null and public.my_org_id() is not null and public.has_mfa()
     and public.my_role() is distinct from 'patient' and public.has_perm_or_admin('stats.read')
$$;

/** Owner or organisation admin: who sees who did a step (header, section 3). */
create or replace function public.sees_step_people()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select auth.uid() is not null and public.my_role() is distinct from 'patient'
     and (public.my_role() = 'owner' or public.is_org_admin())
$$;

/**
 * Reports -> Step times: one row per done node in the period (the clinic's
 * days p_from .. p_to, both included; null from = from the start, null to =
 * today). Hours in the lab's working hours (calendar_hours = true: none set).
 * person, job_id and job_code only for owners and admins.
 */
create or replace function public.step_durations(p_from date default null, p_to date default null)
returns table (node_id uuid, job_id uuid, job_code text, stage_key text, kind text, item_count int, teeth int,
               person uuid, done_at timestamptz, started boolean, redone boolean,
               work_hours numeric, wait_hours numeric, lead_hours numeric,
               work_outlier boolean, wait_outlier boolean, lead_outlier boolean, calendar_hours boolean)
language plpgsql
stable
security definer
set search_path = public
as $$
#variable_conflict use_column
declare
  v_org   uuid := public.my_org_id();
  v_admin boolean;
  v_tz    text;
  v_from  timestamptz;
  v_to    timestamptz;
  v_cal   boolean;
begin
  if auth.uid() is null or v_org is null then
    raise exception 'Sign in first' using errcode = '42501';
  end if;
  if not public.has_mfa() then
    raise exception 'Sign in with your second factor first' using errcode = '42501', hint = 'mfa_required';
  end if;
  if not public.may_see_step_times() then
    raise exception 'No permission to see statistics' using errcode = '42501';
  end if;
  v_admin := public.sees_step_people();
  v_tz := public.clinic_timezone(v_org);
  v_from := (coalesce(p_from, date '2000-01-01')::timestamp) at time zone v_tz;
  v_to := ((coalesce(p_to, (now() at time zone v_tz)::date) + 1)::timestamp) at time zone v_tz;
  if v_from >= v_to then
    return;
  end if;
  v_cal := public.lab_hours_of(v_org) is null;
  return query
    select m.node_id,
           case when v_admin then m.job_id end,
           case when v_admin then j.job_code end,
           m.stage_key, m.kind, m.item_count, m.teeth,
           case when v_admin then m.person end,
           m.done_at, m.started, m.redone,
           round(m.work_s / 3600, 2), round(m.wait_s / 3600, 2), round(m.lead_s / 3600, 2),
           m.work_outlier, m.wait_outlier, m.lead_outlier, v_cal
      from public.step_duration_marked(v_org, v_from, v_to) m
      join public.jobs j on j.id = m.job_id
     order by m.done_at, m.node_id;
end;
$$;
revoke execute on function public.step_durations(date, date) from public, anon;
grant execute on function public.step_durations(date, date) to authenticated;

/**
 * The steps of the open work: not done, not skipped, and for a job made
 * before the flow its last step left out (at its last step the job is
 * finished, as the board shows it; readyToSend in shared/workflow/flow).
 */
create or replace function public.job_open_nodes(p_job uuid)
returns setof public.job_stage
language sql
stable
security definer
set search_path = public
as $$
  select s.* from public.job_stage s
   where s.job_id = p_job and s.skipped_at is null
     and not public.job_node_counts_done(s.id)
     and (public.job_is_flow(p_job)
          or s.id is distinct from (select l.id from public.job_stage l
                                     where l.job_id = p_job and l.skipped_at is null
                                     order by l.position desc, l.id desc limit 1))
$$;

/**
 * Has the job open work at all? A quick test before job_open_nodes, so the
 * clinic's finished jobs cost one index look each: a step neither done nor
 * skipped, and a job made before the flow not at its last step.
 */
create or replace function public.job_has_open_work(p_job uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.job_stage x where x.job_id = p_job and x.done_at is null and x.skipped_at is null)
     and (public.job_is_flow(p_job)
          or (select j.status from public.jobs j where j.id = p_job) is distinct from
             (select l.stage_key from public.job_stage l where l.job_id = p_job and l.skipped_at is null
               order by l.position desc, l.id desc limit 1))
$$;

/** When an open node became now (as step_duration_rows, without the unknowns). */
create or replace function public.node_became_now(p_stage uuid)
returns timestamptz
language sql
stable
security definer
set search_path = public
as $$
  select greatest(j.created_at, s.created_at,
                  (select max(p.done_at) from public.job_stage p
                    where p.job_id = s.job_id and p.id <> s.id and p.skipped_at is null
                      and (p.position < s.position or (p.position = s.position and p.id < s.id))
                      and (p.work_item_ids is null or s.work_item_ids is null or p.work_item_ids && s.work_item_ids)),
                  public.node_last_undo(s.org_id, s.job_id, s.id, s.stage_key, now()))
    from public.job_stage s join public.jobs j on j.id = s.job_id
   where s.id = p_stage
$$;

/**
 * Reports -> "Waiting longest now": the clinic's current steps, the longest
 * waiting first (at most 200). waiting_hours in the lab's working hours.
 * people only for owners and admins; job_id and job_code for them and for
 * whoever may open the job.
 */
create or replace function public.waiting_steps()
returns table (node_id uuid, job_id uuid, job_code text, stage_key text, kind text, item_count int,
               people uuid[], became_now timestamptz, waiting_hours numeric, started boolean, due_at timestamptz,
               calendar_hours boolean)
language plpgsql
stable
security definer
set search_path = public
as $$
#variable_conflict use_column
declare
  v_org   uuid := public.my_org_id();
  v_admin boolean;
  v_hours jsonb;
  v_tz    text;
begin
  if auth.uid() is null or v_org is null then
    raise exception 'Sign in first' using errcode = '42501';
  end if;
  if not public.has_mfa() then
    raise exception 'Sign in with your second factor first' using errcode = '42501', hint = 'mfa_required';
  end if;
  if not public.may_see_step_times() then
    raise exception 'No permission to see statistics' using errcode = '42501';
  end if;
  v_admin := public.sees_step_people();
  v_hours := public.lab_hours_of(v_org);
  v_tz := public.clinic_timezone(v_org);
  return query
    select w.id,
           case when v_admin or public.can_read_own_job(w.job_id) then w.job_id end,
           case when v_admin or public.can_read_own_job(w.job_id) then w.job_code end,
           w.stage_key, k.kind, k.item_count,
           case when v_admin then coalesce((select array_agg(p.profile_id order by p.profile_id)
                                              from public.job_stage_person p where p.job_stage_id = w.id), '{}') end,
           w.became,
           round(public.lab_seconds(w.became, now(), v_hours, v_tz) / 3600, 2),
           w.started_at is not null,
           w.valmis_aeg,
           v_hours is null
      from (select s.id, s.job_id, s.stage_key, s.work_item_ids, s.started_at, j.job_code, j.valmis_aeg,
                   public.node_became_now(s.id) as became
              from public.jobs j
              cross join lateral public.job_open_nodes(j.id) s
             where j.clinic_id = v_org and j.deleted_at is null and public.job_has_open_work(j.id)
               and s.org_id = v_org and public.job_node_is_now(s.id)) w
      cross join lateral public.node_items_kind(w.job_id, w.work_item_ids) k
     order by w.became, w.id
     limit 200;
end;
$$;
revoke execute on function public.waiting_steps() from public, anon;
grant execute on function public.waiting_steps() to authenticated;

-- Internal: only the functions above call them.
do $$
declare f text;
begin
  foreach f in array array[
    'public.lab_hours_of(uuid)', 'public.node_items_kind(uuid, text[])',
    'public.node_last_undo(uuid, uuid, uuid, text, timestamptz)',
    'public.step_duration_rows(uuid, timestamptz, timestamptz)',
    'public.step_duration_marked(uuid, timestamptz, timestamptz)',
    'public.job_open_nodes(uuid)', 'public.job_has_open_work(uuid)', 'public.node_became_now(uuid)'
  ] loop
    execute format('revoke execute on function %s from public, anon, authenticated', f);
  end loop;
end $$;

-- A done node is found by its clinic and its done time.
create index if not exists job_stage_org_done_idx on public.job_stage (org_id, done_at) where done_at is not null;

-- -- 4. The CSV export is audited (sql/106) -------------------------------------------

create or replace function public.export_kinds()
returns text[]
language sql
immutable
set search_path = public
as $$
  select array['audit_log', 'jobs', 'customers', 'invoices', 'patient_contacts',
               'payouts', 'payout_lines', 'revision_repricing',
               'pay_people', 'pay_lines', 'treatment_plan_pdf', 'step_durations']
$$;

select public.lock_anon_functions();

-- -- Verify (read only) ------------------------------------------------------------------
-- sql/maintenance/check-step-durations.sql
