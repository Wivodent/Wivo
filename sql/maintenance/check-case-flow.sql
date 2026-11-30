-- ============================================================================
-- READ ONLY. After sql/159: is the case flow in place, and does every flow
-- job's status name its earliest unfinished step?
-- Paste whole into the SQL Editor (test copy first). It changes nothing.
-- ============================================================================
--
-- Result: one row per clinic, and the first columns the same on every row.
--   one_step_once_gone   the old rule "a job holds a step once" is gone (true after 159)
--   items_check          the check "a step names at least one item, or none" exists (true)
--   flow_functions       of the 9 functions 159 adds for the app, how many exist (9)
--   jobs                 jobs not deleted
--   flow_jobs            of them, flow jobs (a step names its items; 0 until the app makes one)
--   repeated_steps       jobs holding a step more than once (only flow jobs can)
--   status_off           flow jobs whose status is not their earliest unfinished step (must be 0)
--   steps_on_lost_items  steps naming an item the job no longer has (0 expected; > 0: Edit flow fixes it)

with fn as (
  select count(*) as n from pg_proc p join pg_namespace s on s.oid = p.pronamespace
   where s.nspname = 'public'
     and (p.proname, pg_get_function_identity_arguments(p.oid)) in (
       ('create_job', 'p_job jsonb, p_switches jsonb, p_flow jsonb'),
       ('start_job_node', 'p_stage uuid'),
       ('mark_job_node_done', 'p_stage uuid'),
       ('set_job_node_people', 'p_stage uuid, p_people uuid[]'),
       ('set_job_node_skipped', 'p_stage uuid, p_skipped boolean'),
       ('save_job_flow', 'p_job uuid, p_nodes jsonb'),
       ('job_is_flow', 'p_job uuid'),
       ('job_node_is_now', 'p_stage uuid'),
       ('sync_flow_status', 'p_job uuid'))
), flow as (
  select j.id, j.clinic_id, j.status,
         coalesce(
           (select s.stage_key from public.job_stage s
             where s.job_id = j.id and s.done_at is null and s.skipped_at is null
             order by s.position, s.id limit 1),
           (select s.stage_key from public.job_stage s
             where s.job_id = j.id order by (s.skipped_at is null) desc, s.position desc, s.id desc limit 1)) as expected
    from public.jobs j
   where j.deleted_at is null
     and exists (select 1 from public.job_stage s where s.job_id = j.id and s.work_item_ids is not null)
)
select
  c.name as clinic,
  not exists (select 1 from pg_constraint where conname = 'job_stage_key_unique') as one_step_once_gone,
  exists (select 1 from pg_constraint where conname = 'job_stage_items_valid') as items_check,
  (select n from fn) as flow_functions,
  (select count(*) from public.jobs j where j.clinic_id = c.id and j.deleted_at is null) as jobs,
  (select count(*) from flow f where f.clinic_id = c.id) as flow_jobs,
  (select count(distinct s.job_id) from public.job_stage s
     join public.jobs j on j.id = s.job_id and j.deleted_at is null
    where s.org_id = c.id
      and exists (select 1 from public.job_stage t where t.job_id = s.job_id and t.stage_key = s.stage_key and t.id <> s.id)) as repeated_steps,
  (select count(*) from flow f where f.clinic_id = c.id and f.status is distinct from f.expected) as status_off,
  (select count(*) from public.job_stage s
     join public.jobs j on j.id = s.job_id and j.deleted_at is null
    where s.org_id = c.id and s.work_item_ids is not null
      and exists (select 1 from unnest(s.work_item_ids) x
                   where not exists (select 1 from jsonb_array_elements(
                                       case when jsonb_typeof(j.work_items) = 'array' then j.work_items else '[]'::jsonb end) e
                                      where e ->> 'id' = x))) as steps_on_lost_items
from public.clinics c
order by c.name;
