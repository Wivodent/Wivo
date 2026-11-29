-- ============================================================================
-- READ ONLY. After sql/158: does the database take Network orders of
-- version 3 (a whole case), and how many has it had?
-- Paste whole into the SQL Editor (test copy first). It changes nothing.
-- ============================================================================
--
-- Result: one row per clinic.
--   takes_v3        the check for v3 orders exists (true after 158)
--   orders          Network orders not deleted, of every version
--   v3_orders       of them, cases (version 3)
--   v3_items        items in those cases
--   v3_accepted     v3 orders accepted (each is one job)

select
  c.name as clinic,
  exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' and p.proname = 'order_case_problem') as takes_v3,
  count(o.id) as orders,
  count(o.id) filter (where o.format_version = 3) as v3_orders,
  coalesce(sum(case when o.format_version = 3 and jsonb_typeof(o.payload->'items') = 'array'
                    then jsonb_array_length(o.payload->'items') end), 0) as v3_items,
  count(o.id) filter (where o.format_version = 3 and o.status = 'accepted') as v3_accepted
from public.clinics c
left join public.client_order o on o.org_id = c.id
group by c.id, c.name
order by c.name;
