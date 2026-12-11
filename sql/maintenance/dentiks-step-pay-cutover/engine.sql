-- ============================================================================
-- Dentiks: step pay cutover. THE ENGINE, shared by preview, cutover and check.
--
-- Not run on its own: build.mjs puts it after mapping.sql and before the
-- part's own script. READ ONLY: it makes temporary tables and functions
-- (pg_temp, gone when the connection closes) and changes nothing else.
--
-- What it works out, from the mapping and the clinic's data as they are now:
--   cut_conf          the clinic, the cutover date, the month compared, Done
--   cut_problem       what refuses the cutover ('refuse') and what to know ('note')
--   cut_rule_match    each old rule of the mapping, matched to its worker_rates row
--   cut_rate          the step rates after the cutover (kept, changed, new)
--   cut_job           every job: its pay date today and after, switched or not
--   cut_switch_stage  the steps of switched jobs to be paid by step (a clinic
--                     price or an own rate of the step's people, as sql/208)
--   cut_pay_stage     the done steps of switched jobs that get their lines now
--   cut_new_line      the lines make_step_pay will write for them
--   cut_line          the month's pay, line by line, 'today' and 'after'
--
-- The pay of the month is today's app (lib/earnings.ts calculateEarnings),
-- line for line: piece work, design, model, extras, options, step lines,
-- hours, salary. Not here: revisions (listed as a note when there are any).
-- sql/test/dentiksStepPayCutover.test.ts holds it to the app's own numbers.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1. The settings
-- ---------------------------------------------------------------------------
drop table if exists cut_conf, cut_problem, cut_people, cut_stage_name, cut_types, cut_rate_in, cut_hour_rate, cut_result,
  cut_rule_match, cut_rate, cut_job, cut_item, cut_payee, cut_wrate, cut_paid,
  cut_switch_stage, cut_pay_stage, cut_new_line, cut_line, cut_report cascade;

create temp table cut_problem (sev text not null, what text not null, detail text not null);

create temp table cut_conf as
with s as (
  select (select btrim(value) from cut_setting where key = 'clinic') as clinic,
         (select btrim(value) from cut_setting where key = 'cutover_date') as cutover)
select case when clinic ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then clinic::uuid end as org,
       case when cutover ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then cutover::date end as cutover_given,
       null::date as cutover, null::date as period_start, null::date as period_end,
       null::date as end_day, null::text as done_key
  from s;

update cut_conf set cutover = coalesce(cutover_given, date_trunc('month', current_date)::date);
update cut_conf set period_start = date_trunc('month', cutover)::date,
                    period_end = (date_trunc('month', cutover) + interval '1 month - 1 day')::date,
                    end_day = cutover - 1,
                    done_key = (select o[array_length(o, 1)] from (select public.stage_order(org) as o) x);

insert into cut_problem
select 'refuse', 'clinic', 'The clinic in mapping.sql is not a clinic of this database.'
  from cut_conf c where c.org is null or not exists (select 1 from public.clinics where id = c.org);
insert into cut_problem
select 'refuse', 'cutover date', 'cutover_date is not a date (YYYY-MM-DD): the preview uses the first of this month.'
  from cut_conf where cutover_given is null;
insert into cut_problem
select 'refuse', 'cutover date', 'cutover_date must be the first day of a month.'
  from cut_conf where cutover_given is not null and extract(day from cutover_given) <> 1;

-- Anything still TODO in the mapping.
insert into cut_problem
select 'refuse', 'TODO', 'Still TODO in mapping.sql, ' || w
  from (select 'settings: ' || key || ' = ' || value as w from cut_setting where value like '%TODO%'
        union all
        select 'step prices: ' || concat_ws(' / ', step, work_type, amount, unit)
          from cut_step_price where concat_ws(' ', step, work_type, unit) like '%TODO%'
        union all
        select 'exceptions: ' || concat_ws(' / ', person, step, work_type, amount, unit)
          from cut_personal where concat_ws(' ', person, step, work_type, unit) like '%TODO%'
        union all
        select 'old rules: ' || person || ' / ' || shown_as
          from cut_old_rule where concat_ws(' ', person, unit, work_type, applies, action, step) like '%TODO%') t;

-- ---------------------------------------------------------------------------
-- 2. People, steps and work types, and the names in the mapping
-- ---------------------------------------------------------------------------
-- The clinic's people, and anyone else one of its pay rules names.
create temp table cut_people as
select p.id, coalesce(nullif(btrim(p.full_name), ''), p.id::text) as name,
       coalesce(p.kiirtoo_kordaja, 1)::numeric as rush
  from public.profiles p, cut_conf c
 where p.clinic_id = c.org
    or p.id in (select r.profile_id from public.worker_rates r where r.clinic_id = c.org);

create temp table cut_stage_name as
select e ->> 'key' as key, coalesce(nullif(btrim(e ->> 'label'), ''), e ->> 'key') as label, ord
  from cut_conf c
  join public.clinic_settings s on s.clinic_id = c.org,
       jsonb_array_elements(case when jsonb_typeof(s.pipeline_stages) = 'array' then s.pipeline_stages else '[]'::jsonb end)
         with ordinality as t(e, ord)
 where e ? 'key';
insert into cut_stage_name
select k, k, ord from cut_conf c, unnest(public.stage_order(c.org)) with ordinality as t(k, ord)
 where not exists (select 1 from cut_stage_name);

create temp table cut_types as
select ord, e ->> 'nimi' as nimi,
       case when jsonb_typeof(e -> 'match') = 'array' then e -> 'match' else '[]'::jsonb end as match,
       nullif(e ->> 'raamValik', '') as raam
  from cut_conf c
  join public.clinic_settings s on s.clinic_id = c.org,
       jsonb_array_elements(case when jsonb_typeof(s.work_types) = 'array' then s.work_types else '[]'::jsonb end)
         with ordinality as t(e, ord)
 where jsonb_typeof(e -> 'nimi') = 'string';
insert into cut_problem
select 'note', 'work types', 'The clinic has no work types in Settings: the comparison matches rules by name only.'
  where not exists (select 1 from cut_types);

/** A person by full name, else by a first name only one person has. */
create or replace function pg_temp.cut_person(p_name text)
returns uuid language plpgsql stable as $$
declare v uuid[];
begin
  select array_agg(id) into v from cut_people where lower(name) = lower(btrim(p_name));
  if cardinality(v) = 1 then return v[1]; end if;
  if v is null then
    select array_agg(id) into v from cut_people where lower(split_part(name, ' ', 1)) = lower(btrim(p_name));
    if cardinality(v) = 1 then return v[1]; end if;
  end if;
  return null;
end $$;

/** A step by key or name. */
create or replace function pg_temp.cut_stage(p_name text)
returns text language plpgsql stable as $$
declare v text[];
begin
  select array_agg(distinct key) into v from cut_stage_name
   where lower(key) = lower(btrim(p_name)) or lower(label) = lower(btrim(p_name));
  if cardinality(v) = 1 then return v[1]; end if;
  return null;
end $$;

/** A work type's name as Settings spells it; null when it has none. */
create or replace function pg_temp.cut_type(p_name text)
returns text language sql stable as $$
  select nimi from cut_types where lower(btrim(nimi)) = lower(btrim(p_name)) order by ord limit 1
$$;

/** A rule's work types as one comparable key: trimmed, lower case, sorted. */
create or replace function pg_temp.cut_types_key(p text)
returns text language sql immutable as $$
  select coalesce(string_agg(x, '|' order by x), '')
    from (select distinct lower(btrim(t)) as x from unnest(string_to_array(coalesce(p, ''), '|')) t
           where btrim(t) <> '') y
$$;

insert into cut_problem
select 'refuse', 'name', 'No one (or more than one) in Team is called "' || n || '" (mapping.sql).'
  from (select person as n from cut_personal union select person from cut_old_rule) x
 where n not like '%TODO%' and pg_temp.cut_person(n) is null;
insert into cut_problem
select 'refuse', 'name', 'No step (or more than one) is called "' || n || '" (mapping.sql).'
  from (select step as n from cut_step_price union select step from cut_personal
        union select step from cut_old_rule where action = 'becomes step') x
 where n is not null and n not like '%TODO%' and pg_temp.cut_stage(n) is null;
insert into cut_problem
select 'refuse', 'name', 'No work type is called "' || n || '" in Settings -> Prices (mapping.sql).'
  from (select work_type as n from cut_step_price union select work_type from cut_personal) x
 where n is not null and n not like '%TODO%' and pg_temp.cut_type(n) is null;
insert into cut_problem
select 'refuse', 'unit', 'A step is paid per tooth, job, implant or item, not "' || unit || '".'
  from (select unit from cut_step_price union select unit from cut_personal) x
 where unit not in ('tooth', 'job', 'implant', 'item') and unit not like '%TODO%';

-- ---------------------------------------------------------------------------
-- 3. The step rates after the cutover: today's table with the mapping on it
-- ---------------------------------------------------------------------------
create temp table cut_rate as
select r.id, r.stage_key, r.work_type, r.profile_id, r.unit, r.amount,
       'kept'::text as origin, null::text as old_unit, null::numeric as old_amount
  from public.step_rate r, cut_conf c
 where r.org_id = c.org;

with m as (
  select pg_temp.cut_stage(step) as stage_key, pg_temp.cut_type(work_type) as work_type,
         null::uuid as profile_id, unit, amount, 'step prices: ' || step as src
    from cut_step_price
  union all
  select pg_temp.cut_stage(step), pg_temp.cut_type(work_type), pg_temp.cut_person(person),
         unit, amount, 'exceptions: ' || person || ' / ' || step
    from cut_personal
)
select * into temp cut_rate_in from m
 where stage_key is not null and (profile_id is not null or src like 'step prices:%')
   and unit in ('tooth', 'job', 'implant', 'item');

insert into cut_problem
select 'refuse', 'step prices', 'The same step, work type and person is in mapping.sql twice: ' || min(src)
  from cut_rate_in
 group by stage_key, lower(btrim(coalesce(work_type, ''))), profile_id
having count(*) > 1;

update cut_rate r
   set origin = case when r.unit = i.unit and r.amount = i.amount then 'same' else 'changed' end,
       old_unit = r.unit, old_amount = r.amount, unit = i.unit, amount = i.amount
  from cut_rate_in i
 where i.stage_key = r.stage_key
   and lower(btrim(coalesce(i.work_type, ''))) = lower(btrim(coalesce(r.work_type, '')))
   and i.profile_id is not distinct from r.profile_id;
insert into cut_rate (id, stage_key, work_type, profile_id, unit, amount, origin)
select null, i.stage_key, i.work_type, i.profile_id, i.unit, i.amount, 'new'
  from cut_rate_in i
 where not exists (select 1 from cut_rate r
                    where r.stage_key = i.stage_key
                      and lower(btrim(coalesce(r.work_type, ''))) = lower(btrim(coalesce(i.work_type, '')))
                      and r.profile_id is not distinct from i.profile_id);
drop table cut_rate_in;

/** public.step_rate_for, on the rates after the cutover. */
create or replace function pg_temp.cut_rate_for(p_stage text, p_type text, p_profile uuid)
returns table (unit text, amount numeric, source text) language sql stable as $$
  select r.unit, r.amount,
         case when r.profile_id is not null and r.work_type is not null then 'person_type'
              when r.profile_id is not null then 'person'
              when r.work_type is not null then 'clinic_type'
              else 'clinic' end
    from cut_rate r
   where r.stage_key = p_stage
     and (r.work_type is null or lower(btrim(r.work_type)) = lower(btrim(coalesce(p_type, ''))))
     and (r.profile_id is null or r.profile_id = p_profile)
   order by (r.profile_id is not null) desc, (r.work_type is not null) desc
   limit 1
$$;

/** public.stage_has_clinic_rate, on the rates after the cutover. */
create or replace function pg_temp.cut_has_clinic_rate(p_stage text, p_types text[])
returns boolean language sql stable as $$
  select exists (
    select 1 from cut_rate r
     where r.stage_key = p_stage and r.profile_id is null
       and (r.work_type is null
            or lower(btrim(r.work_type)) = any (select lower(btrim(x)) from unnest(coalesce(p_types, '{}')) x)))
$$;

/** The work types a step covers, as the sql/159 snapshot reads them. */
create or replace function pg_temp.cut_stage_types(p_job uuid, p_items text[])
returns text[] language sql stable as $$
  select case when p_items is null then public.job_work_types(p_job)
              else (select coalesce(array_agg(distinct btrim(i->>'too')) filter (where coalesce(btrim(i->>'too'), '') <> ''), '{}')
                      from public.job_items(p_job) i
                     where coalesce(i->>'id', '') = any (p_items)) end
$$;

/** public.stage_pay_people (sql/208): the step's people, else who started it, else who marked it done. */
create or replace function pg_temp.cut_stage_people(s public.job_stage)
returns uuid[] language sql stable as $$
  select coalesce(
    (select array_agg(sp.profile_id order by sp.profile_id) from public.job_stage_person sp where sp.job_stage_id = s.id),
    case when s.started_by is not null then array[s.started_by]
         when s.done_by is not null then array[s.done_by]
         else '{}'::uuid[] end)
$$;

/** public.stage_pays_by_step (sql/208), on the rates after the cutover: a
    clinic price for the step, or an own rate above 0 of one of its people. */
create or replace function pg_temp.cut_pays_by_step(s public.job_stage)
returns boolean language sql stable as $$
  with t as (select pg_temp.cut_stage_types(s.job_id, s.work_item_ids) as types)
  select pg_temp.cut_has_clinic_rate(s.stage_key, (select types from t))
      or exists (
        select 1 from cut_rate r
         where r.stage_key = s.stage_key and r.profile_id = any (pg_temp.cut_stage_people(s)) and r.amount > 0
           and (r.work_type is null
                or lower(btrim(r.work_type)) = any (select lower(btrim(x)) from unnest(coalesce((select types from t), '{}')) x)))
$$;

/** public.step_pay_amount (sql/168), on the rates after the cutover: the amount only. */
create or replace function pg_temp.cut_step_amount(p_stage uuid, p_profile uuid)
returns numeric language plpgsql stable as $$
declare
  s     public.job_stage;
  it    jsonb;
  r     record;
  v_q   numeric;
  v_sum numeric := 0;
  v_job numeric := null;
begin
  select * into s from public.job_stage where id = p_stage;
  if s.id is null then return null; end if;
  for it in select * from public.job_items(s.job_id) loop
    if s.work_item_ids is not null and not (coalesce(it->>'id', '') = any (s.work_item_ids)) then
      continue;
    end if;
    select * into r from pg_temp.cut_rate_for(s.stage_key, it->>'too', p_profile);
    if r.unit is null then continue; end if;
    v_q := case r.unit
             when 'tooth'   then public.tooth_count(it->>'hambad')
             when 'implant' then public.tooth_count(it->>'implantaadid')
             else 1 end;
    if r.unit = 'job' then
      v_job := greatest(coalesce(v_job, 0), r.amount);
    elsif v_q > 0 then
      v_sum := v_sum + v_q * r.amount;
    end if;
  end loop;
  v_sum := v_sum + coalesce(v_job, 0);
  if v_sum <= 0 then return null; end if;
  return round(v_sum, 2);
end $$;

-- ---------------------------------------------------------------------------
-- 4. The old rules: each mapping row to its worker_rates rows
-- ---------------------------------------------------------------------------
-- Matched among the rules still in force the day before the cutover (an
-- already ended rule is not asked about; one this cutover ended still
-- matches, so a second run finds the same rules).
create temp table cut_rule_match as
select m.n, m.person, m.shown_as, m.action, m.step, pg_temp.cut_person(m.person) as profile_id,
       concat_ws(' ', m.person, m.unit, m.work_type, m.applies, m.action, m.step) like '%TODO%' as todo,
       pg_temp.cut_stage(m.step) as stage_key, r.id as rate_id, r.active_to as old_active_to
  from cut_old_rule m
  cross join cut_conf c
  left join public.worker_rates r
    on r.clinic_id = c.org
   and r.profile_id = pg_temp.cut_person(m.person)
   and r.kind = case m.unit when 'tooth' then 'hammas' when 'job' then 'too' when 'percent' then 'protsent'
                            when 'hour' then 'tund' when 'month' then 'kuu' end
   and coalesce(r.applies_to, 'too') = case m.applies when 'work' then 'too' when 'design' then 'disain'
                                                      when 'model' then 'mudel' when 'remake' then 'muudatus' end
   and r.amount = m.amount
   and pg_temp.cut_types_key(r.work_type)
       = case when lower(btrim(m.work_type)) = 'all' then '' else pg_temp.cut_types_key(m.work_type) end
   -- list-rules.sql marks an extra and an option: they are matched too.
   and r.additive = (m.shown_as like '%(extra, on top)%')
   and nullif(btrim(coalesce(r.option_key, '')), '') is not distinct from substring(m.shown_as from '[(]option ([^)]+)[)]')
   and (r.active_to is null or r.active_to >= c.end_day);

insert into cut_problem
select 'refuse', 'old rules', 'Unknown action "' || action || '" for ' || person || ' / ' || shown_as
       || ': write becomes step, keep or end.'
  from cut_old_rule where action not in ('becomes step', 'keep', 'end') and action not like '%TODO%';
insert into cut_problem
select 'refuse', 'old rules', person || ' / ' || shown_as || ': matches no rule of theirs in force on the cutover date'
       || ' (check the unit, amount, work type and applies against list-rules.sql).'
  from cut_rule_match
 where rate_id is null and profile_id is not null and not todo
 group by n, person, shown_as;
insert into cut_problem
select 'refuse', 'old rules', person || ' / ' || shown_as || ': becomes step, but '
       || coalesce('step "' || step || '" pays them nothing (no clinic price and no exception)', 'no step is named')
  from cut_rule_match m
 where action = 'becomes step' and coalesce(step, '') not like '%TODO%'
   and (stage_key is null or not exists (select 1 from cut_rate r where r.stage_key = m.stage_key
                                              and (r.profile_id is null or r.profile_id = m.profile_id)))
 group by n, person, shown_as, step;
-- A rule matched twice: two mapping rows say the same.
insert into cut_problem
select 'refuse', 'old rules', 'One rule is listed ' || count(*) || ' times: ' || string_agg(person || ' / ' || shown_as, '; ')
  from cut_rule_match where rate_id is not null group by rate_id having count(*) > 1;
-- A rule in force on the cutover date that the mapping does not list.
insert into cut_problem
select 'refuse', 'old rules', 'Not in mapping.sql (every rule in force on the cutover date must be listed): '
       || format('(%L, %L, %L, %s, %L, %L, ''TODO'', ''TODO'')',
            p.name,
            concat_ws(' ', r.amount || ' EUR',
                      case r.kind when 'hammas' then '/tooth' when 'too' then '/job' when 'protsent' then '%'
                                  when 'tund' then '/hour' when 'kuu' then '/month' else r.kind end,
                      coalesce(nullif(btrim(r.work_type), ''), 'all work types'),
                      case coalesce(r.applies_to, 'too') when 'disain' then '(design)' when 'mudel' then '(model)'
                                                        when 'muudatus' then '(remake)' end,
                      case when r.additive then '(extra, on top)' end,
                      case when nullif(btrim(coalesce(r.option_key, '')), '') is not null then '(option ' || r.option_key || ')' end),
            case r.kind when 'hammas' then 'tooth' when 'too' then 'job' when 'protsent' then 'percent'
                        when 'tund' then 'hour' when 'kuu' then 'month' else r.kind end,
            r.amount,
            coalesce(nullif(btrim(r.work_type), ''), 'all'),
            case coalesce(r.applies_to, 'too') when 'disain' then 'design' when 'mudel' then 'model'
                                              when 'muudatus' then 'remake' else 'work' end)
  from public.worker_rates r
  join cut_conf c on r.clinic_id = c.org
  join cut_people p on p.id = r.profile_id
 where (r.active_to is null or r.active_to >= c.cutover)
   and not exists (select 1 from cut_rule_match m where m.rate_id = r.id);
-- An hourly rule ended: hours are compared too, but say so.
insert into cut_problem
select 'note', 'old rules', m.person || ' / ' || m.shown_as || ': an hourly rule ends; their hours from the cutover on pay nothing.'
  from cut_rule_match m join public.worker_rates r on r.id = m.rate_id
 where r.kind = 'tund' and m.action in ('end', 'becomes step');

-- ---------------------------------------------------------------------------
-- 5. Payouts already made
-- ---------------------------------------------------------------------------
create temp table cut_paid as
select distinct p.profile_id,
       coalesce(l.line_key,
                case when l.work_hours_id is not null then 'hours:' || l.work_hours_id
                     when l.kind = 'kuu' and l.job_id is null then 'salary:' || p.period_start
                     when l.job_id is null then 'line:' || l.id
                     when l.revision_id is not null then 'rev:' || l.job_id || ':' || l.revision_id
                     else 'job:' || l.job_id end) as key,
       l.job_id, l.revision_id, l.line_key is null as guessed
  from public.worker_payouts p
  join cut_conf c on p.clinic_id = c.org
  join public.worker_payout_lines l on l.payout_id = p.id;
insert into cut_problem
select 'note', 'payouts', count(*) || ' payout line(s) made before line keys (sql/058) are read as the app reads most of them.'
  from cut_paid where guessed having count(*) > 0;

-- The precondition: nothing of the cutover month or later is in a payout yet.
insert into cut_problem
select 'refuse', 'payout', 'Already in a payout: ' || coalesce(pe.name, p.profile_id::text) || ', '
       || p.period_start || ' to ' || p.period_end || ' ('
       || case p.status when 'makstud' then 'paid' else 'confirmed' end || ', ' || p.total || ' EUR).'
       || ' Undo that payout in Pay first, or move the cutover.'
  from public.worker_payouts p
  join cut_conf c on p.clinic_id = c.org
  left join cut_people pe on pe.id = p.profile_id
 where p.period_end >= c.cutover;

-- ---------------------------------------------------------------------------
-- 6. The jobs
-- ---------------------------------------------------------------------------
create temp table cut_job as
select j.id, j.job_code, j.status, j.status = c.done_key as done,
       coalesce(j.kiirtoo, false) as kiirtoo,
       coalesce(j.hind, 0)::numeric as hind, coalesce(j.disain_hind, 0)::numeric as disain_hind,
       coalesce(j.mudel, false) as mudel, j.assigned_to, j.designed_by,
       j.valmis_kuupaev,
       coalesce(j.valmis_kuupaev, (j.valmis_aeg at time zone 'UTC')::date, j.kuupaev) as date_today,
       (select max(s.done_at) from public.job_stage s where s.job_id = j.id) as last_done_at,
       null::date as filled, null::date as date_after,
       exists (select 1 from cut_paid p
                where p.key ~ ('^(job|design|mudel):' || j.id || '$')
                   or p.key ~ ('^(extra|option):[^:]+:' || j.id || '$')) as held,
       false as switched,
       coalesce(jsonb_typeof(j.revisions) = 'array' and jsonb_array_length(j.revisions) > 0, false) as has_revisions,
       j.revisions
  from public.jobs j
  join cut_conf c on j.clinic_id = c.org
 where j.deleted_at is null;

-- Done with no completion date: the day its last step was done (Riga).
update cut_job set filled = (last_done_at at time zone 'Europe/Riga')::date
 where done and valmis_kuupaev is null and last_done_at is not null;
update cut_job set date_after = coalesce(valmis_kuupaev, filled, date_today);
-- Paid by step: completed on or after the cutover, or still open; never one
-- whose own pay is already in a payout.
update cut_job j set switched = not j.held and (not j.done or j.date_after >= c.cutover)
  from cut_conf c;

insert into cut_problem
select 'note', 'completion date', count(*) || ' done job(s) have no completion date and no step marked done: '
       || 'they keep the due date (or the day they arrived) as their pay date. ' || string_agg(coalesce(job_code, id::text), ', ')
  from cut_job where done and valmis_kuupaev is null and last_done_at is null having count(*) > 0;

-- Revisions are not in the comparison.
insert into cut_problem
select 'note', 'revisions', count(*) || ' revision(s) done in the month are not in the comparison (paid as today unless '
       || 'the rule paying them ends): ' || string_agg(distinct coalesce(j.job_code, j.id::text), ', ')
  from cut_job j cross join cut_conf c,
       jsonb_array_elements(j.revisions) r
 where j.has_revisions and coalesce(r ->> 'status', '') = c.done_key
   and left(coalesce(r ->> 'valmis_kuupaev', r ->> 'deadline', r ->> 'ts', ''), 10) between c.period_start::text and c.period_end::text
having count(*) > 0;

-- The work items, as the app reads them (types/job.ts jobWorkItems).
create or replace function pg_temp.cut_resolve(p_too text)
returns text language plpgsql stable as $$
declare
  v_needle text := lower(btrim(coalesce(p_too, '')));
  v text;
begin
  if v_needle = '' then return lower(U&'Muu / m\00E4\00E4ramata'); end if;
  select nimi into v from cut_types where lower(nimi) = v_needle order by ord limit 1;
  if v is not null then return lower(v); end if;
  select nimi into v from cut_types t
   where exists (select 1 from jsonb_array_elements_text(t.match) m where lower(m) = v_needle)
   order by ord limit 1;
  if v is not null then return lower(v); end if;
  select nimi into v from cut_types t
   where position(lower(nimi) in v_needle) > 0 or position(v_needle in lower(nimi)) > 0
      or exists (select 1 from jsonb_array_elements_text(t.match) m
                  where position(m in v_needle) > 0 or position(v_needle in m) > 0)
   order by length(nimi) desc, ord limit 1;
  if v is not null then return lower(v); end if;
  return lower(U&'Muu / m\00E4\00E4ramata');
end $$;

create temp table cut_item as
select j.id as job_id, i.ord,
       coalesce(i.e ->> 'too', '') as too,
       coalesce(i.e ->> 'hambad', '') as hambad,
       -- types/job.ts designTeeth: the marked subset of the item's teeth, else all.
       coalesce((select nullif(string_agg(btrim(t), ',' order by o), '')
                   from unnest(string_to_array(coalesce(i.e ->> 'hambad', ''), ',')) with ordinality as x(t, o)
                  where btrim(t) <> ''
                    and btrim(t) = any (select btrim(m) from unnest(string_to_array(coalesce(i.e ->> 'disain_hambad', ''), ',')) m
                                         where btrim(m) <> '')), coalesce(i.e ->> 'hambad', '')) as dteeth,
       -- types/job.ts workItemDesigner: its own when the key is there, else the job's.
       case when i.e ? 'designed_by'
            then case when (i.e ->> 'designed_by') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
                      then (i.e ->> 'designed_by')::uuid end
            else j.designed_by end as designer,
       case when jsonb_typeof(i.e -> 'valikud') = 'object' then i.e -> 'valikud' end as valikud,
       case when jsonb_typeof(i.e -> 'valikuTegijad') = 'object' then i.e -> 'valikuTegijad' end as tegijad,
       coalesce(i.e ->> 'framework', '') not in ('', 'false', '0', 'null') as framework,
       null::text as resolved, null::jsonb as opts
  from cut_job j
  join public.jobs jj on jj.id = j.id
  cross join lateral jsonb_array_elements(
         case when jsonb_typeof(jj.work_items) = 'array' and jsonb_array_length(jj.work_items) > 0 then jj.work_items
              when coalesce(jj.too, '') <> '' or coalesce(jj.hambad, '') <> ''
                then jsonb_build_array(jsonb_build_object('id', 'legacy', 'too', coalesce(jj.too, ''), 'hambad', coalesce(jj.hambad, '')))
              else '[]'::jsonb end) with ordinality as i(e, ord);
-- earnings.ts barChoice: a bar stands for its type's option, once.
update cut_item set resolved = pg_temp.cut_resolve(too),
                    opts = case when framework
                                then (select jsonb_build_object('framework', jsonb_build_array(t.raam))
                                        from cut_types t where t.nimi = cut_item.too and t.raam is not null
                                       order by t.ord limit 1)
                                else valikud end;

-- Who a job's own lines pay (shared/workflow/pay.ts jobPayees): the people of
-- its first stage with that pay kind, unless skipped or empty: then today's rule.
create temp table cut_payee as
select job_id, pay_role,
       case when skipped then null else people end as people
  from (select distinct on (s.job_id, s.pay_role) s.job_id, s.pay_role, s.skipped_at is not null as skipped,
               (select array_agg(distinct p.profile_id order by p.profile_id)
                  from public.job_stage_person p where p.job_stage_id = s.id) as people
          from public.job_stage s join cut_job j on j.id = s.job_id
         where s.pay_role in ('too', 'disain', 'mudel')
         order by s.job_id, s.pay_role, s.position) x;

-- ---------------------------------------------------------------------------
-- 7. The steps of switched jobs, and the lines they will get
-- ---------------------------------------------------------------------------
create temp table cut_switch_stage as
select s.id, s.job_id, s.stage_key
  from public.job_stage s join cut_job j on j.id = s.job_id
 where j.switched and not s.step_pay
   and pg_temp.cut_pays_by_step(s);

-- Saturday's sql/208 decides every step not done by the same rule, on every
-- job. On a job the cutover leaves on the old rules (its pay already in a
-- payout, or done before the cutover) it can still switch a step that was
-- never marked done (a board move jumps over it): paid by step if that step is
-- marked done later. Listed, to decide with Gary.
insert into cut_problem
select 'note', 'after 208', count(distinct j.id) || ' job(s) the cutover leaves on the old rules have steps not done that '
       || 'sql/208 will set to pay by step on Saturday (paid only if marked done later): '
       || string_agg(distinct coalesce(j.job_code, j.id::text), ', ')
  from public.job_stage s join cut_job j on j.id = s.job_id
 where not j.switched and s.done_at is null and not s.step_pay
   and not exists (select 1 from public.job_step_pay l join public.worker_payout_lines w on w.line_key = 'step:' || l.id::text
                    where l.job_stage_id = s.id)
   and pg_temp.cut_pays_by_step(s)
having count(*) > 0;

-- Done, not skipped, paid by step after the cutover, and with no line of its
-- own yet (a step that has one keeps it; none is paid twice).
create temp table cut_pay_stage as
select s.id, s.job_id, s.stage_key, s.done_at, s.started_by, s.done_by,
       (s.done_at at time zone 'Europe/Riga')::date as earned_on
  from public.job_stage s join cut_job j on j.id = s.job_id
 where j.switched and s.skipped_at is null and s.done_at is not null
   and (s.step_pay or s.id in (select id from cut_switch_stage))
   and not exists (select 1 from public.job_step_pay l where l.job_stage_id = s.id
                    and (l.source = 'auto' and l.voided_at is null or public.step_pay_frozen(l.id)));

-- public.make_step_pay, line by line: the step's people (else who started it,
-- else who marked it done), each priced by their own rate, the rush, the
-- split in whole cents.
create temp table cut_new_line as
with who as (
  select s.*, coalesce(
           (select array_agg(sp.profile_id order by sp.profile_id) from public.job_stage_person sp where sp.job_stage_id = s.id),
           case when s.started_by is not null then array[s.started_by]
                when s.done_by is not null then array[s.done_by] end) as people,
         case when exists (select 1 from public.job_stage_person sp where sp.job_stage_id = s.id) then 'people'
              when s.started_by is not null then 'started_by'
              when s.done_by is not null then 'done_by' end as payee_from
    from cut_pay_stage s
), each as (
  select w.id as stage_id, w.job_id, w.stage_key, w.earned_on, w.payee_from, x.p as profile_id, x.k,
         cardinality(w.people) as n,
         pg_temp.cut_step_amount(w.id, x.p) as full_amount,
         case when j.kiirtoo then coalesce((select pr.kiirtoo_kordaja from public.profiles pr where pr.id = x.p), 1) else 1 end as rush
    from who w join cut_job j on j.id = w.job_id
    cross join lateral unnest(w.people) with ordinality as x(p, k)
   where w.people is not null
)
select stage_id, job_id, stage_key, profile_id, earned_on, payee_from, n as people,
       round((round(full_amount * rush * 100)::bigint / n
              + case when k <= round(full_amount * rush * 100)::bigint % n then 1 else 0 end) / 100.0, 2) as amount
  from each
 where full_amount > 0
   and round(full_amount * rush * 100)::bigint / n
       + case when k <= round(full_amount * rush * 100)::bigint % n then 1 else 0 end > 0;

-- ---------------------------------------------------------------------------
-- 8. The old rules, today and after (the replaced ones end the day before)
-- ---------------------------------------------------------------------------
create temp table cut_wrate as
select st.state, r.id, r.profile_id, r.kind, coalesce(r.applies_to, 'too') as scope, r.amount::numeric as amount,
       coalesce((select array_agg(btrim(t)) from unnest(string_to_array(coalesce(r.work_type, ''), '|')) t where btrim(t) <> ''),
                '{}') as types,
       r.additive, nullif(btrim(coalesce(r.option_key, '')), '') as option_key, r.priority,
       r.active_from,
       case when st.state = 'after' and r.id in (select rate_id from cut_rule_match where action in ('end', 'becomes step'))
            then least(coalesce(r.active_to, 'infinity'::date), c.end_day) else r.active_to end as active_to,
       r.auto_hours, r.hours_per_day, coalesce(nullif(r.work_days, ''), '12345') as work_days
  from public.worker_rates r
  join cut_conf c on r.clinic_id = c.org
  cross join (values ('today'), ('after')) as st(state);

-- ---------------------------------------------------------------------------
-- 9. The month's pay, as lib/earnings.ts calculateEarnings works it out
-- ---------------------------------------------------------------------------
create or replace function pg_temp.cut_active(r cut_wrate, d date)
returns boolean language sql immutable as $$
  select (r.active_from is null or d >= r.active_from) and (r.active_to is null or d <= r.active_to)
$$;

/** earnings.ts rateCovers: the option (and who makes it), then the work type. */
create or replace function pg_temp.cut_covers(r cut_wrate, p_resolved text, p_too text, p_opts jsonb,
                                              p_doers jsonb, p_payee uuid)
returns boolean language plpgsql stable as $$
declare v_who text;
begin
  if r.option_key is not null then
    if jsonb_typeof(p_opts) is distinct from 'object' then return false; end if;
    if not exists (select 1 from jsonb_each(p_opts) e
                    where jsonb_typeof(e.value) = 'array' and e.value ? r.option_key) then
      return false;
    end if;
    if p_payee is not null then
      v_who := case when jsonb_typeof(p_doers) = 'object' then nullif(p_doers ->> r.option_key, '') end;
      if v_who is not null and lower(v_who) <> p_payee::text then return false; end if;
    end if;
  end if;
  if cardinality(r.types) = 0 then return true; end if;
  return exists (select 1 from unnest(r.types) w
                  where lower(w) = p_resolved or position(lower(w) in lower(coalesce(p_too, ''))) > 0);
end $$;

/** earnings.ts pickRateFor: the narrowest rule, then the highest priority. */
create or replace function pg_temp.cut_pick(p_state text, p_profile uuid, it jsonb, d date, p_scope text, p_payee uuid)
returns cut_wrate language plpgsql stable as $$
declare r cut_wrate;
begin
  select * into r from cut_wrate w
   where w.state = p_state and w.profile_id = p_profile and not w.additive
     and w.kind in ('hammas', 'too', 'protsent') and w.scope = p_scope
     and pg_temp.cut_active(w, d)
     and pg_temp.cut_covers(w, it ->> 'resolved', it ->> 'too', it -> 'opts', it -> 'tegijad', p_payee)
   order by (case when w.option_key is not null then 2 else 0 end + case when cardinality(w.types) > 0 then 1 else 0 end) desc,
            w.priority desc, w.id
   limit 1;
  return r;
end $$;

/** earnings.ts payProduction: each item matched on its own, pooled by rule. */
create or replace function pg_temp.cut_production(p_state text, p_profile uuid, p_items jsonb, d date, p_scope text,
                                                  p_price numeric, p_rush numeric, p_payee uuid)
returns numeric language plpgsql stable as $$
declare
  it      jsonb;
  r       cut_wrate;
  v_ids   uuid[] := '{}';
  v_kinds text[] := '{}';
  v_amts  numeric[] := '{}';
  v_teeth int[] := '{}';
  v_idx   int;
  v_t     int;
  v_match int := 0;
  v_sum   numeric := 0;
  i       int;
begin
  for it in select value from jsonb_array_elements(p_items) loop
    r := pg_temp.cut_pick(p_state, p_profile, it, d, p_scope, p_payee);
    if r.id is null then continue; end if;
    v_t := public.tooth_count(it ->> 'hambad');
    v_idx := array_position(v_ids, r.id);
    if v_idx is null then
      v_ids := v_ids || r.id; v_kinds := v_kinds || r.kind; v_amts := v_amts || r.amount; v_teeth := v_teeth || v_t;
    else
      v_teeth[v_idx] := v_teeth[v_idx] + v_t;
    end if;
    v_match := v_match + v_t;
  end loop;
  if cardinality(v_ids) = 0 then return null; end if;
  for i in 1 .. cardinality(v_ids) loop
    v_sum := v_sum + case v_kinds[i]
      when 'hammas' then v_teeth[i] * v_amts[i] * p_rush
      when 'too'    then v_amts[i] * p_rush
      else p_price * v_amts[i] / 100
           * case when v_match > 0 then v_teeth[i]::numeric / v_match else 1::numeric / cardinality(v_ids) end
    end;
  end loop;
  return round(v_sum, 2);
end $$;

/** earnings.ts payAdditive (p_doer null) and payOptionDoer (p_doer set). */
create or replace function pg_temp.cut_extras(p_state text, p_profile uuid, p_items jsonb, d date, p_scope text,
                                              p_price numeric, p_rush numeric, p_payee uuid, p_doer uuid)
returns table (rule_id uuid, amount numeric) language plpgsql stable as $$
declare
  r   cut_wrate;
  v_n int;
  v_t int;
  v_a numeric;
begin
  for r in select * from cut_wrate w
            where w.state = p_state and w.profile_id = p_profile and w.kind in ('hammas', 'too', 'protsent')
              and w.scope = p_scope and pg_temp.cut_active(w, d)
              and (case when p_doer is null then w.additive else w.option_key is not null end)
  loop
    if p_doer is null then
      select count(*), coalesce(sum(public.tooth_count(e ->> 'hambad')), 0) into v_n, v_t
        from jsonb_array_elements(p_items) e
       where pg_temp.cut_covers(r, e ->> 'resolved', e ->> 'too', e -> 'opts', e -> 'tegijad', p_payee);
    else
      select count(*), coalesce(sum(public.tooth_count(e ->> 'hambad')), 0) into v_n, v_t
        from jsonb_array_elements(p_items) e
       where lower(coalesce(e -> 'tegijad' ->> r.option_key, '')) = p_doer::text
         and pg_temp.cut_covers(r, e ->> 'resolved', e ->> 'too', e -> 'valikud', null, null);
    end if;
    if v_n = 0 then continue; end if;
    v_a := case r.kind when 'hammas' then v_t * r.amount * p_rush
                       when 'too' then r.amount * v_n * p_rush
                       else p_price * r.amount / 100 end;
    if v_a <= 0 then continue; end if;
    rule_id := r.id; amount := round(v_a, 2);
    return next;
  end loop;
end $$;

/** shared/workflow/pay.ts partOf: one person's part in whole cents (null people = today's rule, all of it). */
create or replace function pg_temp.cut_share(p_people uuid[], p_profile uuid, p_amount numeric)
returns numeric language plpgsql immutable as $$
declare v_n int; v_c bigint; v_k int; v_part bigint;
begin
  if p_amount is null or p_amount <= 0 then return null; end if;
  if p_people is null then return p_amount; end if;
  v_k := array_position(p_people, p_profile);
  if v_k is null then return null; end if;
  v_n := cardinality(p_people);
  if v_n = 1 then return p_amount; end if;
  v_c := round(p_amount * 100);
  v_part := v_c / v_n + case when v_k <= v_c % v_n then 1 else 0 end;
  if v_part <= 0 then return null; end if;
  return round(v_part / 100.0, 2);
end $$;

create temp table cut_line (state text, profile_id uuid, job_id uuid, key text, amount numeric, what text);

/** The job lines of the month, for every person, in one state. */
create or replace function pg_temp.cut_job_lines(p_state text)
returns void language plpgsql as $$
declare
  c        cut_conf;
  j        cut_job;
  d        date;
  v_items  jsonb;
  v_too    uuid[];
  v_dis    uuid[];
  v_mud    uuid[];
  p        uuid;
  v_tech   boolean;
  v_model  boolean;
  v_doer   boolean;
  v_ditems jsonb;
  v_rush   numeric;
  v_price  numeric;
  v_dprice numeric;
  v_share  numeric;
  v_all_t  int;
  v_sub_t  int;
  v_a      numeric;
  x        record;
begin
  select * into c from cut_conf;
  for j in select * from cut_job where done loop
    d := case when p_state = 'today' then j.date_today else j.date_after end;
    if d is null or d < c.period_start or d > c.period_end then continue; end if;
    select coalesce(jsonb_agg(jsonb_build_object('too', too, 'hambad', hambad, 'resolved', resolved, 'opts', opts,
                                                 'valikud', valikud, 'tegijad', tegijad) order by ord), '[]'::jsonb)
      into v_items from cut_item where job_id = j.id;
    v_too := (select people from cut_payee where job_id = j.id and pay_role = 'too');
    v_dis := (select people from cut_payee where job_id = j.id and pay_role = 'disain');
    v_mud := coalesce((select people from cut_payee where job_id = j.id and pay_role = 'mudel'), v_too);
    v_price := j.hind + j.disain_hind;

    for p in
      select distinct q from (
        select j.assigned_to as q
        union all select unnest(v_too) union all select unnest(v_dis) union all select unnest(v_mud)
        union all select designer from cut_item where job_id = j.id
        union all select (e.value #>> '{}')::uuid from cut_item i, jsonb_each(coalesce(i.tegijad, '{}'::jsonb)) e
                   where i.job_id = j.id and (e.value #>> '{}') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      ) z where q in (select id from cut_people)
    loop
      v_tech := coalesce(case when v_too is null then j.assigned_to = p else p = any (v_too) end, false);
      v_model := coalesce(case when v_mud is null then j.assigned_to = p else p = any (v_mud) end, false);
      v_doer := not v_tech and exists (select 1 from cut_item i, jsonb_each(coalesce(i.tegijad, '{}'::jsonb)) e
                                        where i.job_id = j.id and lower(e.value #>> '{}') = p::text);
      select coalesce(jsonb_agg(jsonb_build_object('too', too, 'hambad', dteeth, 'resolved', resolved, 'opts', opts,
                                                   'valikud', valikud) order by ord), '[]'::jsonb)
        into v_ditems from cut_item
       where job_id = j.id
         and (case when v_dis is null then designer = p else p = any (v_dis) end);
      v_rush := case when j.kiirtoo then (select rush from cut_people where id = p) else 1 end;

      -- earnings.ts priceShare: the design's part of the job's price.
      select coalesce(sum(public.tooth_count(hambad)), 0) into v_all_t from cut_item where job_id = j.id;
      select coalesce(sum(public.tooth_count(e ->> 'hambad')), 0) into v_sub_t from jsonb_array_elements(v_ditems) e;
      v_share := case when jsonb_array_length(v_ditems) = 0 then 0
                      when v_all_t = 0 then least(1, jsonb_array_length(v_ditems)::numeric
                                                     / greatest(1, (select count(*) from cut_item where job_id = j.id)))
                      else least(1, v_sub_t::numeric / v_all_t) end;
      v_dprice := (case when j.disain_hind <> 0 then j.disain_hind else j.hind end) * v_share;

      if v_tech and not exists (select 1 from cut_paid where profile_id = p and key = 'job:' || j.id) then
        v_a := pg_temp.cut_share(v_too, p, pg_temp.cut_production(p_state, p, v_items, d, 'too', v_price, v_rush, p));
        if v_a is not null then insert into cut_line values (p_state, p, j.id, 'job:' || j.id, v_a, 'work'); end if;
      end if;
      if jsonb_array_length(v_ditems) > 0 and not exists (select 1 from cut_paid where profile_id = p and key = 'design:' || j.id) then
        v_a := pg_temp.cut_share(v_dis, p, pg_temp.cut_production(p_state, p, v_ditems, d, 'disain', v_dprice, v_rush, null));
        if v_a is not null then insert into cut_line values (p_state, p, j.id, 'design:' || j.id, v_a, 'design'); end if;
      end if;
      if v_model and j.mudel and not exists (select 1 from cut_paid where profile_id = p and key = 'mudel:' || j.id) then
        v_a := pg_temp.cut_share(v_mud, p, pg_temp.cut_production(p_state, p,
                 case when jsonb_array_length(v_items) > 0 then v_items
                      else jsonb_build_array(jsonb_build_object('too', '', 'hambad', '', 'resolved', pg_temp.cut_resolve(''))) end,
                 d, 'mudel', v_price, v_rush, null));
        if v_a is not null then insert into cut_line values (p_state, p, j.id, 'mudel:' || j.id, v_a, 'model'); end if;
      end if;
      if v_tech then
        for x in select * from pg_temp.cut_extras(p_state, p, v_items, d, 'too', v_price, v_rush, p, null) loop
          continue when exists (select 1 from cut_paid where profile_id = p and key = 'extra:' || x.rule_id || ':' || j.id);
          v_a := pg_temp.cut_share(v_too, p, x.amount);
          if v_a is not null then insert into cut_line values (p_state, p, j.id, 'extra:' || x.rule_id || ':' || j.id, v_a, 'extra'); end if;
        end loop;
      end if;
      if jsonb_array_length(v_ditems) > 0 then
        for x in select * from pg_temp.cut_extras(p_state, p, v_ditems, d, 'disain', v_dprice, v_rush, null, null) loop
          continue when exists (select 1 from cut_paid where profile_id = p and key = 'extra:' || x.rule_id || ':' || j.id);
          v_a := pg_temp.cut_share(v_dis, p, x.amount);
          if v_a is not null then insert into cut_line values (p_state, p, j.id, 'extra:' || x.rule_id || ':' || j.id, v_a, 'design extra'); end if;
        end loop;
      end if;
      if v_doer then
        for x in select * from pg_temp.cut_extras(p_state, p, v_items, d, 'too', v_price, v_rush, null, p) loop
          continue when exists (select 1 from cut_paid where profile_id = p and key = 'option:' || x.rule_id || ':' || j.id);
          insert into cut_line values (p_state, p, j.id, 'option:' || x.rule_id || ':' || j.id, x.amount, 'option');
        end loop;
      end if;
    end loop;
  end loop;
end $$;

select pg_temp.cut_job_lines('today');
select pg_temp.cut_job_lines('after');

-- Step lines: those there are, and (after) those the cutover writes.
insert into cut_line
select st.state, l.profile_id, l.job_id, 'step:' || l.id, l.amount, 'step ' || l.stage_key
  from public.job_step_pay l
  join cut_conf c on l.org_id = c.org
  cross join (values ('today'), ('after')) as st(state)
 where l.voided_at is null and l.earned_on between c.period_start and c.period_end
   and l.profile_id in (select id from cut_people)
   and not exists (select 1 from cut_paid p where p.profile_id = l.profile_id and p.key = 'step:' || l.id);
insert into cut_line
select 'after', n.profile_id, n.job_id, 'new step:' || n.stage_id || ':' || n.profile_id, n.amount, 'step ' || n.stage_key
  from cut_new_line n join cut_conf c on n.earned_on between c.period_start and c.period_end;

-- Hours (the highest-priority hourly rule, on the days it is in force).
create temp table cut_hour_rate as
select distinct on (state, profile_id) state, id from cut_wrate where kind = 'tund'
 order by state, profile_id, priority desc, id;
insert into cut_line
select w.state, w.profile_id, null, 'hours:' || h.id, round(h.hours * w.amount, 2), 'hours'
  from cut_wrate w
  join cut_hour_rate hr on hr.state = w.state and hr.id = w.id
  join public.work_hours h on h.profile_id = w.profile_id
  join cut_conf c on h.work_date between c.period_start and c.period_end
 where w.profile_id in (select id from cut_people)
   and pg_temp.cut_active(w, h.work_date) and round(h.hours * w.amount, 2) > 0
   and not exists (select 1 from cut_paid p where p.profile_id = w.profile_id and p.key = 'hours:' || h.id);
insert into cut_line
select w.state, w.profile_id, null, 'auto:' || dd::date, round(w.hours_per_day * w.amount, 2), 'hours (calendar)'
  from cut_wrate w
  join cut_hour_rate hr on hr.state = w.state and hr.id = w.id
  cross join cut_conf c
  cross join lateral generate_series(c.period_start, c.period_end, interval '1 day') dd
 where w.auto_hours and coalesce(w.hours_per_day, 0) > 0
   and w.profile_id in (select id from cut_people)
   and not exists (select 1 from public.work_hours h where h.profile_id = w.profile_id and h.work_date = dd::date)
   and pg_temp.cut_active(w, dd::date)
   and position(extract(isodow from dd)::int::text in w.work_days) > 0
   and not exists (select 1 from cut_paid p where p.profile_id = w.profile_id and p.key = 'auto:' || dd::date);
drop table cut_hour_rate;
-- Salary (the highest-priority monthly rule in force at the month's start or end).
insert into cut_line
select w.state, w.profile_id, null, 'salary:' || c.period_start, round(w.amount, 2), 'salary'
  from cut_wrate w cross join cut_conf c
 where (w.state, w.id) in (select distinct on (w2.state, w2.profile_id) w2.state, w2.id
                             from cut_wrate w2 cross join cut_conf c2
                            where w2.kind = 'kuu'
                              and (pg_temp.cut_active(w2, c2.period_start) or pg_temp.cut_active(w2, c2.period_end))
                            order by w2.state, w2.profile_id, w2.priority desc, w2.id)
   and w.amount > 0 and w.profile_id in (select id from cut_people)
   and not exists (select 1 from cut_paid p where p.profile_id = w.profile_id and p.key = 'salary:' || c.period_start);

-- The report every part ends with (each part adds its own rows).
create temp table cut_report (
  sec int, section text, person text, job text, step text,
  today numeric, after numeric, change numeric, detail text);
