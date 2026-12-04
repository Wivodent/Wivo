-- ============================================================================
-- Read-only check for sql/195 (a bar priced per implant). Run it in the SQL
-- Editor after 195: every row says ok = true. It changes nothing.
-- ============================================================================
select 'the estimate counts the implants that carry a bar' as check,
       position('_implants' in pg_get_functiondef('public.client_order_estimate(uuid, uuid, jsonb)'::regprocedure)) > 0 as ok
union all
select 'the catalogue says when a bar is priced per implant',
       position('framework_unit' in pg_get_functiondef('public.client_catalog(text)'::regprocedure)) > 0
union all
select 'only the service role reads the catalogue',
       has_function_privilege('service_role', 'public.client_catalog(text)', 'execute')
       and not has_function_privilege('anon', 'public.client_catalog(text)', 'execute')
       and not has_function_privilege('authenticated', 'public.client_catalog(text)', 'execute')
union all
select 'nobody signed in runs the estimate directly',
       not has_function_privilege('anon', 'public.client_order_estimate(uuid, uuid, jsonb)', 'execute')
       and not has_function_privilege('authenticated', 'public.client_order_estimate(uuid, uuid, jsonb)', 'execute')
union all
select 'every framework type priced per implant is priced per unit (older builds then count the span)',
       not exists (select 1 from public.clinic_settings s, jsonb_array_elements(coalesce(s.work_types, '[]'::jsonb)) x
                    where x->>'raamYhik' = 'implant' and coalesce(x->>'hinnaTyyp', 'too') <> 'hammas');
