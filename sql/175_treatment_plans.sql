-- ============================================================================
-- Wivo - migration 175: treatment plans (the builder)
-- Run this ON ITS OWN, in a separate query, AFTER 174.
-- Then, as a SEPARATE query:  notify pgrst, 'reload schema';
-- ============================================================================
--
-- docs/PLAN-TREATMENT-PLAN.md 5.2-5.4, 5.7-5.9, release 1 step 4 (the plan's
-- sql/171, renumbered). The doctor decides the treatment; Wivo only adds up
-- prices and times. Nothing here chooses, ranks or proposes a treatment.
--
-- A PLAN IS HEALTH DATA (GDPR Art. 9): it names teeth and treatments.
--
-- 1. treatment_plans: one course of treatment for one patient, in versions
--    (version, previous_id). status: draft, presented, accepted, replaced,
--    declined, cancelled. The patient's language for the options view and
--    the PDF (en, et, ru, lv): when none is given, the clinic's default.
--    Deleted with the patient (on delete cascade, decision Q12).
-- 2. treatment_plan_options: options A to D of a plan, at most four. The
--    doctor's title and sub-line (empty by default), "Doctor recommends"
--    (off by default; at most one per plan: a partial unique index), the
--    package discount (a percentage or an amount). No total is stored: the
--    app adds the items up (shared/plan), and the accepted snapshot freezes it.
-- 3. treatment_plan_items: the items of an option: the price list entry
--    (service_id), the names copied when added, the teeth (FDI), the jaw,
--    the material and who makes it, the shade or "Decide later", the unit
--    price, the quantity, the doctor's price, Add Job's case item, the note
--    for the lab. plan_id and org_id are always the option's (set here), so
--    RLS and the access copy read one table.
-- 4. treatment_plan_snapshots: what the patient was given (`presented`) or
--    accepted (`accepted`), with the SHA-256 of its JSON, computed here.
--    Never changed and never deleted, except with the patient.
-- 5. present_treatment_plan(plan, shown): the snapshot of what is shown, the
--    status 'presented', the prices valid until (today + the clinic's
--    planValidDays, default 30), the audit entry 'plan_present' with the
--    snapshot's hash. Used from release 2 (the options view and the PDF).
-- 6. The audit actions plan_present, plan_version, plan_cancel and
--    plan_accept (the last three for releases 3 and later), the constraint
--    redefined with the full list.
--
-- WHO (decision 2): reading needs treatment_plans.read, writing
-- treatment_plans.write (has_perm_or_admin: owners and admins always). A
-- patient-role login gets nothing (has_perm, sql/165). Another clinic gets
-- nothing. The second factor is required (ensure_mfa_policies). Nothing is
-- callable with the anon key. No partner organisation reads any of it.
-- A draft can be deleted; a presented or later plan cannot.
--
-- THE FREEZE: once a plan is accepted (and when replaced, declined or
-- cancelled) nothing of it changes: not the plan, its options or its items.
-- The only exceptions are the links (deposit_invoice_id, payment_plan_id)
-- and the status from accepted to replaced or cancelled. The app itself may
-- not set the status or the accepted fields: only the functions do
-- (present_treatment_plan now; accepting in release 3, with a fresh code),
-- each marking its own write for the guard (wivo.plan_fn, local to its
-- transaction; the API cannot set it).
--
-- No existing table changes. Ends with ensure_mfa_policies() (new tables)
-- and lock_anon_functions() (new functions).
-- Tests: sql/test/treatmentPlans.test.ts.
-- ============================================================================

set lock_timeout = '10s';

-- -- 1. The tables -------------------------------------------------------------

create table if not exists public.treatment_plans (
  id                  uuid primary key default gen_random_uuid(),
  org_id              uuid not null references public.clinics(id) on delete cascade,
  patient_id          uuid not null references public.patients(id) on delete cascade,
  version             int not null default 1 check (version between 1 and 1000),
  previous_id         uuid references public.treatment_plans(id) on delete set null,
  status              text not null default 'draft'
                      check (status in ('draft', 'presented', 'accepted', 'replaced', 'declined', 'cancelled')),
  title               text check (title is null or char_length(title) <= 200),
  doctor_id           uuid references public.profiles(id) on delete set null,
  language            text not null check (language in ('en', 'et', 'ru', 'lv')),
  prices_valid_until  date,
  chosen_option_id    uuid,
  pay_mode            text check (pay_mode is null or pay_mode in ('per_visit', 'instalments', 'all_at_once')),
  deposit             numeric(12,2) check (deposit is null or deposit >= 0),
  deposit_invoice_id  uuid references public.invoices(id) on delete set null,
  payment_plan_id     uuid references public.payment_plans(id) on delete set null,
  accepted_at         timestamptz,
  accepted_by         uuid references public.profiles(id) on delete set null,
  accepted_hash       text check (accepted_hash is null or accepted_hash ~ '^[0-9a-f]{64}$'),
  patient_agreed      boolean not null default false,
  note                text check (note is null or char_length(note) <= 4000),
  created_by          uuid references public.profiles(id) on delete set null default auth.uid(),
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);
create index if not exists treatment_plans_patient_idx on public.treatment_plans (org_id, patient_id);

create table if not exists public.treatment_plan_options (
  id                 uuid primary key default gen_random_uuid(),
  org_id             uuid not null references public.clinics(id) on delete cascade,
  plan_id            uuid not null references public.treatment_plans(id) on delete cascade,
  label              text not null check (label in ('A', 'B', 'C', 'D')),
  title              text check (title is null or char_length(title) <= 120),
  subtitle           text check (subtitle is null or char_length(subtitle) <= 200),
  doctor_recommends  boolean not null default false,
  discount_pct       numeric(5,2) check (discount_pct is null or (discount_pct >= 0 and discount_pct <= 100)),
  discount_amount    numeric(12,2) check (discount_amount is null or discount_amount >= 0),
  sort               int not null default 0,
  created_at         timestamptz not null default now()
);
create index if not exists treatment_plan_options_plan_idx on public.treatment_plan_options (plan_id);
-- "Doctor recommends": at most one option per plan, and only when the doctor sets it.
create unique index if not exists treatment_plan_options_one_recommendation
  on public.treatment_plan_options (plan_id) where doctor_recommends;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'treatment_plans_chosen_option_fk') then
    alter table public.treatment_plans add constraint treatment_plans_chosen_option_fk
      foreign key (chosen_option_id) references public.treatment_plan_options(id) on delete set null;
  end if;
end $$;

create table if not exists public.treatment_plan_items (
  id              uuid primary key default gen_random_uuid(),
  org_id          uuid not null references public.clinics(id) on delete cascade,
  plan_id         uuid not null references public.treatment_plans(id) on delete cascade,
  option_id       uuid not null references public.treatment_plan_options(id) on delete cascade,
  service_id      text not null check (char_length(service_id) between 1 and 200),
  names           jsonb not null default '{}'::jsonb check (jsonb_typeof(names) = 'object'),
  teeth           smallint[] not null default '{}'
                  check (teeth <@ array[11,12,13,14,15,16,17,18,21,22,23,24,25,26,27,28,
                                        31,32,33,34,35,36,37,38,41,42,43,44,45,46,47,48]::smallint[]),
  arch            text check (arch is null or arch in ('upper', 'lower', 'both')),
  material_key    text check (material_key is null or char_length(material_key) <= 200),
  material_names  jsonb check (material_names is null or jsonb_typeof(material_names) = 'object'),
  made_by         text not null default 'in_house' check (made_by in ('in_house', 'partner')),
  -- The doctor's view only: never on the patient's view, the PDF or the access copy.
  partner_org     uuid references public.clinics(id) on delete set null,
  lab_days        int not null default 0 check (lab_days between 0 and 365),
  extra_days      int not null default 0 check (extra_days between 0 and 365),
  shade           text check (shade is null or char_length(shade) <= 40),
  shade_later     boolean not null default false,
  unit_price      numeric(12,2) not null default 0 check (unit_price >= 0),
  qty             numeric(8,2) not null default 1 check (qty > 0),
  price_override  numeric(12,2) check (price_override is null or price_override >= 0),
  case_item       jsonb check (case_item is null or jsonb_typeof(case_item) = 'object'),
  lab_note        text check (lab_note is null or char_length(lab_note) <= 2000),
  sort            int not null default 0,
  created_at      timestamptz not null default now()
);
create index if not exists treatment_plan_items_option_idx on public.treatment_plan_items (option_id);
create index if not exists treatment_plan_items_plan_idx on public.treatment_plan_items (plan_id);

create table if not exists public.treatment_plan_snapshots (
  id          uuid primary key default gen_random_uuid(),
  org_id      uuid not null references public.clinics(id) on delete cascade,
  plan_id     uuid not null references public.treatment_plans(id) on delete cascade,
  kind        text not null check (kind in ('presented', 'accepted')),
  data        jsonb not null check (jsonb_typeof(data) = 'object'),
  sha256      text not null check (sha256 ~ '^[0-9a-f]{64}$'),
  created_by  uuid references public.profiles(id) on delete set null default auth.uid(),
  created_at  timestamptz not null default now()
);
create index if not exists treatment_plan_snapshots_plan_idx on public.treatment_plan_snapshots (plan_id);

-- -- 2. The guards -------------------------------------------------------------

/** A plan that no longer changes: accepted, or past it. */
create or replace function public.treatment_plan_frozen(p_status text)
returns boolean
language sql
immutable
set search_path = public
as $$
  select p_status in ('accepted', 'replaced', 'declined', 'cancelled')
$$;
revoke execute on function public.treatment_plan_frozen(text) from public, anon, authenticated;

/**
 * treatment_plans: the patient, the doctor, the previous version and the
 * chosen option are the clinic's own; the language defaults to the clinic's;
 * the freeze; and what only the functions may set.
 */
create or replace function public.treatment_plans_guard()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  -- The functions (present now, accept later) say so for their own writes;
  -- every other write, the app's included, is a direct one.
  v_direct boolean := coalesce(current_setting('wivo.plan_fn', true), '') <> 'on';
begin
  if tg_op = 'UPDATE' and public.treatment_plan_frozen(old.status) then
    if (to_jsonb(new) - array['deposit_invoice_id', 'payment_plan_id', 'status', 'updated_at'])
       is distinct from (to_jsonb(old) - array['deposit_invoice_id', 'payment_plan_id', 'status', 'updated_at']) then
      raise exception 'This treatment plan is accepted and can no longer be changed' using errcode = '42501', hint = 'plan_frozen';
    end if;
    if new.status is distinct from old.status
       and not (old.status = 'accepted' and new.status in ('replaced', 'cancelled') and not v_direct) then
      raise exception 'This treatment plan is accepted and can no longer be changed' using errcode = '42501', hint = 'plan_frozen';
    end if;
  end if;

  if v_direct then
    if tg_op = 'INSERT' and (new.status <> 'draft' or new.accepted_at is not null or new.accepted_by is not null
                             or new.accepted_hash is not null or new.prices_valid_until is not null
                             or new.deposit_invoice_id is not null or new.payment_plan_id is not null
                             or new.patient_agreed or new.previous_id is not null or new.version <> 1) then
      raise exception 'A new treatment plan starts as a draft' using errcode = '42501';
    end if;
    if tg_op = 'UPDATE' and (new.status is distinct from old.status
                             or new.accepted_at is distinct from old.accepted_at
                             or new.accepted_by is distinct from old.accepted_by
                             or new.accepted_hash is distinct from old.accepted_hash
                             or new.prices_valid_until is distinct from old.prices_valid_until
                             or new.deposit_invoice_id is distinct from old.deposit_invoice_id
                             or new.payment_plan_id is distinct from old.payment_plan_id
                             or new.patient_agreed is distinct from old.patient_agreed
                             or new.previous_id is distinct from old.previous_id
                             or new.version is distinct from old.version
                             or new.patient_id is distinct from old.patient_id
                             or new.org_id is distinct from old.org_id
                             or new.created_by is distinct from old.created_by
                             or new.created_at is distinct from old.created_at) then
      raise exception 'This part of a treatment plan changes only through presenting or accepting it' using errcode = '42501';
    end if;
  end if;

  if not exists (select 1 from public.patients p where p.id = new.patient_id and p.clinic_id = new.org_id) then
    raise exception 'The patient is not this clinic''s' using errcode = '42501';
  end if;
  if new.doctor_id is not null
     and not exists (select 1 from public.profiles p where p.id = new.doctor_id and p.clinic_id = new.org_id) then
    raise exception 'The doctor is not this clinic''s' using errcode = '42501';
  end if;
  if new.previous_id is not null
     and not exists (select 1 from public.treatment_plans p
                      where p.id = new.previous_id and p.org_id = new.org_id and p.patient_id = new.patient_id) then
    raise exception 'The previous version is not this patient''s' using errcode = '42501';
  end if;
  if new.chosen_option_id is not null
     and not exists (select 1 from public.treatment_plan_options o where o.id = new.chosen_option_id and o.plan_id = new.id) then
    raise exception 'The chosen option is not this plan''s' using errcode = '22023';
  end if;
  if tg_op = 'INSERT' and new.language is null then
    new.language := coalesce((select c.default_language from public.clinics c where c.id = new.org_id), 'en');
  end if;
  if tg_op = 'UPDATE' then
    new.updated_at := now();
  end if;
  return new;
end;
$$;
revoke execute on function public.treatment_plans_guard() from public, anon, authenticated;

drop trigger if exists treatment_plans_guard on public.treatment_plans;
create trigger treatment_plans_guard before insert or update on public.treatment_plans
  for each row execute function public.treatment_plans_guard();

/** treatment_plan_options: the plan's clinic, the freeze, at most four options. */
create or replace function public.treatment_plan_options_guard()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_plan public.treatment_plans;
begin
  select * into v_plan from public.treatment_plans where id = coalesce(new.plan_id, old.plan_id);
  if not found then
    -- Deleted with its plan (or its patient): nothing left to guard.
    if tg_op = 'DELETE' then return old; end if;
    raise exception 'No such treatment plan' using errcode = '23503';
  end if;
  if public.treatment_plan_frozen(v_plan.status) then
    raise exception 'This treatment plan is accepted and can no longer be changed' using errcode = '42501', hint = 'plan_frozen';
  end if;
  if tg_op = 'DELETE' then return old; end if;
  if tg_op = 'UPDATE' and new.plan_id is distinct from old.plan_id then
    raise exception 'An option stays with its plan' using errcode = '42501';
  end if;
  new.org_id := v_plan.org_id;
  if tg_op = 'INSERT' and (select count(*) from public.treatment_plan_options o where o.plan_id = new.plan_id) >= 4 then
    raise exception 'A treatment plan has at most four options' using errcode = '22023';
  end if;
  return new;
end;
$$;
revoke execute on function public.treatment_plan_options_guard() from public, anon, authenticated;

drop trigger if exists treatment_plan_options_guard on public.treatment_plan_options;
create trigger treatment_plan_options_guard before insert or update or delete on public.treatment_plan_options
  for each row execute function public.treatment_plan_options_guard();

/** treatment_plan_items: the option's plan and clinic, and the freeze. */
create or replace function public.treatment_plan_items_guard()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_plan_id uuid;
  v_org     uuid;
  v_status  text;
begin
  select o.plan_id, p.org_id, p.status into v_plan_id, v_org, v_status
    from public.treatment_plan_options o join public.treatment_plans p on p.id = o.plan_id
   where o.id = coalesce(new.option_id, old.option_id);
  if not found then
    if tg_op = 'DELETE' then return old; end if;
    raise exception 'No such treatment plan option' using errcode = '23503';
  end if;
  if public.treatment_plan_frozen(v_status) then
    raise exception 'This treatment plan is accepted and can no longer be changed' using errcode = '42501', hint = 'plan_frozen';
  end if;
  if tg_op = 'DELETE' then return old; end if;
  new.plan_id := v_plan_id;
  new.org_id := v_org;
  return new;
end;
$$;
revoke execute on function public.treatment_plan_items_guard() from public, anon, authenticated;

drop trigger if exists treatment_plan_items_guard on public.treatment_plan_items;
create trigger treatment_plan_items_guard before insert or update or delete on public.treatment_plan_items
  for each row execute function public.treatment_plan_items_guard();

/** treatment_plan_snapshots: the hash of exactly what was given; never changed, never deleted but with the patient. */
create or replace function public.treatment_plan_snapshots_guard()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'UPDATE' then
    raise exception 'A treatment plan snapshot is never changed' using errcode = '42501';
  end if;
  if tg_op = 'DELETE' then
    if exists (select 1 from public.treatment_plans where id = old.plan_id) then
      raise exception 'A treatment plan snapshot is kept as long as its plan' using errcode = '42501';
    end if;
    return old;
  end if;
  new.org_id := (select org_id from public.treatment_plans where id = new.plan_id);
  if new.org_id is null then
    raise exception 'No such treatment plan' using errcode = '23503';
  end if;
  new.sha256 := encode(extensions.digest(convert_to(new.data::text, 'UTF8'), 'sha256'), 'hex');
  new.created_at := now();
  return new;
end;
$$;
revoke execute on function public.treatment_plan_snapshots_guard() from public, anon, authenticated;

drop trigger if exists treatment_plan_snapshots_guard on public.treatment_plan_snapshots;
create trigger treatment_plan_snapshots_guard before insert or update or delete on public.treatment_plan_snapshots
  for each row execute function public.treatment_plan_snapshots_guard();

-- -- 3. Row level security -----------------------------------------------------

alter table public.treatment_plans enable row level security;
alter table public.treatment_plan_options enable row level security;
alter table public.treatment_plan_items enable row level security;
alter table public.treatment_plan_snapshots enable row level security;

revoke all on public.treatment_plans, public.treatment_plan_options, public.treatment_plan_items,
              public.treatment_plan_snapshots from anon;
grant select, insert, update, delete on public.treatment_plans, public.treatment_plan_options,
                                        public.treatment_plan_items to authenticated;
-- Snapshots are written only by the functions, and never changed.
revoke insert, update, delete on public.treatment_plan_snapshots from authenticated;
grant select on public.treatment_plan_snapshots to authenticated;

drop policy if exists "treatment_plans_select" on public.treatment_plans;
create policy "treatment_plans_select" on public.treatment_plans for select to authenticated
  using (org_id = public.my_org_id() and public.has_perm_or_admin('treatment_plans.read'));
drop policy if exists "treatment_plans_insert" on public.treatment_plans;
create policy "treatment_plans_insert" on public.treatment_plans for insert to authenticated
  with check (org_id = public.my_org_id() and public.has_perm_or_admin('treatment_plans.write'));
drop policy if exists "treatment_plans_update" on public.treatment_plans;
create policy "treatment_plans_update" on public.treatment_plans for update to authenticated
  using (org_id = public.my_org_id() and public.has_perm_or_admin('treatment_plans.write'))
  with check (org_id = public.my_org_id() and public.has_perm_or_admin('treatment_plans.write'));
-- Only a draft is deleted: a plan a patient was given stays.
drop policy if exists "treatment_plans_delete" on public.treatment_plans;
create policy "treatment_plans_delete" on public.treatment_plans for delete to authenticated
  using (org_id = public.my_org_id() and public.has_perm_or_admin('treatment_plans.write') and status = 'draft');

drop policy if exists "treatment_plan_options_select" on public.treatment_plan_options;
create policy "treatment_plan_options_select" on public.treatment_plan_options for select to authenticated
  using (org_id = public.my_org_id() and public.has_perm_or_admin('treatment_plans.read'));
drop policy if exists "treatment_plan_options_insert" on public.treatment_plan_options;
create policy "treatment_plan_options_insert" on public.treatment_plan_options for insert to authenticated
  with check (org_id = public.my_org_id() and public.has_perm_or_admin('treatment_plans.write'));
drop policy if exists "treatment_plan_options_update" on public.treatment_plan_options;
create policy "treatment_plan_options_update" on public.treatment_plan_options for update to authenticated
  using (org_id = public.my_org_id() and public.has_perm_or_admin('treatment_plans.write'))
  with check (org_id = public.my_org_id() and public.has_perm_or_admin('treatment_plans.write'));
drop policy if exists "treatment_plan_options_delete" on public.treatment_plan_options;
create policy "treatment_plan_options_delete" on public.treatment_plan_options for delete to authenticated
  using (org_id = public.my_org_id() and public.has_perm_or_admin('treatment_plans.write'));

drop policy if exists "treatment_plan_items_select" on public.treatment_plan_items;
create policy "treatment_plan_items_select" on public.treatment_plan_items for select to authenticated
  using (org_id = public.my_org_id() and public.has_perm_or_admin('treatment_plans.read'));
drop policy if exists "treatment_plan_items_insert" on public.treatment_plan_items;
create policy "treatment_plan_items_insert" on public.treatment_plan_items for insert to authenticated
  with check (org_id = public.my_org_id() and public.has_perm_or_admin('treatment_plans.write'));
drop policy if exists "treatment_plan_items_update" on public.treatment_plan_items;
create policy "treatment_plan_items_update" on public.treatment_plan_items for update to authenticated
  using (org_id = public.my_org_id() and public.has_perm_or_admin('treatment_plans.write'))
  with check (org_id = public.my_org_id() and public.has_perm_or_admin('treatment_plans.write'));
drop policy if exists "treatment_plan_items_delete" on public.treatment_plan_items;
create policy "treatment_plan_items_delete" on public.treatment_plan_items for delete to authenticated
  using (org_id = public.my_org_id() and public.has_perm_or_admin('treatment_plans.write'));

drop policy if exists "treatment_plan_snapshots_select" on public.treatment_plan_snapshots;
create policy "treatment_plan_snapshots_select" on public.treatment_plan_snapshots for select to authenticated
  using (org_id = public.my_org_id() and public.has_perm_or_admin('treatment_plans.read'));

-- -- 4. The audit actions --------------------------------------------------------

alter table public.audit_log drop constraint if exists audit_log_action_valid;
alter table public.audit_log add constraint audit_log_action_valid
  check (action in ('view', 'download', 'upload', 'share', 'unshare', 'stage_move',
                    'partnership', 'export', 'question', 'delete', 'restore', 'stock_override',
                    'mfa_added', 'mfa_removed', 'mfa_reset', 'account_deleted',
                    'create', 'edit', 'permission', 'file_deleted', 'update',
                    'stage_start', 'stage_edit', 'password_set', 'purge', 'cancel', 'credit',
                    'stage_done', 'step_pay_edit', 'convert_step', 'link_jobs',
                    'setup', 'claim',
                    'plan_present', 'plan_version', 'plan_cancel', 'plan_accept'));

-- -- 5. Presenting a plan --------------------------------------------------------

/**
 * The plan as the patient is given it (the options view or the PDF, release
 * 2): a 'presented' snapshot built from the rows (no partner, no lab note, no
 * lab days, no hand-changed-price marker) plus what the app showed (`shown`:
 * the lines and totals in the plan's language), the status 'presented', the
 * prices valid until today + planValidDays (kept while still valid), and the
 * audit entry with the snapshot's hash. Never a name, a price or a tooth in
 * the audit log.
 */
create or replace function public.present_treatment_plan(p_plan uuid, p_shown jsonb default '{}'::jsonb)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  v_plan   public.treatment_plans;
  v_days   int;
  v_data   jsonb;
  v_snap   public.treatment_plan_snapshots;
  v_count  int;
begin
  if not public.has_mfa() then
    raise exception 'Sign in with your second factor first' using errcode = '42501', hint = 'mfa_required';
  end if;
  select * into v_plan from public.treatment_plans where id = p_plan for update;
  if not found or v_plan.org_id is distinct from public.my_org_id()
     or not public.has_perm_or_admin('treatment_plans.write') then
    raise exception 'No such treatment plan' using errcode = '42501';
  end if;
  if v_plan.status not in ('draft', 'presented') then
    raise exception 'This treatment plan is accepted and can no longer be changed' using errcode = '42501', hint = 'plan_frozen';
  end if;
  if p_shown is not null and jsonb_typeof(p_shown) <> 'object' then
    raise exception 'What was shown is an object' using errcode = '22023';
  end if;
  select count(*) into v_count from public.treatment_plan_options where plan_id = p_plan;
  if v_count = 0 then
    raise exception 'A treatment plan needs an option before it is presented' using errcode = '22023';
  end if;

  select case when (s.pricing ->> 'planValidDays') ~ '^[0-9]{1,3}$'
              then least(greatest((s.pricing ->> 'planValidDays')::int, 1), 365) end into v_days
    from public.clinic_settings s where s.clinic_id = v_plan.org_id;
  v_days := coalesce(v_days, 30);

  perform set_config('wivo.plan_fn', 'on', true);
  update public.treatment_plans
     set status = 'presented',
         prices_valid_until = case when prices_valid_until is not null and prices_valid_until >= current_date
                                   then prices_valid_until else current_date + v_days end
   where id = p_plan
  returning * into v_plan;
  perform set_config('wivo.plan_fn', '', true);

  v_data := jsonb_build_object(
    'plan', jsonb_build_object(
      'id', v_plan.id, 'version', v_plan.version, 'language', v_plan.language, 'title', v_plan.title,
      'note', v_plan.note, 'prices_valid_until', v_plan.prices_valid_until,
      'doctor', (select p.full_name from public.profiles p where p.id = v_plan.doctor_id)),
    'options', coalesce((
      select jsonb_agg(jsonb_build_object(
               'label', o.label, 'title', o.title, 'subtitle', o.subtitle,
               'doctor_recommends', o.doctor_recommends,
               'discount_pct', o.discount_pct, 'discount_amount', o.discount_amount,
               'items', coalesce((
                 select jsonb_agg(jsonb_build_object(
                          'service_id', i.service_id, 'names', i.names, 'teeth', to_jsonb(i.teeth), 'arch', i.arch,
                          'material_names', i.material_names, 'shade', i.shade, 'shade_later', i.shade_later,
                          'qty', i.qty, 'total', coalesce(i.price_override, round(i.unit_price * i.qty, 2)))
                          order by i.sort, i.created_at, i.id)
                   from public.treatment_plan_items i where i.option_id = o.id), '[]'::jsonb))
             order by o.sort, o.label)
        from public.treatment_plan_options o where o.plan_id = p_plan), '[]'::jsonb),
    'shown', coalesce(p_shown, '{}'::jsonb));

  insert into public.treatment_plan_snapshots (org_id, plan_id, kind, data, sha256, created_by)
  values (v_plan.org_id, p_plan, 'presented', v_data, repeat('0', 64), auth.uid())
  returning * into v_snap;

  perform public.audit(v_plan.org_id, 'plan_present', 'treatment_plan:' || p_plan::text,
    jsonb_build_object('sha256', v_snap.sha256, 'version', v_plan.version, 'options', v_count, 'language', v_plan.language));

  return jsonb_build_object('snapshot', v_snap.id, 'sha256', v_snap.sha256, 'prices_valid_until', v_plan.prices_valid_until);
end;
$$;
revoke execute on function public.present_treatment_plan(uuid, jsonb) from public, anon;
grant execute on function public.present_treatment_plan(uuid, jsonb) to authenticated;

select public.ensure_mfa_policies();
select public.lock_anon_functions();

-- -- Verify (read only) ----------------------------------------------------------
-- sql/maintenance/check-treatment-plans.sql
