-- ============================================================================
-- Wivo - migration 172: the beta channel for a clinic's database
-- Run this ON ITS OWN, in a separate query, AFTER 171.
-- ============================================================================
--
-- docs/PLAN-SELF-SERVE-ONBOARDING.md 5.3 (decision 9): the shared update
-- channel (updates.wivodent.com) has two lists, `stable` and `beta`. A
-- clinic whose desktops follow beta has its database on beta too, so a
-- database package always reaches beta clinics before stable ones, and a
-- desktop on beta finds its database update on the same list.
--
-- WHAT
--   public.wivo_instance.channel (sql/119) may now be 'beta' as well as
--   'stable' and 'test'. Nothing else changes.
--
-- NOTHING CHANGES FOR ANYONE TODAY. An instance's channel is set once, when
-- `wivo-update` makes it (adopt or the first install, from its function
-- secret WIVO_CHANNEL), and never changes after (wivo_instance_guard,
-- sql/119). Existing rows are 'stable' or 'test' and stay so. A project that
-- is not an instance (production, the test copy before it adopts) has no
-- row at all.
--
-- No new table, no new function.
-- Check: sql/maintenance/check-beta-channel.sql.
-- Tests: sql/test/betaChannel.test.ts.
-- ============================================================================

set lock_timeout = '10s';

alter table public.wivo_instance drop constraint if exists wivo_instance_channel_check;
alter table public.wivo_instance add constraint wivo_instance_channel_check
  check (channel in ('stable', 'beta', 'test'));
