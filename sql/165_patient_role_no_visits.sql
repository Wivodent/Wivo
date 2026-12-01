-- ============================================================================
-- Wivo — migration 165: a patient-role login sees no clinic visits
-- Run AFTER sql/164. Then, as a SEPARATE query:  notify pgrst, 'reload schema';
-- ============================================================================
--
-- Audit, 2026-12-01 (Kevin's decision 3): has_perm (sql/083) answered TRUE
-- for 'visits.read' to any login whose profiles.role is 'patient', and the
-- visits policy (sql/068) is `clinic_id = my_clinic_id() and
-- has_perm('visits.read')`, so such a login would have read EVERY visit of
-- its clinic, not only its own. No code makes a patient-role profile today;
-- this closes it before one ever exists.
--
-- 1. has_perm: a patient-role login has no permission at all (it was
--    visits.read). Everything else is as in sql/083.
-- 2. The visit policies also refuse a patient-role login by themselves, so a
--    later has_perm change cannot open them again.
--
-- A patient seeing their OWN visits would need profiles.patient_id and a
-- policy of its own; not built (no patient logins exist).
--
-- Read-only check: sql/maintenance/check-patient-role-visits.sql.
-- ============================================================================

set lock_timeout = '10s';

create or replace function public.has_perm(perm text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select case
    when auth.uid() is null then false
    when public.my_role() = 'owner' then true
    -- sql/165: nothing for a patient-role login (it was visits.read: every visit of the clinic).
    when public.my_role() = 'patient' then false
    else exists (
      select 1 from public.worker_permissions
       where profile_id = auth.uid()
         and clinic_id = public.my_clinic_id()
         and permission = perm
         and granted
    )
  end
$$;

drop policy if exists "visits_select" on public.visits;
drop policy if exists "visits_update" on public.visits;
drop policy if exists "visits_delete" on public.visits;
create policy "visits_select" on public.visits
  for select using (clinic_id = public.my_clinic_id() and public.my_role() is distinct from 'patient' and public.has_perm('visits.read'));
create policy "visits_update" on public.visits
  for update using (clinic_id = public.my_clinic_id() and public.my_role() is distinct from 'patient' and public.has_perm('visits.write'))
  with check (clinic_id = public.my_clinic_id() and public.my_role() is distinct from 'patient' and public.has_perm('visits.write'));
create policy "visits_delete" on public.visits
  for delete using (clinic_id = public.my_clinic_id() and public.my_role() is distinct from 'patient' and public.has_perm('visits.write'));

select public.ensure_mfa_policies();
select public.lock_anon_functions();
