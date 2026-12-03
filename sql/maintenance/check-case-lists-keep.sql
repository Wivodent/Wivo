-- ============================================================================
-- READ ONLY. Is sql/189 there: does an older build's save keep the clinic's
-- case lists? Paste whole into the SQL Editor of the TEST COPY. It changes
-- nothing. One row per check; ok = false is missing. The last row only
-- counts (always ok): how many clinics' lists 2.4.3 has saved so far.
-- ============================================================================

select 'the function clinic_settings_keep_case_lists() exists' as check,
       exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                where n.nspname = 'public' and p.proname = 'clinic_settings_keep_case_lists') as ok
union all
select 'its trigger runs before each change to clinic_settings',
       exists (select 1 from pg_trigger tg
                where tg.tgrelid = 'public.clinic_settings'::regclass
                  and tg.tgname = 'clinic_settings_keep_case_lists'
                  and not tg.tgisinternal
                  and tg.tgenabled <> 'D'
                  and (tg.tgtype & 2) = 2      -- BEFORE
                  and (tg.tgtype & 16) = 16)   -- on a change
union all
select 'it keeps caseCatalog and each of its sections',
       coalesce((select pg_get_functiondef(p.oid) like '%caseCatalog%' and pg_get_functiondef(p.oid) like '%jsonb_object_keys(v_old)%'
                   from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                  where n.nspname = 'public' and p.proname = 'clinic_settings_keep_case_lists'), false)
union all
select 'the step times trigger (sql/185) is still there beside it',
       exists (select 1 from pg_trigger tg
                where tg.tgrelid = 'public.clinic_settings'::regclass and tg.tgname = 'clinic_settings_keep_step_times')
union all
select format('clinics whose case lists 2.4.3 has saved: %s of %s',
              count(*) filter (where pricing -> 'caseCatalog' ? 'listed'), count(*)),
       true
  from public.clinic_settings;
