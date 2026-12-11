-- ============================================================================
-- Wivo - migration 213: open steps; workers take a step themselves
-- Run AFTER sql/212. Then, as a SEPARATE query:  notify pgrst, 'reload schema';
-- ============================================================================
--
-- Kevin, 2026-12-11 (2.5.0, B3): workers take steps themselves. Assigning
-- stays possible but is never required.
--
-- WHAT CHANGES
--   A step with no doer is open. Who may take it: its possible people
--   (sql/212), else everyone in the clinic who may work on jobs (jobs.write).
--   The final Done step is never taken (it pays nobody).
--   free_job_steps()            the open steps I may take, with my pay for
--       each (my own rate, else the clinic's, times the units), and for whoever
--       may edit a job's steps the requests waiting for an answer.
--   take_job_step(step)         I become the step's only doer. The step row is
--       locked: when two take at once the first wins and the second gets
--       "This step is already taken" (WV005). When the clinic asks for the
--       owner's OK, it is a request instead (the first request wins too).
--   give_back_job_step(step)    my step back to open, until I have started it;
--       or my request withdrawn.
--   answer_step_take(step, ok)  the owner (whoever may edit the job's steps)
--       answers a request: yes makes the person the doer.
--   set_step_take_needs_ok(on)  the clinic's setting: taking is instant (the
--       default) or needs the owner's OK. clinic_settings.step_take_needs_ok.
--   job_stage.take_requested_by / take_requested_at: the request waiting.
--   notify_flow_turn (sql/159)  when a step is done, the next steps that are
--       open tell who may take them that they are free (step_free).
--   Three notification kinds (step_free, step_take_request, step_take_answer):
--       the bell only, no e-mail or push (pending_notification_emails and
--       pending_pushes, sql/130, leave them out).
--   Whoever is put on a step (taken, assigned) ends a request waiting on it.
--
-- Owners keep assigning (set_job_node_people, sql/159). Starting and marking
-- done are unchanged: a step's doer, else as before.
--
-- New columns on job_stage (its RLS covers them; written only by these
-- functions) and on clinic_settings (read by every member, as its other
-- columns). Tests: sql/test/openSteps.test.ts.
-- ASCII only (sql/168).
-- ============================================================================

set lock_timeout = '10s';

-- -- 1. The setting and the request ------------------------------------------

alter table public.clinic_settings
  add column if not exists step_take_needs_ok boolean not null default false;
grant select (step_take_needs_ok) on public.clinic_settings to authenticated;

alter table public.job_stage
  add column if not exists take_requested_by uuid references public.profiles(id) on delete set null;
alter table public.job_stage
  add column if not exists take_requested_at timestamptz;

alter table public.notification drop constraint if exists notification_kind_valid;
alter table public.notification add constraint notification_kind_valid
  check (kind in ('job_shared', 'stage_handover', 'question', 'files_added', 'stage_reached', 'assigned',
                  'mfa_removed', 'mfa_reset', 'update_installed', 'update_failed', 'update_stale',
                  'stage_progress', 'stage_assigned', 'mail_quota', 'option_assigned',
                  'client_order', 'client_request', 'client_message', 'client_review',
                  'job_adjust', 'client_fit',
                  'delivery_problem', 'problem_resolved', 'received_reminder',
                  'invoice_ready', 'client_price',
                  'mention', 'step_message', 'step_handover',
                  'step_overdue', 'plan_job',
                  'step_free', 'step_take_request', 'step_take_answer'));

-- -- 2. Who may take a step --------------------------------------------------

/**
 * May this person take this step: open (no doer, not done or skipped, not the
 * final Done step, which pays nobody), and one of its possible people, else
 * jobs.write.
 */
create or replace function public.step_may_take(p_stage uuid, p_profile uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
      from public.job_stage s
      join public.jobs j on j.id = s.job_id
      join public.profiles p on p.id = p_profile
     where s.id = p_stage and j.deleted_at is null
       and p.clinic_id = j.clinic_id and p.role in ('owner', 'worker')
       and s.done_at is null and s.skipped_at is null
       and s.stage_key is distinct from (select o[array_length(o, 1)] from (select public.stage_order(j.clinic_id) as o) z)
       and not exists (select 1 from public.job_stage_person x where x.job_stage_id = s.id)
       and case when s.possible_people is not null then p_profile = any(s.possible_people)
                else public.profile_has_perm(p_profile, 'jobs.write') end)
$$;
revoke execute on function public.step_may_take(uuid, uuid) from public, anon, authenticated;

/** Who hears that an open step is free: its possible people, else the clinic's workers with jobs.write; nobody for the final Done step. */
create or replace function public.step_free_audience(p_stage uuid)
returns uuid[]
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(array_agg(p.id order by p.id), '{}')
    from public.job_stage s
    join public.profiles p on p.clinic_id = s.org_id
   where s.id = p_stage
     and s.stage_key is distinct from (select o[array_length(o, 1)] from (select public.stage_order(s.org_id) as o) z)
     and case when s.possible_people is not null
              then p.id = any(s.possible_people) and p.role in ('owner', 'worker')
              else p.role = 'worker' and public.profile_has_perm(p.id, 'jobs.write') end
$$;
revoke execute on function public.step_free_audience(uuid) from public, anon, authenticated;

-- -- 3. Free steps -----------------------------------------------------------

/**
 * The open steps I may take, now first, then by the job's due date: the job's
 * code (never the patient), the step's items and teeth, whether it is its
 * turn, and my pay for it (only where the step pays by step: my own rate,
 * else the clinic's, times the units, times my rush on a rush job). For
 * whoever may edit a job's steps also the requests waiting for an answer.
 */
create or replace function public.free_job_steps()
returns table (stage_id uuid, job_id uuid, job_code text, stage_key text, stage_position int,
               item_ids text[], teeth int, ready boolean,
               pay_unit text, pay_qty numeric, my_pay numeric,
               requested_by uuid, requested_at timestamptz, to_answer boolean)
language sql
stable
security definer
set search_path = public
as $$
  select s.id, s.job_id, j.job_code, s.stage_key, s.position, s.work_item_ids,
         (select coalesce(sum(public.tooth_count(it ->> 'hambad')), 0)::int
            from public.job_items(s.job_id) it
           where s.work_item_ids is null or coalesce(it ->> 'id', '') = any(s.work_item_ids)),
         public.job_node_is_now(s.id),
         a.unit, a.qty,
         case when a.amount is not null then round(a.amount * case when coalesce(j.kiirtoo, false)
           then coalesce((select pr.kiirtoo_kordaja from public.profiles pr where pr.id = auth.uid()), 1) else 1 end, 2) end,
         s.take_requested_by, s.take_requested_at,
         s.take_requested_by is not null and s.take_requested_by is distinct from auth.uid()
           and public.may_edit_job_stages(s.job_id)
    from public.job_stage s
    join public.jobs j on j.id = s.job_id
    left join lateral (select x.unit, x.qty, x.amount from public.step_pay_amount(s.id, auth.uid()) x
                        where s.step_pay and not public.job_old_rule_pay(s.job_id)) a on true
   where auth.uid() is not null
     and s.org_id = public.my_org_id() and j.clinic_id = public.my_org_id()
     and j.deleted_at is null and s.done_at is null and s.skipped_at is null
     and j.status is distinct from (select o[array_length(o, 1)] from (select public.stage_order(j.clinic_id) as o) z)
     and not exists (select 1 from public.job_stage_person x where x.job_stage_id = s.id)
     and ((public.step_may_take(s.id, auth.uid())
           and (s.take_requested_by is null or s.take_requested_by = auth.uid()))
          or (s.take_requested_by is not null and public.may_edit_job_stages(s.job_id)))
   order by public.job_node_is_now(s.id) desc, j.valmis_aeg nulls last, j.job_code, s.position
$$;
revoke execute on function public.free_job_steps() from public, anon;
grant execute on function public.free_job_steps() to authenticated;

-- -- 4. Take, give back, answer ----------------------------------------------

/**
 * Take an open step: 'taken' (I am its only doer) or 'requested' (the clinic
 * asks for the owner's OK). The step row is locked first, so of two at once
 * the first wins; the second gets "This step is already taken" (WV005).
 */
create or replace function public.take_job_step(p_stage uuid)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  s     public.job_stage;
  j     public.jobs;
  v_me  uuid := auth.uid();
  p     uuid;
begin
  if v_me is null then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  select * into s from public.job_stage where id = p_stage for update;
  if s.id is null then
    raise exception 'Job not found' using errcode = '42501';
  end if;
  select * into j from public.jobs where id = s.job_id;
  if j.id is null or j.clinic_id is distinct from public.my_org_id() or j.deleted_at is not null then
    raise exception 'Job not found' using errcode = '42501';
  end if;
  if exists (select 1 from public.job_stage_person x where x.job_stage_id = s.id) then
    if v_me = any(public.job_node_people(s.id)) then
      return 'taken';
    end if;
    raise exception 'This step is already taken' using errcode = 'WV005';
  end if;
  if not public.step_may_take(s.id, v_me) then
    raise exception 'Not allowed' using errcode = '42501';
  end if;

  if coalesce((select cs.step_take_needs_ok from public.clinic_settings cs where cs.clinic_id = j.clinic_id), false)
     and not public.may_edit_job_stages(j.id) then
    if s.take_requested_by = v_me then
      return 'requested';
    end if;
    if s.take_requested_by is not null then
      raise exception 'This step is already taken' using errcode = 'WV005';
    end if;
    update public.job_stage set take_requested_by = v_me, take_requested_at = now() where id = s.id;
    for p in select o.id from public.profiles o where o.clinic_id = j.clinic_id and o.role = 'owner' loop
      perform public.notify_member(j.clinic_id, p, j.id, 'step_take_request',
        jsonb_build_object('stage_key', s.stage_key, 'stage', s.id, 'by', v_me));
    end loop;
    perform public.audit(j.clinic_id, 'stage_edit', 'job:' || j.id,
      jsonb_build_object('stage', s.stage_key, 'node', s.id, 'change', 'take_requested'));
    return 'requested';
  end if;

  insert into public.job_stage_person (job_stage_id, profile_id, org_id, added_by)
  values (s.id, v_me, j.clinic_id, v_me);
  perform public.audit(j.clinic_id, 'stage_edit', 'job:' || j.id,
    jsonb_build_object('stage', s.stage_key, 'node', s.id, 'change', 'taken'));
  return 'taken';
end;
$$;
revoke execute on function public.take_job_step(uuid) from public, anon;
grant execute on function public.take_job_step(uuid) to authenticated;

/** My step back to open, until I have started it; or my request withdrawn. */
create or replace function public.give_back_job_step(p_stage uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  s     public.job_stage;
  v_me  uuid := auth.uid();
begin
  select * into s from public.job_stage where id = p_stage for update;
  if s.id is null or v_me is null or s.org_id is distinct from public.my_org_id() then
    raise exception 'Job not found' using errcode = '42501';
  end if;
  if s.take_requested_by = v_me then
    update public.job_stage set take_requested_by = null, take_requested_at = null where id = s.id;
    perform public.audit(s.org_id, 'stage_edit', 'job:' || s.job_id,
      jsonb_build_object('stage', s.stage_key, 'node', s.id, 'change', 'take_withdrawn'));
    return;
  end if;
  if not (v_me = any(public.job_node_people(s.id))) then
    raise exception 'This stage is not yours' using errcode = '42501';
  end if;
  if s.started_at is not null or s.done_at is not null then
    raise exception 'A step already started cannot be given back' using errcode = '22023';
  end if;
  delete from public.job_stage_person where job_stage_id = s.id and profile_id = v_me;
  perform public.audit(s.org_id, 'stage_edit', 'job:' || s.job_id,
    jsonb_build_object('stage', s.stage_key, 'node', s.id, 'change', 'given_back'));
end;
$$;
revoke execute on function public.give_back_job_step(uuid) from public, anon;
grant execute on function public.give_back_job_step(uuid) to authenticated;

/** The owner (whoever may edit the job's steps) answers a request: yes makes the person the doer. */
create or replace function public.answer_step_take(p_stage uuid, p_ok boolean)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  s     public.job_stage;
  v_by  uuid;
begin
  select * into s from public.job_stage where id = p_stage for update;
  if s.id is null or not public.may_edit_job_stages(s.job_id) then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  v_by := s.take_requested_by;
  if v_by is null then
    raise exception 'Nobody asks to take this step' using errcode = '22023';
  end if;
  update public.job_stage set take_requested_by = null, take_requested_at = null where id = s.id;
  if coalesce(p_ok, false) then
    if exists (select 1 from public.job_stage_person x where x.job_stage_id = s.id) then
      raise exception 'This step is already taken' using errcode = 'WV005';
    end if;
    insert into public.job_stage_person (job_stage_id, profile_id, org_id, added_by)
    values (s.id, v_by, s.org_id, auth.uid());
  end if;
  perform public.notify_member(s.org_id, v_by, s.job_id, 'step_take_answer',
    jsonb_build_object('stage_key', s.stage_key, 'stage', s.id, 'ok', coalesce(p_ok, false)));
  perform public.audit(s.org_id, 'stage_edit', 'job:' || s.job_id,
    jsonb_build_object('stage', s.stage_key, 'node', s.id,
                       'change', case when coalesce(p_ok, false) then 'take_approved' else 'take_declined' end));
end;
$$;
revoke execute on function public.answer_step_take(uuid, boolean) from public, anon;
grant execute on function public.answer_step_take(uuid, boolean) to authenticated;

/** The clinic's setting: taking a step needs the owner's OK (on) or is instant (off, the default). */
create or replace function public.set_step_take_needs_ok(p_on boolean)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if public.my_org_id() is null or not (public.my_role() = 'owner' or public.is_org_admin()) then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  insert into public.clinic_settings (clinic_id, step_take_needs_ok)
  values (public.my_org_id(), coalesce(p_on, false))
  on conflict (clinic_id) do update set step_take_needs_ok = excluded.step_take_needs_ok;
  perform public.audit(public.my_org_id(), 'edit', 'clinic_settings',
    jsonb_build_object('step_take_needs_ok', coalesce(p_on, false)));
end;
$$;
revoke execute on function public.set_step_take_needs_ok(boolean) from public, anon;
grant execute on function public.set_step_take_needs_ok(boolean) to authenticated;

/** Whoever is put on a step (taken, approved, assigned) ends a request waiting on it. */
create or replace function public.job_stage_person_ends_request()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.job_stage set take_requested_by = null, take_requested_at = null
   where id = new.job_stage_id and take_requested_by is not null;
  return new;
end;
$$;
revoke execute on function public.job_stage_person_ends_request() from public, anon, authenticated;

drop trigger if exists job_stage_person_ends_request on public.job_stage_person;
create trigger job_stage_person_ends_request after insert on public.job_stage_person
  for each row execute function public.job_stage_person_ends_request();

-- -- 5. "It is free": the next open steps (sql/159's notify_flow_turn) -------

/**
 * sql/159, and an open step (nobody on it) tells who may take it that it is
 * free (step_free); they count as told, so the job's technician is not told
 * instead.
 */
create or replace function public.notify_flow_turn(p_job uuid, p_from uuid, p_nodes uuid[])
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  j        public.jobs;
  f        public.job_stage;
  n        public.job_stage;
  v_prev   uuid[] := '{}';
  v_turn   uuid[] := '{}';
  v_des    uuid[];
  v_to     text;
  v_detail jsonb;
  p        uuid;
begin
  select * into j from public.jobs where id = p_job;
  if j.id is null or j.deleted_at is not null or j.clinic_id is null then
    return;
  end if;
  if p_from is not null then
    select * into f from public.job_stage where id = p_from;
    v_prev := public.job_node_people(p_from);
  end if;

  for n in select * from public.job_stage
            where id = any(coalesce(p_nodes, '{}')) and job_id = p_job and skipped_at is null
            order by position, id loop
    v_to := coalesce(v_to, n.stage_key);
    foreach p in array public.job_node_people(n.id) loop
      continue when p = any(v_turn);
      v_turn := v_turn || p;
      continue when p = any(v_prev);
      perform public.notify_member(j.clinic_id, p, p_job, 'stage_reached',
        jsonb_strip_nulls(jsonb_build_object('from', f.stage_key, 'to', n.stage_key)) || '{"role": "stage"}');
    end loop;
    -- An open step (sql/213): nobody on it yet. Who may take it hears that it is free.
    if coalesce(cardinality(public.job_node_people(n.id)), 0) = 0 then
      foreach p in array public.step_free_audience(n.id) loop
        continue when p = any(v_turn);
        v_turn := v_turn || p;
        perform public.notify_member(j.clinic_id, p, p_job, 'step_free',
          jsonb_strip_nulls(jsonb_build_object('stage_key', n.stage_key, 'stage', n.id, 'from', f.stage_key)));
      end loop;
    end if;
  end loop;

  if v_to is not null and cardinality(v_turn) = 0 then
    v_des := public.job_designers(j.designed_by, j.work_items);
    if j.assigned_to is not null or cardinality(v_des) > 0 then
      perform public.notify_stage_reached(j.clinic_id, p_job, j.assigned_to, v_des, f.stage_key, v_to, null);
    else
      for p in select o.id from public.profiles o where o.clinic_id = j.clinic_id and o.role = 'owner' loop
        if not (p = any(v_prev)) then
          perform public.notify_member(j.clinic_id, p, p_job, 'stage_reached',
            jsonb_strip_nulls(jsonb_build_object('from', f.stage_key, 'to', v_to)) || '{"role": "owner"}');
        end if;
      end loop;
    end if;
  end if;

  -- The others on the job's steps who asked for every step: bell and e-mail.
  v_detail := jsonb_strip_nulls(jsonb_build_object('from', f.stage_key, 'to', coalesce(v_to, j.status)));
  for p in
    select distinct jp.profile_id
      from public.job_stage s join public.job_stage_person jp on jp.job_stage_id = s.id
      join public.profiles pr on pr.id = jp.profile_id and pr.notify_every_stage
     where s.job_id = p_job and s.skipped_at is null and not (jp.profile_id = any(v_turn))
  loop
    continue when exists (select 1 from public.notification x
                           where x.user_id = p and x.job_id = p_job and x.kind = 'stage_reached' and x.created_at = now());
    perform public.notify_member(j.clinic_id, p, p_job, 'stage_progress', v_detail);
  end loop;
end;
$$;
revoke execute on function public.notify_flow_turn(uuid, uuid, uuid[]) from public, anon, authenticated;

-- -- 6. The three new kinds: the bell only (sql/130) -------------------------

/** sql/130, without the open-step notices (step_free, step_take_request, step_take_answer). */
create or replace function public.pending_notification_emails(p_limit int default 200)
returns table (id uuid, email text, job_id uuid, job_code text, kind text, language text, created_at timestamptz)
language sql
stable
security definer
set search_path = public
as $$
  select n.id, u.email, n.job_id, n.job_code, n.kind,
         coalesce(p.language, c.default_language, 'en'), n.created_at
    from public.notification n
    join public.profiles p on p.id = n.user_id
    join auth.users u on u.id = n.user_id
    join public.clinics c on c.id = n.org_id
   where n.emailed_at is null and n.read_at is null
     and n.kind not in ('stage_assigned', 'mail_quota', 'option_assigned',
                        'step_free', 'step_take_request', 'step_take_answer')
     and case when n.kind = 'stage_progress' then p.notify_every_stage else p.notify_email end
     and u.email is not null and not public.is_standin_email(u.email)
     and n.created_at > now() - interval '1 day'
   order by n.created_at
   limit p_limit
$$;
revoke execute on function public.pending_notification_emails(int) from public, anon, authenticated;

/** sql/130, without the open-step notices either. */
create or replace function public.pending_pushes(p_limit int default 500)
returns table (notification_id uuid, subscription_id uuid, endpoint text, p256dh text, auth text,
               kind text, language text, unread int)
language sql
stable
security definer
set search_path = public
as $$
  select n.id, s.id, s.endpoint, s.p256dh, s.auth,
         n.kind,
         coalesce(p.language, c.default_language, 'en'),
         (select count(*)::int from public.notification u where u.user_id = n.user_id and u.read_at is null)
    from public.notification n
    join public.push_subscription s on s.user_id = n.user_id
    join public.profiles p on p.id = n.user_id and p.notify_push
    left join public.clinics c on c.id = n.org_id
   where n.pushed_at is null and n.read_at is null and n.created_at > now() - interval '1 hour'
     and n.kind not in ('stage_progress', 'stage_assigned', 'option_assigned',
                        'step_free', 'step_take_request', 'step_take_answer')
   order by n.created_at, n.id
   limit p_limit
$$;
revoke execute on function public.pending_pushes(int) from public, anon, authenticated;

select public.lock_anon_functions();

-- --- Verify (read only): sql/maintenance/check-open-steps.sql ---------------
-- Afterwards, in SQL Editor on its own: notify pgrst, 'reload schema';
