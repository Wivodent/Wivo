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
  Mark as missing, Copy from…, Remove from case, Reset these teeth.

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
- sql/163 (built 2026-11-30) grants it to existing secretaries (people with exactly the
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

---

## 13. Add Job step 2 bottom and the case flow (Kevin, 2026-11-30)

Canvas boards: **AddJobBottom** (quick-job tiles) and **JobFlow** (the flow
view). This section adds to the plan above; it builds on its step model (§2:
`job_stage` with `work_item_ids`, step pay per row) and does not start a
second one.

### 13.1 What is asked

- **A. Add Job, step 2, below the chart:**
  1. Quick jobs as **tiles**: icon, name, one-line hint; a jaw-specific job
     has Upper / Lower inside its tile.
  2. **"Whole case" goes.** Stump shade (ND1–ND9, a compact swatch row),
     glaze and texture move into the item editor, under a collapsed
     **More**. With several items, "Same for all items" is on by default.
  3. In its place, **the case flow**, built from the items as they are
     added. Each item follows its work type's steps and default doers. Steps
     that several items share with the same doer are one node; where the
     steps or the doers differ it branches, and it merges at a shared step.
     It is edited in place: click a node to change the doer, skip it, add a
     step after it, "Do together with…" (merge) or "Split". It follows every
     change to the items.
  4. **Step 3 (Review)** shows the same flow, read only, with the due date.
- **B. The job page:**
  1. A **Flow** view (default for a job with several items) beside
     **Simple** (today's bar, default for one item). A node shows the step's
     icon and name, its items' colour dots, its doer, and its state (done,
     now, waiting, skipped), with **Done** on the current nodes. Connectors
     take the item's colour, solid where reached and dashed where not. Above
     it: "3 of 8 steps done", a progress bar, Now / Next.
  2. **Edit flow**, with the same editing as Add Job.
  3. **The phone:** a vertical list with its branches side by side.
  4. **The board:** the job stands in the column of its earliest unfinished
     node; the card shows parallel progress ("Milling 1/2"), and its chips are
     grouped ("Laminaat ×2 · Kroon").
- **C. Pay:** the existing job steps with item coverage. Each node pays its
  doer for the teeth / units of the items it covers. Single-item totals do
  not change (tested). Room is left for a Network partner as a node's doer
  (3.0), not built.

### 13.2 The decision: a node is a step row (Kevin, 2026-11-30)

A job may now hold **the same step more than once** (Design for the veneers
by Mari, Design for the crown by Jaan), and **several steps can be current at
once** (Layering and Milling). Asked as hard to undo, answered: **nodes are
`job_stage` rows.**

- A **node** is one `job_stage` row: its step (`stage_key`), its place
  (`position`), the items it covers (`work_item_ids`), its people
  (`job_stage_person`), and its own skipped / started / done.
- **Nothing stores the lines between nodes.** Each item's path is the nodes
  that cover it, in position order. Where two items' paths share a node they
  run together; where they part, the flow branches; where they meet again, it
  merges.
- A **flow job** is a job whose rows carry `work_item_ids`; every job made
  before this has none and keeps today's rules exactly.
- **Now:** a node that is not done or skipped, and whose earlier nodes on
  every covered item's path are done or skipped. There can be several.
- **`jobs.status`** stays, and always names the step of the **earliest
  unfinished node** (or the last node when all are done). The board columns,
  the notifications, the reports and older screens keep reading it.
- **Older builds** can read a flow job but cannot move it: the database
  refuses a move by step name on a flow job, with a clear message. The
  minimum version is raised when this ships (docs/MIN-VERSION.md).

### 13.3 Building the flow (shared/workflow/flow.ts, pure)

**Each item's steps:**
- the item's work type's workflow (`WorkType.workflowId`), else the job's
  template (chosen in the wizard, else the clinic's default);
- worked out with **the item's own facts**: its method (milled → "mill",
  printed → "print") and its implants, with the job's impression and model;
- the doers as today (`materialiseTemplate`): the template's people, the
  orderer on an orderer step, else the clinic's default people for the step.

**From items to nodes:**
1. The steps are put in one order: each item's own order is kept, and the
   clinic's step order breaks ties.
2. **Split by default** (Kevin, 2026-11-30): every item has its own node
   for every step, in its own lane. Items share a node only when put
   together by hand: "Do together" (the link offered between two nodes of
   the same step with the same doer, or "Do together with…" in the node's
   editor) gives them one group; "Split" takes it away. A skipped step stays
   in its item's lane.
3. Positions follow that order.

**Edits are kept per item** (`flowSteps[itemId]`): the item's work type and
its steps, each with its doers, skipped, and an optional group. So:
- a new item gets its work type's steps and joins the shared nodes;
- a removed item leaves;
- an item whose steps were made from something that changed (its work type
  or method, the template, a switch, an answer on step 3) is made again from
  its new defaults, and every edit made by hand (the item keeps the defaults
  it was made from, so an edit is what differs) is carried over where its
  step still is;
- an edit whose step the new defaults do not have is never dropped silently:
  the item keeps its steps, and the flow names what would be lost and asks
  **Keep my edits** / **Rebuild** (Kevin, 2026-11-30);
- every other edit stays.

**The edits, on a node:**
- **Doer:** every covered item's step gets the new people. Nodes never join
  by themselves: with the same doer, the flow offers "Do together".
- **Skip / Take back:** marks the step skipped on the covered items.
- **Add a step after:** the step goes into each covered item's list after
  this one, with its default doers.
- **Do together with…:** another node of the same step: one group, this
  node's doers.
- **Split:** one node per item.

**Layout:** a node's column is one more than the furthest column of the
nodes before it on any of its items' paths. Each item has its own lane (row);
a shared node sits between its items' lanes. The drawing fits the width it
has: compact nodes, scaled down to 60 % if needed (then it scrolls).

**Colours:** a one-item node is tinted with its item's colour; a shared node
is neutral with a thin strip of its items' colours; the step icon has the
step's colour. Done: a green tick; now: the accent border and a shadow;
waiting: plain; skipped: light red, a dashed red border, "Skipped" in red. A
connector joins consecutive nodes of an item's path, in the item's colour;
one shared by several items is grey. It is solid when the earlier node is
done or skipped, dashed when not.

### 13.4 Database: sql/159_case_flow.sql

- `job_stage_key_unique` is **dropped**. In its place, an index on
  `(job_id, stage_key)` and a check that `work_item_ids` is null or not
  empty.
- **`create_job(p_job, p_switches, p_flow)`:** a third argument with the
  flow's nodes in order: `[{stage_key, items[], people[], skipped}]`. The
  insert trigger writes these nodes instead of the template's plan. The
  two-argument form stays.
- **Node functions, by row id:**
  - `start_job_node(p_stage)`;
  - `mark_job_node_done(p_stage)`, for the node's people or the owner; on a
    job with nobody on its steps, `jobs.write`. Only a node that is now;
  - `set_job_node_people(p_stage, p_people)`;
  - `set_job_node_skipped(p_stage, p_skipped)`;
  - `save_job_flow(p_job, p_nodes)`: Edit flow. Nodes not yet done are
    rewritten in one go (kept by id, new ones added, removed ones dropped).
    Done nodes stay exactly as they are; a list that leaves one out is
    refused. Allowed for whoever may edit the job's steps
    (`may_edit_job_stages`).
- **Status:** after any of these, `jobs.status` is set to the earliest
  unfinished node, under a flag the move trigger and the move guard accept.
- **The step-name functions on a flow job:**
  - `mark_job_stage_done` and `start_job_stage` act on the earliest
    unfinished node of the job's step, so an older build's Done still works;
  - `move_job_stage`, and a direct change of `status`, are refused;
  - `set_job_stage_people`, `set_job_stage_skipped` and `add_job_stage`
    refuse a step the job holds twice.
- **Notifications:** a node that becomes current tells its people "your
  turn", as a move does today.
- **Pay:** unchanged. Each node is a row, and `step_pay_amount` already pays
  only the items in `work_item_ids`.
- **Read-only check:** `sql/maintenance/check-case-flow.sql`.
- Each function ends with `lock_anon_functions()`, and the schema check is
  regenerated.

### 13.5 Screens

| | Where | What |
|---|---|---|
| A1 | `case/QuickJobs.tsx` | A tile grid. A jaw job shows Upper / Lower (and Both) as buttons inside its tile; partial denture asks for teeth as now. |
| A2 | `case/CasePanel.tsx` ItemEditor | **More** (closed by default): stump shade as an ND1–ND9 swatch row with "Not needed", glaze, texture. With several items, "Same for all items" (on) edits the job's values. Off, the item keeps its own (`finish` on the work item), shown in Case details and added to the job's description. The "Whole case" card goes. |
| A3 | `case/CaseFlow.tsx` (new) | Below the chart: the flow, built live. A node opens a small editor: doer, Skip, Add step after, Do together with…, Split. |
| A4 | Review | The same flow, read only, with the due date above it. |
| B1–B2 | `JobDetail/JobFlowView.tsx` (new) | Flow / Simple switch. Simple is today's `JobStageBar`. Done on current nodes (`mark_job_node_done`). Edit flow saves with `save_job_flow`. |
| B3 | `mobile/MobileJob.tsx` | A vertical list; nodes of one column side by side. |
| B4 | Board `JobCard` | Grouped chips; "Milling 1/2" when the job's step has several nodes. A flow job's card is not dragged (its nodes are marked done). |

**Preview:** flow states on the dev chart preview page (two items with a
branch, all shared, one done and one now, the phone list).

### 13.6 Tests

- **`shared/workflow/flow.test.ts`:** building (shared, branch, merge, the
  same step with two doers), every edit, the live rebuild when items change,
  now / next / progress, the layout columns.
- **`sql/test/caseFlow.test.ts`:**
  - `create_job` with a flow;
  - two nodes of one step;
  - only a current node can be marked done;
  - status follows the earliest node;
  - `save_job_flow` keeps done nodes and refuses dropping one;
  - the old functions on a flow job;
  - permissions and RLS;
  - pay: each node pays its own items' teeth, and a one-item job created with
    a flow pays exactly what it pays without one.
- **The screens:** server-rendered smoke tests for tiles, More and the flow.

### 13.7 Building order

1. This plan.
2. Tiles and More (A1, A2).
3. `flow.ts` and its tests.
4. sql/159 and its tests.
5. The flow in Add Job and the review (A3, A4); `create_job` with the flow.
6. The job page, the phone and the board (B).
7. The preview states, What's new.

Each step is a commit on `testing`. Kevin runs sql/159 on the test copy (the
steps in 13.8).

### 13.8 Built (2026-11-30, on `testing`, not released)

- **Built:** every step of 13.7 is done.
- **What the database does differently from 13.4:**
  - **Audit:** Edit flow is logged as `stage_edit` with
    `{change: 'flow', nodes: n}`; the log reads "Steps edited (n steps)".
  - **Status when all is done:** the last node not skipped.
  - **More refusals:**
    - an item with the same step twice;
    - more than 200 nodes;
    - an id listed twice, or one from another job;
    - skipping a job's last unskipped node.
  - **Done nodes in Edit flow:** a done node keeps its people; only its place
    can change.
  - **Pay snapshot:** a node's `step_pay` is fixed when the row is made, and
    is not worked out again when Edit flow changes its items.
  - **Node functions on old jobs:** they also work on an old job, with
    today's rules.
- **A move refused on a flow job:** errcode `55000`, "This job's steps are
  marked done one by one". The app says to open the job and press Done on the
  step.
- **Not yet built:**
  - Undo in Add Job covers the case, not flow edits.
  - "Do together with…" across different steps.
  - Moving a flow job back to an earlier step (a redo after a try-in) is not
    there yet; it belongs with try-ins (§2.6).

**Kevin's steps for sql/159 (test copy only):**
1. In the SQL Editor, run `sql/159_case_flow.sql` whole, once.
2. As a separate query: `notify pgrst, 'reload schema';`.
3. Run `sql/maintenance/check-case-flow.sql` whole (read only). It gives one
   row per clinic, and every row must show:
   - `one_step_once_gone` = true and `items_check` = true;
   - `flow_functions` = 9;
   - `status_off` = 0 and `steps_on_lost_items` = 0;
   - `flow_jobs` and `repeated_steps` = 0 until the app makes flow jobs;
     after that they may be above 0, but `status_off` stays 0.
4. When the release with the flow ships, raise the minimum version
   (docs/MIN-VERSION.md): older builds cannot move a flow job.


---

## 14. Talk per step, and the job page in tabs (Kevin, 2026-11-30)

Canvas board **JobChat**. This builds on the job's conversation as it is
today (`JobThread`: the job's channel in `messages`, `job_thread` /
`post_job_comment`, a question as a card flag) and on the flow (§13). It is
not a second chat.

### 14.1 What is asked

1. **A thread per step.** Every flow node shows a speech bubble with its
   message count. Clicking a node opens its **step thread** in a panel on the
   right:
   - a header: the step, its items, its state and its doer;
   - **People on this step:** the doer, the previous step's doer and the next
     step's doer, notified on their own;
   - the **handover card** from the previous step;
   - the messages, and a composer.
2. **@mentions** everywhere (the job conversation and the step threads): the
   team in an autocomplete. The person mentioned is notified (desktop and
   phone, through today's notifications), and the mention is highlighted.
3. **Mark done with a handover:** Mark done offers an optional note and a
   photo or file for the next person. It lands as "Handover from <step>" at
   the top of the next node's thread, and that node's doer is told. The phone
   too. Skipping is still one click.
4. **Files sent in a step thread belong to that step,** and still show in the
   job's Files, with a step tag.
5. **"Comments and questions" becomes "Conversation":**
   - every message, each with a chip for its step;
   - filter chips: All · Whole job · each step · @ Me;
   - the composer says "Posting to: Whole job / <step>";
   - "Ask as a question" keeps its card flag.
6. **Team only.** Step messages are never shown to a partner on a shared job,
   nor to Network clients (they keep their own Messages). Every existing
   comment reads as a Whole job message, with no change to its row.
7. **The job page** (from the FUL-26-0135 report):
   - the flow (or the Simple bar), with Mark done, always at the top;
   - beside "Add revision", the tabs **Details · Conversation · Files ·
     History**:
     - Details is today's job details, production, price, payment and cost;
     - Conversation has an unread count, and an @ badge when I am mentioned;
     - Files and History show their counts;
   - the tab chosen is remembered per person;
   - on the phone, the same tabs as a segmented control.

### 14.2 Database: sql/160_step_threads.sql (Kevin runs it)

- **`messages`**, every column added is optional, so no existing row
  changes:
  - `job_stage_id` (the node; `on delete set null`) and `stage_key` (the
    step, kept for the tag even if Edit flow removes the node);
  - `mentions uuid[]`, the team members named;
  - `kind`: 'comment' or 'handover'; and `handover_from`, the node it was
    handed from, with its step key.
- **`job_file.job_stage_id`:** the step a file was sent on.
- **New notification kinds:** `mention`, `step_message`, `step_handover`.
- **`post_job_message(job, body, question, file, stage, mentions)`:**
  - A step message is the clinic's own: a partner's call is refused, and
    a partner never reads one.
  - The people mentioned are told (`mention`). On a step, the step's
    people and the doers of the step before and after it on its items'
    paths are told too (`step_message`), each person once and never the
    author.
  - `post_job_comment` stays as it is, for older builds.
- **`mark_job_node_done_handover(stage, note, file, mentions)`:** marks the
  node done (`mark_job_node_done`), then puts the handover on each node that
  comes next on its items' paths and is not skipped, and tells their people
  (`step_handover`).
- **`job_thread`** also returns each message's step, kind, handover and
  mentions. A partner gets only Whole job messages, as before.
- A read-only check, and the tests: partner visibility, the right people
  told, the handover on the right nodes, files tagged, refusals, and the old
  functions unchanged.

### 14.3 Screens

- **`JobSteps` at the top of the job page**, above the tabs, always shown.
  Flow nodes show their message count; a click opens the step thread.
- **Tabs** (`JobPageTabs`): Details · Conversation · Files · History. The
  last tab is kept per person and device. On the phone, a segmented control.
- **Conversation** (`JobConversation`):
  - filter chips;
  - each message shows its step chip, its handover card and its mentions
    highlighted;
  - a composer with a "Posting to" picker, @ autocomplete, attach, and "Ask
    as a question";
  - the step thread is the same component, held to one node, in a side panel.
- **Unread:** messages from others since I last opened the Conversation tab.
  It is kept per person and device; the @ badge counts the mentions of me
  among them.
- **Mark done** (the flow and the step bar) opens a small form, with a note
  and a file for the next person. Skip stays one click.
- **Files:** a step chip on files sent on a step.

### 14.4 Order

1. sql/160 and its tests.
2. The tabs and the top bar.
3. Conversation, the step thread, mentions.
4. The handover.
5. Files tags.
6. Light / Contrast, the four languages, keyboard.

Commits on `testing`.

### 14.5 Built (2026-11-30, on `testing`, not released)

- **Built:** everything in 14.1 and the FUL-26-0135 fix (§14.6).
- **What the database decided** (sql/160):
  - A partner is refused when it posts on a step or mentions anyone (42501).
  - "Previous" and "next" pass over skipped steps. A handover's next step
    is neither done nor skipped.
  - On the last step, the handover stays on that step's own thread, and only
    the people mentioned are told.
  - Pressing Mark done again on a done step hands nothing over a second time.
  - A step message's step, kind and mentions can't be changed afterwards.
  - The next step's people get both "your turn" and "handover".
- **Kept as they are, for now:**
  - A doer who may not add files (no `jobs.write`, `files.write` or a step
    on the job) can't attach a file to a handover.
  - A mention can name anyone in the clinic, even someone who can't open the
    job.
  - Unread is counted per person and device (local), not across devices.

**Kevin's steps for sql/160 (test copy only, after 159):**
1. In the SQL Editor, run `sql/160_step_threads.sql` whole, once.
2. As a separate query: `notify pgrst, 'reload schema';`.
3. Run `sql/maintenance/check-step-threads.sql` whole (read only). Every row
   must show:
   - `columns_present`, `kinds_allowed` and `reads_steps` = true;
   - `step_functions` = 5;
   - `partner_can_see_step_messages` = 0 and `step_off_job` = 0.
   `step_messages`, `handovers` and `files_on_steps` stay 0 until the app
   posts on steps; `messages_node_gone` may be any number.
4. Deploy the send-notifications Edge Function again: it has the e-mail
   subjects for the three new notices.

### 14.6 FUL-26-0135: the step bar grew on every toggle (2026-11-30)

- **On screen only, nothing written.** A flow job holds a step once per item.
  The Simple view's bar keyed its entries by the step's name, so React kept
  stale copies each time the list changed. "Hide skipped stages" only shows
  or hides; it never called the database.
- **Fixed:** the bar names each entry by its row. On a flow job, people and
  skips go to the node.
- **Tests:**
  - a browser test toggles hide / show and Simple / Flow 30 times each, and
    checks that the steps stay the same and nothing is written;
  - SQL tests repeat every step write 20 times, and the rows stay the same.
- **To confirm on the test copy:** run
  `sql/maintenance/check-stage-duplicates.sql` (read only). It should return
  no rows. If it returns any, nothing is removed until they are looked at; a
  cleanup migration would follow.

### 14.7 Files by the doer, and mentions only of people who can see the job (Kevin, 2026-11-30)

1. **The doer of a step may attach files to their own step's thread and
   handover**, even without the general add-files permission.
   - The upload names its step (`register_job_file(..., p_stage)`), and the
     file carries that step.
   - A done step is allowed (the handover file lands right after Mark done);
     a skipped one is not.
   - A partner can never name a step.
   - A new version of a file still needs Edit jobs.
2. **@mentions offer only people who can open the job.**
   - Someone in the team who cannot is said apart: "X can't see this job",
     with **Give access** for whoever may grant it (the owner, an admin, or
     whoever may edit the job's steps).
   - Access is to that one job (`job_viewer`): it can be read, never changed.
   - The mention is kept on the message, but nobody is told until they have
     access. Giving access then delivers their waiting mentions, once each.
   - There is no "remove access" yet.

**Kevin's steps for sql/161 (test copy only, after 160):**
1. In the SQL Editor, run `sql/161_step_files_and_mention_access.sql` whole,
   once.
2. As a separate query: `notify pgrst, 'reload schema';`.
3. Run `sql/maintenance/check-mention-access.sql` whole (read only). Every
   row must show:
   - `viewer_table`, `viewers_open_jobs`, `slots_follow_steps` and
     `only_openers_told` = true;
   - `functions_161` = 11 and `register_file_forms` = 1;
   - `viewers_off_clinic` = 0.
   `viewers` stays 0 until someone uses Give access; `viewers_who_left`,
   `waiting_mentions` and `files_by_doers` may be any number.

### 14.8 From testing (Kevin, 2026-11-30)

1. **Step 3:** "Who makes what" (technician / designer) is gone for a case.
   - The job's `assigned_to` and `designed_by` are filled from the flow
     (`flowDoers`): the design steps' doer is the designer, the other steps'
     doer the technician; with several, the one on a current node, else the
     first.
   - They are set at creation, and again whenever Edit flow is saved.
   - Production details on the job page shows the flow's people.
2. **"Same for all items" in the item editor** also covers shade, material,
   method and machine (`CaseItem.own`; `setSharedField`, `setFieldOwn`).
   - An edit reaches every item of the same kind that shares the field, and
     each picks its work type again unless it was chosen by hand.
   - Unticking keeps this item's value as its own; ticking again takes the
     shared value.
3. **The job page scrolls as one page:** the flow is no longer pinned and
   has no height cap; it scrolls away with the rest. The same goes for Add
   Job steps 2 and 3.
4. **Nodes are larger,** and a step's name and a person's name may take two
   lines each: nothing is cut.
5. **The Conversation looks like a messenger:**
   - mine on the right in the accent colour, others on the left with face
     and name;
   - bubbles at most 70 % wide, the time under each;
   - one person's consecutive messages grouped;
   - a small step chip in the bubble;
   - handovers stay full-width system cards.

### 14.9 From testing, second round (Kevin, 2026-11-30)

1. **The job page has the flow only:** the Simple view and its switch are
   gone (JobStageBar removed). A job whose items are not split is one line
   of steps. "Hide skipped steps (n)" is a checkbox on the flow while it has
   skipped nodes; Edit flow always shows every node.
   - A job made before the flow keeps Mark done on the step it is at; it is
     moved on from the board as before. Its old Next / Back, "I started" and
     Add stage buttons were on the Simple bar and went with it.
2. **Files say where each came from** (team only, never a partner):
   - a chip for the step in that item's colour ("Disain · Veneer 13–11"),
     or Whole job;
   - "from the Disain thread", which opens that thread: the thread of the
     message that brought the file (a handover's file is on the step done,
     its message in the next step's thread); "from the Conversation" for a
     Whole job message;
   - filter chips by step, as in Conversation, beside the type filter.
3. **The board in Contrast:** the columns grow with their cards (an inner
   row as tall as the tallest column, at least the window); the column
   background no longer stops at the window's height.
4. **3D teeth are off** (`SHOW_3D_TEETH` in config/features.ts): no 2D/3D
   switch anywhere, a stored 3D choice is drawn as 2D. The code stays.
5. **The mouth map has no white card:** it sits on what is behind it. Its
   numbers, legend and Right / Left use the `--c-map-*` tokens: dark on a
   light page, card or panel, light on Contrast's navy page (≥ 4.5:1 on
   all of them).
6. **A tooth in an item, its own actions first:**
   - the menu: Implant on this tooth (implant bridge, bar) and Pontic,
     Missing, the work type's options as toggles, Remove from item (a bridge
     only from its ends), Copy from…; a divider; Change to… with the
     restoration types; then Edit / Remove this item. A tooth without an
     item keeps the list as before.
   - the right panel: Select with teeth all in one item opens that item's
     editor with their options on top (Pontic / Implant on this tooth,
     Missing, Remove from item), not "What are they?". Done editing lets go
     of the teeth too.
   - A plain bridge has no "Implant on this tooth": its abutments are
     natural teeth, so an implant there would need an implant bridge
     (Change to… → Implant bridge).

### 14.10 Start, Undo done and Add step for every job (Kevin, 2026-11-30): sql/162

Decided by Kevin: old jobs keep what their step bar had, on the flow. For every job, old and new:

- **Start** next to **Mark done** on the current node (`start_job_node`, sql/159). Who started is what step pay falls back on: people → Started → Done. A node shows "Started by …" afterwards.
- **Undo done** on a done node (`undo_job_node_done`, sql/162):
  - Who: its doer, its people, the owner or an organisation admin.
  - Only the last done node of its path: nothing later on its items may be done ("Undo the later step first").
  - What it does: the job goes back to that step. On an old job, it moves back to it. It is logged in History as "done undone".
  - Pay: a line not yet in a payout is removed (voided, reason "Undo done"). A line already paid is left and flagged (`job_step_pay.undone_at`). Payouts lists it under "Paid steps that were undone", and Payroll marks the line.
  - Asked first, on the page.
- **Mark done on an old job** moves it on to the next step that is not skipped (the old bar's Next). The last step is only marked.
- **Edit flow (with Add step) on old jobs too.** Saving turns the job into a flow job. The steps it was past that carry no done mark are marked done first, without pay, so the job never jumps back to its first step.
- **Bridges without implants, and the Contrast grey panel in Add Job:** fine as they are (Kevin).
- **The technician and designer from the flow** leave the final step (the clinic's last, "Valmis") out (`flowDoers(…, finalKey)`).
- **New items take the "Same for all items" values:** an item just made with an empty shade, material, method or machine takes the value its sharing siblings have, and its work type is worked out again (`takeSharedFields`, `withSharedFields`). A value the brush gave it is kept.

Tests: sql/test/undoStepDone.test.ts. Read-only check: sql/maintenance/check-undo-step-done.sql.

### 14.11 Wivo Network with the case model, before the Dentiks release (Kevin, 2026-11-30): sql/163

**Already fine (audit):**
- One job per v3 order with one work item per case item (sql/158).
- Quotes for "on request" types and custom requests, approved by the client.
- What the client reads (`client_order_detail`, `client_orders`): its own order, messages, files, price and a high-level state only. No step, parallel node, doer or pay.
- Fitted / Needs adjustment and ratings.
- Client messages stay in `client_order_message`, never in a step thread.
- E-mails to the client in its language (`network_client.language`, en / lv / ru / et).
- Credit notes copy lines.

**Fixed:**
1. **`network.orders`** (§7): seeing, accepting, quoting, pricing, rejecting and messaging orders need it (`may_handle_orders`, `may_decide_orders`).
   - Owners and admins have it without a grant; so does the secretary preset. The migration gives it to everyone whose grants are exactly the secretary preset.
   - The Orders page and the sidebar entry follow it. Mark as sent stays on `jobs.write`.
   - `sql/maintenance/check-network-case-orders.sql` lists **who loses access** by name.
2. **Accept builds the flow.** The lab app builds it as Add Job does (`lib/orderFlow`): each item's work-type template, else the template chosen, else the default, with default doers.
   - The flow is sent with Accept, and with a Quote (`client_order.quote_flow`, used when the client approves).
   - Items are named by their place in the order and become the job's item ids (`order_flow_nodes`).
   - Older builds and databases: the template plan, as before.
3. **Prices above 0.** Accept and Quote refuse 0 (the old Accept price-0 bug). A case order never becomes a job without a price.
   - Each item's price (the client's price list and discount) is sent when the item prices add up to the price, and kept on the work item (`hind`).
4. **Invoices:**
   - Manual (`invoiceCandidates`) and automatic (sql/163 `auto_invoice_make`): one line per item with its teeth and price, when the items' prices add up to the job's.
   - Otherwise one line for the job, as before.
   - LV/EE formats and credit notes unchanged.
5. **Ready on a flow job:** every step done or skipped counts as ready, even when the flow does not end on the clinic's last step (`job_work_ready`). The client is told (`client_flow_ready_notice`).
6. **Files from the client:**
   - `job_files()` says `from_client`, and Files tags them "From client".
   - A file the client sends after Accept now lands in the job's Files too (`client_file_to_job`).
7. **The client's order screen** shows a case order on the mouth map, read only, with its items (`ClientCaseView`): kind, teeth, work type, options, pontics, implants, shade, material and note. In en / lv / ru / et; the Network languages test covers it through its imports.

**Not in scope:** a flow step handed to a Network partner (3.0).

Tests:
- sql/test/networkCaseOrders.test.ts, sql/test/autoInvoicing.test.ts (per item);
- src/renderer/src/lib/orderFlow.test.tsx;
- networkOrderPrices.test.ts, invoiceCandidates.test.ts, jobFilesSteps.test.tsx, shared/permissions.test.ts.
