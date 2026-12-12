-- ============================================================================
-- READ ONLY. Is sql/207 there (a job done through its steps gets its
-- completion date)? Paste whole into the SQL Editor (the test copy first),
-- AFTER 207. It changes nothing. One row per check; ok = false is missing or
-- wrong. Then how many done jobs have no completion date (a number only; the
-- list itself: sql/maintenance/list-done-without-completion-date.sql).
-- ============================================================================

select 'stamp_step_completion exists, stamps and clears the date (207)' as check,
       exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                where n.nspname = 'public' and p.proname = 'stamp_step_completion'
                  and p.prosrc like '%wivo.flow_status%' and p.prosrc like '%wivo.stage_move_checked%'
                  and p.prosrc like '%valmis_kuupaev := current_date%'
                  and p.prosrc like '%valmis_kuupaev := null%') as ok
union all
select 'stamp_step_completion: security definer, search_path public',
       exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                where n.nspname = 'public' and p.proname = 'stamp_step_completion'
                  and p.prosecdef and 'search_path=public' = any(p.proconfig))
union all
select 'nobody runs it by hand (a trigger only)',
       not has_function_privilege('authenticated', 'public.stamp_step_completion()', 'execute')
       and not has_function_privilege('anon', 'public.stamp_step_completion()', 'execute')
union all
select 'the trigger is on jobs, before an update of status',
       exists (select 1 from pg_trigger t
                where t.tgrelid = 'public.jobs'::regclass and t.tgname = 'stamp_step_completion'
                  and not t.tgisinternal and t.tgenabled <> 'D'
                  and pg_get_triggerdef(t.oid) like '%BEFORE UPDATE OF status ON public.jobs FOR EACH ROW%')
union all
select 'done jobs with no completion date: ' || count(*), true
  from public.jobs j
 where j.deleted_at is null
   and j.status = (select o[array_length(o, 1)] from (select public.stage_order(j.clinic_id) as o) x)
   and j.valmis_kuupaev is null;
