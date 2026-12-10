-- ============================================================================
-- Dentiks: step pay cutover. 2. THE CUTOVER. CHANGES DATA (no schema, no
-- function of the database is made or changed).
--
-- Run as out/2-cutover.sql (build.mjs: mapping + engine + this). Everything
-- happens in ONE statement (the DO block below): all of it, or, on any
-- refusal or error, none of it.
--
-- It refuses (and changes nothing) while the preview shows any REFUSED row:
-- a TODO left, a name that is not found, an old rule in force that is not in
-- the mapping, a "becomes step" with no rate, or a payout of the cutover
-- month or later already made.
--
-- In this order:
--   1. done jobs with no completion date get their last step's day
--   2. the step rates of the mapping are written (new or changed)
--   3. the steps of switched jobs that the table now pays are marked step-paid
--      (switched: completed on or after the cutover, or open; never a job
--      whose pay is already in a payout)
--   4. their done steps with no line yet get their lines from
--      public.make_step_pay, the function the app itself uses; the lines are
--      tagged detail.cutover = the cutover date, and must equal the preview's
--      to the cent, or nothing is kept
--   5. the old rules marked "end" or "becomes step" end the day before the
--      cutover (active_to; none is deleted; "keep" rules are not touched)
-- Running it again changes nothing more.
--
-- The result: what was done, and UNDO rows. SAVE THE RESULT (Export -> CSV)
-- before closing the tab: the UNDO rows hold the old values (README.md).
-- ============================================================================

create temp table cut_result (n serial, section text, item text, count int, detail text);

do $cutover$
declare
  c        cut_conf;
  v_bad    text;
  v_n      int;
  v_made   int := 0;
  v_diff   text;
  r        record;
begin
  select * into c from cut_conf;

  select string_agg('- ' || what || ': ' || detail, E'\n' order by what, detail) into v_bad
    from cut_problem where sev = 'refuse';
  if v_bad is not null then
    raise exception E'Nothing was changed. Put these right first (the preview lists them too):\n%', v_bad;
  end if;

  -- The undo, written before anything changes: the old values.
  insert into cut_result (section, item, count, detail)
  select 'UNDO', '1 rules', count(*),
         string_agg(format('update public.worker_rates set active_to = %L, updated_at = now() where id = %L;',
                           m.old_active_to, m.rate_id), E'\n' order by m.rate_id)
    from (select distinct rate_id, old_active_to from cut_rule_match
           where action in ('end', 'becomes step') and rate_id is not null
             and (old_active_to is null or old_active_to > c.end_day)) m
  having count(*) > 0;
  insert into cut_result (section, item, count, detail)
  select 'UNDO', '2 lines', null,
         format('update public.job_step_pay set voided_at = now(), void_reason = %L'
                || ' where org_id = %L and source = ''auto'' and voided_at is null and detail ->> ''cutover'' = %L'
                || ' and not public.step_pay_frozen(id);',
                'Step pay cutover undone', c.org, c.cutover::text);
  insert into cut_result (section, item, count, detail)
  select 'UNDO', '3 steps', count(*),
         string_agg(format('update public.job_stage set step_pay = false where id = any (%L::uuid[]);', ids), E'\n')
    from (select array_agg(id order by id) as ids
            from (select id, (row_number() over (order by id) - 1) / 200 as chunk from cut_switch_stage) x
           group by chunk) y
  having count(*) > 0;
  insert into cut_result (section, item, count, detail)
  select 'UNDO', '4 rates', count(*),
         string_agg(case when origin = 'new'
                         then format('delete from public.step_rate where org_id = %L and stage_key = %L'
                                     || ' and lower(btrim(coalesce(work_type, ''''))) = %L and profile_id is not distinct from %L::uuid;',
                                     c.org, stage_key, lower(btrim(coalesce(work_type, ''))), profile_id)
                         else format('update public.step_rate set unit = %L, amount = %s, updated_at = now() where id = %L;',
                                     old_unit, old_amount, id) end, E'\n')
    from cut_rate where origin in ('new', 'changed')
  having count(*) > 0;
  insert into cut_result (section, item, count, detail)
  select 'UNDO', '5 completion dates', count(*),
         string_agg(format('update public.jobs set valmis_kuupaev = null where id = any (%L::uuid[]) and valmis_kuupaev is not null;', ids), E'\n')
    from (select array_agg(id order by id) as ids
            from (select id, (row_number() over (order by id) - 1) / 200 as chunk from cut_job where filled is not null) x
           group by chunk) y
  having count(*) > 0;

  -- 1. Completion dates.
  update public.jobs j set valmis_kuupaev = x.filled
    from cut_job x
   where x.id = j.id and x.filled is not null and j.valmis_kuupaev is null;
  get diagnostics v_n = row_count;
  insert into cut_result (section, item, count, detail)
  values ('DONE', '1 completion dates', v_n, 'done jobs with no completion date given their last step''s day');

  -- 2. Step rates.
  update public.step_rate s set unit = r2.unit, amount = r2.amount, updated_at = now()
    from cut_rate r2 where r2.origin = 'changed' and s.id = r2.id;
  get diagnostics v_n = row_count;
  insert into public.step_rate (org_id, stage_key, work_type, profile_id, unit, amount)
  select c.org, stage_key, work_type, profile_id, unit, amount from cut_rate where origin = 'new';
  get diagnostics v_made = row_count;
  insert into cut_result (section, item, count, detail)
  values ('DONE', '2 step rates', v_n + v_made, v_made || ' new, ' || v_n || ' changed');

  -- 3. Steps paid by step.
  update public.job_stage set step_pay = true
   where id in (select id from cut_switch_stage) and not step_pay;
  get diagnostics v_n = row_count;
  insert into cut_result (section, item, count, detail)
  values ('DONE', '3 steps paid by step', v_n,
          'on ' || (select count(distinct job_id) from cut_switch_stage) || ' job(s) completed on or after '
          || c.cutover || ' or still open');

  -- 4. The lines of their done steps, by the app's own function.
  v_made := 0;
  for r in select id from cut_pay_stage order by id loop
    v_made := v_made + public.make_step_pay(r.id);
  end loop;
  update public.job_step_pay set detail = detail || jsonb_build_object('cutover', c.cutover::text)
   where org_id = c.org and source = 'auto' and voided_at is null and created_at = now()
     and job_stage_id in (select id from cut_pay_stage);

  -- They must be the preview's lines, to the cent.
  select string_agg(coalesce(a.stage_key, e.stage_key) || ' ' || coalesce(a.job_id, e.job_id)::text || ' '
                    || coalesce(a.profile_id, e.profile_id)::text || ': made ' || coalesce(a.amount::text, 'none')
                    || ', expected ' || coalesce(e.amount::text, 'none'), E'\n')
    into v_diff
    from (select job_stage_id as stage_id, job_id, stage_key, profile_id, amount, earned_on
            from public.job_step_pay
           where org_id = c.org and detail ->> 'cutover' = c.cutover::text and created_at = now()) a
    full join cut_new_line e on e.stage_id = a.stage_id and e.profile_id = a.profile_id
   where a.amount is distinct from e.amount or a.earned_on is distinct from e.earned_on;
  if v_diff is not null then
    raise exception E'Nothing was changed: the lines made are not the preview''s.\n%', v_diff;
  end if;
  insert into cut_result (section, item, count, detail)
  select 'DONE', '4 step lines', count(*),
         coalesce(sum(amount), 0) || ' EUR; ' || count(*) filter (where earned_on < c.period_start)
         || ' of them dated before ' || c.period_start || ' (owed from earlier months)'
    from cut_new_line;

  -- 5. The old rules replaced end the day before the cutover.
  update public.worker_rates set active_to = c.end_day, updated_at = now()
   where id in (select rate_id from cut_rule_match where action in ('end', 'becomes step'))
     and (active_to is null or active_to > c.end_day);
  get diagnostics v_n = row_count;
  insert into cut_result (section, item, count, detail)
  values ('DONE', '5 old rules ended', v_n, 'active until ' || c.end_day || '; ' ||
          (select count(distinct rate_id) from cut_rule_match where action = 'keep') || ' kept as they are');
end $cutover$;

select section, item, count, detail from cut_result order by section, item;
