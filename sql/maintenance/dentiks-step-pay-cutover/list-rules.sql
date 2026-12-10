-- ============================================================================
-- Dentiks: step pay cutover. READ ONLY. Every worker rule (Pay rates) and the
-- clinic's steps, in mapping.sql's own form, to copy into it during the call.
-- Paste whole into the SQL Editor; it changes nothing and needs no mapping.
-- No patient, no job; names of the clinic's own people only.
-- ============================================================================

-- 1. Every worker rule, as a row for mapping.sql section 3 (action and step
--    still TODO). Ended rules (active_to in the past) are marked.
select format('  (%L, %L, %L, %s, %L, %L, ''TODO'', ''TODO''),',
         coalesce(p.full_name, p.id::text),
         concat_ws(' ', r.amount || ' EUR',
                   case r.kind when 'hammas' then '/tooth' when 'too' then '/job' when 'protsent' then '%'
                               when 'tund' then '/hour' when 'kuu' then '/month' else r.kind end,
                   coalesce(nullif(btrim(r.work_type), ''), 'all work types'),
                   case coalesce(r.applies_to, 'too') when 'disain' then '(design)' when 'mudel' then '(model)'
                                                     when 'muudatus' then '(remake)' else null end,
                   case when r.additive then '(extra, on top)' end,
                   case when nullif(btrim(coalesce(r.option_key, '')), '') is not null then '(option ' || r.option_key || ')' end),
         case r.kind when 'hammas' then 'tooth' when 'too' then 'job' when 'protsent' then 'percent'
                     when 'tund' then 'hour' when 'kuu' then 'month' else r.kind end,
         r.amount,
         coalesce(nullif(btrim(r.work_type), ''), 'all'),
         case coalesce(r.applies_to, 'too') when 'disain' then 'design' when 'mudel' then 'model'
                                           when 'muudatus' then 'remake' else 'work' end)
       || case when r.active_to is not null and r.active_to < current_date then '   -- ENDED ' || r.active_to else '' end
       || case when r.active_from is not null and r.active_from > current_date then '   -- STARTS ' || r.active_from else '' end
       as mapping_row
  from public.worker_rates r
  join public.profiles p on p.id = r.profile_id
 where r.clinic_id = '0641ae3d-5bdb-4e67-b147-6cc45ba59bb4'
 order by p.full_name, r.kind, r.amount desc, r.work_type nulls first;

-- 2. The clinic's steps (key and name), and the work types in use, for
--    sections 1 and 2. Run on its own if the editor shows only one result.
-- select e ->> 'key' as step_key, e ->> 'label' as step_name
--   from public.clinic_settings s, jsonb_array_elements(s.pipeline_stages) e
--  where s.clinic_id = '0641ae3d-5bdb-4e67-b147-6cc45ba59bb4';
