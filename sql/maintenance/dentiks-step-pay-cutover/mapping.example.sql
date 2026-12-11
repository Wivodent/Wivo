-- ============================================================================
-- Dentiks: step pay cutover. 0. THE MAPPING: AN EXAMPLE, for the FAKE
-- clinic (sql/demo/fake-clinic.sql). sql/test/dentiksStepPayCutover.test.ts
-- runs the cutover with it. Copy it to mapping.sql (not committed) and fill
-- that in for Dentiks.
--
-- Not run on its own: build.mjs puts it in front of preview, cutover and
-- check (README.md). It only fills temporary tables that live for that one
-- run; nothing in the database changes here.
--
-- Every "TODO" must be replaced before cutover.sql will run: it refuses while
-- any value below still says TODO. The preview runs with TODOs and lists them.
--
-- Names are as the app shows them:
--   step       a step's name or key, as in Settings -> Work steps
--              (e.g. 'Ceramic Layering' or 'kihtimine');
--   work_type  a work type's name as in Settings -> Prices; null = the
--              step's default (every work type without its own row);
--   person     the person's full name as in Team (a unique first name is
--              enough, e.g. 'Vitalij');
--   unit       a step: 'tooth', 'job', 'implant' or 'item';
--              an old rule: 'tooth', 'job', 'percent', 'hour' or 'month'.
-- ASCII only: an amount in euros is a plain number (15, 8.50).
-- ============================================================================

drop table if exists cut_setting, cut_step_price, cut_personal, cut_old_rule;
create temp table cut_setting (key text primary key, value text not null);
create temp table cut_step_price (n serial, step text not null, work_type text, amount numeric(10,2) not null, unit text not null);
create temp table cut_personal (n serial, person text not null, step text not null, work_type text, amount numeric(10,2) not null, unit text not null);
create temp table cut_old_rule (
  n         serial,
  person    text not null,
  shown_as  text not null,     -- the rule as the app shows it (for people; not matched)
  unit      text not null,     -- 'tooth', 'job', 'percent', 'hour' or 'month'
  amount    numeric(12,2) not null,
  work_type text not null,     -- the rule's work type(s) exactly as shown, or 'all' (no work type)
  applies   text not null,     -- 'work', 'design', 'model' or 'remake'
  action    text not null,     -- 'becomes step', 'keep' or 'end'
  step      text               -- for 'becomes step': the step it becomes (else null)
);

-- --- The cutover ---
insert into cut_setting (key, value) values
  ('clinic', 'f0000000-0000-4000-8000-000000000001'),
  ('cutover_date', '2026-12-01');

-- --- 1. What each step pays (the clinic's table) ---
insert into cut_step_price (step, work_type, amount, unit) values
  ('Design', null, 10, 'tooth'),
  ('Design', 'All-on-4', 50, 'job'),
  ('Printing', null, 5, 'job'),
  ('poleeri', null, 20, 'tooth'),
  ('Staining', null, 8, 'tooth');

-- --- 2. One person's exceptions to the table ---
insert into cut_personal (person, step, work_type, amount, unit) values
  ('Tomas', 'Polishing', null, 25, 'tooth'),
  ('Tomas', 'Cleaning', null, 4, 'tooth');   -- no clinic price: his own rate alone pays (sql/208)

-- --- 3. The old worker rules, and what happens to each ---
insert into cut_old_rule (person, shown_as, unit, amount, work_type, applies, action, step) values
  ('Dana Pixelmock', '18 EUR/tooth Zirconia crown (design)', 'tooth', 18, 'Zirconia crown', 'design', 'becomes step', 'Design'),
  ('Dana Pixelmock', '60 EUR/job All-on-4 (design)', 'job', 60, 'All-on-4', 'design', 'becomes step', 'Design'),
  ('Tomas Testcrown', '80 EUR/job All-on-4 (option metal-bar)', 'job', 80, 'All-on-4', 'work', 'keep', null),
  ('Tomas Testcrown', '12 EUR% all work types', 'percent', 12, 'all', 'work', 'becomes step', 'Polishing'),
  ('Dana Pixelmock', '3 EUR/tooth Zirconia crown (design) (extra, on top)', 'tooth', 3, 'Zirconia crown', 'design', 'end', null),
  ('Sammy', '11 EUR/hour all work types', 'hour', 11, 'all', 'work', 'keep', null),
  ('Sammy', '12 EUR/job all work types (option pink-gingiva)', 'job', 12, 'all', 'work', 'keep', null),
  ('Penny', '1000 EUR/month all work types', 'month', 1000, 'all', 'work', 'keep', null);
