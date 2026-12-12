-- ============================================================================
-- Wivo - migration 178: accepting a treatment plan, its versions, cancelling it
-- Run this ON ITS OWN, in a separate query, AFTER 177.
-- Then, as a SEPARATE query:  notify pgrst, 'reload schema';
-- ============================================================================
--
-- docs/PLAN-TREATMENT-PLAN.md 5.7, 5.8, 6.4, 8.5, 9.2, 9.3, release 3 step 8
-- (the plan's sql/174, renumbered). The doctor decides the treatment; Wivo
-- only adds up prices and times.
--
-- 1. The totals twin: treatment_plan_option_totals(option) and
--    treatment_plan_schedule(option, mode, deposit, all-at-once %, months),
--    the same arithmetic as shared/plan (optionTotals, paymentSchedule), from
--    the rows. Tested against the boards' fixtures 1 and 3 (3 120 / -156 /
--    2 964; 500 then 678 / 0 / 988 / 798). Accepting uses it, so a changed
--    app cannot change what is accepted.
-- 2. accept_treatment_plan(plan, option, pay mode, deposit method, agreed):
--    security definer. Checks: the caller's clinic, treatment_plans.write, a
--    code from the authenticator app entered in the last 2 minutes
--    (fresh_second_factor(120)), a draft or presented plan, prices still
--    valid, the option is the plan's and has treatment, every visit has a
--    time, every piece of work is at a visit, the doctor's tick that the
--    patient agreed in person. Then, in one transaction: the schedule from
--    the twin; a `visits` row per plan visit ('planeeritud', its time and
--    length, the visit type mapped in pricing.planVisitTypes, the note
--    "Treatment plan v2, visit 1/4: ..."); the deposit invoice, issued, one
--    line "Deposit (advance payment), treatment plan v2" in the invoice
--    language with the clinic's usual VAT; the deposit PAYMENT only when the
--    caller has payments.write and gave a method; the frozen schedule; for the
--    clinic's own instalments the payment_plans row and its invoices, as the
--    app makes them (sql/049); the 'accepted' snapshot and its SHA-256; the
--    previous version 'replaced'; the audit entry 'plan_accept' (the hash,
--    the option's letter, the pay mode, the number of visits: never a price
--    or a tooth). The previous version's booked visits that the new one does
--    not keep are LISTED in the answer, never cancelled.
-- 3. new_treatment_plan_version(plan): an accepted plan copied into a draft
--    (version + 1, previous_id): options, items, visits, steps. A booked visit
--    and the deposit invoice move with it (no new deposit).
-- 4. cancel_treatment_plan(plan, reason): an accepted plan 'cancelled'; its
--    booked visits are listed for the user, never cancelled here; a refund is
--    a credit note of the deposit invoice (create_credit_note, sql/149), by
--    someone with payments.write.
-- 5. invoice_plan_payment(payment): "Invoice this visit": a draft invoice of a
--    visit's (or "all at once") payment with the plan's amount, and "Less
--    deposit (invoice no. N)" as a negative line where the deposit was taken
--    off. Needs payments.write.
-- 6. treatment_plans gains closed_at and closed_reason (set by cancelling);
--    its guard (sql/175) is redefined: these change only through the
--    functions, and a link (deposit invoice, payment plan) may always go back
--    to empty, because deleting what it points at empties it.
--
-- The invoices' words are in et, lv, en (and ru for a visit's note, in the
-- clinic's language); the accountant checks the deposit's wording and VAT
-- before release (docs/OPEN-QUESTIONS.md). No change to jobs, visits,
-- invoices, payments or payment_plans. ASCII only (non-ASCII letters are
-- written as U&'' escapes). Ends with lock_anon_functions().
-- Tests: sql/test/acceptTreatmentPlan.test.ts.
-- ============================================================================

set lock_timeout = '10s';

-- -- 6. Cancelling's columns, and the plan's guard -----------------------------

alter table public.treatment_plans add column if not exists closed_at timestamptz;
alter table public.treatment_plans add column if not exists closed_reason text;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'treatment_plans_closed_reason_valid') then
    alter table public.treatment_plans add constraint treatment_plans_closed_reason_valid
      check (closed_reason is null or char_length(closed_reason) between 1 and 500);
  end if;
end $$;

/**
 * treatment_plans (sql/175, redefined): the patient, the doctor, the previous
 * version and the chosen option are the clinic's own; the language defaults
 * to the clinic's; the freeze; what only the functions may set. New: the
 * closing columns are the functions' too, and a link may always be emptied.
 */
create or replace function public.treatment_plans_guard()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_direct boolean := coalesce(current_setting('wivo.plan_fn', true), '') <> 'on';
  v_links  text[] := array['deposit_invoice_id', 'payment_plan_id', 'status', 'updated_at', 'closed_at', 'closed_reason'];
begin
  if tg_op = 'UPDATE' and public.treatment_plan_frozen(old.status) then
    if (to_jsonb(new) - v_links) is distinct from (to_jsonb(old) - v_links) then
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
                             or new.patient_agreed or new.previous_id is not null or new.version <> 1
                             or new.closed_at is not null or new.closed_reason is not null) then
      raise exception 'A new treatment plan starts as a draft' using errcode = '42501';
    end if;
    if tg_op = 'UPDATE' and (new.status is distinct from old.status
                             or new.accepted_at is distinct from old.accepted_at
                             or new.accepted_by is distinct from old.accepted_by
                             or new.accepted_hash is distinct from old.accepted_hash
                             or new.prices_valid_until is distinct from old.prices_valid_until
                             -- A link is set by the functions; it may go back to empty (what it points at was deleted).
                             or (new.deposit_invoice_id is distinct from old.deposit_invoice_id and new.deposit_invoice_id is not null)
                             or (new.payment_plan_id is distinct from old.payment_plan_id and new.payment_plan_id is not null)
                             or new.patient_agreed is distinct from old.patient_agreed
                             or new.previous_id is distinct from old.previous_id
                             or new.version is distinct from old.version
                             or new.patient_id is distinct from old.patient_id
                             or new.org_id is distinct from old.org_id
                             or new.created_by is distinct from old.created_by
                             or new.created_at is distinct from old.created_at
                             or new.closed_at is distinct from old.closed_at
                             or new.closed_reason is distinct from old.closed_reason) then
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

-- -- Helpers: words, VAT, settings ---------------------------------------------

/**
 * The words of a plan's invoices and booked visits, in et, lv, ru or en
 * (anything else: en). format() strings: %s is the version, the visit's
 * number and count, or the deposit invoice's number. Non-ASCII letters are
 * U&'' escapes (this file is ASCII only).
 */
create or replace function public.treatment_plan_word(p_lang text, p_word text)
returns text
language sql
immutable
set search_path = public
as $$
  select case p_word
    when 'plan' then case p_lang when 'et' then 'Raviplaan' when 'lv' then U&'\0100rst\0113\0161anas pl\0101ns' when 'ru' then U&'\041F\043B\0430\043D \043B\0435\0447\0435\043D\0438\044F' else 'Treatment plan' end
    when 'visit' then case p_lang when 'et' then 'visiit' when 'lv' then U&'viz\012Bte' when 'ru' then U&'\0432\0438\0437\0438\0442' else 'visit' end
    when 'deposit_line' then case p_lang when 'et' then 'Ettemaks (deposiit), raviplaan v%s' when 'lv' then U&'Depoz\012Bts (avansa maks\0101jums), \0101rst\0113\0161anas pl\0101ns v%s' when 'ru' then U&'\0414\0435\043F\043E\0437\0438\0442 (\0430\0432\0430\043D\0441), \043F\043B\0430\043D \043B\0435\0447\0435\043D\0438\044F v%s' else 'Deposit (advance payment), treatment plan v%s' end
    when 'visit_line' then case p_lang when 'et' then 'Raviplaan v%s, visiit %s/%s' when 'lv' then U&'\0100rst\0113\0161anas pl\0101ns v%s, viz\012Bte %s/%s' when 'ru' then U&'\041F\043B\0430\043D \043B\0435\0447\0435\043D\0438\044F v%s, \0432\0438\0437\0438\0442 %s/%s' else 'Treatment plan v%s, visit %s/%s' end
    when 'all_line' then case p_lang when 'et' then 'Raviplaan v%s, makstud korraga' when 'lv' then U&'\0100rst\0113\0161anas pl\0101ns v%s, samaks\0101ts uzreiz' when 'ru' then U&'\041F\043B\0430\043D \043B\0435\0447\0435\043D\0438\044F v%s, \043E\043F\043B\0430\0442\0430 \0441\0440\0430\0437\0443' else 'Treatment plan v%s, paid at once' end
    when 'instalment_line' then case p_lang when 'et' then 'Raviplaan v%s, osamakse %s/%s' when 'lv' then U&'\0100rst\0113\0161anas pl\0101ns v%s, iemaksa %s/%s' when 'ru' then U&'\041F\043B\0430\043D \043B\0435\0447\0435\043D\0438\044F v%s, \0432\0437\043D\043E\0441 %s/%s' else 'Treatment plan v%s, instalment %s/%s' end
    when 'less_deposit' then case p_lang when 'et' then 'Miinus ettemaks (arve nr %s)' when 'lv' then U&'Atskait\012Bts depoz\012Bts (r\0113\0137ins nr. %s)' when 'ru' then U&'\041C\0438\043D\0443\0441 \0434\0435\043F\043E\0437\0438\0442 (\0441\0447\0451\0442 \2116 %s)' else 'Less deposit (invoice no. %s)' end
  end
$$;

/**
 * A plan's amounts are what the patient pays. An invoice line is net and the
 * invoice adds its VAT (recalc_invoice_totals): the net whose total with VAT
 * is that amount (the nearest cent when none is exact). VAT exempt: the same.
 */
create or replace function public.treatment_plan_net(p_gross numeric, p_rate numeric)
returns numeric
language plpgsql
immutable
set search_path = public
as $$
declare
  v_net numeric;
  v_try numeric;
begin
  if coalesce(p_rate, 0) <= 0 then return round(p_gross, 2); end if;
  v_net := round(p_gross * 100 / (100 + p_rate), 2);
  foreach v_try in array array[v_net, v_net - 0.01, v_net + 0.01] loop
    if v_try + round(v_try * p_rate / 100, 2) = round(p_gross, 2) then return v_try; end if;
  end loop;
  return v_net;
end;
$$;

/** The invoice settings of a clinic, as automatic invoicing reads them (sql/151): language, VAT, exempt note, term. */
create or replace function public.treatment_plan_invoice_terms(p_org uuid)
returns table (lang text, vat numeric, exempt_note text, term_days int, today date)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_pricing jsonb;
  v_country text;
  v_exempt boolean;
begin
  select coalesce(s.pricing, '{}'::jsonb) into v_pricing from public.clinic_settings s where s.clinic_id = p_org;
  v_pricing := coalesce(v_pricing, '{}'::jsonb);
  select upper(coalesce(c.country, 'EE')) into v_country from public.clinics c where c.id = p_org;
  lang := case
    when v_pricing->>'arveKeel' in ('et', 'lv', 'en') then v_pricing->>'arveKeel'
    when v_country = 'LV' then 'lv' when v_country = 'EE' then 'et' else 'en' end;
  v_exempt := coalesce((v_pricing->>'kmVaba') = 'true', false);
  exempt_note := case when v_exempt then nullif(left(btrim(coalesce(v_pricing->>'kmVabaViide', '')), 500), '') end;
  vat := case when v_exempt then 0 else public.num_or_zero(v_pricing->>'kmMaar') end;
  term_days := case when (v_pricing->>'makseTahtaegPaevades') ~ '^[0-9]{1,3}$' then (v_pricing->>'makseTahtaegPaevades')::int else 14 end;
  today := (now() at time zone public.clinic_timezone(p_org))::date;
  return next;
end;
$$;

-- -- 1. The totals twin ----------------------------------------------------------

/** shared/plan optionTotals: every item's total, the package discount once on the option, the total. */
create or replace function public.treatment_plan_option_totals(p_option uuid)
returns table (treatment numeric, discount numeric, total numeric)
language sql
stable
security definer
set search_path = public
as $$
  with t as (
    select coalesce(sum(coalesce(i.price_override, round(i.unit_price * i.qty, 2))), 0)::numeric as treatment
      from public.treatment_plan_items i where i.option_id = p_option),
  d as (
    select t.treatment,
           round(least(greatest(case when o.discount_amount > 0 then o.discount_amount
                                     when o.discount_pct > 0 then t.treatment * o.discount_pct / 100
                                     else 0 end, 0), t.treatment), 2) as discount
      from t, public.treatment_plan_options o where o.id = p_option)
  select round(d.treatment, 2), d.discount, round(d.treatment - d.discount, 2) from d
$$;

/**
 * shared/plan paymentSchedule, from the rows: the deposit first (no due day:
 * on accepting); per visit (each visit pays the items billed at it, less the
 * discount pro rata, the cents on the last paying visit, the deposit off the
 * first payment above zero and carried on); all at once (less the clinic's
 * all-at-once % on top, at the first visit, less the deposit); the clinic's
 * own instalments (the rest over the months from the first visit's day, the
 * cents on the last). The visits in the order of their day.
 */
create or replace function public.treatment_plan_schedule(p_option uuid, p_mode text, p_deposit numeric,
                                                          p_pay_all_pct numeric, p_months int)
returns table (seq int, kind text, plan_visit_id uuid, due date, amount numeric, deposit_applied numeric)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_tot     record;
  v_total   numeric;
  v_dep     numeric;
  v_n       int := 0;
  v_visits  uuid[];
  v_days    date[];
  v_gross   numeric[] := '{}';
  v_net     numeric[] := '{}';
  v_last    int := 0;
  v_factor  numeric;
  v_sum     numeric := 0;
  v_carry   numeric;
  v_amt     numeric;
  v_off     numeric;
  v_rest    numeric;
  v_per     numeric;
  v_months  int;
  v_seq     int := 0;
  i         int;
begin
  select * into v_tot from public.treatment_plan_option_totals(p_option);
  v_total := coalesce(v_tot.total, 0);
  if p_mode = 'all_at_once' and coalesce(p_pay_all_pct, 0) > 0 then
    v_total := round(v_total * (1 - least(p_pay_all_pct, 100) / 100), 2);
  end if;
  v_dep := round(least(greatest(coalesce(p_deposit, 0), 0), v_total), 2);
  select array_agg(v.id order by v.day, v.seq, v.id), array_agg(v.day order by v.day, v.seq, v.id)
    into v_visits, v_days
    from public.treatment_plan_visits v where v.option_id = p_option;
  v_n := coalesce(cardinality(v_visits), 0);

  if v_dep > 0 then
    v_seq := v_seq + 1;
    seq := v_seq; kind := 'deposit'; plan_visit_id := null; due := null; amount := v_dep; deposit_applied := 0;
    return next;
  end if;

  if p_mode = 'all_at_once' then
    v_seq := v_seq + 1;
    seq := v_seq; kind := 'all'; plan_visit_id := v_visits[1]; due := v_days[1];
    amount := round(v_total - v_dep, 2); deposit_applied := v_dep;
    return next;
    return;
  end if;

  if p_mode = 'instalments' then
    v_months := greatest(coalesce(p_months, 1), 1);
    v_rest := round(v_total - v_dep, 2);
    v_per := floor(v_rest / v_months * 100) / 100;
    for i in 1..v_months loop
      v_seq := v_seq + 1;
      seq := v_seq; kind := 'instalment'; plan_visit_id := null;
      due := case when v_days[1] is null then null else (v_days[1] + make_interval(months => i - 1))::date end;
      amount := case when i < v_months then v_per else round(v_rest - v_per * (v_months - 1), 2) end;
      deposit_applied := 0;
      return next;
    end loop;
    return;
  end if;

  -- Per visit: what each visit bills before the discount.
  for i in 1..v_n loop
    v_gross := v_gross || coalesce((
      select round(sum(coalesce(it.price_override, round(it.unit_price * it.qty, 2))), 2)
        from public.treatment_plan_steps s join public.treatment_plan_items it on it.id = s.item_id
       where s.plan_visit_id = v_visits[i] and s.bills), 0);
  end loop;
  if v_n > 0 then
    -- An item no visit bills is billed at the last visit.
    v_gross[v_n] := round(v_gross[v_n] + coalesce((
      select sum(coalesce(it.price_override, round(it.unit_price * it.qty, 2)))
        from public.treatment_plan_items it
       where it.option_id = p_option
         and not exists (select 1 from public.treatment_plan_steps s
                          where s.item_id = it.id and s.bills and s.plan_visit_id = any(v_visits))), 0), 2);
  end if;
  v_factor := case when coalesce(v_tot.treatment, 0) > 0 then v_total / v_tot.treatment else 0 end;
  for i in 1..v_n loop
    if v_gross[i] > 0 then v_last := i; end if;
  end loop;
  for i in 1..v_n loop
    v_net := v_net || (case when i = v_last then 0 else round(v_gross[i] * v_factor, 2) end);
    v_sum := v_sum + v_net[i];
  end loop;
  if v_last > 0 then
    v_net[v_last] := round(v_total - v_sum, 2);
  end if;

  v_carry := v_dep;
  for i in 1..v_n loop
    v_amt := v_net[i];
    v_off := 0;
    if v_carry > 0 and v_amt > 0 then
      v_off := least(v_carry, v_amt);
      v_amt := round(v_amt - v_off, 2);
      v_carry := round(v_carry - v_off, 2);
    end if;
    v_seq := v_seq + 1;
    seq := v_seq; kind := 'visit'; plan_visit_id := v_visits[i]; due := v_days[i]; amount := v_amt; deposit_applied := v_off;
    return next;
  end loop;
end;
$$;

-- -- 2. Accepting ------------------------------------------------------------------

/**
 * Accepting a plan (9.2): see the header. Returns the hash, the visits booked,
 * the deposit invoice (and whether its payment was recorded), the payment
 * plan, and the previous version's booked visits this one does not keep.
 */
create or replace function public.accept_treatment_plan(p_plan uuid, p_option uuid, p_pay_mode text,
                                                        p_deposit_method text, p_agreed boolean)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  v_plan      public.treatment_plans;
  v_opt       public.treatment_plan_options;
  v_patient   public.patients;
  v_pricing   jsonb;
  v_terms     record;
  v_tot       record;
  v_months    int;
  v_payall    numeric := 0;
  v_deposit   numeric;
  v_moved     boolean := false;
  v_dep_inv   uuid;
  v_dep_no    text;
  v_dep_paid  boolean := false;
  v_gross     numeric;
  v_pp        uuid;
  v_inv       uuid;
  v_note_lang text;
  v_count     int;
  v_booked    int := 0;
  v_vid       uuid;
  v_k         int := 0;
  v_rest      numeric;
  v_first     date;
  v_what      text;
  v_old       jsonb := '[]'::jsonb;
  v_data      jsonb;
  v_snap      public.treatment_plan_snapshots;
  r           record;
begin
  if not public.has_mfa() then
    raise exception 'Sign in with your second factor first' using errcode = '42501', hint = 'mfa_required';
  end if;
  select * into v_plan from public.treatment_plans where id = p_plan for update;
  if not found or v_plan.org_id is distinct from public.my_org_id()
     or not public.has_perm_or_admin('treatment_plans.write') then
    raise exception 'No such treatment plan' using errcode = '42501';
  end if;
  if not public.fresh_second_factor(120) then
    raise exception 'Enter a code from your authenticator app to accept the plan' using errcode = '42501', hint = 'fresh_code_required';
  end if;
  if v_plan.status not in ('draft', 'presented') then
    raise exception 'This treatment plan is accepted and can no longer be changed' using errcode = '42501', hint = 'plan_frozen';
  end if;
  if v_plan.prices_valid_until is not null and v_plan.prices_valid_until < current_date then
    raise exception 'The prices of this plan are no longer valid: present it again' using errcode = '22023', hint = 'prices_expired';
  end if;
  if not coalesce(p_agreed, false) then
    raise exception 'The patient''s agreement in person is needed' using errcode = '22023', hint = 'not_agreed';
  end if;
  if p_pay_mode is null or p_pay_mode not in ('per_visit', 'instalments', 'all_at_once') then
    raise exception 'How the patient pays is per visit, all at once or in instalments' using errcode = '22023';
  end if;
  select * into v_opt from public.treatment_plan_options where id = p_option and plan_id = p_plan;
  if not found then
    raise exception 'The option is not this plan''s' using errcode = '22023';
  end if;
  if not exists (select 1 from public.treatment_plan_items where option_id = p_option) then
    raise exception 'The option has no treatment' using errcode = '22023', hint = 'no_items';
  end if;

  select coalesce(s.pricing, '{}'::jsonb) into v_pricing from public.clinic_settings s where s.clinic_id = v_plan.org_id;
  v_pricing := coalesce(v_pricing, '{}'::jsonb);
  if (v_pricing->>'planInstalments') ~ '^[0-9]{1,2}$' and (v_pricing->>'planInstalments')::int between 2 and 60 then
    v_months := (v_pricing->>'planInstalments')::int;
  end if;
  if p_pay_mode = 'instalments' and v_months is null then
    raise exception 'The clinic''s own instalments are off' using errcode = '22023', hint = 'instalments_off';
  end if;
  if (v_pricing->>'planPayAllDiscountPct') ~ '^[0-9]{1,3}(\.[0-9]+)?$' then
    v_payall := least((v_pricing->>'planPayAllDiscountPct')::numeric, 100);
  end if;

  select count(*) into v_count from public.treatment_plan_visits where option_id = p_option;
  if v_count = 0 then
    raise exception 'Split the plan into visits first' using errcode = '22023', hint = 'no_visits';
  end if;
  if exists (select 1 from public.treatment_plan_visits where option_id = p_option and start is null) then
    raise exception 'Every visit needs a day and a time' using errcode = '22023', hint = 'visit_without_time';
  end if;
  if exists (select 1 from public.treatment_plan_steps s join public.treatment_plan_items i on i.id = s.item_id
              where i.option_id = p_option
                and (s.plan_visit_id is null
                     or not exists (select 1 from public.treatment_plan_visits v where v.id = s.plan_visit_id and v.option_id = p_option)))
     or exists (select 1 from public.treatment_plan_items i
                 where i.option_id = p_option
                   and not exists (select 1 from public.treatment_plan_steps s where s.item_id = i.id)) then
    raise exception 'Every piece of work goes to a visit' using errcode = '22023', hint = 'step_without_visit';
  end if;

  -- The deposit: moved from the previous version (its invoice, no new one), else the plan's or the clinic's.
  if v_plan.deposit_invoice_id is not null then
    v_moved := true;
    select case when i.status = 'tuhistatud' or exists (select 1 from public.invoices c where c.credit_of = i.id) then 0
                else i.gross_total end
      into v_deposit from public.invoices i where i.id = v_plan.deposit_invoice_id;
    v_deposit := coalesce(v_deposit, 0);
  else
    v_deposit := coalesce(v_plan.deposit,
                          case when (v_pricing->>'planDeposit') ~ '^[0-9]{1,7}(\.[0-9]+)?$' then (v_pricing->>'planDeposit')::numeric end,
                          500);
  end if;

  select * into v_terms from public.treatment_plan_invoice_terms(v_plan.org_id);
  select * into v_tot from public.treatment_plan_option_totals(p_option);
  select * into v_patient from public.patients where id = v_plan.patient_id;
  v_note_lang := coalesce((select c.default_language from public.clinics c where c.id = v_plan.org_id), 'en');

  perform set_config('wivo.plan_fn', 'on', true);

  -- The frozen schedule, from the twin (the draft's rows are replaced).
  delete from public.treatment_plan_payments where plan_id = p_plan;
  insert into public.treatment_plan_payments (org_id, plan_id, seq, kind, plan_visit_id, due, amount, deposit_applied)
  select v_plan.org_id, p_plan, s.seq, s.kind, s.plan_visit_id, coalesce(s.due, v_terms.today), s.amount, s.deposit_applied
    from public.treatment_plan_schedule(p_option, p_pay_mode, v_deposit, v_payall, v_months) s;
  select coalesce(amount, 0) into v_deposit from public.treatment_plan_payments where plan_id = p_plan and kind = 'deposit';
  v_deposit := coalesce(v_deposit, 0);

  -- The visits, booked: a visit kept from the previous version (the same booking, the same time) is not booked again.
  for r in select pv.*, row_number() over (order by pv.day, pv.seq, pv.id) as n
             from public.treatment_plan_visits pv where pv.option_id = p_option order by pv.day, pv.seq, pv.id loop
    if r.visit_id is not null and exists (select 1 from public.visits x where x.id = r.visit_id and x.clinic_id = v_plan.org_id
                                            and x.staatus = 'planeeritud' and x.algus = r.start) then
      continue;
    end if;
    select string_agg(w.what, ', ' order by w.sort, w.created_at) into v_what
      from (select distinct on (i.id) i.sort, i.created_at,
                   concat_ws(' ', coalesce(nullif(btrim(i.names->>'nimi'), ''), nullif(btrim(i.names->>v_note_lang), ''), i.service_id),
                             nullif(array_to_string(i.teeth, ', '), '')) as what
              from public.treatment_plan_steps s join public.treatment_plan_items i on i.id = s.item_id
             where s.plan_visit_id = r.id order by i.id) w;
    insert into public.visits (clinic_id, patient_id, patsient, algus, kestus_min, tyyp, markus, staatus)
    values (v_plan.org_id, v_plan.patient_id, coalesce(v_patient.nimi, ''), r.start,
            greatest(least(coalesce(nullif(r.chair_min, 0), 30), 600), 5),
            nullif(btrim(coalesce(v_pricing->'planVisitTypes'->>r.kind, '')), ''),
            left(format('%s v%s, %s %s/%s', public.treatment_plan_word(v_note_lang, 'plan'), v_plan.version,
                        public.treatment_plan_word(v_note_lang, 'visit'), r.n, v_count)
                 || coalesce(': ' || v_what, ''), 1000),
            'planeeritud')
    returning id into v_vid;
    update public.treatment_plan_visits set visit_id = v_vid where id = r.id;
    v_booked := v_booked + 1;
  end loop;

  -- The previous version's booked visits this one does not keep: listed, never cancelled here.
  if v_plan.previous_id is not null then
    select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'algus', x.algus) order by x.algus), '[]'::jsonb) into v_old
      from public.treatment_plan_visits pv join public.visits x on x.id = pv.visit_id
     where pv.plan_id = v_plan.previous_id and x.staatus = 'planeeritud'
       and not exists (select 1 from public.treatment_plan_visits nv where nv.plan_id = p_plan and nv.visit_id = x.id);
  end if;

  -- The deposit invoice: issued, one line, in the invoice's language.
  if v_moved then
    v_dep_inv := v_plan.deposit_invoice_id;
  elsif v_deposit > 0 then
    insert into public.invoices (clinic_id, patient_id, patsient, bill_to_kind, status, issue_date, due_date,
                                 vat_rate, language, vat_exempt_note, created_by)
    values (v_plan.org_id, v_plan.patient_id, coalesce(v_patient.nimi, ''), 'patient', 'saadetud', v_terms.today, v_terms.today,
            v_terms.vat, v_terms.lang, v_terms.exempt_note, auth.uid())
    returning id into v_dep_inv;
    insert into public.invoice_lines (invoice_id, description, qty, unit_price, sort_order)
    values (v_dep_inv, format(public.treatment_plan_word(v_terms.lang, 'deposit_line'), v_plan.version), 1,
            public.treatment_plan_net(v_deposit, v_terms.vat), 0);
    select number, gross_total into v_dep_no, v_gross from public.invoices where id = v_dep_inv;
    -- The payment only with Edit payments and a method; otherwise reception records it.
    if public.has_perm_or_admin('payments.write') and p_deposit_method in ('ulekanne', 'sularaha', 'kaart', 'muu') and v_gross > 0 then
      insert into public.payments (clinic_id, invoice_id, amount, method, paid_at, recorded_by)
      values (v_plan.org_id, v_dep_inv, v_gross, p_deposit_method, v_terms.today, auth.uid());
      update public.invoices set status = 'makstud', updated_at = now() where id = v_dep_inv;
      v_dep_paid := true;
    end if;
  end if;
  if v_dep_inv is not null then
    update public.treatment_plan_payments set invoice_id = v_dep_inv where plan_id = p_plan and kind = 'deposit';
    select number into v_dep_no from public.invoices where id = v_dep_inv;
  end if;

  -- The clinic's own instalments: the payment plan and its invoices, numbered now, as the app makes them (sql/049).
  if p_pay_mode = 'instalments' then
    select coalesce(sum(amount), 0), min(due) into v_rest, v_first
      from public.treatment_plan_payments where plan_id = p_plan and kind = 'instalment';
    if v_rest > 0 then
      insert into public.payment_plans (clinic_id, patient_id, patsient, kogusumma, osamakseid, esimene_arve, arve_paev,
                                        maksetahtaeg_paevi, markus, created_by)
      values (v_plan.org_id, v_plan.patient_id, coalesce(v_patient.nimi, ''), v_rest, v_months, v_first, null,
              v_terms.term_days, format('%s v%s', public.treatment_plan_word(v_terms.lang, 'plan'), v_plan.version), auth.uid())
      returning id into v_pp;
      for r in select * from public.treatment_plan_payments where plan_id = p_plan and kind = 'instalment' order by seq loop
        v_k := v_k + 1;
        continue when r.amount <= 0;
        insert into public.invoices (clinic_id, patient_id, patsient, bill_to_kind, status, number, issue_date, due_date,
                                     vat_rate, language, vat_exempt_note, payment_plan_id, instalment_no, created_by)
        values (v_plan.org_id, v_plan.patient_id, coalesce(v_patient.nimi, ''), 'patient', 'mustand',
                public.take_invoice_number(v_plan.org_id), r.due, r.due + v_terms.term_days,
                v_terms.vat, v_terms.lang, v_terms.exempt_note, v_pp, v_k, auth.uid())
        returning id into v_inv;
        insert into public.invoice_lines (invoice_id, description, qty, unit_price, sort_order)
        values (v_inv, format(public.treatment_plan_word(v_terms.lang, 'instalment_line'), v_plan.version, v_k, v_months), 1,
                public.treatment_plan_net(r.amount, v_terms.vat), 0);
        update public.treatment_plan_payments set invoice_id = v_inv where id = r.id;
      end loop;
    end if;
  end if;

  -- The accepted snapshot: what was agreed, with no partner, lab note, lab days or price-changed marker.
  v_data := jsonb_build_object(
    'plan', jsonb_build_object(
      'id', v_plan.id, 'version', v_plan.version, 'previous_id', v_plan.previous_id, 'language', v_plan.language,
      'title', v_plan.title, 'note', v_plan.note, 'prices_valid_until', v_plan.prices_valid_until,
      'doctor', (select p.full_name from public.profiles p where p.id = v_plan.doctor_id)),
    'option', jsonb_build_object(
      'label', v_opt.label, 'title', v_opt.title, 'subtitle', v_opt.subtitle, 'doctor_recommends', v_opt.doctor_recommends,
      'discount_pct', v_opt.discount_pct, 'discount_amount', v_opt.discount_amount,
      'items', coalesce((
        select jsonb_agg(jsonb_build_object(
                 'service_id', i.service_id, 'names', i.names, 'teeth', to_jsonb(i.teeth), 'arch', i.arch,
                 'material_names', i.material_names, 'shade', i.shade, 'shade_later', i.shade_later,
                 'qty', i.qty, 'total', coalesce(i.price_override, round(i.unit_price * i.qty, 2)))
                 order by i.sort, i.created_at, i.id)
          from public.treatment_plan_items i where i.option_id = p_option), '[]'::jsonb)),
    'totals', jsonb_build_object('treatment', v_tot.treatment, 'discount', v_tot.discount, 'total', v_tot.total),
    'pay_mode', p_pay_mode,
    'deposit', v_deposit,
    'visits', coalesce((
      select jsonb_agg(jsonb_build_object(
               'kind', pv.kind, 'day', pv.day, 'start', pv.start, 'chair_min', pv.chair_min,
               'steps', coalesce((select jsonb_agg(jsonb_build_object('title', s.title, 'kind', s.kind, 'bills', s.bills,
                                                                      'service_id', i.service_id, 'teeth', to_jsonb(i.teeth))
                                                   order by i.sort, s.step_no)
                                    from public.treatment_plan_steps s join public.treatment_plan_items i on i.id = s.item_id
                                   where s.plan_visit_id = pv.id), '[]'::jsonb))
               order by pv.day, pv.seq, pv.id)
        from public.treatment_plan_visits pv where pv.option_id = p_option), '[]'::jsonb),
    'schedule', coalesce((
      select jsonb_agg(jsonb_build_object('seq', s.seq, 'kind', s.kind, 'due', s.due, 'amount', s.amount) order by s.seq)
        from public.treatment_plan_payments s where s.plan_id = p_plan), '[]'::jsonb),
    'patient_agreed', true);

  insert into public.treatment_plan_snapshots (org_id, plan_id, kind, data, sha256, created_by)
  values (v_plan.org_id, p_plan, 'accepted', v_data, repeat('0', 64), auth.uid())
  returning * into v_snap;

  update public.treatment_plans
     set status = 'accepted', accepted_at = now(), accepted_by = auth.uid(), accepted_hash = v_snap.sha256,
         chosen_option_id = p_option, pay_mode = p_pay_mode, deposit = v_deposit, patient_agreed = true,
         deposit_invoice_id = v_dep_inv, payment_plan_id = v_pp
   where id = p_plan;

  -- The previous version is replaced (its rows stay as they were).
  if v_plan.previous_id is not null then
    update public.treatment_plans set status = 'replaced' where id = v_plan.previous_id and status = 'accepted';
  end if;
  perform set_config('wivo.plan_fn', '', true);

  perform public.audit(v_plan.org_id, 'plan_accept', 'treatment_plan:' || p_plan::text,
    jsonb_build_object('sha256', v_snap.sha256, 'version', v_plan.version, 'option', v_opt.label, 'pay_mode', p_pay_mode,
                       'visits', v_count, 'booked', v_booked, 'deposit_paid', v_dep_paid, 'deposit_moved', v_moved));

  return jsonb_build_object(
    'sha256', v_snap.sha256, 'visits_booked', v_booked, 'deposit_invoice', v_dep_inv, 'deposit_number', v_dep_no,
    'deposit_paid', v_dep_paid, 'deposit_moved', v_moved, 'payment_plan', v_pp, 'old_visits', v_old);
end;
$$;

-- -- 3. A new version --------------------------------------------------------------

/**
 * An accepted plan copied into a draft (version + 1, previous_id): its
 * options, items, visits and steps. The booked visits (visit_id) and the
 * deposit invoice move with it; nothing is booked, invoiced or cancelled
 * here. An open new version of the same plan is returned instead of a second.
 */
create or replace function public.new_treatment_plan_version(p_plan uuid)
returns uuid
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  v_plan  public.treatment_plans;
  v_new   uuid;
  v_id    uuid;
  v_mo    jsonb := '{}'::jsonb;
  v_mi    jsonb := '{}'::jsonb;
  v_mv    jsonb := '{}'::jsonb;
  r       record;
begin
  if not public.has_mfa() then
    raise exception 'Sign in with your second factor first' using errcode = '42501', hint = 'mfa_required';
  end if;
  select * into v_plan from public.treatment_plans where id = p_plan for update;
  if not found or v_plan.org_id is distinct from public.my_org_id()
     or not public.has_perm_or_admin('treatment_plans.write') then
    raise exception 'No such treatment plan' using errcode = '42501';
  end if;
  if v_plan.status <> 'accepted' then
    raise exception 'Only an accepted plan gets a new version' using errcode = '22023', hint = 'not_accepted';
  end if;
  select id into v_new from public.treatment_plans
   where previous_id = p_plan and status in ('draft', 'presented') order by created_at desc limit 1;
  if v_new is not null then return v_new; end if;

  perform set_config('wivo.plan_fn', 'on', true);
  insert into public.treatment_plans (org_id, patient_id, version, previous_id, status, title, doctor_id, language,
                                      pay_mode, deposit, deposit_invoice_id, note, created_by)
  values (v_plan.org_id, v_plan.patient_id, v_plan.version + 1, p_plan, 'draft', v_plan.title, v_plan.doctor_id, v_plan.language,
          v_plan.pay_mode, v_plan.deposit, v_plan.deposit_invoice_id, v_plan.note, auth.uid())
  returning id into v_new;

  for r in select * from public.treatment_plan_options where plan_id = p_plan order by sort, label loop
    v_id := gen_random_uuid();
    v_mo := v_mo || jsonb_build_object(r.id::text, v_id);
    insert into public.treatment_plan_options (id, org_id, plan_id, label, title, subtitle, doctor_recommends,
                                               discount_pct, discount_amount, sort)
    values (v_id, v_plan.org_id, v_new, r.label, r.title, r.subtitle, r.doctor_recommends, r.discount_pct, r.discount_amount, r.sort);
  end loop;
  for r in select * from public.treatment_plan_items where plan_id = p_plan order by sort, created_at loop
    v_id := gen_random_uuid();
    v_mi := v_mi || jsonb_build_object(r.id::text, v_id);
    insert into public.treatment_plan_items (id, org_id, plan_id, option_id, service_id, names, teeth, arch, material_key,
                                             material_names, made_by, partner_org, lab_days, extra_days, shade, shade_later,
                                             unit_price, qty, price_override, case_item, lab_note, sort)
    values (v_id, v_plan.org_id, v_new, (v_mo->>r.option_id::text)::uuid, r.service_id, r.names, r.teeth, r.arch, r.material_key,
            r.material_names, r.made_by, r.partner_org, r.lab_days, r.extra_days, r.shade, r.shade_later,
            r.unit_price, r.qty, r.price_override, r.case_item, r.lab_note, r.sort);
  end loop;
  for r in select * from public.treatment_plan_visits where plan_id = p_plan order by day, seq loop
    v_id := gen_random_uuid();
    v_mv := v_mv || jsonb_build_object(r.id::text, v_id);
    insert into public.treatment_plan_visits (id, org_id, plan_id, option_id, seq, kind, day, start, chair_min, wait_note, visit_id)
    values (v_id, v_plan.org_id, v_new, (v_mo->>r.option_id::text)::uuid, r.seq, r.kind, r.day, r.start, r.chair_min, r.wait_note, r.visit_id);
  end loop;
  insert into public.treatment_plan_steps (org_id, plan_id, item_id, step_no, title, kind, chair_min, wait_days, wait_lab,
                                           plan_visit_id, bills, job_id)
  select v_plan.org_id, v_new, (v_mi->>s.item_id::text)::uuid, s.step_no, s.title, s.kind, s.chair_min, s.wait_days, s.wait_lab,
         (v_mv->>s.plan_visit_id::text)::uuid, s.bills, s.job_id
    from public.treatment_plan_steps s where s.plan_id = p_plan;

  if v_plan.chosen_option_id is not null then
    update public.treatment_plans set chosen_option_id = (v_mo->>v_plan.chosen_option_id::text)::uuid where id = v_new;
  end if;
  perform set_config('wivo.plan_fn', '', true);

  perform public.audit(v_plan.org_id, 'plan_version', 'treatment_plan:' || v_new::text,
    jsonb_build_object('version', v_plan.version + 1, 'previous', p_plan));
  return v_new;
end;
$$;

-- -- 4. Cancelling ---------------------------------------------------------------------

/**
 * An accepted plan cancelled, with the reason. Its booked visits are listed
 * for the user to cancel or keep (nothing is cancelled here); a refund is a
 * credit note of the deposit invoice, by someone with payments.write.
 */
create or replace function public.cancel_treatment_plan(p_plan uuid, p_reason text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  v_plan    public.treatment_plans;
  v_reason  text := nullif(left(btrim(coalesce(p_reason, '')), 500), '');
  v_visits  jsonb;
begin
  if not public.has_mfa() then
    raise exception 'Sign in with your second factor first' using errcode = '42501', hint = 'mfa_required';
  end if;
  select * into v_plan from public.treatment_plans where id = p_plan for update;
  if not found or v_plan.org_id is distinct from public.my_org_id()
     or not public.has_perm_or_admin('treatment_plans.write') then
    raise exception 'No such treatment plan' using errcode = '42501';
  end if;
  if v_plan.status <> 'accepted' then
    raise exception 'Only an accepted plan is cancelled' using errcode = '22023', hint = 'not_accepted';
  end if;
  if v_reason is null then
    raise exception 'A reason is needed to cancel a plan' using errcode = '22023', hint = 'reason_required';
  end if;

  perform set_config('wivo.plan_fn', 'on', true);
  update public.treatment_plans set status = 'cancelled', closed_at = now(), closed_reason = v_reason where id = p_plan;
  perform set_config('wivo.plan_fn', '', true);

  select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'algus', x.algus) order by x.algus), '[]'::jsonb) into v_visits
    from public.treatment_plan_visits pv join public.visits x on x.id = pv.visit_id
   where pv.plan_id = p_plan and x.staatus = 'planeeritud';

  perform public.audit(v_plan.org_id, 'plan_cancel', 'treatment_plan:' || p_plan::text,
    jsonb_build_object('version', v_plan.version, 'visits', jsonb_array_length(v_visits)));
  return jsonb_build_object('visits', v_visits, 'deposit_invoice', v_plan.deposit_invoice_id);
end;
$$;

-- -- 5. Invoicing a visit ----------------------------------------------------------------

/**
 * "Invoice this visit": a draft invoice of one payment of an accepted plan
 * (a visit's, or "all at once"), with the plan's amount, and the deposit
 * taken off it as a negative line "Less deposit (invoice no. N)". Needs
 * payments.write. The schedule row gets the invoice. Returns the invoice.
 */
create or replace function public.invoice_plan_payment(p_payment uuid)
returns uuid
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  v_pay    public.treatment_plan_payments;
  v_plan   public.treatment_plans;
  v_terms  record;
  v_inv    uuid;
  v_no     int;
  v_count  int;
  v_dep_no text;
begin
  if not public.has_mfa() then
    raise exception 'Sign in with your second factor first' using errcode = '42501', hint = 'mfa_required';
  end if;
  select * into v_pay from public.treatment_plan_payments where id = p_payment for update;
  select * into v_plan from public.treatment_plans where id = v_pay.plan_id;
  if v_pay.id is null or v_plan.org_id is distinct from public.my_org_id() or not public.has_perm_or_admin('treatment_plans.read') then
    raise exception 'No such treatment plan' using errcode = '42501';
  end if;
  if not public.has_perm_or_admin('payments.write') then
    raise exception 'Edit payments is needed' using errcode = '42501', hint = 'payments_write';
  end if;
  if v_plan.status <> 'accepted' then
    raise exception 'Only an accepted plan is invoiced' using errcode = '22023', hint = 'not_accepted';
  end if;
  if v_pay.kind not in ('visit', 'all') then
    raise exception 'A visit''s payment is invoiced here' using errcode = '22023';
  end if;
  if v_pay.invoice_id is not null then
    raise exception 'This payment is already invoiced' using errcode = '22023', hint = 'already_invoiced';
  end if;
  if v_pay.amount + v_pay.deposit_applied <= 0 then
    raise exception 'Nothing is due at this visit' using errcode = '22023', hint = 'nothing_due';
  end if;

  select * into v_terms from public.treatment_plan_invoice_terms(v_plan.org_id);
  select count(*) into v_count from public.treatment_plan_payments where plan_id = v_plan.id and kind = v_pay.kind;
  select count(*) into v_no from public.treatment_plan_payments where plan_id = v_plan.id and kind = v_pay.kind and seq <= v_pay.seq;
  select number into v_dep_no from public.invoices where id = v_plan.deposit_invoice_id;

  insert into public.invoices (clinic_id, patient_id, patsient, bill_to_kind, status, issue_date, due_date,
                               vat_rate, language, vat_exempt_note, created_by)
  values (v_plan.org_id, v_plan.patient_id, coalesce((select nimi from public.patients where id = v_plan.patient_id), ''), 'patient',
          'mustand', v_terms.today, v_terms.today + v_terms.term_days, v_terms.vat, v_terms.lang, v_terms.exempt_note, auth.uid())
  returning id into v_inv;
  insert into public.invoice_lines (invoice_id, description, qty, unit_price, sort_order)
  values (v_inv,
          case when v_pay.kind = 'all' then format(public.treatment_plan_word(v_terms.lang, 'all_line'), v_plan.version)
               else format(public.treatment_plan_word(v_terms.lang, 'visit_line'), v_plan.version, v_no, v_count) end,
          1, public.treatment_plan_net(v_pay.amount + v_pay.deposit_applied, v_terms.vat), 0);
  if v_pay.deposit_applied > 0 then
    insert into public.invoice_lines (invoice_id, description, qty, unit_price, sort_order)
    values (v_inv, format(public.treatment_plan_word(v_terms.lang, 'less_deposit'), coalesce(v_dep_no, '-')), 1,
            -public.treatment_plan_net(v_pay.deposit_applied, v_terms.vat), 1);
  end if;

  perform set_config('wivo.plan_fn', 'on', true);
  update public.treatment_plan_payments set invoice_id = v_inv where id = v_pay.id;
  perform set_config('wivo.plan_fn', '', true);

  perform public.audit(v_plan.org_id, 'create', 'invoice:' || v_inv::text,
    jsonb_build_object('treatment_plan', v_plan.id, 'payment', v_pay.seq));
  return v_inv;
end;
$$;

-- -- Who may run what ---------------------------------------------------------------------

do $$
declare f text;
begin
  -- Inside the functions only.
  foreach f in array array[
    'public.treatment_plan_word(text, text)', 'public.treatment_plan_net(numeric, numeric)',
    'public.treatment_plan_invoice_terms(uuid)', 'public.treatment_plan_option_totals(uuid)',
    'public.treatment_plan_schedule(uuid, text, numeric, numeric, integer)'
  ] loop
    execute format('revoke execute on function %s from public, anon, authenticated', f);
  end loop;
  foreach f in array array[
    'public.accept_treatment_plan(uuid, uuid, text, text, boolean)', 'public.new_treatment_plan_version(uuid)',
    'public.cancel_treatment_plan(uuid, text)', 'public.invoice_plan_payment(uuid)'
  ] loop
    execute format('revoke execute on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;

select public.lock_anon_functions();

-- -- Verify (read only) ----------------------------------------------------------
-- sql/maintenance/check-accept-treatment-plan.sql
