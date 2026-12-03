-- ============================================================================
-- READ ONLY. Is sql/187 there (every pay rate added, changed or removed is in
-- the audit log)? Paste whole into the SQL Editor (the test copy first),
-- AFTER 186 and 187. It changes nothing.
-- One row per check; ok = false is missing or wrong. The last rows count the
-- 'pay_rate' entries per clinic (no amounts, no names): after adding a rate
-- in the app, its clinic's count goes up by one per rule.
-- ============================================================================

select 'the audit action pay_rate is allowed' as check,
       coalesce((select pg_get_constraintdef(c.oid) like '%''pay_rate''%'
                   from pg_constraint c where c.conname = 'audit_log_action_valid'
                    and c.conrelid = 'public.audit_log'::regclass), false) as ok
union all
select 'the trigger step_rate_audit is on step_rate, after insert, update and delete, row by row, enabled',
       exists (select 1 from pg_trigger t
                where t.tgrelid = 'public.step_rate'::regclass and t.tgname = 'step_rate_audit'
                  and not t.tgisinternal and t.tgenabled = 'O'
                  and (t.tgtype & 1) = 1      -- for each row
                  and (t.tgtype & 2) = 0      -- after
                  and (t.tgtype & 4) = 4      -- insert
                  and (t.tgtype & 8) = 8      -- delete
                  and (t.tgtype & 16) = 16)   -- update
union all
select 'its function and the batch reader are nobody''s to call (audit_step_rate, pay_rate_batch, audit_detail_for_reader)',
       coalesce(not has_function_privilege('authenticated', 'public.audit_step_rate()', 'execute')
                and not has_function_privilege('anon', 'public.audit_step_rate()', 'execute')
                and not has_function_privilege('authenticated', 'public.pay_rate_batch(uuid)', 'execute')
                and not has_function_privilege('anon', 'public.pay_rate_batch(uuid)', 'execute')
                and not has_function_privilege('authenticated', 'public.audit_detail_for_reader(text, jsonb)', 'execute')
                and not has_function_privilege('anon', 'public.audit_detail_for_reader(text, jsonb)', 'execute'), false)
union all
select 'pay_rate_batch and audit_detail_for_reader only read (stable)',
       (select count(*) = 2 from pg_proc p join pg_namespace s on s.oid = p.pronamespace
         where s.nspname = 'public' and p.provolatile = 's'
           and p.proname in ('pay_rate_batch', 'audit_detail_for_reader'))
union all
select 'audit_search and audit_entries hide the amounts from a reader who does not manage payroll',
       (select count(*) = 2 from pg_proc p join pg_namespace s on s.oid = p.pronamespace
         where s.nspname = 'public' and p.proname in ('audit_search', 'audit_entries')
           and p.prosrc like '%audit_detail_for_reader(a.action, a.detail)%')
union all
select 'audit_search and audit_entries: signed-in users may call them (they let only owners and admins through); anon may not',
       coalesce(has_function_privilege('authenticated', 'public.audit_search(uuid, text, text, timestamptz, timestamptz, timestamptz, bigint, integer)', 'execute')
                and has_function_privilege('authenticated', 'public.audit_entries(integer, text, timestamptz)', 'execute')
                and not has_function_privilege('anon', 'public.audit_search(uuid, text, text, timestamptz, timestamptz, timestamptz, bigint, integer)', 'execute')
                and not has_function_privilege('anon', 'public.audit_entries(integer, text, timestamptz)', 'execute'), false)
union all
select 'the table shows pay_rate rows only to someone who manages payroll (audit_log_select)',
       coalesce((select pg_get_expr(p.polqual, p.polrelid) like '%pay_rate%can_manage_payroll%'
                   from pg_policy p where p.polname = 'audit_log_select'
                    and p.polrelid = 'public.audit_log'::regclass), false)
union all
select 'the amounts are left out for a reader without payroll (worked through with no reader signed in)',
       public.audit_detail_for_reader('pay_rate', '{"change":"edit","amount":9,"unit":"tooth","changes":{"amount":{"old":8,"new":9},"stage":{"old":"a","new":"b"}}}'::jsonb)
         = '{"change":"edit","changes":{"stage":{"old":"a","new":"b"}},"amount_hidden":true}'::jsonb
union all
select 'other entries are untouched by it',
       public.audit_detail_for_reader('edit', '{"changes":{"hind":{"old":1,"new":2}}}'::jsonb)
         = '{"changes":{"hind":{"old":1,"new":2}}}'::jsonb
union all
select 'clinic ' || c.name || ': ' || (select count(*) from public.audit_log a
                                        where a.org_id = c.id and a.action = 'pay_rate') || ' pay rate entr(y/ies) so far',
       true
  from public.clinics c;
