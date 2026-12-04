-- ============================================================================
-- 200_plan_jobs_setup.sql
--
-- Test finding T5 (Kevin, 2026-12-04): the jobs of an accepted treatment plan
-- must not get lost. The app now makes them when the plan is accepted (as
-- Add Job would, each linked to its plan steps with link_plan_job); a job
-- that still has no person, due date or shade "needs setup" on the Jobs
-- board, in the sidebar and on the Accept screen. Here:
--
-- 1. notification kind plan_job: "New job from plan: <patient>, <work>,
--    due <date>", to the clinic's owners and admins (who assign the work;
--    Wivo has no "lab lead" role), each once per job, never to the person
--    who made it.
-- 2. link_plan_job (sql/177) sends it after linking a job to a plan's steps
--    for the first time. Everything else is sql/177's function, unchanged.
-- 3. plan_jobs(): the jobs made from this clinic's treatment plans (job,
--    plan, version, the plan's patient), for the board's "From treatment
--    plans" filter and the job page's price block ("Paid by the patient
--    through plan v2"). Read only (stable); anyone who may read jobs. It
--    carries no price and no plan content.
--
-- No new table. New functions: lock_anon_functions(). ASCII only.
-- Tests: sql/test/planJobsSetup.test.ts. Read-only check:
-- sql/maintenance/check-plan-jobs-setup.sql.
-- ============================================================================

set lock_timeout = '10s';

-- -- 1. The kind -------------------------------------------------------------------

alter table public.notification drop constraint if exists notification_kind_valid;
alter table public.notification add constraint notification_kind_valid
  check (kind in ('job_shared', 'stage_handover', 'question', 'files_added', 'stage_reached', 'assigned',
                  'mfa_removed', 'mfa_reset', 'update_installed', 'update_failed', 'update_stale',
                  'stage_progress', 'stage_assigned', 'mail_quota', 'option_assigned',
                  'client_order', 'client_request', 'client_message', 'client_review',
                  'job_adjust', 'client_fit',
                  'delivery_problem', 'problem_resolved', 'received_reminder',
                  'invoice_ready', 'client_price',
                  'mention', 'step_message', 'step_handover',
                  'step_overdue', 'plan_job'));

-- -- 2. link_plan_job tells the owners and admins ------------------------------------

create or replace function public.link_plan_job(p_step_ids uuid[], p_job uuid)
returns int
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  v_plans  uuid[];
  v_plan   public.treatment_plans;
  v_job_patient uuid;
  v_job_clinic  uuid;
  v_n      int;
  v_first  boolean;
  v_job    public.jobs;
begin
  if not public.has_mfa() then
    raise exception 'Sign in with your second factor first' using errcode = '42501', hint = 'mfa_required';
  end if;
  if not public.has_perm_or_admin('treatment_plans.write') then
    raise exception 'No such treatment plan' using errcode = '42501';
  end if;
  if p_step_ids is null or cardinality(p_step_ids) = 0 then
    raise exception 'No steps to link' using errcode = '22023';
  end if;
  select array_agg(distinct s.plan_id) into v_plans from public.treatment_plan_steps s where s.id = any(p_step_ids);
  if v_plans is null or cardinality(v_plans) <> 1
     or (select count(*) from public.treatment_plan_steps where id = any(p_step_ids)) <> cardinality(p_step_ids) then
    raise exception 'The steps are one plan''s' using errcode = '22023';
  end if;
  select * into v_plan from public.treatment_plans where id = v_plans[1] for update;
  if v_plan.org_id is distinct from public.my_org_id() then
    raise exception 'No such treatment plan' using errcode = '42501';
  end if;
  if v_plan.status <> 'accepted' then
    raise exception 'Jobs are made from an accepted plan' using errcode = '22023';
  end if;
  select j.patient_id, j.clinic_id into v_job_patient, v_job_clinic from public.jobs j where j.id = p_job;
  if v_job_clinic is null or v_job_clinic is distinct from v_plan.org_id then
    raise exception 'The job is not this clinic''s' using errcode = '42501';
  end if;
  if v_job_patient is distinct from v_plan.patient_id then
    raise exception 'The job is another patient''s' using errcode = '42501';
  end if;
  -- sql/200: the first link of this job to any plan step tells the assigners.
  v_first := not exists (select 1 from public.treatment_plan_steps where job_id = p_job);

  perform set_config('wivo.plan_fn', 'on', true);
  update public.treatment_plan_steps set job_id = p_job where id = any(p_step_ids);
  get diagnostics v_n = row_count;
  perform set_config('wivo.plan_fn', '', true);

  perform public.audit(v_plan.org_id, 'link_jobs', 'treatment_plan:' || v_plan.id::text,
    jsonb_build_object('job', p_job, 'steps', v_n));

  if v_first and v_n > 0 then
    select * into v_job from public.jobs where id = p_job;
    insert into public.notification (org_id, user_id, job_id, job_code, kind, detail)
    select v_plan.org_id, p.id, p_job, v_job.job_code, 'plan_job',
           jsonb_strip_nulls(jsonb_build_object('patient', v_job.patsient, 'work', v_job.too,
             'due', v_job.valmis_aeg, 'plan', v_plan.id, 'version', v_plan.version))
      from public.profiles p
     where p.clinic_id = v_plan.org_id
       and (p.role = 'owner' or p.org_role in ('owner', 'admin'))
       and p.id is distinct from auth.uid()
       and not exists (select 1 from public.notification n where n.job_id = p_job and n.kind = 'plan_job' and n.user_id = p.id);
  end if;
  return v_n;
end;
$$;
revoke execute on function public.link_plan_job(uuid[], uuid) from public, anon;
grant execute on function public.link_plan_job(uuid[], uuid) to authenticated;

-- -- 3. The jobs made from plans ------------------------------------------------------

create or replace function public.plan_jobs()
returns table (job_id uuid, plan_id uuid, version int, patient_id uuid)
language sql
stable
security definer
set search_path = public
as $$
  select distinct on (s.job_id) s.job_id, p.id, p.version, p.patient_id
    from public.treatment_plan_steps s
    join public.treatment_plans p on p.id = s.plan_id
   where s.job_id is not null
     and p.org_id = public.my_org_id()
     and public.has_perm_or_admin('jobs.read')
   order by s.job_id, p.version desc
$$;
revoke execute on function public.plan_jobs() from public, anon;
grant execute on function public.plan_jobs() to authenticated;

select public.lock_anon_functions();
