-- ============================================================================
-- Wivo - migration 188: a partner never sees which earlier work an item
-- replaces
-- Run this ON ITS OWN, in a separate query, AFTER 187.
-- Then, as a SEPARATE query:  notify pgrst, 'reload schema';
-- ============================================================================
--
-- 2.4.3, "Replace the existing crown?" in Add Job (commit 04f8986): a work
-- item (jobs.work_items, and the work items of a remake in jobs.revisions)
-- can carry
--     replaces: [{ jobId, itemId, teeth, restoration, jobCode }]
-- the patient's EARLIER job this item replaces. A partner organisation sees
-- only job information, never anything that identifies the patient (the
-- lawyer's locked decision, sql/092). A link to another job of the same
-- patient (its id and its code) ties the shared job to the patient's history
-- in the owner's lab, so it is not job information: a partner never gets it.
--
-- Everything a partner reads of a work item goes through ONE function,
-- partner_work_items() (sql/084): partner_jobs() and so partner_job_view and
-- open_partner_job() (sql/167), partner_revisions() for the work items of a
-- remake (sql/084), partner_visible_text() and the save guard on shared jobs
-- (sql/092). It stripped `note` and `designed_by`; now `replaces` too.
-- Nothing else changes: same name, same arguments, same result type, so
-- every caller and every app build keeps working. The stored work items are
-- not touched: the owner's lab keeps the link.
--
-- Network orders (sql/138, 163) are not a partner path: the client clinic
-- sends its own order and reads back only that order, never the lab's work
-- items.
--
-- Read-only check: sql/maintenance/check-partner-no-replaced-work.sql.
-- ============================================================================

set lock_timeout = '10s';

/** What a partner sees of work items: without the note, the designer and the replaced earlier work (sql/188). */
create or replace function public.partner_work_items(p_items jsonb)
returns jsonb
language sql
immutable
set search_path = public
as $$
  select coalesce(jsonb_agg(w - 'note' - 'designed_by' - 'replaces'), '[]'::jsonb)
    from jsonb_array_elements(case when jsonb_typeof(p_items) = 'array' then p_items else '[]'::jsonb end) w
$$;

select public.lock_anon_functions();
