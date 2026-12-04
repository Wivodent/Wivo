-- ============================================================================
-- 199_plan_discount_override.sql
--
-- Test finding T1 (Kevin, 2026-12-04): the package discount of a treatment
-- plan's option is capped by the clinic's "Most a doctor may give"
-- (clinic_settings.pricing planDiscountMaxPct, 10 % when not set). The cap
-- was the app's only; the database now holds it too:
--
-- 1. treatment_plan_options.discount_reason: the short reason an owner or
--    an admin gave for going above the cap (3 to 200 characters).
-- 2. A check after each insert or update of an option: a discount above the
--    cap is refused unless the person saving is the clinic's owner or an
--    admin (is_org_admin()) AND a reason is given. Allowed, it is audited
--    as plan_discount_over (option, label, pct, max, reason). A row a plan
--    function writes (wivo.plan_fn: a new version copying its options) is
--    not checked again: the discount was allowed when it was given. An
--    update that does not raise the discount or change the reason (a title
--    changed) is not checked again either.
-- 3. audit_log: the action plan_discount_over.
--
-- No new table. New functions: lock_anon_functions(). ASCII only.
-- Tests: sql/test/planDiscountOverride.test.ts. Read-only check:
-- sql/maintenance/check-plan-discount-override.sql.
-- ============================================================================

set lock_timeout = '10s';

-- -- 3. The action --------------------------------------------------------------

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
                    'pay_rate', 'plan_schedule', 'pin_unlock', 'plan_discount_over'));

-- -- 1. The reason ----------------------------------------------------------------

alter table public.treatment_plan_options add column if not exists discount_reason text;
alter table public.treatment_plan_options drop constraint if exists treatment_plan_options_discount_reason_len;
alter table public.treatment_plan_options add constraint treatment_plan_options_discount_reason_len
  check (discount_reason is null or char_length(btrim(discount_reason)) between 3 and 200);

-- -- 2. The check -----------------------------------------------------------------

/** The clinic's "Most a doctor may give", %: pricing planDiscountMaxPct, else 10. */
create or replace function public.treatment_plan_discount_max(p_org uuid)
returns numeric
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    (select case when (s.pricing->>'planDiscountMaxPct') ~ '^[0-9]+(\.[0-9]+)?$'
                 then least((s.pricing->>'planDiscountMaxPct')::numeric, 100) end
       from public.clinic_settings s where s.clinic_id = p_org),
    10)
$$;
revoke execute on function public.treatment_plan_discount_max(uuid) from public, anon, authenticated;

create or replace function public.treatment_plan_options_discount_check()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_max numeric;
begin
  if coalesce(current_setting('wivo.plan_fn', true), '') = 'on' then return null; end if;
  if coalesce(new.discount_pct, 0) <= 0 then return null; end if;
  if tg_op = 'UPDATE'
     and coalesce(new.discount_pct, 0) <= coalesce(old.discount_pct, 0)
     and new.discount_reason is not distinct from old.discount_reason then
    return null;
  end if;
  v_max := public.treatment_plan_discount_max(new.org_id);
  if new.discount_pct <= v_max then return null; end if;
  if not public.is_org_admin() then
    raise exception 'The package discount is at most % %%', v_max using errcode = '42501', hint = 'discount_over_max';
  end if;
  if new.discount_reason is null or char_length(btrim(new.discount_reason)) < 3 then
    raise exception 'Give a short reason for a discount above % %%', v_max using errcode = '22023', hint = 'discount_reason_required';
  end if;
  perform public.audit(new.org_id, 'plan_discount_over', 'treatment_plan:' || new.plan_id::text,
    jsonb_build_object('option', new.id, 'label', new.label, 'pct', new.discount_pct, 'max', v_max,
                       'reason', btrim(new.discount_reason)));
  return null;
end;
$$;
revoke execute on function public.treatment_plan_options_discount_check() from public, anon, authenticated;

drop trigger if exists treatment_plan_options_discount_check on public.treatment_plan_options;
create trigger treatment_plan_options_discount_check after insert or update on public.treatment_plan_options
  for each row execute function public.treatment_plan_options_discount_check();

select public.lock_anon_functions();
