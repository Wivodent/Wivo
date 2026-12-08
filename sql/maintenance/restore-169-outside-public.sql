-- ============================================================================
-- Wivo - restoring a database to 169 from its dump: what lives OUTSIDE the
-- public schema and goes with `drop schema public cascade`.
--
-- Used ONLY inside the restore of docs/RELEASE-2.5-DENTIKS.md part 2d (one
-- psql transaction: drop public, the 169 schema and data from the dump, then
-- this file, then the 169 checks, then commit or rollback). Never on its own.
--
-- At 169 these depend on public's functions or tables, so the cascade drops
-- them, and a dump of public does not necessarily bring them back:
--   - the two triggers on auth.users (sql/checks/trigger_check.sql at 169);
--   - the four policies on storage.objects (schema_check.sql at 169);
--   - public's tables in the realtime publication supabase_realtime (23).
-- Everything here is idempotent: dropped if there, then made as at 169, so
-- it is right whether or not the dump already made them.
--
-- 183's storage policy patient_files_insert is NOT made: it is 2.5's, and
-- the restore drops it first. Storage's files are not touched at all.
-- ASCII only. Changes nothing outside the restore's transaction.
-- ============================================================================

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

drop trigger if exists on_auth_email_changed on auth.users;
create trigger on_auth_email_changed after update of email on auth.users
  for each row execute function public.on_auth_email_changed();

drop policy if exists "bug_reports_insert" on storage.objects;
create policy "bug_reports_insert" on storage.objects as permissive for insert to authenticated
  with check (bucket_id = 'bug-reports' and public.bug_screenshot_slot_open(name));

drop policy if exists "job_files_insert" on storage.objects;
create policy "job_files_insert" on storage.objects as permissive for insert to authenticated
  with check (bucket_id = 'job-files' and (public.upload_slot_open(name) or public.preview_slot_open(name)));

drop policy if exists "order_files_insert" on storage.objects;
create policy "order_files_insert" on storage.objects as permissive for insert to authenticated
  with check (bucket_id = 'job-files' and public.order_upload_slot_open(name));

drop policy if exists "mfa_required" on storage.objects;
create policy "mfa_required" on storage.objects as restrictive for all to authenticated
  using ((select public.has_mfa())) with check ((select public.has_mfa()));

do $$
declare
  t text;
begin
  if not exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    return;
  end if;
  foreach t in array array['client_order', 'client_order_message', 'clinic_settings', 'customers',
      'delivery_problem', 'invoice_lines', 'invoices', 'job_file', 'job_seen', 'job_stage',
      'job_stage_person', 'jobs', 'messages', 'network_client', 'notification', 'patient_teeth',
      'patients', 'payment_plans', 'payments', 'visit_requests', 'visits', 'work_hours',
      'worker_payouts', 'worker_rates'] loop
    if not exists (select 1 from pg_publication_tables
                    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end
$$;
