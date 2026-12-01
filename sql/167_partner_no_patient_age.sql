-- ============================================================================
-- Wivo — migration 167: a partner never gets the patient's age
-- Run AFTER sql/166. Then, as a SEPARATE query:  notify pgrst, 'reload schema';
-- ============================================================================
--
-- Kevin's decision 4, 2026-12-01: partner_jobs() (sql/160) gave a partner
-- the patient's age, worked out from the birth date. The rule is that a
-- partner never sees who the patient is, and no birth date: the age is gone.
--
-- The column patient_age stays in the function's result, always NULL, as
-- patient_name, patient_phone and patient_email have been since sql/092: the
-- partner view (partner_job_view) and open_partner_job are built on this
-- result type, and older apps read the column. Nothing else changes: the
-- body is sql/160's, without the patients join it needed only for the age.
--
-- Read-only check: sql/maintenance/check-partner-no-age.sql.
-- ============================================================================

set lock_timeout = '10s';

/** As sql/160, without the patient's age (sql/167). */
create or replace function public.partner_jobs()
returns table (
  share_id uuid, job_id uuid, job_code text, owner_org uuid, owner_org_name text, case_type text,
  visibility text, role text, assigned_stages text[], status text, can_move boolean, next_stage text,
  received_on date, due_at timestamptz, work_type text, work_items jsonb, teeth text, material text,
  shade text, stump_shade text, description text, rush boolean, model boolean, revisions jsonb,
  partner_price numeric, patient_age int, patient_sex text, patient_name text, patient_phone text,
  patient_email text, open_questions int, shared_at timestamptz
)
language sql
stable
security definer
set search_path = public
as $$
  select s.id, j.id, j.job_code, s.owner_org, c.name, s.case_type, 'partial'::text, s.role, s.assigned_stages,
         j.status,
         public.share_is_active(s) and j.status = any(s.assigned_stages) and public.has_perm('jobs.write'),
         public.next_stage(s.owner_org, j.status),
         j.kuupaev, j.valmis_aeg, public.redact_identity(j.too, t.terms),
         public.redact_identity_json(public.partner_work_items(j.work_items), t.terms),
         public.redact_identity(j.hambad, t.terms), public.redact_identity(j.materjal, t.terms),
         public.redact_identity(j.varv, t.terms), public.redact_identity(j.kondivarv, t.terms),
         public.redact_identity(j.kirjeldus, t.terms), j.kiirtoo, coalesce(j.mudel, false),
         public.redact_identity_json(public.partner_revisions(j.revisions), t.terms),
         s.partner_price,
         null::int,  -- sql/167: the patient's age, never (it came from the birth date)
         null::text,
         null::text, null::text, null::text,
         (select count(*)::int from public.messages m join public.channels ch on ch.id = m.channel_id
           where ch.job_id = j.id and ch.kind = 'too' and m.is_question and m.resolved_at is null
             and m.deleted_at is null and m.job_stage_id is null and m.stage_key is null
             and public.partner_sees(m.author_org, m.created_at, s)),
         s.created_at
    from public.job_share s
    join public.partnership p on p.id = s.partnership_id
    join public.jobs j on j.id = s.job_id
    join public.clinics c on c.id = s.owner_org
    cross join lateral (select public.identity_terms(j.patient_id, j.patsient) as terms) t
   where s.partner_org = public.my_org_id()
     and s.revoked_at is null
     and public.has_perm('jobs.read')
     and (p.status in ('active', 'suspended') or (p.status = 'ended' and p.readonly_until > now()))
$$;

select public.lock_anon_functions();
