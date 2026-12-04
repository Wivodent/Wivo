-- ============================================================================
-- Wivo - migration 194: changing an accepted plan's schedule, and invoicing a part
-- Run this ON ITS OWN, in a separate query, AFTER 193.
-- Then, as a SEPARATE query:  notify pgrst, 'reload schema';
-- ============================================================================
--
-- Treatment plan test feedback D3 (Kevin, 2026-12-04): when invoicing an
-- accepted plan, choose what the invoice covers (a scheduled part, or the
-- whole remaining work) and whether a part is paid in instalments, e.g. a
-- 50 % deposit paid in full, then after surgery the other 50 % in 6
-- instalments. The schedule can be changed after accepting; every change is
-- in the audit log.
--
-- 1. reschedule_plan_payments(plan, rows, reason): replaces the accepted
--    plan's payments that are not invoiced yet (never the deposit, never an
--    invoiced one) with new rows: kind visit, instalment or all, a due day,
--    an amount, optionally the plan visit. The new rows add up to exactly
--    what they replace (hint total_changed): the plan's price does not move.
--    The deposit already taken off a replaced row moves to the first new
--    row ("Less deposit" stays on its invoice). Edit payments and the second
--    factor; not for a plan paid through the clinic's own instalments
--    (hint payment_plan). Audited as plan_schedule: the rows before and
--    after (seq, kind, due, amount) and whether a reason was given.
--    "The whole remaining work" is one row of everything left; "in 6
--    instalments" is six rows a month apart: the app builds them.
-- 2. treatment_plan_payments_guard (sql/177): on an accepted plan, the rows
--    not invoiced may be deleted and added only inside that function.
-- 3. invoice_plan_payment (sql/178): an instalment row made this way is
--    invoiced like a visit's ("Treatment plan v2, instalment 3/6").
-- 4. audit_log: the action plan_schedule.
--
-- The guard and the invoice function are sql/177's and sql/178's with only
-- these changes. New function: lock_anon_functions(). ASCII only.
-- Tests: sql/test/planReschedule.test.ts. Read-only check:
-- sql/maintenance/check-plan-reschedule.sql.
-- ============================================================================

set lock_timeout = '10s';

-- -- 4. The action ------------------------------------------------------------

alter table public.audit_log drop constraint if exists audit_log_action_valid;
alter table public.audit_log add constraint audit_log_action_valid
  check (action in ('view', 'download', 'upload', 'share', 'unshare', 'stage_move',
                    'partnership', 'export', 'question', 'delete', 'restore', 'stock_override',
                    'mfa_added', 'mfa_removed', 'mfa_reset', 'account_deleted',
                    'create', 'edit', 'permission', 'file_deleted', 'update',
                    'stage_start', 'stage_edit', 'password_set', 'purge', 'cancel', 'credit',
                    'stage_done', 'step_pay_edit', 'convert_step', 'link_jobs',
                    'setup', 'claim',
                    'plan_present', 'plan_version', 'plan_cancel', 'plan_accept',
                    'pay_rate', 'plan_schedule'));

-- -- 2. The guard -------------------------------------------------------------------

create or replace function public.treatment_plan_payments_guard()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_direct boolean := coalesce(current_setting('wivo.plan_fn', true), '') <> 'on';
  v_plan   public.treatment_plans;
begin
  select * into v_plan from public.treatment_plans where id = coalesce(new.plan_id, old.plan_id);
  if not found then
    if tg_op = 'INSERT' then raise exception 'No such treatment plan' using errcode = '23503'; end if;
    return coalesce(new, old);
  end if;
  if public.treatment_plan_frozen(v_plan.status) then
    if tg_op = 'UPDATE'
       and (to_jsonb(new) - 'invoice_id') = (to_jsonb(old) - 'invoice_id')
       and (new.invoice_id is null or not v_direct) then
      return new;
    end if;
    -- sql/194: an accepted plan's schedule of what is not invoiced yet, only from reschedule_plan_payments.
    if coalesce(current_setting('wivo.plan_reschedule', true), '') = 'on' and v_plan.status = 'accepted' then
      if tg_op = 'DELETE' then
        if old.invoice_id is null and old.kind <> 'deposit' then return old; end if;
      elsif tg_op = 'INSERT' then
        if new.invoice_id is null and new.kind <> 'deposit' then
          new.org_id := v_plan.org_id;
          if new.plan_visit_id is not null
             and not exists (select 1 from public.treatment_plan_visits v where v.id = new.plan_visit_id and v.plan_id = new.plan_id) then
            raise exception 'A payment goes to a visit of its own plan' using errcode = '22023';
          end if;
          return new;
        end if;
      end if;
    end if;
    raise exception 'This treatment plan is accepted and can no longer be changed' using errcode = '42501', hint = 'plan_frozen';
  end if;
  if tg_op = 'DELETE' then return old; end if;
  if tg_op = 'UPDATE' and new.plan_id is distinct from old.plan_id then
    raise exception 'A payment stays with its plan' using errcode = '42501';
  end if;
  new.org_id := v_plan.org_id;
  if new.plan_visit_id is not null
     and not exists (select 1 from public.treatment_plan_visits v where v.id = new.plan_visit_id and v.plan_id = new.plan_id) then
    raise exception 'A payment goes to a visit of its own plan' using errcode = '22023';
  end if;
  if v_direct and new.invoice_id is not null
     and new.invoice_id is distinct from (case when tg_op = 'UPDATE' then old.invoice_id end) then
    raise exception 'A payment is invoiced only through the plan' using errcode = '42501';
  end if;
  return new;
end;
$$;


-- -- 1. A new schedule -------------------------------------------------------------

create or replace function public.reschedule_plan_payments(p_plan uuid, p_rows jsonb, p_reason text default null)
returns int
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  v_plan    public.treatment_plans;
  v_old     numeric;
  v_new     numeric := 0;
  v_dep     numeric;
  v_before  jsonb;
  v_after   jsonb;
  v_seq     int;
  r         jsonb;
  v_amt     numeric;
  v_kind    text;
  v_due     date;
  v_visit   uuid;
  i         int := 0;
begin
  if not public.has_mfa() then
    raise exception 'Sign in with your second factor first' using errcode = '42501', hint = 'mfa_required';
  end if;
  select * into v_plan from public.treatment_plans where id = p_plan for update;
  if not found or v_plan.org_id is distinct from public.my_org_id() or not public.has_perm_or_admin('treatment_plans.read') then
    raise exception 'No such treatment plan' using errcode = '42501';
  end if;
  if not public.has_perm_or_admin('payments.write') then
    raise exception 'Edit payments is needed' using errcode = '42501', hint = 'payments_write';
  end if;
  if v_plan.status <> 'accepted' then
    raise exception 'Only an accepted plan''s schedule is changed here' using errcode = '22023', hint = 'not_accepted';
  end if;
  if v_plan.payment_plan_id is not null then
    raise exception 'This plan is paid through the clinic''s instalments' using errcode = '22023', hint = 'payment_plan';
  end if;
  if p_rows is null or jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) not between 1 and 120 then
    raise exception 'Between 1 and 120 payments' using errcode = '22023', hint = 'rows';
  end if;
  if p_reason is not null and char_length(p_reason) > 500 then
    raise exception 'The reason is too long' using errcode = '22023', hint = 'reason_long';
  end if;

  select coalesce(sum(amount), 0), coalesce(sum(deposit_applied), 0),
         coalesce(jsonb_agg(jsonb_build_object('seq', seq, 'kind', kind, 'due', due, 'amount', amount) order by seq), '[]'::jsonb)
    into v_old, v_dep, v_before
    from public.treatment_plan_payments where plan_id = p_plan and invoice_id is null and kind <> 'deposit';
  if v_old <= 0 then
    raise exception 'Nothing is left to pay' using errcode = '22023', hint = 'nothing_due';
  end if;

  for r in select * from jsonb_array_elements(p_rows) loop
    v_kind := r->>'kind';
    if v_kind is null or v_kind not in ('visit', 'instalment', 'all') then
      raise exception 'A payment is for a visit, an instalment or all at once' using errcode = '22023', hint = 'rows';
    end if;
    if coalesce(r->>'amount', '') !~ '^[0-9]{1,9}(\.[0-9]{1,2})?$' or (r->>'amount')::numeric <= 0 then
      raise exception 'Each payment is an amount above zero, in cents' using errcode = '22023', hint = 'rows';
    end if;
    if coalesce(r->>'due', '') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then
      raise exception 'Each payment has a due day' using errcode = '22023', hint = 'rows';
    end if;
    v_new := v_new + (r->>'amount')::numeric;
  end loop;
  if round(v_new, 2) <> round(v_old, 2) then
    raise exception 'The new payments add up to %, not %', v_new, v_old using errcode = '22023', hint = 'total_changed';
  end if;

  select coalesce(max(seq), 0) into v_seq from public.treatment_plan_payments
   where plan_id = p_plan and (invoice_id is not null or kind = 'deposit');
  if v_seq + jsonb_array_length(p_rows) > 200 then
    raise exception 'Too many payments' using errcode = '22023', hint = 'rows';
  end if;

  perform set_config('wivo.plan_reschedule', 'on', true);
  delete from public.treatment_plan_payments where plan_id = p_plan and invoice_id is null and kind <> 'deposit';
  for r in select * from jsonb_array_elements(p_rows) loop
    i := i + 1;
    v_amt := (r->>'amount')::numeric;
    v_due := (r->>'due')::date;
    v_visit := nullif(r->>'plan_visit_id', '')::uuid;
    insert into public.treatment_plan_payments (org_id, plan_id, seq, kind, plan_visit_id, due, amount, deposit_applied)
    values (v_plan.org_id, p_plan, v_seq + i, r->>'kind', v_visit, v_due, v_amt, case when i = 1 then v_dep else 0 end);
  end loop;
  perform set_config('wivo.plan_reschedule', '', true);

  select coalesce(jsonb_agg(jsonb_build_object('seq', seq, 'kind', kind, 'due', due, 'amount', amount) order by seq), '[]'::jsonb)
    into v_after
    from public.treatment_plan_payments where plan_id = p_plan and invoice_id is null and kind <> 'deposit';
  perform public.audit(v_plan.org_id, 'plan_schedule', 'treatment_plan:' || p_plan::text,
    jsonb_build_object('version', v_plan.version, 'before', v_before, 'after', v_after,
                       'reason', case when nullif(btrim(coalesce(p_reason, '')), '') is null then null else 'set' end));
  return jsonb_array_length(p_rows);
end;
$$;
revoke execute on function public.reschedule_plan_payments(uuid, jsonb, text) from public, anon;
grant execute on function public.reschedule_plan_payments(uuid, jsonb, text) to authenticated;


-- -- 3. Invoicing an instalment ---------------------------------------------------------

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


revoke execute on function public.invoice_plan_payment(uuid) from public, anon;
grant execute on function public.invoice_plan_payment(uuid) to authenticated;
revoke execute on function public.treatment_plan_payments_guard() from public, anon, authenticated;

select public.lock_anon_functions();
