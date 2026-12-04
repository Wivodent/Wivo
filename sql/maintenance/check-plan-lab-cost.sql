-- ============================================================================
-- READ ONLY. Is sql/203 there (the lab's cost of a plan item, as the doctor
-- set it for this plan)? Paste whole into the SQL Editor (the test copy
-- first), AFTER 203. It changes nothing. One row per check; ok = false is
-- missing or wrong. Then how many items have one (a number only).
-- ============================================================================

select 'treatment_plan_items.lab_cost is there (numeric, may be empty)' as check,
       exists (select 1 from information_schema.columns
                where table_schema = 'public' and table_name = 'treatment_plan_items' and column_name = 'lab_cost'
                  and data_type = 'numeric' and is_nullable = 'YES') as ok
union all
select 'it refuses a negative cost',
       exists (select 1 from pg_constraint c
                where c.conrelid = 'public.treatment_plan_items'::regclass and c.contype = 'c'
                  and pg_get_constraintdef(c.oid) like '%lab_cost%')
union all
select 'a new version copies it',
       pg_get_functiondef('public.new_treatment_plan_version(uuid)'::regprocedure) like '%r.lab_cost%'
union all
select 'the patient''s snapshot never takes it',
       pg_get_functiondef('public.present_treatment_plan(uuid, jsonb)'::regprocedure) not like '%lab_cost%'
union all
select 'new_treatment_plan_version: signed in only',
       has_function_privilege('authenticated', 'public.new_treatment_plan_version(uuid)', 'execute')
       and not has_function_privilege('anon', 'public.new_treatment_plan_version(uuid)', 'execute');

select count(*) as items_with_a_lab_cost from public.treatment_plan_items where lab_cost is not null;
