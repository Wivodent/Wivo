-- ============================================================================
-- Wivo - migration 212: a job's step has one doer; several are possible doers
-- Run AFTER sql/211. Then, as a SEPARATE query:  notify pgrst, 'reload schema';
-- ============================================================================
--
-- Kevin, 2026-12-11 (2.5.0, B2): a template step may list several POSSIBLE
-- people, but a job's step has exactly one doer. Several people are never put
-- on a step by default: step pay splits a step equally among its people
-- (sql/155), so one person's work would be paid half to someone else.
--
-- WHAT CHANGES
--   job_stage.possible_people uuid[]  who may do the step; null: everyone
--       who may work on jobs.
--   flow_node_candidates(org, node)   a flow node's "candidates" list, checked
--       (members of the clinic only), as create_job's flow sends it from 2.5.0.
--   on_job_created_stages (sql/159)   a new job's step gets one doer at most:
--       the template's or the flow's person when there is one; when there are
--       several (a template, the clinic's defaults, or an older app sending
--       several), they are the step's possible doers and it has no doer.
--   trigger job_stage_person_one_doer  a second person is never added to a
--       step that has one, on every path (set_job_node_people, save_job_flow,
--       set_job_stage_people ...): refused with WV004. Steps that already
--       have several people keep them until they are changed.
--
-- New column on job_stage (its RLS covers it). Tests: sql/test/oneDoer.test.ts.
-- ============================================================================

set lock_timeout = '10s';

alter table public.job_stage add column if not exists possible_people uuid[];

/** A flow node's possible doers ("candidates"), checked: members of the clinic, each once, sorted. */
create or replace function public.flow_node_candidates(p_org uuid, p_node jsonb)
returns uuid[]
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  x      jsonb;
  v_out  uuid[] := '{}';
begin
  if p_node is null or coalesce(p_node -> 'candidates', 'null'::jsonb) = 'null'::jsonb then
    return '{}';
  end if;
  if jsonb_typeof(p_node -> 'candidates') <> 'array' then
    raise exception 'A step''s possible people are a list' using errcode = '22023';
  end if;
  for x in select * from jsonb_array_elements(p_node -> 'candidates') loop
    if jsonb_typeof(x) <> 'string' or public.as_uuid(x #>> '{}') is null then
      raise exception 'A person on a step is not valid' using errcode = '22023';
    end if;
    if not public.is_clinic_member(p_org, public.as_uuid(x #>> '{}')) then
      raise exception 'Only members of the clinic can be put on a stage' using errcode = '42501';
    end if;
    if not (public.as_uuid(x #>> '{}') = any(v_out)) then
      v_out := v_out || public.as_uuid(x #>> '{}');
    end if;
  end loop;
  return (select coalesce(array_agg(y order by y), '{}') from unnest(v_out) y);
end;
$$;
revoke execute on function public.flow_node_candidates(uuid, jsonb) from public, anon, authenticated;

/**
 * sql/159's insert trigger, with one doer per step (sql/212). The rest as
 * sql/159 wrote it.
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
  v_doers    uuid[];
  v_cands    uuid[];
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
    -- The case flow (sec. 13.4): the nodes as sent, each covering its items.
    v_items := array(select e ->> 'id'
                       from jsonb_array_elements(case when jsonb_typeof(new.work_items) = 'array'
                                                      then new.work_items else '[]'::jsonb end) e
                      where jsonb_typeof(e) = 'object' and coalesce(e ->> 'id', '') <> '');
    for r in select * from public.flow_nodes_parsed(new.clinic_id, v_items, v_flow) loop
      if r.n_items is null then
        raise exception 'A step covers at least one item' using errcode = '22023';
      end if;
      -- One doer at most (sql/212): several people sent for a step are its possible doers.
      v_cands := public.flow_node_candidates(new.clinic_id, v_flow -> r.n_ord);
      v_doers := r.n_people;
      if cardinality(v_doers) > 1 then
        v_cands := v_cands || v_doers;
        v_doers := '{}';
      end if;
      select coalesce(array_agg(distinct x order by x), '{}') into v_cands from unnest(v_cands) x;
      insert into public.job_stage (org_id, job_id, stage_key, position, task, work_item_ids, skipped_at, possible_people)
      values (new.clinic_id, new.id, r.n_key, r.n_ord, public.template_stage_task(new.id, r.n_key),
              r.n_items, case when r.n_skipped then now() end, nullif(v_cands, '{}'))
      returning id into v_stage;
      insert into public.job_stage_person (job_stage_id, profile_id, org_id, added_by)
      select v_stage, x, new.clinic_id, auth.uid() from unnest(v_doers) x;
    end loop;
  else
    for r in select * from public.job_stage_plan(new.clinic_id, v_template, new.impression_type, new.implant_count,
                                                 new.production_method, new.printed_model,
                                                 coalesce(v_switches, '{}'::jsonb), new.ordered_by) loop
      -- The template's people: the doer when there is one, else possible doers (sql/212).
      v_doers := coalesce(r.people, '{}');
      v_cands := '{}';
      if cardinality(v_doers) > 1 then
        select coalesce(array_agg(distinct x order by x), '{}') into v_cands from unnest(v_doers) x;
        v_doers := '{}';
      end if;
      insert into public.job_stage (org_id, job_id, stage_key, position, task, possible_people)
      values (new.clinic_id, new.id, r.stage_key, r.position, r.task, nullif(v_cands, '{}'))
      returning id into v_stage;
      insert into public.job_stage_person (job_stage_id, profile_id, org_id, added_by)
      select v_stage, x, new.clinic_id, auth.uid() from unnest(v_doers) x;
    end loop;
  end if;

  -- The job's stage must be one of its stages (as the backfill, sql/122).
  if coalesce(btrim(new.status), '') <> '' and not exists (
       select 1 from public.job_stage where job_id = new.id and stage_key = new.status) then
    insert into public.job_stage (org_id, job_id, stage_key, position)
    values (new.clinic_id, new.id, new.status,
            coalesce((select max(position) + 1 from public.job_stage where job_id = new.id), 0));
  end if;

  -- "New job, you are on stage X" (sec. 3.1): the bell only, once per person,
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

/** One doer per step: a second person is refused (WV004). */
create or replace function public.job_stage_person_one_doer()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if exists (select 1 from public.job_stage_person p
              where p.job_stage_id = new.job_stage_id and p.profile_id <> new.profile_id) then
    raise exception 'A step has one doer' using errcode = 'WV004';
  end if;
  return new;
end;
$$;
revoke execute on function public.job_stage_person_one_doer() from public, anon, authenticated;

drop trigger if exists job_stage_person_one_doer on public.job_stage_person;
create trigger job_stage_person_one_doer before insert on public.job_stage_person
  for each row execute function public.job_stage_person_one_doer();

select public.lock_anon_functions();

-- --- Verify (read only): sql/maintenance/check-one-doer.sql -----------------
-- Afterwards, in SQL Editor on its own: notify pgrst, 'reload schema';
