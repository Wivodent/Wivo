-- ============================================================================
-- Wivo - migration 179: health notes for doctors only (patients.health)
-- Run this ON ITS OWN, in a separate query, AFTER 178.
-- Then, as a SEPARATE query:  notify pgrst, 'reload schema';
-- BEFORE running it: sql/maintenance/check-patient-health-access.sql (who
-- keeps and who loses the health notes).
-- ============================================================================
--
-- docs/PLAN-PATIENT-CARD.md, "What needs a migration" 1. Until now anyone
-- with patients.read read the health notes (GDPR Art. 9): the treatment
-- notes, allergies, material and shade preferences, occlusion and TMJ, the
-- six columns ravikaart, allergiad, eelistused, varvi_eelistus, lougad and
-- lougaliiges of `patients`. Hiding them on screen protects nothing.
--
-- 1. patient_health: one row per patient, the six notes, and who last
--    checked them and when (checked_at, checked_by: the database's clock
--    and the signed-in person, never what the app sends). org_id is always
--    the patient's clinic (set here). Deleted with the patient.
--    WHO: reading needs patients.health; writing needs patients.health and
--    patients.write (has_perm_or_admin for patients.health: owners and
--    admins always; patients.write as on `patients`). A patient-role login
--    gets nothing; another clinic gets nothing; the second factor is
--    required (ensure_mfa_policies); anon gets nothing; no partner reads it.
--    Nobody deletes a row through the API (clear the notes instead); a
--    patient's deletion takes it with them. Every change is in the audit
--    log as "changed" under the patient, never what it says.
-- 2. The data moves: every patient's six notes are copied into
--    patient_health, verbatim, and the copy is compared field by field in
--    this same transaction; if one differs, the migration stops and
--    nothing is changed.
-- 3. THE OLD COLUMNS STAY (no column is dropped) but no longer hold the
--    notes: each holds the text of patient_health_moved_text() ("Health
--    notes moved: update Wivo to see them."), for every patient of a
--    clinic, so `select *` on patients (old builds, realtime) shows nobody
--    a note, and an old build's card says why the fields look like that
--    instead of showing an empty allergy field. A row with no clinic (from
--    the single-clinic days; RLS shows it to nobody) is left as it was.
--    WHY NOT COLUMN PRIVILEGES: a column privilege is the same for every
--    signed-in user, doctors included, and `select *` on a table with one
--    column not granted is refused as a whole ("permission denied for
--    table patients"). Every build up to 2.4.0 (Dentiks's desktops today)
--    reads patients with `select *`, and its save and create read the row
--    back with `*`: the patient list, the card, Add Job's patient picker
--    and creating a patient would all fail for everyone until they update.
-- 4. OLD BUILDS keep working (patients_health_route, before every insert
--    and update of patients):
--    - an old build sends back what it read (the moved text, or nothing):
--      that is no change, and the save of the other fields goes through;
--    - an old build that types a health note: for someone with
--      patients.health, it goes into patient_health when that note is
--      empty there or the same; anything else (a note that would overwrite
--      one the old build cannot see, or no patients.health) is refused with
--      "Update Wivo" (SQLSTATE PT426, HTTP 426, hint update_required, as
--      sql/104), so nothing is lost and nothing is overwritten unseen;
--    - the column always gets the moved text back.
--    The service role and the SQL Editor (no signed-in user) are routed
--    without a check.
-- 5. The permission patients.health, given (Kevin's rule for this step) to
--    every worker whose org_role is 'doctor', and every member whose grants
--    are exactly the doctor preset (before or after sql/174). Owners have
--    every permission; admins have it without a grant. Nobody else: a
--    technician, secretary or assistant with patients.read LOSES the
--    health notes. A patients.health the owner already set is left as it is.
-- 6. audit_field_rules() redefined (as sql/157) with patient_health's
--    columns; patient_health is in the realtime publication.
--
-- New table: org_id, RLS, ensure_mfa_policies(). New functions:
-- lock_anon_functions(). ASCII only.
-- Tests: sql/test/patientHealth.test.ts.
-- ============================================================================

set lock_timeout = '10s';

-- -- 1. The table ----------------------------------------------------------------

-- Deferrable: an old build's new patient with a note is routed in the
-- patients insert itself, before that row exists (section 4). The cascade on
-- delete is not deferred (a referential action never is).
create table if not exists public.patient_health (
  patient_id      uuid primary key references public.patients(id) on delete cascade deferrable initially deferred,
  org_id          uuid not null references public.clinics(id) on delete cascade,
  ravikaart       text,
  allergiad       text,
  eelistused      text,
  varvi_eelistus  text,
  lougad          text,
  lougaliiges     text,
  checked_at      timestamptz,
  checked_by      uuid references public.profiles(id) on delete set null,
  updated_at      timestamptz not null default now(),
  updated_by      uuid references public.profiles(id) on delete set null
);
create index if not exists patient_health_org_idx on public.patient_health (org_id);

/** What the old columns hold once the notes have moved (old builds show it in the fields). */
create or replace function public.patient_health_moved_text()
returns text
language sql
immutable
set search_path = public
as $$
  select 'Health notes moved: update Wivo to see them.'::text
$$;
revoke execute on function public.patient_health_moved_text() from public, anon, authenticated;

/** A value written into an old column: null when it is empty or only the moved text. */
create or replace function public.patient_health_written(p text)
returns text
language sql
immutable
set search_path = public
as $$
  select nullif(btrim(replace(coalesce(p, ''), public.patient_health_moved_text(), '')), '')
$$;
revoke execute on function public.patient_health_written(text) from public, anon, authenticated;

-- -- 2. The guard: the patient's clinic, who checked, who changed -------------------

create or replace function public.patient_health_guard()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_org uuid;
begin
  if tg_op = 'UPDATE' and new.patient_id is distinct from old.patient_id then
    raise exception 'Health notes stay with their patient' using errcode = '42501';
  end if;

  select p.clinic_id into v_org from public.patients p where p.id = new.patient_id;
  if v_org is null then
    -- Only the patients trigger writes the notes of the patient it is inserting.
    if coalesce(current_setting('wivo.health_route', true), '') <> new.patient_id::text then
      raise exception 'Patient not found' using errcode = '42501';
    end if;
  else
    new.org_id := v_org;
  end if;

  if auth.uid() is not null then
    -- Checked: now, by whoever is signed in. A check is never taken back.
    if tg_op = 'INSERT' then
      if new.checked_at is not null or new.checked_by is not null then
        new.checked_at := now();
        new.checked_by := auth.uid();
      end if;
    elsif new.checked_at is distinct from old.checked_at or new.checked_by is distinct from old.checked_by then
      if new.checked_at is null then
        new.checked_at := old.checked_at;
        new.checked_by := old.checked_by;
      else
        new.checked_at := now();
        new.checked_by := auth.uid();
      end if;
    end if;
    if tg_op = 'INSERT'
       or new.ravikaart is distinct from old.ravikaart or new.allergiad is distinct from old.allergiad
       or new.eelistused is distinct from old.eelistused or new.varvi_eelistus is distinct from old.varvi_eelistus
       or new.lougad is distinct from old.lougad or new.lougaliiges is distinct from old.lougaliiges then
      new.updated_at := now();
      new.updated_by := auth.uid();
    elsif tg_op = 'UPDATE' then
      new.updated_at := old.updated_at;
      new.updated_by := old.updated_by;
    end if;
  end if;
  return new;
end;
$$;
revoke execute on function public.patient_health_guard() from public, anon, authenticated;

drop trigger if exists patient_health_guard on public.patient_health;
create trigger patient_health_guard before insert or update on public.patient_health
  for each row execute function public.patient_health_guard();

-- -- 3. Row level security ---------------------------------------------------------

alter table public.patient_health enable row level security;

revoke all on public.patient_health from anon;
revoke all on public.patient_health from authenticated;
grant select, insert, update on public.patient_health to authenticated;

drop policy if exists "patient_health_select" on public.patient_health;
create policy "patient_health_select" on public.patient_health for select to authenticated
  using (org_id = public.my_org_id() and public.my_role() is distinct from 'patient'
         and public.has_perm_or_admin('patients.health'));
drop policy if exists "patient_health_insert" on public.patient_health;
create policy "patient_health_insert" on public.patient_health for insert to authenticated
  with check (org_id = public.my_org_id() and public.my_role() is distinct from 'patient'
              and public.has_perm_or_admin('patients.health') and public.has_perm('patients.write'));
drop policy if exists "patient_health_update" on public.patient_health;
create policy "patient_health_update" on public.patient_health for update to authenticated
  using (org_id = public.my_org_id() and public.my_role() is distinct from 'patient'
         and public.has_perm_or_admin('patients.health') and public.has_perm('patients.write'))
  with check (org_id = public.my_org_id() and public.my_role() is distinct from 'patient'
              and public.has_perm_or_admin('patients.health') and public.has_perm('patients.write'));
-- No delete policy: nobody deletes through the API; the patient's deletion cascades.

-- -- 4. The audit: which note changed, never what it says --------------------------

create or replace function public.audit_patient_health()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_changes jsonb;
begin
  -- Depth 2 is an old build's note, routed by patients_health_route.
  if auth.uid() is null or pg_trigger_depth() > 2 then
    return null;
  end if;
  begin
    v_changes := public.audit_changes('patient_health',
      case when tg_op = 'INSERT' then null else to_jsonb(old) end, to_jsonb(new));
  exception when others then
    v_changes := '{"unreadable": true}';
  end;
  if v_changes <> '{}' then
    perform public.audit(new.org_id, 'edit', 'patient:' || new.patient_id, jsonb_build_object('changes', v_changes));
  end if;
  return null;
end;
$$;
revoke execute on function public.audit_patient_health() from public, anon, authenticated;

drop trigger if exists audit_patient_health on public.patient_health;
create trigger audit_patient_health after insert or update on public.patient_health
  for each row execute function public.audit_patient_health();

-- -- 5. The copy, checked before anything else changes ----------------------------

insert into public.patient_health (patient_id, org_id, ravikaart, allergiad, eelistused, varvi_eelistus, lougad, lougaliiges)
select p.id, p.clinic_id,
       nullif(p.ravikaart, public.patient_health_moved_text()), nullif(p.allergiad, public.patient_health_moved_text()),
       nullif(p.eelistused, public.patient_health_moved_text()), nullif(p.varvi_eelistus, public.patient_health_moved_text()),
       nullif(p.lougad, public.patient_health_moved_text()), nullif(p.lougaliiges, public.patient_health_moved_text())
  from public.patients p
 where p.clinic_id is not null
   and (public.patient_health_written(p.ravikaart) is not null or public.patient_health_written(p.allergiad) is not null
        or public.patient_health_written(p.eelistused) is not null or public.patient_health_written(p.varvi_eelistus) is not null
        or public.patient_health_written(p.lougad) is not null or public.patient_health_written(p.lougaliiges) is not null)
on conflict (patient_id) do nothing;

do $$
declare
  n int;
begin
  select count(*) into n
    from public.patients p
   where p.clinic_id is not null
     and (public.patient_health_written(p.ravikaart) is not null or public.patient_health_written(p.allergiad) is not null
          or public.patient_health_written(p.eelistused) is not null or public.patient_health_written(p.varvi_eelistus) is not null
          or public.patient_health_written(p.lougad) is not null or public.patient_health_written(p.lougaliiges) is not null)
     and not exists (
       select 1 from public.patient_health h
        where h.patient_id = p.id and h.org_id = p.clinic_id
          and h.ravikaart is not distinct from nullif(p.ravikaart, public.patient_health_moved_text())
          and h.allergiad is not distinct from nullif(p.allergiad, public.patient_health_moved_text())
          and h.eelistused is not distinct from nullif(p.eelistused, public.patient_health_moved_text())
          and h.varvi_eelistus is not distinct from nullif(p.varvi_eelistus, public.patient_health_moved_text())
          and h.lougad is not distinct from nullif(p.lougad, public.patient_health_moved_text())
          and h.lougaliiges is not distinct from nullif(p.lougaliiges, public.patient_health_moved_text()));
  if n > 0 then
    raise exception 'sql/179: the health notes of % patient(s) did not copy exactly; nothing was changed', n;
  end if;
end $$;

-- The copy's foreign key checks now, not at the end: a table with checks
-- still waiting cannot be altered (ensure_mfa_policies below).
set constraints all immediate;

-- -- 6. Old builds: a note written into patients goes to patient_health, or is refused --

create or replace function public.patients_health_route()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_moved   constant text := public.patient_health_moved_text();
  v_fields  constant text[] := array['ravikaart', 'allergiad', 'eelistused', 'varvi_eelistus', 'lougad', 'lougaliiges'];
  v_row     jsonb := to_jsonb(new);
  v_have    jsonb;
  v_in      jsonb := '{}';
  f         text;
  v         text;
begin
  -- A row of no clinic is nobody's (RLS shows it to nobody): left as it is.
  if new.clinic_id is null then
    return new;
  end if;

  select to_jsonb(h) into v_have from public.patient_health h where h.patient_id = new.id;

  foreach f in array v_fields loop
    v := public.patient_health_written(v_row ->> f);
    if v is not null then
      if auth.uid() is not null then
        if public.my_role() is not distinct from 'patient' or not public.has_perm_or_admin('patients.health')
           or coalesce(nullif(btrim(v_have ->> f), ''), v) <> v then
          raise exception 'Update Wivo: this version can no longer save health notes. Close and reopen Wivo, or reload the page.'
            using errcode = 'PT426', hint = 'update_required', detail = 'patient_health';
        end if;
      end if;
      v_in := v_in || jsonb_build_object(f, v);
    end if;
  end loop;

  if v_in <> '{}' then
    perform set_config('wivo.health_route', new.id::text, true);
    insert into public.patient_health (patient_id, org_id, ravikaart, allergiad, eelistused, varvi_eelistus, lougad, lougaliiges)
    values (new.id, new.clinic_id, v_in ->> 'ravikaart', v_in ->> 'allergiad', v_in ->> 'eelistused',
            v_in ->> 'varvi_eelistus', v_in ->> 'lougad', v_in ->> 'lougaliiges')
    on conflict (patient_id) do update set
      ravikaart      = coalesce(excluded.ravikaart, patient_health.ravikaart),
      allergiad      = coalesce(excluded.allergiad, patient_health.allergiad),
      eelistused     = coalesce(excluded.eelistused, patient_health.eelistused),
      varvi_eelistus = coalesce(excluded.varvi_eelistus, patient_health.varvi_eelistus),
      lougad         = coalesce(excluded.lougad, patient_health.lougad),
      lougaliiges    = coalesce(excluded.lougaliiges, patient_health.lougaliiges);
    perform set_config('wivo.health_route', '', true);
  end if;

  -- A patient moved to another clinic (only the SQL Editor can) takes the notes along.
  if tg_op = 'UPDATE' and new.clinic_id is distinct from old.clinic_id then
    update public.patient_health set org_id = new.clinic_id where patient_id = new.id;
  end if;

  new.ravikaart := v_moved;
  new.allergiad := v_moved;
  new.eelistused := v_moved;
  new.varvi_eelistus := v_moved;
  new.lougad := v_moved;
  new.lougaliiges := v_moved;
  return new;
end;
$$;
revoke execute on function public.patients_health_route() from public, anon, authenticated;

drop trigger if exists patients_health_route on public.patients;
create trigger patients_health_route before insert or update on public.patients
  for each row execute function public.patients_health_route();

-- -- 7. The old columns no longer hold the notes ------------------------------------

-- Copied and compared above; the trigger above writes the moved text.
-- patients.updated_at is not touched (nothing about the patient changed).
-- All six at once, so the trigger sees nothing written.
update public.patients
   set ravikaart = public.patient_health_moved_text(), allergiad = public.patient_health_moved_text(),
       eelistused = public.patient_health_moved_text(), varvi_eelistus = public.patient_health_moved_text(),
       lougad = public.patient_health_moved_text(), lougaliiges = public.patient_health_moved_text()
 where clinic_id is not null
   and (ravikaart is distinct from public.patient_health_moved_text() or allergiad is distinct from public.patient_health_moved_text()
        or eelistused is distinct from public.patient_health_moved_text() or varvi_eelistus is distinct from public.patient_health_moved_text()
        or lougad is distinct from public.patient_health_moved_text() or lougaliiges is distinct from public.patient_health_moved_text());

-- -- 8. The default grants -------------------------------------------------------------

-- Doctors by role.
insert into public.worker_permissions (profile_id, clinic_id, permission, granted)
select p.id, p.clinic_id, 'patients.health', true
  from public.profiles p
 where p.clinic_id is not null and p.role = 'worker' and p.org_role = 'doctor'
on conflict (profile_id, permission) do nothing;

-- Exactly the doctor preset (as sql/174 left it, or as it was before).
insert into public.worker_permissions (profile_id, clinic_id, permission, granted)
select w.profile_id, w.clinic_id, 'patients.health', true
  from public.worker_permissions w
 group by w.profile_id, w.clinic_id
having array_agg(w.permission order by w.permission) filter (where w.granted)
         = array['jobs.read', 'jobs.write', 'patients.read', 'patients.write', 'treatment_plans.read', 'treatment_plans.write']
    or array_agg(w.permission order by w.permission) filter (where w.granted)
         = array['jobs.read', 'jobs.write', 'patients.read', 'patients.write']
on conflict (profile_id, permission) do nothing;

-- -- 9. The audit's field rules (as sql/157, plus patient_health) ---------------------

create or replace function public.audit_field_rules()
returns table (tbl text, col text, rule text)
language sql
immutable
set search_path = public
as $$
  values
    -- jobs: the work, the people, the dates, the links, the money
    ('jobs', 'too', 'value'), ('jobs', 'materjal', 'value'), ('jobs', 'varv', 'value'),
    ('jobs', 'kondivarv', 'value'), ('jobs', 'masina', 'value'), ('jobs', 'hambad', 'teeth'),
    ('jobs', 'kiirtoo', 'value'), ('jobs', 'mudel', 'value'), ('jobs', 'materjali_yhikud', 'value'),
    ('jobs', 'assigned_to', 'member'), ('jobs', 'designed_by', 'member'),
    ('jobs', 'kuupaev', 'value'), ('jobs', 'valmis_aeg', 'value'), ('jobs', 'valmis_kuupaev', 'value'),
    ('jobs', 'delivery_status', 'value'), ('jobs', 'delivered_at', 'value'),
    ('jobs', 'customer_id', 'value'), ('jobs', 'patient_id', 'value'),
    ('jobs', 'hind', 'value'), ('jobs', 'disain_hind', 'value'), ('jobs', 'makstud', 'value'),
    ('jobs', 'makse_kuupaev', 'value'), ('jobs', 'extras', 'value'), ('jobs', 'kulu_yle', 'value'),
    ('jobs', 'rev_hambad', 'teeth'), ('jobs', 'rev_varv', 'value'), ('jobs', 'uus_valmis', 'value'),
    ('jobs', 'status', 'stage'),
    -- jobs: typed by hand, so it could name someone
    ('jobs', 'patsient', 'changed'), ('jobs', 'kirjeldus', 'changed'), ('jobs', 'muudatused', 'changed'),
    ('jobs', 'customer_ref', 'changed'), ('jobs', 'print_id', 'changed'), ('jobs', 'disain_id', 'changed'),
    ('jobs', 'mudel_id', 'changed'), ('jobs', 'extra_costs', 'changed'), ('jobs', 'markused', 'notes'),
    ('jobs', 'work_items', 'items'), ('jobs', 'revisions', 'remakes'),
    -- jobs: the database's own, or with an entry of their own (delete, restore)
    ('jobs', 'id', 'skip'), ('jobs', 'clinic_id', 'skip'), ('jobs', 'job_code', 'skip'),
    ('jobs', 'created_at', 'skip'), ('jobs', 'updated_at', 'skip'),
    ('jobs', 'deleted_at', 'skip'), ('jobs', 'deleted_by', 'skip'),
    -- jobs: the template and the fields its rules read (sql/122). The orderer
    -- never changes (guard_job_orderer), so it has nothing to record.
    ('jobs', 'template_id', 'value'), ('jobs', 'impression_type', 'value'),
    ('jobs', 'implant_count', 'value'), ('jobs', 'production_method', 'value'),
    ('jobs', 'printed_model', 'value'), ('jobs', 'ordered_by', 'skip'),
    -- jobs: who ordered it (sql/128)
    ('jobs', 'order_source', 'value'), ('jobs', 'order_doctor', 'member'),
    -- jobs: fitted, as the doctor or the client said it (sql/144)
    ('jobs', 'fitted_at', 'value'),
    -- jobs: when it left and arrived (sql/145); the note is typed by hand
    ('jobs', 'sent_at', 'skip'), ('jobs', 'received_reminded_at', 'skip'),
    ('jobs', 'received_at', 'value'), ('jobs', 'received_via', 'value'), ('jobs', 'received_note', 'changed'),
    -- jobs: the case beyond its items, the teeth marked missing (sql/157)
    ('jobs', 'case_meta', 'value'),

    -- a work item (jobs.work_items[], and a remake's)
    ('work_item', 'too', 'value'), ('work_item', 'hambad', 'teeth'), ('work_item', 'bridge', 'value'),
    ('work_item', 'materjal', 'value'), ('work_item', 'masina', 'value'), ('work_item', 'implantaadid', 'teeth'),
    ('work_item', 'kruvi', 'value'), ('work_item', 'kruvid', 'value'), ('work_item', 'designed_by', 'member'),
    ('work_item', 'disain_hambad', 'teeth'), ('work_item', 'note', 'changed'), ('work_item', 'id', 'skip'),
    -- a work item's case fields (sql/157): the label of a catalog material is
    -- `materjal`, so its id is not recorded twice; the design mode can be
    -- typed by hand
    ('work_item', 'restoration', 'value'), ('work_item', 'pontics', 'teeth'), ('work_item', 'cantilever', 'value'),
    ('work_item', 'connector', 'value'), ('work_item', 'method', 'value'), ('work_item', 'shade', 'value'),
    ('work_item', 'implantSpecs', 'value'), ('work_item', 'materialId', 'skip'), ('work_item', 'designMode', 'changed'),

    -- a remake (jobs.revisions[])
    ('remake', 'reasons', 'value'), ('remake', 'reason', 'value'), ('remake', 'hambad', 'teeth'),
    ('remake', 'purunenud_hambad', 'teeth'), ('remake', 'varv', 'value'), ('remake', 'kondivarv', 'value'),
    ('remake', 'materjal', 'value'), ('remake', 'deadline', 'value'), ('remake', 'price', 'value'),
    ('remake', 'kiirtoo', 'value'), ('remake', 'mudel', 'value'), ('remake', 'taspidev', 'value'),
    ('remake', 'uusi_tarvikuid', 'value'), ('remake', 'materjali_yhikud', 'value'),
    ('remake', 'assigned_to', 'member'), ('remake', 'designed_by', 'member'),
    ('remake', 'valmis_kuupaev', 'value'), ('remake', 'status', 'stage'), ('remake', 'work_items', 'items'),
    ('remake', 'note', 'changed'), ('remake', 'extra_costs', 'changed'), ('remake', 'print_id', 'changed'),
    ('remake', 'disain_id', 'changed'), ('remake', 'mudel_id', 'changed'),
    ('remake', 'id', 'skip'), ('remake', 'ts', 'skip'),

    -- patients: who they are is never recorded, only that it changed
    ('patients', 'turundusnousolek', 'value'),
    ('patients', 'nimi', 'changed'), ('patients', 'synniaeg', 'changed'), ('patients', 'telefon', 'changed'),
    ('patients', 'email', 'changed'), ('patients', 'arst', 'changed'), ('patients', 'kliinik', 'changed'),
    ('patients', 'ravikaart', 'changed'), ('patients', 'allergiad', 'changed'), ('patients', 'eelistused', 'changed'),
    ('patients', 'lougad', 'changed'), ('patients', 'markmed', 'changed'), ('patients', 'varvi_eelistus', 'changed'),
    ('patients', 'markused', 'notes'), ('patients', 'lougaliiges', 'changed'), ('patients', 'nousoleku_aeg', 'changed'),
    ('patients', 'id', 'skip'), ('patients', 'clinic_id', 'skip'),
    ('patients', 'created_at', 'skip'), ('patients', 'updated_at', 'skip'),

    -- the patient's health notes (sql/179): which one changed, never what it
    -- says; who checked is the entry's own author
    ('patient_health', 'ravikaart', 'changed'), ('patient_health', 'allergiad', 'changed'),
    ('patient_health', 'eelistused', 'changed'), ('patient_health', 'varvi_eelistus', 'changed'),
    ('patient_health', 'lougad', 'changed'), ('patient_health', 'lougaliiges', 'changed'),
    ('patient_health', 'checked_at', 'value'), ('patient_health', 'checked_by', 'skip'),
    ('patient_health', 'patient_id', 'skip'), ('patient_health', 'org_id', 'skip'),
    ('patient_health', 'updated_at', 'skip'), ('patient_health', 'updated_by', 'skip'),

    -- the patient's own tooth chart
    ('patient_teeth', 'staatus', 'value'), ('patient_teeth', 'markus', 'changed'),
    ('patient_teeth', 'patient_id', 'skip'), ('patient_teeth', 'fdi', 'skip'), ('patient_teeth', 'updated_at', 'skip')
$$;
revoke execute on function public.audit_field_rules() from public, anon, authenticated;

-- -- 10. Live updates ------------------------------------------------------------------

do $$
begin
  if not exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    create publication supabase_realtime;
  end if;
  if not exists (select 1 from pg_publication_tables
                  where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'patient_health') then
    alter publication supabase_realtime add table public.patient_health;
  end if;
end $$;

select public.ensure_mfa_policies();
select public.lock_anon_functions();

-- -- Verify (read only) ------------------------------------------------------------------
-- sql/maintenance/check-patient-health.sql
