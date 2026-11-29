-- ============================================================================
-- Wivo — migration 156: saving a step rate works again
-- Run AFTER sql/155. Then, as a SEPARATE query:  notify pgrst, 'reload schema';
-- ============================================================================
--
-- sql/155's write policy on step_rate checked "is this person in the clinic"
-- with is_clinic_member(), which sql/123 takes away from signed-in users (it
-- answers about ANY clinic, so only the database's own functions may call it).
-- Postgres asks for the right to run every function in a policy, so every
-- insert and update failed — the owner's too: "You don't have permission for
-- this".
--
-- The fix: a function that answers only about the CALLER'S OWN clinic, which
-- signed-in users may run, and the same policy built on it. Who may write does
-- not change: the owner and whoever has payroll.manage (can_manage_payroll).
--
-- Test: sql/test/stepPayAccess.test.ts (which also fails for any policy that
-- calls a function signed-in users may not run).
-- ============================================================================

set lock_timeout = '10s';

/** Is this person an owner or worker of MY clinic? */
create or replace function public.in_my_clinic(p_profile uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.profiles
                  where id = p_profile and clinic_id = public.my_clinic_id() and role in ('owner', 'worker'))
$$;
revoke execute on function public.in_my_clinic(uuid) from public, anon;
grant execute on function public.in_my_clinic(uuid) to authenticated;

drop policy if exists "step_rate_manage" on public.step_rate;
create policy "step_rate_manage" on public.step_rate for all to authenticated
  using (org_id = public.my_clinic_id() and public.can_manage_payroll())
  with check (org_id = public.my_clinic_id() and public.can_manage_payroll()
              and (profile_id is null or public.in_my_clinic(profile_id)));

select public.lock_anon_functions();

-- Read-only check (run on its own): sql/maintenance/check-step-pay.sql
