-- ============================================================================
-- Wivo — read-only schema check: trigger only
-- GENERATED from a database built from sql/000 … the newest migration
-- (sql/test/schemaCheck.test.ts); do not edit by hand. Regenerate with:
--   WRITE_SCHEMA_CHECK=1 npx vitest run --mode unit sql/test/schemaCheck.test.ts
-- ============================================================================
--
-- Paste into the SQL Editor of a project that has every migration applied
-- (the test copy). It is one SELECT: it reads the
-- catalog and changes nothing.
--
-- One row per difference:
--   missing   the migrations define it; this database does not have it
--   differs   both have it, but not the same (whitespace and case ignored).
--             Postgres 17 and 18 can print the same thing slightly differently;
--             read the two definitions before acting on a "differs".
--   extra     this database has it; the migrations do not define it
-- No rows: this database matches the migrations in all of it.
--
-- Covered: trigger.
-- Expected rows: 106.
-- ============================================================================

with expected(kind, key, def) as (values
    ('trigger', 'auth.users.on_auth_email_changed', 'CREATE TRIGGER on_auth_email_changed AFTER UPDATE OF email ON auth.users FOR EACH ROW EXECUTE FUNCTION on_auth_email_changed()'),
    ('trigger', 'auth.users.on_auth_user_created', 'CREATE TRIGGER on_auth_user_created AFTER INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION handle_new_user()'),
    ('trigger', 'public.audit_log.audit_log_append_only', 'CREATE TRIGGER audit_log_append_only BEFORE DELETE OR UPDATE ON public.audit_log FOR EACH ROW EXECUTE FUNCTION audit_log_append_only()'),
    ('trigger', 'public.audit_log.audit_log_names', 'CREATE TRIGGER audit_log_names BEFORE INSERT ON public.audit_log FOR EACH ROW EXECUTE FUNCTION audit_log_names()'),
    ('trigger', 'public.audit_log.audit_log_no_truncate', 'CREATE TRIGGER audit_log_no_truncate BEFORE TRUNCATE ON public.audit_log FOR EACH STATEMENT EXECUTE FUNCTION audit_log_no_truncate()'),
    ('trigger', 'public.channel_members.guard_channel_member_change', 'CREATE TRIGGER guard_channel_member_change BEFORE UPDATE ON public.channel_members FOR EACH ROW EXECUTE FUNCTION guard_channel_member_change()'),
    ('trigger', 'public.client_order.client_order_decision_notices', 'CREATE TRIGGER client_order_decision_notices AFTER UPDATE OF status ON public.client_order FOR EACH ROW EXECUTE FUNCTION client_order_decision_notices()'),
    ('trigger', 'public.client_order_file.client_file_to_job', 'CREATE TRIGGER client_file_to_job AFTER INSERT OR UPDATE OF completed_at ON public.client_order_file FOR EACH ROW EXECUTE FUNCTION client_file_to_job()'),
    ('trigger', 'public.client_order_message.client_order_message_notices', 'CREATE TRIGGER client_order_message_notices AFTER INSERT ON public.client_order_message FOR EACH ROW EXECUTE FUNCTION client_order_message_notices()'),
    ('trigger', 'public.clinic_settings.clinic_settings_keep_case_lists', 'CREATE TRIGGER clinic_settings_keep_case_lists BEFORE UPDATE ON public.clinic_settings FOR EACH ROW EXECUTE FUNCTION clinic_settings_keep_case_lists()'),
    ('trigger', 'public.clinic_settings.clinic_settings_keep_step_times', 'CREATE TRIGGER clinic_settings_keep_step_times BEFORE UPDATE ON public.clinic_settings FOR EACH ROW EXECUTE FUNCTION clinic_settings_keep_step_times()'),
    ('trigger', 'public.clinic_settings.clinic_settings_touch', 'CREATE TRIGGER clinic_settings_touch BEFORE UPDATE ON public.clinic_settings FOR EACH ROW EXECUTE FUNCTION touch_clinic_settings()'),
    ('trigger', 'public.clinic_settings.stages_default_template', 'CREATE TRIGGER stages_default_template AFTER INSERT OR UPDATE OF pipeline_stages ON public.clinic_settings FOR EACH ROW EXECUTE FUNCTION on_clinic_default_template()'),
    ('trigger', 'public.clinics.clinic_default_template', 'CREATE TRIGGER clinic_default_template AFTER INSERT ON public.clinics FOR EACH ROW EXECUTE FUNCTION on_clinic_default_template()'),
    ('trigger', 'public.clinics.guard_code_prefix', 'CREATE TRIGGER guard_code_prefix BEFORE UPDATE OF code_prefix ON public.clinics FOR EACH ROW EXECUTE FUNCTION guard_code_prefix()'),
    ('trigger', 'public.clinics.set_code_prefix', 'CREATE TRIGGER set_code_prefix BEFORE INSERT ON public.clinics FOR EACH ROW EXECUTE FUNCTION set_code_prefix()'),
    ('trigger', 'public.invoice_lines.invoice_lines_once', 'CREATE TRIGGER invoice_lines_once BEFORE INSERT OR UPDATE OF job_id, revision_id, invoice_id ON public.invoice_lines FOR EACH ROW EXECUTE FUNCTION invoice_lines_once()'),
    ('trigger', 'public.invoice_lines.invoice_lines_recalc', 'CREATE TRIGGER invoice_lines_recalc AFTER INSERT OR DELETE OR UPDATE ON public.invoice_lines FOR EACH ROW EXECUTE FUNCTION invoice_lines_touch()'),
    ('trigger', 'public.invoices.invoices_delete_guard', 'CREATE TRIGGER invoices_delete_guard BEFORE DELETE ON public.invoices FOR EACH ROW EXECUTE FUNCTION invoices_delete_guard()'),
    ('trigger', 'public.invoices.invoices_lifecycle', 'CREATE TRIGGER invoices_lifecycle BEFORE INSERT OR UPDATE ON public.invoices FOR EACH ROW EXECUTE FUNCTION invoices_lifecycle()'),
    ('trigger', 'public.invoices.invoices_recalc_on_rate', 'CREATE TRIGGER invoices_recalc_on_rate AFTER UPDATE ON public.invoices FOR EACH ROW EXECUTE FUNCTION invoices_rate_touch()'),
    ('trigger', 'public.job_file.file_added_notify', 'CREATE TRIGGER file_added_notify AFTER UPDATE OF completed_at ON public.job_file FOR EACH ROW EXECUTE FUNCTION on_file_added_notify()'),
    ('trigger', 'public.job_file.refuse_file_on_deleted_job', 'CREATE TRIGGER refuse_file_on_deleted_job BEFORE INSERT ON public.job_file FOR EACH ROW EXECUTE FUNCTION refuse_file_on_deleted_job()'),
    ('trigger', 'public.job_rating.job_rating_keep_change', 'CREATE TRIGGER job_rating_keep_change AFTER UPDATE ON public.job_rating FOR EACH ROW EXECUTE FUNCTION job_rating_keep_change()'),
    ('trigger', 'public.job_share.job_share_notify', 'CREATE TRIGGER job_share_notify AFTER INSERT OR UPDATE OF revoked_at ON public.job_share FOR EACH ROW EXECUTE FUNCTION on_job_share_notify()'),
    ('trigger', 'public.job_share.refuse_share_of_deleted_job', 'CREATE TRIGGER refuse_share_of_deleted_job BEFORE INSERT OR UPDATE ON public.job_share FOR EACH ROW EXECUTE FUNCTION refuse_share_of_deleted_job()'),
    ('trigger', 'public.job_stage.client_flow_ready_notice', 'CREATE TRIGGER client_flow_ready_notice AFTER UPDATE OF done_at, skipped_at ON public.job_stage FOR EACH ROW WHEN (((old.done_at IS NULL) AND (old.skipped_at IS NULL) AND ((new.done_at IS NOT NULL) OR (new.skipped_at IS NOT NULL)))) EXECUTE FUNCTION client_flow_ready_notice()'),
    ('trigger', 'public.job_stage.job_stage_due_keep', 'CREATE TRIGGER job_stage_due_keep BEFORE INSERT OR UPDATE OF due_at ON public.job_stage FOR EACH ROW EXECUTE FUNCTION job_stage_due_keep()'),
    ('trigger', 'public.job_stage.job_stage_pay_role', 'CREATE TRIGGER job_stage_pay_role BEFORE INSERT ON public.job_stage FOR EACH ROW EXECUTE FUNCTION job_stage_pay_role_from_template()'),
    ('trigger', 'public.job_stage.job_stage_start_takes', 'CREATE TRIGGER job_stage_start_takes AFTER UPDATE OF started_at ON public.job_stage FOR EACH ROW EXECUTE FUNCTION job_stage_start_takes()'),
    ('trigger', 'public.job_stage.job_stage_step_pay', 'CREATE TRIGGER job_stage_step_pay BEFORE INSERT ON public.job_stage FOR EACH ROW EXECUTE FUNCTION job_stage_step_pay_snapshot()'),
    ('trigger', 'public.job_stage.job_stage_step_pay_done', 'CREATE TRIGGER job_stage_step_pay_done AFTER UPDATE OF done_at ON public.job_stage FOR EACH ROW WHEN (((old.done_at IS NULL) AND (new.done_at IS NOT NULL) AND new.step_pay)) EXECUTE FUNCTION on_job_stage_done_pay()'),
    ('trigger', 'public.job_stage.job_stage_step_pay_recheck', 'CREATE TRIGGER job_stage_step_pay_recheck BEFORE UPDATE OF started_by, done_by, done_at, work_item_ids, stage_key ON public.job_stage FOR EACH ROW EXECUTE FUNCTION job_stage_step_pay_recheck()'),
    ('trigger', 'public.job_stage_person.job_stage_person_ends_request', 'CREATE TRIGGER job_stage_person_ends_request AFTER INSERT ON public.job_stage_person FOR EACH ROW EXECUTE FUNCTION job_stage_person_ends_request()'),
    ('trigger', 'public.job_stage_person.job_stage_person_one_doer', 'CREATE TRIGGER job_stage_person_one_doer BEFORE INSERT ON public.job_stage_person FOR EACH ROW EXECUTE FUNCTION job_stage_person_one_doer()'),
    ('trigger', 'public.job_stage_person.job_stage_person_step_pay', 'CREATE TRIGGER job_stage_person_step_pay AFTER INSERT OR DELETE OR UPDATE ON public.job_stage_person FOR EACH ROW EXECUTE FUNCTION job_stage_person_step_pay()'),
    ('trigger', 'public.jobs.audit_job_change', 'CREATE TRIGGER audit_job_change AFTER INSERT OR UPDATE ON public.jobs FOR EACH ROW EXECUTE FUNCTION audit_job_change()'),
    ('trigger', 'public.jobs.client_job_notices', 'CREATE TRIGGER client_job_notices AFTER UPDATE OF status, delivery_status ON public.jobs FOR EACH ROW EXECUTE FUNCTION client_job_notices()'),
    ('trigger', 'public.jobs.guard_job_option_doers', 'CREATE TRIGGER guard_job_option_doers BEFORE INSERT OR UPDATE OF work_items, clinic_id ON public.jobs FOR EACH ROW EXECUTE FUNCTION guard_job_option_doers()'),
    ('trigger', 'public.jobs.guard_job_order_doctor', 'CREATE TRIGGER guard_job_order_doctor BEFORE INSERT OR UPDATE OF order_doctor, clinic_id ON public.jobs FOR EACH ROW EXECUTE FUNCTION guard_job_order_doctor()'),
    ('trigger', 'public.jobs.guard_job_orderer', 'CREATE TRIGGER guard_job_orderer BEFORE INSERT OR UPDATE OF ordered_by ON public.jobs FOR EACH ROW EXECUTE FUNCTION guard_job_orderer()'),
    ('trigger', 'public.jobs.guard_job_template', 'CREATE TRIGGER guard_job_template BEFORE UPDATE OF template_id ON public.jobs FOR EACH ROW EXECUTE FUNCTION guard_job_template()'),
    ('trigger', 'public.jobs.guard_partner_visible_job_text', 'CREATE TRIGGER guard_partner_visible_job_text BEFORE UPDATE ON public.jobs FOR EACH ROW EXECUTE FUNCTION guard_partner_visible_job_text()'),
    ('trigger', 'public.jobs.guard_stage_change', 'CREATE TRIGGER guard_stage_change BEFORE UPDATE OF status ON public.jobs FOR EACH ROW EXECUTE FUNCTION guard_stage_change()'),
    ('trigger', 'public.jobs.job_dates_step_pay', 'CREATE TRIGGER job_dates_step_pay AFTER UPDATE OF status, valmis_kuupaev, valmis_aeg, kuupaev ON public.jobs FOR EACH ROW EXECUTE FUNCTION job_dates_step_pay()'),
    ('trigger', 'public.jobs.job_stage_notify', 'CREATE TRIGGER job_stage_notify AFTER UPDATE OF status ON public.jobs FOR EACH ROW EXECUTE FUNCTION on_job_stage_notify()'),
    ('trigger', 'public.jobs.job_stage_progress', 'CREATE TRIGGER job_stage_progress AFTER UPDATE OF status ON public.jobs FOR EACH ROW EXECUTE FUNCTION on_job_stage_progress()'),
    ('trigger', 'public.jobs.job_stages_from_template', 'CREATE TRIGGER job_stages_from_template AFTER INSERT ON public.jobs FOR EACH ROW EXECUTE FUNCTION on_job_created_stages()'),
    ('trigger', 'public.jobs.job_team_notify', 'CREATE TRIGGER job_team_notify AFTER INSERT OR UPDATE OF status, revisions, assigned_to, designed_by, work_items ON public.jobs FOR EACH ROW EXECUTE FUNCTION on_job_team_notify()'),
    ('trigger', 'public.jobs.jobs_auto_invoice', 'CREATE TRIGGER jobs_auto_invoice AFTER UPDATE OF received_at, fitted_at ON public.jobs FOR EACH ROW EXECUTE FUNCTION jobs_auto_invoice()'),
    ('trigger', 'public.jobs.jobs_claim_reference', 'CREATE TRIGGER jobs_claim_reference BEFORE INSERT ON public.jobs FOR EACH ROW EXECUTE FUNCTION jobs_claim_reference()'),
    ('trigger', 'public.jobs.jobs_delivery_guard', 'CREATE TRIGGER jobs_delivery_guard BEFORE INSERT OR UPDATE ON public.jobs FOR EACH ROW EXECUTE FUNCTION jobs_delivery_guard()'),
    ('trigger', 'public.jobs.jobs_revision_step_pay', 'CREATE TRIGGER jobs_revision_step_pay AFTER UPDATE OF revisions ON public.jobs FOR EACH ROW WHEN ((old.revisions IS DISTINCT FROM new.revisions)) EXECUTE FUNCTION on_job_revisions_step_pay()'),
    ('trigger', 'public.jobs.jobs_shift_step_dues', 'CREATE TRIGGER jobs_shift_step_dues AFTER UPDATE OF valmis_aeg ON public.jobs FOR EACH ROW EXECUTE FUNCTION jobs_shift_step_dues()'),
    ('trigger', 'public.jobs.jobs_updated_at', 'CREATE TRIGGER jobs_updated_at BEFORE UPDATE ON public.jobs FOR EACH ROW EXECUTE FUNCTION set_updated_at()'),
    ('trigger', 'public.jobs.notify_job_option_doers', 'CREATE TRIGGER notify_job_option_doers AFTER INSERT OR UPDATE OF work_items ON public.jobs FOR EACH ROW EXECUTE FUNCTION notify_job_option_doers()'),
    ('trigger', 'public.jobs.set_job_code', 'CREATE TRIGGER set_job_code BEFORE INSERT OR UPDATE OF job_code, clinic_id ON public.jobs FOR EACH ROW EXECUTE FUNCTION set_job_code()'),
    ('trigger', 'public.jobs.soft_delete_job', 'CREATE TRIGGER soft_delete_job BEFORE DELETE ON public.jobs FOR EACH ROW EXECUTE FUNCTION soft_delete_job()'),
    ('trigger', 'public.jobs.stamp_step_completion', 'CREATE TRIGGER stamp_step_completion BEFORE UPDATE OF status ON public.jobs FOR EACH ROW EXECUTE FUNCTION stamp_step_completion()'),
    ('trigger', 'public.messages.guard_partner_visible_message', 'CREATE TRIGGER guard_partner_visible_message BEFORE INSERT OR UPDATE OF body ON public.messages FOR EACH ROW EXECUTE FUNCTION guard_partner_visible_message()'),
    ('trigger', 'public.messages.question_notify', 'CREATE TRIGGER question_notify AFTER INSERT ON public.messages FOR EACH ROW EXECUTE FUNCTION on_question_notify()'),
    ('trigger', 'public.messages.stamp_message_org', 'CREATE TRIGGER stamp_message_org BEFORE INSERT ON public.messages FOR EACH ROW EXECUTE FUNCTION stamp_message_org()'),
    ('trigger', 'public.messages.stamp_message_stage', 'CREATE TRIGGER stamp_message_stage BEFORE INSERT OR UPDATE OF job_stage_id, stage_key, mentions, kind, handover_from, handover_from_key ON public.messages FOR EACH ROW EXECUTE FUNCTION stamp_message_stage()'),
    ('trigger', 'public.network_client.network_client_customer_contact', 'CREATE TRIGGER network_client_customer_contact AFTER INSERT OR UPDATE OF state, customer_id, email, billing_email ON public.network_client FOR EACH ROW EXECUTE FUNCTION network_client_customer_contact()'),
    ('trigger', 'public.network_client.network_client_customer_country', 'CREATE TRIGGER network_client_customer_country AFTER INSERT OR UPDATE OF customer_id, country ON public.network_client FOR EACH ROW EXECUTE FUNCTION network_client_customer_country()'),
    ('trigger', 'public.network_client.network_client_relink_jobs', 'CREATE TRIGGER network_client_relink_jobs AFTER UPDATE OF customer_id ON public.network_client FOR EACH ROW EXECUTE FUNCTION network_client_relink_jobs()'),
    ('trigger', 'public.network_client.network_client_state_notices', 'CREATE TRIGGER network_client_state_notices AFTER UPDATE OF state ON public.network_client FOR EACH ROW EXECUTE FUNCTION network_client_state_notices()'),
    ('trigger', 'public.patient_consents.patient_consents_guard', 'CREATE TRIGGER patient_consents_guard BEFORE INSERT OR DELETE OR UPDATE ON public.patient_consents FOR EACH ROW EXECUTE FUNCTION patient_consents_guard()'),
    ('trigger', 'public.patient_health.audit_patient_health', 'CREATE TRIGGER audit_patient_health AFTER INSERT OR UPDATE ON public.patient_health FOR EACH ROW EXECUTE FUNCTION audit_patient_health()'),
    ('trigger', 'public.patient_health.patient_health_guard', 'CREATE TRIGGER patient_health_guard BEFORE INSERT OR UPDATE ON public.patient_health FOR EACH ROW EXECUTE FUNCTION patient_health_guard()'),
    ('trigger', 'public.patient_teeth.audit_patient_tooth', 'CREATE TRIGGER audit_patient_tooth AFTER INSERT OR DELETE OR UPDATE ON public.patient_teeth FOR EACH ROW EXECUTE FUNCTION audit_patient_tooth()'),
    ('trigger', 'public.patients.audit_patient_change', 'CREATE TRIGGER audit_patient_change AFTER INSERT OR DELETE OR UPDATE ON public.patients FOR EACH ROW EXECUTE FUNCTION audit_patient_change()'),
    ('trigger', 'public.patients.patients_health_route', 'CREATE TRIGGER patients_health_route BEFORE INSERT OR UPDATE ON public.patients FOR EACH ROW EXECUTE FUNCTION patients_health_route()'),
    ('trigger', 'public.patients.patients_preferred_doctor_check', 'CREATE TRIGGER patients_preferred_doctor_check BEFORE INSERT OR UPDATE ON public.patients FOR EACH ROW EXECUTE FUNCTION patients_preferred_doctor_check()'),
    ('trigger', 'public.profiles.audit_role_change', 'CREATE TRIGGER audit_role_change AFTER UPDATE OF role, org_role ON public.profiles FOR EACH ROW EXECUTE FUNCTION audit_role_change()'),
    ('trigger', 'public.profiles.guard_profile_change', 'CREATE TRIGGER guard_profile_change BEFORE INSERT OR UPDATE ON public.profiles FOR EACH ROW EXECUTE FUNCTION guard_profile_change()'),
    ('trigger', 'public.step_rate.step_rate_audit', 'CREATE TRIGGER step_rate_audit AFTER INSERT OR DELETE OR UPDATE ON public.step_rate FOR EACH ROW EXECUTE FUNCTION audit_step_rate()'),
    ('trigger', 'public.step_rate.step_rate_step_pay', 'CREATE TRIGGER step_rate_step_pay AFTER INSERT OR DELETE OR UPDATE ON public.step_rate FOR EACH ROW EXECUTE FUNCTION step_rate_step_pay()'),
    ('trigger', 'public.stock_item.guard_partner_visible_stock_text', 'CREATE TRIGGER guard_partner_visible_stock_text BEFORE INSERT OR UPDATE ON public.stock_item FOR EACH ROW EXECUTE FUNCTION guard_partner_visible_stock_text()'),
    ('trigger', 'public.stock_movement.stock_movement_append_only', 'CREATE TRIGGER stock_movement_append_only BEFORE DELETE OR UPDATE ON public.stock_movement FOR EACH ROW EXECUTE FUNCTION stock_movement_append_only()'),
    ('trigger', 'public.tooth_history.tooth_history_guard', 'CREATE TRIGGER tooth_history_guard BEFORE INSERT OR DELETE OR UPDATE ON public.tooth_history FOR EACH ROW EXECUTE FUNCTION tooth_history_guard()'),
    ('trigger', 'public.treatment_plan_items.treatment_plan_items_guard', 'CREATE TRIGGER treatment_plan_items_guard BEFORE INSERT OR DELETE OR UPDATE ON public.treatment_plan_items FOR EACH ROW EXECUTE FUNCTION treatment_plan_items_guard()'),
    ('trigger', 'public.treatment_plan_options.treatment_plan_options_discount_check', 'CREATE TRIGGER treatment_plan_options_discount_check AFTER INSERT OR UPDATE ON public.treatment_plan_options FOR EACH ROW EXECUTE FUNCTION treatment_plan_options_discount_check()'),
    ('trigger', 'public.treatment_plan_options.treatment_plan_options_guard', 'CREATE TRIGGER treatment_plan_options_guard BEFORE INSERT OR DELETE OR UPDATE ON public.treatment_plan_options FOR EACH ROW EXECUTE FUNCTION treatment_plan_options_guard()'),
    ('trigger', 'public.treatment_plan_payments.treatment_plan_payments_guard', 'CREATE TRIGGER treatment_plan_payments_guard BEFORE INSERT OR DELETE OR UPDATE ON public.treatment_plan_payments FOR EACH ROW EXECUTE FUNCTION treatment_plan_payments_guard()'),
    ('trigger', 'public.treatment_plan_snapshots.treatment_plan_snapshots_guard', 'CREATE TRIGGER treatment_plan_snapshots_guard BEFORE INSERT OR DELETE OR UPDATE ON public.treatment_plan_snapshots FOR EACH ROW EXECUTE FUNCTION treatment_plan_snapshots_guard()'),
    ('trigger', 'public.treatment_plan_steps.treatment_plan_steps_guard', 'CREATE TRIGGER treatment_plan_steps_guard BEFORE INSERT OR DELETE OR UPDATE ON public.treatment_plan_steps FOR EACH ROW EXECUTE FUNCTION treatment_plan_steps_guard()'),
    ('trigger', 'public.treatment_plan_visits.treatment_plan_visits_guard', 'CREATE TRIGGER treatment_plan_visits_guard BEFORE INSERT OR DELETE OR UPDATE ON public.treatment_plan_visits FOR EACH ROW EXECUTE FUNCTION treatment_plan_visits_guard()'),
    ('trigger', 'public.treatment_plans.treatment_plans_guard', 'CREATE TRIGGER treatment_plans_guard BEFORE INSERT OR UPDATE ON public.treatment_plans FOR EACH ROW EXECUTE FUNCTION treatment_plans_guard()'),
    ('trigger', 'public.wivo_instance.wivo_instance_guard', 'CREATE TRIGGER wivo_instance_guard BEFORE DELETE OR UPDATE ON public.wivo_instance FOR EACH ROW EXECUTE FUNCTION wivo_instance_guard()'),
    ('trigger', 'public.wivo_instance.wivo_instance_no_truncate', 'CREATE TRIGGER wivo_instance_no_truncate BEFORE TRUNCATE ON public.wivo_instance FOR EACH STATEMENT EXECUTE FUNCTION wivo_no_truncate()'),
    ('trigger', 'public.wivo_owner_claim.wivo_owner_claim_guard', 'CREATE TRIGGER wivo_owner_claim_guard BEFORE UPDATE ON public.wivo_owner_claim FOR EACH ROW EXECUTE FUNCTION wivo_owner_claim_guard()'),
    ('trigger', 'public.wivo_schema_migration.wivo_schema_migration_append_only', 'CREATE TRIGGER wivo_schema_migration_append_only BEFORE DELETE OR UPDATE ON public.wivo_schema_migration FOR EACH ROW EXECUTE FUNCTION wivo_append_only()'),
    ('trigger', 'public.wivo_schema_migration.wivo_schema_migration_no_truncate', 'CREATE TRIGGER wivo_schema_migration_no_truncate BEFORE TRUNCATE ON public.wivo_schema_migration FOR EACH STATEMENT EXECUTE FUNCTION wivo_no_truncate()'),
    ('trigger', 'public.wivo_trust.wivo_trust_append_only', 'CREATE TRIGGER wivo_trust_append_only BEFORE DELETE OR UPDATE ON public.wivo_trust FOR EACH ROW EXECUTE FUNCTION wivo_append_only()'),
    ('trigger', 'public.wivo_trust.wivo_trust_no_truncate', 'CREATE TRIGGER wivo_trust_no_truncate BEFORE TRUNCATE ON public.wivo_trust FOR EACH STATEMENT EXECUTE FUNCTION wivo_no_truncate()'),
    ('trigger', 'public.wivo_update_check.wivo_update_check_append_only', 'CREATE TRIGGER wivo_update_check_append_only BEFORE DELETE OR UPDATE ON public.wivo_update_check FOR EACH ROW EXECUTE FUNCTION wivo_append_only()'),
    ('trigger', 'public.wivo_update_check.wivo_update_check_no_truncate', 'CREATE TRIGGER wivo_update_check_no_truncate BEFORE TRUNCATE ON public.wivo_update_check FOR EACH STATEMENT EXECUTE FUNCTION wivo_no_truncate()'),
    ('trigger', 'public.wivo_update_check.wivo_update_check_order', 'CREATE TRIGGER wivo_update_check_order BEFORE INSERT ON public.wivo_update_check FOR EACH ROW EXECUTE FUNCTION wivo_update_check_order()'),
    ('trigger', 'public.wivo_update_install.wivo_update_install_append_only', 'CREATE TRIGGER wivo_update_install_append_only BEFORE DELETE OR UPDATE ON public.wivo_update_install FOR EACH ROW EXECUTE FUNCTION wivo_append_only()'),
    ('trigger', 'public.wivo_update_install.wivo_update_install_no_truncate', 'CREATE TRIGGER wivo_update_install_no_truncate BEFORE TRUNCATE ON public.wivo_update_install FOR EACH STATEMENT EXECUTE FUNCTION wivo_no_truncate()'),
    ('trigger', 'public.worker_payout_lines.payout_line_old_rule_pay', 'CREATE TRIGGER payout_line_old_rule_pay AFTER INSERT ON public.worker_payout_lines FOR EACH ROW EXECUTE FUNCTION payout_line_old_rule_pay()'),
    ('trigger', 'public.worker_permissions.audit_permissions_deleted', 'CREATE TRIGGER audit_permissions_deleted AFTER DELETE ON public.worker_permissions REFERENCING OLD TABLE AS old_rows FOR EACH STATEMENT EXECUTE FUNCTION audit_permissions_deleted()'),
    ('trigger', 'public.worker_permissions.audit_permissions_inserted', 'CREATE TRIGGER audit_permissions_inserted AFTER INSERT ON public.worker_permissions REFERENCING NEW TABLE AS new_rows FOR EACH STATEMENT EXECUTE FUNCTION audit_permissions_inserted()'),
    ('trigger', 'public.worker_permissions.audit_permissions_updated', 'CREATE TRIGGER audit_permissions_updated AFTER UPDATE ON public.worker_permissions REFERENCING OLD TABLE AS old_rows NEW TABLE AS new_rows FOR EACH STATEMENT EXECUTE FUNCTION audit_permissions_updated()'),
    ('trigger', 'public.worker_permissions.replace_stale_grant', 'CREATE TRIGGER replace_stale_grant BEFORE INSERT ON public.worker_permissions FOR EACH ROW EXECUTE FUNCTION replace_stale_grant()')
),
actual as (select * from (
select 'trigger'::text as kind, n.nspname || '.' || c.relname || '.' || t.tgname as key, pg_get_triggerdef(t.oid) as def
  from pg_trigger t
  join pg_class c on c.oid = t.tgrelid join pg_namespace n on n.oid = c.relnamespace
  join pg_proc p on p.oid = t.tgfoid join pg_namespace pn on pn.oid = p.pronamespace
 where not t.tgisinternal and pn.nspname = 'public'
union all
select 'index', 'public.' || ic.relname, pg_get_indexdef(i.indexrelid)
  from pg_index i
  join pg_class ic on ic.oid = i.indexrelid
  join pg_class tc on tc.oid = i.indrelid join pg_namespace n on n.oid = tc.relnamespace
 where n.nspname = 'public'
   and not exists (select 1 from pg_constraint k where k.conindid = i.indexrelid and k.contype in ('p', 'u', 'x'))
union all
select 'constraint', 'public.' || tc.relname || '.' || k.conname, pg_get_constraintdef(k.oid)
  from pg_constraint k
  join pg_class tc on tc.oid = k.conrelid join pg_namespace n on n.oid = tc.relnamespace
 where n.nspname = 'public' and k.contype in ('p', 'u', 'c', 'f', 'x')
union all
select 'not null', 'public.' || tc.relname || '.' || a.attname, 'not null'
  from pg_attribute a
  join pg_class tc on tc.oid = a.attrelid join pg_namespace n on n.oid = tc.relnamespace
 where n.nspname = 'public' and tc.relkind in ('r', 'p') and a.attnum > 0 and not a.attisdropped and a.attnotnull
union all
select 'default', 'public.' || tc.relname || '.' || a.attname, pg_get_expr(d.adbin, d.adrelid)
  from pg_attrdef d
  join pg_attribute a on a.attrelid = d.adrelid and a.attnum = d.adnum
  join pg_class tc on tc.oid = d.adrelid join pg_namespace n on n.oid = tc.relnamespace
 where n.nspname = 'public'
union all
select 'identity', 'public.' || tc.relname || '.' || a.attname, case a.attidentity when 'a' then 'always' else 'by default' end
  from pg_attribute a
  join pg_class tc on tc.oid = a.attrelid join pg_namespace n on n.oid = tc.relnamespace
 where n.nspname = 'public' and a.attidentity <> '' and not a.attisdropped
union all
select 'sequence owner', 'public.' || s.relname, tc.relname || '.' || a.attname
  from pg_class s
  join pg_namespace n on n.oid = s.relnamespace
  join pg_depend d on d.objid = s.oid and d.classid = 'pg_class'::regclass and d.refclassid = 'pg_class'::regclass and d.deptype in ('a', 'i')
  join pg_class tc on tc.oid = d.refobjid
  join pg_attribute a on a.attrelid = tc.oid and a.attnum = d.refobjsubid
 where s.relkind = 'S' and n.nspname = 'public'
union all
select 'view', 'public.' || c.relname, coalesce(array_to_string(c.reloptions, ','), '') || ' ' || pg_get_viewdef(c.oid)
  from pg_class c join pg_namespace n on n.oid = c.relnamespace
 where c.relkind in ('v', 'm') and n.nspname = 'public'
union all
select 'row security', 'public.' || c.relname,
       case when c.relforcerowsecurity then 'on, forced' when c.relrowsecurity then 'on' else 'off' end
  from pg_class c join pg_namespace n on n.oid = c.relnamespace
 where n.nspname = 'public' and c.relkind in ('r', 'p')
union all
select 'policy', p.schemaname || '.' || p.tablename || '.' || p.policyname,
       p.permissive || ' ' || p.cmd || ' to ' || array_to_string(p.roles, ',')
         || ' using (' || coalesce(p.qual, '') || ') check (' || coalesce(p.with_check, '') || ')'
  from pg_policies p
 where p.schemaname in ('public', 'storage')
union all
select 'function', 'public.' || p.proname || '(' || pg_get_function_identity_arguments(p.oid) || ')',
       case when p.prosecdef then 'security definer' else 'security invoker' end
         || ', ' || case p.provolatile when 'i' then 'immutable' when 's' then 'stable' else 'volatile' end
         || coalesce(', ' || array_to_string(p.proconfig, ', '), '')
         || ', body md5 ' || md5(replace(coalesce(p.prosrc, ''), chr(13) || chr(10), chr(10)))
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
 where n.nspname = 'public' and p.prokind in ('f', 'p')
   and not exists (select 1 from pg_depend d where d.classid = 'pg_proc'::regclass and d.objid = p.oid and d.deptype = 'e')
union all
select 'grant', g.target || ' to ' || g.grantee, string_agg(g.privilege, ',' order by g.privilege)
  from (
    select 'public.' || c.relname as target, coalesce(r.rolname, 'PUBLIC') as grantee, x.privilege_type as privilege
      from pg_class c join pg_namespace n on n.oid = c.relnamespace
      cross join lateral aclexplode(coalesce(c.relacl, acldefault('r', c.relowner))) x
      left join pg_roles r on r.oid = x.grantee
     where n.nspname = 'public' and c.relkind in ('r', 'p', 'v', 'm', 'S')
    union all
    select 'public.' || c.relname || '.' || a.attname, coalesce(r.rolname, 'PUBLIC'), x.privilege_type
      from pg_attribute a join pg_class c on c.oid = a.attrelid join pg_namespace n on n.oid = c.relnamespace
      cross join lateral aclexplode(a.attacl) x
      left join pg_roles r on r.oid = x.grantee
     where n.nspname = 'public' and a.attnum > 0 and not a.attisdropped and a.attacl is not null
    union all
    select 'public.' || p.proname || '(' || pg_get_function_identity_arguments(p.oid) || ')', coalesce(r.rolname, 'PUBLIC'), x.privilege_type
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace
      cross join lateral aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) x
      left join pg_roles r on r.oid = x.grantee
     where n.nspname = 'public' and p.prokind in ('f', 'p')
       and not exists (select 1 from pg_depend d where d.classid = 'pg_proc'::regclass and d.objid = p.oid and d.deptype = 'e')
  ) g
 where g.grantee in ('anon', 'authenticated', 'service_role', 'PUBLIC')
 group by g.target, g.grantee
union all
select 'realtime', pt.schemaname || '.' || pt.tablename, 'in publication supabase_realtime'
  from pg_publication_tables pt
 where pt.pubname = 'supabase_realtime'
) catalog where kind in ('trigger')),
norm as (
  select coalesce(e.kind, a.kind) as kind, coalesce(e.key, a.key) as key,
         e.def as expected, a.def as actual
    from expected e full join actual a on a.kind = e.kind and a.key = e.key
)
select kind, key,
       case when actual is null then 'missing' when expected is null then 'extra' else 'differs' end as status,
       expected, actual
  from norm
 where actual is null or expected is null
    or regexp_replace(lower(actual), '\s+', ' ', 'g') <> regexp_replace(lower(expected), '\s+', ' ', 'g')
 order by 3, 1, 2;
