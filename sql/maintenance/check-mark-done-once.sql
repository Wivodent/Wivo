-- ============================================================================
-- READ ONLY. Is sql/164 there: does Mark done with a handover lock the job and
-- the step before it reads whether the step is done? Paste whole into the SQL
-- Editor (the test copy first, then the clinic's project). It changes
-- nothing. One row per check; ok = false is missing.
-- ============================================================================

select 'mark_job_node_done_handover locks the job first' as check,
       pg_get_functiondef(p.oid) like '%from public.jobs where id = s.job_id for update%' as ok
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
 where n.nspname = 'public' and p.proname = 'mark_job_node_done_handover'
union all
select 'and then the step',
       pg_get_functiondef(p.oid) like '%from public.job_stage where id = p_stage for update%'
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
 where n.nspname = 'public' and p.proname = 'mark_job_node_done_handover'
union all
select 'signed-in users may run it',
       has_function_privilege('authenticated', p.oid, 'execute')
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
 where n.nspname = 'public' and p.proname = 'mark_job_node_done_handover';
