-- ============================================================================
-- Wivo - migration 186: the ready-date estimate
-- Run this ON ITS OWN, in a separate query, AFTER 185.
-- Then, as a SEPARATE query:  notify pgrst, 'reload schema';
-- ============================================================================
--
-- docs/PLAN-STATS.md part 2 (build order 3 and 4). When a job will probably
-- be ready, from how long its remaining steps usually take in this lab and
-- how much work already waits for each step's people. Shown NEXT TO the due
-- date, never in its place: the due date stays what the clinic promised.
-- Computed when it is asked for; NOTHING IS STORED, so no estimate goes
-- stale. Dates only: Wivo is not a medical device, and nothing here is about
-- a patient or a treatment.
--
-- ready_estimates(p_jobs uuid[])   stable; one row per job of the caller's
--     clinic (others are left out), at most 500 at once (the board).
-- job_ready_estimate(p_job uuid)   the same for one job (the job page).
--
-- HOW (the plan's four points):
--   1. The job's OPEN NODES: not done, not skipped, on each item's path
--      (job_open_nodes, sql/185; a job made before the flow is ready at its
--      last step, as the board shows it).
--   2. Each open node's EXPECTED TIME, the first of:
--        a. the median work time of the same step, kind and item count done
--           by that person (at least 5 such nodes),
--        b. the same by anyone in the lab (at least 5),
--        c. the lab's median LEAD time for it (at least 5; where nobody
--           presses Start): it holds the waiting too, so no queue is added,
--        d. the clinic's "usually takes" for the step (Settings, sql/185
--           calendar.stepHours, working hours),
--        e. none: the node is unknown, and the job gets NO date (the screen
--           says "Not enough history yet").
--      History: the last 180 days of step_durations' rows (sql/185), the
--      outliers left out. A started node counts only what is left of it.
--   3. THE QUEUE in front of it: the person's other current nodes (on other
--      jobs) that became now earlier (then by the earlier due date); for a
--      node not yet current, all of that person's current nodes. Several
--      people: the one who would finish first. Nobody yet: the lab's median
--      wait for the step instead of a queue.
--   4. The walk: a node starts when the open nodes before it on its items'
--      paths are done and its queue is done, and ends after its expected
--      time. Ready when the last open node ends. In working hours from now,
--      turned into a moment with lab_add_seconds (sql/185).
--   The range: the same walk with the 80th percentiles (latest_at).
--   The counts say what the date rests on: from_work (measured from Start),
--   from_lead (no Start: lead time), from_usual (Settings), unknown_steps.
--
-- WHO (the plan's decision 3, conservative default until Kevin decides):
--   owners and organisation admins only. Everyone else is refused (42501),
--   a partner organisation and the client never see it (it is never in a
--   partner's or the Network's view, nor in a notice or an e-mail).
--
-- OLD BUILDS never call these. No new table, no data change.
-- New functions: lock_anon_functions(). ASCII only.
-- Tests: sql/test/readyEstimate.test.ts. Read-only check:
-- sql/maintenance/check-ready-estimate.sql.
-- ============================================================================

set lock_timeout = '10s';

/**
 * One node's expected seconds (median, 80th percentile) and where they came
 * from: 'work' (a, b), 'lead' (c), 'usual' (d), or null (unknown). Pure:
 * p_stats is the history ready_estimates builds, p_usual calendar.stepHours.
 */
create or replace function public.ready_expected(p_stats jsonb, p_usual jsonb, p_stage text, p_kind text,
                                                 p_count int, p_person uuid)
returns table (med numeric, p80 numeric, source text)
language plpgsql
immutable
set search_path = public
as $$
declare
  k text := p_stage || '|' || coalesce(p_kind, '') || '|' || coalesce(p_count, 0);
  v jsonb;
  u jsonb;
begin
  if p_person is not null then
    v := p_stats -> ('wp|' || k || '|' || p_person::text);
    if coalesce((v ->> 'n')::int, 0) >= 5 then
      med := (v ->> 'med')::numeric; p80 := (v ->> 'p80')::numeric; source := 'work';
      return next; return;
    end if;
  end if;
  v := p_stats -> ('wl|' || k);
  if coalesce((v ->> 'n')::int, 0) >= 5 then
    med := (v ->> 'med')::numeric; p80 := (v ->> 'p80')::numeric; source := 'work';
    return next; return;
  end if;
  v := p_stats -> ('ll|' || k);
  if coalesce((v ->> 'n')::int, 0) >= 5 then
    med := (v ->> 'med')::numeric; p80 := (v ->> 'p80')::numeric; source := 'lead';
    return next; return;
  end if;
  u := p_usual -> p_stage;
  if jsonb_typeof(u) = 'number' and (u::text)::numeric > 0 and (u::text)::numeric <= 1000 then
    med := round((u::text)::numeric * 3600); p80 := med; source := 'usual';
    return next; return;
  end if;
  med := null; p80 := null; source := null;
  return next;
end;
$$;

/** What is left of a node's expected time: a started node counts the working time it has had. */
create or replace function public.ready_left(p_secs numeric, p_source text, p_started timestamptz, p_became timestamptz,
                                             p_now timestamptz, p_hours jsonb, p_tz text)
returns numeric
language sql
stable
set search_path = public
as $$
  select case
    when p_secs is null then null
    when p_source = 'work' and p_started is not null
      then greatest(0, p_secs - coalesce(public.lab_seconds(p_started, p_now, p_hours, p_tz), 0))
    when p_source = 'lead' and p_became is not null
      then greatest(0, p_secs - coalesce(public.lab_seconds(p_became, p_now, p_hours, p_tz), 0))
    else p_secs end
$$;

/** The ready-date estimate of these jobs (header). Owners and admins only. */
create or replace function public.ready_estimates(p_jobs uuid[])
returns table (job_id uuid, estimate_at timestamptz, latest_at timestamptz, due_at timestamptz,
               open_steps int, from_work int, from_lead int, from_usual int, unknown_steps int,
               calendar_hours boolean)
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
  c_open    int;
  c_work    int;
  c_lead    int;
  c_usual   int;
  c_unknown int;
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

  -- The lab's history: the last 180 days, the outliers left out (step 2).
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

  -- Every current node of the clinic with a person on it: the queues (step 3).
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

  for j in select jb.id, jb.valmis_aeg from public.jobs jb
            where jb.id = any (p_jobs) and jb.clinic_id = v_org and jb.deleted_at is null
            order by jb.id loop
    v_walk := '[]'::jsonb;
    v_ready_m := 0; v_ready_8 := 0;
    c_open := 0; c_work := 0; c_lead := 0; c_usual := 0; c_unknown := 0;

    for n in select o.id, o.stage_key, o.work_item_ids, o.started_at,
                    public.job_node_is_now(o.id) as is_now, public.node_became_now(o.id) as became,
                    k.kind, k.item_count,
                    array(select jp.profile_id from public.job_stage_person jp
                           where jp.job_stage_id = o.id order by jp.profile_id) as people
               from public.job_open_nodes(j.id) o
               cross join lateral public.node_items_kind(j.id, o.work_item_ids) k
              order by o.position, o.id loop
      c_open := c_open + 1;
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

      if v_end_m is null then
        c_unknown := c_unknown + 1;
        v_end_m := v_pred_m; v_end_8 := v_pred_8;
      elsif v_src = 'work' then
        c_work := c_work + 1;
      elsif v_src = 'lead' then
        c_lead := c_lead + 1;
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
               calendar_hours boolean)
language sql
stable
set search_path = public
as $$
  select * from public.ready_estimates(array[p_job])
$$;
revoke execute on function public.job_ready_estimate(uuid) from public, anon;
grant execute on function public.job_ready_estimate(uuid) to authenticated;

-- Internal helpers.
revoke execute on function public.ready_expected(jsonb, jsonb, text, text, int, uuid) from public, anon, authenticated;
revoke execute on function public.ready_left(numeric, text, timestamptz, timestamptz, timestamptz, jsonb, text) from public, anon, authenticated;

select public.lock_anon_functions();

-- -- Verify (read only) ------------------------------------------------------------------
-- sql/maintenance/check-ready-estimate.sql
