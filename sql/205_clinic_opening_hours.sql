-- ============================================================================
-- 205: the clinic's opening hours and chairs for booking a plan's visits
-- (Kevin, 2026-12-04; S5).
--
-- Picking a plan visit's time warns when the slot is taken or outside the
-- clinic's hours, and shows the clinic's week. The hours, the breaks, the
-- closed days and how many visits can run at once (chairs) are in
-- clinic_settings.broneering, which only owners and admins read (sql/102: the
-- column also holds the website's payment settings). The doctor booking a
-- plan needs the hours, not the rest.
--
-- clinic_opening_hours(): for a member who may read the calendar
-- (visits.read), the caller's own clinic's tooajad, pausid, puhkused, kohti
-- and samm from broneering, and nothing else from it; null for anyone else,
-- and for a clinic that has set none. Read only (stable).
--
-- The calendar records no treating doctor or chair per visit: the warning
-- counts the visits at that time against the clinic's chairs.
--
-- Run on the test copy only, alone, after 204; then
-- `notify pgrst, 'reload schema';` and
-- sql/maintenance/check-clinic-opening-hours.sql.
-- ============================================================================

create or replace function public.clinic_opening_hours()
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select case
           when s.broneering is null then null
           else nullif(jsonb_strip_nulls(jsonb_build_object(
                  'tooajad', s.broneering->'tooajad',
                  'pausid', s.broneering->'pausid',
                  'puhkused', s.broneering->'puhkused',
                  'kohti', s.broneering->'kohti',
                  'samm', s.broneering->'samm')), '{}'::jsonb)
         end
    from public.clinic_settings s
   where s.clinic_id = public.my_clinic_id()
     and public.has_mfa()
     and public.my_role() is distinct from 'patient'
     and public.has_perm('visits.read')
$$;

comment on function public.clinic_opening_hours() is
  'The caller''s clinic opening hours, breaks, closed days, chairs and step from broneering, for booking a plan visit (sql/205). visits.read only.';

revoke execute on function public.clinic_opening_hours() from public, anon;
grant execute on function public.clinic_opening_hours() to authenticated;

select public.ensure_mfa_policies();
select public.lock_anon_functions();
