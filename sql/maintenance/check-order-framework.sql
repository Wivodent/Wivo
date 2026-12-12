-- ============================================================================
-- READ ONLY. After sql/191: does the database take Network orders of
-- version 4 (a shared bar), and do the jobs made from them hold their bars?
-- Paste whole into the SQL Editor (test copy first). It changes nothing.
-- ============================================================================
--
-- Result: one row per clinic.
--   takes_v4          the order check knows bars (true after 191)
--   framework_types   work types marked as a framework (raam), not archived
--   v4_orders         Network orders of version 4
--   v4_bars           bars in those orders
--   v4_accepted       v4 orders accepted (each is one job)
--   bars_broken       bars on those jobs that name an item the job does not
--                     have (0 expected)

select
  c.name as clinic,
  exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' and p.proname = 'order_case_problem' and p.prosrc like '%A bar names the items%') as takes_v4,
  (select count(*) from public.clinic_settings s, jsonb_array_elements(coalesce(s.work_types, '[]'::jsonb)) x
    where s.clinic_id = c.id and coalesce(x->>'raam', 'false') = 'true' and coalesce(x->>'arhiivis', 'false') <> 'true') as framework_types,
  (select count(*) from public.client_order o where o.org_id = c.id and o.format_version = 4) as v4_orders,
  (select count(*) from public.client_order o, jsonb_array_elements(case when jsonb_typeof(o.payload->'items') = 'array' then o.payload->'items' else '[]'::jsonb end) it
    where o.org_id = c.id and o.format_version = 4 and it ? 'framework') as v4_bars,
  (select count(*) from public.client_order o where o.org_id = c.id and o.format_version = 4 and o.status = 'accepted') as v4_accepted,
  (select count(*) from public.client_order o
     join public.jobs j on j.id = o.job_id
     cross join lateral jsonb_array_elements(coalesce(j.work_items, '[]'::jsonb)) bar
     cross join lateral jsonb_array_elements_text(case when jsonb_typeof(bar->'framework'->'on') = 'array' then bar->'framework'->'on' else '[]'::jsonb end) on_id
    where o.org_id = c.id and o.format_version = 4
      and not exists (select 1 from jsonb_array_elements(j.work_items) w where w->>'id' = on_id)) as bars_broken
from public.clinics c
order by c.name;
