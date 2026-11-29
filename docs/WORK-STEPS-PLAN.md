# Work steps, step pay, try-ins, tooth-first Add Job

**Status: approved by Kevin (2026-11-29), with the decisions in §12 and the
additions O–T. Building 2.3.2.** Read from `testing` at `f1d8c87` (2.3.0,
migrations to 154). Canvas boards: AddJobCase, AddJobPhone, PayRates, Payroll
(https://claude.ai/artifact/HbCQZ9Wyj6NJQbEKbyc8ot).

The trigger: Dentiks made each production step a work type (Ceramic Layering,
Ceramic Glazing) and put two of them on the same teeth. Wivo refuses ("Tooth 13
already belongs to …"), and it is right to: one tooth is one restoration. What
they need is **steps inside one restoration**, each step paid from a price
list.

---

## 0. What already exists

Most of the step model is built (docs/WORKFLOW-STAGES.md, sql/122–126, 133,
134, 139). This plan extends it; it does **not** build a second step system.

| Area | What the code has today |
|---|---|
| Step library | `clinic_settings.pipeline_stages` (jsonb): key, label, colour, notify flags. Default people per step: `clinic_stage_default`. |
| Workflows | `workflow_template` + `workflow_template_stage` (task, optional, default_on, only_if, orderer, pay_role). A job copies its template into `job_stage` + `job_stage_person` when it is made. Steps can be added, skipped and given people per job. **The template is picked per job by hand; nothing links it to a work type.** |
| Steps per job | One `jobs.status` (= step key); `job_stage unique (job_id, stage_key)`. |
| Pay | **Per-worker rules** (`worker_rates`: hour, tooth, job, %, month; scopes too/disain/mudel/muudatus; work type, option, additive). A stage only says **who** gets a rule's line (`job_stage.pay_role`, sql/124). Only finished jobs pay. Payouts freeze lines by `line_key` (sql/058, 121). |
| "Done" | Set when the job moves past a step (`on_job_stage_progress`, sql/123); `done_by` = whoever moved it, which can be the next step's person pulling the job. |
| "Needs adjustment" | Only **after delivery** (sql/144 `job_fit` → a revision). |
| Work items | `jobs.work_items` jsonb: `id`, `too` (work type **name**), `hambad`, `bridge`, `implantaadid`, `materjal`, options, designer. Shade is job-level. Work types live in `clinic_settings.work_types`, keyed by name. |
| One tooth, one item | UI only (`WizardOdontogram.tsx`). |
| Network | The lab only **receives** orders. There is no outgoing order. |
| Scheduling | Nothing: no absences, availability or step durations. |

---

## 1. The decisions (Kevin, 2026-11-29)

1. **Steps per job, with item coverage** (`job_stage.work_item_ids`). A job
   with layered crowns 13–11 and an inlay on 26 has one step row, and its
   Layering step covers only the crown item.
2. **Worker rules stay as they are; totals are proved by test.** Today's
   engine is the "Work" step.
3. **Who a step pays:** its people (split equally, as §10 of
   WORKFLOW-STAGES) → else whoever pressed Started → else whoever marked it
   done. An admin can reassign before payout.
4. **Step pay is earned when the step is done.** A job's lines may fall into
   different months. If a job is cancelled, the admin fixes its lines by hand,
   and the payout screen warns about every unpaid line whose job was cancelled.
5. **Convert to step:** the work type's customer price becomes an option with
   an extra price.
6. **Board B** (phases + "My steps"), with A (by step) kept as a view.
7. **`network.orders`** goes by default to owner, admin and secretary;
   technicians and doctors only when granted. Nobody is locked out silently:
   the release notes and the migration's check output name who loses access.
8. **This block comes before the ROADMAP-2.5 2.3.x items** (renumbered).
   **Network outsourcing (H) moves to the 3.0 ladder.** The model keeps room
   for it.

### 1.1 One change from the first draft: step pay adds, it never suppresses

The draft turned off today's fallback rules (piece work to `assigned_to`,
design to `designed_by`) on a job paid by steps. That hid a worse failure: one
table rate would silently stop a technician's 15 €/tooth on every new job.
With Kevin's item T (warn about double pay), the simpler model is the safe
one:

- **step lines are added on top;**
- **every worker rule pays exactly as today;**
- **double pay is shown**, never hidden. Pay rates lists every person whose
  own rule covers a work type that also has step rates, and a payout line is
  flagged when the same person has both a rule line and a step line on one
  job.

The admin narrows or removes the rule. This also makes E hold by
construction: with no step rates, nothing new is computed at all.

---

## 2. Data model

### 2.1 Step library (`pipeline_stages`, jsonb)

Unchanged in 2.3.2. In 2.3.4: `kind: 'lab' | 'clinic'` (try-in),
`duration: {value, unit}`, `doerRole` (`org_role`: doctor, technician,
assistant; the first person with that role who presses Started takes the
step).

A job holds each key once. Two try-ins are two library steps ("Framework
try-in", "Bisque try-in"), like the rows on the paper form.

### 2.2 Step pay (sql/155, 2.3.2)

```sql
-- the clinic's table (profile_id null) and one person's exceptions (profile_id set)
step_rate (id, org_id, stage_key, work_type text null /* null = the step's default */,
  profile_id uuid null, unit text check (unit in ('tooth','job','implant','item')),
  amount numeric(10,2) >= 0, created_by, created_at, updated_at,
  unique (org_id, stage_key, coalesce(work_type,''), coalesce(profile_id::text,'')))

-- per step: pay again when the step is done again after going back (redo)
step_pay_setting (org_id, stage_key, pay_on_redo boolean, primary key (org_id, stage_key))

-- the job's step, as it was made
job_stage + step_pay boolean   -- a table rate existed for it when the stage was made
          + work_item_ids text[] -- the items it covers; null = all (every job before 2.3.3)

-- a pay line, rate fixed when the step was done
job_step_pay (id, org_id, job_id, job_stage_id, stage_key, profile_id, round int,
  unit text /* tooth|job|implant|item|mixed */, qty, rate, amount, rush,
  detail jsonb /* job code, per item: work type, teeth, unit, rate, source */,
  earned_on date, source 'auto'|'manual', reason, voided_at, voided_by, void_reason,
  reassigned_from, reassigned_by, created_at, created_by,
  unique (job_stage_id, profile_id, round) where voided_at is null and source = 'auto')
```

**Rate lookup:** the person's exception for the work type → the person's
exception for the step → the clinic's rate for the work type → the clinic's
default for the step. One SQL function plus a TS twin, compared in a test.

**qty by unit**, over the items the step covers:
- `tooth`: the item's teeth (pontics included);
- `implant`: its implants;
- `item`: 1 per item;
- `job`: paid once per step. The highest job rate among the covered items
  wins, so two night guards on one job pay one "per job".

**Snapshot:** a `job_stage` row gets `step_pay = true` when it is made, if a
clinic rate exists for that step and one of the job's work types (or the
step's default). Rows that existed before sql/155 stay `false`, so an
in-progress job never starts paying by step halfway through.

**The line:** when a step's `done_at` goes from empty to set, and the step is
step-paid and not skipped:
1. An existing auto line means a redo: pay again only if `pay_on_redo`, as
   round + 1.
2. Payees: the step's people → `started_by` → `done_by`.
3. Each payee is priced by their own exception or the table, takes their
   equal part (whole cents, leftovers to the first ids), times their rush
   factor on a rush job.
4. `earned_on` is the done date (Europe/Riga; Tallinn has the same time
   zone).

**Admin functions** (owner or `payroll.manage`, audited):
`reassign_step_pay`, `void_step_pay`, `add_step_pay` (a manual line, e.g. a
paid redo). All refuse once `step:<id>` is in `worker_payout_lines`: the line
is frozen at payout.

**Earnings:** `calculateEarnings` turns the person's unvoided, unpaid lines in
the period into `EarningLine`s, key `step:<id>`:
- kind `hammas` for a per-tooth line, `too` otherwise, so payslips and
  exports need no change;
- `create_payout` is unchanged;
- backlog months include them.

### 2.3 "Mark step done" (S)

`mark_job_stage_done(job)` marks the job's current step done without moving
the job. It is allowed for the step's people and the owner; on a job with
nobody on its steps, `jobs.write`.

A later forward move keeps that mark: `on_job_stage_progress` now sets
`done_at`/`done_by` only where it is empty. Moving back still clears the
target's mark, which is what makes a redo.

Desktop and phone get **Done** (stay) and **Done → next** (move).

### 2.4 Work type → workflow (2.3.3, sql/157)

`WorkType.workflowId` (jsonb). `create_job(p_job, p_switches,
p_item_templates)`: each item's template is materialised for its items, and
the plans are merged in order (SQL `job_stage_merge`, TS twin `mergePlans`,
compared in a test). The old 2-argument `create_job` stays.

### 2.5 Convert to step (F, in 2.3.2)

`convert_work_type_to_step(type, step_label, templates[], option_types[])`
runs in one transaction:

1. **The step:** adds it to `pipeline_stages` before the last step, if new.
2. **The work type:** marked `arhiivis` and taken off the client catalogue.
   It is hidden from every picker for new work and kept for old jobs, their
   invoices and their rules.
3. **Pay:**
   - the per-tooth and per-job rules naming the type are copied into step
     rates. If everyone has the same amount and unit, they become one
     **clinic** rate; otherwise each person gets an **exception**.
   - The rules themselves are left alone: they still pay the old jobs that
     carry the archived type.
4. **The customer price** becomes an option in the option library (same
   amount, per tooth if the type was per tooth), added to the chosen work
   types under a group named "Steps".
5. **Workflows:** the step is added to the chosen templates, before their
   last step.
6. **Audit:** one `convert_step` entry.

### 2.6 Try-in (2.3.4, sql/159)

```sql
job_tryin (id, org_id, job_id, job_stage_id, round, sent_at, expected_back,
  returned_at, result 'ok'|'adjust', back_to_stage, note, created_by, created_at)
```
- `tryin_send` puts the job on the try-in step, with the ordering doctor on
  it by default.
- `tryin_result`:
  - `ok` moves the job on;
  - `adjust` moves it back to the chosen lab step. That step's line is not
    paid again unless the step says "pay again on redo".

### 2.7 Room for Network outsourcing (3.0)

`job_stage` can later get `doer_kind` and an `outsourced_step` table (§6).
Nothing in 2.3.x depends on it.

---

## 3. Screens

### 3.1 Payroll in three tabs (Q, canvas PayRates and Payroll), 2.3.2

**People.** Today's list and person card, which already follows the Payroll
board:
- tiles: To pay this month · Not paid yet · Confirm payout;
- the unpaid lines, with step lines among them. On a step line the owner can
  reassign it, void it with a reason, or (on a cancelled job) see the
  warning;
- **"How Anna is paid"** in sentences;
- "More settings" (tax profile, rush, hours) and the payslip estimate.
- The "Why some jobs are not here" box stays.

**Pay rates.** The clinic's table:
- **Table:** rows are the steps; columns are **Default** plus the active work
  types; last column "Pay again on redo".
  - A cell holds an amount and per tooth / per job; "—" means not paid.
  - Click a cell to set or clear it.
  - The default applies to every work type without its own cell.
- **Exceptions for one person**, written as a sentence: "Pay [Anna] [10] €
  [per tooth] for [Design] on [Crown | all work types] [Add]", listed as
  "Anna gets 10 € per tooth for Design on Crown (table: 8 €)".
- **How pay is counted:** three cards (marked done → the assigned person gets
  a line → the payout freezes it), plus the note that hourly, monthly and %
  pay stay on the person's page.
- **Double pay (T):** for each person whose own per-tooth, per-job or %
  rule covers a work type that also has step rates: "Anna's own rule (15 €
  per tooth, work done, all work types) and the step rates for Crown (Design,
  Layering) would both pay on a Crown job." With a link to her rules.
- **Move to the clinic table (Q):** when two or more people have the same
  per-tooth or per-job rule (same amount, unit, scope and work types): "3
  people have 8 € per tooth for design on Crown. Make it the clinic rate for
  step [Design ▾]?" This creates the table rate. The rules stay, because they
  still pay older jobs; the double-pay warning then tells the admin which to
  remove.

**Payouts.** Every payout by month and person, with paid/unpaid state, the
CSV exports and the accountant's export (moved here from the header). It also
lists, across everyone, the unpaid step lines whose job was cancelled.

**Rule options in plain words** (Dentiks found them confusing):

| Today's label | New wording |
|---|---|
| Paid for: Work done / Design / Revision / Model | "for **work done** / **design** / **remakes** / **models**", inside the sentence |
| Additive | under "More options": "**On top of** the person's other pay for this work (for extras like gum design)" |
| Also covers revisions | under "More options": "**Also pay for remakes** with this rule" |
| Model | the scope "models", with one line: "Paid when the job has a printed model (the M toggle on the job)" |
| Only with option | under "More options": "**Only when** the option … is chosen" |

Each rule is shown as one sentence: "**15.00 € per tooth** for **work done**
on **all work types**", followed by "· on top of other pay" or "· also for
remakes" where it applies. The amount stays editable in place.

### 3.2 Add Job, tooth-first (O, P; canvas AddJobCase, AddJobPhone), 2.3.5–2.3.6

**The wizard has three steps:**
1. **Patient & who ordered:** this sets the client's price list.
2. **Teeth & work:** a chart with Case details beside it (desktop), or a
   bottom sheet (phone).
3. **Review.**

**Quick job** buttons (All-on-4, All-on-6, Full denture, Night guard,
Diagnostic wax-up, Individual tray) fill several teeth and their workflow at
once.

**Selecting teeth (P):**
- click, shift-click or drag; buttons Upper / Lower / All / Clear; mark all
  selected at once;
- right-click (desktop) or long-press (phone) on the selection opens a menu:
  Crowns, Bridge from selection, Veneers, Implant crowns, Mark as pontic,
  Mark as missing, Same as tooth…, Remove from case, Reset these teeth.

**What is done:** Crown · Bridge (mark the pontics) · Veneer · Inlay/Onlay ·
Implant crown (screw-retained or abutment, Ti base) · Missing tooth.

**Then:** material and shade, and **Add to case**.

**Case details:** each item with its teeth, material, shade, and its workflow
(Design → Milling → …). The item can be edited or removed. The panel shows
the price from the client's price list and an "Expected ready" placeholder
(see §8).

**Steps for the item being edited:** the workflow of its work type, which can
be changed for this job only (add a step, skip a step). Pay per step is shown
to owners and admins only.

**The rule stays visible:** "One tooth belongs to one item. Steps like
layering or glazing are not separate jobs: they come from the item's
workflow."

**R (later, not built):** Quick job suggestions from the scan. The case model
(teeth + restoration + material + work type per item, as plain data) is kept
clean, so a suggestion can pre-fill it.

### 3.3 Board (2.3.4)

**B (default): phases.** Five columns: New · In the lab · At the clinic
(try-in) · Ready · Delivered.
- Each card shows its current step, the step's doer, progress (3/6) and
  Done → next.
- **My steps** is each person's queue, which is also the phone's home tab.
- **A ("By step")** stays as a view switch.
- **J:** Settings → Jobs → "Show doctor on job cards"
  (`features.cardDoctor`). It shows `order_doctor`, else the ordering
  customer.

---

## 4. Payroll: worked examples

The rates are illustrative, except Kevin's 15 €/tooth.

**1. Kevin, 15 €/tooth, crown on 14, 15, 16.** There is no step rate, so no
step is step-paid and the engine runs exactly as today: line `job:<id>`, 3 ×
15 = **45.00 €**.
- Test: the same jobs, rules and payouts give byte-identical output before
  and after sql/155.
- *If a Design step rate is added later:* new jobs also get a Design step
  line. Pay rates warns that Kevin's 15 €/tooth on all work types and the
  Design rate both pay on a Crown job, until the rule is narrowed.

**2. Dentiks, crown 13–11 (3 teeth), "Crown, layered zirconia":
Design → Milling → Layering → Glazing, all with table rates.**

| Step | Done by | Rate | Line |
|---|---|---|---|
| Design | Anna | default 8 €/tooth | 3 × 8 = **24.00** |
| Milling | Jānis | default 5 €/tooth | 3 × 5 = **15.00** |
| Layering | Marta | Crown 25 €/tooth | 3 × 25 = **75.00** |
| Glazing | Marta | default 6 €/tooth | 3 × 6 = **18.00** |

- Total **132.00 €**: Anna 24, Jānis 15, Marta 93. Each line is dated by its
  own step.
- If the job goes back to Layering after a try-in, Marta gets **no second
  75 €**, unless Layering has "Pay again on redo" ticked (then round 2: 75 €
  again).

**3. The same job with Milling skipped:** the skipped step pays nothing.
Total **117.00 €**.
- A step jumped over without being marked done or skipped is neither: it pays
  nothing. The payroll diagnostics name it, so the admin can mark it.

---

## 5. Migrations

| # | Release | What |
|---|---|---|
| **155_step_pay.sql** | 2.3.2 | `step_rate`, `step_pay_setting`, `job_step_pay` (RLS, leak tests, MFA); `job_stage.step_pay`, `work_item_ids`; the snapshot and done triggers; `mark_job_stage_done`; `on_job_stage_progress` keeps a mark; reassign/void/add; `my_step_pay_lines`; `convert_work_type_to_step` |
| **156_step_rate_write.sql** | 2.3.2 | the fix for saving a step rate: `step_rate_manage` called a function signed-in users may not run |
| **157_item_workflows.sql** | 2.3.3 | `create_job` with per-item templates; the merge |
| **158_network_orders_permission.sql** | 2.3.3 | `network.orders` in `may_handle_orders` and the order functions and policies; owner, admin and secretary by default; the check output lists who loses access |
| **159_tryin.sql** | 2.3.4 | `job_tryin`, `tryin_send`, `tryin_result`; library `kind` |
| **160_tooth_overlap_guard.sql** *(optional)* | 2.3.6 | refuse overlapping teeth when `work_items` changes, with a read-only check first |

Each file ends with `ensure_mfa_policies()` and/or `lock_anon_functions()`
where needed, and regenerates the schema check. Kevin applies them on the test
copy. Nothing connects to a database from here.

---

## 6. Network outsourcing (3.0 ladder, not built now)

The lab becomes an ordinary Network client of the partner for one step:
1. On a job step, the lab chooses Partner as the doer, plus the files and
   teeth.
2. Wivo sends a `WivoOrderV2` with **the job code as `patient_ref`** and the
   note checked against naming the patient.
3. The partner quotes, works and marks the order sent, all as today.
4. The lab approves the quote and marks **Received**: the step is done, the
   job moves on, and the partner's price becomes the job's cost line.

The lab's internal steps stay invisible to the partner and to the lab's own
clients. The lawyer's data map gets a line for lab-to-lab orders.

---

## 7. Permissions (K)

**Today:** seeing orders is `jobs.read` or `jobs.write`; accepting, quoting,
setting a price and rejecting need `jobs.write`; messaging the client needs
`jobs.read` or `jobs.write`. Network settings and connecting or ending a
client are owner only.

**2.3.3:** a new key `network.orders` (see, accept, price, message, mark
sent):
- owner, admin (`ADMIN_PERMISSIONS`) and the secretary preset have it;
  others only when granted;
- sql/158 grants it to existing secretaries (people with exactly the
  secretary preset), and **prints who loses access**;
- the release notes list those people too.

---

## 8. Scheduling (later)

**Ready now:**
- steps in order, with doers;
- `duration` per library step (2.3.4);
- "My steps" queues.

**Later:**
- `person_availability` and `absence`;
- a pure `estimateReady(steps, durations, calendars, queues, today)` in
  `shared/schedule/`, computed on demand;
- it shows in the new job form ("Ready about …", a warning past the due
  date), on the job card, in the booking/secretary view (C3), and in
  treatment plans.

Dates only; never a treatment suggestion.

---

## 9. Risks

1. **Payroll.**
   - Additive model; byte-identical tests; one line per step and round.
   - The double-pay warning comes with the first table rate.
2. **Old builds.** An old build's Payroll does not show step lines: a payout
   made there leaves them unpaid, to appear in a newer build. They are missed,
   not doubled. Raise the minimum version once every machine has 2.3.2.
3. **Pay month shifts:** step done ≠ job finished.
4. **Work types are keyed by name.** Renaming a type orphans its step rates,
   as it already orphans worker rules. Rename should update both (later).
5. **The Add Job rewrite (2.3.5)** replaces the most used screen. The old
   Production and Order details move into steps 1 and 3.

---

## 10. Tests

- **Golden:** the existing earnings tests stay green, unchanged. A new test
  gives the same jobs, rules and payouts with and without step lines; the
  output is identical when there are none.
- **`shared/workflow/stepPay.test.ts`:**
  - lookup order, units, the per-job maximum;
  - the split in cents;
  - a skip pays nothing;
  - a redo pays once, or twice with pay-on-redo;
  - double-pay detection and the move-to-table groups.
- **`sql/test/stepPay.test.ts`:**
  - the snapshot (old stages stay off; new jobs on; a job without a rated
    type stays off);
  - the line at done, with the fixed rate;
  - payee chain, split and rush;
  - a later rate change leaves the line as it is;
  - mark done and a later move keep `done_by`;
  - reassign, void and add, all refused once frozen;
  - RLS: a worker sees only their own lines, another clinic nothing;
  - convert to step;
  - MFA and anon tests.
- **The worked examples** of §4 as SQL tests.

---

## 11. Releases

| Version | Theme | Migration | Size |
|---|---|---|---|
| **2.3.2** | Step pay, the pay rates table, Payroll in three tabs, Mark step done, Convert to step | 155 | L |
| **2.3.3** | Work type → workflow, several items in one job; `network.orders` | 157, 158 | M |
| **2.3.4** | Try-in steps; board B, My steps, doctor on cards | 159 | M |
| **2.3.5** | Add Job, tooth-first, desktop | – | L |
| **2.3.6** | Add Job on the phone, Quick jobs, the Network order form on the new picker | 160 (optional) | M |

docs/ROADMAP-2.5.md block B is renumbered: these come first, and its old
2.3.2–2.3.12 are now 2.3.7–2.3.17.

---

## 11a. 2.3.2: built so far (on `testing`, not released)

**Done:**
- **sql/155** with `sql/test/stepPay.test.ts` (25 tests: the Dentiks
  examples, redo, payees, split, rush, snapshot, exceptions, freeze, RLS,
  Convert to step, SQL against TS on 60 random cases). The schema check is
  regenerated.
- **The engine:** step lines are added on top (`lib/earnings.ts`); backlog
  months include them. `jobsPaidTwice` drives the per-line double-pay note.
- **Payroll in three tabs:**
  - **People:** the person card with "How X is paid" in sentences and
    "Hourly, monthly and % pay". On step lines: give to someone else, remove
    with a reason, plus the "job cancelled" and "also paid by a rule" notes.
  - **Pay rates (PayRatesCalm):** the table with Default and "Redo pays",
    own rates, double pay (T), "move to the clinic table" (Q), and "How pay
    is counted".
  - **Payouts:** exports, cancelled-job lines, payouts by month.
- **"Done" / "Done → next step"** on the job's step bar, desktop and phone.
- **Convert to step:** the dialog on each work type card in Settings →
  Prices, and archived types hidden from new work (wizard, job page, phone,
  client prices, client catalogue).
- **The Contrast theme:**
  - tokens in `styles/index.css` (page shell `.theme-page`, surfaces reset),
    ≥ 4.5:1 pairs noted there, and low-contrast warning colours remapped;
  - Settings → Interface offers Light and Contrast, with the rest under
    "More themes";
  - the choice is saved on the profile (`ui_prefs.theme`) and applied on
    sign-in, the phone included;
  - the phone header follows the chrome tokens.
- **Settings cards:** a clear title and roomier padding for every card
  (`.settings-cards`).

**Still to do before 2.3.2 ships:**
- **Settings:** inner boxes inside cards still exist in the older groups
  (Calendar's mode switch, Prices' tier and cost lists, Interface's text
  sizes); turn them into divided rows.
- **Screenshots of both themes**, desktop and phone, after sql/155 is on a
  database that can be signed into (see the report).
- **What's new**, the version bump, and the minimum version once every
  machine has 2.3.2 (risk 2).

**Kevin's steps for sql/155 and 156 (test copy only; 155 is already run):**
1. In the SQL Editor, run `sql/156_step_rate_write.sql` whole. (A project that has not run 155 runs it first.)
2. As a separate query: `notify pgrst, 'reload schema';`.
3. Run `sql/maintenance/check-step-pay.sql` (read only): every row of the
   first result is `ok`, and each owner `may_write_step_rates`.

## 12. Decisions (answered 2026-11-29)

| # | Question | Answer |
|---|---|---|
| 1 | Steps per job or per item | Per job, with item coverage |
| 2 | E | Keep worker rules, prove by test |
| 3 | Who a step pays | People → Started → Done |
| 4 | When step pay is earned | When the step is done; cancelled jobs fixed by hand, with a warning on payout |
| 5 | Convert: customer price | Becomes an option with an extra price |
| 6 | Board | B, with A as a view |
| 7 | `network.orders` | Owner, admin, secretary; others when granted; list who loses access |
| 8 | Order | Before ROADMAP 2.3.x (renumbered); H to 3.0 |
