# Dentiks: the step pay cutover

From **1 December 2026** Dentiks is paid by step. Data only: no schema, no
function of the database is made or changed. It runs at sql/169 (2.4.2, as
Dentiks is now), and Saturday's 2.5.0 upgrade runs on it unchanged.
`sql/test/dentiksStepPayCutover.test.ts` rehearses all of it: built to 169,
then cutover, check, undo, and the upgrade from 170 to the newest.

**What changes**

- **Jobs completed before 1 December** stay on the old rules, untouched.
- **Jobs completed on or after 1 December, and jobs still open**, are paid
  fully by step:
  - every step that pays by step is marked step-paid, including steps
    already done. A step pays by step when the clinic's table prices it or
    one of its people has an own rate above 0 for it (the rule of sql/208,
    which comes with Saturday's upgrade; until then the app at 169 marks only
    steps the table prices, so the cutover does it for these jobs);
  - each done step gets the line the app would have written when it was
    marked done. The person is taken from the step's people, else from who
    pressed "I started", else from who marked it done. The rate comes from
    the new table, and the line is dated on the day the step was done (Riga
    time).
- **Jobs left as they are:** any job whose own pay is already in a payout,
  and any step that already has its line (no step is paid twice).
- **Old rules that the mapping replaces** ("becomes step" or "end") end on
  30 November (`active_to`). None is deleted. "keep" rules are not touched.
- **Done jobs with no completion date** first get one: the day their last
  step was done. That decides correctly which side of 1 December they fall on.
- **Refused while any payout of December or later exists:** the cutover
  names it and changes nothing.

## The files

| File | What it is |
|---|---|
| `list-rules.sql` | Read only. Every worker rule of Dentiks, printed as mapping rows. |
| `mapping.sql` | **Filled in with Gary; never committed** (`.gitignore`: staff names and pay). `mapping.example.sql` is the same form, filled for the fake clinic. |
| `engine.sql` | Shared by the next three. Read only: works out the comparison and what the cutover will do. |
| `preview.sql` | Read only. December per person, today and after, job by job, plus everything to look at. |
| `cutover.sql` | The change. One statement: all of it, or nothing. |
| `check.sql` | Read only. Proves the result. |
| `build.mjs` | Puts mapping + engine in front of each part: `out/1-preview.sql`, `out/2-cutover.sql`, `out/3-check.sql` (not committed). |

## Before: the mapping (with Gary)

1. Run `list-rules.sql` in Dentiks's SQL Editor (read only). Copy its rows
   into section 3 of `mapping.sql`. **Every rule in force on 1 December must
   be listed**, salaries and hourly rules included. Leave the marks
   "(extra, on top)" and "(option ...)" as printed: they are matched.
2. Fill in, with Gary:
   - section 1, the step prices;
   - section 2, one person's exceptions;
   - section 3, each rule's action. "becomes step" needs a step that pays
     that person; "keep" for Anna's salary and for any extra that still pays
     on top of steps; "end" for a rule that simply stops.
   - Write names as the app shows them (step names from Settings -> Work
     steps, work types from Settings -> Prices). ASCII only.
3. `node sql/maintenance/dentiks-step-pay-cutover/build.mjs`. It says how many
   TODOs are left. The preview runs with them; the cutover refuses them.

## The order, and rough minutes

Each file is pasted whole into the SQL Editor (Copy, paste, Run). Only the
last result shows, and it is the report.

| Step | What | Minutes |
|---|---|---|
| 1 | `out/1-preview.sql`: read it with Gary (below). Fix the mapping, build, preview again, until no REFUSED row is left and every number is agreed. | 15-30 |
| 2 | `out/2-cutover.sql`. Then **Export the result to CSV and keep it** (UNDO rows). | 2 |
| 3 | `out/3-check.sql`: every CHECK row `ok = true`; each TOTAL equals the preview's "after". | 2 |
| 4 | In the app, Pay -> December: two or three people against the preview. | 5 |

Each run takes seconds on PGlite with 47 jobs. On Dentiks expect well
under a minute; the restored copy gives the real time.

**Reading the preview**

| Section | What it shows |
|---|---|
| REFUSED | Must be empty before step 2. |
| TOTAL / JOB | December today vs after, per person, then job by job. The detail column names each line. |
| EARLIER | Lines for steps done **before 1 December** on switched jobs. They are dated in their own month (November), so Pay shows them as owed from that month, not in December's total. Where that month already has a payout, they appear as still owed from it. Gary decides whether that is right before the cutover. |
| GUESS | The person comes only from who marked the step done (nobody on the step, nobody pressed "I started"). On a board move that is whoever moved the card. Check each one. |
| NO MARK | Steps a board move jumped over. They have no done mark, so nobody is paid for them unless a line is added by hand in Pay. |
| DATE | The completion dates given, and any job that moves month. |
| HELD | Jobs left on the old rules because their pay is already in a payout. |
| RULE / RATE | What happens to each old rule, and the step table after. |

## A. First on a restored copy (today)

The same project and steps as `docs/RELEASE-2.5-DENTIKS.md` 2g, which Gary
has agreed:

1. Dentiks's Dashboard -> Database -> Backups -> the latest backup ->
   **Restore to new project**.
2. **First, on the new project:** `select cron.unschedule(jobid) from
   cron.job;` then `select count(*) from cron.job;` must be `0`. The copy
   carries Dentiks's own function address and key.
3. Steps 1-4 above on the copy, timed. Try an undo there too (below), then
   run the cutover again. A copy is the place to see an undo work.
4. If 2g's upgrade rehearsal runs on this same copy, do it **after** the
   cutover: Dentiks will be in that state on Saturday.
5. Delete the copy the same day, and tell Gary it is gone.

Anything that is not ok on the copy means the evening does not go ahead
until it is understood.

## B. Then on Dentiks (this evening)

- Run it once nobody is working (no step being marked done).
- Make sure Dentiks's backup from this morning (04:20 UTC) is listed. Dentiks
  has no point-in-time recovery, so the UNDO rows are the way back. That
  backup would also lose today's work.
- Steps 1-4 above, with the same `out/` files used on the copy, rebuilt only
  if the mapping changed.
- Then the day-before checks at 169 (release doc 2f) still find nothing:
  nothing in the schema changed.

## Undo

The result of `out/2-cutover.sql` ends with UNDO rows. Run their `detail`
text in order (1 to 5):

1. the old rules' end dates back as they were;
2. the cutover's lines voided, reason "Step pay cutover undone". A line
   already in a payout is left; remove it with that payout first;
3. the steps marked step-paid back to not;
4. the step rates added deleted, and changed ones back;
5. the completion dates given cleared.

The test runs exactly this and gets the app's pay back as it was before. A
lost result (no CSV): the lines carry `detail.cutover = '2026-12-01'` and
the rules ended show `active_to = 2026-11-30`, so 1 and 2 can still be done
by hand. 3-5 need the CSV.

## What to know

- **Nothing of it is in History:** the SQL Editor has no signed-in user, and
  the audit skips a change made without one. At 169, step rates and worker
  rules have no audit at all; that comes with 2.5. The result CSV is the
  record, and the new lines carry `detail.cutover`.
- **Saturday's sql/208 and 209:** 208 decides every step not done by the
  same rule; 209 keeps the jobs the cutover leaves on the old rules
  (completed before 1 December, or their pay already in a payout) off step
  pay for good, steps never marked done included. 209 also records the
  cutover date as the clinic's step pay start (`clinic_settings.step_pay_from
  = 2026-12-01`).
- **A step done between the cutover and Saturday** by someone whose own rate
  is the only price for it gets no line at 169 (nobody is on it at the
  cutover, so it was not switched). Add it in Pay if it happens.
- **Revisions are not compared** (a NOTE lists any done in December). They
  are paid as today unless the rule that pays them ends.
- **Saturday's sql/211** pays a remake's redone steps by "Pay again on
  redo", but only for a remake made with 2.5.0 (it names the steps it
  redoes). Every remake at the cutover is older and pays as before: nothing
  for the engine or the preview to change.
- **Saturday's sql/212 to 214** (one doer per step, free steps, starting a
  free step takes it) change who becomes a step's doer from 2.5.0 on, for
  new jobs and for steps started after them. The engine only reads a step's
  people, starter and finisher as they stand, never adds a person or starts
  a step, and a step that has two people from before keeps them and still
  splits: nothing for the engine or the preview to change.
- **Temporary objects only:** the engine makes temporary tables and
  functions (`pg_temp`). They are gone when the editor's connection closes
  and are never in `public`, which the schema checks read.
- **Staff pay data:** the mapping, `out/` and the result CSV hold the
  clinic's staff names and pay. Keep them off git and out of chats; delete
  the CSV once December's pay is confirmed.
