-- ============================================================================
-- READ ONLY. Is sql/210 there (a remake is charged to the client only when
-- asked)? Paste whole into the SQL Editor (the test copy first), AFTER 210.
-- It changes nothing. One row per check; ok = false is missing or wrong.
-- Then how many remakes are charged to clients (a number only).
-- ============================================================================

select 'revision_charged: bill_to client and a client price (210)' as check,
       exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                where n.nspname = 'public' and p.proname = 'revision_charged'
                  and p.prosrc like '%bill_to%' and p.prosrc like '%client_price%') as ok
union all
select 'the automatic invoice bills a remake only when charged, at its client price',
       exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                where n.nspname = 'public' and p.proname = 'auto_invoice_make'
                  and p.prosrc like '%revision_charged(r.x)%'
                  and p.prosrc like '%client_price%'
                  and p.prosrc not like '%num_or_zero(r.x->>''price'') > 0%')
union all
select 'a partner sees no client price and not who pays',
       exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                where n.nspname = 'public' and p.proname = 'partner_revisions'
                  and p.prosrc like '%''client_price''%' and p.prosrc like '%''bill_to''%')
union all
select 'nobody runs revision_charged by hand',
       not has_function_privilege('authenticated', 'public.revision_charged(jsonb)', 'execute')
       and not has_function_privilege('anon', 'public.revision_charged(jsonb)', 'execute')
union all
select 'remakes charged to clients: ' || count(*), true
  from public.jobs j, jsonb_array_elements(case when jsonb_typeof(j.revisions) = 'array' then j.revisions else '[]'::jsonb end) r
 where j.deleted_at is null and public.revision_charged(r);
