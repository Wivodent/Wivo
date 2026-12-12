-- ============================================================================
-- Wivo - migration 208: a person's own step rate pays, with or without a
-- clinic price for the step
-- Run AFTER sql/207. Then, as a SEPARATE query:  notify pgrst, 'reload schema';
-- ============================================================================
--
-- Seen on the test copy (job FUL-26-0140, steps split between two people): a
-- person's own step rate paid nothing when the step had no clinic price. A
-- step paid by step only when the clinic's table had a row for it
-- (stage_has_clinic_rate, sql/155 and 159), decided once when the step was
-- made (job_stage.step_pay). The step rates page says "Everyone gets these,
-- unless they have their own rate", so an own rate on a step without a
-- clinic price is expected to pay too.
--
-- WHAT CHANGES
--   A step pays by step (job_stage.step_pay) when, for its work types:
--     - the clinic's table has a price for it (as before), OR
--     - one of its people has an own rate above 0 for it. Its people are
--       those set on the step, else the one who started it, else the one
--       who marked it done (the people make_step_pay pays, sql/155).
--   stage_pays_by_step(job_stage) decides; the snapshot made when a step is
--   added uses it (people added later are counted by the triggers below).
--
--   It is decided again while the step is not done:
--     - when its people change (job_stage_person);
--     - when it is started or marked done, or its items change (job_stage,
--       before the update, so pay on Mark done sees the new value);
--     - when a step rate of that step is added, changed or removed.
--   A step already done keeps its value, and so does one whose pay line is
--   in a payout (step_pay_frozen) even after Undo done. Its lines never
--   change here.
--
--   Steps not done yet are decided once now (the backfill below).
--
-- Nothing else changes: no table, column or policy; the amounts are those of
-- step_pay_amount (sql/168), the worker rules are untouched.
--
-- Tests: sql/test/stepPayOwnRates.test.ts.
-- ASCII only (sql/168).
-- ============================================================================

set lock_timeout = '10s';

-- -- 1. Who a step pays, and for which work types --------------------------

create or replace function public.stage_pay_people(s public.job_stage)
returns uuid[]
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    (select array_agg(sp.profile_id order by sp.profile_id)
       from public.job_stage_person sp where sp.job_stage_id = s.id),
    case when s.started_by is not null then array[s.started_by]
         when s.done_by is not null then array[s.done_by]
         else '{}'::uuid[] end)
$$;
revoke execute on function public.stage_pay_people(public.job_stage) from public, anon, authenticated;

create or replace function public.stage_work_types(s public.job_stage)
returns text[]
language sql
stable
security definer
set search_path = public
as $$
  select case when s.work_item_ids is null then public.job_work_types(s.job_id)
         else (select coalesce(array_agg(distinct btrim(i->>'too'))
                                 filter (where coalesce(btrim(i->>'too'), '') <> ''), '{}')
                 from public.job_items(s.job_id) i
                where coalesce(i->>'id', '') = any(s.work_item_ids)) end
$$;
revoke execute on function public.stage_work_types(public.job_stage) from public, anon, authenticated;

-- -- 2. Does the step pay by step? -------------------------------------------

create or replace function public.stage_pays_by_step(s public.job_stage)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  with t as (select public.stage_work_types(s) as types)
  select public.stage_has_clinic_rate(s.org_id, s.stage_key, (select types from t))
      or exists (
        select 1 from public.step_rate r
         where r.org_id = s.org_id and r.stage_key = s.stage_key
           and r.profile_id = any (public.stage_pay_people(s))
           and r.amount > 0
           and (r.work_type is null
                or lower(btrim(r.work_type)) = any (
                     select lower(btrim(x)) from unnest(coalesce((select types from t), '{}')) x)))
$$;
revoke execute on function public.stage_pays_by_step(public.job_stage) from public, anon, authenticated;

-- A step whose pay line is in a payout keeps what it has.
create or replace function public.stage_pay_held(p_stage uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.job_step_pay l
      join public.worker_payout_lines w on w.line_key = 'step:' || l.id::text
     where l.job_stage_id = p_stage)
$$;
revoke execute on function public.stage_pay_held(uuid) from public, anon, authenticated;

-- -- 3. The snapshot when a step is added ------------------------------------

create or replace function public.job_stage_step_pay_snapshot()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  -- Always computed, never taken from the insert (sql/155): the table and
  -- the people's own rates decide (208).
  new.step_pay := public.stage_pays_by_step(new);
  return new;
end;
$$;
revoke execute on function public.job_stage_step_pay_snapshot() from public, anon, authenticated;

-- -- 4. Decided again while the step is not done -----------------------------

-- One step, by id: not done, not held, and only when the answer changes.
create or replace function public.refresh_stage_step_pay(p_stage uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  s public.job_stage;
  v boolean;
begin
  select * into s from public.job_stage where id = p_stage;
  if s.id is null or s.done_at is not null or public.stage_pay_held(s.id) then
    return;
  end if;
  v := public.stage_pays_by_step(s);
  if v is distinct from s.step_pay then
    update public.job_stage set step_pay = v where id = s.id;
  end if;
end;
$$;
revoke execute on function public.refresh_stage_step_pay(uuid) from public, anon, authenticated;

-- Started, marked done, items changed: before the update, so the pay made on
-- Mark done (job_stage_step_pay_done, after the update) sees the new value.
create or replace function public.job_stage_step_pay_recheck()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if old.done_at is null and not public.stage_pay_held(new.id) then
    new.step_pay := public.stage_pays_by_step(new);
  end if;
  return new;
end;
$$;
revoke execute on function public.job_stage_step_pay_recheck() from public, anon, authenticated;

drop trigger if exists job_stage_step_pay_recheck on public.job_stage;
create trigger job_stage_step_pay_recheck
  before update of started_by, done_by, done_at, work_item_ids, stage_key on public.job_stage
  for each row execute function public.job_stage_step_pay_recheck();

-- The step's people changed.
create or replace function public.job_stage_person_step_pay()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'DELETE' then
    perform public.refresh_stage_step_pay(old.job_stage_id);
    return old;
  end if;
  perform public.refresh_stage_step_pay(new.job_stage_id);
  if tg_op = 'UPDATE' and old.job_stage_id is distinct from new.job_stage_id then
    perform public.refresh_stage_step_pay(old.job_stage_id);
  end if;
  return new;
end;
$$;
revoke execute on function public.job_stage_person_step_pay() from public, anon, authenticated;

drop trigger if exists job_stage_person_step_pay on public.job_stage_person;
create trigger job_stage_person_step_pay
  after insert or update or delete on public.job_stage_person
  for each row execute function public.job_stage_person_step_pay();

-- A step rate was added, changed or removed: the steps of that kind not done.
create or replace function public.step_rate_step_pay()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_org  uuid := case when tg_op = 'DELETE' then old.org_id else new.org_id end;
  v_keys text[] := case when tg_op = 'INSERT' then array[new.stage_key]
                        when tg_op = 'DELETE' then array[old.stage_key]
                        else array[old.stage_key, new.stage_key] end;
  v_id   uuid;
begin
  for v_id in
    select s.id from public.job_stage s
     where s.org_id = v_org and s.stage_key = any (v_keys) and s.done_at is null
  loop
    perform public.refresh_stage_step_pay(v_id);
  end loop;
  if tg_op = 'UPDATE' and old.org_id is distinct from new.org_id then
    for v_id in
      select s.id from public.job_stage s
       where s.org_id = old.org_id and s.stage_key = old.stage_key and s.done_at is null
    loop
      perform public.refresh_stage_step_pay(v_id);
    end loop;
  end if;
  return null;
end;
$$;
revoke execute on function public.step_rate_step_pay() from public, anon, authenticated;

drop trigger if exists step_rate_step_pay on public.step_rate;
create trigger step_rate_step_pay
  after insert or update or delete on public.step_rate
  for each row execute function public.step_rate_step_pay();

-- -- 5. Steps not done yet, decided once now ---------------------------------

update public.job_stage s
   set step_pay = public.stage_pays_by_step(s)
 where s.done_at is null
   and not public.stage_pay_held(s.id)
   and s.step_pay is distinct from public.stage_pays_by_step(s);

select public.lock_anon_functions();

-- --- Verify (read only): sql/maintenance/check-step-pay-own-rates.sql -------
-- Afterwards, in SQL Editor on its own: notify pgrst, 'reload schema';
