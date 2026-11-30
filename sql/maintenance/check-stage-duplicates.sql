-- ============================================================================
-- Wivo: READ ONLY. Extra step rows: a job holding the same step twice for the
-- same item (2026-11-30, FUL-26-0135: the Simple view's "Hide skipped stages"
-- toggle seemed to add steps).
-- ============================================================================
--
-- A flow job (sql/159) holds a step once PER ITEM: three "Printimine" rows for
-- three items are right. A row is extra when another row of the same job has
-- the same step for an item it covers too (a row with no items covers every
-- item). Each pair is listed once, the later row as `extra`.
--
-- No row here: nothing was written, the steps only repeated on screen (the
-- bar keyed its entries by the step's name; fixed in the app).
--
-- Rows here: send them to Wivo before anything is removed; `pay_lines` and
-- `done` say whether the extra row carries anything.

select j.job_code,
       s1.job_id,
       s1.stage_key,
       s1.id              as kept,
       s1.work_item_ids   as kept_items,
       s1.created_at      as kept_made,
       s2.id              as extra,
       s2.work_item_ids   as extra_items,
       s2.position        as extra_position,
       s2.created_at      as extra_made,
       s2.done_at is not null    as extra_done,
       s2.skipped_at is not null as extra_skipped,
       (select count(*) from public.job_stage_person p where p.job_stage_id = s2.id) as extra_people,
       (select count(*) from public.job_step_pay l where l.job_stage_id = s2.id)    as pay_lines
  from public.job_stage s1
  join public.job_stage s2
    on s2.job_id = s1.job_id
   and s2.stage_key = s1.stage_key
   and (s2.created_at, s2.id) > (s1.created_at, s1.id)
   and (s1.work_item_ids is null or s2.work_item_ids is null or s1.work_item_ids && s2.work_item_ids)
  join public.jobs j on j.id = s1.job_id
 order by j.job_code, s1.stage_key, s2.created_at;

-- One job's rows, to look at by hand (put its code in):
-- select s.position, s.stage_key, s.work_item_ids, s.skipped_at, s.done_at, s.created_at,
--        array_agg(p.profile_id) filter (where p.profile_id is not null) as people
--   from public.job_stage s left join public.job_stage_person p on p.job_stage_id = s.id
--  where s.job_id = (select id from public.jobs where job_code = 'FUL-26-0135')
--  group by s.id order by s.position;
