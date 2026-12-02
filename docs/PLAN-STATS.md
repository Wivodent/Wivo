# Plan: step durations and a ready-date estimate

Status: **built on `testing`** (step 8 of the work queue, 2026-12-02;
docs/BUILD-LOG.md "Step 8"): sql/185 (part 1) and sql/186 (part 2), written,
not applied. Kevin's decisions below were taken by their conservative default,
listed in the build log; docs/OPEN-QUESTIONS.md 30-32 hold the open ones.
(Plan written by Kevin, 2026-12-01.)

## What it is for

1. **Step durations.** How long each step takes in this lab: per step (Design,
   Milling, Layering …), per person and per kind of work (crown, bridge,
   veneer …). Seen by the owner and admins in Reports.
2. **A ready-date estimate.** When a job will probably be ready, worked out
   from how long its remaining steps usually take and how much work is already
   waiting for each step's people. Shown next to the due date, never in its
   place: the due date stays what the clinic promised.

This is about the lab's own work, not about patients or treatment. It ranks and
recommends nothing clinical (Wivo is not a medical device), and no number leaves
the clinic's own project (no data crosses between clinics).

## The data we already store

Every step of every job is a `job_stage` row (sql/155, sql/159, sql/162):

| Column | Meaning |
| --- | --- |
| `stage_key`, `position`, `work_item_ids` | which step, where on the flow, for which items |
| `started_at`, `started_by` | Start pressed (sql/159; optional, many steps are never started) |
| `done_at`, `done_by` | Mark done |
| `skipped_at` | skipped |
| people (`job_stage_person`) | who the step is for |

The job has its items (`work_items`, the case: kind, teeth, material), its
`kuupaev` (received), `valmis_aeg` (due) and its status. The audit log has
`stage_done` and `stage_edit` (`undone`) entries.

What it does **not** have: when a step became the current one ("now"). The time
a step waits before anyone touches it is part of what Kevin wants to see, and it
can only be worked out after the fact from the previous node's `done_at`.

## Definitions

- **Work time** of a node: `done_at − started_at`, only when both exist and the
  node was not undone in between. A node nobody started has no work time.
- **Wait time**: from the moment the node became now (the latest `done_at` of
  the nodes before it on its items' paths; for the first node, the job's
  creation) to `started_at`, or to `done_at` when never started.
- **Lead time** of a node: wait time + work time = from becoming now to done.
- **Working hours.** Durations count only the lab's working hours, so a step
  done on Monday morning after being started on Friday afternoon is not 64
  hours. Wivo has no working hours yet: a new clinic setting (working days and
  hours, Settings → Clinic). Until it is set: calendar hours, and the screen
  says so.
- **Combined nodes** (one node for several items): one duration, counted once,
  with its item count kept so a "two crowns together" design is not compared
  with a single crown as if it were one.
- **Undone and redone**: the undone attempt is dropped; the redo counts from its
  own start.
- **Outliers**: a duration above the 95th percentile of its group, or longer
  than 10 working days, is kept but left out of the typical value and listed
  separately ("3 steps took much longer than usual").

## Part 1: statistics (Reports)

Per step key, per person, per kind of work, over a chosen period:

- count of nodes done, median and 80th percentile of work time, lead time and
  wait time;
- a small trend (this month against the last three);
- the steps that waited longest right now (open nodes, oldest first).

Medians and percentiles, never averages: one forgotten Start ruins an average.
A group with fewer than 5 nodes shows its count and "too few to say".

Who sees what: owner and admins see everyone; a member sees their own numbers
only (the same rule as pay, sql/102 and sql/155). A partner organisation sees
nothing of it. Export goes through `auditedCsvExport` (CLAUDE.md).

Where it is computed: a `stable` database function
`step_durations(p_from date, p_to date)` returning one row per done node with
its durations (working hours applied in SQL from the new setting),
read by a Reports tab that groups and ranks in the app. No new table for part 1.

## Part 2: the ready-date estimate

For a job with a flow, at any moment:

1. Its **open nodes** (now and waiting), on each item's path.
2. For each open node, its **expected work time**: the median work time of the
   same step for the same kind of work, done by the node's person (if at least
   5 such nodes exist), else by anyone in the lab, else the clinic's fallback
   per step (Settings; a new optional field, "usually takes").
3. The **queue in front of it**: the node's person's other open nodes that are
   now and older (by when they became now, then the job's due date), each with
   its own expected work time. A node with several people: the shortest queue.
   A node with nobody yet: the lab's typical wait for that step instead of a
   queue.
4. Walk each item's path in order: a node starts when the nodes before it are
   done and its person's queue in front of it is done; it ends after its
   expected work time. The job is ready when the last node of every path
   (Valmis included) is done. All in working hours, then turned into a date.

The result is one date and a range (from the medians and from the 80th
percentiles: "Thu 4 Dec, at the latest Mon 8 Dec").

Shown:

- on the job page, under the due date: "Estimated ready: Thu 4 Dec" and, when
  it is after the due date, in amber: "2 days after the due date";
- on the board card, only the amber warning;
- never to the client or a partner (the client keeps the clinic's own due
  date and notices).

Recomputed when it is looked at (the app), from one `stable` function
`job_ready_estimate(p_job uuid)` and one for the board
`ready_estimates(p_jobs uuid[])`, so no stored estimate goes stale. If this
turns out slow on a full board, a nightly table can hold the per-step medians
(part 1's numbers) so only the queue walk runs live.

## Limits to say out loud

- Start is optional. Where people never press it, work time is unknown and
  only lead time is measured; the estimate then uses lead time and the queue
  part is weaker. The screen says how many of the steps used had a Start.
- A person's queue does not know about leave or about work outside Wivo.
- A new lab has no history: the fallbacks per step carry it until there is.
- Jobs made before the flow (one line of steps, sql/162) count too, but their
  older steps were marked done in bulk when Edit flow first saved them
  (sql/162: `done_at` = that moment, no `done_by`). Those are left out: only
  nodes with a `done_by` (a real Mark done) count.

## Build order (each a release step on the ladder)

1. `step_durations()` and the Reports tab (part 1). One migration: the function,
   `lock_anon_functions()`, the read-only schema check, tests in PGlite
   (durations with working hours, undone attempts dropped, combined nodes once,
   a member sees only their own).
2. The fallback "usually takes" per step in Settings (a clinic setting, no new
   table).
3. `job_ready_estimate()` / `ready_estimates()` and the job page line (part 2).
4. The board's amber warning.

## Decisions for Kevin

1. Working hours: a new setting for the lab's working days and hours (none
   exists yet), or calendar hours to start with?
2. Should a member see their own durations, or owners and admins only?
3. Is the estimate shown to everyone on the job, or only to owners and admins
   at first?
4. Where on the ladder: part 1 adds nothing the customer sees outside Reports;
   part 2 is customer-visible (2.5 at the latest, or later).
5. Should Start become required before Mark done (better data, one more click)?
   The plan works without it.
