-- ============================================================================
-- READ ONLY. After sql/161: can a step's doer attach files, and do mentions
-- follow who can open the job ("Give access")?
-- Paste whole into the SQL Editor (test copy first). It changes nothing.
-- ============================================================================
--
-- Result: one row per clinic, and the first columns the same on every row.
--   viewer_table           job_viewer exists, RLS on, the second factor required, and the
--                          app cannot write it directly (true)
--   viewers_open_jobs      jobs_select and can_read_own_job both have the viewer branch (true)
--   functions_161          of the 11 functions 161 adds or gives a new form, how many exist (11)
--   register_file_forms    how many register_job_file functions there are (1: the one with p_stage)
--   slots_follow_steps     upload_slot_open and preview_slot_open let the step's doer upload (true)
--   only_openers_told      post_job_message and mark_job_node_done_handover tell only people
--                          who can open the job (true)
--   viewers                people given access to one job (0 until someone presses "Give access")
--   viewers_off_clinic     of them, a row whose clinic is not the job's (must be 0)
--   viewers_who_left       of them, people no longer in the clinic: their row opens nothing
--                          (any number is fine)
--   waiting_mentions       mentions of people who cannot open the job now: they are told when
--                          they are given access (any number is fine)
--   files_by_doers         files sent on a step by someone without Edit jobs or Add files
--                          (any number is fine)

with fn as (
  select count(*) as n from pg_proc p join pg_namespace s on s.oid = p.pronamespace
   where s.nspname = 'public'
     and (p.proname, pg_get_function_identity_arguments(p.oid)) in (
       ('my_viewer_jobs', ''),
       ('profile_has_perm', 'p_profile uuid, p_perm text'),
       ('job_can_open', 'p_job uuid, p_profile uuid'),
       ('job_openers', 'p_job uuid, p_people uuid[]'),
       ('job_mention_people', 'p_job uuid'),
       ('may_grant_job_access', 'p_job uuid'),
       ('grant_job_access', 'p_job uuid, p_profile uuid'),
       ('may_add_step_file', 'p_job uuid, p_stage uuid'),
       ('register_job_file', 'p_job uuid, p_type text, p_sha256 text, p_size bigint, p_mime text, p_extension text, p_supersedes uuid, p_stage uuid'),
       ('post_job_message', 'p_job uuid, p_body text, p_is_question boolean, p_file uuid, p_stage uuid, p_mentions uuid[]'),
       ('mark_job_node_done_handover', 'p_stage uuid, p_note text, p_file uuid, p_mentions uuid[]'))
), src as (
  select p.proname, p.prosrc
    from pg_proc p join pg_namespace s on s.oid = p.pronamespace
   where s.nspname = 'public'
     and p.proname in ('can_read_own_job', 'upload_slot_open', 'preview_slot_open',
                       'post_job_message', 'mark_job_node_done_handover')
), mention as (
  select j.clinic_id, j.id as job_id, x as profile_id
    from public.messages m
    join public.channels ch on ch.id = m.channel_id and ch.kind = 'too'
    join public.jobs j on j.id = ch.job_id
    cross join unnest(m.mentions) x
   where m.deleted_at is null and j.deleted_at is null
)
select
  c.name as clinic,
  (to_regclass('public.job_viewer') is not null
   and coalesce((select relrowsecurity from pg_class where oid = to_regclass('public.job_viewer')), false)
   and exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'job_viewer'
                and policyname = 'mfa_required' and permissive = 'RESTRICTIVE')
   and not has_table_privilege('authenticated', 'public.job_viewer', 'insert')
   and not has_table_privilege('authenticated', 'public.job_viewer', 'update')
   and not has_table_privilege('authenticated', 'public.job_viewer', 'delete')) as viewer_table,
  (exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'jobs'
            and policyname = 'jobs_select' and qual like '%my_viewer_jobs()%')
   and exists (select 1 from src where proname = 'can_read_own_job' and prosrc like '%job_viewer%')) as viewers_open_jobs,
  (select n from fn) as functions_161,
  (select count(*) from pg_proc p join pg_namespace s on s.oid = p.pronamespace
    where s.nspname = 'public' and p.proname = 'register_job_file') as register_file_forms,
  (select count(*) = 2 from src where proname in ('upload_slot_open', 'preview_slot_open')
                                  and prosrc like '%may_add_step_file%') as slots_follow_steps,
  (select count(*) = 2 from src where proname in ('post_job_message', 'mark_job_node_done_handover')
                                  and prosrc like '%job_openers%') as only_openers_told,
  (select count(*) from public.job_viewer v where v.org_id = c.id) as viewers,
  (select count(*) from public.job_viewer v
     left join public.jobs j on j.id = v.job_id
    where (v.org_id = c.id or j.clinic_id = c.id) and j.clinic_id is distinct from v.org_id) as viewers_off_clinic,
  (select count(*) from public.job_viewer v
     left join public.profiles p on p.id = v.profile_id
    where v.org_id = c.id and not (p.clinic_id is not distinct from v.org_id and p.role in ('owner', 'worker'))) as viewers_who_left,
  (select count(*) from mention m
    where m.clinic_id = c.id and not public.job_can_open(m.job_id, m.profile_id)) as waiting_mentions,
  (select count(*) from public.job_file f
     join public.profiles p on p.id = f.uploaded_by
    where f.org_id = c.id and f.job_stage_id is not null and f.deleted_at is null
      and p.role = 'worker'
      and not exists (select 1 from public.worker_permissions w
                       where w.profile_id = p.id and w.clinic_id = c.id and w.granted
                         and w.permission in ('jobs.write', 'files.write'))) as files_by_doers
from public.clinics c
order by c.name;
