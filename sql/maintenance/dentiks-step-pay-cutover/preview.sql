-- ============================================================================
-- Dentiks: step pay cutover. 1. THE PREVIEW. READ ONLY.
--
-- Run as out/1-preview.sql (build.mjs: mapping + engine + this). It changes
-- nothing; run it as often as you like, TODOs and all.
--
-- One result, by section:
--   REFUSED   what stops cutover.sql (it runs only when there is none)
--   NOTE      what to know
--   TOTAL     per person: the month's pay today and after the cutover
--   JOB       per person, job by job (and salary, hours): today and after
--   EARLIER   step lines the cutover writes for steps done BEFORE the
--             cutover: dated in their own month, so the Pay screen shows them
--             as owed from that month, not in this month's total
--   GUESS     lines whose person comes only from who marked the step done
--             (nobody on the step, nobody pressed "I started"): a weak guess
--   NO MARK   steps passed by a board move with no done mark: nobody is paid
--             for them unless added by hand in Pay
--   DATE      done jobs with no completion date, given their last step's day
--   HELD      jobs left as they are because their pay is already in a payout
--   RULE      each old rule and what happens to it
--   RATE      the step rates after the cutover
-- No patient, no client, no price of a job: job numbers, the clinic's own
-- people and their pay only.
-- ============================================================================

insert into cut_report (sec, section, detail)
select 1, 'REFUSED', what || ': ' || detail from cut_problem where sev = 'refuse';
insert into cut_report (sec, section, detail)
select 2, 'NOTE', what || ': ' || detail from cut_problem where sev = 'note';

-- TOTAL
insert into cut_report (sec, section, person, today, after, change, detail)
select 3, 'TOTAL', p.name, t.today, t.after, t.after - t.today,
       to_char(c.period_start, 'YYYY-MM')
       || coalesce('; plus ' || e.amount || ' EUR in ' || e.n || ' step line(s) dated before '
                   || c.period_start || ', owed from earlier months', '')
  from (select profile_id,
               coalesce(sum(amount) filter (where state = 'today'), 0) as today,
               coalesce(sum(amount) filter (where state = 'after'), 0) as after
          from cut_line group by profile_id) t
  join cut_people p on p.id = t.profile_id
  cross join cut_conf c
  left join (select n.profile_id, sum(n.amount) as amount, count(*) as n
               from cut_new_line n, cut_conf c2 where n.earned_on < c2.period_start
              group by n.profile_id) e on e.profile_id = t.profile_id;
insert into cut_report (sec, section, person, today, after, change, detail)
select 3, 'TOTAL', p.name, 0, 0, 0,
       'nothing this month; ' || e.amount || ' EUR in ' || e.n || ' step line(s) dated before '
       || c.period_start || ', owed from earlier months'
  from (select n.profile_id, sum(n.amount) as amount, count(*) as n
          from cut_new_line n, cut_conf c2 where n.earned_on < c2.period_start group by n.profile_id) e
  join cut_people p on p.id = e.profile_id
  cross join cut_conf c
 where not exists (select 1 from cut_line l where l.profile_id = e.profile_id);

-- JOB
insert into cut_report (sec, section, person, job, today, after, change, detail)
with l as (
  select l.state, l.profile_id, l.job_id, l.amount,
         case when l.job_id is null then '(' || l.what || ')' end as grp,
         case when l.what like 'step %'
              then 'step ' || coalesce((select s.label from cut_stage_name s where s.key = substr(l.what, 6) limit 1),
                                       substr(l.what, 6))
              else l.what end as what
    from cut_line l)
select 4, 'JOB', p.name, coalesce(l.grp, j.job_code, l.job_id::text),
       coalesce(sum(l.amount) filter (where l.state = 'today'), 0),
       coalesce(sum(l.amount) filter (where l.state = 'after'), 0),
       coalesce(sum(l.amount) filter (where l.state = 'after'), 0) - coalesce(sum(l.amount) filter (where l.state = 'today'), 0),
       case when l.grp is null then
         concat_ws(' | ',
           'today: ' || string_agg(l.what || ' ' || l.amount, ', ' order by l.what, l.amount) filter (where l.state = 'today'),
           'after: ' || string_agg(l.what || ' ' || l.amount, ', ' order by l.what, l.amount) filter (where l.state = 'after'))
       else concat_ws(' | ', 'today: ' || count(*) filter (where l.state = 'today') || ' line(s)',
                             'after: ' || count(*) filter (where l.state = 'after') || ' line(s)') end
  from l
  join cut_people p on p.id = l.profile_id
  left join cut_job j on j.id = l.job_id
 group by p.name, l.grp, l.job_id, j.job_code;

-- EARLIER
insert into cut_report (sec, section, person, job, after, detail)
select 5, 'EARLIER', p.name, to_char(n.earned_on, 'YYYY-MM'), sum(n.amount),
       count(*) || ' step line(s) on ' || count(distinct n.job_id) || ' job(s): '
       || string_agg(distinct coalesce(j.job_code, n.job_id::text), ', ')
       || case when exists (select 1 from public.worker_payouts w, cut_conf c
                             where w.clinic_id = c.org and w.profile_id = n.profile_id
                               and w.period_start <= max(n.earned_on) and w.period_end >= min(n.earned_on))
               then '. That month already has a payout for them: these show as owed from it.' else '' end
  from cut_new_line n
  join cut_people p on p.id = n.profile_id
  join cut_job j on j.id = n.job_id
  cross join cut_conf c
 where n.earned_on < c.period_start
 group by p.name, n.profile_id, to_char(n.earned_on, 'YYYY-MM');

-- GUESS
insert into cut_report (sec, section, person, job, step, after, detail)
select 6, 'GUESS', p.name, coalesce(j.job_code, n.job_id::text),
       coalesce((select s.label from cut_stage_name s where s.key = n.stage_key limit 1), n.stage_key),
       n.amount,
       'nobody on the step and nobody pressed I started: paid to who marked it done on ' || n.earned_on
  from cut_new_line n
  join cut_people p on p.id = n.profile_id
  join cut_job j on j.id = n.job_id
 where n.payee_from = 'done_by';

-- NO MARK: a step paid by step after the cutover that the job has passed
-- without its done mark (a board move jumps over it).
insert into cut_report (sec, section, job, step, detail)
select 7, 'NO MARK', coalesce(j.job_code, j.id::text),
       coalesce((select sn.label from cut_stage_name sn where sn.key = s.stage_key limit 1), s.stage_key),
       'the job is ' || case when j.done then 'done' else 'past this step' end
       || ' and the step has no done mark: nobody is paid for it unless added in Pay'
  from public.job_stage s
  join cut_job j on j.id = s.job_id
  cross join cut_conf c
 where j.switched and s.skipped_at is null and s.done_at is null and s.stage_key <> c.done_key
   and (s.step_pay or s.id in (select id from cut_switch_stage))
   and (j.done or array_position(public.stage_order(c.org), s.stage_key) < array_position(public.stage_order(c.org), j.status));

-- DATE
insert into cut_report (sec, section, job, detail)
select 8, 'DATE', coalesce(j.job_code, j.id::text),
       'completion date ' || j.filled || ' (pay date today ' || coalesce(j.date_today::text, 'none') || ')'
       || case when to_char(j.filled, 'YYYY-MM') <> to_char(j.date_today, 'YYYY-MM')
               then '; moves from ' || to_char(j.date_today, 'YYYY-MM') || ' to ' || to_char(j.filled, 'YYYY-MM') else '' end
       || case when j.held then '; already in a payout, so its pay does not move'
               when j.switched then '; paid by step' else '; stays on the old rules' end
  from cut_job j where j.filled is not null;

-- HELD
insert into cut_report (sec, section, job, detail)
select 9, 'HELD', coalesce(j.job_code, j.id::text),
       case when j.done then 'done ' || j.date_after else 'open (back from Done)' end
       || ': its pay is already in a payout, so it stays on the old rules and gets no step lines'
  from cut_job j cross join cut_conf c
 where j.held and (not j.done or j.date_after >= c.cutover);

-- RULE
insert into cut_report (sec, section, person, detail)
select 10, 'RULE', coalesce((select p.name from cut_people p where p.id = m.profile_id), m.person),
       m.shown_as || ' -> ' || m.action
       || case when m.action = 'becomes step' then ' ' || coalesce(m.step, '?') || ': '
                    || coalesce((select string_agg(coalesce(r.work_type, 'default') || ' ' || r.amount || '/' || r.unit
                                                   || case when r.profile_id is null then ' (clinic)' else ' (own)' end, ', '
                                                   order by r.profile_id nulls last, r.work_type nulls first)
                                   from cut_rate r where r.stage_key = m.stage_key
                                    and (r.profile_id is null or r.profile_id = m.profile_id)), 'no rate')
               else '' end
       || case when m.rate_id is not null and m.action in ('end', 'becomes step')
               then '; ends ' || (select end_day from cut_conf) else '' end
  from (select distinct on (n) * from cut_rule_match order by n) m;

-- RATE
insert into cut_report (sec, section, person, step, after, detail)
select 11, 'RATE', coalesce(p.name, 'clinic'),
       coalesce((select s.label from cut_stage_name s where s.key = r.stage_key limit 1), r.stage_key),
       r.amount,
       coalesce(r.work_type, 'default') || ', per ' || r.unit || ': '
       || case r.origin when 'new' then 'new' when 'changed' then 'changed from ' || r.old_amount || '/' || r.old_unit
                        when 'same' then 'as it is' else 'kept (not in the mapping)' end
  from cut_rate r left join cut_people p on p.id = r.profile_id;

select section, person, job, step, today, after, change, detail
  from cut_report
 order by sec, person nulls first, job nulls first, step nulls first, detail;
