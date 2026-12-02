-- ============================================================================
-- Wivo - migration 168: bring a database that missed parts of 137, 155 and
-- 156 to the schema the migrations define. Changes no data.
-- Run AFTER sql/167. Then, as a SEPARATE query:  notify pgrst, 'reload schema';
-- Read-only check after: sql/maintenance/check-dentiks-schema-align.sql
-- ============================================================================
--
-- WHY (found on Dentiks by sql/checks/schema_check.sql after 157-167, 2026-12-02)
--
--   1. sql/156 was never run there. in_my_clinic() is missing and the step
--      rate write policy is still 155's, which calls is_clinic_member():
--      signed-in users may not run that function (sql/123), so every save of
--      a step rate fails, the owner's too. Part A below is 156 again.
--
--   2. sql/155 was pasted as Windows-1252 instead of UTF-8. Two functions
--      have a non-ASCII character in a comment inside their body, and those
--      characters arrived garbled: step_pay_amount ("qty x rate") and
--      convert_work_type_to_step ("type -> step rates"). Only the comments
--      differ; the code is the same, so no amount or conversion changed.
--      Part B restates both, word for word from 155, with those two comments
--      in plain ASCII so no paste can garble them again. This file is ASCII
--      only (sql/test/schemaAlign168.test.ts).
--
--   3. sql/137 was held back there (it waits until every machine calls
--      file-link) and then never run, so the storage read policy
--      job_files_select is still there: anyone signed in with a download grant
--      could sign a job-files link of their own, for any lifetime
--      (SECURITY-REVIEW-2026-11.md, S1). No app from 2.2.6 on uses it; every
--      download, preview and patient export asks file-link. Part C is 137
--      again.
--      BEFORE RUNNING: every machine of the clinic is on 2.2.6 or later
--      (Settings -> Updates). An older one would lose its previews.
--
-- On a database that already has all of this (a new clinic, a fresh build)
-- every part is a no-op: same function bodies, same policy, nothing to drop.
-- ============================================================================

set lock_timeout = '10s';

-- -- A. sql/156: in_my_clinic() and the step rate write policy ---------------

create or replace function public.in_my_clinic(p_profile uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.profiles
                  where id = p_profile and clinic_id = public.my_clinic_id() and role in ('owner', 'worker'))
$$;
revoke execute on function public.in_my_clinic(uuid) from public, anon;
grant execute on function public.in_my_clinic(uuid) to authenticated;

drop policy if exists "step_rate_manage" on public.step_rate;
create policy "step_rate_manage" on public.step_rate for all to authenticated
  using (org_id = public.my_clinic_id() and public.can_manage_payroll())
  with check (org_id = public.my_clinic_id() and public.can_manage_payroll()
              and (profile_id is null or public.in_my_clinic(profile_id)));

-- -- B. sql/155's two functions, comments in ASCII --------------------------
-- create or replace keeps who may run each (155: step_pay_amount nobody
-- signed in, convert_work_type_to_step authenticated); restated anyway.


create or replace function public.step_pay_amount(p_stage uuid, p_profile uuid)
returns table (unit text, qty numeric, rate numeric, amount numeric, detail jsonb)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  s        public.job_stage;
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
  select * into s from public.job_stage where id = p_stage;
  if s.id is null then return; end if;
  for it in select * from public.job_items(s.job_id) loop
    if s.work_item_ids is not null and not (coalesce(it->>'id', '') = any (s.work_item_ids)) then
      continue;
    end if;
    select * into r from public.step_rate_for(s.org_id, s.stage_key, it->>'too', p_profile);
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

  -- One unit throughout: its real count and rate. Several: one "mixed" line
  -- whose qty x rate still reaches the amount.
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
revoke execute on function public.step_pay_amount(uuid, uuid) from public, anon, authenticated;

create or replace function public.convert_work_type_to_step(
  p_type        text,
  p_label       text,
  p_templates   uuid[] default '{}',
  p_option_types text[] default '{}',
  p_group_name  text default 'Steps'
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_org     uuid := public.my_clinic_id();
  cs        public.clinic_settings;
  v_types   jsonb;
  v_type    jsonb;
  v_idx     int;
  v_stages  jsonb;
  v_key     text;
  v_base    text;
  v_n       int := 1;
  v_label   text := btrim(coalesce(p_label, ''));
  v_pricing jsonb;
  v_opts    jsonb;
  v_opt_id  text;
  v_rules   int := 0;
  v_rates   int := 0;
  v_tpl     uuid;
  v_last    int;
  v_added   int := 0;
  v_distinct int;
  v_name    text;
  v_wt      jsonb;
  v_groups  jsonb;
  v_gi      int;
  v_opt_n   int := 0;
begin
  if v_org is null or not (public.my_role() = 'owner' or public.is_org_admin()) then
    raise exception 'Only the owner or an admin can do this' using errcode = '42501';
  end if;
  if v_label = '' or length(v_label) > 60 then
    raise exception 'Give the step a name' using errcode = '22023';
  end if;
  select * into cs from public.clinic_settings where clinic_id = v_org for update;
  if cs.clinic_id is null then
    raise exception 'Settings not found' using errcode = '22023';
  end if;

  -- The work type.
  v_types := coalesce(cs.work_types, '[]'::jsonb);
  select (ord - 1)::int, e into v_idx, v_type
    from jsonb_array_elements(v_types) with ordinality as t(e, ord)
   where e->>'nimi' = p_type
   limit 1;
  if v_type is null then
    raise exception 'Work type not found' using errcode = '22023';
  end if;

  -- 1. The step: an existing one of the same name, else a new key.
  v_stages := coalesce(cs.pipeline_stages, '[]'::jsonb);
  select e->>'key' into v_key from jsonb_array_elements(v_stages) e
   where lower(btrim(e->>'label')) = lower(v_label) limit 1;
  if v_key is null then
    v_base := left(regexp_replace(regexp_replace(lower(v_label), '\s+', '_', 'g'), '[^a-z0-9_]', '', 'g'), 20);
    if v_base = '' then v_base := 'stage'; end if;
    v_key := v_base;
    while exists (select 1 from jsonb_array_elements(v_stages) e where e->>'key' = v_key) loop
      v_key := v_base || '_' || v_n;
      v_n := v_n + 1;
    end loop;
    if jsonb_array_length(v_stages) = 0 then
      v_stages := jsonb_build_array(jsonb_build_object('key', v_key, 'label', v_label, 'hex', '#A855F7',
        'color', 'text-purple-700', 'bg', 'bg-purple-100', 'border', 'border-purple-400'));
    else
      -- Before the last step, which is "done".
      select coalesce(jsonb_agg(e order by ord), '[]'::jsonb) into v_stages from (
        select e, ord::numeric from jsonb_array_elements(v_stages) with ordinality as t(e, ord)
        union all
        select jsonb_build_object('key', v_key, 'label', v_label, 'hex', '#A855F7',
                 'color', 'text-purple-700', 'bg', 'bg-purple-100', 'border', 'border-purple-400'),
               jsonb_array_length(v_stages) - 0.5
      ) x;
    end if;
  end if;

  -- 2. The work type, archived and off the client catalogue.
  v_types := jsonb_set(v_types, array[v_idx::text], v_type || jsonb_build_object('arhiivis', true, 'klientidele', false));

  -- 4. The customer price, as an option on the chosen work types.
  v_pricing := coalesce(cs.pricing, '{}'::jsonb);
  if (v_type ? 'hind') and jsonb_typeof(v_type->'hind') = 'number' and cardinality(coalesce(p_option_types, '{}')) > 0 then
    v_opt_id := 'step-' || v_key;
    v_opts := coalesce(v_pricing->'tooValikud', '[]'::jsonb);
    if not exists (select 1 from jsonb_array_elements(v_opts) o where o->>'id' = v_opt_id) then
      v_opts := v_opts || jsonb_build_array(jsonb_build_object(
        'id', v_opt_id, 'nimi', v_label, 'lisahind', (v_type->>'hind')::numeric,
        'yhik', case when v_type->>'hinnaTyyp' = 'hammas' then 'hammas' else 'too' end));
      v_pricing := jsonb_set(v_pricing, '{tooValikud}', v_opts);
    end if;
    foreach v_name in array p_option_types loop
      select (ord - 1)::int, e into v_gi, v_wt
        from jsonb_array_elements(v_types) with ordinality as t(e, ord)
       where e->>'nimi' = v_name and e->>'nimi' <> p_type limit 1;
      if v_wt is null then continue; end if;
      v_groups := coalesce(v_wt->'valikuGrupid', '[]'::jsonb);
      if exists (select 1 from jsonb_array_elements(v_groups) g where g->>'key' = 'steps') then
        select jsonb_agg(case when g->>'key' = 'steps' and not (g->'valikud' ? v_opt_id)
                              then jsonb_set(g, '{valikud}', coalesce(g->'valikud', '[]'::jsonb) || to_jsonb(v_opt_id))
                              else g end order by ord)
          into v_groups from jsonb_array_elements(v_groups) with ordinality as t(g, ord);
      else
        v_groups := v_groups || jsonb_build_array(jsonb_build_object(
          'key', 'steps', 'nimi', left(coalesce(nullif(btrim(p_group_name), ''), 'Steps'), 60),
          'mitu', true, 'valikud', jsonb_build_array(v_opt_id)));
      end if;
      v_types := jsonb_set(v_types, array[v_gi::text, 'valikuGrupid'], v_groups);
      v_opt_n := v_opt_n + 1;
      v_wt := null;
    end loop;
  end if;

  update public.clinic_settings
     set pipeline_stages = v_stages, work_types = v_types, pricing = v_pricing
   where clinic_id = v_org;

  -- 3. People's rules naming the type -> step rates.
  create temporary table if not exists pg_temp.convert_rules (profile_id uuid, unit text, amount numeric, priority int) on commit drop;
  truncate pg_temp.convert_rules;
  insert into pg_temp.convert_rules
  select r.profile_id, case when r.kind = 'hammas' then 'tooth' else 'job' end, r.amount, r.priority
    from public.worker_rates r
   where r.clinic_id = v_org
     and r.kind in ('hammas', 'too')
     and coalesce(r.applies_to, 'too') in ('too', 'disain', 'mudel')
     and coalesce(btrim(r.option_key), '') = ''
     and (r.active_to is null or r.active_to >= current_date)
     and lower(btrim(p_type)) = any (select lower(btrim(x)) from unnest(string_to_array(coalesce(r.work_type, ''), '|')) x);
  get diagnostics v_rules = row_count;
  if v_rules > 0 then
    select count(distinct (unit, amount)) into v_distinct from pg_temp.convert_rules;
    if v_distinct = 1 then
      insert into public.step_rate (org_id, stage_key, work_type, profile_id, unit, amount, created_by)
      select v_org, v_key, null, null, unit, amount, auth.uid() from pg_temp.convert_rules limit 1
      on conflict do nothing;
      get diagnostics v_rates = row_count;
    else
      insert into public.step_rate (org_id, stage_key, work_type, profile_id, unit, amount, created_by)
      select distinct on (profile_id) v_org, v_key, null, profile_id, unit, amount, auth.uid()
        from pg_temp.convert_rules order by profile_id, priority desc, amount desc
      on conflict do nothing;
      get diagnostics v_rates = row_count;
    end if;
  end if;

  -- 5. The chosen workflows (the default one follows the step list itself).
  foreach v_tpl in array coalesce(p_templates, '{}') loop
    if not exists (select 1 from public.workflow_template t where t.id = v_tpl and t.org_id = v_org) then
      continue;
    end if;
    if exists (select 1 from public.workflow_template_stage ts where ts.template_id = v_tpl and ts.stage_key = v_key) then
      continue;
    end if;
    select max(position) into v_last from public.workflow_template_stage where template_id = v_tpl;
    if v_last is null then
      insert into public.workflow_template_stage (org_id, template_id, stage_key, position)
      values (v_org, v_tpl, v_key, 0);
    else
      -- Make room before the last step without breaking unique (template, position).
      update public.workflow_template_stage set position = -(position + 1)
       where template_id = v_tpl and position >= v_last;
      update public.workflow_template_stage set position = -position
       where template_id = v_tpl and position < 0;
      insert into public.workflow_template_stage (org_id, template_id, stage_key, position)
      values (v_org, v_tpl, v_key, v_last);
    end if;
    update public.workflow_template set updated_at = now() where id = v_tpl;
    v_added := v_added + 1;
  end loop;

  perform public.audit(v_org, 'convert_step', 'work_type:' || p_type,
    jsonb_build_object('stage', v_key, 'rules', v_rules, 'rates', v_rates, 'templates', v_added,
                       'option', v_opt_id, 'option_types', v_opt_n));
  return jsonb_build_object('stage_key', v_key, 'rules', v_rules, 'rates', v_rates,
                            'templates', v_added, 'option_id', v_opt_id, 'option_types', v_opt_n);
end;
$$;
revoke execute on function public.convert_work_type_to_step(text, text, uuid[], text[], text) from public, anon;
grant execute on function public.convert_work_type_to_step(text, text, uuid[], text[], text) to authenticated;

-- -- C. sql/137: no storage read policy on job-files ------------------------

drop policy if exists "job_files_select" on storage.objects;

select public.lock_anon_functions();
