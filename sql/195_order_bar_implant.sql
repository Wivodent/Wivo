-- ============================================================================
-- Wivo - migration 195: a bar priced per implant
-- Run this ON ITS OWN, in a separate query, AFTER 194.
-- Then, as a SEPARATE query:  notify pgrst, 'reload schema';
-- ============================================================================
--
-- docs/PLAN-FRAMEWORK.md section 6.2, docs/OPEN-QUESTIONS.md Q34 (Kevin,
-- 2026-12-04): the clinic chooses how a framework type (a shared bar) is
-- priced: per bar (the default), per unit of its span, or per implant that
-- carries it. Per implant is new. In the work type it is
--
--   "hinnaTyyp": "hammas", "raamYhik": "implant"
--
-- so a reader before this migration prices it per unit of the span, never
-- as free. No new column and no new table: work types are clinic_settings
-- JSON. Each function is its latest definition (sql/191), changed only as
-- said:
--
--   client_order_estimate   version 3 / 4: each bar is told how many
--                           implants carry it (the distinct implants of the
--                           items at its places, `_implants`, set here and
--                           never taken from the order); a bar of a type
--                           priced per implant is its price (tiers included)
--                           times that count. No implant: no estimate, the
--                           clinic quotes. Options stay per tooth of the span.
--   client_catalog          `framework_unit: "implant"` on such a type when
--                           the client sees prices, so the order form
--                           estimates the same.
--
-- Versions 1 to 4 are read exactly as before; nothing else changes. No new
-- function: lock_anon_functions() all the same. ASCII only.
-- Tests: sql/test/orderBarImplant.test.ts. Read-only check:
-- sql/maintenance/check-order-bar-implant.sql.
-- ============================================================================

set lock_timeout = '10s';

/** sql/158, with version 4 read as 3 (sql/191), and a bar priced per implant (sql/195). */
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
  v_items jsonb;
  v_qty int;
begin
  -- Version 3 (sql/158): a case is the sum of its items, each priced as an
  -- order of its own; one item without a price leaves the case without one.
  -- Version 4 (sql/191) as 3: a bar is an item, priced once by its type.
  if coalesce(p_payload->>'version', '') in ('3', '4') then
    v_total := 0;
    v_items := case when jsonb_typeof(p_payload->'items') = 'array' then p_payload->'items' else '[]'::jsonb end;
    for it in select x from jsonb_array_elements(v_items) x loop
      -- sql/195: a bar learns how many implants carry it: the distinct
      -- implants of the items at its places. Never what the order says.
      it := it - '_implants';
      if it ? 'framework' then
        it := it || jsonb_build_object('_implants', coalesce(array_length(array(
          select distinct btrim(t)
            from jsonb_array_elements_text(case when jsonb_typeof(it->'framework'->'on') = 'array' then it->'framework'->'on' else '[]'::jsonb end) pl,
                 unnest(string_to_array(nullif((case when pl ~ '^[0-9]{1,3}$' then v_items->(pl::int) end)->>'implants', ''), ',')) t
           where btrim(t) <> ''), 1), 0));
      end if;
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
  -- sql/195: a bar of a type priced per implant counts the implants that
  -- carry it (set by the case above), not the teeth of its span.
  v_qty := case when v_mode = 'hammas' and wt->>'raamYhik' = 'implant' and p_payload ? 'framework'
                then coalesce((p_payload->>'_implants')::int, 0) else v_teeth end;
  v_unit := public.client_unit_price(wt, v_factor, v_prices, v_qty);
  if v_unit is null or (v_mode = 'hammas' and v_qty = 0) then return null; end if;
  v_total := v_unit * case when v_mode = 'hammas' then v_qty else 1 end;
  for r in select id from jsonb_each(case when jsonb_typeof(p_payload->'options') = 'object' then p_payload->'options' else '{}'::jsonb end) g,
                          jsonb_array_elements_text(case when jsonb_typeof(g.value) = 'array' then g.value else '[]'::jsonb end) id loop
    v_total := v_total + coalesce((select p.price * case when p.unit = 'hammas' then v_teeth else 1 end
                                     from public.client_option_price(wt, lib, r.id, v_factor) p), 0);
  end loop;
  return round(v_total, 2);
end;
$$;

/** sql/158, saying order version 4 and which types are frameworks (sql/191), and a bar priced per implant (sql/195). */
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
      -- sql/195: a framework type priced per implant that carries the bar.
      'framework_unit', case when v_prices_on and coalesce(wt->>'raam', 'false') = 'true' and wt->>'hinnaTyyp' = 'hammas'
                              and wt->>'raamYhik' = 'implant' and public.client_price_form(wt) <> 'request' then 'implant' end,
      'tooth_chart', coalesce(v_chart, 28)
    )) order by t.ord)
      from jsonb_array_elements(v_types) with ordinality as t(wt, ord)
     where coalesce(btrim(wt->>'nimi'), '') <> '' and public.client_may_order(wt)), '[]'::jsonb);
end;
$$;

-- -- Who may run what (as sql/191) --------------------------------------------
revoke execute on function public.client_order_estimate(uuid, uuid, jsonb) from public, anon, authenticated;
revoke execute on function public.client_catalog(text) from public, anon, authenticated;
grant execute on function public.client_catalog(text) to service_role;

select public.lock_anon_functions();
