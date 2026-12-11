-- ============================================================================
-- Wivo - migration 211: a remake pays its redone steps by "pay again on redo"
-- Run AFTER sql/210. Then, as a SEPARATE query:  notify pgrst, 'reload schema';
-- ============================================================================
--
-- Kevin, 2026-12-11 (2.5.0, A4): a remake starts again from a step of the job
-- and redoes every step from there (its from_step and redo_steps, stored on
-- the remake in jobs.revisions by the app since 2.5.0). The pay for a redone
-- step follows the step's own "pay again on redo" setting (step_pay_setting,
-- sql/155), as a step marked done a second time already does.
--
-- WHEN A REDONE STEP PAYS
--   The remake's status moves forward past the step (its status is a stage
--   key; forward is by the clinic's stage order): from its old status up to,
--   not including, its new one; reaching the done stage passes every step it
--   redoes from its old status on. A step pays once per remake: moving the
--   remake back and forward again pays nothing new. And only when all hold:
--     - the step is in the remake's redo_steps;
--     - the job's step with that key pays by step (job_stage.step_pay, the
--       first such step that is not switched off, by position);
--     - the clinic's "pay again on redo" is on for that step;
--     - the remake is not marked "not paid" (taspidev false: the lab's fault,
--       which already skips its pay by the old rules);
--     - the job is not on the old rules (job_old_rule_pay, sql/209);
--     - the job is not deleted.
--   Who: the step's doer (stage_pay_people, sql/208: its people, else who
--   started it, else who marked it done), split equally as a step's pay is.
--   How much: each person's step rate (step_rate_for) for the remake's own
--   items (its work items; else its teeth with the job's work type; else the
--   job's items on that step), times the remake's own rush.
--   The line: job_step_pay on the job's step, the next round, earned today
--   (Riga), detail.revision = the remake's id, detail.redo = true.
--
-- WHAT CHANGES
--   revision_step_pay_amount(...)  one person's amount for a remake's items.
--   make_revision_step_pay(job, rev, from, to)  the lines of one move.
--   trigger jobs_revision_step_pay  after a change of jobs.revisions.
-- A remake from before 2.5.0 has no redo_steps: nothing changes for it.
--
-- No table, column or policy. Tests: sql/test/revisionStepPay.test.ts.
-- ============================================================================

set lock_timeout = '10s';

/**
 * What one step pays one person for a list of items (a remake's), before the
 * split and the rush: per item that person's rate times its teeth, implants
 * or 1; a per-job rate once (the highest). step_pay_amount (sql/155) over
 * the remake's items instead of the job's.
 */
create or replace function public.revision_step_pay_amount(p_org uuid, p_stage text, p_items jsonb, p_profile uuid)
returns table (unit text, qty numeric, rate numeric, amount numeric, detail jsonb)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  it       jsonb;
  r        record;
  v_q      numeric;
  v_items  jsonb := '[]'::jsonb;
  v_units  text[] := '{}';
  v_rates  numeric[] := '{}';
  v_sum    numeric := 0;
  v_qty    numeric := 0;
  v_job    numeric := null;
begin
  for it in select * from jsonb_array_elements(case when jsonb_typeof(p_items) = 'array' then p_items else '[]'::jsonb end) loop
    select * into r from public.step_rate_for(p_org, p_stage, it->>'too', p_profile);
    if r.unit is null then continue; end if;
    v_q := case r.unit
             when 'tooth'   then public.tooth_count(it->>'hambad')
             when 'implant' then public.tooth_count(it->>'implantaadid')
             else 1 end;
    v_items := v_items || jsonb_build_object(
      'id', it->>'id', 'too', it->>'too', 'teeth', public.tooth_count(it->>'hambad'),
      'unit', r.unit, 'rate', r.amount, 'qty', v_q, 'source', r.source);
    if r.unit = 'job' then
      v_job := greatest(coalesce(v_job, 0), r.amount);
    elsif v_q > 0 then
      v_sum := v_sum + v_q * r.amount;
      v_qty := v_qty + v_q;
      v_units := v_units || r.unit;
      v_rates := v_rates || r.amount;
    end if;
  end loop;

  if v_job is not null then
    v_units := v_units || 'job'::text;
    v_rates := v_rates || v_job;
    v_sum := v_sum + v_job;
  end if;
  if v_sum <= 0 then return; end if;

  if (select count(distinct u) from unnest(v_units) u) = 1 then
    unit := v_units[1];
    qty := case when v_units[1] = 'job' then 1 else v_qty end;
    rate := case when (select count(distinct x) from unnest(v_rates) x) = 1 then v_rates[1]
                 else round(v_sum / nullif(qty, 0), 2) end;
  else
    unit := 'mixed';
    qty := 1;
    rate := round(v_sum, 2);
  end if;
  amount := round(v_sum, 2);
  detail := jsonb_build_object('items', v_items);
  return next;
end;
$$;
revoke execute on function public.revision_step_pay_amount(uuid, text, jsonb, uuid) from public, anon, authenticated;

/**
 * The pay lines of one move of a remake, from status p_from to p_to (stage
 * keys). Returns how many lines were made. See the header for the rules.
 */
create or replace function public.make_revision_step_pay(p_job uuid, p_rev jsonb, p_from text, p_to text)
returns int
language plpgsql
security definer
set search_path = public
as $$
declare
  j        public.jobs;
  v_order  text[];
  v_done   text;
  v_from   int;
  v_to     int;
  v_rev    text;
  v_items  jsonb;
  k        text;
  s        public.job_stage;
  v_redo   boolean;
  v_people uuid[];
  v_n      int;
  v_i      int;
  v_p      uuid;
  v_round  int;
  a        record;
  v_rush   numeric;
  v_cents  bigint;
  v_part   bigint;
  v_made   int := 0;
begin
  v_rev := nullif(p_rev->>'id', '');
  if v_rev is null or p_from is null or p_to is null or p_from = p_to then return 0; end if;
  if jsonb_typeof(p_rev->'redo_steps') <> 'array' or jsonb_array_length(p_rev->'redo_steps') = 0 then return 0; end if;
  if (p_rev->>'taspidev') = 'false' then return 0; end if;
  select * into j from public.jobs where id = p_job;
  if j.id is null or j.deleted_at is not null then return 0; end if;
  if public.job_old_rule_pay(j.id) then return 0; end if;

  v_order := public.stage_order(j.clinic_id);
  v_done := v_order[array_length(v_order, 1)];
  v_from := array_position(v_order, p_from);
  v_to := array_position(v_order, p_to);
  if v_from is null or v_to is null or v_to <= v_from then return 0; end if;

  -- The remake's own items; else its teeth as the job's work; else none (the job's items on the step).
  v_items := case
    when jsonb_typeof(p_rev->'work_items') = 'array' and jsonb_array_length(p_rev->'work_items') > 0 then p_rev->'work_items'
    when coalesce(btrim(p_rev->>'hambad'), '') <> '' then
      jsonb_build_array(jsonb_build_object('id', 'revision', 'too', coalesce(j.too, ''), 'hambad', p_rev->>'hambad'))
    else null end;

  for k in select x from jsonb_array_elements_text(p_rev->'redo_steps') x loop
    -- Passed by this move: from the old status up to the new one (all of them on reaching done).
    if array_position(v_order, k) is null
       or array_position(v_order, k) < v_from
       or (p_to <> v_done and array_position(v_order, k) >= v_to) then
      continue;
    end if;
    -- Once per remake and step.
    if exists (select 1 from public.job_step_pay l
                where l.job_id = j.id and l.stage_key = k and l.source = 'auto' and l.voided_at is null
                  and l.detail->>'revision' = v_rev) then
      continue;
    end if;
    select * into s from public.job_stage st
     where st.job_id = j.id and st.stage_key = k and st.skipped_at is null and st.step_pay
     order by st.position limit 1;
    if s.id is null then continue; end if;
    select ps.pay_on_redo into v_redo from public.step_pay_setting ps
     where ps.org_id = s.org_id and ps.stage_key = k;
    if not coalesce(v_redo, false) then continue; end if;

    v_people := public.stage_pay_people(s);
    v_n := coalesce(array_length(v_people, 1), 0);
    if v_n = 0 then continue; end if;
    select coalesce(max(round), 0) + 1 into v_round
      from public.job_step_pay where job_stage_id = s.id and source = 'auto' and voided_at is null;

    for v_i in 1 .. v_n loop
      v_p := v_people[v_i];
      if v_items is null then
        select * into a from public.step_pay_amount(s.id, v_p);
      else
        select * into a from public.revision_step_pay_amount(s.org_id, k, v_items, v_p);
      end if;
      if a.amount is null or a.amount <= 0 then continue; end if;
      v_rush := 1;
      if (p_rev->>'kiirtoo') = 'true' then
        select coalesce(pr.kiirtoo_kordaja, 1) into v_rush from public.profiles pr where pr.id = v_p;
        v_rush := coalesce(v_rush, 1);
      end if;
      v_cents := round(a.amount * v_rush * 100);
      v_part := v_cents / v_n + case when v_i <= (v_cents % v_n) then 1 else 0 end;
      if v_part <= 0 then continue; end if;
      insert into public.job_step_pay (
        org_id, job_id, job_stage_id, stage_key, profile_id, round, unit, qty, rate, amount, rush,
        detail, earned_on, source, created_by)
      values (
        s.org_id, j.id, s.id, k, v_p, v_round, a.unit,
        round(a.qty / v_n, 2), case when v_rush = 1 then a.rate else round(a.rate * v_rush, 2) end,
        v_part / 100.0, v_rush,
        a.detail || jsonb_build_object('job_code', j.job_code, 'people', v_n, 'revision', v_rev, 'redo', true),
        (now() at time zone 'Europe/Riga')::date, 'auto', auth.uid())
      on conflict do nothing;
      v_made := v_made + 1;
    end loop;
  end loop;
  return v_made;
end;
$$;
revoke execute on function public.make_revision_step_pay(uuid, jsonb, text, text) from public, anon, authenticated;

/** A change of a job's remakes: each remake whose status moved pays the steps it passed. */
create or replace function public.on_job_revisions_step_pay()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  r      jsonb;
  v_old  text;
begin
  if jsonb_typeof(to_jsonb(new.revisions)) <> 'array' then return null; end if;
  for r in select x from jsonb_array_elements(to_jsonb(new.revisions)) x loop
    if nullif(r->>'id', '') is null or jsonb_typeof(r->'redo_steps') <> 'array' then continue; end if;
    select o->>'status' into v_old
      from jsonb_array_elements(case when jsonb_typeof(to_jsonb(old.revisions)) = 'array' then to_jsonb(old.revisions) else '[]'::jsonb end) o
     where o->>'id' = r->>'id'
     limit 1;
    if v_old is not null and v_old is distinct from (r->>'status') then
      perform public.make_revision_step_pay(new.id, r, v_old, r->>'status');
    end if;
  end loop;
  return null;
end;
$$;
revoke execute on function public.on_job_revisions_step_pay() from public, anon, authenticated;

drop trigger if exists jobs_revision_step_pay on public.jobs;
create trigger jobs_revision_step_pay after update of revisions on public.jobs
  for each row when (old.revisions is distinct from new.revisions)
  execute function public.on_job_revisions_step_pay();

select public.lock_anon_functions();

-- --- Verify (read only): sql/maintenance/check-revision-step-pay.sql --------
-- Afterwards, in SQL Editor on its own: notify pgrst, 'reload schema';
