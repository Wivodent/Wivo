-- ============================================================================
-- READ ONLY. Is sql/185 there (step durations, the lab's working hours)?
-- Paste whole into the SQL Editor (the test copy first), AFTER 185. It
-- changes nothing. One row per check; ok = false is missing or wrong. Then,
-- per clinic, numbers only (never a person or a job).
-- ============================================================================

select 'step_durations(date, date) and waiting_steps() are there, read only (stable)' as check,
       (select count(*) = 2 from pg_proc p join pg_namespace s on s.oid = p.pronamespace
         where s.nspname = 'public' and p.provolatile = 's'
           and ((p.proname = 'step_durations' and pg_get_function_identity_arguments(p.oid) = 'p_from date, p_to date')
                or (p.proname = 'waiting_steps' and pg_get_function_identity_arguments(p.oid) = ''))) as ok
union all
select 'signed-in users may call them; anon may not',
       coalesce(has_function_privilege('authenticated', 'public.step_durations(date, date)', 'execute')
                and has_function_privilege('authenticated', 'public.waiting_steps()', 'execute')
                and not has_function_privilege('anon', 'public.step_durations(date, date)', 'execute')
                and not has_function_privilege('anon', 'public.waiting_steps()', 'execute'), false)
union all
select 'the internal functions are nobody''s to call',
       coalesce(not has_function_privilege('authenticated', 'public.step_duration_rows(uuid, timestamptz, timestamptz)', 'execute')
                and not has_function_privilege('authenticated', 'public.step_duration_marked(uuid, timestamptz, timestamptz)', 'execute')
                and not has_function_privilege('authenticated', 'public.lab_hours_of(uuid)', 'execute')
                and not has_function_privilege('authenticated', 'public.job_open_nodes(uuid)', 'execute'), false)
union all
select 'working hours are read and counted (lab_hours_valid, lab_seconds, lab_add_seconds)',
       public.lab_hours_valid('{"days":[1,2,3,4,5],"start":"08:00","end":"16:00"}'::jsonb)
       and not public.lab_hours_valid('{"days":[],"start":"08:00","end":"16:00"}'::jsonb)
       and public.lab_seconds('2026-11-20 15:00+02', '2026-11-23 10:00+02',
                              '{"days":[1,2,3,4,5],"start":"08:00","end":"16:00"}'::jsonb, 'Europe/Tallinn') = 10800
union all
select 'an older build''s calendar write keeps the working hours (clinic_settings_keep_step_times)',
       exists (select 1 from pg_trigger t join pg_class c on c.oid = t.tgrelid
                where c.relname = 'clinic_settings' and t.tgname = 'clinic_settings_keep_step_times' and not t.tgisinternal)
union all
select 'the CSV export is an audited kind (export_kinds has step_durations)',
       'step_durations' = any (public.export_kinds())
union all
select 'clinic ' || c.name || ': working hours ' ||
       coalesce((select case when public.lab_hours_valid(cs.calendar -> 'labHours') then 'set' else 'not set (calendar hours)' end
                   from public.clinic_settings cs where cs.clinic_id = c.id), 'not set (calendar hours)')
       || '; steps with a real Mark done ' || (select count(*) from public.job_stage s where s.org_id = c.id and s.done_by is not null)
       || ', of them with a Start ' || (select count(*) from public.job_stage s where s.org_id = c.id and s.done_by is not null and s.started_at is not null),
       true
  from public.clinics c;
