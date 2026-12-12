-- ============================================================================
-- READ ONLY. Is sql/206 there (the daily cap on hand-sent invoices counts
-- every send, re-sends included)? Paste whole into the SQL Editor (the test
-- copy first), AFTER 206. It changes nothing. One row per check; ok = false
-- is missing or wrong. Then how much went out in the last 24 hours (numbers
-- only, no address or subject).
-- ============================================================================

select 'invoice_send_prepare counts the send log (206), not only invoices' as check,
       exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                where n.nspname = 'public' and p.proname = 'invoice_send_prepare'
                  and p.prosrc like '%invoice_send_log%' and p.prosrc like '%cardinality(l.recipients)%') as ok
union all
select 'invoice_send_prepare: security definer, stable, search_path public',
       exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                where n.nspname = 'public' and p.proname = 'invoice_send_prepare'
                  and p.prosecdef and p.provolatile = 's' and 'search_path=public' = any(p.proconfig))
union all
select 'signed-in people may run it, the anon key may not',
       has_function_privilege('authenticated', 'public.invoice_send_prepare(uuid)', 'execute')
       and not has_function_privilege('anon', 'public.invoice_send_prepare(uuid)', 'execute')
union all
select 'invoice_send_record is still for the service key only',
       has_function_privilege('service_role', 'public.invoice_send_record(uuid, uuid, text[], text, boolean, text, boolean, text)', 'execute')
       and not has_function_privilege('authenticated', 'public.invoice_send_record(uuid, uuid, text[], text, boolean, text, boolean, text)', 'execute')
union all
select 'hand sends in the last 24 h: ' || count(*) filter (where l.ok) || ' ok, '
       || count(*) filter (where not l.ok) || ' failed', true
  from public.invoice_send_log l
 where l.sent_at > now() - interval '24 hours';
