-- ============================================================================
-- Wivo - migration 174: the patient price list for treatment plans
-- Run this ON ITS OWN, in a separate query, AFTER 173.
-- Then, as a SEPARATE query:  notify pgrst, 'reload schema';
-- ============================================================================
--
-- docs/PLAN-TREATMENT-PLAN.md 5.1 and 5.8, release 1 step 3 (the plan's
-- sql/170, renumbered: 170 to 173 went to self-serve onboarding).
--
-- 1. patient_price_list(): the clinic's one patient price list
--    (clinic_settings.public_services, Settings -> Patient price list), with
--    its new treatment plan part, for whoever builds plans. Until now only
--    owners and admins read it (clinic_settings_private, sql/102). Now also
--    the holders of treatment_plans.read, WITHOUT `sisemine` (the internal
--    notes): only owners and admins get those. It also gives the clinic's
--    closed days (broneering.puhkused), and nothing else of `broneering`,
--    for the plan's estimate of visit days.
--    Stable (it only reads), security definer, the second factor required,
--    another clinic gets nothing: the caller's own clinic is the only one.
--    The answer: {"services": [...], "closed": ["YYYY-MM-DD", ...]}.
--
-- 2. The two new permissions, treatment_plans.read and treatment_plans.write
--    (the app: shared/permissions.ts, docs/PERMISSIONS.md), given to the
--    members who had their role's starting point (Kevin, 2026-12-02,
--    decision 2):
--      - both: every worker whose org_role is 'doctor', and every member
--        whose grants are exactly the doctor preset (jobs.read, jobs.write,
--        patients.read, patients.write);
--      - read: every member whose grants are exactly the secretary preset
--        (jobs.read, network.orders, as sql/163 left it).
--    Owners have every permission and admins have both without a grant
--    (has_perm_or_admin). Technicians get nothing. A permission the owner
--    already set (granted or not) is left as it is.
--    The read-only check sql/maintenance/check-patient-price-list.sql lists
--    who has them.
--
-- No new table, no column: the price list's plan part lives in its jsonb.
-- Changes no existing price list. Ends with lock_anon_functions().
-- Tests: sql/test/patientPriceList.test.ts.
-- ============================================================================

set lock_timeout = '10s';

-- -- 1. The reader -------------------------------------------------------------

/** The patient price list for treatment_plans.read; `sisemine` for owners and admins only. */
create or replace function public.patient_price_list()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_org      uuid := public.my_org_id();
  v_services jsonb;
  v_closed   jsonb;
begin
  if v_org is null or not public.has_mfa() then
    raise exception 'Sign in with your second factor first' using errcode = '42501', hint = 'mfa_required';
  end if;
  if not public.has_perm_or_admin('treatment_plans.read') then
    raise exception 'Reading the patient price list needs treatment_plans.read' using errcode = '42501';
  end if;

  select case when jsonb_typeof(s.public_services) = 'array' then s.public_services else '[]'::jsonb end,
         case when jsonb_typeof(s.broneering -> 'puhkused') = 'array' then s.broneering -> 'puhkused' else '[]'::jsonb end
    into v_services, v_closed
    from public.clinic_settings s
   where s.clinic_id = v_org;

  -- Only objects; the internal part only for owners and admins.
  select coalesce(jsonb_agg(case when public.is_org_admin() then e else e - 'sisemine' end order by n), '[]'::jsonb)
    into v_services
    from jsonb_array_elements(coalesce(v_services, '[]'::jsonb)) with ordinality as x(e, n)
   where jsonb_typeof(e) = 'object';

  -- Only well-formed days.
  select coalesce(jsonb_agg(d order by d), '[]'::jsonb)
    into v_closed
    from (select distinct e #>> '{}' as d
            from jsonb_array_elements(coalesce(v_closed, '[]'::jsonb)) e
           where jsonb_typeof(e) = 'string' and (e #>> '{}') ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$') days;

  return jsonb_build_object('services', v_services, 'closed', v_closed);
end;
$$;
revoke execute on function public.patient_price_list() from public, anon;
grant execute on function public.patient_price_list() to authenticated;

-- -- 2. The default grants -----------------------------------------------------

-- Doctors by role.
insert into public.worker_permissions (profile_id, clinic_id, permission, granted)
select p.id, p.clinic_id, k.permission, true
  from public.profiles p
 cross join (values ('treatment_plans.read'), ('treatment_plans.write')) as k(permission)
 where p.clinic_id is not null and p.role = 'worker' and p.org_role = 'doctor'
on conflict (profile_id, permission) do nothing;

-- Exactly the doctor preset.
insert into public.worker_permissions (profile_id, clinic_id, permission, granted)
select w.profile_id, w.clinic_id, k.permission, true
  from (select profile_id, clinic_id
          from public.worker_permissions
         group by profile_id, clinic_id
        having array_agg(permission order by permission) filter (where granted)
               = array['jobs.read', 'jobs.write', 'patients.read', 'patients.write']) w
 cross join (values ('treatment_plans.read'), ('treatment_plans.write')) as k(permission)
on conflict (profile_id, permission) do nothing;

-- Exactly the secretary preset: read.
insert into public.worker_permissions (profile_id, clinic_id, permission, granted)
select w.profile_id, w.clinic_id, 'treatment_plans.read', true
  from public.worker_permissions w
 group by w.profile_id, w.clinic_id
having array_agg(w.permission order by w.permission) filter (where w.granted) = array['jobs.read', 'network.orders']
on conflict (profile_id, permission) do nothing;

select public.lock_anon_functions();

-- -- Verify (read only) ----------------------------------------------------------
-- sql/maintenance/check-patient-price-list.sql
