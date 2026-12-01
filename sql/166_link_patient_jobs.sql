-- ============================================================================
-- Wivo — migration 166: "Link old jobs" on the patient card, one by one
-- Run AFTER sql/165. Then, as a SEPARATE query:  notify pgrst, 'reload schema';
-- ============================================================================
--
-- Kevin's decision 1, 2026-12-01: a job is never linked to a patient by its
-- name on its own. The app no longer links in bulk by name (the old "link
-- to patients" backfill). A person ticks which old, unlinked jobs are this
-- patient's, and this function links exactly those:
--
--   link_patient_jobs(p_patient, p_jobs) → how many were linked
--
-- - only jobs of the caller's clinic, not deleted, still linked to nobody,
--   and whose written name is the patient's (case and spaces aside): a tick
--   on anyone else's job does nothing;
-- - needs patients.write and jobs.write (owners and admins have both);
-- - one audit entry: 'link_jobs' on the patient, with the job ids and
--   how many; never a name (a new action, added to audit_log_action_valid).
--
-- Read-only check: sql/maintenance/check-link-patient-jobs.sql.
-- ============================================================================

set lock_timeout = '10s';

alter table public.audit_log drop constraint if exists audit_log_action_valid;
alter table public.audit_log add constraint audit_log_action_valid
  check (action in ('view', 'download', 'upload', 'share', 'unshare', 'stage_move',
                    'partnership', 'export', 'question', 'delete', 'restore', 'stock_override',
                    'mfa_added', 'mfa_removed', 'mfa_reset', 'account_deleted',
                    'create', 'edit', 'permission', 'file_deleted', 'update',
                    'stage_start', 'stage_edit', 'password_set', 'purge', 'cancel', 'credit',
                    'stage_done', 'step_pay_edit', 'convert_step', 'link_jobs'));

create or replace function public.link_patient_jobs(p_patient uuid, p_jobs uuid[])
returns integer
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  v_org  uuid := public.my_org_id();
  v_name text;
  v_ids  uuid[];
begin
  if not (public.has_perm('patients.write') and public.has_perm('jobs.write')) then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  select nimi into v_name from public.patients where id = p_patient and clinic_id = v_org;
  if v_name is null then
    raise exception 'Patient not found' using errcode = '42501';
  end if;

  with linked as (
    update public.jobs set patient_id = p_patient
     where id = any(coalesce(p_jobs, '{}'))
       and clinic_id = v_org
       and patient_id is null
       and deleted_at is null
       and lower(btrim(coalesce(patsient, ''))) = lower(btrim(v_name))
    returning id
  )
  select coalesce(array_agg(id), '{}') into v_ids from linked;

  if cardinality(v_ids) > 0 then
    perform public.audit(v_org, 'link_jobs', 'patient:' || p_patient,
      jsonb_build_object('jobs', cardinality(v_ids), 'job_ids', to_jsonb(v_ids)));
  end if;
  return cardinality(v_ids);
end;
$$;
revoke execute on function public.link_patient_jobs(uuid, uuid[]) from public, anon;
grant execute on function public.link_patient_jobs(uuid, uuid[]) to authenticated;

select public.lock_anon_functions();
