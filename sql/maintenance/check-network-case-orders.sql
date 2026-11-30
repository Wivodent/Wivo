-- ============================================================================
-- READ ONLY. After sql/163: is network.orders in place, and WHO LOST ACCESS
-- to Network orders?
-- Paste whole into the SQL Editor (test copy first). It changes nothing.
-- ============================================================================
--
-- Result: one row per line, ordered by clinic.
--   section 'in place'      who = 'ok' when every function of 163 exists, else
--                           what is missing.
--   section 'loses access'  one row per member who saw Network orders before
--                           163 (jobs.read or jobs.write) and has neither
--                           network.orders nor owner / admin: they no longer
--                           see, accept, quote, price or message orders until
--                           granted (Team → the person → Network orders).
--   section 'has access'    one row per member with network.orders by grant
--                           (owners and admins have it without one).
--   section 'flow jobs from orders'  who = how many jobs made from orders are flow jobs.

with fn as (
  select array_agg(x) filter (where not exists (
           select 1 from pg_proc p join pg_namespace s on s.oid = p.pronamespace
            where s.nspname = 'public' and p.proname || '(' || pg_get_function_identity_arguments(p.oid) || ')' = x)) as missing
    from unnest(array[
      'may_decide_orders()',
      'order_flow_nodes(p_items jsonb, p_flow jsonb)',
      'accept_order_case(p_order uuid, p_template uuid, p_price numeric, p_by uuid, p_flow jsonb, p_item_prices jsonb)',
      'accept_client_order(p_order uuid, p_template uuid, p_price numeric, p_flow jsonb, p_item_prices jsonb)',
      'quote_client_order(p_order uuid, p_price numeric, p_template uuid, p_flow jsonb)',
      'job_work_ready(p_job uuid)',
      'job_item_prices_hold(p_items jsonb, p_price numeric)',
      'client_file_to_job()',
      'client_flow_ready_notice()']) x
), members as (
  select p.id, p.clinic_id, coalesce(nullif(btrim(p.full_name), ''), p.id::text) as name,
         coalesce(p.role = 'owner' or p.org_role in ('owner', 'admin'), false) as admin,
         exists (select 1 from public.worker_permissions w where w.profile_id = p.id and w.clinic_id = p.clinic_id
                  and w.permission = 'network.orders' and w.granted) as granted,
         exists (select 1 from public.worker_permissions w where w.profile_id = p.id and w.clinic_id = p.clinic_id
                  and w.permission in ('jobs.read', 'jobs.write') and w.granted) as saw
    from public.profiles p
   where p.clinic_id is not null and coalesce(p.role, '') <> 'patient'
)
select null::text as clinic, 'in place' as section,
       case when (select missing from fn) is null and exists (
              select 1 from information_schema.columns
               where table_schema = 'public' and table_name = 'client_order' and column_name = 'quote_flow')
            then 'ok' else 'missing: ' || coalesce(array_to_string((select missing from fn), ', '), 'client_order.quote_flow') end as who
union all
select c.name, 'loses access', m.name
  from members m join public.clinics c on c.id = m.clinic_id
 where m.saw and not m.granted and not m.admin
union all
select c.name, 'has access', m.name
  from members m join public.clinics c on c.id = m.clinic_id
 where m.granted
union all
select c.name, 'flow jobs from orders', count(*)::text
  from public.client_order o join public.clinics c on c.id = o.org_id
 where o.job_id is not null and exists (select 1 from public.job_stage s where s.job_id = o.job_id and s.work_item_ids is not null)
 group by c.name
order by 1 nulls first, 2, 3;
