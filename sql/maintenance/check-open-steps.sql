-- ============================================================================
-- READ ONLY. Is sql/213 there (open steps: workers take a step themselves)?
-- Paste whole into the SQL Editor (the test copy first), AFTER 213. It
-- changes nothing. One row per check; ok = false is missing or wrong. Then
-- how many steps wait for the owner's OK (a number only).
-- ============================================================================

select 'clinic_settings.step_take_needs_ok, read by members (213)' as check,
       exists (select 1 from information_schema.columns
                where table_schema = 'public' and table_name = 'clinic_settings'
                  and column_name = 'step_take_needs_ok')
       and has_column_privilege('authenticated', 'public.clinic_settings', 'step_take_needs_ok', 'select') as ok
union all
select 'job_stage.take_requested_by and take_requested_at',
       (select count(*) = 2 from information_schema.columns
         where table_schema = 'public' and table_name = 'job_stage'
           and column_name in ('take_requested_by', 'take_requested_at'))
union all
select 'take, give back, answer, the setting and the free list: signed-in users only',
       (select bool_and(has_function_privilege('authenticated', f, 'execute')
                        and not has_function_privilege('anon', f, 'execute'))
          from unnest(array[
            'public.take_job_step(uuid)', 'public.give_back_job_step(uuid)',
            'public.answer_step_take(uuid, boolean)', 'public.set_step_take_needs_ok(boolean)',
            'public.free_job_steps()']) f)
union all
select 'nobody runs the helpers by hand',
       not exists (select 1 from unnest(array[
                     'public.step_may_take(uuid, uuid)', 'public.step_free_audience(uuid)',
                     'public.job_stage_person_ends_request()']) f
                    where has_function_privilege('authenticated', f, 'execute')
                       or has_function_privilege('anon', f, 'execute'))
union all
select 'a step done tells who may take the next open step (notify_flow_turn)',
       exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                where n.nspname = 'public' and p.proname = 'notify_flow_turn'
                  and p.prosrc like '%step_free_audience%')
union all
select 'the three new notices: the bell only (kinds allowed, no e-mail or push)',
       exists (select 1 from pg_constraint c
                where c.conname = 'notification_kind_valid'
                  and pg_get_constraintdef(c.oid) like '%step_take_answer%')
       and exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                    where n.nspname = 'public' and p.proname = 'pending_notification_emails'
                      and p.prosrc like '%step_free%')
       and exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                    where n.nspname = 'public' and p.proname = 'pending_pushes'
                      and p.prosrc like '%step_free%')
union all
select 'steps waiting for the owner''s OK: ' || count(*), true
  from public.job_stage where take_requested_by is not null;
