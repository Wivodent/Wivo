-- ============================================================================
-- Wivo — migration 164: Mark done counts once
-- Run AFTER sql/163. Then, as a SEPARATE query:  notify pgrst, 'reload schema';
-- ============================================================================
--
-- Test copy, 2026-12-01 (job TF-FO-261201-001): Mark done on a combined step
-- needed two clicks, and repeated clicks must change nothing.
--
-- mark_job_node_done_handover read "was the step already done?" BEFORE it took
-- any lock. Two calls for the same step at once (a double click, or a retry
-- after a slow answer) both read "not done"; the second then waited in
-- mark_job_node_done, found the step done and returned, and still posted the
-- handover note and its notices a second time. It now locks the job and the
-- step first, in the order mark_job_node_done takes them, and reads the done
-- mark after the lock: the second call posts nothing.
--
-- Unchanged: mark_job_node_done itself (it locks first and returns a step
-- already done as it is), and step pay (job_step_pay_once: one line per step,
-- person and round; a second mark adds none). The app sends one call per
-- click and retries a call that timed out or lost its connection once, which
-- this makes safe.
--
-- Tests: sql/test/stepThreads.test.ts (Mark done twice). No read-only check:
-- no data changes.
-- ============================================================================

set lock_timeout = '10s';

/** sql/161, every rule kept; the job and the step locked before the done mark is read (header). */
create or replace function public.mark_job_node_done_handover(
  p_stage uuid,
  p_note text default null,
  p_file uuid default null,
  p_mentions uuid[] default '{}'
) returns public.job_stage
language plpgsql
security definer
set search_path = public
as $$
declare
  s          public.job_stage;
  r          public.job_stage;
  n          public.job_stage;
  v_was_done boolean;
  v_org      uuid;
  v_mentions uuid[];
  v_next     uuid[];
  v_body     text;
  v_msg      uuid;
  v_first    uuid;
  v_first_at uuid;
  v_told     uuid[] := '{}';
  v_tell     jsonb := '[]'::jsonb;
  t          jsonb;
begin
  select * into s from public.job_stage where id = p_stage;
  if s.id is null or not public.can_read_own_job(s.job_id) then
    raise exception 'Job not found' using errcode = '42501';
  end if;
  -- The job, then its step, locked first (the order mark_job_node_done takes
  -- them): a second call for the same step waits here and then sees it done,
  -- so it posts no second handover (164, header).
  perform 1 from public.jobs where id = s.job_id for update;
  select * into s from public.job_stage where id = p_stage for update;
  v_was_done := s.done_at is not null;
  v_org := s.org_id;
  if p_file is not null and not exists (
    select 1 from public.job_file f where f.id = p_file and f.job_id = s.job_id and f.deleted_at is null) then
    raise exception 'That file is not on this job' using errcode = '22023';
  end if;
  v_mentions := public.checked_mentions(s.job_id, p_mentions);

  r := public.mark_job_node_done(p_stage);

  if v_was_done or (coalesce(btrim(p_note), '') = '' and p_file is null) then
    return r;
  end if;
  v_body := coalesce(nullif(btrim(p_note), ''), '📎');
  v_next := public.job_node_neighbours(p_stage, true, true);
  if cardinality(v_next) = 0 then
    v_next := array[p_stage];
  end if;

  for n in select * from public.job_stage where id = any(v_next) order by position, id loop
    insert into public.messages (channel_id, author_id, body, is_question, file_id, job_stage_id, stage_key,
                                 mentions, kind, handover_from, handover_from_key)
    values (public.job_channel(s.job_id), auth.uid(), v_body, false, p_file, n.id, n.stage_key,
            v_mentions, 'handover', p_stage, s.stage_key)
    returning id into v_msg;
    if v_first is null then
      v_first := v_msg;
      v_first_at := n.id;
    end if;
    if n.id <> p_stage then
      v_tell := v_tell || jsonb_build_object('message', v_msg, 'stage', n.id, 'to', n.stage_key);
    end if;
  end loop;

  if p_file is not null then
    update public.job_file set job_stage_id = p_stage where id = p_file and job_stage_id is null;
  end if;

  v_told := public.notify_members_once(v_org, s.job_id, public.job_openers(s.job_id, v_mentions), 'mention',
    jsonb_build_object('message', v_first, 'stage', v_first_at,
                       'stage_key', (select stage_key from public.job_stage where id = v_first_at)), v_told);
  for t in select e from jsonb_array_elements(v_tell) e loop
    v_told := public.notify_members_once(v_org, s.job_id,
      public.job_openers(s.job_id, public.job_node_people((t ->> 'stage')::uuid)), 'step_handover',
      jsonb_build_object('message', t ->> 'message', 'from_key', s.stage_key, 'to_key', t ->> 'to', 'stage', t ->> 'stage'),
      v_told);
  end loop;
  return r;
end;
$$;
revoke execute on function public.mark_job_node_done_handover(uuid, text, uuid, uuid[]) from public, anon;
grant execute on function public.mark_job_node_done_handover(uuid, text, uuid, uuid[]) to authenticated;

select public.lock_anon_functions();
