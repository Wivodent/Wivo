-- ============================================================================
-- Wivo - migration 197: accepting a plan needs no authenticator code (T9)
-- Run this ON ITS OWN, in a separate query, AFTER 196.
-- Then, as a SEPARATE query:  notify pgrst, 'reload schema';
-- ============================================================================
--
-- Kevin's test finding T9 (2026-12-04): accepting a plan must not ask for the
-- authenticator code. Accepting needs only treatment_plans.write and the
-- "patient agreed" tick; the audit log already records who, when and the
-- fingerprint. The code stays where money or a whole plan is at stake:
--
-- 1. accept_treatment_plan: a fresh code (fresh_second_factor(120)) only
--    when the clinic turned on "Ask for a code when accepting a plan"
--    (clinic_settings.pricing planAcceptCode = true; off by default). The
--    audit entry plan_accept says whether a code was asked ('code').
--    Everything else is sql/193's function, unchanged. (The app asks for the
--    4-digit PIN of sql/196 when the Accept screen was idle; nothing here.)
-- 2. cancel_treatment_plan: a fresh code once any payment was recorded on
--    the plan's invoices (its deposit, or an invoice made from its
--    schedule); hint fresh_code_required. Without a payment, as before.
--    Everything else is sql/178's function, unchanged.
-- 3. Deleting a draft (the only plan that can be deleted) needs a fresh code
--    too: the delete policy of treatment_plans adds fresh_second_factor(300).
--
-- No new table, no new function. ASCII only.
-- Tests: sql/test/acceptWithoutCode.test.ts. Read-only check:
-- sql/maintenance/check-accept-without-code.sql.
-- ============================================================================

set lock_timeout = '10s';

-- -- 1. Accepting -------------------------------------------------------------------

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
                       'visits', v_count, 'booked', v_booked, 'deposit_paid', v_dep_paid, 'deposit_moved', v_moved,
                       'code', v_code));

  return jsonb_build_object(
    'sha256', v_snap.sha256, 'visits_booked', v_booked, 'deposit_invoice', v_dep_inv, 'deposit_number', v_dep_no,
    'deposit_paid', v_dep_paid, 'deposit_moved', v_moved, 'payment_plan', v_pp, 'old_visits', v_old);
end;
$$;


-- -- 2. Cancelling ------------------------------------------------------------------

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
  -- sql/197 (T9): once the patient has paid anything on the plan, cancelling needs a fresh code.
  if exists (select 1 from public.payments pm
              where coalesce(pm.amount, 0) > 0
                and (pm.invoice_id = v_plan.deposit_invoice_id
                     or pm.invoice_id in (select tp.invoice_id from public.treatment_plan_payments tp
                                           where tp.plan_id = p_plan and tp.invoice_id is not null)))
     and not public.fresh_second_factor(120) then
    raise exception 'Enter a code from your authenticator app to cancel a plan that has payments' using errcode = '42501', hint = 'fresh_code_required';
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


-- -- 3. Deleting a draft ------------------------------------------------------------

drop policy if exists "treatment_plans_delete" on public.treatment_plans;
create policy "treatment_plans_delete" on public.treatment_plans for delete to authenticated
  using (org_id = public.my_org_id() and public.has_perm_or_admin('treatment_plans.write') and status = 'draft'
         and public.fresh_second_factor(300));

-- -- Who may run what (as sql/178) ------------------------------------------------------

revoke execute on function public.accept_treatment_plan(uuid, uuid, text, text, boolean) from public, anon;
grant execute on function public.accept_treatment_plan(uuid, uuid, text, text, boolean) to authenticated;
revoke execute on function public.cancel_treatment_plan(uuid, text) from public, anon;
grant execute on function public.cancel_treatment_plan(uuid, text) to authenticated;

select public.ensure_mfa_policies();
select public.lock_anon_functions();
