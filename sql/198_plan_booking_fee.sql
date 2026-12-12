-- ============================================================================
-- Wivo - migration 198: an online booking fee credited against a plan (D2)
-- Run this ON ITS OWN, in a separate query, AFTER 197.
-- Then, as a SEPARATE query:  notify pgrst, 'reload schema';
-- ============================================================================
--
-- Kevin's decision on docs/OPEN-QUESTIONS.md 42 (D2, 2026-12-04): "visit fees
-- included" means (a) if the patient paid an online booking fee (Montonio,
-- visit_requests sql/059, sql/061) for visit 1 of a treatment in the plan,
-- that amount is credited against the plan's first payment; (b) a separate
-- visit or consultation item at the same visits is warned about in the app
-- ("Already included in <service>"; no database part).
--
-- 1. treatment_plan_payments.fee_applied (the fee credited on this row) and
--    fee_request_id (the booking it came from). Only accepting sets them;
--    the payments guard (sql/194) already freezes them with the row.
-- 2. treatment_plan_booking_fee_of(plan, option): internal. The patient's
--    paid booking (makse_staatus 'makstud', an amount above 0) whose visit
--    is this patient's in this clinic and whose service is one of the
--    option's treatments, not yet credited to another accepted plan (a
--    version being replaced hands an uninvoiced credit on). The oldest.
-- 3. plan_booking_fee(plan, option): the same for the app (stable; this
--    clinic's plan, treatment_plans.read): amount, when paid, the service.
-- 4. treatment_plan_fee_word(lang): the invoice words "less the online
--    booking fee paid, N EUR" in et, lv, ru, en (internal).
-- 5. accept_treatment_plan: sql/197's, with the fee: it counts as deposit
--    already paid (the deposit is at least the fee; capped at the total like
--    the deposit), the deposit row carries fee_applied, and the deposit
--    invoice is for the rest (none when the fee covers it), its line saying
--    so. A deposit moved from the previous version keeps its credited fee.
--    The result, the snapshot and the plan_accept entry say booking_fee.
-- 6. invoice_plan_payment: sql/194's; when the fee paid the whole deposit
--    (no deposit invoice), a visit's invoice takes it off as "less the
--    online booking fee paid", not "less deposit (invoice no. -)".
--
-- The schedule twin and every amount after the deposit are unchanged: the
-- fee is part of what the patient has paid before the visits. No new table.
-- New functions: lock_anon_functions(). ASCII only.
-- Tests: sql/test/planBookingFee.test.ts. Read-only check:
-- sql/maintenance/check-plan-booking-fee.sql.
-- ============================================================================

set lock_timeout = '10s';

-- -- 1. The columns ----------------------------------------------------------------

alter table public.treatment_plan_payments
  add column if not exists fee_applied numeric(10,2) not null default 0 check (fee_applied >= 0),
  add column if not exists fee_request_id uuid references public.visit_requests(id) on delete set null;

-- -- 2. The fee a plan's option is credited --------------------------------------------

create or replace function public.treatment_plan_booking_fee_of(p_plan uuid, p_option uuid)
returns table (request_id uuid, amount numeric, paid_at timestamptz, service_id text)
language sql
stable
security definer
set search_path = public
as $$
  select vr.id, vr.makse_summa, vr.makstud_at, vr.service_id
    from public.treatment_plans pl
    join public.visit_requests vr on vr.clinic_id = pl.org_id
    join public.visits x on x.id = vr.visit_id and x.clinic_id = pl.org_id and x.patient_id = pl.patient_id
   where pl.id = p_plan
     and vr.makse_staatus = 'makstud' and coalesce(vr.makse_summa, 0) > 0
     and vr.service_id in (select i.service_id from public.treatment_plan_items i where i.option_id = p_option and i.plan_id = p_plan)
     and not exists (
       select 1 from public.treatment_plan_payments tp join public.treatment_plans o on o.id = tp.plan_id
        where tp.fee_request_id = vr.id and tp.plan_id <> p_plan
          and o.status not in ('draft', 'presented')
          and not (tp.plan_id = pl.previous_id and tp.invoice_id is null))
   order by vr.makstud_at nulls last, vr.created_at, vr.id
   limit 1
$$;
revoke execute on function public.treatment_plan_booking_fee_of(uuid, uuid) from public, anon, authenticated;

-- -- 3. The same, for the app ------------------------------------------------------------

create or replace function public.plan_booking_fee(p_plan uuid, p_option uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  r record;
begin
  if not exists (select 1 from public.treatment_plans t where t.id = p_plan and t.org_id = public.my_org_id())
     or not public.has_perm_or_admin('treatment_plans.read') then
    raise exception 'No such treatment plan' using errcode = '42501';
  end if;
  select * into r from public.treatment_plan_booking_fee_of(p_plan, p_option);
  if r.request_id is null then
    return null;
  end if;
  return jsonb_build_object('amount', r.amount, 'paid_at', r.paid_at, 'service_id', r.service_id);
end;
$$;
revoke execute on function public.plan_booking_fee(uuid, uuid) from public, anon;
grant execute on function public.plan_booking_fee(uuid, uuid) to authenticated;

-- -- 4. The invoice's words ----------------------------------------------------------

create or replace function public.treatment_plan_fee_word(p_lang text)
returns text
language sql
immutable
set search_path = public
as $$
  select case p_lang
    when 'et' then 'miinus veebis makstud broneerimistasu %s EUR'
    when 'lv' then U&'atskaitot tie\0161saist\0113 samaks\0101to rezerv\0101cijas maksu, %s EUR'
    when 'ru' then U&'\0437\0430 \0432\044B\0447\0435\0442\043E\043C \043E\043F\043B\0430\0447\0435\043D\043D\043E\0433\043E \043E\043D\043B\0430\0439\043D-\0441\0431\043E\0440\0430 \0437\0430 \0431\0440\043E\043D\0438\0440\043E\0432\0430\043D\0438\0435, %s EUR'
    else 'less the online booking fee paid, %s EUR'
  end
$$;
revoke execute on function public.treatment_plan_fee_word(text) from public, anon, authenticated;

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
  v_code      boolean;
  v_fee       numeric := 0;
  v_fee_req   uuid;
begin
  if not public.has_mfa() then
    raise exception 'Sign in with your second factor first' using errcode = '42501', hint = 'mfa_required';
  end if;
  select * into v_plan from public.treatment_plans where id = p_plan for update;
  if not found or v_plan.org_id is distinct from public.my_org_id()
     or not public.has_perm_or_admin('treatment_plans.write') then
    raise exception 'No such treatment plan' using errcode = '42501';
  end if;
  -- sql/197 (T9): the authenticator code only where the clinic asks for it
  -- (clinic_settings.pricing planAcceptCode, off by default).
  v_code := coalesce((select (s.pricing->>'planAcceptCode') = 'true' from public.clinic_settings s where s.clinic_id = v_plan.org_id), false);
  if v_code and not public.fresh_second_factor(120) then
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

  -- sql/198 (D2): an online booking fee (Montonio) the patient paid for visit 1 of a treatment of
  -- this option is credited against the plan's first payment, once. It counts as part of the
  -- deposit already paid: the deposit is at least the fee, its invoice the rest. A deposit moved
  -- from the previous version keeps the fee it was credited (its invoice is the rest already).
  if v_moved then
    if v_deposit > 0 then
      select coalesce(tp.fee_applied, 0), tp.fee_request_id into v_fee, v_fee_req
        from public.treatment_plan_payments tp
       where tp.plan_id = v_plan.previous_id and tp.kind = 'deposit' and tp.invoice_id = v_plan.deposit_invoice_id
       limit 1;
      v_fee := coalesce(v_fee, 0);
      v_deposit := v_deposit + v_fee;
    end if;
  else
    select f.request_id, f.amount into v_fee_req, v_fee from public.treatment_plan_booking_fee_of(p_plan, p_option) f;
    v_fee := coalesce(v_fee, 0);
    v_deposit := greatest(v_deposit, v_fee);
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
  -- The fee on the deposit row (the twin caps the deposit at the total; so is the fee).
  v_fee := least(v_fee, v_deposit);
  if v_fee > 0 then
    update public.treatment_plan_payments set fee_applied = v_fee, fee_request_id = v_fee_req
     where plan_id = p_plan and kind = 'deposit';
  else
    v_fee_req := null;
  end if;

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

  -- The deposit invoice: issued, one line, in the invoice's language; what the booking fee did not pay.
  if v_moved then
    v_dep_inv := v_plan.deposit_invoice_id;
  elsif v_deposit - v_fee > 0 then
    insert into public.invoices (clinic_id, patient_id, patsient, bill_to_kind, status, issue_date, due_date,
                                 vat_rate, language, vat_exempt_note, created_by)
    values (v_plan.org_id, v_plan.patient_id, coalesce(v_patient.nimi, ''), 'patient', 'saadetud', v_terms.today, v_terms.today,
            v_terms.vat, v_terms.lang, v_terms.exempt_note, auth.uid())
    returning id into v_dep_inv;
    insert into public.invoice_lines (invoice_id, description, qty, unit_price, sort_order)
    values (v_dep_inv,
            format(public.treatment_plan_word(v_terms.lang, 'deposit_line'), v_plan.version)
              || case when v_fee > 0 then ', ' || format(public.treatment_plan_fee_word(v_terms.lang), to_char(v_fee, 'FM999999990.00')) else '' end,
            1, public.treatment_plan_net(v_deposit - v_fee, v_terms.vat), 0);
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
    'booking_fee', v_fee,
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
                       'visits', v_count, 'booked', v_booked, 'deposit_paid', v_dep_paid, 'deposit_moved', v_moved,
                       'code', v_code, 'booking_fee', v_fee));

  return jsonb_build_object(
    'sha256', v_snap.sha256, 'visits_booked', v_booked, 'deposit_invoice', v_dep_inv, 'deposit_number', v_dep_no,
    'deposit_paid', v_dep_paid, 'deposit_moved', v_moved, 'payment_plan', v_pp, 'old_visits', v_old,
    'booking_fee', v_fee);
end;
$$;


-- -- 6. Invoicing a visit: sql/194's, with the fee's words -----------------------------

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
  -- sql/194: an instalment the schedule was changed into is invoiced here too; the clinic's own
  -- instalments plan (payment_plan_id) invoices its own.
  if v_pay.kind not in ('visit', 'all') and not (v_pay.kind = 'instalment' and v_plan.payment_plan_id is null) then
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
               when v_pay.kind = 'instalment' then format(public.treatment_plan_word(v_terms.lang, 'instalment_line'), v_plan.version, v_no, v_count)
               else format(public.treatment_plan_word(v_terms.lang, 'visit_line'), v_plan.version, v_no, v_count) end,
          1, public.treatment_plan_net(v_pay.amount + v_pay.deposit_applied, v_terms.vat), 0);
  if v_pay.deposit_applied > 0 then
    insert into public.invoice_lines (invoice_id, description, qty, unit_price, sort_order)
    -- sql/198: a deposit the online booking fee paid whole has no invoice: the line says the fee.
    values (v_inv,
            case when v_dep_no is null and exists (select 1 from public.treatment_plan_payments d
                                                     where d.plan_id = v_plan.id and d.kind = 'deposit' and d.fee_applied > 0)
                 then format(public.treatment_plan_fee_word(v_terms.lang), to_char(v_pay.deposit_applied, 'FM999999990.00'))
                 else format(public.treatment_plan_word(v_terms.lang, 'less_deposit'), coalesce(v_dep_no, '-')) end,
            1, -public.treatment_plan_net(v_pay.deposit_applied, v_terms.vat), 1);
  end if;

  perform set_config('wivo.plan_fn', 'on', true);
  update public.treatment_plan_payments set invoice_id = v_inv where id = v_pay.id;
  perform set_config('wivo.plan_fn', '', true);

  perform public.audit(v_plan.org_id, 'create', 'invoice:' || v_inv::text,
    jsonb_build_object('treatment_plan', v_plan.id, 'payment', v_pay.seq));
  return v_inv;
end;
$$;

revoke execute on function public.invoice_plan_payment(uuid) from public, anon;
grant execute on function public.invoice_plan_payment(uuid) to authenticated;
revoke execute on function public.accept_treatment_plan(uuid, uuid, text, text, boolean) from public, anon;
grant execute on function public.accept_treatment_plan(uuid, uuid, text, text, boolean) to authenticated;

select public.ensure_mfa_policies();
select public.lock_anon_functions();
