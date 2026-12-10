-- ============================================================================
-- Dentiks: step pay cutover. 3. THE CHECK. READ ONLY.
--
-- Run as out/3-check.sql (build.mjs: mapping + engine + this), after
-- cutover.sql. Every CHECK row must say ok = true. The TOTAL rows are the
-- month's pay as it is now: each must equal the preview's "after".
-- ============================================================================

insert into cut_report (sec, section, step, detail, today)
select 1, 'CHECK', x.name, x.detail, x.bad
  from (
    select 'refusals' as name, count(*) as bad,
           'nothing would refuse a second run' || coalesce(': ' || string_agg(what || ': ' || detail, '; '), '') as detail
      from cut_problem where sev = 'refuse'
    union all
    select 'step rates', count(*), 'every rate of the mapping is in the table'
      from cut_rate where origin in ('new', 'changed')
    union all
    select 'steps', count(*), 'every step of a switched job that the table pays is paid by step'
      from cut_switch_stage
    union all
    select 'step lines', count(*), 'every done step paid by step on a switched job has its line'
      from cut_new_line
    union all
    select 'old rules', count(*), 'every rule marked end or becomes step ends ' || (select end_day from cut_conf)
      from cut_rule_match m join public.worker_rates r on r.id = m.rate_id
     where m.action in ('end', 'becomes step') and (r.active_to is null or r.active_to > (select end_day from cut_conf))
    union all
    select 'kept rules', count(*), 'every rule marked keep is still in force on ' || (select cutover from cut_conf)
      from cut_rule_match m join public.worker_rates r on r.id = m.rate_id
     where m.action = 'keep' and r.active_to is not null and r.active_to < (select cutover from cut_conf)
    union all
    select 'completion dates', count(*), 'no done job with a step marked done lacks its completion date'
      from cut_job where filled is not null
    union all
    -- The cutover's lines, priced again now by the app's own functions.
    select 'line amounts', count(*), 'every line the cutover made is what step_pay_amount gives now'
      from (select l.id, l.amount,
                   (select (round(a.amount * l.rush * 100)::bigint / l.detail_people
                            + case when k.k <= round(a.amount * l.rush * 100)::bigint % l.detail_people then 1 else 0 end) / 100.0
                      from public.step_pay_amount(l.job_stage_id, l.profile_id) a) as expected
              from (select l.*, coalesce((l.detail ->> 'people')::int, 1) as detail_people
                      from public.job_step_pay l, cut_conf c
                     where l.org_id = c.org and l.detail ->> 'cutover' = c.cutover::text and l.voided_at is null) l
              cross join lateral (
                select x.k from (select sp.profile_id, row_number() over (order by sp.profile_id) as k
                                   from public.job_stage_person sp where sp.job_stage_id = l.job_stage_id) x
                 where x.profile_id = l.profile_id
                union all select 1 where not exists (select 1 from public.job_stage_person sp where sp.job_stage_id = l.job_stage_id)
              ) k) z
     where z.amount is distinct from z.expected
  ) x;
update cut_report set detail = detail || case when today = 0 then '' else ' (' || today || ' not)' end,
                      change = case when today = 0 then 1 else 0 end
 where section = 'CHECK';

insert into cut_report (sec, section, detail, after)
select 2, 'LINES', 'lines made by the cutover (' || count(*) || '), not voided', coalesce(sum(l.amount), 0)
  from public.job_step_pay l, cut_conf c
 where l.org_id = c.org and l.detail ->> 'cutover' = c.cutover::text and l.voided_at is null;

insert into cut_report (sec, section, person, after, detail)
select 3, 'TOTAL', p.name, sum(l.amount), to_char(c.period_start, 'YYYY-MM') || ' as it is now: the preview''s "after"'
  from cut_line l join cut_people p on p.id = l.profile_id cross join cut_conf c
 where l.state = 'today'
 group by p.name, c.period_start;

select section, coalesce(step, person) as what, change = 1 as ok, after as amount, detail
  from cut_report
 order by sec, coalesce(step, person);
