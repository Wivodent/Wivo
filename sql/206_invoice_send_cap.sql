-- ============================================================================
-- 206: the daily cap on hand-sent invoices counts every send
-- (docs/SECURITY-REVIEW-2026-12.md, M3).
--
-- sql/148's invoice_send_prepare answered `sent_today` with the number of
-- INVOICES whose sent_at fell in the last 24 hours. invoice_send_record sets
-- sent_at again on each send, so sending one invoice over and over counted
-- once: a member with payments.write (or a stolen session) could mail anyone,
-- any text, from the clinic's own mailbox without ever reaching the cap.
--
-- Now `sent_today` is the mail that went out in the last 24 hours:
--   * every successful hand send in invoice_send_log, re-sends included,
--     counted by its recipients (one when the test address took it);
--   * plus the invoices the automatic sender sent (send-invoices), which
--     write no log row: invoices sent in the window with no successful hand
--     send in the same window.
-- The automatic sender keeps its own count (invoices.sent_at), unchanged.
--
-- Only the function changes: no table, column or policy. Same signature, so
-- the app and send-invoice need no change for it; shared/billing/sendGuard.ts
-- also counts a send's recipients against what is left of the cap.
-- ASCII only (sql/168).
-- ============================================================================

create or replace function public.invoice_send_prepare(p_invoice uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  i public.invoices;
  v_clinic uuid := public.my_clinic_id();
begin
  if not public.has_perm_or_admin('payments.write') then raise exception 'Edit payments is needed' using errcode = '42501'; end if;
  select * into i from public.invoices where id = p_invoice and clinic_id = v_clinic;
  if i.id is null then raise exception 'Invoice not found' using errcode = '42501'; end if;
  return jsonb_build_object(
    'invoice', to_jsonb(i) || jsonb_build_object(
      'lines', coalesce((select jsonb_agg(to_jsonb(l) order by l.sort_order) from public.invoice_lines l where l.invoice_id = i.id), '[]'::jsonb),
      'payments', coalesce((select jsonb_agg(to_jsonb(p)) from public.payments p where p.invoice_id = i.id), '[]'::jsonb)),
    'clinic', (select jsonb_build_object('id', c.id, 'name', c.name, 'address', c.address, 'postal_code', c.postal_code, 'city', c.city,
                                         'reg_code', c.reg_code, 'vat_number', c.vat_number, 'phone', c.phone, 'email', c.email,
                                         'bank_name', c.bank_name, 'bank_account', c.bank_account, 'country', c.country)
                 from public.clinics c where c.id = v_clinic),
    'email', coalesce((select email from public.clinic_settings where clinic_id = v_clinic), '{}'::jsonb),
    'language', (select pricing->>'arveKeel' from public.clinic_settings where clinic_id = v_clinic),
    'sent_today',
      (select coalesce(sum(case when l.redirected_to is not null then 1 else cardinality(l.recipients) end), 0)
         from public.invoice_send_log l
        where l.org_id = v_clinic and l.ok and l.sent_at > now() - interval '24 hours')
      + (select count(*) from public.invoices x
          where x.clinic_id = v_clinic and x.sent_at > now() - interval '24 hours'
            and not exists (select 1 from public.invoice_send_log l
                             where l.invoice_id = x.id and l.ok and l.sent_at > now() - interval '24 hours')),
    'caller', jsonb_build_object('id', auth.uid(), 'email', (select email from auth.users where id = auth.uid())));
end;
$$;

revoke execute on function public.invoice_send_prepare(uuid) from public, anon;
grant execute on function public.invoice_send_prepare(uuid) to authenticated;

select public.lock_anon_functions();

-- --- Verify (read only): sql/maintenance/check-invoice-send-cap.sql ---------
-- Afterwards, in SQL Editor on its own: notify pgrst, 'reload schema';
