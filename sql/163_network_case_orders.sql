-- ============================================================================
-- Wivo — migration 163: Network orders and the new case model
-- Run AFTER sql/162. Then, as a SEPARATE query:  notify pgrst, 'reload schema';
-- ============================================================================
--
-- Kevin, 2026-11-30 (before the Dentiks release): the Wivo Network end to end
-- with the case model (order v3, items, the flow, step pay, step threads).
-- docs/WORK-STEPS-PLAN.md §7 and §14.11, docs/PLAN-NETWORK-1.md.
--
-- 1. network.orders (planned as §7). Seeing, accepting, quoting, pricing,
--    rejecting and messaging Network orders needs it: may_handle_orders()
--    and may_decide_orders(). Owners and organisation admins have it without a
--    grant (has_perm_or_admin); the secretary preset gets it. This migration
--    grants it to every member whose grants are exactly the secretary preset
--    (jobs.read and nothing else). Everyone else who saw orders through
--    jobs.read / jobs.write LOSES ACCESS until granted: the read-only check
--    sql/maintenance/check-network-case-orders.sql lists them by name. Mark as
--    sent stays on jobs.write (it writes the job; the job's own rules).
-- 2. Accepting builds the flow. accept_client_order and quote_client_order
--    take the flow the app built from each item's work type, exactly as Add
--    Job builds it (its template, the default doers), with the items named by
--    their place in the order ("0", "1" …): order_flow_nodes() turns them into
--    the job's item ids. A quote keeps it (client_order.quote_flow) for when
--    the client approves. Without a flow (older builds): the template's plan,
--    as before.
-- 3. Prices. A price is above 0: accept and quote refuse 0 (the Accept
--    price-0 bug); a case order (v3) is never made into a job without a price.
--    The app may send the price of each item (the client's price book); they
--    must add up to the price, and each work item keeps its own (`hind`).
-- 4. Invoices: the automatic invoice writes one line per item, with its teeth
--    and price, when the items' prices add up to the job's; otherwise one line
--    for the job as before. Credit notes copy lines as before.
-- 5. Ready for the client on a flow job: every step done or skipped counts as
--    ready even when the flow does not end on the clinic's last step
--    (job_work_ready; client_order_status; the 'ready' notice from the last
--    step marked done).
-- 6. Files from the client: job_files() says from_client; a file the client
--    sends after the order was accepted lands in the job's Files too.
--
-- Not changed: messages from the client stay in client_order_message, never in
-- a step thread (job_thread reads only messages). Not in scope: a flow step
-- handed to a Network partner (3.0).
--
-- Tests: sql/test/networkCaseOrders.test.ts. Read-only check:
-- sql/maintenance/check-network-case-orders.sql.
-- ============================================================================

set lock_timeout = '10s';

-- ── 1. network.orders ───────────────────────────────────────────────────────

/** May the caller see and answer this clinic's Network orders? network.orders, or an owner or admin. */
create or replace function public.may_handle_orders(p_org uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select p_org is not null and p_org = public.my_org_id() and public.has_perm_or_admin('network.orders')
$$;

/** May the caller accept, quote, price and reject this clinic's Network orders? */
create or replace function public.may_decide_orders()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.has_perm_or_admin('network.orders')
$$;
revoke execute on function public.may_decide_orders() from public, anon, authenticated;

-- The secretary preset (exactly jobs.read) gets network.orders.
insert into public.worker_permissions (profile_id, clinic_id, permission, granted)
select w.profile_id, w.clinic_id, 'network.orders', true
  from public.worker_permissions w
 group by w.profile_id, w.clinic_id
having array_agg(w.permission order by w.permission) filter (where w.granted) = array['jobs.read']
on conflict (profile_id, permission) do nothing;

-- ── 2. The flow an order is accepted with ───────────────────────────────────

alter table public.client_order add column if not exists quote_flow jsonb;

/**
 * A flow as the app sends it for an order, its items named by their place in
 * the order ("0", "1" …), with the job's item ids put in their place. Raises
 * on anything else (an item not in the order, not a list).
 */
create or replace function public.order_flow_nodes(p_items jsonb, p_flow jsonb)
returns jsonb
language plpgsql
immutable
set search_path = public
as $$
declare
  n     jsonb;
  x     jsonb;
  v_ids jsonb;
  v_out jsonb := '[]'::jsonb;
  v_len int := jsonb_array_length(coalesce(p_items, '[]'::jsonb));
begin
  if p_flow is null or jsonb_typeof(p_flow) <> 'array' or jsonb_array_length(p_flow) = 0 then
    raise exception 'A flow is a list of steps' using errcode = '22023';
  end if;
  for n in select e from jsonb_array_elements(p_flow) e loop
    if jsonb_typeof(n) <> 'object' or jsonb_typeof(n->'items') is distinct from 'array' then
      raise exception 'A step of a flow names its items' using errcode = '22023';
    end if;
    v_ids := '[]'::jsonb;
    for x in select e from jsonb_array_elements(n->'items') e loop
      if (x #>> '{}') !~ '^[0-9]{1,2}$' or (x #>> '{}')::int >= v_len then
        raise exception 'A step names an item the order does not have' using errcode = '22023';
      end if;
      v_ids := v_ids || to_jsonb(p_items -> ((x #>> '{}')::int) ->> 'id');
    end loop;
    v_out := v_out || jsonb_build_array(n || jsonb_build_object('items', v_ids));
  end loop;
  return v_out;
end;
$$;
revoke execute on function public.order_flow_nodes(jsonb, jsonb) from public, anon, authenticated;


-- ── 3. Accepting: the job, its flow, its items' prices ──────────────────────

/** sql/158's accept, with the flow (order_flow_nodes) and each item's price (header). */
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

  -- sql/163: a case order is never made into a job without a price (the Accept price-0 bug).
  if coalesce(o.payload->>'version', '') = '3' and coalesce(p_price, 0) <= 0 then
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


/** sql/158's four arguments (the client approving a quote, sql/153): with the flow kept on the quote. */
create or replace function public.accept_order_with_price(p_order uuid, p_template uuid, p_price numeric, p_by uuid)
returns uuid
language plpgsql
volatile
security definer
set search_path = public
as $$
begin
  return public.accept_order_case(p_order, p_template, p_price, p_by,
    (select quote_flow from public.client_order where id = p_order), null);
end;
$$;
revoke execute on function public.accept_order_with_price(uuid, uuid, numeric, uuid) from public, anon, authenticated;

/** Accept an order: the price (above 0), the flow and each item's price, as the app worked them out. */
create or replace function public.accept_client_order(p_order uuid, p_template uuid, p_price numeric, p_flow jsonb, p_item_prices jsonb)
returns uuid
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  o public.client_order;
  v_price numeric;
begin
  if not public.may_decide_orders() then raise exception 'Network orders is needed' using errcode = '42501'; end if;
  select * into o from public.client_order where id = p_order and org_id = public.my_org_id();
  if o.id is null then raise exception 'Order not found' using errcode = '42501'; end if;
  if o.price_state in ('needs_quote', 'quoted', 'declined') then
    raise exception 'This order waits for the client to approve its price' using errcode = '22023', hint = 'needs_quote';
  end if;
  v_price := case when o.price_state = 'approved' then o.price else round(p_price, 2) end;
  if v_price is null or v_price <= 0 or v_price > 9999999 then
    raise exception 'A price is more than 0' using errcode = '22023';
  end if;
  return public.accept_order_case(p_order, p_template, v_price, auth.uid(), p_flow,
    case when o.price_state = 'approved' then null else p_item_prices end);
end;
$$;
revoke execute on function public.accept_client_order(uuid, uuid, numeric, jsonb, jsonb) from public, anon;
grant execute on function public.accept_client_order(uuid, uuid, numeric, jsonb, jsonb) to authenticated;

/** sql/153's three arguments (builds before 163): no flow, no item prices; the price above 0. */
create or replace function public.accept_client_order(p_order uuid, p_template uuid, p_price numeric)
returns uuid
language plpgsql
volatile
security definer
set search_path = public
as $$ begin return public.accept_client_order(p_order, p_template, p_price, null, null); end; $$;

/** As in 141, for an app before 153: v1 and v2 without a price, unless the client approved one; never a case order. */
create or replace function public.accept_client_order(p_order uuid, p_template uuid)
returns uuid
language plpgsql
volatile
security definer
set search_path = public
as $$
declare o public.client_order;
begin
  if not public.may_decide_orders() then raise exception 'Network orders is needed' using errcode = '42501'; end if;
  select * into o from public.client_order where id = p_order and org_id = public.my_org_id();
  if o.id is null then raise exception 'Order not found' using errcode = '42501'; end if;
  if o.price_state in ('needs_quote', 'quoted', 'declined') then
    raise exception 'This order waits for the client to approve its price' using errcode = '22023', hint = 'needs_quote';
  end if;
  return public.accept_order_case(p_order, p_template, case when o.price_state = 'approved' then o.price end, auth.uid(), null, null);
end;
$$;

/** The clinic's price (above 0) for an order the client approves first, with the flow its job will get. */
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
         from jsonb_array_elements(case when coalesce(o.payload->>'version', '') = '3' then o.payload->'items' else '[{}]'::jsonb end)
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

/** sql/153's three arguments (builds before 163): no flow. */
create or replace function public.quote_client_order(p_order uuid, p_price numeric, p_template uuid)
returns void
language plpgsql
volatile
security definer
set search_path = public
as $$ begin perform public.quote_client_order(p_order, p_price, p_template, null); end; $$;


-- ── 4. Pricing, rejecting and files: network.orders ─────────────────────────

/** sql/153, with network.orders. */
create or replace function public.set_order_price(p_order uuid, p_price numeric)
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
  if o.id is null or o.job_id is null or o.status <> 'accepted' then raise exception 'Order not found' using errcode = '42501'; end if;
  if p_price is null or p_price <= 0 or p_price > 9999999 then raise exception 'A price is more than 0' using errcode = '22023'; end if;
  if exists (select 1 from public.jobs where id = o.job_id and coalesce(hind, 0) > 0) then
    raise exception 'This job has a price already: change it on the job' using errcode = '22023';
  end if;
  update public.jobs set hind = round(p_price, 2), updated_at = now() where id = o.job_id;
  update public.client_order set price = round(p_price, 2), price_state = 'confirmed' where id = o.id;
end;
$$;

/** sql/138, with network.orders. */
create or replace function public.reject_client_order(p_order uuid, p_reason text)
returns void
language plpgsql
volatile
security definer
set search_path = public
as $$
begin
  if not public.may_decide_orders() then raise exception 'Network orders is needed' using errcode = '42501'; end if;
  if length(btrim(coalesce(p_reason, ''))) not between 1 and 500 then
    raise exception 'Say why, in at most 500 characters' using errcode = '22023';
  end if;
  update public.client_order set status = 'rejected', reject_reason = btrim(p_reason), decided_at = now(), decided_by = auth.uid()
   where id = p_order and org_id = public.my_org_id() and status = 'received';
  if not found then raise exception 'This order is already decided' using errcode = '22023'; end if;
end;
$$;

/** sql/143, with network.orders (may_handle_orders) alone. */
create or replace function public.order_file_slot(p_message uuid, p_name text, p_size bigint, p_sha256 text, p_mime text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  m public.client_order_message;
  v_id uuid := gen_random_uuid();
  v_path text;
begin
  select * into m from public.client_order_message where id = p_message and not from_client;
  if m.id is null or not public.may_handle_orders(m.org_id) then
    raise exception 'Message not found' using errcode = '42501';
  end if;
  if length(btrim(coalesce(p_name, ''))) not between 1 and 200 or p_name ~ '[/\\]' then raise exception 'A file name, with no folder' using errcode = '22023'; end if;
  if coalesce(p_sha256, '') !~ '^[0-9a-fA-F]{64}$' or p_size is null or p_size < 0 then raise exception 'Not a file' using errcode = '22023'; end if;
  if p_size > public.order_file_limit() then raise exception 'The file is larger than this clinic takes' using errcode = '54000'; end if;
  if (select count(*) from public.client_order_file where message_id = p_message) >= 20 then
    raise exception 'At most 20 files with one message' using errcode = '54000';
  end if;
  v_path := 'client-orders/' || m.org_id || '/' || m.order_id || '/' || v_id;
  insert into public.client_order_file (id, org_id, order_id, message_id, from_client, created_by, file_name, size, sha256, mime_type, storage_path)
  values (v_id, m.org_id, m.order_id, m.id, false, auth.uid(), btrim(p_name), p_size, lower(p_sha256), left(p_mime, 120), v_path);
  return jsonb_build_object('file_id', v_id, 'path', v_path);
end;
$$;


-- ── 5. Ready, on a flow job ─────────────────────────────────────────────────

/**
 * Is the work ready for the client? At the clinic's last step (as before); a
 * flow job also when every one of its steps is done or skipped (its flow need
 * not end on the clinic's last step).
 */
create or replace function public.job_work_ready(p_job uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.jobs j
     where j.id = p_job
       and (j.status = (public.stage_order(j.clinic_id))[array_length(public.stage_order(j.clinic_id), 1)]
            or (public.job_is_flow(j.id)
                and not exists (select 1 from public.job_stage s
                                 where s.job_id = j.id and s.done_at is null and s.skipped_at is null))))
$$;
revoke execute on function public.job_work_ready(uuid) from public, anon, authenticated;

/** sql/146, with ready on a flow job (job_work_ready). */
create or replace function public.client_order_status(o public.client_order, p_show boolean)
returns text
language sql
stable
security definer
set search_path = public
as $$
  select case
    when o.status = 'rejected' then 'rejected'
    when o.cancelled_at is not null then 'cancelled'
    when o.status = 'received' then 'received'
    when not p_show then 'in_progress'
    when j.id is null then 'in_progress'
    when j.delivery_status in ('teel', 'yle_antud') then
      case when exists (select 1 from public.delivery_problem p where p.job_id = j.id and p.resolved_at is null) then 'problem'
           when j.received_at is not null or j.sent_at is null then 'arrived'
           else 'sent' end
    when public.job_work_ready(j.id) then 'ready'
    else 'in_progress' end
    from (select 1) one
    left join public.jobs j on j.id = o.job_id and j.deleted_at is null
$$;

/**
 * The 'ready' notice when a flow job's last step is marked done or skipped
 * and the flow does not end on the clinic's last step (at that step, the jobs
 * trigger client_job_notices told already, sql/142).
 */
create or replace function public.client_flow_ready_notice()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  j      public.jobs;
  o      public.client_order;
  v_show boolean;
begin
  select * into j from public.jobs where id = new.job_id;
  if j.id is null or j.deleted_at is not null or not public.job_is_flow(j.id)
     or coalesce(j.delivery_status, '') in ('teel', 'yle_antud') then
    return new;
  end if;
  if j.status = (public.stage_order(j.clinic_id))[array_length(public.stage_order(j.clinic_id), 1)]
     or exists (select 1 from public.job_stage s where s.job_id = j.id and s.done_at is null and s.skipped_at is null) then
    return new;
  end if;
  select * into o from public.client_order where job_id = j.id and org_id = j.clinic_id limit 1;
  if o.id is null then return new; end if;
  select coalesce((can_see->>'status')::boolean, true) into v_show from public.network_client where id = o.client_id;
  if coalesce(v_show, true) then
    perform public.notify_client(o.org_id, o.client_id, o.id, 'ready');
  end if;
  return new;
end;
$$;
revoke execute on function public.client_flow_ready_notice() from public, anon, authenticated;
drop trigger if exists client_flow_ready_notice on public.job_stage;
create trigger client_flow_ready_notice after update of done_at, skipped_at on public.job_stage
  for each row when (old.done_at is null and old.skipped_at is null and (new.done_at is not null or new.skipped_at is not null))
  execute function public.client_flow_ready_notice();

-- ── 6. Files from the client ────────────────────────────────────────────────

/** As sql/160, plus whether the file came from the Network client (the team only). */
drop function if exists public.job_files(uuid);
create function public.job_files(p_job uuid)
returns table (id uuid, type text, version int, is_active boolean, file_name text, size bigint,
               mime_type text, sha256 text, uploaded_at timestamptz, uploaded_by_name text,
               uploaded_by_org_name text, supersedes uuid, completed boolean,
               job_stage_id uuid, stage_key text, from_client boolean)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_own boolean;
begin
  if not public.may_read_job_files(p_job) then
    raise exception 'Job not found' using errcode = '42501';
  end if;
  v_own := public.can_read_own_job(p_job);
  return query
    select f.id, f.type, f.version, f.is_active, f.file_name, f.size, f.mime_type, f.sha256, f.uploaded_at,
           p.full_name, c.name, f.supersedes, f.completed_at is not null,
           case when v_own then f.job_stage_id end,
           case when v_own then js.stage_key end,
           v_own and exists (select 1 from public.client_order_file cf where cf.job_file_id = f.id and cf.from_client)
      from public.job_file f
      left join public.profiles p on p.id = f.uploaded_by
      left join public.clinics c on c.id = f.uploaded_by_org
      left join public.job_stage js on js.id = f.job_stage_id
     where f.job_id = p_job and f.deleted_at is null
     order by f.type, f.uploaded_at desc;
end;
$$;
revoke execute on function public.job_files(uuid) from public, anon;
grant execute on function public.job_files(uuid) to authenticated;

/**
 * A file the client sends after its order was accepted: also one of the
 * job's files, named as accepting names them ("<job code> n.ext").
 */
create or replace function public.client_file_to_job()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_job  uuid;
  v_code text;
  v_n    int;
  v_file uuid;
begin
  if new.completed_at is null or new.job_file_id is not null or not new.from_client then
    return new;
  end if;
  select o.job_id, j.job_code into v_job, v_code
    from public.client_order o join public.jobs j on j.id = o.job_id and j.deleted_at is null
   where o.id = new.order_id and o.org_id = new.org_id;
  if v_job is null then
    return new;
  end if;
  select count(*) + 1 into v_n from public.client_order_file cf
    join public.job_file f on f.id = cf.job_file_id where f.job_id = v_job;
  insert into public.job_file (job_id, org_id, type, sha256, size, mime_type, file_name, storage_path, completed_at)
  values (v_job, new.org_id,
          case when lower(new.file_name) ~ '\.(stl|ply|obj|dcm|3oxz)$' then 'scan'
               when lower(new.file_name) ~ '\.(jpe?g|png|heic|webp)$' then 'photo' else 'other' end,
          new.sha256, new.size, new.mime_type,
          coalesce(v_code, 'order') || ' ' || v_n || coalesce(substring(new.file_name from '(\.[A-Za-z0-9]{1,8})$'), ''),
          new.storage_path, now())
  returning id into v_file;
  update public.client_order_file set job_file_id = v_file where id = new.id;
  return new;
end;
$$;
revoke execute on function public.client_file_to_job() from public, anon, authenticated;
drop trigger if exists client_file_to_job on public.client_order_file;
create trigger client_file_to_job after insert or update of completed_at on public.client_order_file
  for each row execute function public.client_file_to_job();

-- ── 7. Invoices: one line per item ──────────────────────────────────────────

/** Do the job's items carry prices (sql/163) that add up to its price? Then an invoice has a line per item. */
create or replace function public.job_item_prices_hold(p_items jsonb, p_price numeric)
returns boolean
language sql
immutable
set search_path = public
as $$
  select coalesce(p_price, 0) > 0
     and jsonb_typeof(p_items) = 'array' and jsonb_array_length(p_items) > 0
     and not exists (select 1 from jsonb_array_elements(p_items) w
                      where jsonb_typeof(w->'hind') is distinct from 'number' or (w->>'hind')::numeric < 0)
     and (select round(sum((w->>'hind')::numeric), 2) from jsonb_array_elements(p_items) w) = round(p_price, 2)
$$;
revoke execute on function public.job_item_prices_hold(jsonb, numeric) from public, anon, authenticated;


/** sql/152's automatic invoice (sql/151), with a line per item when the items' prices add up (job_item_prices_hold). */
create or replace function public.auto_invoice_make(p_items uuid[], p_period text)
returns uuid
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  v_org uuid; v_cust uuid; v_trigger text; v_send text;
  c record; s record; k record; j record; r record; e record; it record; wi record;
  v_country text; v_lang text; v_tz text; v_today date;
  v_vat numeric; v_exempt boolean; v_exempt_note text; v_days int;
  v_reasons text[] := '{}';
  v_status text;
  v_inv uuid;
  v_ref text; v_work text; v_teeth text; v_sort int := 0;
  v_jobs int := 0;
begin
  select org_id, customer_id, trigger, send into v_org, v_cust, v_trigger, v_send
    from public.auto_invoice_item where id = p_items[1];
  if v_org is null then return null; end if;
  select * into c from public.customers where id = v_cust and clinic_id = v_org;
  select * into s from public.clinic_settings where clinic_id = v_org;
  select country into v_country from public.clinics where id = v_org;
  v_country := upper(coalesce(v_country, 'EE'));

  -- Work already billed is not billed again: the item says so.
  update public.auto_invoice_item a set status = 'skipped', note = 'already_invoiced', processed_at = now()
   where a.id = any(p_items) and a.status = 'pending'
     and public.job_billed_on(a.job_id, null, null, null) is not null;
  if not exists (select 1 from public.auto_invoice_item where id = any(p_items) and status = 'pending') then return null; end if;

  -- The client's language (sql/149): theirs, English for a client abroad, else the clinic's default.
  v_lang := case
    when c.invoice_language in ('et', 'lv', 'en') then c.invoice_language
    when nullif(btrim(coalesce(c.country, '')), '') is not null and upper(btrim(c.country)) <> v_country then 'en'
    when s.pricing->>'arveKeel' in ('et', 'lv', 'en') then s.pricing->>'arveKeel'
    when v_country = 'LV' then 'lv' when v_country = 'EE' then 'et' else 'en' end;

  v_exempt := coalesce((s.pricing->>'kmVaba') = 'true', false);
  v_exempt_note := case when v_exempt then nullif(left(btrim(coalesce(s.pricing->>'kmVabaViide', '')), 500), '') end;
  v_vat := case when v_exempt then 0 else public.num_or_zero(s.pricing->>'kmMaar') end;
  v_days := case when (s.pricing->>'makseTahtaegPaevades') ~ '^[0-9]{1,3}$' then (s.pricing->>'makseTahtaegPaevades')::int else 14 end;
  v_tz := public.clinic_timezone(v_org);
  v_today := (now() at time zone v_tz)::date;

  -- What keeps it a draft.
  if exists (select 1 from public.auto_invoice_item a join public.jobs jj on jj.id = a.job_id
              where a.id = any(p_items) and a.status = 'pending' and coalesce(jj.hind, 0) <= 0) then
    v_reasons := v_reasons || 'no_price'::text;
  end if;
  if coalesce(c.kind, 'clinic') <> 'person'
     and (nullif(btrim(coalesce(c.reg_code, '')), '') is null or nullif(btrim(coalesce(c.address, '')), '') is null) then
    v_reasons := v_reasons || 'buyer_details'::text;
  end if;
  if v_send = 'auto' then
    -- sql/152: the billing e-mail, else the invoice e-mail, else the ordering Network account's.
    if coalesce(public.customer_invoice_address(v_cust), '') !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' then
      v_reasons := v_reasons || 'no_email'::text;
    end if;
    if not (coalesce((s.email->>'saatmineLubatud') = 'true', false) and coalesce((s.email->>'lubaArved') = 'true', false)
            and nullif(btrim(coalesce(s.email->>'saatjaAadress', '')), '') is not null) then
      v_reasons := v_reasons || 'mail_off'::text;
    end if;
  end if;
  v_status := case when v_send = 'auto' and cardinality(v_reasons) = 0 then 'saadetud' else 'mustand' end;

  insert into public.invoices (clinic_id, patsient, customer_id, patient_id, bill_to_kind, status, issue_date, due_date,
                               vat_rate, language, vat_exempt_note, buyer_reg_code, buyer_vat_number, buyer_address,
                               created_by, auto_trigger, auto_period, auto_reasons, auto_created_at)
  values (v_org, coalesce(nullif(btrim(c.name), ''), '—'), v_cust, null, 'customer', v_status, v_today, v_today + v_days,
          v_vat, v_lang, v_exempt_note, nullif(btrim(coalesce(c.reg_code, '')), ''), nullif(btrim(coalesce(c.vat_number, '')), ''),
          nullif(btrim(coalesce(c.address, '')), ''), auth.uid(), v_trigger, p_period,
          case when v_send = 'draft' then v_reasons || 'review'::text else v_reasons end, now())
  returning id into v_inv;

  -- The lines, as "Invoice unbilled work" writes a job from its own figures.
  for it in select a.id, a.job_id from public.auto_invoice_item a
             where a.id = any(p_items) and a.status = 'pending' order by a.reached_at, a.id loop
    select * into j from public.jobs where id = it.job_id;
    v_ref := coalesce(nullif(btrim(coalesce(j.customer_ref, '')), ''), nullif(btrim(coalesce(j.patsient, '')), ''));
    v_work := coalesce(
      nullif((select string_agg(distinct btrim(w->>'too'), ', ') from jsonb_array_elements(
                case when jsonb_typeof(to_jsonb(j.work_items)) = 'array' then to_jsonb(j.work_items) else '[]'::jsonb end) w
               where nullif(btrim(coalesce(w->>'too', '')), '') is not null), ''),
      nullif(btrim(coalesce(j.too, '')), ''),
      public.invoice_line_word(v_lang, 'work'));
    v_teeth := public.teeth_label(j.hambad);
    if public.job_item_prices_hold(to_jsonb(j.work_items), j.hind) then
      -- sql/163: one line per item, with its teeth and its price.
      for wi in select w.x, w.n from jsonb_array_elements(to_jsonb(j.work_items)) with ordinality as w(x, n) order by w.n loop
        v_sort := v_sort + 1;
        insert into public.invoice_lines (invoice_id, job_id, revision_id, description, qty, unit_price, sort_order)
        values (v_inv, j.id, null,
                concat_ws(' · ', v_ref,
                  coalesce(nullif(btrim(coalesce(wi.x->>'too', '')), ''), public.invoice_line_word(v_lang, 'work')),
                  case when public.teeth_label(wi.x->>'hambad') is not null
                       then public.invoice_line_word(v_lang, 'teeth', public.teeth_label(wi.x->>'hambad')) end),
                1, round((wi.x->>'hind')::numeric, 2), v_sort);
      end loop;
    else
      v_sort := v_sort + 1;
      insert into public.invoice_lines (invoice_id, job_id, revision_id, description, qty, unit_price, sort_order)
      values (v_inv, j.id, null,
              concat_ws(' · ', v_ref, v_work, case when v_teeth is not null then public.invoice_line_word(v_lang, 'teeth', v_teeth) end),
              1, round(greatest(coalesce(j.hind, 0), 0), 2), v_sort);
    end if;
    if coalesce(j.disain_hind, 0) > 0 then
      v_sort := v_sort + 1;
      insert into public.invoice_lines (invoice_id, job_id, revision_id, description, qty, unit_price, sort_order)
      values (v_inv, j.id, null, concat_ws(' · ', v_ref, public.invoice_line_word(v_lang, 'design')), 1, round(j.disain_hind, 2), v_sort);
    end if;
    for e in select x from jsonb_array_elements(case when jsonb_typeof(to_jsonb(j.extras)) = 'array' then to_jsonb(j.extras) else '[]'::jsonb end) x loop
      if public.num_or_zero(e.x->>'hind') <> 0 then
        v_sort := v_sort + 1;
        insert into public.invoice_lines (invoice_id, job_id, revision_id, description, qty, unit_price, sort_order)
        values (v_inv, j.id, null, concat_ws(' · ', v_ref, coalesce(nullif(btrim(coalesce(e.x->>'nimi', '')), ''), public.invoice_line_word(v_lang, 'extra'))),
                1, public.num_or_zero(e.x->>'hind'), v_sort);
      end if;
    end loop;
    -- A priced remake not billed yet: its own line.
    for r in select x, n from jsonb_array_elements(case when jsonb_typeof(to_jsonb(j.revisions)) = 'array' then to_jsonb(j.revisions) else '[]'::jsonb end)
               with ordinality as t(x, n) loop
      if public.num_or_zero(r.x->>'price') > 0 and nullif(r.x->>'id', '') is not null
         and public.job_billed_on(j.id, r.x->>'id', null, null) is null then
        v_sort := v_sort + 1;
        insert into public.invoice_lines (invoice_id, job_id, revision_id, description, qty, unit_price, sort_order)
        values (v_inv, j.id, r.x->>'id',
                concat_ws(' · ', v_ref, coalesce(nullif(btrim(coalesce(j.too, '')), ''), public.invoice_line_word(v_lang, 'work'))
                  || ' — ' || public.invoice_line_word(v_lang, 'remake', r.n::text)
                  || coalesce(' (' || nullif(case when jsonb_typeof(r.x->'reasons') = 'array'
                                                    then (select string_agg(btrim(y), ', ') from jsonb_array_elements_text(r.x->'reasons') y where btrim(y) <> '')
                                                    else btrim(coalesce(r.x->>'reason', '')) end, '') || ')', '')),
                1, public.num_or_zero(r.x->>'price'), v_sort);
      end if;
    end loop;
    v_jobs := v_jobs + 1;
  end loop;

  update public.auto_invoice_item set status = 'invoiced', invoice_id = v_inv, processed_at = now(),
         note = nullif(array_to_string(v_reasons, ','), '')
   where id = any(p_items) and status = 'pending';

  perform public.audit(v_org, 'create', 'invoice:' || v_inv,
    jsonb_build_object('auto', true, 'trigger', v_trigger, 'period', p_period, 'jobs', v_jobs, 'status', v_status, 'reasons', to_jsonb(v_reasons)));

  -- A draft: the owner is told it is ready to check, and why it is a draft.
  if v_status = 'mustand' then
    insert into public.notification (org_id, user_id, kind, detail)
    select v_org, p.id, 'invoice_ready',
           jsonb_build_object('invoice', v_inv, 'client', c.name, 'reasons', to_jsonb(v_reasons), 'trigger', v_trigger, 'period', p_period)
      from public.profiles p
     where p.clinic_id = v_org and p.role = 'owner';
  end if;
  return v_inv;
end;
$$;


select public.ensure_mfa_policies();
select public.lock_anon_functions();
