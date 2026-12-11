-- ============================================================================
-- READ ONLY. Is sql/209 there (a job paid by the old rules never switches to
-- step pay)? Paste whole into the SQL Editor (the test copy first), AFTER
-- 209. It changes nothing. One row per check; ok = false is missing or wrong.
-- Then how many jobs are on the old rules (numbers only).
-- ============================================================================

select 'clinic_settings.step_pay_from is there (209)' as check,
       exists (select 1 from information_schema.columns
                where table_schema = 'public' and table_name = 'clinic_settings'
                  and column_name = 'step_pay_from' and data_type = 'date') as ok
union all
select 'every clinic with settings has a step pay start',
       not exists (select 1 from public.clinic_settings where step_pay_from is null)
union all
select 'job_old_rule_pay: done before the start, or its old-rule pay in a payout',
       exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                where n.nspname = 'public' and p.proname = 'job_old_rule_pay'
                  and p.prosrc like '%step_pay_from%' and p.prosrc like '%worker_payout_lines%')
union all
select 'the snapshot, the recheck and the refresh skip such jobs',
       (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
         where n.nspname = 'public'
           and p.proname in ('job_stage_step_pay_snapshot', 'job_stage_step_pay_recheck', 'refresh_stage_step_pay')
           and p.prosrc like '%stage_step_pay_now%') = 3
union all
select 'nobody runs them by hand',
       not exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                    where n.nspname = 'public'
                      and p.proname in ('job_old_rule_pay', 'stage_step_pay_now', 'payout_line_old_rule_pay',
                                        'job_dates_step_pay')
                      and (not p.prosecdef
                           or has_function_privilege('authenticated', p.oid, 'execute')
                           or has_function_privilege('anon', p.oid, 'execute')))
union all
select 'a payout that takes a job''s old-rule pay turns its steps not done off',
       exists (select 1 from pg_trigger t
                where t.tgrelid = 'public.worker_payout_lines'::regclass and t.tgname = 'payout_line_old_rule_pay'
                  and not t.tgisinternal and t.tgenabled <> 'D'
                  and pg_get_triggerdef(t.oid) like '%AFTER INSERT ON public.worker_payout_lines FOR EACH ROW%')
union all
select 'a job done, reopened or its dates changed: its steps not done decided again',
       exists (select 1 from pg_trigger t
                where t.tgrelid = 'public.jobs'::regclass and t.tgname = 'job_dates_step_pay'
                  and not t.tgisinternal and t.tgenabled <> 'D'
                  and pg_get_triggerdef(t.oid) like '%AFTER UPDATE OF status, valmis_kuupaev, valmis_aeg, kuupaev ON public.jobs FOR EACH ROW%')
union all
select 'no step not done of a job on the old rules pays by step',
       not exists (select 1 from public.job_stage s
                    where s.done_at is null and s.step_pay
                      and not public.stage_pay_held(s.id)
                      and public.job_old_rule_pay(s.job_id))
union all
select 'every other step not done agrees with stage_pays_by_step (208)',
       not exists (select 1 from public.job_stage s
                    where s.done_at is null
                      and not public.stage_pay_held(s.id)
                      and s.step_pay is distinct from public.stage_step_pay_now(s))
union all
select 'jobs on the old rules: ' || count(*) filter (where public.job_old_rule_pay(j.id))
       || ' of ' || count(*), true
  from public.jobs j where j.deleted_at is null;
