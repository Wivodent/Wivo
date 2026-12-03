-- ============================================================================
-- Wivo - migration 191: Network orders of version 4 (a shared bar)
-- Run AFTER sql/190. Then, as a SEPARATE query:  notify pgrst, 'reload schema';
-- ============================================================================
--
-- docs/PLAN-FRAMEWORK.md section 11, docs/WIVO-ORDER-FORMAT.md. A shared
-- framework (a metal / titanium bar) is a work item of its own under other
-- items of the job (`framework: { on: [item ids] }`, no migration for jobs).
-- A Network order says it as version 4: version 3, whose item may carry
--
--   "framework": { "on": [<places of the order's other items, 0-based>] }
--
-- with "restoration": "framework", its teeth the union of its items' teeth
-- (one jaw), its work type a framework type of the clinic (raam). Still no
-- patient record: patient_ref stays the only reference, and a bar adds no
-- free text.
--
-- Each function is its latest definition (158, 163), changed only as said:
--
--   order_case_problem        version 4: the `framework` key and kind, and
--                             the bar's rules (its items by place: others,
--                             not bars, each on one bar; its teeth; one jaw;
--                             a framework type)
--   client_order_estimate     version 4 as 3 (the bar is an item, priced once
--                             by its type: per job, or per tooth of its span)
--   client_catalog            order_version 4; `framework` and
--                             `framework_option` (raamValik) on a framework type
--   client_new_order          takes '4' (version 3's path); the order's work
--                             type is its first item's that is not a bar
--   accept_order_case         version 4 as 3, then each bar's places mapped
--                             to the new job items' ids (as order_flow_nodes
--                             maps the flow's); a place that is no other
--                             item is left out
--   quote_client_order        version 4's items, as 3's, for the flow check
--
-- Versions 1 to 3 are taken exactly as before. An app that sends version 4
-- does so only to a clinic whose catalogue says order_version 4 (this
-- migration), and only for a case with a bar. Deploy the Edge Function
-- network-client after this migration, so its check (shared/network/order.ts,
-- its generated copy) and the database agree.
--
-- No new table. Tests: sql/test/networkFramework.test.ts. Read-only check:
-- sql/maintenance/check-order-framework.sql.
-- ============================================================================

set lock_timeout = '10s';

/**
 * A Wivo order of version 3 or 4 (sql/158, sql/191): what is wrong with it,
 * or null. Version 4's items may be a shared bar on other items of the order.
 */
create or replace function public.order_case_problem(p_org uuid, p jsonb)
returns text
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  it jsonb;
  v_wt jsonb;
  v_teeth text[];
  v_implants text[];
  v_pontics text[];
  v_key text;
  v_v4 boolean := coalesce(p->>'version', '') = '4';
  v_n int;
  v_ord int;
  v_on jsonb;
  v_place jsonb;
  v_taken int[] := '{}';
  v_union text[];
  fdi constant text := '^([1-8][1-8](,[1-8][1-8])*)?$';
begin
  if exists (select 1 from jsonb_object_keys(p) k where k not in ('format', 'version', 'items', 'shade', 'due', 'patient_ref', 'notes')) then
    return 'Unknown field in the order';
  end if;
  if jsonb_typeof(p->'items') is distinct from 'array' or jsonb_array_length(p->'items') not between 1 and 20 then
    return 'A case order has 1 to 20 items';
  end if;
  if length(coalesce(p->>'notes', '')) > 2000 or length(coalesce(p->>'shade', '')) > 20 then
    return 'The order is too long';
  end if;
  for it in select x from jsonb_array_elements(p->'items') x loop
    if jsonb_typeof(it) <> 'object' then return 'An item is not right'; end if;
    if exists (select 1 from jsonb_object_keys(it) k
                where k not in ('work_type', 'teeth', 'options', 'implants', 'abutment', 'restoration', 'pontics', 'shade', 'material', 'note')
                  and not (v_v4 and k = 'framework')) then
      return 'Unknown field in an item';
    end if;
    -- sql/191: 'framework' is a bar of version 4, and a bar of version 4 is 'framework'.
    if coalesce(it->>'restoration' = 'framework', false) <> (v_v4 and it ? 'framework') then
      return 'The kind of restoration is not right';
    end if;
    v_wt := null;
    select x into v_wt from public.clinic_settings s, jsonb_array_elements(coalesce(s.work_types, '[]'::jsonb)) x
     where s.clinic_id = p_org and x->>'nimi' = btrim(coalesce(it->>'work_type', '')) limit 1;
    if v_wt is null or not public.client_may_order(v_wt) then
      return 'This work type is not in the clinic''s catalogue';
    end if;
    if jsonb_typeof(it->'teeth') is distinct from 'string' or it->>'teeth' !~ fdi then
      return 'Teeth are FDI numbers, comma-separated';
    end if;
    v_teeth := coalesce(string_to_array(nullif(it->>'teeth', ''), ','), '{}');
    if it ? 'options' and jsonb_typeof(it->'options') not in ('object', 'null') then return 'Options are an object'; end if;
    if it ? 'implants' and (jsonb_typeof(it->'implants') <> 'string' or it->>'implants' !~ fdi) then
      return 'Implants are FDI numbers, comma-separated';
    end if;
    v_implants := coalesce(string_to_array(nullif(it->>'implants', ''), ','), '{}');
    if not (v_implants <@ v_teeth) then return 'An implant is not one of the teeth'; end if;
    if it ? 'pontics' and (jsonb_typeof(it->'pontics') <> 'string' or it->>'pontics' !~ fdi) then
      return 'Pontics are FDI numbers, comma-separated';
    end if;
    v_pontics := coalesce(string_to_array(nullif(it->>'pontics', ''), ','), '{}');
    if not (v_pontics <@ v_teeth) then return 'A pontic is not one of the teeth'; end if;
    if it ? 'restoration' and jsonb_typeof(it->'restoration') <> 'null' and coalesce(it->>'restoration', '') not in (
         'crown', 'partial_crown', 'inlay', 'onlay', 'veneer', 'temporary', 'bridge', 'implant_crown', 'implant_bridge', 'bar',
         'night_guard', 'splint', 'surgical_guide', 'tray', 'denture_full', 'denture_partial', 'wax_up', 'smile_design', 'other', 'framework') then
      return 'The kind of restoration is not right';
    end if;
    if length(coalesce(it->>'shade', '')) > 20 or length(coalesce(it->>'material', '')) > 80 or length(coalesce(it->>'note', '')) > 500 then
      return 'The order is too long';
    end if;
    if jsonb_typeof(it->'abutment') = 'object' then
      if cardinality(v_implants) = 0 then return 'A screw / abutment needs an implant'; end if;
      if exists (select 1 from jsonb_object_keys(it->'abutment') ak where ak not in ('all', 'teeth'))
         or jsonb_typeof(it->'abutment'->'teeth') is distinct from 'object'
         or (it->'abutment'->>'all' is not null and length(btrim(it->'abutment'->>'all')) not between 1 and 60) then
        return 'The screw / abutment is not right';
      end if;
      for v_key in select jsonb_object_keys(it->'abutment'->'teeth') loop
        if not (v_key = any(v_implants)) or length(btrim(coalesce(it->'abutment'->'teeth'->>v_key, ''))) not between 1 and 60 then
          return 'The screw / abutment is not right';
        end if;
      end loop;
    elsif it ? 'abutment' and jsonb_typeof(it->'abutment') <> 'null' then
      return 'The screw / abutment is not right';
    end if;
  end loop;
  -- sql/191 (version 4): each bar is on 1 to 19 other items of the order, by
  -- their place (0-based), none of them a bar, each item on one bar at most;
  -- its teeth are the union of its items' teeth (as a set), on one jaw; its
  -- work type is a framework type (raam).
  if v_v4 then
    v_n := jsonb_array_length(p->'items');
    for it, v_ord in select x, (o - 1)::int from jsonb_array_elements(p->'items') with ordinality as t(x, o) loop
      continue when not (it ? 'framework');
      v_on := it->'framework'->'on';
      if jsonb_typeof(it->'framework') <> 'object'
         or exists (select 1 from jsonb_object_keys(it->'framework') fk where fk <> 'on')
         or jsonb_typeof(v_on) is distinct from 'array' or jsonb_array_length(v_on) not between 1 and 19 then
        return 'A bar names the items it is under';
      end if;
      for v_place in select e from jsonb_array_elements(v_on) e loop
        if jsonb_typeof(v_place) <> 'number' or (v_place #>> '{}') !~ '^[0-9]{1,2}$'
           or (v_place #>> '{}')::int >= v_n or (v_place #>> '{}')::int = v_ord
           or (p->'items'->((v_place #>> '{}')::int)) ? 'framework'
           or (v_place #>> '{}')::int = any(v_taken) then
          return 'A bar names the items it is under';
        end if;
        v_taken := v_taken || (v_place #>> '{}')::int;
      end loop;
      select coalesce(array_agg(distinct tooth), '{}') into v_union
        from jsonb_array_elements(v_on) e
        cross join lateral unnest(string_to_array(nullif(p->'items'->((e #>> '{}')::int)->>'teeth', ''), ',')) tooth;
      v_teeth := coalesce(string_to_array(nullif(it->>'teeth', ''), ','), '{}');
      if cardinality(v_union) = 0 or not (v_union <@ v_teeth and v_teeth <@ v_union) then
        return 'A bar''s teeth are its items'' teeth';
      end if;
      if exists (select 1 from unnest(v_teeth) tooth where tooth::int >= 31)
         and exists (select 1 from unnest(v_teeth) tooth where tooth::int < 31) then
        return 'A bar is on one jaw';
      end if;
      if not exists (select 1 from public.clinic_settings s, jsonb_array_elements(coalesce(s.work_types, '[]'::jsonb)) x
                      where s.clinic_id = p_org and x->>'nimi' = btrim(it->>'work_type') and coalesce(x->>'raam', 'false') = 'true') then
        return 'A bar''s work type is a framework type';
      end if;
    end loop;
  end if;
  return null;
end;
$$;

/** sql/158, with version 4 read as 3 (sql/191). */
create or replace function public.client_order_estimate(p_org uuid, p_customer uuid, p_payload jsonb)
returns numeric
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  wt jsonb;
  lib jsonb;
  v_factor numeric; v_prices jsonb;
  v_teeth int;
  v_mode text;
  v_unit numeric;
  v_total numeric;
  r record;
  it jsonb;
  v_item numeric;
begin
  -- Version 3 (sql/158): a case is the sum of its items, each priced as an
  -- order of its own; one item without a price leaves the case without one.
  -- Version 4 (sql/191) as 3: a bar is an item, priced once by its type.
  if coalesce(p_payload->>'version', '') in ('3', '4') then
    v_total := 0;
    for it in select x from jsonb_array_elements(case when jsonb_typeof(p_payload->'items') = 'array' then p_payload->'items' else '[]'::jsonb end) x loop
      v_item := public.client_order_estimate(p_org, p_customer, it);
      if v_item is null then return null; end if;
      v_total := v_total + v_item;
    end loop;
    return round(v_total, 2);
  end if;
  if coalesce((p_payload->>'custom')::boolean, false) then return null; end if;
  select x, coalesce(s.pricing->'tooValikud', '[]'::jsonb) into wt, lib
    from public.clinic_settings s, jsonb_array_elements(coalesce(s.work_types, '[]'::jsonb)) x
   where s.clinic_id = p_org and x->>'nimi' = p_payload->>'work_type' limit 1;
  if wt is null or public.client_price_form(wt) = 'request' then return null; end if;
  select factor, prices into v_factor, v_prices from public.client_pricing(p_customer);
  v_teeth := coalesce(array_length(array(select distinct t from unnest(string_to_array(nullif(p_payload->>'teeth', ''), ',')) t), 1), 0);
  v_mode := case when wt->>'hinnaTyyp' = 'hammas' then 'hammas' else 'too' end;
  v_unit := public.client_unit_price(wt, v_factor, v_prices, v_teeth);
  if v_unit is null or (v_mode = 'hammas' and v_teeth = 0) then return null; end if;
  v_total := v_unit * case when v_mode = 'hammas' then v_teeth else 1 end;
  for r in select id from jsonb_each(case when jsonb_typeof(p_payload->'options') = 'object' then p_payload->'options' else '{}'::jsonb end) g,
                          jsonb_array_elements_text(case when jsonb_typeof(g.value) = 'array' then g.value else '[]'::jsonb end) id loop
    v_total := v_total + coalesce((select p.price * case when p.unit = 'hammas' then v_teeth else 1 end
                                     from public.client_option_price(wt, lib, r.id, v_factor) p), 0);
  end loop;
  return round(v_total, 2);
end;
$$;

/** sql/158, saying order version 4 and which types are frameworks (sql/191). */
create or replace function public.client_catalog(p_session text)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  c public.network_client := public.network_session_client(p_session);
  v_types jsonb;
  v_library jsonb;
  v_prices_on boolean := coalesce((c.can_see->>'prices')::boolean, false);
  v_factor numeric; v_own jsonb;
  v_chart int;
begin
  -- The clinic's tooth chart (Settings -> Case setup): the order form draws the same.
  select case when pricing->>'toothChart' = '32' then 32 else 28 end into v_chart
    from public.clinic_settings where clinic_id = c.org_id;
  select coalesce(work_types, '[]'::jsonb), coalesce(pricing->'tooValikud', '[]'::jsonb)
    into v_types, v_library
    from public.clinic_settings where clinic_id = c.org_id;
  select factor, prices into v_factor, v_own from public.client_pricing(c.customer_id);
  return coalesce((
    select jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
      'name', wt->>'nimi',
      'teeth', case
        when wt->>'liik' in ('single', 'bridge') then 'tooth'
        when wt->>'liik' = 'arch' then 'arch'
        when wt->>'liik' = 'none' then 'none'
        when wt->>'hambaviis' in ('tooth', 'arch', 'none') then wt->>'hambaviis'
        else 'tooth' end,
      'groups', coalesce((
        select jsonb_agg(jsonb_build_object(
          'key', g->>'key', 'name', g->>'nimi', 'multi', coalesce((g->>'mitu')::boolean, false),
          'options', coalesce((
            select jsonb_agg(jsonb_strip_nulls(jsonb_build_object('id', o.id, 'name', coalesce(lib->>'nimi', o.id),
                     'price', case when v_prices_on and public.client_price_form(wt) <> 'request'
                                   then nullif((select p.price from public.client_option_price(wt, v_library, o.id, v_factor) p), 0) end,
                     'unit', case when v_prices_on and public.client_price_form(wt) <> 'request'
                                  and coalesce((select p.price from public.client_option_price(wt, v_library, o.id, v_factor) p), 0) > 0
                                  then (select p.unit from public.client_option_price(wt, v_library, o.id, v_factor) p) end)) order by o.ord)
              from jsonb_array_elements_text(coalesce(g->'valikud', '[]'::jsonb)) with ordinality as o(id, ord)
              left join lateral (select l from jsonb_array_elements(v_library) l where l->>'id' = o.id limit 1) x(lib) on true
             where coalesce((lib->>'arhiivis')::boolean, false) = false), '[]'::jsonb)) order by gi.ord)
          from jsonb_array_elements(coalesce(wt->'valikuGrupid', '[]'::jsonb)) with ordinality as gi(g, ord)), '[]'::jsonb),
      'price_form', case when v_prices_on then public.client_price_form(wt) end,
      'price', case when not v_prices_on then null
                    when public.client_price_form(wt) = 'from' then public.client_from_price(wt, v_factor, v_own)
                    when public.client_price_form(wt) = 'exact' then public.client_unit_price(wt, v_factor, v_own, 1) end,
      'unit', case when v_prices_on and public.client_price_form(wt) <> 'request' then coalesce(wt->>'hinnaTyyp', 'too') end,
      'liik', case when wt->>'liik' in ('single', 'bridge', 'arch', 'none') then wt->>'liik' end,
      'hambaviis', case when wt->>'hambaviis' in ('tooth', 'arch', 'none') then wt->>'hambaviis' end,
      'katalog', nullif(left(wt->>'katalog', 80), ''),
      'match', case when jsonb_typeof(wt->'match') = 'array' then (
        select jsonb_agg(left(m, 80)) from (select m from jsonb_array_elements_text(wt->'match') m limit 20) mm) end,
      'order_version', 4,
      -- sql/191: a framework type (a shared bar), and the option it stands for.
      'framework', case when coalesce(wt->>'raam', 'false') = 'true' then true end,
      'framework_option', case when coalesce(wt->>'raam', 'false') = 'true' then nullif(left(wt->>'raamValik', 80), '') end,
      'tooth_chart', coalesce(v_chart, 28)
    )) order by t.ord)
      from jsonb_array_elements(v_types) with ordinality as t(wt, ord)
     where coalesce(btrim(wt->>'nimi'), '') <> '' and public.client_may_order(wt)), '[]'::jsonb);
end;
$$;

/** sql/158, taking version 4 (sql/191). */
create or replace function public.client_new_order(p_session text, p_payload jsonb)
returns uuid
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  c public.network_client := public.network_session_client(p_session);
  v_id uuid;
  v_type text := btrim(coalesce(p_payload->>'work_type', ''));
  v_ref text := btrim(coalesce(p_payload->>'patient_ref', ''));
  v_due date;
  v_recent int;
  v_version int;
  v_teeth text[];
  v_implants text[];
  v_key text;
  v_custom boolean;
  v_wt jsonb;
  v_quote boolean;
  v_problem text;
begin
  if jsonb_typeof(p_payload) <> 'object' or p_payload->>'format' <> 'wivo-order' or coalesce(p_payload->>'version', '') not in ('1', '2', '3', '4') then
    raise exception 'Not a Wivo order (v1, v2, v3 or v4)' using errcode = '22023';
  end if;
  v_version := (p_payload->>'version')::int;
  -- Version 3 (sql/158): a case of several items, checked item by item.
  -- Version 4 (sql/191): the same, whose items may be a shared bar.
  if v_version >= 3 then
    v_problem := public.order_case_problem(c.org_id, p_payload);
    if v_problem is not null then raise exception '%', v_problem using errcode = '22023'; end if;
    -- The order's work type is its first item's that is not a bar (a bar comes after its items).
    v_type := coalesce(
      (select btrim(it->>'work_type') from jsonb_array_elements(p_payload->'items') with ordinality as t(it, ord)
        where not (it ? 'framework') order by ord limit 1),
      btrim(p_payload->'items'->0->>'work_type'));
    v_custom := false;
    v_quote := exists (select 1 from jsonb_array_elements(p_payload->'items') it
                         join public.clinic_settings s on s.clinic_id = c.org_id
                         cross join lateral jsonb_array_elements(coalesce(s.work_types, '[]'::jsonb)) x
                        where x->>'nimi' = btrim(it->>'work_type') and public.client_price_form(x) = 'request');
  else
  if exists (select 1 from jsonb_object_keys(p_payload) k
              where k not in ('format', 'version', 'work_type', 'teeth', 'options', 'shade', 'due', 'patient_ref', 'notes')
                and not (v_version = 2 and k in ('implants', 'abutment', 'custom'))) then
    raise exception 'Unknown field in the order' using errcode = '22023';
  end if;
  -- sql/153: "Other / custom request": a title of its own, outside the catalogue, always quoted.
  v_custom := v_version = 2 and coalesce(p_payload->>'custom', 'false') = 'true';
  if p_payload ? 'custom' and jsonb_typeof(p_payload->'custom') <> 'boolean' then
    raise exception 'custom is true or false' using errcode = '22023';
  end if;
  if v_custom then
    if length(v_type) not between 1 and 80 then raise exception 'A custom request has a title of 1 to 80 characters' using errcode = '22023'; end if;
    if length(btrim(coalesce(p_payload->>'notes', ''))) = 0 then raise exception 'A custom request says what is wanted' using errcode = '22023'; end if;
  else
    select x into v_wt from public.clinic_settings s, jsonb_array_elements(coalesce(s.work_types, '[]'::jsonb)) x
     where s.clinic_id = c.org_id and x->>'nimi' = v_type limit 1;
    -- Only a type offered to clients (sql/153).
    if v_wt is null or not public.client_may_order(v_wt) then
      raise exception 'This work type is not in the clinic''s catalogue' using errcode = '22023';
    end if;
  end if;
  if length(v_ref) not between 1 and 40 then
    raise exception 'The patient reference is 1 to 40 characters' using errcode = '22023';
  end if;
  if coalesce(p_payload->>'teeth', '') !~ '^([1-8][1-8](,[1-8][1-8])*)?$' then
    raise exception 'Teeth are FDI numbers, comma-separated' using errcode = '22023';
  end if;
  if length(coalesce(p_payload->>'notes', '')) > 2000 or length(coalesce(p_payload->>'shade', '')) > 20 then
    raise exception 'The order is too long' using errcode = '22023';
  end if;
  if p_payload ? 'options' and jsonb_typeof(p_payload->'options') not in ('object', 'null') then
    raise exception 'Options are an object' using errcode = '22023';
  end if;
  -- Version 2: the implants are among the teeth; a screw / abutment only for implants.
  if v_version = 2 then
    v_teeth := string_to_array(nullif(coalesce(p_payload->>'teeth', ''), ''), ',');
    if jsonb_typeof(p_payload->'implants') is distinct from 'string'
       or coalesce(p_payload->>'implants', '') !~ '^([1-8][1-8](,[1-8][1-8])*)?$' then
      raise exception 'Implants are FDI numbers, comma-separated' using errcode = '22023';
    end if;
    v_implants := coalesce(string_to_array(nullif(p_payload->>'implants', ''), ','), '{}');
    if not (v_implants <@ coalesce(v_teeth, '{}')) then
      raise exception 'An implant is not one of the teeth' using errcode = '22023';
    end if;
    if jsonb_typeof(p_payload->'abutment') = 'object' then
      if cardinality(v_implants) = 0 then raise exception 'A screw / abutment needs an implant' using errcode = '22023'; end if;
      if exists (select 1 from jsonb_object_keys(p_payload->'abutment') ak where ak not in ('all', 'teeth'))
         or jsonb_typeof(p_payload->'abutment'->'teeth') is distinct from 'object'
         or (p_payload->'abutment'->>'all' is not null and length(btrim(p_payload->'abutment'->>'all')) not between 1 and 60) then
        raise exception 'The screw / abutment is not right' using errcode = '22023';
      end if;
      for v_key in select jsonb_object_keys(p_payload->'abutment'->'teeth') loop
        if not (v_key = any(v_implants)) or length(btrim(coalesce(p_payload->'abutment'->'teeth'->>v_key, ''))) not between 1 and 60 then
          raise exception 'The screw / abutment is not right' using errcode = '22023';
        end if;
      end loop;
    elsif p_payload ? 'abutment' and jsonb_typeof(p_payload->'abutment') <> 'null' then
      raise exception 'The screw / abutment is not right' using errcode = '22023';
    end if;
  end if;
  end if;
  if length(v_ref) not between 1 and 40 then
    raise exception 'The patient reference is 1 to 40 characters' using errcode = '22023';
  end if;
  if nullif(p_payload->>'due', '') is not null then
    if p_payload->>'due' !~ '^\d{4}-\d{2}-\d{2}$' then raise exception 'The due date is YYYY-MM-DD' using errcode = '22023'; end if;
    v_due := (p_payload->>'due')::date;
  end if;
  -- A client sends orders, not a flood: at most 60 an hour.
  select count(*) into v_recent from public.client_order where client_id = c.id and created_at > now() - interval '1 hour';
  if v_recent >= 60 then raise exception 'Too many orders in an hour' using errcode = '54000'; end if;

  v_ref := public.ref_claim(c.org_id, public.ref_party_of(c), c.display_name, v_ref, 'order');

  -- sql/153: what it comes to at the client's prices; on request and custom requests wait for the clinic's price.
  if v_version < 3 then v_quote := v_custom or public.client_price_form(v_wt) = 'request'; end if;
  insert into public.client_order (org_id, client_id, format_version, payload, work_type, patient_ref, due, estimated_price, price_state)
  values (c.org_id, c.id, v_version, jsonb_set(p_payload, '{patient_ref}', to_jsonb(v_ref)), v_type, v_ref, v_due,
          case when not v_quote then public.client_order_estimate(c.org_id, c.customer_id, p_payload) end,
          case when v_quote then 'needs_quote' else 'estimated' end)
  returning id into v_id;
  perform public.notify_order_handlers(c.org_id, 'client_order', jsonb_build_object('order', v_id));
  return v_id;
end;
$$;

/** sql/163, with version 4: each bar's items by place become the new item ids (sql/191). */
create or replace function public.accept_order_case(p_order uuid, p_template uuid, p_price numeric, p_by uuid, p_flow jsonb, p_item_prices jsonb)
returns uuid
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  v_org uuid := (select org_id from public.client_order where id = p_order);
  o public.client_order;
  c public.network_client;
  v_job uuid;
  v_code text;
  v_first text;
  v_template uuid;
  v_kind text;
  f record;
  v_file uuid;
  n int := 0;
  v_items jsonb;
  v_hambad text;
  v_shade text;
  v_flow jsonb;
  v_status text;
begin
  select * into o from public.client_order where id = p_order and org_id = v_org for update;
  if o.id is null then raise exception 'Order not found' using errcode = '42501'; end if;
  if o.status <> 'received' then raise exception 'This order is already decided' using errcode = '22023'; end if;
  select * into c from public.network_client where id = o.client_id;
  v_template := coalesce(p_template, public.default_template(v_org));
  if not exists (select 1 from public.workflow_template where id = v_template and org_id = v_org and archived_at is null) then
    raise exception 'No such template' using errcode = '22023';
  end if;
  select stage_key into v_first from public.workflow_template_stage where template_id = v_template order by position limit 1;
  v_first := coalesce(v_first, (public.stage_order(v_org))[1]);
  select kind into v_kind from public.customers where id = c.customer_id;

  -- The work items. Version 3 (sql/158): one per item of the case, with what
  -- the new-job form writes (the kind, pontics, material, shade, note); the
  -- job's teeth are all of theirs, its shade the order's or the first item's.
  -- Version 4 (sql/191) as 3, then each bar's items mapped below.
  if coalesce(o.payload->>'version', '') in ('3', '4') then
    select jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
             'id', gen_random_uuid()::text, 'too', btrim(it->>'work_type'), 'hambad', coalesce(it->>'teeth', ''),
             'valikud', case when jsonb_typeof(it->'options') = 'object' and it->'options' <> '{}'::jsonb then it->'options' end,
             'implantaadid', nullif(it->>'implants', ''),
             'kruvi', nullif(btrim(it->'abutment'->>'all'), ''),
             'kruvid', case when jsonb_typeof(it->'abutment'->'teeth') = 'object'
                             and it->'abutment'->'teeth' <> '{}'::jsonb then it->'abutment'->'teeth' end,
             'restoration', nullif(it->>'restoration', ''),
             'pontics', nullif(it->>'pontics', ''),
             'bridge', case when it->>'restoration' in ('bridge', 'implant_bridge', 'bar') then true end,
             'materjal', nullif(btrim(it->>'material'), ''),
             'shade', case when nullif(btrim(it->>'shade'), '') is not null then jsonb_build_object('base', btrim(it->>'shade')) end,
             'note', nullif(btrim(it->>'note'), ''))) order by t.ord)
      into v_items
      from jsonb_array_elements(o.payload->'items') with ordinality as t(it, ord);
    select string_agg(tooth, ',' order by first_seen) into v_hambad
      from (select tooth, min(t.ord * 100 + tt.pos) as first_seen
              from jsonb_array_elements(o.payload->'items') with ordinality as t(it, ord)
              cross join lateral unnest(string_to_array(nullif(it->>'teeth', ''), ',')) with ordinality as tt(tooth, pos)
             group by tooth) x;
    v_shade := coalesce(nullif(o.payload->>'shade', ''), nullif(btrim(o.payload->'items'->0->>'shade'), ''));
  else
    v_items := jsonb_build_array(jsonb_strip_nulls(jsonb_build_object(
            'id', gen_random_uuid()::text, 'too', o.work_type, 'hambad', coalesce(o.payload->>'teeth', ''),
            'valikud', case when jsonb_typeof(o.payload->'options') = 'object' and o.payload->'options' <> '{}'::jsonb
                            then o.payload->'options' end,
            -- sql/141 (order v2): where the implants are, and what sits on them,
            -- exactly as the new-job form writes them (WorkItem.implantaadid, kruvi, kruvid).
            'implantaadid', nullif(o.payload->>'implants', ''),
            'kruvi', nullif(btrim(o.payload->'abutment'->>'all'), ''),
            'kruvid', case when jsonb_typeof(o.payload->'abutment'->'teeth') = 'object'
                            and o.payload->'abutment'->'teeth' <> '{}'::jsonb then o.payload->'abutment'->'teeth' end)));
    v_hambad := nullif(o.payload->>'teeth', '');
    v_shade := nullif(o.payload->>'shade', '');
  end if;

  -- sql/191 (version 4): a bar's items, named by their place in the order, become
  -- the new job items' ids (as order_flow_nodes does for the flow); the bar is
  -- 'framework' and never a bridge. A place that is not another item of the
  -- order is left out (the order was checked when it came in; this never trusts it).
  if coalesce(o.payload->>'version', '') = '4' then
    select jsonb_agg(case when jsonb_typeof(p.it->'framework') = 'object'
             then (t.x - 'bridge') || jsonb_build_object('restoration', 'framework', 'framework', jsonb_build_object('on',
                    (select coalesce(jsonb_agg(v_items -> ((e #>> '{}')::int) -> 'id' order by q.n), '[]'::jsonb)
                       from jsonb_array_elements(case when jsonb_typeof(p.it->'framework'->'on') = 'array'
                                                      then p.it->'framework'->'on' else '[]'::jsonb end) with ordinality as q(e, n)
                      where jsonb_typeof(e) = 'number' and (e #>> '{}') ~ '^[0-9]{1,2}$'
                        and (e #>> '{}')::int < jsonb_array_length(v_items) and (e #>> '{}')::int <> t.ord - 1
                        and not ((o.payload->'items'->((e #>> '{}')::int)) ? 'framework'))))
             else t.x end order by t.ord)
      into v_items
      from jsonb_array_elements(v_items) with ordinality as t(x, ord)
      join jsonb_array_elements(o.payload->'items') with ordinality as p(it, pord) on p.pord = t.ord;
  end if;

  -- sql/163: a case order is never made into a job without a price (the Accept price-0 bug).
  if coalesce(o.payload->>'version', '') in ('3', '4') and coalesce(p_price, 0) <= 0 then
    raise exception 'A case order is accepted with a price above 0' using errcode = '22023';
  end if;
  -- sql/163: each item's price, when the app worked them out; they add up to the job's.
  if p_item_prices is not null then
    if jsonb_typeof(p_item_prices) <> 'array' or jsonb_array_length(p_item_prices) <> jsonb_array_length(v_items)
       or exists (select 1 from jsonb_array_elements(p_item_prices) x where jsonb_typeof(x) <> 'number' or (x #>> '{}')::numeric < 0)
       or (select round(sum((x #>> '{}')::numeric), 2) from jsonb_array_elements(p_item_prices) x) is distinct from round(p_price, 2) then
      raise exception 'The items'' prices do not add up to the price' using errcode = '22023';
    end if;
    select jsonb_agg(t.it || jsonb_build_object('hind', round((p_item_prices ->> (t.ord::int - 1))::numeric, 2)) order by t.ord)
      into v_items from jsonb_array_elements(v_items) with ordinality as t(it, ord);
  end if;
  -- sql/163: the flow the app built from each item's work type (as Add Job does), its items by their place.
  if p_flow is not null then
    v_flow := public.order_flow_nodes(v_items, p_flow);
    select e->>'stage_key' into v_status from jsonb_array_elements(v_flow) with ordinality as t(e, ord)
     where coalesce(e->'skipped', 'false'::jsonb) <> 'true'::jsonb order by ord limit 1;
    if v_status is null then
      raise exception 'At least one step of the flow is not skipped' using errcode = '22023';
    end if;
    v_first := v_status;
    perform set_config('wivo.job_flow', v_flow::text, true);
  end if;

  -- The order's reference is given out already: the jobs trigger keeps it on this job (sql/140).
  perform set_config('wivo.reference_from_order', o.patient_ref, true);
  insert into public.jobs (clinic_id, status, kuupaev, valmis_kuupaev, patsient, too, hambad, varv, kirjeldus,
                           customer_id, customer_ref, work_items, template_id, order_source, hind)
  values (v_org, v_first, current_date, o.due, o.patient_ref, o.work_type,
          v_hambad, v_shade, nullif(o.payload->>'notes', ''),
          c.customer_id, o.patient_ref,
          v_items,
          v_template, case when v_kind = 'clinic' then 'clinic' else 'person' end, p_price)
  returning id, job_code into v_job, v_code;
  perform set_config('wivo.reference_from_order', '', true);
  perform set_config('wivo.job_flow', '', true);

  for f in select * from public.client_order_file where order_id = o.id and completed_at is not null order by created_at loop
    n := n + 1;
    insert into public.job_file (job_id, org_id, type, sha256, size, mime_type, file_name, storage_path, completed_at)
    values (v_job, v_org,
            case when lower(f.file_name) ~ '\.(stl|ply|obj|dcm|3oxz)$' then 'scan'
                 when lower(f.file_name) ~ '\.(jpe?g|png|heic|webp)$' then 'photo' else 'other' end,
            f.sha256, f.size, f.mime_type,
            coalesce(v_code, 'order') || ' ' || n || coalesce(substring(f.file_name from '(\.[A-Za-z0-9]{1,8})$'), ''),
            f.storage_path, now())
    returning id into v_file;
    update public.client_order_file set job_file_id = v_file where id = f.id;
  end loop;

  update public.client_order set status = 'accepted', job_id = v_job, decided_at = now(), decided_by = p_by,
         price = p_price, price_state = case when price_state = 'approved' then 'approved' when p_price is not null then 'confirmed' else price_state end
   where id = o.id;
  perform public.audit(v_org, 'create', 'job:' || v_job, jsonb_build_object('from_order', o.id, 'price', p_price, 'flow', p_flow is not null));
  return v_job;
end;
$$;
revoke execute on function public.accept_order_case(uuid, uuid, numeric, uuid, jsonb, jsonb) from public, anon, authenticated;

/** sql/163, with version 4's items (sql/191). */
create or replace function public.quote_client_order(p_order uuid, p_price numeric, p_template uuid, p_flow jsonb)
returns void
language plpgsql
volatile
security definer
set search_path = public
as $$
declare o public.client_order;
begin
  if not public.may_decide_orders() then raise exception 'Network orders is needed' using errcode = '42501'; end if;
  select * into o from public.client_order where id = p_order and org_id = public.my_org_id() for update;
  if o.id is null then raise exception 'Order not found' using errcode = '42501'; end if;
  if o.status <> 'received' then raise exception 'This order is already decided' using errcode = '22023'; end if;
  if p_price is null or p_price <= 0 or p_price > 9999999 then raise exception 'A price is more than 0' using errcode = '22023'; end if;
  if p_template is not null and not exists (select 1 from public.workflow_template where id = p_template and org_id = o.org_id and archived_at is null) then
    raise exception 'No such template' using errcode = '22023';
  end if;
  if p_flow is not null then
    -- Checked now, so the client's approval cannot fail on it later.
    perform public.order_flow_nodes(
      (select coalesce(jsonb_agg(jsonb_build_object('id', 'x' || t.ord)), '[]'::jsonb)
         from jsonb_array_elements(case when coalesce(o.payload->>'version', '') in ('3', '4') then o.payload->'items' else '[{}]'::jsonb end)
              with ordinality as t(it, ord)),
      p_flow);
  end if;
  update public.client_order set price = round(p_price, 2), price_state = 'quoted', quote_template = p_template,
         quote_flow = p_flow, quoted_at = now(), quoted_by = auth.uid(), price_decided_at = null
   where id = o.id;
  perform public.notify_client(o.org_id, o.client_id, o.id, 'quoted', to_char(round(p_price, 2), 'FM9999990.00'));
  perform public.audit(o.org_id, 'update', 'client_order:' || o.id, jsonb_build_object('quoted', round(p_price, 2)));
end;
$$;
revoke execute on function public.quote_client_order(uuid, numeric, uuid, jsonb) from public, anon;
grant execute on function public.quote_client_order(uuid, numeric, uuid, jsonb) to authenticated;

-- -- Who may run what (as sql/158) --------------------------------------------
do $$
declare f text;
begin
  foreach f in array array['public.order_case_problem(uuid, jsonb)', 'public.client_order_estimate(uuid, uuid, jsonb)'] loop
    execute format('revoke execute on function %s from public, anon, authenticated', f);
  end loop;
  foreach f in array array['public.client_catalog(text)', 'public.client_new_order(text, jsonb)'] loop
    execute format('revoke execute on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;

select public.lock_anon_functions();
