-- ============================================================================
-- Wivo - migration 210: a remake is charged to the client only when asked
-- Run AFTER sql/209. Then, as a SEPARATE query:  notify pgrst, 'reload schema';
-- ============================================================================
--
-- Kevin, 2026-12-11 (2.5.0, A3): who pays for a remake is chosen on it:
--   "lab's cost (not invoiced)"  the default, and what every remake written
--       before this is: never on an invoice;
--   "charge the client"  on the client's invoice like a normal item, at its
--       client price.
-- A revision (jobs.revisions, JSON) carries bill_to = 'client' and
-- client_price (EUR) when charged; absent = the lab's cost. Its "price" stays
-- what the remake cost the lab (material, labour), never billed.
--
-- WHAT CHANGES
--   revision_charged(rev jsonb)  bill_to = 'client' and a client price above 0.
--   partner_revisions (sql/084)  drops client_price and bill_to too: a partner
--       never sees a price.
--   auto_invoice_make (sql/163)  a remake's line only when it is charged, at
--       its client price. Everything else as in sql/163 (its middle dots and
--       dashes written as chr(183) and chr(8212): ASCII only, sql/168).
-- The app's "Invoice unbilled work" offers the same remakes
-- (src/renderer/src/lib/invoiceCandidates.ts).
--
-- No table, column or policy. Tests: sql/test/revisionBilling.test.ts.
-- ============================================================================

set lock_timeout = '10s';

create or replace function public.revision_charged(p_rev jsonb)
returns boolean
language sql
immutable
set search_path = public
as $$
  select coalesce(p_rev->>'bill_to', 'lab') = 'client' and public.num_or_zero(p_rev->>'client_price') > 0
$$;
revoke execute on function public.revision_charged(jsonb) from public, anon, authenticated;

-- A partner never sees a price (lawyer's locked decision): the client price
-- and who pays go the way of "price" (sql/084).
create or replace function public.partner_revisions(p_revisions jsonb)
returns jsonb
language sql
immutable
set search_path = public
as $$
  select coalesce(jsonb_agg(
           (r - 'price' - 'extra_costs' - 'taspidev' - 'uusi_tarvikuid' - 'note' - 'assigned_to' - 'designed_by'
              - 'client_price' - 'bill_to')
           || case when r ? 'work_items' then jsonb_build_object('work_items', public.partner_work_items(r -> 'work_items'))
                   else '{}'::jsonb end
         ), '[]'::jsonb)
    from jsonb_array_elements(case when jsonb_typeof(p_revisions) = 'array' then p_revisions else '[]'::jsonb end) r
$$;

/** sql/163's automatic invoice, with a remake billed only when charged to the client (sql/210). */
create or replace function public.auto_invoice_make(p_items uuid[], p_period text)
returns uuid
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  v_org uuid; v_cust uuid; v_trigger text; v_send text;
  c record; s record; k record; j record; r record; e record; it record; wi record;
  v_country text; v_lang text; v_tz text; v_today date;
  v_vat numeric; v_exempt boolean; v_exempt_note text; v_days int;
  v_reasons text[] := '{}';
  v_status text;
  v_inv uuid;
  v_ref text; v_work text; v_teeth text; v_sort int := 0;
  v_jobs int := 0;
begin
  select org_id, customer_id, trigger, send into v_org, v_cust, v_trigger, v_send
    from public.auto_invoice_item where id = p_items[1];
  if v_org is null then return null; end if;
  select * into c from public.customers where id = v_cust and clinic_id = v_org;
  select * into s from public.clinic_settings where clinic_id = v_org;
  select country into v_country from public.clinics where id = v_org;
  v_country := upper(coalesce(v_country, 'EE'));

  -- Work already billed is not billed again: the item says so.
  update public.auto_invoice_item a set status = 'skipped', note = 'already_invoiced', processed_at = now()
   where a.id = any(p_items) and a.status = 'pending'
     and public.job_billed_on(a.job_id, null, null, null) is not null;
  if not exists (select 1 from public.auto_invoice_item where id = any(p_items) and status = 'pending') then return null; end if;

  -- The client's language (sql/149): theirs, English for a client abroad, else the clinic's default.
  v_lang := case
    when c.invoice_language in ('et', 'lv', 'en') then c.invoice_language
    when nullif(btrim(coalesce(c.country, '')), '') is not null and upper(btrim(c.country)) <> v_country then 'en'
    when s.pricing->>'arveKeel' in ('et', 'lv', 'en') then s.pricing->>'arveKeel'
    when v_country = 'LV' then 'lv' when v_country = 'EE' then 'et' else 'en' end;

  v_exempt := coalesce((s.pricing->>'kmVaba') = 'true', false);
  v_exempt_note := case when v_exempt then nullif(left(btrim(coalesce(s.pricing->>'kmVabaViide', '')), 500), '') end;
  v_vat := case when v_exempt then 0 else public.num_or_zero(s.pricing->>'kmMaar') end;
  v_days := case when (s.pricing->>'makseTahtaegPaevades') ~ '^[0-9]{1,3}$' then (s.pricing->>'makseTahtaegPaevades')::int else 14 end;
  v_tz := public.clinic_timezone(v_org);
  v_today := (now() at time zone v_tz)::date;

  -- What keeps it a draft.
  if exists (select 1 from public.auto_invoice_item a join public.jobs jj on jj.id = a.job_id
              where a.id = any(p_items) and a.status = 'pending' and coalesce(jj.hind, 0) <= 0) then
    v_reasons := v_reasons || 'no_price'::text;
  end if;
  if coalesce(c.kind, 'clinic') <> 'person'
     and (nullif(btrim(coalesce(c.reg_code, '')), '') is null or nullif(btrim(coalesce(c.address, '')), '') is null) then
    v_reasons := v_reasons || 'buyer_details'::text;
  end if;
  if v_send = 'auto' then
    -- sql/152: the billing e-mail, else the invoice e-mail, else the ordering Network account's.
    if coalesce(public.customer_invoice_address(v_cust), '') !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' then
      v_reasons := v_reasons || 'no_email'::text;
    end if;
    if not (coalesce((s.email->>'saatmineLubatud') = 'true', false) and coalesce((s.email->>'lubaArved') = 'true', false)
            and nullif(btrim(coalesce(s.email->>'saatjaAadress', '')), '') is not null) then
      v_reasons := v_reasons || 'mail_off'::text;
    end if;
  end if;
  v_status := case when v_send = 'auto' and cardinality(v_reasons) = 0 then 'saadetud' else 'mustand' end;

  insert into public.invoices (clinic_id, patsient, customer_id, patient_id, bill_to_kind, status, issue_date, due_date,
                               vat_rate, language, vat_exempt_note, buyer_reg_code, buyer_vat_number, buyer_address,
                               created_by, auto_trigger, auto_period, auto_reasons, auto_created_at)
  values (v_org, coalesce(nullif(btrim(c.name), ''), chr(8212)), v_cust, null, 'customer', v_status, v_today, v_today + v_days,
          v_vat, v_lang, v_exempt_note, nullif(btrim(coalesce(c.reg_code, '')), ''), nullif(btrim(coalesce(c.vat_number, '')), ''),
          nullif(btrim(coalesce(c.address, '')), ''), auth.uid(), v_trigger, p_period,
          case when v_send = 'draft' then v_reasons || 'review'::text else v_reasons end, now())
  returning id into v_inv;

  -- The lines, as "Invoice unbilled work" writes a job from its own figures.
  for it in select a.id, a.job_id from public.auto_invoice_item a
             where a.id = any(p_items) and a.status = 'pending' order by a.reached_at, a.id loop
    select * into j from public.jobs where id = it.job_id;
    v_ref := coalesce(nullif(btrim(coalesce(j.customer_ref, '')), ''), nullif(btrim(coalesce(j.patsient, '')), ''));
    v_work := coalesce(
      nullif((select string_agg(distinct btrim(w->>'too'), ', ') from jsonb_array_elements(
                case when jsonb_typeof(to_jsonb(j.work_items)) = 'array' then to_jsonb(j.work_items) else '[]'::jsonb end) w
               where nullif(btrim(coalesce(w->>'too', '')), '') is not null), ''),
      nullif(btrim(coalesce(j.too, '')), ''),
      public.invoice_line_word(v_lang, 'work'));
    v_teeth := public.teeth_label(j.hambad);
    if public.job_item_prices_hold(to_jsonb(j.work_items), j.hind) then
      -- sql/163: one line per item, with its teeth and its price.
      for wi in select w.x, w.n from jsonb_array_elements(to_jsonb(j.work_items)) with ordinality as w(x, n) order by w.n loop
        v_sort := v_sort + 1;
        insert into public.invoice_lines (invoice_id, job_id, revision_id, description, qty, unit_price, sort_order)
        values (v_inv, j.id, null,
                concat_ws((' ' || chr(183) || ' '), v_ref,
                  coalesce(nullif(btrim(coalesce(wi.x->>'too', '')), ''), public.invoice_line_word(v_lang, 'work')),
                  case when public.teeth_label(wi.x->>'hambad') is not null
                       then public.invoice_line_word(v_lang, 'teeth', public.teeth_label(wi.x->>'hambad')) end),
                1, round((wi.x->>'hind')::numeric, 2), v_sort);
      end loop;
    else
      v_sort := v_sort + 1;
      insert into public.invoice_lines (invoice_id, job_id, revision_id, description, qty, unit_price, sort_order)
      values (v_inv, j.id, null,
              concat_ws((' ' || chr(183) || ' '), v_ref, v_work, case when v_teeth is not null then public.invoice_line_word(v_lang, 'teeth', v_teeth) end),
              1, round(greatest(coalesce(j.hind, 0), 0), 2), v_sort);
    end if;
    if coalesce(j.disain_hind, 0) > 0 then
      v_sort := v_sort + 1;
      insert into public.invoice_lines (invoice_id, job_id, revision_id, description, qty, unit_price, sort_order)
      values (v_inv, j.id, null, concat_ws((' ' || chr(183) || ' '), v_ref, public.invoice_line_word(v_lang, 'design')), 1, round(j.disain_hind, 2), v_sort);
    end if;
    for e in select x from jsonb_array_elements(case when jsonb_typeof(to_jsonb(j.extras)) = 'array' then to_jsonb(j.extras) else '[]'::jsonb end) x loop
      if public.num_or_zero(e.x->>'hind') <> 0 then
        v_sort := v_sort + 1;
        insert into public.invoice_lines (invoice_id, job_id, revision_id, description, qty, unit_price, sort_order)
        values (v_inv, j.id, null, concat_ws((' ' || chr(183) || ' '), v_ref, coalesce(nullif(btrim(coalesce(e.x->>'nimi', '')), ''), public.invoice_line_word(v_lang, 'extra'))),
                1, public.num_or_zero(e.x->>'hind'), v_sort);
      end if;
    end loop;
    -- A remake charged to the client (sql/210), not billed yet: its own line,
    -- at its client price. A remake at the lab's cost is never billed.
    for r in select x, n from jsonb_array_elements(case when jsonb_typeof(to_jsonb(j.revisions)) = 'array' then to_jsonb(j.revisions) else '[]'::jsonb end)
               with ordinality as t(x, n) loop
      if public.revision_charged(r.x) and nullif(r.x->>'id', '') is not null
         and public.job_billed_on(j.id, r.x->>'id', null, null) is null then
        v_sort := v_sort + 1;
        insert into public.invoice_lines (invoice_id, job_id, revision_id, description, qty, unit_price, sort_order)
        values (v_inv, j.id, r.x->>'id',
                concat_ws((' ' || chr(183) || ' '), v_ref, coalesce(nullif(btrim(coalesce(j.too, '')), ''), public.invoice_line_word(v_lang, 'work'))
                  || (' ' || chr(8212) || ' ') || public.invoice_line_word(v_lang, 'remake', r.n::text)
                  || coalesce(' (' || nullif(case when jsonb_typeof(r.x->'reasons') = 'array'
                                                    then (select string_agg(btrim(y), ', ') from jsonb_array_elements_text(r.x->'reasons') y where btrim(y) <> '')
                                                    else btrim(coalesce(r.x->>'reason', '')) end, '') || ')', '')),
                1, public.num_or_zero(r.x->>'client_price'), v_sort);
      end if;
    end loop;
    v_jobs := v_jobs + 1;
  end loop;

  update public.auto_invoice_item set status = 'invoiced', invoice_id = v_inv, processed_at = now(),
         note = nullif(array_to_string(v_reasons, ','), '')
   where id = any(p_items) and status = 'pending';

  perform public.audit(v_org, 'create', 'invoice:' || v_inv,
    jsonb_build_object('auto', true, 'trigger', v_trigger, 'period', p_period, 'jobs', v_jobs, 'status', v_status, 'reasons', to_jsonb(v_reasons)));

  -- A draft: the owner is told it is ready to check, and why it is a draft.
  if v_status = 'mustand' then
    insert into public.notification (org_id, user_id, kind, detail)
    select v_org, p.id, 'invoice_ready',
           jsonb_build_object('invoice', v_inv, 'client', c.name, 'reasons', to_jsonb(v_reasons), 'trigger', v_trigger, 'period', p_period)
      from public.profiles p
     where p.clinic_id = v_org and p.role = 'owner';
  end if;
  return v_inv;
end;
$$;

select public.lock_anon_functions();

-- --- Verify (read only): sql/maintenance/check-revision-billing.sql ---------
-- Afterwards, in SQL Editor on its own: notify pgrst, 'reload schema';
