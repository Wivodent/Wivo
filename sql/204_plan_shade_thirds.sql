-- ============================================================================
-- 204: a plan item's incisal and cervical shades (Kevin, 2026-12-04; S1).
--
-- The builder's shade field has offered Incisal and Cervical beside the base
-- shade (as Add Job does), but only the base was kept. Now both are kept on
-- the item: treatment_plan_items.shade_incisal and shade_cervical, each a
-- shade as the doctor typed it (at most 12 characters; null: none). The smile
-- illustration draws the incisal third and the cervical third in them, and
-- the job made from the plan takes them with the base shade.
--
-- Like the base shade: the clinic's own detail of the work, read by the
-- clinic only. Not in the snapshot the patient is shown
-- (present_treatment_plan lists its columns), nor the patient's copy.
--
-- A new version carries them: new_treatment_plan_version is sql/203's, with
-- the two columns added to the item copy and nothing else changed.
--
-- Run on the test copy only, alone, after 203; then
-- `notify pgrst, 'reload schema';` and
-- sql/maintenance/check-plan-shade-thirds.sql.
-- ============================================================================

alter table public.treatment_plan_items
  add column if not exists shade_incisal text
    check (shade_incisal is null or char_length(shade_incisal) between 1 and 12),
  add column if not exists shade_cervical text
    check (shade_cervical is null or char_length(shade_cervical) between 1 and 12);

comment on column public.treatment_plan_items.shade_incisal is 'The incisal shade as the doctor typed it (sql/204). Null: none.';
comment on column public.treatment_plan_items.shade_cervical is 'The cervical shade as the doctor typed it (sql/204). Null: none.';


-- -- A new version carries them (sql/203's function, the two columns added) -----

create or replace function public.new_treatment_plan_version(p_plan uuid)
returns uuid
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  v_plan  public.treatment_plans;
  v_new   uuid;
  v_id    uuid;
  v_mo    jsonb := '{}'::jsonb;
  v_mi    jsonb := '{}'::jsonb;
  v_mv    jsonb := '{}'::jsonb;
  r       record;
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
    raise exception 'Only an accepted plan gets a new version' using errcode = '22023', hint = 'not_accepted';
  end if;
  select id into v_new from public.treatment_plans
   where previous_id = p_plan and status in ('draft', 'presented') order by created_at desc limit 1;
  if v_new is not null then return v_new; end if;

  perform set_config('wivo.plan_fn', 'on', true);
  insert into public.treatment_plans (org_id, patient_id, version, previous_id, status, title, doctor_id, language,
                                      pay_mode, deposit, deposit_invoice_id, note, created_by)
  values (v_plan.org_id, v_plan.patient_id, v_plan.version + 1, p_plan, 'draft', v_plan.title, v_plan.doctor_id, v_plan.language,
          v_plan.pay_mode, v_plan.deposit, v_plan.deposit_invoice_id, v_plan.note, auth.uid())
  returning id into v_new;

  for r in select * from public.treatment_plan_options where plan_id = p_plan order by sort, label loop
    v_id := gen_random_uuid();
    v_mo := v_mo || jsonb_build_object(r.id::text, v_id);
    insert into public.treatment_plan_options (id, org_id, plan_id, label, title, subtitle, doctor_recommends,
                                               discount_pct, discount_amount, sort)
    values (v_id, v_plan.org_id, v_new, r.label, r.title, r.subtitle, r.doctor_recommends, r.discount_pct, r.discount_amount, r.sort);
  end loop;
  for r in select * from public.treatment_plan_items where plan_id = p_plan order by sort, created_at loop
    v_id := gen_random_uuid();
    v_mi := v_mi || jsonb_build_object(r.id::text, v_id);
    insert into public.treatment_plan_items (id, org_id, plan_id, option_id, service_id, names, teeth, arch, material_key,
                                             material_names, made_by, partner_org, lab_days, extra_days, shade, shade_later,
                                             unit_price, qty, price_override, case_item, lab_note, lab_cost, shade_incisal, shade_cervical, sort)
    values (v_id, v_plan.org_id, v_new, (v_mo->>r.option_id::text)::uuid, r.service_id, r.names, r.teeth, r.arch, r.material_key,
            r.material_names, r.made_by, r.partner_org, r.lab_days, r.extra_days, r.shade, r.shade_later,
            r.unit_price, r.qty, r.price_override, r.case_item, r.lab_note, r.lab_cost, r.shade_incisal, r.shade_cervical, r.sort);
  end loop;
  for r in select * from public.treatment_plan_visits where plan_id = p_plan order by day, seq loop
    v_id := gen_random_uuid();
    v_mv := v_mv || jsonb_build_object(r.id::text, v_id);
    insert into public.treatment_plan_visits (id, org_id, plan_id, option_id, seq, kind, day, start, chair_min, wait_note, visit_id,
                                              visit_type)
    values (v_id, v_plan.org_id, v_new, (v_mo->>r.option_id::text)::uuid, r.seq, r.kind, r.day, r.start, r.chair_min, r.wait_note, r.visit_id,
            r.visit_type);
  end loop;
  insert into public.treatment_plan_steps (org_id, plan_id, item_id, step_no, title, kind, chair_min, wait_days, wait_lab,
                                           plan_visit_id, bills, job_id, pay_pct, wait_unit, wait_n)
  select v_plan.org_id, v_new, (v_mi->>s.item_id::text)::uuid, s.step_no, s.title, s.kind, s.chair_min, s.wait_days, s.wait_lab,
         (v_mv->>s.plan_visit_id::text)::uuid, s.bills, s.job_id, s.pay_pct, s.wait_unit, s.wait_n
    from public.treatment_plan_steps s where s.plan_id = p_plan;

  if v_plan.chosen_option_id is not null then
    update public.treatment_plans set chosen_option_id = (v_mo->>v_plan.chosen_option_id::text)::uuid where id = v_new;
  end if;
  perform set_config('wivo.plan_fn', '', true);

  perform public.audit(v_plan.org_id, 'plan_version', 'treatment_plan:' || v_new::text,
    jsonb_build_object('version', v_plan.version + 1, 'previous', p_plan));
  return v_new;
end;
$$;


revoke execute on function public.new_treatment_plan_version(uuid) from public, anon;
grant execute on function public.new_treatment_plan_version(uuid) to authenticated;

select public.ensure_mfa_policies();
select public.lock_anon_functions();
