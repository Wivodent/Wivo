-- ============================================================================
-- Wivo - migration 189: the clinic's case lists survive an older build's save
-- Run this ON ITS OWN, in a separate query, AFTER 188.
-- Then, as a SEPARATE query:  notify pgrst, 'reload schema';
-- ============================================================================
--
-- Kevin, 2026-12-03: every case list is the clinic's own (Settings -> Case
-- setup, 2.4.3): materials, implant systems and their platforms, connections,
-- Ti bases, scan bodies, methods, design modes and machines, each added to,
-- edited, hidden and put in order. Settings -> Materials and Case setup's
-- materials are ONE list (and Settings -> Machines and Case setup's machines).
--
-- WHERE THEY LIVE (no new column, no new table: an older build reads the
-- settings columns in one request, and a column it does not know would not
-- break it, but nothing here needs one):
--   clinic_settings.pricing -> 'caseCatalog'   every list, hidden entries
--       included, in the clinic's order. The sections an older build knows
--       (materials, implantSystems, tiBases, scanBodies, mapping) keep their
--       shape; 2.4.3 adds connections, methods, designModes, machines, and
--       'listed': the materials and machines columns as 2.4.3 last wrote them.
--   clinic_settings.materials / machines   the SHOWN materials / machines,
--       in order, as before: every older build's Settings -> Materials, job
--       page buttons, price rows and stock keep reading them.
--
-- WHY A TRIGGER: an older build (2.4.2 and before) writes the whole `pricing`
-- column from its own copy whenever any price setting changes, and its copy
-- of caseCatalog has only the five sections it knows: it would drop the new
-- lists and `listed`. And a build before 2.3 sends `pricing` without
-- caseCatalog at all, which would drop every list. The trigger keeps them,
-- as clinic_settings_keep_step_times (sql/185) does for `calendar`:
--   - `pricing` written without 'caseCatalog' while the row had one: kept.
--   - 'caseCatalog' written without a section the row had: that section kept.
--   A key that is sent (null included) is taken as sent. 2.4.3 always sends
--   every section, so nothing it saves is overridden.
-- What an older build changes in the sections it knows, and in the materials
-- / machines columns, is taken as sent: 2.4.3 reads such a change against
-- 'listed' (a name added there is shown, a name taken off is hidden, never
-- deleted; shared/case/caseLists.ts mergeColumn).
--
-- WHO: unchanged. clinic_settings is written by the clinic's owner only
-- (clinic_settings_update_owner, sql/019); the lists are edited and "Add to
-- your list?" is offered only to the owner.
--
-- Existing jobs keep their stored values: nothing here touches a job.
-- New function: lock_anon_functions(). No new table. ASCII only.
-- Tests: sql/test/caseListsKeep.test.ts. Read-only check:
-- sql/maintenance/check-case-lists-keep.sql.
-- ============================================================================

set lock_timeout = '10s';

/**
 * An older build writes `pricing` without the case lists it does not know:
 * caseCatalog, and each of its sections, are kept as they were. A key that
 * is sent (null included) is taken as sent.
 */
create or replace function public.clinic_settings_keep_case_lists()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  v_old jsonb;
  v_new jsonb;
  k text;
begin
  if old.pricing is null or jsonb_typeof(old.pricing) <> 'object'
     or new.pricing is not distinct from old.pricing
     or jsonb_typeof(old.pricing -> 'caseCatalog') is distinct from 'object' then
    return new;
  end if;
  if new.pricing is null or jsonb_typeof(new.pricing) <> 'object' then
    return new;
  end if;
  v_old := old.pricing -> 'caseCatalog';
  if not (new.pricing ? 'caseCatalog') then
    new.pricing := new.pricing || jsonb_build_object('caseCatalog', v_old);
    return new;
  end if;
  v_new := new.pricing -> 'caseCatalog';
  if jsonb_typeof(v_new) is distinct from 'object' then
    return new;
  end if;
  for k in select jsonb_object_keys(v_old) loop
    if not (v_new ? k) then
      v_new := v_new || jsonb_build_object(k, v_old -> k);
    end if;
  end loop;
  new.pricing := jsonb_set(new.pricing, '{caseCatalog}', v_new);
  return new;
end;
$$;

drop trigger if exists clinic_settings_keep_case_lists on public.clinic_settings;
create trigger clinic_settings_keep_case_lists before update on public.clinic_settings
  for each row execute function public.clinic_settings_keep_case_lists();

select public.lock_anon_functions();
