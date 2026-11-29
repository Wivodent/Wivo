-- ============================================================================
-- READ ONLY. Are sql/155 and sql/156 all there, and what may each owner do?
-- Paste whole into the SQL Editor of the TEST COPY. It changes nothing.
-- Result 1: one row per thing that should exist; ok = false is missing.
-- Result 2: one row per owner (and per person with a payroll grant).
-- The SQL Editor shows only the last result: run the two statements one at a
-- time to see both.
-- ============================================================================

with expected(kind, what) as (values
  ('table', 'step_rate'), ('table', 'step_pay_setting'), ('table', 'job_step_pay'),
  ('column', 'job_stage.step_pay'), ('column', 'job_stage.work_item_ids'),
  ('function', 'job_items'), ('function', 'job_work_types'), ('function', 'tooth_count'),
  ('function', 'step_rate_for'), ('function', 'stage_has_clinic_rate'), ('function', 'job_stage_step_pay_snapshot'),
  ('function', 'step_pay_amount'), ('function', 'make_step_pay'), ('function', 'on_job_stage_done_pay'),
  ('function', 'mark_job_stage_done'), ('function', 'step_pay_frozen'), ('function', 'my_step_pay_lines'),
  ('function', 'step_pay_line_for_edit'), ('function', 'reassign_step_pay'), ('function', 'void_step_pay'),
  ('function', 'add_step_pay'), ('function', 'convert_work_type_to_step'), ('function', 'in_my_clinic'),
  ('trigger', 'job_stage_step_pay'), ('trigger', 'job_stage_step_pay_done'),
  ('policy', 'step_rate_select'), ('policy', 'step_rate_manage'),
  ('policy', 'step_pay_setting_select'), ('policy', 'step_pay_setting_manage'), ('policy', 'job_step_pay_select'),
  -- What the app calls or a policy runs: signed-in users must be allowed.
  ('may run', 'can_manage_payroll()'), ('may run', 'my_clinic_id()'), ('may run', 'in_my_clinic(uuid)'),
  ('may run', 'my_step_pay_lines()'), ('may run', 'mark_job_stage_done(uuid)')
)
select kind, what,
  case kind
    when 'table' then to_regclass('public.' || what) is not null
    when 'column' then exists (select 1 from information_schema.columns c
      where c.table_schema = 'public' and c.table_name = split_part(what, '.', 1) and c.column_name = split_part(what, '.', 2))
    when 'function' then exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'public' and p.proname = what)
    when 'trigger' then exists (select 1 from pg_trigger t where t.tgname = what and not t.tgisinternal)
    when 'policy' then exists (select 1 from pg_policies pl where pl.schemaname = 'public' and pl.policyname = what)
    when 'may run' then coalesce(has_function_privilege('authenticated', to_regprocedure('public.' || what), 'execute'), false)
  end as ok
from expected
order by ok, kind, what;

select
  c.name as clinic, p.full_name, p.role, p.org_role,
  (p.role = 'owner' or exists (select 1 from public.worker_permissions w
     where w.profile_id = p.id and w.clinic_id = p.clinic_id and w.permission = 'payroll.manage' and w.granted)) as may_write_step_rates,
  coalesce((select string_agg(w.permission || case when w.clinic_id = p.clinic_id then '' else ' (other clinic)' end, ', ' order by w.permission)
     from public.worker_permissions w where w.profile_id = p.id and w.granted), '') as granted_permissions
from public.profiles p
join public.clinics c on c.id = p.clinic_id
where p.role = 'owner'
   or exists (select 1 from public.worker_permissions w where w.profile_id = p.id and w.permission = 'payroll.manage' and w.granted)
order by c.name, p.role, p.full_name;
