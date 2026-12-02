-- ============================================================================
-- READ ONLY. Run BEFORE sql/179 (health notes for doctors only): who keeps
-- the patients' health notes and who LOSES them. Paste whole into the SQL
-- Editor (the test copy first). It changes nothing, and it runs the same
-- before and after 179.
--
-- One row per member (owners and workers) of each clinic: the member's name,
-- role and organisation role, never a patient. The notes are the treatment
-- notes, allergies, material and shade preferences, occlusion and TMJ.
--   had_notes   reads them today: an owner, or patients.read granted
--   health_179  holds patients.health after 179: owners; admins (org_role
--               owner or admin); org_role 'doctor'; grants exactly the doctor
--               preset; or patients.health already set (a refusal stays)
--   on_card     sees them on the patient card after 179: health_179 and
--               reads patients (owner, or patients.read)
--   change      keeps / LOSES / - (nobody who cannot read patients gains
--               the notes on the card)
-- For every LOSES who needs the notes: grant "Health notes" in Team after
-- 179, or make them a doctor (org_role) before it.
-- ============================================================================

with m as (
  select c.name as clinic, p.id, p.full_name, p.role, p.org_role,
         coalesce(array_agg(w.permission order by w.permission) filter (where w.granted), '{}') as granted,
         bool_or(w.permission = 'patients.health') as health_row,
         coalesce(bool_or(w.permission = 'patients.health' and w.granted), false) as health_granted
    from public.profiles p
    join public.clinics c on c.id = p.clinic_id
    left join public.worker_permissions w on w.profile_id = p.id and w.clinic_id = p.clinic_id
   where p.role in ('owner', 'worker')
   group by c.name, p.id, p.full_name, p.role, p.org_role
), d as (
  select m.*,
         m.role = 'owner' or 'patients.read' = any(m.granted) as reads_patients,
         m.role = 'owner'
           or m.org_role in ('owner', 'admin')
           or case when coalesce(m.health_row, false) then m.health_granted
                   else m.org_role = 'doctor'
                        or m.granted = array['jobs.read', 'jobs.write', 'patients.read', 'patients.write', 'treatment_plans.read', 'treatment_plans.write']
                        or m.granted = array['jobs.read', 'jobs.write', 'patients.read', 'patients.write']
              end as health_179
    from m
)
select clinic,
       coalesce(full_name, '(no name)') as member,
       role,
       coalesce(org_role, '-') as org_role,
       array_to_string(granted, ', ') as granted,
       reads_patients as had_notes,
       health_179,
       health_179 and reads_patients as on_card,
       case when reads_patients and health_179 then 'keeps'
            when reads_patients then 'LOSES'
            else '-' end as change
  from d
 order by clinic, (reads_patients and not health_179) desc, role desc, member;
