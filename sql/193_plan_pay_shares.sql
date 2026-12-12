-- ============================================================================
-- Wivo - migration 193: a treatment plan's visit types, waits and "Paid here"
-- Run this ON ITS OWN, in a separate query, AFTER 192.
-- Then, as a SEPARATE query:  notify pgrst, 'reload schema';
-- ============================================================================
--
-- Treatment plan test feedback (Kevin, 2026-12-04), items B3, D1 and E1:
--
-- 1. treatment_plan_visits.visit_type: the clinic's own calendar visit type
--    for the visit, as the price list's visit table names it (B3). Accepting
--    books the visit with it; a visit without one keeps the old mapping
--    from its kind (pricing planVisitTypes).
-- 2. treatment_plan_steps.pay_pct: the share of the treatment's price paid
--    at this visit, 0 to 100 ("Paid here", D1). The service's default,
--    changed per plan. Null on rows saved before: then, as before, all of it
--    where the step bills. Accepting refuses a treatment whose shares do
--    not add up to 100 (hint pay_pct_sum).
-- 3. treatment_plan_steps.wait_unit and wait_n: the wait before the step as
--    the doctor wrote it, in hours, days, weeks or months (E1). wait_days
--    stays the days the split counted (hours are the same day, 0).
-- 4. treatment_plan_schedule: each visit bills its steps' shares; what no
--    visit bills is billed at the last one (as shared/plan/schedule.ts).
-- 5. accept_treatment_plan: the shares check and the visit type.
-- 6. new_treatment_plan_version: copies the new columns.
--
-- The three functions are sql/178's, with only these changes. The steps'
-- and visits' guards (sql/177) compare whole rows, so the freeze covers the
-- new columns with no change. No new table, no new function.
-- ASCII only. Tests: sql/test/planPayShares.test.ts. Read-only check:
-- sql/maintenance/check-plan-pay-shares.sql.
-- ============================================================================

set lock_timeout = '10s';

-- -- 1-3. The columns ----------------------------------------------------------------

alter table public.treatment_plan_visits
  add column if not exists visit_type text
    check (visit_type is null or char_length(btrim(visit_type)) between 1 and 100);

alter table public.treatment_plan_steps
  add column if not exists pay_pct numeric(5,2) check (pay_pct is null or pay_pct between 0 and 100),
  add column if not exists wait_unit text check (wait_unit is null or wait_unit in ('hours', 'days', 'weeks', 'months')),
  add column if not exists wait_n int check (wait_n is null or wait_n between 0 and 1000);

-- -- 4. The schedule -----------------------------------------------------------------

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

  -- Per visit: what each visit bills before the discount: each step its share
  -- (pay_pct, "Paid here" %) of its item; a step without one, all of it where it bills.
  for i in 1..v_n loop
    v_gross := v_gross || coalesce((
      select round(sum(coalesce(it.price_override, round(it.unit_price * it.qty, 2)) * coalesce(s.pay_pct, case when s.bills then 100 else 0 end) / 100), 2)
        from public.treatment_plan_steps s join public.treatment_plan_items it on it.id = s.item_id
       where s.plan_visit_id = v_visits[i]), 0);
  end loop;
  if v_n > 0 then
    -- What no visit bills (an item without a paying step, or shares under 100) is billed at the last visit.
    v_gross[v_n] := round(v_gross[v_n] + coalesce((
      select sum(coalesce(it.price_override, round(it.unit_price * it.qty, 2))
                 * greatest(0, 100 - least(coalesce((select sum(coalesce(s.pay_pct, case when s.bills then 100 else 0 end))
                                                        from public.treatment_plan_steps s
                                                       where s.item_id = it.id and s.plan_visit_id = any(v_visits)), 0), 100)) / 100)
        from public.treatment_plan_items it
       where it.option_id = p_option), 0), 2);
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


-- -- 5. Accepting -------------------------------------------------------------------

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
  -- "Paid here" (sql/193): where a treatment's visits have their own shares, they add up to 100
  -- (a step without one counts all of it where it bills, as shared/plan payProblems).
  if exists (select 1 from public.treatment_plan_steps s join public.treatment_plan_items i on i.id = s.item_id
              where i.option_id = p_option
              group by s.item_id
             having count(s.pay_pct) > 0
                and round(sum(coalesce(s.pay_pct, case when s.bills then 100 else 0 end)), 2) <> 100) then
    raise exception 'The shares paid at the visits of a treatment add up to 100 %%' using errcode = '22023', hint = 'pay_pct_sum';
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
            nullif(btrim(coalesce(nullif(btrim(r.visit_type), ''), v_pricing->'planVisitTypes'->>r.kind, '')), ''),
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


-- -- 6. A new version -------------------------------------------------------------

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
    insert into public.treatment_plan_visits (id, org_id, plan_id, option_id, seq, kind, day, start, chair_min, wait_note, visit_id,
                                              visit_type)
    values (v_id, v_plan.org_id, v_new, (v_mo->>r.option_id::text)::uuid, r.seq, r.kind, r.day, r.start, r.chair_min, r.wait_note, r.visit_id,
            r.visit_type);
  end loop;
  insert into public.treatment_plan_steps (org_id, plan_id, item_id, step_no, title, kind, chair_min, wait_days, wait_lab,
                                           plan_visit_id, bills, job_id, pay_pct, wait_unit, wait_n)
  select v_plan.org_id, v_new, (v_mi->>s.item_id::text)::uuid, s.step_no, s.title, s.kind, s.chair_min, s.wait_days, s.wait_lab,
         (v_mv->>s.plan_visit_id::text)::uuid, s.bills, s.job_id, s.pay_pct, s.wait_unit, s.wait_n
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


-- -- Who may run what (as sql/178) ------------------------------------------------------

revoke execute on function public.treatment_plan_schedule(uuid, text, numeric, numeric, integer) from public, anon, authenticated;
revoke execute on function public.accept_treatment_plan(uuid, uuid, text, text, boolean) from public, anon;
grant execute on function public.accept_treatment_plan(uuid, uuid, text, text, boolean) to authenticated;
revoke execute on function public.new_treatment_plan_version(uuid) from public, anon;
grant execute on function public.new_treatment_plan_version(uuid) to authenticated;

select public.lock_anon_functions();
