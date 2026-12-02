-- ============================================================================
-- Wivo - migration 182: the teeth of a visit
-- Run this ON ITS OWN, in a separate query, AFTER 181.
-- Then, as a SEPARATE query:  notify pgrst, 'reload schema';
-- ============================================================================
--
-- docs/PLAN-PATIENT-CARD.md, "What needs a migration" 4. A visit had no
-- teeth, so a tooth's history on the patient card (Mouth & history) could not
-- list its visits. Now a visit may name teeth (optional; FDI numbers).
--
-- WHY A COLUMN, NOT A visit_teeth TABLE:
--   - Row level security: the teeth are part of the visit and are read and
--     written exactly as the visit is (visits.read / visits.write, the
--     clinic, no patient-role login, the second factor: sql/064, 068, 165).
--     A table of its own would need a second set of policies that must never
--     drift from the visit's; a column cannot drift.
--   - One save: the visit and its teeth are written in the same request, so
--     a visit is never left with half its teeth after an error.
--   - Old builds (2.4.0 on Dentiks): `select *` returns one more column,
--     which they ignore; a visit they create gets no teeth (the default); a
--     visit they change is saved with the fields of their form, never this
--     one, so its teeth stay. Realtime already carries visits.
--
-- visits.teeth: smallint[], not null, default '{}', only FDI teeth (as
-- treatment_plan_items.teeth, sql/175). A GIN index for "the visits on 21".
--
-- No new table, no new function. ASCII only.
-- Tests: sql/test/visitTeeth.test.ts. Read-only check:
-- sql/maintenance/check-visit-teeth.sql.
-- ============================================================================

set lock_timeout = '10s';

alter table public.visits
  add column if not exists teeth smallint[] not null default '{}';

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'visits_teeth_valid') then
    alter table public.visits add constraint visits_teeth_valid
      check (teeth <@ array[11,12,13,14,15,16,17,18,21,22,23,24,25,26,27,28,
                            31,32,33,34,35,36,37,38,41,42,43,44,45,46,47,48]::smallint[]);
  end if;
end $$;

create index if not exists visits_teeth_idx on public.visits using gin (teeth);

-- -- Verify (read only) ------------------------------------------------------------------
-- sql/maintenance/check-visit-teeth.sql
