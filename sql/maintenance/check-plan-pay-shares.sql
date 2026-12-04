-- ============================================================================
-- Read-only check for sql/193 (a treatment plan's visit types, waits and
-- "Paid here"). Run it in the SQL Editor after 193: every row says ok = true.
-- It changes nothing.
-- ============================================================================
select 'treatment_plan_visits.visit_type' as check,
       exists (select 1 from information_schema.columns
                where table_schema = 'public' and table_name = 'treatment_plan_visits' and column_name = 'visit_type') as ok
union all
select 'treatment_plan_steps.pay_pct, wait_unit, wait_n',
       (select count(*) from information_schema.columns
         where table_schema = 'public' and table_name = 'treatment_plan_steps'
           and column_name in ('pay_pct', 'wait_unit', 'wait_n')) = 3
union all
select 'the schedule bills the shares',
       position('pay_pct' in pg_get_functiondef('public.treatment_plan_schedule(uuid, text, numeric, numeric, integer)'::regprocedure)) > 0
union all
select 'accepting checks the shares and books the visit type',
       position('pay_pct_sum' in pg_get_functiondef('public.accept_treatment_plan(uuid, uuid, text, text, boolean)'::regprocedure)) > 0
       and position('visit_type' in pg_get_functiondef('public.accept_treatment_plan(uuid, uuid, text, text, boolean)'::regprocedure)) > 0
union all
select 'a new version copies them',
       position('wait_unit' in pg_get_functiondef('public.new_treatment_plan_version(uuid)'::regprocedure)) > 0
union all
select 'the schedule is still only for the functions',
       not has_function_privilege('authenticated', 'public.treatment_plan_schedule(uuid, text, numeric, numeric, integer)', 'execute')
       and not has_function_privilege('anon', 'public.accept_treatment_plan(uuid, uuid, text, text, boolean)', 'execute')
union all
select 'no step has a share out of range',
       not exists (select 1 from public.treatment_plan_steps where pay_pct < 0 or pay_pct > 100);
