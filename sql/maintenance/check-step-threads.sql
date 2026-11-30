-- ============================================================================
-- READ ONLY. After sql/160: is talk per step in place, and can no partner
-- read a step message?
-- Paste whole into the SQL Editor (test copy first). It changes nothing.
-- ============================================================================
--
-- Result: one row per clinic, and the first columns the same on every row.
--   columns_present        the 7 new columns (6 on messages, 1 on job_file) exist (true)
--   kinds_allowed          'mention', 'step_message', 'step_handover' are allowed notification kinds (true)
--   step_functions         of the 5 functions 160 adds, how many exist (5)
--   reads_steps            job_thread and job_files return the step (true)
--   partner_can_see_step_messages
--                          of the 4 ways a partner reads the job's messages (job_thread,
--                          partner_jobs, resolve_question, the question notice), how many
--                          do NOT leave step messages out (must be 0)
--   step_messages          messages on a step (0 until the app posts them)
--   handovers              of them, handovers from Mark done
--   messages_node_gone     step messages whose node Edit flow removed (they keep the step's
--                          name; any number is fine)
--   step_off_job           messages on a node of another job (must be 0)
--   files_on_steps         files sent on a step

with fn as (
  select count(*) as n from pg_proc p join pg_namespace s on s.oid = p.pronamespace
   where s.nspname = 'public'
     and (p.proname, pg_get_function_identity_arguments(p.oid)) in (
       ('post_job_message', 'p_job uuid, p_body text, p_is_question boolean, p_file uuid, p_stage uuid, p_mentions uuid[]'),
       ('mark_job_node_done_handover', 'p_stage uuid, p_note text, p_file uuid, p_mentions uuid[]'),
       ('job_node_neighbours', 'p_stage uuid, p_after boolean, p_open boolean'),
       ('checked_mentions', 'p_job uuid, p_mentions uuid[]'),
       ('notify_members_once', 'p_org uuid, p_job uuid, p_people uuid[], p_kind text, p_detail jsonb, p_told uuid[]'))
), src as (
  select p.proname, p.prosrc, pg_get_function_result(p.oid) as result
    from pg_proc p join pg_namespace s on s.oid = p.pronamespace
   where s.nspname = 'public'
     and p.proname in ('job_thread', 'job_files', 'partner_jobs', 'resolve_question', 'on_question_notify')
), msg as (
  select j.clinic_id, m.*
    from public.messages m
    join public.channels ch on ch.id = m.channel_id and ch.kind = 'too'
    join public.jobs j on j.id = ch.job_id
)
select
  c.name as clinic,
  (select count(*) = 7 from information_schema.columns
    where table_schema = 'public'
      and ((table_name = 'messages' and column_name in ('job_stage_id', 'stage_key', 'mentions', 'kind', 'handover_from', 'handover_from_key'))
           or (table_name = 'job_file' and column_name = 'job_stage_id'))) as columns_present,
  coalesce((select pg_get_constraintdef(k.oid) like '%''mention''%'
                   and pg_get_constraintdef(k.oid) like '%''step_message''%'
                   and pg_get_constraintdef(k.oid) like '%''step_handover''%'
              from pg_constraint k where k.conname = 'notification_kind_valid'
               and k.conrelid = 'public.notification'::regclass), false) as kinds_allowed,
  (select n from fn) as step_functions,
  (select count(*) = 2 from src where proname in ('job_thread', 'job_files') and result like '%stage_key text%') as reads_steps,
  4 - (select count(*) from src
        where (proname = 'job_thread' and prosrc like '%m.job_stage_id is null and m.stage_key is null%')
           or (proname = 'partner_jobs' and prosrc like '%m.job_stage_id is null and m.stage_key is null%')
           or (proname = 'resolve_question' and prosrc like '%v_step or%')
           or (proname = 'on_question_notify' and prosrc like '%new.job_stage_id is not null%')) as partner_can_see_step_messages,
  (select count(*) from msg m where m.clinic_id = c.id and m.stage_key is not null) as step_messages,
  (select count(*) from msg m where m.clinic_id = c.id and m.kind = 'handover') as handovers,
  (select count(*) from msg m where m.clinic_id = c.id and m.stage_key is not null and m.job_stage_id is null) as messages_node_gone,
  (select count(*) from msg m
     join public.channels ch on ch.id = m.channel_id
     join public.job_stage s on s.id = m.job_stage_id
    where m.clinic_id = c.id and s.job_id is distinct from ch.job_id) as step_off_job,
  (select count(*) from public.job_file f where f.org_id = c.id and f.job_stage_id is not null and f.deleted_at is null) as files_on_steps
from public.clinics c
order by c.name;
