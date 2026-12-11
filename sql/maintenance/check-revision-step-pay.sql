-- ============================================================================
-- READ ONLY. Is sql/211 there (a remake pays its redone steps by "pay again
-- on redo")? Paste whole into the SQL Editor (the test copy first), AFTER
-- 211. It changes nothing. One row per check; ok = false is missing or wrong.
-- Then how many remakes' redone steps have been paid (numbers only).
-- ============================================================================

select 'make_revision_step_pay: pay again on redo, the old rules, the doer (211)' as check,
       exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                where n.nspname = 'public' and p.proname = 'make_revision_step_pay'
                  and p.prosrc like '%pay_on_redo%'
                  and p.prosrc like '%job_old_rule_pay%'
                  and p.prosrc like '%stage_pay_people%'
                  and p.prosrc like '%redo_steps%') as ok
union all
select 'revision_step_pay_amount: a person''s rate for the remake''s items',
       exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                where n.nspname = 'public' and p.proname = 'revision_step_pay_amount'
                  and p.prosrc like '%step_rate_for%')
union all
select 'a change of a job''s remakes pays (trigger on jobs)',
       exists (select 1 from pg_trigger t
                where t.tgrelid = 'public.jobs'::regclass and t.tgname = 'jobs_revision_step_pay' and not t.tgisinternal)
union all
select 'nobody runs them by hand',
       not exists (select 1 from unnest(array[
                     'public.revision_step_pay_amount(uuid, text, jsonb, uuid)',
                     'public.make_revision_step_pay(uuid, jsonb, text, text)',
                     'public.on_job_revisions_step_pay()']) f
                    where has_function_privilege('authenticated', f, 'execute')
                       or has_function_privilege('anon', f, 'execute'))
union all
select 'no remake''s step paid twice',
       not exists (select 1 from public.job_step_pay l
                    where l.source = 'auto' and l.voided_at is null and l.detail ? 'revision'
                    group by l.job_id, l.stage_key, l.profile_id, l.detail->>'revision'
                   having count(*) > 1)
union all
select 'redone steps paid: ' || count(*) || ' lines, ' || count(distinct l.detail->>'revision') || ' remakes', true
  from public.job_step_pay l
 where l.source = 'auto' and l.voided_at is null and l.detail ? 'revision';
