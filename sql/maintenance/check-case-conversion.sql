-- ============================================================================
-- READ ONLY. After sql/157: is the column there, and how do the jobs read?
-- Paste whole into the SQL Editor (test copy first). It changes nothing.
-- ============================================================================
--
-- Result: one row per clinic.
--   case_meta                   the column exists (true)
--   jobs                        jobs not deleted
--   legacy_only                 jobs whose work is only in the old too/hambad
--                               columns: the app reads them as one item, as
--                               always
--   items                       work items in all jobs
--   items_with_restoration      items saved by 2.3.2 or later (0 at first:
--                               nothing is rewritten; old items are read as
--                               they are)
--   items_without_type          items naming no work type (should be 0)
--   bad_teeth                   items whose teeth are not a list of FDI numbers
--                               (should be 0)

select
  c.name as clinic,
  exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'jobs' and column_name = 'case_meta') as case_meta,
  count(distinct j.id) as jobs,
  count(distinct j.id) filter (where coalesce(jsonb_array_length(case when jsonb_typeof(j.work_items) = 'array' then j.work_items end), 0) = 0
                                 and coalesce(j.too, j.hambad, '') <> '') as legacy_only,
  count(i.item) as items,
  count(i.item) filter (where i.item ? 'restoration') as items_with_restoration,
  count(i.item) filter (where coalesce(btrim(i.item->>'too'), '') = '') as items_without_type,
  count(i.item) filter (where coalesce(i.item->>'hambad', '') !~ '^(\s*\d{2}\s*(,\s*\d{2}\s*)*)?$') as bad_teeth
from public.clinics c
left join public.jobs j on j.clinic_id = c.id and j.deleted_at is null
left join lateral jsonb_array_elements(case when jsonb_typeof(j.work_items) = 'array' then j.work_items else '[]'::jsonb end) as i(item) on true
group by c.id, c.name
order by c.name;
