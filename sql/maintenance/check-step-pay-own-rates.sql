-- ============================================================================
-- READ ONLY. Is sql/208 there (a person's own step rate pays, with or without
-- a clinic price for the step)? Paste whole into the SQL Editor (the test
-- copy first), AFTER 208. It changes nothing. One row per check; ok = false
-- is missing or wrong. Then how many steps not done pay by step (numbers
-- only).
-- ============================================================================

select 'stage_pays_by_step: a clinic price or an own rate of its people (208)' as check,
       exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                where n.nspname = 'public' and p.proname = 'stage_pays_by_step'
                  and p.prosrc like '%stage_has_clinic_rate%'
                  and p.prosrc like '%stage_pay_people%'
                  and p.prosrc like '%r.amount > 0%') as ok
union all
select 'the snapshot when a step is added uses it',
       exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                where n.nspname = 'public' and p.proname = 'job_stage_step_pay_snapshot'
                  and (p.prosrc like '%stage_pays_by_step(new)%'
                       or p.prosrc like '%stage_step_pay_now(new)%'))  -- sql/209 wraps it
union all
select 'its helpers are there (people, work types, held, refresh)',
       (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
         where n.nspname = 'public'
           and p.proname in ('stage_pay_people', 'stage_work_types', 'stage_pay_held',
                             'refresh_stage_step_pay', 'job_stage_step_pay_recheck',
                             'job_stage_person_step_pay', 'step_rate_step_pay')
           and p.prosecdef and 'search_path=public' = any(p.proconfig)) = 7
union all
select 'nobody runs them by hand',
       not exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                    where n.nspname = 'public'
                      and p.proname in ('stage_pays_by_step', 'stage_pay_people', 'stage_work_types',
                                        'stage_pay_held', 'refresh_stage_step_pay',
                                        'job_stage_step_pay_recheck', 'job_stage_person_step_pay',
                                        'step_rate_step_pay')
                      and (has_function_privilege('authenticated', p.oid, 'execute')
                           or has_function_privilege('anon', p.oid, 'execute')))
union all
select 'decided again when a step is started or marked done (before the update)',
       exists (select 1 from pg_trigger t
                where t.tgrelid = 'public.job_stage'::regclass and t.tgname = 'job_stage_step_pay_recheck'
                  and not t.tgisinternal and t.tgenabled <> 'D'
                  and pg_get_triggerdef(t.oid) like '%BEFORE UPDATE OF%done_at%ON public.job_stage FOR EACH ROW%')
union all
select 'decided again when its people change',
       exists (select 1 from pg_trigger t
                where t.tgrelid = 'public.job_stage_person'::regclass and t.tgname = 'job_stage_person_step_pay'
                  and not t.tgisinternal and t.tgenabled <> 'D'
                  and pg_get_triggerdef(t.oid) like '%AFTER INSERT OR DELETE OR UPDATE ON public.job_stage_person%')
union all
select 'decided again when a step rate changes',
       exists (select 1 from pg_trigger t
                where t.tgrelid = 'public.step_rate'::regclass and t.tgname = 'step_rate_step_pay'
                  and not t.tgisinternal and t.tgenabled <> 'D'
                  and pg_get_triggerdef(t.oid) like '%AFTER INSERT OR DELETE OR UPDATE ON public.step_rate%')
union all
-- Only one way: from sql/209 on, a job paid by the old rules keeps its steps
-- off although this rule would pay them (check-step-pay-old-jobs.sql checks
-- both ways).
select 'no step not done and not held pays by step without a clinic price or an own rate',
       not exists (select 1 from public.job_stage s
                    where s.done_at is null and s.step_pay
                      and not public.stage_pay_held(s.id)
                      and not public.stage_pays_by_step(s))
union all
select 'steps not done that pay by step: ' || count(*) filter (where s.step_pay)
       || ', of them by an own rate only: '
       || count(*) filter (where s.step_pay
                             and not public.stage_has_clinic_rate(s.org_id, s.stage_key, public.stage_work_types(s))),
       true
  from public.job_stage s
 where s.done_at is null and s.skipped_at is null;
