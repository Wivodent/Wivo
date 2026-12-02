-- ============================================================================
-- Wivo - TEST COPY ONLY: three function bodies that sql/159 and sql/161
-- left garbled on the test copy (pasted as Windows-1252, not UTF-8)
-- ============================================================================
--
-- NOT a migration, and not for any clinic. Kevin runs it by hand, in the SQL
-- Editor of the test copy (jhqyvancrzykxhzwnost). Dentiks does not have this
-- fault; on Dentiks, on production or on a fresh build it changes nothing.
--
-- WHY (sql/checks/schema_check.sql on the test copy after 157-167, 2026-12-02)
--
--   Three functions "differ". Each one's body on the test copy is exactly
--   the migration's body with its UTF-8 bytes read as Windows-1252, the same
--   fault sql/168 fixed for sql/155 on Dentiks:
--
--   on_job_created_stages()  sql/159   md5 fdac2b86... instead of 8fdf3d26...
--   on_job_team_notify()     sql/159   md5 5b327978... instead of a903bead...
--       Only "section sign" characters in -- comments inside the body were
--       garbled. The code is identical: steps of a new job and the team's
--       notifications work as the migration says.
--   post_job_message(...)    sql/161   md5 4d397684... instead of 4e6911ba...
--       The garbled character is the paperclip a message gets as its text
--       when a file is sent with no words. On the test copy such a message
--       (Job page, conversation, whole job or a step) is stored, and shown,
--       as four odd characters (an eth, a Y with two dots, a quote mark and
--       a Z with a caron) instead of the paperclip. Who may
--       post, the step, the @mentions and who is told are unchanged.
--
--   (sql/160 and the 161 version of mark_job_node_done_handover were very
--   likely garbled too, but sql/161 and sql/164 replaced them since, and the
--   check finds them right.)
--
-- HOW: this file is ASCII only, so pasting cannot garble it. The two
-- characters are put back with chr(): the functions get, byte for byte, the
-- bodies sql/159 and sql/161 define (the statements below are theirs, with
-- the placeholders <<U+00A7>> = chr(167) and <<U+1F4CE>> = chr(128206)).
--
-- TWO PARTS. Run them one at a time, in order (select a part, then Run):
--   PART 1  changes the three functions, and only a function whose body is
--           exactly the garbled one above. If any of the three is neither the
--           garbled nor the right body, it stops and changes nothing. A body
--           already right is left alone. Ends with a read-only check: three
--           rows, every "ok" true.
--   PART 2  optional, changes data: messages posted while the garbled
--           post_job_message (or the garbled 160/161 handover) was in place
--           and stored the mojibake get the paperclip. Only that exact text.
--           Read-only count first, then the update, then the count again (0).
--
-- After PART 1: sql/checks/schema_check.sql on the test copy has no rows.
-- ============================================================================


-- ============================================================================
-- PART 1 - the three functions
-- ============================================================================

do $fix$
declare
  c_sect constant text := chr(167);
  c_clip constant text := chr(128206);
  r record;
  v_fix text[] := '{}';
begin
  for r in
    select x.sig, x.good, x.bad,
           md5(replace(coalesce(p.prosrc, ''), chr(13) || chr(10), chr(10))) as now
      from (values
        ('public.on_job_created_stages()', '8fdf3d2667153eaab1898bc5e572d4af', 'fdac2b867d2e9105172eb663341acc49'),
        ('public.on_job_team_notify()',    'a903bead0f6a98bef7d9c5718efbc2d9', '5b3279783c002071067c75a5e0788c09'),
        ('public.post_job_message(uuid,text,boolean,uuid,uuid,uuid[])',
                                           '4e6911baa17ea8f58fb9da1b56d4f42b', '4d397684e818dafc0d2486b8aa910861')
      ) x(sig, good, bad)
      left join pg_proc p on p.oid = to_regprocedure(x.sig)
  loop
    if r.now = r.bad then
      v_fix := v_fix || r.sig;
    elsif r.now is distinct from r.good then
      raise exception 'Not changed: % is neither the garbled nor the right version (md5 %). Nothing was changed.', r.sig, r.now;
    end if;
  end loop;

  if 'public.on_job_created_stages()' = any(v_fix) then
    execute replace($src$
create or replace function public.on_job_created_stages()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_template uuid;
  v_switches jsonb;
  v_flow     jsonb;
  v_archived timestamptz;
  v_stage    uuid;
  v_items    text[];
  r          record;
  v_told     uuid[];
  p          uuid;
  v_first    text;
begin
  if new.clinic_id is null or new.deleted_at is not null
     or exists (select 1 from public.job_stage where job_id = new.id) then
    return new;
  end if;
  v_template := coalesce(new.template_id, public.default_template(new.clinic_id));
  select archived_at into v_archived from public.workflow_template where id = v_template;
  if v_archived is not null then
    raise exception 'This template is archived' using errcode = '22023';
  end if;
  begin
    v_switches := nullif(current_setting('wivo.job_switches', true), '')::jsonb;
  exception when others then
    v_switches := null;
  end;
  begin
    v_flow := nullif(current_setting('wivo.job_flow', true), '')::jsonb;
  exception when others then
    v_flow := null;
  end;

  if v_flow is not null then
    -- The case flow (<<U+00A7>>13.4): the nodes as sent, each covering its items.
    v_items := array(select e ->> 'id'
                       from jsonb_array_elements(case when jsonb_typeof(new.work_items) = 'array'
                                                      then new.work_items else '[]'::jsonb end) e
                      where jsonb_typeof(e) = 'object' and coalesce(e ->> 'id', '') <> '');
    for r in select * from public.flow_nodes_parsed(new.clinic_id, v_items, v_flow) loop
      if r.n_items is null then
        raise exception 'A step covers at least one item' using errcode = '22023';
      end if;
      insert into public.job_stage (org_id, job_id, stage_key, position, task, work_item_ids, skipped_at)
      values (new.clinic_id, new.id, r.n_key, r.n_ord, public.template_stage_task(new.id, r.n_key),
              r.n_items, case when r.n_skipped then now() end)
      returning id into v_stage;
      insert into public.job_stage_person (job_stage_id, profile_id, org_id, added_by)
      select v_stage, x, new.clinic_id, auth.uid() from unnest(r.n_people) x;
    end loop;
  else
    for r in select * from public.job_stage_plan(new.clinic_id, v_template, new.impression_type, new.implant_count,
                                                 new.production_method, new.printed_model,
                                                 coalesce(v_switches, '{}'::jsonb), new.ordered_by) loop
      insert into public.job_stage (org_id, job_id, stage_key, position, task)
      values (new.clinic_id, new.id, r.stage_key, r.position, r.task)
      returning id into v_stage;
      insert into public.job_stage_person (job_stage_id, profile_id, org_id, added_by)
      select v_stage, x, new.clinic_id, auth.uid() from unnest(r.people) x;
    end loop;
  end if;

  -- The job's stage must be one of its stages (as the backfill, sql/122).
  if coalesce(btrim(new.status), '') <> '' and not exists (
       select 1 from public.job_stage where job_id = new.id and stage_key = new.status) then
    insert into public.job_stage (org_id, job_id, stage_key, position)
    values (new.clinic_id, new.id, new.status,
            coalesce((select max(position) + 1 from public.job_stage where job_id = new.id), 0));
  end if;

  -- "New job, you are on stage X" (<<U+00A7>>3.1): the bell only, once per person,
  -- naming their first stage. Not the creator (notify_member), and not who
  -- this insert already told as technician or designer ('assigned', sql/095).
  -- Not for a step skipped from the start.
  v_told := array_append(public.job_designers(new.designed_by, new.work_items), new.assigned_to);
  for p in select distinct jp.profile_id from public.job_stage s
             join public.job_stage_person jp on jp.job_stage_id = s.id
            where s.job_id = new.id and s.skipped_at is null loop
    continue when p = any(v_told);
    select s.stage_key into v_first from public.job_stage s join public.job_stage_person jp on jp.job_stage_id = s.id
     where s.job_id = new.id and jp.profile_id = p and s.skipped_at is null order by s.position limit 1;
    perform public.notify_stage_assigned(new.clinic_id, new.id, p, v_first, true);
  end loop;
  return new;
end;
$$;
$src$, '<<U+00A7>>', c_sect);
  end if;

  if 'public.on_job_team_notify()' = any(v_fix) then
    execute replace($src$
create or replace function public.on_job_team_notify()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_new  uuid[];
  v_old  uuid[] := '{}';
  v_tech boolean := false;
  d      uuid;
  r      jsonb;
  o      jsonb;
begin
  if new.deleted_at is not null then
    return new;
  end if;
  v_new := public.job_designers(new.designed_by, new.work_items);
  if tg_op = 'UPDATE' then
    v_old := public.job_designers(old.designed_by, old.work_items);
  end if;

  -- Made technician or designer (someone made both hears it once).
  if new.assigned_to is not null and (tg_op = 'INSERT' or new.assigned_to is distinct from old.assigned_to) then
    perform public.notify_member(new.clinic_id, new.assigned_to, new.id, 'assigned', '{"role": "technician"}');
    v_tech := true;
  end if;
  foreach d in array v_new loop
    if not (d = any(v_old)) and not (v_tech and d = new.assigned_to) then
      perform public.notify_member(new.clinic_id, d, new.id, 'assigned', '{"role": "designer"}');
    end if;
  end loop;

  if tg_op = 'INSERT' then
    return new;
  end if;

  -- The job moved (<<U+00A7>>3). A flow job's status sync is not a move: its nodes told.
  if new.status is distinct from old.status
     and coalesce(current_setting('wivo.flow_status', true), '') <> 'yes' then
    perform public.notify_job_moved(new.id, old.status, new.status);
  end if;

  -- A remake moved: its own people, else the job's.
  if new.revisions is distinct from old.revisions and jsonb_typeof(new.revisions) = 'array' then
    for r in select * from jsonb_array_elements(new.revisions) loop
      o := null;
      select x into o
        from jsonb_array_elements(case when jsonb_typeof(old.revisions) = 'array' then old.revisions else '[]'::jsonb end) x
       where x ->> 'id' = r ->> 'id';
      if o is not null and (r ->> 'status') is not null and (r ->> 'status') is distinct from (o ->> 'status') then
        perform public.notify_stage_reached(
          new.clinic_id, new.id,
          coalesce(public.as_uuid(r ->> 'assigned_to'), new.assigned_to),
          case when public.as_uuid(r ->> 'designed_by') is not null then array[public.as_uuid(r ->> 'designed_by')] else v_new end,
          o ->> 'status', r ->> 'status', r ->> 'id');
      end if;
    end loop;
  end if;
  return new;
end;
$$;
$src$, '<<U+00A7>>', c_sect);
  end if;

  if 'public.post_job_message(uuid,text,boolean,uuid,uuid,uuid[])' = any(v_fix) then
    execute replace($src$
create or replace function public.post_job_message(
  p_job uuid,
  p_body text,
  p_is_question boolean default false,
  p_file uuid default null,
  p_stage uuid default null,
  p_mentions uuid[] default '{}'
) returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id       uuid;
  v_org      uuid;
  v_key      text;
  v_mentions uuid[];
  v_detail   jsonb;
  v_told     uuid[] := '{}';
  v_people   uuid[];
begin
  if not public.may_use_job_thread(p_job, true) then
    raise exception 'Job not found' using errcode = '42501';
  end if;
  if coalesce(btrim(p_body), '') = '' and p_file is null then
    raise exception 'Empty message' using errcode = '22023';
  end if;
  if p_file is not null and not exists (
    select 1 from public.job_file f where f.id = p_file and f.job_id = p_job and f.deleted_at is null) then
    raise exception 'That file is not on this job' using errcode = '22023';
  end if;
  if p_stage is not null then
    if not public.can_read_own_job(p_job) then
      raise exception 'Step messages are for the job''s own team' using errcode = '42501';
    end if;
    select s.stage_key into v_key from public.job_stage s where s.id = p_stage and s.job_id = p_job;
    if v_key is null then
      raise exception 'That step is not on this job' using errcode = '22023';
    end if;
  end if;
  v_mentions := public.checked_mentions(p_job, p_mentions);
  select clinic_id into v_org from public.jobs where id = p_job;

  insert into public.messages (channel_id, author_id, body, is_question, file_id, job_stage_id, stage_key, mentions, kind)
  values (public.job_channel(p_job), auth.uid(), coalesce(nullif(btrim(p_body), ''), '<<U+1F4CE>>'), coalesce(p_is_question, false),
          p_file, p_stage, v_key, v_mentions, 'comment')
  returning id into v_id;

  if p_file is not null and p_stage is not null then
    update public.job_file set job_stage_id = p_stage where id = p_file and job_stage_id is null;
  end if;
  if p_is_question then
    perform public.audit(v_org, 'question', 'job:' || p_job, jsonb_build_object('message', v_id));
  end if;

  v_detail := jsonb_strip_nulls(jsonb_build_object('message', v_id, 'stage', p_stage, 'stage_key', v_key));
  v_told := public.notify_members_once(v_org, p_job, public.job_openers(p_job, v_mentions), 'mention', v_detail, v_told);
  if p_stage is not null then
    v_people := public.job_node_people(p_stage)
      || coalesce((select array_agg(p.profile_id order by p.profile_id) from public.job_stage_person p
                    where p.job_stage_id = any(public.job_node_neighbours(p_stage, false, false))), '{}')
      || coalesce((select array_agg(p.profile_id order by p.profile_id) from public.job_stage_person p
                    where p.job_stage_id = any(public.job_node_neighbours(p_stage, true, false))), '{}');
    v_told := public.notify_members_once(v_org, p_job, public.job_openers(p_job, v_people), 'step_message', v_detail, v_told);
  end if;
  return v_id;
end;
$$;
$src$, '<<U+1F4CE>>', c_clip);
  end if;

  raise notice 'Fixed: %', case when cardinality(v_fix) = 0 then 'nothing (all three were right already)' else array_to_string(v_fix, ', ') end;
end
$fix$;

-- create or replace keeps who may run each; restated as 159 and 161 have it.
revoke execute on function public.on_job_created_stages() from public, anon, authenticated;
revoke execute on function public.post_job_message(uuid, text, boolean, uuid, uuid, uuid[]) from public, anon;
grant execute on function public.post_job_message(uuid, text, boolean, uuid, uuid, uuid[]) to authenticated;

-- Read only: three rows, every ok true.
select x.sig as function,
       md5(replace(coalesce(p.prosrc, ''), chr(13) || chr(10), chr(10))) = x.good as ok
  from (values
    ('public.on_job_created_stages()', '8fdf3d2667153eaab1898bc5e572d4af'),
    ('public.on_job_team_notify()',    'a903bead0f6a98bef7d9c5718efbc2d9'),
    ('public.post_job_message(uuid,text,boolean,uuid,uuid,uuid[])', '4e6911baa17ea8f58fb9da1b56d4f42b')
  ) x(sig, good)
  left join pg_proc p on p.oid = to_regprocedure(x.sig)
 order by 1;


-- ============================================================================
-- PART 2 - optional: messages stored with the garbled paperclip
-- ============================================================================
-- The garbled text is the paperclip's four UTF-8 bytes read as Windows-1252:
-- chr(240) || chr(376) || chr(8220) || chr(381).

select count(*) as garbled_messages
  from public.messages
 where body = chr(240) || chr(376) || chr(8220) || chr(381);

update public.messages
   set body = chr(128206)
 where body = chr(240) || chr(376) || chr(8220) || chr(381);

select count(*) as garbled_messages_left
  from public.messages
 where body = chr(240) || chr(376) || chr(8220) || chr(381);
