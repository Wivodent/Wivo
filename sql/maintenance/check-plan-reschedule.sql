-- ============================================================================
-- Read-only check for sql/194 (changing an accepted plan's schedule, and
-- invoicing a part). Run it in the SQL Editor after 194: every row says
-- ok = true. It changes nothing.
-- ============================================================================
select 'reschedule_plan_payments exists, for signed-in users only' as check,
       to_regprocedure('public.reschedule_plan_payments(uuid, jsonb, text)') is not null
       and has_function_privilege('authenticated', 'public.reschedule_plan_payments(uuid, jsonb, text)', 'execute')
       and not has_function_privilege('anon', 'public.reschedule_plan_payments(uuid, jsonb, text)', 'execute') as ok
union all
select 'the payments guard lets only the reschedule change an accepted plan',
       position('wivo.plan_reschedule' in pg_get_functiondef('public.treatment_plan_payments_guard()'::regprocedure)) > 0
union all
select 'an instalment row is invoiced',
       position('instalment_line' in pg_get_functiondef('public.invoice_plan_payment(uuid)'::regprocedure)) > 0
union all
select 'the audit log takes plan_schedule',
       position('plan_schedule' in (select pg_get_constraintdef(c.oid) from pg_constraint c
                                     where c.conname = 'audit_log_action_valid' and c.conrelid = 'public.audit_log'::regclass)) > 0
union all
select 'no accepted plan has a payment below zero',
       not exists (select 1 from public.treatment_plan_payments where amount < 0);
