-- ============================================================================
-- READ ONLY. Is sql/188 there: does a partner never see which earlier work an
-- item replaces? Paste whole into the SQL Editor of the TEST COPY. It changes
-- nothing. One row per check; ok = false is missing.
-- ============================================================================

select 'partner_work_items() strips replaces' as check,
       pg_get_functiondef('public.partner_work_items(jsonb)'::regprocedure) like '%- ''replaces''%' as ok
union all
select 'partner_work_items() still strips the note and the designer',
       pg_get_functiondef('public.partner_work_items(jsonb)'::regprocedure) like '%- ''note'' - ''designed_by''%'
union all
select 'an item with replaces comes out without it',
       not (public.partner_work_items('[{"id":"w1","replaces":[{"jobId":"x","jobCode":"TF-1"}]}]'::jsonb) -> 0 ? 'replaces')
union all
select 'a remake''s work items too',
       not (public.partner_revisions('[{"id":"r1","work_items":[{"id":"w1","replaces":[{"jobId":"x"}]}]}]'::jsonb)
              -> 0 -> 'work_items' -> 0 ? 'replaces')
union all
select 'partner_jobs() reads work items through it',
       pg_get_functiondef('public.partner_jobs()'::regprocedure) like '%partner_work_items(j.work_items)%';
