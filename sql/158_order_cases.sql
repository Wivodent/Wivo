-- ============================================================================
-- Wivo — migration 158: a Network order as a whole case (Wivo order v3)
-- Run AFTER sql/157. Then, as a SEPARATE query:  notify pgrst, 'reload schema';
-- ============================================================================
--
-- docs/ADD-JOB-PLAN.md §1, docs/WIVO-ORDER-FORMAT.md. The Network order form
-- uses the same tooth chart and case as the new-job form, so an order can say
-- what a case says: several items, each with its own work type, teeth, kind
-- of restoration, pontics, implants and what sits on them, shade, material
-- and a note. That is order version 3:
--
--   { format, version: 3, items: [ {work_type, teeth, options, implants,
--     abutment, restoration, pontics, shade, material, note}, … ],
--     shade, due, patient_ref, notes }
--
-- Still no patient record: patient_ref is the only reference, as in v1 / v2.
-- Versions 1 and 2 are taken exactly as before (the functions below are
-- 153's, with a version-3 branch added and nothing else changed).
--
--   order_case_problem(org, payload)   what is wrong with a v3 order, or null
--   client_catalog                     says the clinic takes order version 3,
--                                      and its tooth chart (28 or 32 teeth,
--                                      Settings -> Case setup), so the form
--                                      draws what the clinic's own form does
--   client_new_order                   takes v3; the order's work_type is its
--                                      first item's, the estimate the sum of
--                                      its items (one without a price: none),
--                                      "on request" when any item's type is
--   client_order_estimate              sums a v3 order's items
--   accept_order_with_price            a v3 order becomes ONE job with one
--                                      work item per item, written as the
--                                      new-job form writes them
--
-- A clinic's Edge Function checks orders with shared/network/order.ts (its
-- generated copy): deploy the functions after this migration, so the check
-- and the database agree. A client app that sends v3 only does so to a clinic
-- whose catalogue says order_version 3.
--
-- Read-only check after: sql/maintenance/check-order-cases.sql.
-- ============================================================================

set lock_timeout = '10s';

/**
 * A Wivo order of version 3 (sql/158, docs/WIVO-ORDER-FORMAT.md): what is
 * wrong with it, or null. A case of 1 to 20 items, each a work type from
 * this clinic's catalogue offered to clients, its teeth, options, implants
 * (among its teeth) and what sits on them, the kind of restoration, pontics
 * (among its teeth), a shade, a material and a note. No patient record: the
 * order's patient_ref stays the only reference.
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
  fdi constant text := '^([1-8][1-8](,[1-8][1-8])*)?$';
begin
  if exists (select 1 from jsonb_object_keys(p) k where k not in ('format', 'version', 'items', 'shade', 'due', 'patient_ref', 'notes')) then
    return 'Unknown field in the order';
  end if;
  if jsonb_typeof(p->'items') is distinct from 'array' or jsonb_array_length(p->'items') not between 1 and 20 then
    return 'An order of version 3 has 1 to 20 items';
  end if;
  if length(coalesce(p->>'notes', '')) > 2000 or length(coalesce(p->>'shade', '')) > 20 then
    return 'The order is too long';
  end if;
  for it in select x from jsonb_array_elements(p->'items') x loop
    if jsonb_typeof(it) <> 'object' then return 'An item is not right'; end if;
    if exists (select 1 from jsonb_object_keys(it) k
                where k not in ('work_type', 'teeth', 'options', 'implants', 'abutment', 'restoration', 'pontics', 'shade', 'material', 'note')) then
      return 'Unknown field in an item';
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
         'night_guard', 'splint', 'surgical_guide', 'tray', 'denture_full', 'denture_partial', 'wax_up', 'smile_design', 'other') then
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
  return null;
end;
$$;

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
  if coalesce(p_payload->>'version', '') = '3' then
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
      'order_version', 3,
      'tooth_chart', coalesce(v_chart, 28)
    )) order by t.ord)
      from jsonb_array_elements(v_types) with ordinality as t(wt, ord)
     where coalesce(btrim(wt->>'nimi'), '') <> '' and public.client_may_order(wt)), '[]'::jsonb);
end;
$$;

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
  if jsonb_typeof(p_payload) <> 'object' or p_payload->>'format' <> 'wivo-order' or coalesce(p_payload->>'version', '') not in ('1', '2', '3') then
    raise exception 'Not a Wivo order (v1, v2 or v3)' using errcode = '22023';
  end if;
  v_version := (p_payload->>'version')::int;
  -- Version 3 (sql/158): a case of several items, checked item by item.
  if v_version = 3 then
    v_problem := public.order_case_problem(c.org_id, p_payload);
    if v_problem is not null then raise exception '%', v_problem using errcode = '22023'; end if;
    v_type := btrim(p_payload->'items'->0->>'work_type');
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

create or replace function public.accept_order_with_price(p_order uuid, p_template uuid, p_price numeric, p_by uuid)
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
  if coalesce(o.payload->>'version', '') = '3' then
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
  perform public.audit(v_org, 'create', 'job:' || v_job, jsonb_build_object('from_order', o.id, 'price', p_price));
  return v_job;
end;
$$;

-- ── Who may run what ────────────────────────────────────────────────────────
do $$
declare f text;
begin
  foreach f in array array[
    'public.order_case_problem(uuid, jsonb)', 'public.client_order_estimate(uuid, uuid, jsonb)',
    'public.accept_order_with_price(uuid, uuid, numeric, uuid)'
  ] loop
    execute format('revoke execute on function %s from public, anon, authenticated', f);
  end loop;
  foreach f in array array['public.client_catalog(text)', 'public.client_new_order(text, jsonb)'] loop
    execute format('revoke execute on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;

select public.lock_anon_functions();
