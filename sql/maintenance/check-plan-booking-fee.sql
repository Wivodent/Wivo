-- ============================================================================
-- READ ONLY. Is sql/198 there (an online booking fee credited against a
-- treatment plan's first payment)? Paste whole into the SQL Editor (the test
-- copy first), AFTER 198. It changes nothing. One row per check; ok = false
-- is missing or wrong. No patient, booking or amount is shown: only counts.
-- ============================================================================

select 'treatment_plan_payments has fee_applied and fee_request_id' as check,
       (select count(*) = 2 from information_schema.columns
         where table_schema = 'public' and table_name = 'treatment_plan_payments'
           and column_name in ('fee_applied', 'fee_request_id')) as ok
union all
select 'plan_booking_fee for signed-in users (a read), the rest internal',
       has_function_privilege('authenticated', 'public.plan_booking_fee(uuid, uuid)', 'execute')
       and not has_function_privilege('anon', 'public.plan_booking_fee(uuid, uuid)', 'execute')
       and not has_function_privilege('authenticated', 'public.treatment_plan_booking_fee_of(uuid, uuid)', 'execute')
       and not has_function_privilege('authenticated', 'public.treatment_plan_fee_word(text)', 'execute')
       and (select provolatile = 's' from pg_proc where oid = 'public.plan_booking_fee(uuid, uuid)'::regprocedure)
union all
select 'accept_treatment_plan credits the fee',
       coalesce((select pg_get_functiondef(p.oid) like '%treatment_plan_booking_fee_of%'
                   from pg_proc p where p.oid = to_regprocedure('public.accept_treatment_plan(uuid, uuid, text, text, boolean)')), false)
union all
select 'accept_treatment_plan still asks for a code only when the clinic says so (sql/197)',
       coalesce((select pg_get_functiondef(p.oid) like '%planAcceptCode%'
                   from pg_proc p where p.oid = to_regprocedure('public.accept_treatment_plan(uuid, uuid, text, text, boolean)')), false)
union all
select 'no booking credited to two accepted plans',
       not exists (select tp.fee_request_id from public.treatment_plan_payments tp
                     join public.treatment_plans p on p.id = tp.plan_id
                    where tp.fee_request_id is not null and p.status = 'accepted'
                    group by tp.fee_request_id having count(distinct tp.plan_id) > 1)
union all
select 'no fee credited above its row',
       not exists (select 1 from public.treatment_plan_payments where fee_applied > amount)
union all
select 'plans with a booking fee credited: '
       || (select count(distinct plan_id) from public.treatment_plan_payments where fee_applied > 0)::text, true;
