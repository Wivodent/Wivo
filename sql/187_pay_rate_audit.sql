-- ============================================================================
-- Wivo - migration 187: every pay rate added, changed or removed is in the
-- audit log
-- Run this ON ITS OWN, in a separate query, AFTER 186.
-- Then, as a SEPARATE query:  notify pgrst, 'reload schema';
-- ============================================================================
--
-- Kevin, 2026-12-03. Payroll -> Pay rates: an own rate (one person's step
-- rate) added one at a time, in bulk (2.4.2: several people x steps x work
-- types) or copied from one person to others left no audit entry; neither did
-- a cell of the clinic's own table. Now the DATABASE writes one, so no app
-- build, old or new, and no other way of saving can leave it out:
--
-- 1. The audit action 'pay_rate'.
-- 2. A trigger on step_rate (sql/155), after every insert, update and delete
--    by a signed-in person: one entry per rule.
--      object  'user:<id>' for one person's own rate (audit_log_names, sql/115,
--              stores their name with it); 'pay_rates' for the clinic's table.
--      detail  change: add | edit | remove; rate (its id); stage (the step
--              key); work_type (null: all work types); unit and amount (as
--              saved, or as they were for a removal); for an edit, changes:
--              each changed field old -> new (amount, unit, stage,
--              work_type, person). An update that changes none of them
--              (updated_at only) writes nothing.
--    Not written: a cascade (a deleted account or clinic takes its rates
--    with it; that deletion has its own entry), and nothing done with nobody
--    signed in (the SQL Editor), the same rules as sql/114.
-- 3. A batch, optional. The app (2.4.3 on) sends the header
--      x-wivo-batch: bulk:<uuid>             a bulk add
--      x-wivo-batch: copy:<uuid>:<person>    "Copy rules to...", from whom
--    with each rule of one bulk add or copy, and the entry gets
--      batch: { kind, id, from, from_name }
--    so the audit log screen shows "Added 6 rules (bulk)" or "Copied 4 rules
--    from Anna to Mari" as one row that opens. Only a label: anything else in
--    the header is ignored, and a 'from' who is not in the clinic is left
--    out. A build that sends no header (2.4.2 and older) is logged rule by
--    rule just the same, without the batch.
-- 4. Who reads the amounts: the audit log is read by organisation owners
--    and admins (sql/070, 105), but pay only by whoever manages payroll
--    (can_manage_payroll: the owner, or payroll.manage). So
--      - audit_search and audit_entries (older builds) give a 'pay_rate'
--        entry to an admin without payroll WITHOUT its amounts (no amount,
--        unit, nor amount/unit in changes; amount_hidden: true): who changed
--        which step for whom stays visible, what it pays does not;
--      - the table itself (audit_log_select) shows 'pay_rate' rows only to
--        someone who manages payroll.
--
-- No new table, no change to step_rate's columns. Tests:
-- sql/test/payRateAudit.test.ts. Read-only check after applying:
-- sql/maintenance/check-pay-rate-audit.sql.
-- ============================================================================

set lock_timeout = '10s';

-- -- 1. The action ------------------------------------------------------------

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
                    'pay_rate'));

-- -- 2. The batch a save says it belongs to ------------------------------------

/**
 * The x-wivo-batch header of this request, read as a label: { kind, id }
 * and, for a copy, { from, from_name } when that person is in the clinic.
 * null when there is none or it is not one of the two forms.
 */
create or replace function public.pay_rate_batch(p_org uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_raw  text;
  m      text[];
  v_from uuid;
  v      jsonb;
begin
  begin
    v_raw := nullif(btrim(nullif(current_setting('request.headers', true), '')::json ->> 'x-wivo-batch'), '');
  exception when others then
    return null;
  end;
  if v_raw is null or length(v_raw) > 120 then
    return null;
  end if;
  m := regexp_match(lower(v_raw),
    '^(bulk|copy):([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})(?::([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}))?$');
  if m is null then
    return null;
  end if;
  v := jsonb_build_object('kind', m[1], 'id', m[2]);
  if m[1] = 'copy' and m[3] is not null then
    v_from := m[3]::uuid;
    if exists (select 1 from public.profiles where id = v_from and clinic_id = p_org) then
      v := v || jsonb_build_object('from', v_from, 'from_name', public.audit_person_name(v_from));
    end if;
  end if;
  return v;
end;
$$;

-- -- 3. The trigger ------------------------------------------------------------

/** One audit entry per rate added, changed or removed by a signed-in person. */
create or replace function public.audit_step_rate()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row     public.step_rate;
  v_change  text;
  v_changes jsonb := '{}'::jsonb;
  v_detail  jsonb;
  v_batch   jsonb;
begin
  -- Only what a signed-in person does.
  if auth.uid() is null or pg_trigger_depth() > 1 then
    return null;
  end if;

  if tg_op = 'INSERT' then
    v_row := new;
    v_change := 'add';
  elsif tg_op = 'DELETE' then
    v_row := old;
    v_change := 'remove';
    -- Never a cascade: a deleted account or clinic takes its rates with it
    -- (the deletion has its own entry). A foreign key's cascade fires this
    -- trigger at the depth of the statement that deleted the account, so it
    -- is told by what is gone, as sql/114 tells a deleted patient's teeth.
    if not exists (select 1 from public.clinics where id = old.org_id)
       or (old.profile_id is not null and not exists (select 1 from public.profiles where id = old.profile_id)) then
      return null;
    end if;
  else
    v_row := new;
    v_change := 'edit';
    if new.amount is distinct from old.amount then
      v_changes := v_changes || jsonb_build_object('amount', jsonb_build_object('old', old.amount, 'new', new.amount));
    end if;
    if new.unit is distinct from old.unit then
      v_changes := v_changes || jsonb_build_object('unit', jsonb_build_object('old', old.unit, 'new', new.unit));
    end if;
    if new.stage_key is distinct from old.stage_key then
      v_changes := v_changes || jsonb_build_object('stage', jsonb_build_object('old', old.stage_key, 'new', new.stage_key));
    end if;
    if new.work_type is distinct from old.work_type then
      v_changes := v_changes || jsonb_build_object('work_type', jsonb_build_object('old', old.work_type, 'new', new.work_type));
    end if;
    if new.profile_id is distinct from old.profile_id then
      v_changes := v_changes || jsonb_build_object('person', jsonb_build_object('old', old.profile_id, 'new', new.profile_id));
    end if;
    if v_changes = '{}'::jsonb then
      return null;
    end if;
  end if;

  v_detail := jsonb_build_object(
    'change', v_change, 'rate', v_row.id, 'stage', v_row.stage_key, 'work_type', v_row.work_type,
    'unit', v_row.unit, 'amount', v_row.amount);
  if v_changes <> '{}'::jsonb then
    v_detail := v_detail || jsonb_build_object('changes', v_changes);
  end if;
  v_batch := public.pay_rate_batch(v_row.org_id);
  if v_batch is not null then
    v_detail := v_detail || jsonb_build_object('batch', v_batch);
  end if;

  perform public.audit(v_row.org_id, 'pay_rate',
    case when v_row.profile_id is null then 'pay_rates' else 'user:' || v_row.profile_id::text end,
    v_detail);
  return null;
end;
$$;

drop trigger if exists step_rate_audit on public.step_rate;
create trigger step_rate_audit after insert or update or delete on public.step_rate
  for each row execute function public.audit_step_rate();

-- -- 4. Who reads the amounts --------------------------------------------------

/**
 * An entry's detail as this reader may see it: a 'pay_rate' entry without
 * its amounts for someone who does not manage payroll. Everything else as
 * stored.
 */
create or replace function public.audit_detail_for_reader(p_action text, p_detail jsonb)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select case
    when p_action = 'pay_rate' and not coalesce(public.can_manage_payroll(), false) then
      (coalesce(p_detail, '{}'::jsonb) - 'amount' - 'unit' - 'changes')
      || case when p_detail ? 'changes'
              then jsonb_build_object('changes', (p_detail -> 'changes') - 'amount' - 'unit')
              else '{}'::jsonb end
      || jsonb_build_object('amount_hidden', true)
    else p_detail
  end
$$;

-- The table: 'pay_rate' rows only for someone who manages payroll.
drop policy if exists "audit_log_select" on public.audit_log;
create policy "audit_log_select" on public.audit_log
  for select using (org_id = public.my_org_id() and public.is_org_admin()
                    and (action <> 'pay_rate' or public.can_manage_payroll()));

/** sql/115's search, the detail as this reader may see it. Nothing else changed. */
create or replace function public.audit_search(
  p_user        uuid        default null,
  p_action      text        default null,
  p_job_code    text        default null,
  p_from        timestamptz default null,
  p_to          timestamptz default null,
  p_before_at   timestamptz default null,
  p_before_id   bigint      default null,
  p_limit       int         default 50
) returns table (id bigint, at timestamptz, user_name text, action text, object text, job_code text, detail jsonb, user_id uuid)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_org  uuid := public.my_org_id();
  v_code text := nullif(public.job_code_key(p_job_code), '');
begin
  if not public.has_mfa() then
    raise exception 'Sign in with your second factor first' using errcode = '42501', hint = 'mfa_required';
  end if;
  if v_org is null or not public.is_org_admin() then
    raise exception 'Only an organisation admin can read the audit log' using errcode = '42501';
  end if;
  return query
    select a.id, a.at, coalesce(a.actor_name, p.full_name), a.action, a.object,
           case when a.object like 'job:%' then (select j.job_code from public.jobs j where j.id::text = substr(a.object, 5)) end,
           public.audit_detail_for_reader(a.action, a.detail), a.user_id
      from public.audit_log a
      left join public.profiles p on p.id = a.user_id
     where a.org_id = v_org
       and (p_user is null or a.user_id = p_user)
       and (p_action is null or a.action = p_action
            or (p_action = 'stage_move' and a.action = 'edit'
                and (a.detail @? '$.changes.status' or a.detail @? '$.remakes[*].changes.status')))
       and (p_from is null or a.at >= p_from)
       and (p_to is null or a.at < p_to)
       and (p_before_at is null or (a.at, a.id) < (p_before_at, coalesce(p_before_id, 9223372036854775807)))
       and (v_code is null or a.object in (
             select 'job:' || j.id from public.jobs j
              where position(v_code in public.job_code_key(j.job_code)) > 0))
     order by a.at desc, a.id desc
     limit least(greatest(coalesce(p_limit, 50), 1), 1000);
end;
$$;

/** sql/078 / 115, for older app builds: the detail as this reader may see it. */
create or replace function public.audit_entries(
  p_limit int default 200,
  p_action text default null,
  p_before timestamptz default null
) returns table (id bigint, at timestamptz, user_name text, action text, object text, job_code text, detail jsonb)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not public.is_org_admin() then
    raise exception 'Only an organisation admin can read the audit log' using errcode = '42501';
  end if;
  return query
    select a.id, a.at, coalesce(a.actor_name, p.full_name), a.action, a.object,
           case when a.object like 'job:%' then (select j.job_code from public.jobs j where j.id::text = substr(a.object, 5)) end,
           public.audit_detail_for_reader(a.action, a.detail)
      from public.audit_log a
      left join public.profiles p on p.id = a.user_id
     where a.org_id = public.my_org_id()
       and (p_action is null or a.action = p_action)
       and (p_before is null or a.at < p_before)
     order by a.at desc, a.id desc
     limit least(greatest(coalesce(p_limit, 200), 1), 1000);
end;
$$;

-- -- Who may run what ----------------------------------------------------------

revoke execute on function public.pay_rate_batch(uuid) from public, anon, authenticated;
revoke execute on function public.audit_step_rate() from public, anon, authenticated;
revoke execute on function public.audit_detail_for_reader(text, jsonb) from public, anon, authenticated;
-- audit_search and audit_entries: create or replace keeps who may run them.

select public.lock_anon_functions();

-- -- After running (read only) ---------------------------------------------------
-- sql/maintenance/check-pay-rate-audit.sql
