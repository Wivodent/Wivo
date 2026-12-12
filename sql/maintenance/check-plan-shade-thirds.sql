-- ============================================================================
-- READ ONLY. Is sql/204 there (a plan item's incisal and cervical shades)?
-- Paste whole into the SQL Editor (the test copy first), AFTER 204. It
-- changes nothing. One row per check; ok = false is missing or wrong. Then
-- how many items have one (a number only).
-- ============================================================================

select 'treatment_plan_items.shade_incisal and shade_cervical are there (text, may be empty)' as check,
       (select count(*) from information_schema.columns
         where table_schema = 'public' and table_name = 'treatment_plan_items'
           and column_name in ('shade_incisal', 'shade_cervical') and data_type = 'text' and is_nullable = 'YES') = 2 as ok
union all
select 'each takes at most 12 characters',
       (select count(*) from pg_constraint c
         where c.conrelid = 'public.treatment_plan_items'::regclass and c.contype = 'c'
           and (pg_get_constraintdef(c.oid) like '%shade_incisal%' or pg_get_constraintdef(c.oid) like '%shade_cervical%')) = 2
union all
select 'a new version copies them, and the lab cost (203)',
       pg_get_functiondef('public.new_treatment_plan_version(uuid)'::regprocedure) like '%r.shade_incisal, r.shade_cervical%'
       and pg_get_functiondef('public.new_treatment_plan_version(uuid)'::regprocedure) like '%r.lab_cost%'
union all
select 'the patient''s snapshot never takes them',
       pg_get_functiondef('public.present_treatment_plan(uuid, jsonb)'::regprocedure) not like '%shade_incisal%'
union all
select 'new_treatment_plan_version: signed in only',
       has_function_privilege('authenticated', 'public.new_treatment_plan_version(uuid)', 'execute')
       and not has_function_privilege('anon', 'public.new_treatment_plan_version(uuid)', 'execute');

select count(*) filter (where shade_incisal is not null or shade_cervical is not null) as items_with_incisal_or_cervical
  from public.treatment_plan_items;
