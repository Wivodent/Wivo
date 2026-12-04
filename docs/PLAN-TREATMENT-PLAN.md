# Treatment plan: build, options, visits and payment, accept

**Status: plan, with Kevin's decisions of 2026-12-02 (§15). Release 1 (§12
steps 1–4) is built on `testing` (docs/BUILD-LOG.md, step 5.1); sql/174 and
sql/175 are written, not applied. Release 2 (§12 steps 5–6) is built on
`testing` (docs/BUILD-LOG.md, step 5.2), with sql/176 (the PDF as a recorded
export), written, not applied. The migrations are renumbered: the plan's
170–173 are 174–178, because self-serve onboarding took 170–173 and the PDF's
export kind took 176; release 3's are 177 and 178. Release 3 (§12 steps 7–8)
is built on `testing` (docs/BUILD-LOG.md, step 5.3), with sql/177 (visits,
steps, payments, `link_plan_job`) and sql/178 (accepting, versions,
cancelling, invoicing a visit), written, not applied. Release 4 (§12 steps
9–10: jobs at the scan visit, "Show plan", "Plan on 21") is built on
`testing` (docs/BUILD-LOG.md, step 5.4) with no migration; the four releases'
migrations are 174, 175, 176, 177 and 178, applied in that order.**

**The boards:** PlanBuilder, PlanOptions and PlanVisits on the design canvas
(claude.ai/artifact/HbCQZ9Wyj6NJQbEKbyc8ot).

**On the ladder:** in 2.5, after self-serve onboarding's steps 1–5
(docs/PLAN-SELF-SERVE-ONBOARDING.md §13), as four releases (§12;
docs/ROADMAP-2.5.md, T4).

**Read with:**
- docs/VISION.md (step 1, "Treatment calculator and booking fee", and the
  locked rules);
- wivo-2.0-spec.md (phase 4, "Raviplaani kalkulaator ja broneerimistasu");
- docs/PLAN-PATIENT-CARD.md (migration item 6);
- docs/AGREEMENTS.md §2 (signing, hashes);
- docs/PATIENT-PORTAL.md §5 (the patient confirms later, in the portal);
- docs/WORK-STEPS-PLAN.md §8 (`estimateReady`, later);
- docs/STOCK.md §9.

---

## In short

1. **The doctor decides the treatment. Wivo only adds up prices and times**
   (locked). Wivo has no suggestions, no diagnosis, no defaults with clinical
   meaning, and nothing that ranks options. §1 lists what this means on each
   screen.
2. **Prices come from the clinic's one patient price list:** Settings →
   Patient price list (`clinic_settings.public_services`), the list online
   booking and the website already use (decision 1). It is extended with
   what a plan needs:
   - a per-tooth or per-unit price;
   - the materials, and who makes each one (in-house, or a partner with its
     extra days);
   - the work type a job gets;
   - the patient's words in four languages;
   - the kinds of its existing visit steps.

   None of the new fields is ever shown on the website (§5.1).
3. **A plan has options A, B and C.** Each option has items: a treatment, the
   teeth, the material, the shade or "decide later", and a price. These are
   stored in rows, and the case part reuses Add Job's `CaseItem` shape
   (§5.3–5.4).
4. **The arithmetic lives in pure functions** in `shared/plan/`:
   - totals and the package discount;
   - the estimated visits and the earliest ready date;
   - splitting an option into visits;
   - the payment schedule and the deposit.

   They are tested against the boards' own numbers (§6).
5. **The plan has five states:** draft → presented (the PDF given to the
   patient) → accepted (frozen, hashed, visits booked, deposit invoiced).
   - Every PDF handed out is kept as a snapshot.
   - Changing an accepted plan makes a new version; the accepted one stays
     (§5.2, §5.7).
6. **Jobs are made at the scan visit,** from the plan's items, through Add
   Job, pre-filled with the patient, case, material, shade, deadline and
   partner. The doctor confirms each one. A partner gets the work and never
   the patient, as today (§8.4).
7. **A new paid licence module, `treatment_plans`** (decision 2), with the
   permissions `treatment_plans.read` and `treatment_plans.write`:
   - owners, admins and doctors read and write;
   - secretaries read;
   - technicians get nothing.

   Plans are health data (GDPR Art. 9): RLS by clinic and by permission, the
   second factor, and leak tests. They are part of the patient's access copy
   (§5.8, §10).
8. **Everything the patient sees, the tablet options view and the PDF, is in
   en, et, ru and lv from v1** (decision 4). The rest of the app's Latvian
   is separate work (ROADMAP-2.5 L2).
9. **Migrations:** five, sql/174 to sql/178, each with the build step that
   needs it (§11). **Ten small commits in four releases** (§12).
10. **v1 leaves out:**
    - a drawn signature (decision 3: after the lawyer);
    - an instalment partner (financing);
    - date proposals from the calendar;
    - stock reservation;
    - confirming in the patient portal;
    - outgoing Network orders (§13).

---

## 1. The locked principle, screen by screen

**"The doctor decides the treatment; Wivo only adds up prices and times."**
This keeps Wivo out of the MDR, and it repeats the rules in CLAUDE.md, in
docs/VISION.md ("treatment plan builder" or "price calculator", never
"generator") and in wivo-2.0-spec.md ("Wivo ei soovita, ei järjesta ega
tuleta ravi"). In practice:

| Place | Rule |
|---|---|
| Builder: the treatment list | All of the clinic's treatments offered in plans, always **in the clinic's own order** (`jarjekord`), never sorted, filtered or highlighted by anything about the patient. Nothing is pre-selected. |
| Builder: the mouth map | It shows what exists (the jobs and hand marks, as on the patient card) and what the doctor planned. It never marks a tooth as "needs" anything. A tooth is "missing" only because a job or a hand mark says so. |
| Material and shade | No default material and no default shade. The list is the clinic's materials for that treatment, in the clinic's order. "Decide later" is a real choice. |
| Package discount, "all at once" discount, deposit | Clinic settings or the doctor's entry. Arithmetic only. |
| Visits and waits | **Wivo ships no healing times or visit sequences.** The steps and waits of a treatment (for example "implant: surgery, wait 90 days, scan, fit") are the clinic's own entries in its patient price list (the steps it already has for the website, §5.1). A new clinic's list is empty. The split into visits is calendar arithmetic over those entries. |
| Options view | The options appear in the order the doctor made them (A, B, C), never by price or by any score. |
| "Doctor recommends" | **Set by the doctor, off by default,** at most one per plan. It shows with the doctor's name ("Dr. Kask recommends"). It is never set, moved or suggested by Wivo. |
| Option titles and plain-language lines | The lines ("Crowns 21, 22, zirconia") are made from the clinic's own **patient words** for each treatment and material, plus the teeth. The option's title and sub-line ("Basic · bridge", "Fewer visits, no surgery") are **the doctor's free text**, empty by default. Wivo never writes a benefit or a clinical claim. |
| Wording everywhere | "Treatment plan", "builder", "price calculator". Never "generator", "AI", "suggested", "recommended by Wivo", "best". A test (§14) fails on the forbidden words in the i18n source and the patient dictionary. |
| Later data for an "engine" | The spec's "structured reason for the choice" (wivo-2.0-spec.md, "Andmed tulevase arendusmootori jaoks") is **not part of this plan.** Its legal basis is still open in the spec. |

---

## 2. What the boards ask for

**PlanBuilder (step 1, "Plan"):**
- The header: the patient, the doctor and the date; the steps Plan · Options
  · Visits & payment · Accept; Save draft and Show to patient.
- On the left, "What to do": Crown, Veneer / e.max crown, Implant, Implant
  crown, Bridge, Extraction, Filling, Root canal, Whitening, Denture /
  All-on-X. The note: "Pick a treatment, then tap teeth. Same work types and
  prices as Add Job." Since decision 1, the prices are the patient price
  list's.
- In the middle, the mouth map, with Today / Plan on top / Only plan.
  "Dashed = planned · solid = already there"; an extraction is a red cross.
- For the selected item ("e.max crown · 21, 22"):
  - the material, with a price per tooth and who makes it (Zirconia 320 €
    in-house; e.max layered 420 € by partner Dentiks, +4 d; Metal-ceramic
    240 € in-house);
  - the shade (A1, A2 … or "Decide later").
- Option tabs: Plan A, + Option B.
- On the right, the items of the option, each with its price, material and
  who makes it:
  - Extraction 47: 90 €;
  - Implant 36: 1 150 €, incl. abutment, surgery by Dr. Kask;
  - Bridge 35–37: 720 €;
  - e.max 21, 22: 840 €, 2 × 420, A2, partner Dentiks, +4 days;
  - Crown 17: 320 €.
- Below them:
  - the treatment total 3 120 €, the package discount 5 % −156 €, and the
    total 2 964 €;
  - "≈ 4 visits · about 4 months · ready earliest 2 Apr 2027";
  - "Next · compare options";
  - the footer line "The doctor decides the treatment. Wivo only adds up
    prices and times."

**PlanOptions (step 2, the patient's view):**
- "Your treatment options · Dr. Kask" and "Anna, here are three ways to do
  it".
- Three option cards side by side. Each has:
  - its own mouth map;
  - three plain-language lines;
  - the total;
  - "or 141 € / month · 12 months";
  - a "Choose …" button.
- The middle card carries "Doctor recommends".
- The footer: "Choosing a plan books your first visit. A 500 € deposit holds
  the plan and orders the materials; it is part of the total. Prices valid
  until 31 Dec 2026 · you get this as a PDF."
- "Back to doctor view".

**PlanVisits (steps 3 and 4):**
- "Plan A · split into visits", with Auto-split and + Visit. Each visit has
  its number, date, length, the work done (coloured chips) and the amount
  paid at that visit:
  1. Mon 15 Dec 2026, 90 min: remove 47, implant 36. Leads to the surgery
     note. 678 €.
  2. Mon 16 Mar 2027, "after 3 months healing", 30 min: scan 35–37, 21, 22,
     17. Leads to three jobs: the bridge 35–37 with the abutment 36
     (in-house), the e.max crowns 21, 22 (Dentiks), and the crown 17
     (in-house). 0 €.
  3. Mon 23 Mar 2027, 45 min: fit the bridge and crown 17. 988 €.
  4. Fri 2 Apr 2027, 45 min: fit the e.max 21, 22. 798 €.

  The note: "Drag a piece of work to another visit. Jobs are created at the
  scan visit, with due dates from each work type's steps."
- "How the patient pays":
  - Per visit;
  - Instalments, "12 × 247 € · via partner, no interest";
  - All at once, "3 % off · 2 875 €".

  The schedule: Today, deposit 500 € ✓; 15 Dec, visit 1 (1 178 − deposit),
  678 €; 23 Mar, 988 €; 2 Apr, 798 €; total 2 964 €.
- Accept:
  - [x] the patient got the options and prices (PDF);
  - [x] deposit 500 € received · card;
  - "Patient signs here (tablet)";
  - "Accept plan · book 4 visits".

  The note: "Books the visits, invoices the deposit, orders materials. Jobs
  come at visit 2."

---

## 3. What exists today, and what it can carry

| Need | What exists | Reuse |
|---|---|---|
| Mouth map, FDI, bridges, pontics, implants, missing | `CaseChart` → `MouthMap.tsx` / `SquareChart.tsx`, `chartModel()`, `shared/case/teeth.ts`, `lib/mouthMap.ts` | **Yes.** It needs two new looks: a planned item **dashed** over what exists, and an **extraction cross** (§7). |
| Today's state of the mouth | `Patients/mouthToday.ts` `mouthToday(jobs, types, marks, doneStageKey)` (patient card, 2026-12-01) | **Yes**, as the solid base layer. |
| Tooth selection, brushes, undo | `case/useCaseEditor.ts`, `case/useChartInput.ts`, `case/ToothMenu.tsx`, `shared/case/ops.ts` | **Yes**, the same editor with the treatment list as the brush rail. |
| Case items (restoration, pontics, material, method, shade, implant specs) | `CaseItem` / `CaseState` in `shared/case/types.ts`; `jobs.work_items` | **Yes**: a plan item that makes lab work stores its `CaseItem`, so Add Job can take it unchanged (§5.4). |
| Item fields | `case/ItemFields.tsx` (`MaterialField`, `ShadeField`, `ImplantField`, `BridgeFields`) | **Shade and implant: yes.** Material: a new field, because the choices and prices come from the patient price list (§5.1). |
| Work types | `clinic_settings.work_types`, `WorkType`, `workTypeFor()` | **Yes, for the jobs** made from a plan. **No, for the patient's price:** `WorkType.hind` is what the lab charges the clinic. |
| Lab price engine | `shared/pricing/quote.ts`, `priceBook.ts` | No: it prices lab work. The plan uses its own `shared/plan/` sums. |
| **The patient price list** | **Settings → Patient price list:** `clinic_settings.public_services` (sql/047), `PublicService` in `shared/portal/publicService.ts`: stable `id`, the patient's `nimi`, `jarjekord`, `kmSisaldub`, the steps `samm: PublicPlanStep[] {pealkiri, kestusMin, ootaegPaevad}`, the per-tooth `kalkulaator {hambaHind, astmed}`, `sisemine.labWorkTypes`; the public allowlist mapper `toPublicCatalogue` (shared/portal/publicQuote.ts) | **Yes: extended, not duplicated** (decision 1, §5.1). |
| Partners | `partnership`, `partner_orgs()`, `job_share`, `share_job(...)` (sql/070–092), `PartnerShare.tsx` | **Yes**, for routing the jobs made at the scan visit. |
| Partner extra days | none | New: kept on the material in the patient price list (§5.1). |
| Step durations, `estimateReady` | none for lab steps (WORK-STEPS-PLAN §8 is only planned); the patient price list's `samm` has chair time and waits | **Yes**: the price list's steps drive the plan's dates (§6). |
| Visits | `visits` (sql/007, 045): `algus`, `kestus_min`, `tyyp`, `staatus`, `markus`, `arst` (text) | **Yes**: accepting books `planeeritud` visits. Nothing changes in `visits`. |
| Free slots | `shared/portal/slots.ts` `freeSlots` (used only by the public-booking function) | **Later**: calendar proposals (§13). |
| Invoices, payments | `invoices`, `invoice_lines`, `payments` (sql/020, 102, 149); no create RPC; RLS needs `payments.write` | **Yes**: the deposit invoice, the "less deposit" line (a line may be negative), and the invoices for each visit. |
| Instalments | `payment_plans` (sql/049), `shared/billing/instalments.ts` (`instalmentSchedule`, `splitAmount`) | **Yes**, for the clinic's own interest-free instalments. A financing partner waits (§13). |
| Fresh code | `fresh_second_factor(max_age_seconds)` (sql/120), reserved for agreements and treatment plans | **Yes**: accepting needs it (§9). |
| PDF | IPC `wivo:html-to-pdf` → `printToPDF`, **JavaScript off** | **Yes.** The mouth map must be a static SVG for it (§7). |
| Patient access copy | `PatientExport.tsx`, `patientExportData.ts` (`ExportRecords`, `ownRecords`, `exportDocument`); line 181 already prints "Treatment plans: none" | **Yes**: plans fill that section (§10). |
| Audited exports | `lib/exportAudit.ts` `recordExport`, `ExportKind` | **Yes**: a new kind `treatment_plan_pdf`. |
| Audit log | `audit_log`, `public.audit()`, `audit_log_action_valid` (last in sql/166) | **Yes**, with new actions (§5.9). |
| Permissions and modules | `worker_permissions`, `has_perm`, `has_perm_or_admin`; `PERMISSION_KEYS`, `PERMISSION_MODULE`, `ROLE_PRESETS`, `ADMIN_PERMISSIONS` in `shared/permissions.ts`; labels in `usePermissions.ts`; `MODULE_KEYS` in `shared/license/token.ts` | **Yes**: two new keys and a new module (§5.8). |
| Settings for money | `clinic_settings.pricing` (jsonb, shared, owner writes) | **Yes**, for the deposit default and the discounts. No migration (§5.6). |

---

## 4. Conflicts with earlier decisions, and how they were resolved

### 4.1 "Same work types and prices as Add Job" vs the lab price list

PlanBuilder says "Same work types and prices as Add Job". But
`WorkType.hind` is **what the lab charges the clinic**. The patient's price
includes chair time and the clinic's margin, and extraction, filling, root
canal and whitening are not lab work at all.

**Decided (Kevin, decision 1):**
- **separate patient prices, in the one patient price list** the clinic
  already keeps for online booking and the website (Settings → Patient
  price list), extended for plans (§5.1);
- **no second price list.**

The plan keeps the **same work types**, so the jobs made at the scan visit
are what Add Job would make: each price-list entry names the work type its
job gets.

### 4.2 Signature on the tablet vs "a fresh code is a signature"

The board has "Patient signs here (tablet)". The lawyer's L5 answer
(docs/VISION.md, docs/PERMISSIONS.md) is that **confirming with a fresh
authenticator code counts as a signature for treatment plans,** with no
separate e-signature service.

**Decided (Kevin, decision 3):**
- **v1 has no drawn signature;**
- the **doctor** accepts with a fresh code (`fresh_second_factor`) and ticks
  "**the patient agreed in person and got the PDF**";
- the hash of exactly what was accepted is kept;
- a drawn signature comes later, after the lawyer;
- the patient's own confirmation in the portal stays the later path
  (PATIENT-PORTAL §5).

### 4.3 "Made by Dentiks (partner)"

wivo-2.0-spec.md (locked): a partner is never called the "maker"
("tootja") in the UI; the words are "designer" or "technician". Under the
MDR, "manufacturer" of a custom-made device is a regulatory role.

**Resolved:** the label is **"Partner: Dentiks · +4 days"** (or "In-house").
The doctor's view only; the patient's view and PDF never name the partner
(§8.2).

### 4.4 The spec's table names

wivo-2.0-spec.md sketched `treatment_package`, `treatment_package_line` and
`booking`. These were sketches, not locked decisions.

**Resolved:** named after the boards and the brief:
- `treatment_plans`;
- `treatment_plan_options` (a "package");
- `treatment_plan_items` (a "line");
- the booking is the accepted plan with its visits and deposit.

The spec's columns are all kept: tooth (FDI), procedure, material, shade,
price changed by hand.

### 4.5 "Orders materials" on accept

The board's accept note says "orders materials". Stock reservation is
VISION step 2, and ordering is step 4 (docs/STOCK.md).

**Resolved:** v1 orders nothing. The lab work is ordered as jobs at the scan
visit (the board's own rule). Reserving stock from an accepted plan comes
with docs/STOCK.md (§13).

### 4.6 "When the patient says yes" vs "jobs at the scan visit"

docs/VISION.md step 3: "the lab gets the job when the patient says yes". The
board: jobs are created at the scan visit.

**Resolved:** the board wins for v1, because a job needs the scan and a due
date from a real date. The accepted plan already shows each piece of lab
work with its visit, so nothing is typed twice.

### 4.7 The monthly amount on the options

"or 247 € / month · 12 months", and "via partner, no interest" on
PlanVisits. A financing partner is a consumer credit offer, and showing a
monthly amount advertises it.

**Decided (default, Q6):**
- the monthly amount shows **only when the clinic turns on its own
  interest-free instalments** (`payment_plans`, sql/049);
- the text is "12 × 247 €, from the clinic, no interest";
- a financing partner, and how its terms must be shown, waits for the
  lawyer.

### 4.8 T4 "depends on T1" in ROADMAP-2.5

ROADMAP-2.5 had the builder depend on the visit note by tooth (T1). This
plan doesn't need it:
- the mouth's state comes from jobs and hand marks (`mouthToday`);
- the plan's items are its own rows.

**Resolved:** T4 depends on self-serve steps 1–5 (decision 5), not on T1.

---

## 5. Data model

**Conventions:**
- new tables use `org_id uuid not null references public.clinics(id) on
  delete cascade` and `public.my_org_id()` (the convention since sql/070);
- RLS goes in the same migration, which ends with
  `select public.ensure_mfa_policies();`;
- functions: `select public.lock_anon_functions();`;
- ASCII only; the schema check is regenerated;
- money is `numeric(12,2)`, EUR, as in invoices;
- teeth are FDI `smallint[]`.

### 5.1 The patient price list, extended (decision 1)

**Where:** `clinic_settings.public_services` (jsonb, sql/047), edited in
**Settings → Patient price list** by the owner, as today
(`clinic_settings_update_owner`). It stays one list per clinic, for the
website, online booking and treatment plans.

**What a plan uses that is already there:**

| Field | Used by plans as |
|---|---|
| `id` | The stable key. Plan items keep it (`service_id`), so a rename orphans nothing. |
| `nimi` | The patient's words for the treatment, in the website's language: the fallback when the plan's language has no name of its own. |
| `jarjekord` | The builder's list order. |
| `kmSisaldub` | Whether the prices include VAT. Printed on the PDF as on the website. |
| `samm: PublicPlanStep[]` (`pealkiri`, `kestusMin`, `ootaegPaevad`) | **The visit steps:** chair time and the wait before each step. They are the same steps the website shows as the generic plan, so the clinic keeps one truth. |
| `kalkulaator.hambaHind`, `kalkulaator.astmed` | The price per tooth and the volume tiers, for a treatment without a material choice. |
| `avalik` | The website only. A plan uses entries whether or not they are published. |
| `sisemine.labWorkTypes` | Unchanged: the desktop's sanity check. The plan uses its own `workType` below. |

**What is added.** These are optional fields, so every list saved today stays
valid. They are named in the file's Estonian style when built; the shape:

```
PublicService
  raviplaan?: {                         // absent = not offered in plans
    pakutav: boolean                    // offered in the builder's list
    kind: 'tooth' | 'bridge' | 'arch' | 'mouth' | 'item'
                                        // priced per tooth, per bridge unit, per jaw, once for the mouth, once
    marks: 'restoration' | 'extraction' | 'implant' | 'surface' | 'none'
                                        // how the map draws it: dashed outline, red cross, screw, dot
    restoration?: Restoration           // Add Job's kind (crown, veneer, implant_crown, bridge, denture_full ...)
    workType?: string                   // the work type a job from this treatment gets (work types are keyed by name)
    hind?: number                       // the price per unit when there is no material and no kalkulaator
    nimed?: { en?, et?, ru?, lv? }      // the patient's words per language; falls back to nimi
    materjalid: PlanMaterial[]          // empty = one price
  }

PlanMaterial {
  key, nimi, nimed?: { en?, et?, ru?, lv? },
  hind: number                          // patient price per unit of `kind`
  teeb: 'in_house' | 'partner'
  partnerOrg?: uuid                     // an active partnership (partner_orgs())
  laboriPaevad: number                  // working days from the scan to "ready"
  lisaPaevad: number                    // the partner's transport and slack, shown as "+4 days"
  toon: boolean                         // whether a shade is asked for
  arhiivis?: boolean                    // hidden from new plans, kept for old ones
}

PublicPlanStep (existing) gains, for plans only:
  liik?: 'treatment' | 'surgery' | 'scan' | 'fit' | 'check' | 'other'
  ootabLaborit?: boolean                // the wait is the material's laboriPaevad + lisaPaevad (a fit after a scan)
  arveldab?: boolean                    // the item's price is paid at this step (exactly one per treatment; default the last)
```

**The price of a unit:**
1. the chosen material's `hind`;
2. else `kalkulaator.hambaHind` with `astmed` (tier by quantity);
3. else `raviplaan.hind`.

Settings warns when a plan price falls outside the published range
(`hinnaAlates`–`hinnaKuni`), so the website and the plans don't contradict
each other.

**Not in the price list:** what a partner charges the clinic. It stays where
it is entered today, in Add Job's partner share, when the job is made
(§8.4). So the patient price list holds no lab cost.

**Two guards keep the new fields off the website:**
1. **The public side** (`toPublicCatalogue`, the allowlist mapper, used by
   the public-booking function and the website) copies only the fields it
   names. It already leaves out unknown keys. A test checks that
   `raviplaan`, the materials, partners and the steps' `liik`,
   `ootabLaborit` and `arveldab` never appear in its output.
2. **Reading inside the clinic:** `public_services` is read today only
   through `clinic_settings_private()`, by owners and admins (sql/102). A
   new reader, `patient_price_list()` (sql/174), gives it to
   `treatment_plans.read` holders. It is stable, security definer, needs the
   second factor, and leaves out `sisemine` for everyone but owners and
   admins.

### 5.2 `treatment_plans` (sql/175)

| Column | Type | Meaning |
|---|---|---|
| `id` | uuid pk | |
| `org_id` | uuid | |
| `patient_id` | uuid not null → `patients(id)` **on delete cascade** | Q12, decided: default |
| `version` | int not null default 1 | 1, 2, 3 … for the same course of treatment |
| `previous_id` | uuid null → `treatment_plans(id)` | The version this one replaces |
| `status` | text | `draft`, `presented`, `accepted`, `replaced`, `declined`, `cancelled` (check constraint) |
| `title` | text null | "Lower left and front", the doctor's |
| `doctor_id` | uuid → `profiles(id)` | Who plans the treatment (the "Dr. Kask" on the boards) |
| `language` | text | The patient's language for the options view and PDF: `en`, `et`, `ru`, `lv` (check constraint; decision 4). Default: the clinic's default language. |
| `prices_valid_until` | date null | Set when first presented: today + `pricing.planValidDays` |
| `chosen_option_id` | uuid null → `treatment_plan_options(id)` | |
| `pay_mode` | text null | `per_visit`, `instalments`, `all_at_once` |
| `deposit` | numeric null | Default `pricing.planDeposit` (500 €), changeable per plan |
| `deposit_invoice_id` | uuid null → `invoices(id)` on delete set null | |
| `payment_plan_id` | uuid null → `payment_plans(id)` on delete set null | Instalments |
| `accepted_at` | timestamptz null | The database's clock |
| `accepted_by` | uuid null → `profiles(id)` | |
| `accepted_hash` | text null | SHA-256 of the accepted snapshot |
| `patient_agreed` | bool | The doctor's tick "the patient agreed in person and got the PDF" |
| `note` | text null | The doctor's note **to the patient**, printed on the PDF |
| `created_by`, `created_at`, `updated_at` | | |

- One open plan per patient is not enforced: a patient may have plans for
  different things.
- `previous_id` chains the versions.

### 5.3 `treatment_plan_options` (sql/175)

| Column | Type | Meaning |
|---|---|---|
| `id`, `org_id`, `plan_id` → `treatment_plans` on delete cascade | | |
| `label` | text | `A`, `B`, `C` (and `D`; at most 4 fit the tablet) |
| `title`, `subtitle` | text null | The doctor's words: "Basic · bridge", "Fewer visits, no surgery" |
| `doctor_recommends` | bool default false | A partial unique index: at most one per plan |
| `discount_pct` | numeric null | The package discount: the doctor's entry, starting from the clinic's default, up to the clinic's maximum (Q5) |
| `discount_amount` | numeric null | Or a fixed amount |
| `sort` | int | |

**Totals are never stored on an editable row.** They are computed by
`shared/plan/` from the items. The accepted snapshot (§5.7) freezes them.

### 5.4 `treatment_plan_items` (sql/175)

| Column | Type | Meaning |
|---|---|---|
| `id`, `org_id`, `plan_id`, `option_id` → `treatment_plan_options` on delete cascade | | `plan_id` is repeated so that RLS and the access copy read one table |
| `service_id` | text | The patient price list entry's `id` |
| `names` | jsonb | The doctor's name and the patient's words in the four languages, copied when added, so a later rename doesn't rewrite a plan |
| `teeth` | smallint[] | FDI. Empty for `mouth` and `item` |
| `arch` | text null | `upper`, `lower`, `both` for `arch` |
| `material_key` | text null | |
| `material_names` | jsonb null | As `names` |
| `made_by` | text | `in_house` or `partner` |
| `partner_org` | uuid null | **Doctor's view only.** Never on the patient's view, the PDF or the access copy (Q8). |
| `lab_days`, `extra_days` | int | Copied from the material |
| `shade` | text null | null with `shade_later = true` means "Decide later" |
| `shade_later` | bool | |
| `unit_price` | numeric | From the price list (tier applied) |
| `qty` | numeric | Teeth, units, arches or 1 |
| `price_override` | numeric null | The doctor changed the price by hand (the spec allows it); shown as changed |
| `case_item` | jsonb null | Add Job's `CaseItem` (restoration, pontics, implant specs, method, shade), for items that make lab work. Add Job takes it unchanged at the scan visit. |
| `lab_note` | text null | The doctor's note for the lab. It goes onto the job. It is checked like any text a partner reads: the identity check refuses names (`identity_hit`, sql/092) when the job is shared. |
| `sort` | int | |

### 5.5 Visits, steps and payments of an option (sql/177)

**`treatment_plan_visits`:** the visits of the **chosen** option, made by
Auto-split and edited by hand.

| Column | Type | Meaning |
|---|---|---|
| `id`, `org_id`, `plan_id`, `option_id` | | |
| `seq` | int | 1, 2, 3 … |
| `kind` | text | The main kind (`surgery`, `scan`, `fit` …), for the chip colour and visit type |
| `day` | date | The proposed day |
| `start` | timestamptz null | The time. Accepting needs it on every visit (Q11). |
| `chair_min` | int | The sum of its steps' `kestusMin`, changeable |
| `wait_note` | text null | "after 3 months healing", from the step's wait |
| `visit_id` | uuid null → `visits(id)` on delete set null | Set when accepting books it |

**`treatment_plan_steps`:** which piece of work happens at which visit.
Dragging a chip changes `plan_visit_id`.

| Column | Type | Meaning |
|---|---|---|
| `id`, `org_id`, `plan_id`, `item_id` → `treatment_plan_items` on delete cascade | | |
| `step_no`, `title`, `kind` | | From the price list's `samm` (index, `pealkiri`, `liik`) |
| `plan_visit_id` | uuid → `treatment_plan_visits` | |
| `bills` | bool | The item's price falls due at this step |
| `job_id` | uuid null → `jobs(id)` on delete set null | Set at the scan visit when the job is made (§8.4) |

**`treatment_plan_payments`:** the payment schedule, frozen on accepting.

| Column | Type | Meaning |
|---|---|---|
| `id`, `org_id`, `plan_id` | | |
| `seq` | int | |
| `kind` | text | `deposit`, `visit`, `instalment`, `all` |
| `plan_visit_id` | uuid null | For `visit` |
| `due` | date | |
| `amount` | numeric | After the discounts, minus the deposit on the first payment |
| `invoice_id` | uuid null → `invoices(id)` on delete set null | When it is invoiced |

**Plans link to jobs, visits and invoices from their own side.** No column is
added to `jobs`, `visits` or `invoices`. That keeps `audit_field_rules()`,
`jobsColumns.test.ts` and old builds untouched.

### 5.6 Clinic settings (no migration)

These keys go in `clinic_settings.pricing` (jsonb; shared, owner writes):

| Key | Default | Meaning |
|---|---|---|
| `planDeposit` | 500 | The deposit, € (the brief and the spec) |
| `planValidDays` | 30 | Prices valid for this many days from presenting |
| `planDiscountPct` | 0 | The package discount each new option starts from, % |
| `planDiscountMaxPct` | 10 | The most a doctor may enter, % |
| `planPayAllDiscountPct` | 0 | "All at once" discount, %, on top of the package discount (the board shows 3) |
| `planInstalments` | off | The clinic's own instalments: on/off, the number of months |
| `planScanTogether` | true | Auto-split puts all of an option's scans at one visit (§6.3) |
| `planMaxVisitMin` | 120 | Auto-split starts a new visit past this chair time |

The TypeScript shape is `lib/clinicSettings.ts`. These are not secret:
every member already reads `pricing`.

### 5.7 Snapshots: what the patient was given (sql/175)

**`treatment_plan_snapshots`:**

| Column | Type | Meaning |
|---|---|---|
| `id`, `org_id`, `plan_id` | | |
| `kind` | text | `presented` (a PDF or the options view was given) or `accepted` |
| `data` | jsonb | The whole plan as shown, in the language shown: options, items, lines, totals, valid until, visits and schedule (when accepted), the doctor |
| `sha256` | text | Of the canonical JSON of `data`, computed in the database |
| `created_at`, `created_by` | | |

**The rules:**
- **Presenting** (making the PDF, or "Show to patient") writes a `presented`
  snapshot, and the status becomes `presented`. The plan can still be
  edited before accepting. Each new PDF is a new snapshot, so every price a
  patient was ever handed can be shown.
- **Accepting** writes the `accepted` snapshot and sets `accepted_hash`.
- After that, a trigger refuses any change to the plan, its options, items,
  steps and payments. The only exceptions are the link columns (`visit_id`,
  `job_id`, `invoice_id`, `deposit_invoice_id`, `payment_plan_id`) and
  `status` → `replaced` or `cancelled`.
- Snapshots are never updated or deleted (as `audit_log`), except with the
  patient.

**A later change** is "New version": it copies the accepted plan into a
draft with `version + 1` and `previous_id` (§9.3).

### 5.8 Module, permissions and RLS (decision 2)

**The licence module.** `treatment_plans` is a new paid module:
- it is added to `MODULE_KEYS` in `shared/license/token.ts`, and both
  permissions map to it in `PERMISSION_MODULE`;
- **older builds ignore a module name they don't know** (`modulesOf` keeps
  only known keys), so a licence naming it is safe for every installed
  version;
- a licence **without** a module list allows every module, this one
  included;
- **a clinic gets the module with a new licence** that names it. For
  Dentiks, Kevin signs it (YubiKey C) when Dentiks takes the module;
- for self-serve, the module joins the "Build your Wivo" page and gets its
  own Stripe Price with the platform (self-serve step 9).

As with every module, the module gates the screens in the app. The
permissions below are what the database enforces.

**Two new keys,** added the way docs/PERMISSIONS.md and sql/163 did
`network.orders`:
- `PERMISSION_KEYS`, `PERMISSION_MODULE`, `ROLE_PRESETS` and
  `ADMIN_PERMISSIONS` in `shared/permissions.ts`;
- `PERMISSION_LABELS` in `usePermissions.ts`;
- docs/PERMISSIONS.md.

| Key | Gives |
|---|---|
| `treatment_plans.read` | See a patient's plans: items, teeth, prices, versions, PDFs; read the patient price list through `patient_price_list()` |
| `treatment_plans.write` | Make and change drafts, present them, make PDFs, accept (with a fresh code), make a new version, link jobs |

**Who has them (decision 2):**

| Who | read | write | How |
|---|---|---|---|
| Owner | ✓ | ✓ | An owner has every permission (`has_perm`) |
| Admin | ✓ | ✓ | `ADMIN_PERMISSIONS`; the database checks `has_perm_or_admin` |
| Doctor | ✓ | ✓ | The `doctor` preset gains both |
| Secretary | ✓ | – | The `secretary` preset gains `read` (to book the visits and take the deposit) |
| Technician | – | – | The `technician` preset is unchanged |
| A patient-role login | – | – | `has_perm` refuses it (sql/165) |

**Existing members:** sql/174 grants them the way sql/163 did:
- both keys to every member whose `org_role` is `doctor`, or whose grants
  are exactly the doctor preset (`jobs.read`, `jobs.write`,
  `patients.read`, `patients.write`);
- `read` to every member whose grants are exactly the secretary preset
  (`jobs.read`, `network.orders`);
- a read-only check in `sql/maintenance/` lists who got what.

**The clinical side:** the screens also need it turned on
(`features.clinical`, sql/037), like the patient card.

**Policies** on every plan table:
- `select`: `org_id = my_org_id() and has_perm_or_admin('treatment_plans.read')`;
- `insert`, `update`, `delete`: `org_id = my_org_id() and
  has_perm_or_admin('treatment_plans.write')`. Deleting is allowed only
  while `status = 'draft'`, with a check in the policy and a trigger for
  the frozen rows (§5.7);
- `revoke all … from anon`, and grant select/insert/update/delete to
  `authenticated`, as sql/155 does.

**Money crosses permissions in exactly two places,** and both are checked:
1. **Seeing plan prices** needs only `treatment_plans.read`. A plan is an
   offer, not a payment. Invoices and payments stay behind `payments.read`.
   The plan's "deposit received" line shows the deposit invoice's state
   only to `payments.read`. Everyone else sees "invoiced".
2. **Accepting** creates the deposit invoice and books visits. The RPC
   (§9.2) is `security definer`. It checks `treatment_plans.write` and the
   fresh code, then makes the invoice and the visits itself, so a doctor
   without `payments.write` can still accept. **Recording the deposit
   payment** happens only when the caller also has `payments.write`.
   Otherwise the invoice stays open for reception, and the plan says so.

### 5.9 Health data rules

A plan is **health data** (GDPR Art. 9): it names teeth and treatments.

- **Who:** only `treatment_plans.read`, in the clinic's own project. The
  second factor is required (`ensure_mfa_policies()`). Nothing in the plan
  tables, nor `patient_price_list()`, is in `anon_allowed_functions()`.
- **Partners:**
  - no plan table is ever readable by a partner organisation;
  - `partner_job_view` (sql/071) is not changed;
  - a job made from a plan and shared carries **the work only** (teeth,
    material, shade, `lab_note`, due date), through `share_job`, always
    partial, with the identity check;
  - the plan's prices never reach the partner.
- **No personal data across clinics:** unchanged. The partner learns no
  plan, option, price or visit date of the patient.
- **Free text:** `title`, `subtitle`, `note` and `lab_note` are the doctor's
  words. Wivo writes no text about the patient. `lab_note` goes through the
  identity check when shared.
- **Audit** (new actions in `audit_log_action_valid`, redefined with the
  full list):
  - `plan_present` (with the snapshot's hash);
  - `plan_accept` (hash, option, pay mode, number of visits; never a price
    or a tooth);
  - `plan_version`;
  - `plan_cancel`;
  - and `export` for the PDF through `recordExport('treatment_plan_pdf', …)`.

  Opening a plan is not logged, the same as opening the patient card
  (Q10, decided: default).
- **Kept as long as the patient's record;** deleted with the patient
  (Q12, decided: default).
- **Never used for anything else:** not for statistics across clinics, not
  for development, not for an "engine" (§1).
- **The admin console** never sees it, as everything in a clinic's project.

### 5.10 How it links

```
patients 1─* treatment_plans ─previous_id→ treatment_plans
treatment_plans 1─* treatment_plan_options 1─* treatment_plan_items ─service_id→ clinic_settings.public_services[].id
treatment_plans 1─* treatment_plan_snapshots
treatment_plans ─chosen_option_id→ treatment_plan_options
option 1─* treatment_plan_visits ─visit_id→ visits          (booked on accept)
item   1─* treatment_plan_steps ─plan_visit_id→ treatment_plan_visits
                               ─job_id→ jobs                 (made at the scan visit)
jobs ─(share_job)→ job_share → partner org                   (the work only)
treatment_plans ─deposit_invoice_id→ invoices 1─* payments
treatment_plans 1─* treatment_plan_payments ─invoice_id→ invoices
treatment_plans ─payment_plan_id→ payment_plans (own instalments) 1─* invoices
public_services[].raviplaan.materjalid[].partnerOrg → partner_orgs()  (an active partnership)
```

---

## 6. The arithmetic: `shared/plan/`

These are pure functions with no imports from the renderer, as `shared/`
requires. `shared/plan/` reads the `PublicService` types from
`shared/portal/`; nothing in `shared/portal/` imports `shared/plan/`. They
are used by the builder, the options view, the PDF and the accept RPC's
preview. The database recomputes the frozen totals from the rows on
accepting (§9.2), so a tampered client can't change what is accepted.

### 6.1 Totals

- `itemTotal(item) = price_override ?? unit_price × qty`.
- `optionTotals(option)` returns `{ treatment, discount, total }`. The
  discount is applied once, on the option's total.
- **The boards' example:**
  - extraction 47: 90;
  - implant 36: 1 150;
  - bridge 35–37: 720;
  - e.max 21, 22: 2 × 420 = 840;
  - crown 17: 320.

  That is **3 120**; a 5 % discount is −156, so the total is **2 964**.
  This is fixture 1.

### 6.2 Estimated visits and earliest ready date

- `estimateOption(option, priceList, settings, today)` returns `{ visits,
  months, readyEarliest }`. It runs the split (§6.3) from the first
  working day after today and reads the last visit's day.
- **Working days:** Monday–Friday, minus `broneering.puhkused` (the clinic's
  closed days).
- **Dates only.** The text is "≈ 4 visits · about 4 months · ready earliest
  2 Apr 2027".

### 6.3 Splitting an option into visits

`splitIntoVisits(items, priceList, settings, start)`:

1. Each item's steps come from its price-list entry's `samm`, in order.
2. A step's earliest day is the previous step's day plus `ootaegPaevad`.
   For an `ootabLaborit` step it is plus the material's
   `laboriPaevad + lisaPaevad`, in working days.
3. Steps are placed in order of earliest day. A step joins an existing visit
   on its earliest day (or the first one after it) if the visit's chair time
   stays within `planMaxVisitMin`. Otherwise it starts a new visit.
4. With `planScanTogether`, all `scan` steps of the option join the latest
   scan's visit. One scan session covers the mouth, so the board's
   "Scan 35–37, 21, 22, 17" is one visit.
5. The doctor then drags steps between visits, adds a visit, or changes a
   day. A drag that puts a step before its predecessor plus its wait is
   allowed and **marked** ("earlier than the step before it plus its
   wait"). It is never blocked: the doctor decides.

**Fixture 2 (the boards):**
- the clinic's steps are:
  - implant: surgery 60 min, wait 90 days, scan;
  - extraction: treatment 30 min;
  - crown and bridge: scan, then fit after `ootabLaborit` (in-house 5
    working days);
  - e.max by the partner: 5 + 4;
- the expected split is 4 visits:
  1. surgery and extraction;
  2. all scans;
  3. the bridge and crown 17 fits;
  4. the e.max fit.

The exact dates follow the fixture's calendar.

### 6.4 The payment schedule

`paymentSchedule(option, visits, mode, deposit, settings)`:

- **The deposit is always paid first** (on accepting). The rest follows the
  mode (Q6, decided: default).
- **Per visit:**
  - each visit pays the items whose `arveldab` step is at that visit, less
    the option's discount pro rata;
  - the cents are split with `splitAmount`, with the remainder on the last
    payment;
  - the deposit is taken off the first payment that is above zero.
  - **Fixture 3 (the board):**
    - visit 1: 90 + 1 150 = 1 240, less 5 % = 1 178, less the 500 deposit
      = **678**;
    - visit 2: **0**;
    - visit 3: (720 + 320) × 0.95 = **988**;
    - visit 4: 840 × 0.95 = **798**;
    - 500 + 678 + 988 + 798 = **2 964**.
- **All at once:** the total less `planPayAllDiscountPct`, **on top of** the
  package discount, as on the board (Q5, decided: default).
  2 964 × 0.97 = **2 875.08**, shown as 2 875 €. It is due at the first
  visit, less the deposit.
- **Instalments (the clinic's own):** the total less the deposit, split over
  N months with `instalmentSchedule`. The board's "12 × 247" (2 964 / 12)
  becomes 12 × 205.33 after a 500 € deposit, and the options view shows the
  figure the schedule will really use.
- **Fixture 4:** the deposit is larger than the first visit's payment, so the
  rest of the deposit carries to the next payment.

---

## 7. Reused from Add Job, and what is new

| Piece | Reused | New |
|---|---|---|
| Mouth map | `CaseChart`/`MouthMap`, FDI, mirror, selection, sweep, the tooth menu | **A plan layer:** planned items as a dashed outline in their colour over today's solid state; an **extraction cross** (red, also in the legend); **Today / Plan on top / Only plan**. `chartModel()` gains a `planned` overlay, and existing callers are unchanged. |
| Today's state | `mouthToday()` | – |
| Editing | `useCaseEditor` (undo, selection, brushes), `shared/case/ops.ts` (`applyRestoration`, `togglePontic`, `toggleImplant`, `markMissing`) | A **treatment rail** in place of `CaseRail`, listing the price list's entries offered in plans. An entry with a `restoration` uses the case ops; the others (filling, root canal, whitening, extraction) are plan items with `marks`. |
| Item fields | `ShadeField` (with "Decide later"), `ImplantField`, `BridgeFields` | `PlanMaterialField`: the price list's materials with the price per tooth and "In-house" / "Partner: Dentiks · +4 days". |
| Work types | `workTypeFor()`, the `workType` on the price-list entry | – |
| Prices | `tierFor` semantics (`kalkulaator.astmed` already uses them) | `shared/plan/` totals (§6). |
| Partner routing | `partner_orgs()`, `PartnerShare`, `share_job` | The price list material's `partnerOrg`, passed to `PartnerShare` when the job is made; the partner's price is entered there, as today. |
| Job creation | `NewJobWizard` with `initialPatient`, `initialTeeth`, and a new `initialCase` (a `CaseState`) and `initialShare` | **"Make jobs" at the scan visit** (§8.4). |
| Wide/stacked layouts | `useWideScreen`, `CaseColumns` | The builder's three columns (rail │ map │ items and total). |
| The patient price list editor | Settings → Patient price list (`PublicServicesSection.tsx`) | A **"Treatment plans"** part per entry: offered in plans, kind, map mark, restoration, work type, price, materials, names per language, and each step's kind, lab wait and payment step. |
| Static map for the PDF | – | **`mouthMapSvg(case, layer, opts)`**: a pure SVG string from `lib/mouthMap.ts` layouts, because the PDF window runs with JavaScript off and the canvas map can't draw there. The options view uses the live map. |
| Patient-facing words | – | **A patient dictionary in en, et, ru and lv** (`shared/plan/patientText.ts`), separate from the app's i18n, used by the options view and the PDF (§8.3, §8.6). |
| Previews | `npm run chart:preview`, `chart:shots`, `job:shots` | `plan:shots` for the three boards' screens, in each of the four languages. |

---

## 8. The screens

### 8.1 Entry points

All of them need the `treatment_plans` module and the clinical side.
- **The patient card header:** "Treatment plan" beside "+ New job"
  (`PatientHeaderCard`, through `PatientProfile` → `onNewPlan`). It needs
  `treatment_plans.write`.
- **Details & visits:** a **Treatment plans** panel listing each plan with
  its version, status, options and totals. It marks the chosen one, shows
  the deposit and opens the plan. This is the "Treatment plans" block of
  PLAN-PATIENT-CARD.
- **Mouth & history:** a "Show plan" toggle draws the accepted (else the
  latest) plan's chosen option dashed. Item 8 of PLAN-PATIENT-CARD, without
  the time slider.
- **A tooth's card:** "Plan on 21" opens the builder with tooth 21 picked.

### 8.2 Step 1, Plan (PlanBuilder)

The doctor's view is in the app's language.

**The layout:**
- **Left:** the treatment rail, from the price list's entries offered in
  plans, in the clinic's order.
- **Middle:** the map, with Today / Plan on top / Only plan.
- **Right:**
  - the option tabs (A, + Option B, up to D, with a copy of the current
    option as a start);
  - the item list;
  - the live total, the discount, and "≈ 4 visits · about 4 months · ready
    earliest …";
  - "Next · compare options".

**Using it:**
- Pick a treatment, tap teeth.
- An item's card has:
  - the material (price per tooth, who makes it);
  - the shade or "Decide later";
  - the price, with "Change price" (an override, shown as changed);
  - the lab note.
- **Save draft** saves the rows. A draft is also kept locally while
  editing, as Add Job's draft is.
- **The footer line,** always visible: "The doctor decides the treatment.
  Wivo only adds up prices and times."

**Partner names** show here only. A material whose partnership has ended
shows "Partner not connected" and can't be chosen for a new item.

### 8.3 Step 2, Options (PlanOptions)

**A full-screen patient view** ("Show to patient") on the desktop, for a
touchscreen or a second screen (Q7, decided: default). It shows the options
side by side, each with:
- its own live map;
- the plain-language lines;
- the total, and the monthly amount if the clinic's instalments are on;
- "Doctor recommends" where the doctor set it.

**The language** is the plan's (en, et, ru or lv), not the app's
(decision 4):
- a language switch on the view changes the plan's language;
- the words come from the patient dictionary and the price list's names in
  that language;
- before presenting, a missing name in that language is listed for the
  doctor ("No Latvian name for: Crown"). It falls back to `nimi` only after
  the doctor confirms.

**It shows nothing internal:**
- no partner;
- no lab note;
- no price override marker;
- no other patient;
- no navigation.

**Leaving it:** "Back to doctor view" needs the app lock (or a long press
plus the PIN), so a patient holding the screen can't wander into the app
(Q7, decided: default).

*Changed by test feedback A1 (2026-12-04), §16:* the options view has two
modes. **Present** is the doctor's, beside the patient, with quick tweaks
and "Back to plan". **Hand the tablet to the patient** is the locked kiosk
mode, left by "Doctor" and the person's 4-digit PIN (sql/192) or their
password.

**Choosing:** "Choose …" marks the option as chosen, and the doctor
continues to step 3.

**The PDF** (§8.6) can be made from here or from the doctor's view.

### 8.4 Step 3, Visits & payment (PlanVisits)

**The visits:**
- **Auto-split** (§6.3) and **+ Visit**.
- Each visit has the day, a time field, its length, its work chips
  (draggable) and "paid at this visit".
- "Change date" opens a day picker that lists that day's existing visits,
  so a clash is visible. Calendar proposals are later (§13).

**The payment:**
- **"How the patient pays":** per visit, all at once with the discount, or
  the clinic's own instalments when on.
- The schedule appears below, with the deposit on top (§6.4).

**At the scan visit** (once accepted), the visit's panel in the plan, and
the visit in the calendar, offer **"Make jobs"**:
- **One job per item,** except that items on connected teeth with the same
  maker go together (the bridge 35–37 and the abutment 36 is one job, as on
  the board). The doctor can split or join them in the list before going
  on (Q11, decided: default).
- **Each job opens Add Job,** pre-filled with:
  - the patient;
  - the `CaseState` from the items' `case_item`;
  - the work type;
  - the material and shade;
  - the deadline: the fit visit's day minus one working day, at the usual
    17:00;
  - the lab note;
  - the partner (`partnerOrg`, case type `lab_work`). The partner's price
    is entered in the share, as today.
- **The doctor confirms.** Nothing is created without the wizard's own
  checks.
- **On save,** the job's id is written to the items' steps
  (`treatment_plan_steps.job_id`) and the visit shows "→ Job …".
- **A "Decide later" shade must be decided here:** the wizard's shade field
  is required for those items.

### 8.5 Step 4, Accept

**The checklist:**
- [ ] the patient got the options and prices (PDF), ticked automatically
  when a `presented` snapshot exists;
- [ ] the deposit received, with the method. With `payments.write` this
  records the payment; without it, it reads "Deposit invoiced; reception
  records the payment";
- [ ] "The patient agreed to option B in person" (`patient_agreed`).

**"Accept plan · book N visits"** asks for a fresh authenticator code
(§9.2). The board's signature box is left out in v1 (decision 3).

### 8.6 The PDF

**How it is made:** HTML → `wivo:html-to-pdf`, the same path as the
patient's copy.

**Before the file:**
- `recordExport('treatment_plan_pdf', 1, { options: n, language })`;
- then the `presented` snapshot and the audit entry `plan_present`.

**It holds:**
- the clinic's header, the patient's name, the date and the doctor;
- each option with:
  - a static map (`mouthMapSvg`);
  - the lines;
  - the total and the monthly amount (if on);
  - the "Doctor recommends" mark;
- the visits and schedule, if already split;
- the deposit sentence;
- "Prices valid until …";
- the doctor's note;
- the version number.

**It never holds:**
- a partner;
- a lab price;
- a cost;
- an override marker;
- anything not on the patient's view.

**The language** is the plan's language, **en, et, ru or lv**, from the
patient dictionary, with no `t()`. Dates and amounts are formatted for that
language (ROADMAP-2.5 L4's formatter where it exists).

---

## 9. States and the key functions (sql/175–178)

### 9.1 States

```
draft ──present──▶ presented ──accept──▶ accepted ──new version──▶ (v2 draft) … v2 accepted ⇒ v1 replaced
  │                    │                     │
  └────delete──▶ (gone) └──decline/cancel──▶ declined / cancelled
```

- A presented plan can still be edited, and goes back to `presented` with a
  new snapshot on the next PDF.
- Accepting refuses when `prices_valid_until` has passed, until the prices
  are refreshed from the price list (with a new presented snapshot).

### 9.2 `accept_treatment_plan(p_plan, p_option, p_pay_mode, p_deposit_method, p_agreed)`

The function is `volatile`, `security definer`, with `search_path =
public`. In one transaction it:

1. **Checks:**
   - `org_id = my_org_id()`, `has_perm_or_admin('treatment_plans.write')`;
   - `fresh_second_factor(120)` (a code entered in the last 2 minutes, as
     the agreements' signing);
   - the status is `draft` or `presented`, and the prices are still valid;
   - every plan visit has a `start`;
   - `p_agreed` is true.
2. **Recomputes** the option's totals and schedule from the rows, with the
   same rules as `shared/plan/` (a SQL twin tested against the same
   fixtures).
3. **Writes** the `accepted` snapshot and its SHA-256, and sets
   `status = 'accepted'`, `accepted_*` and `chosen_option_id`.
4. **Books** a `visits` row for each plan visit:
   - `planeeritud`;
   - `algus = start`, `kestus_min = chair_min`;
   - `tyyp` from the visit kind, mapped in settings;
   - `patient_id`, `patsient`;
   - `markus`: "Treatment plan v2, visit 1 of 4: <the doctor's item names
     and teeth>". Visit notes are read by `visits.read`, as today's.

   It then links `visit_id`.
5. **Invoices the deposit:**
   - an issued invoice to the patient, one line "Deposit (advance payment),
     treatment plan v2", in the invoice's language, with the clinic's usual
     VAT treatment for treatment (Q6, decided: default; the accountant
     checks the wording before the release);
   - it records the payment only when the caller has `payments.write` and
     gave `p_deposit_method`;
   - it links `deposit_invoice_id`.
6. **Freezes** the payment schedule in `treatment_plan_payments`. For the
   clinic's own instalments it creates the `payment_plans` row and its
   invoices, the way the app does today (sql/049), and links
   `payment_plan_id`.
7. **Audits** `plan_accept` (hash, option label, pay mode, visits).
8. **Returns** the plan, the visits and the invoice ids.

**The invoices for each visit** are not made at accepting. They are offered
on the visit, the way a job's invoice is offered today: "Invoice this
visit", with the plan's amount, and "Less deposit (invoice no. N)" as a
negative line on the first. The schedule row gets its `invoice_id`.

### 9.3 Other functions

All of them end with `lock_anon_functions()`:
- **`patient_price_list()`** (sql/174): `stable`, as §5.1.
- **`present_treatment_plan(p_plan)`:** writes the snapshot, sets the
  status and `prices_valid_until`, and audits.
- **`new_treatment_plan_version(p_plan)`:** copies an accepted plan (options,
  items, visits, steps) into a draft with `version + 1` and `previous_id`.
  - On accepting the new version, the old one becomes `replaced`.
  - The old version's booked visits that are not in the new one are listed
    for the user to cancel or keep. Nothing is cancelled silently.
  - A paid deposit moves to the new version: the same `deposit_invoice_id`,
    no new deposit.
- **`cancel_treatment_plan(p_plan, p_reason)`:** for an accepted plan. The
  booked visits are listed as above. A refund is a credit note
  (`create_credit_note`, sql/149), by someone with `payments.write`. The
  refund rule is the lawyer's (ROADMAP-2.5 C4).
- **`link_plan_job(p_step_ids, p_job)`:** after Add Job saves (§8.4). It
  checks that the job is the same patient's.

---

## 10. The patient's access copy

**Plans are about the patient, so they are in the copy** (GDPR Art. 15).

- **The data:**
  - `ExportRecords` gains `plans` (with options, items, visits, payments and
    snapshots);
  - `ownRecords()` filters them by patient id;
  - `PatientExport.tsx` fetches them;
  - `exportDocument()` replaces "Treatment plans: none" (patientExportData.ts
    line 181).
- **What it shows,** for every plan: the version, the status, the dates, the
  doctor, each option's lines and total, the chosen option, the visits, the
  payment schedule, and every presented and accepted snapshot's date and
  hash.
- **Drafts are included** and marked "draft" (Q8, decided: default).
- **What it leaves out** (the clinic's working details, as for job notes):
  - **nothing about who makes the work** (Q8, decided: default): no partner
    name, no "made by a partner lab";
  - no lab price, no lab note.

  A partner receives no personal data from a plan. The jobs' shares stay in
  the copy as today.
- **The copy's language** stays the clinic's default, as today. A Latvian
  access copy is part of ROADMAP-2.5 L3.
- **Tests:**
  - `patientExport.test.ts`: a patient's plans are in their copy and
    another patient's are not; no `partner_org` or `lab_note` appears in
    the HTML;
  - **a new guard:** every table with a `patient_id` column, or reaching a
    patient through a plan, is either read by the copy or on a written
    exempt list with the reason. Today no test checks this; it starts with
    the plan tables.

---

## 11. Migrations

The next free number was 170; self-serve onboarding took 170 to 173, so these are 174 to 178 (renumbered 2026-12-02; release 2 needed 176 for the PDF's export kind, so release 3's moved to 177 and 178). Each migration ships with the build step that
needs it (§12).
- Kevin applies each one on the test copy.
- Production is never migrated.
- Dentiks gets them through `wivo-update` in a signed package.

Test feedback (2026-12-04, §16) added 192 to 194 for plans (and 195 for
Network bars, docs/PLAN-FRAMEWORK.md §6.2).

All are ASCII, regenerate `sql/checks/`, and end with
`ensure_mfa_policies()` (tables) and `lock_anon_functions()` (functions).

| File | What | Tests |
|---|---|---|
| **174_patient_price_list_plans.sql** | `patient_price_list()` (stable, security definer, the second factor; owners and admins get everything, `treatment_plans.read` holders get it without `sisemine`); the default grants of §5.8 to existing doctors and secretaries; a read-only check in `sql/maintenance/` | the function refuses a member without the permission and another clinic, leaves out `sisemine` for a doctor, refuses without the second factor; `anonFunctions` |
| **175_treatment_plans.sql** | `treatment_plans`, `treatment_plan_options`, `treatment_plan_items`, `treatment_plan_snapshots`; RLS; the one-recommendation index; the language check (en, et, ru, lv); the freeze trigger; `present_treatment_plan`; the audit actions `plan_present`, `plan_version`, `plan_cancel`, `plan_accept` (the constraint redefined with the full list) | leak tests per table (another clinic; no permission; patient role); `rlsTenantIsolation` covers the new tables; `requireMfa`; a draft can be deleted, a presented one can't; a snapshot can't be updated; at most one "recommends"; the trigger refuses changes after accepting; `anonFunctions` |
| **176_treatment_plan_pdf_export.sql** (release 2) | `export_kinds()` gains `treatment_plan_pdf`: `audit_export` refuses a kind it does not know, and the PDF is recorded before the file is made (8.6) | the kind is accepted, the entry holds the option count and language only, presenting follows; the read-only check sql/maintenance/check-treatment-plan-pdf.sql |
| **177_treatment_plan_visits.sql** | `treatment_plan_visits`, `treatment_plan_steps`, `treatment_plan_payments`; RLS; `link_plan_job` | leak tests; `link_plan_job` refuses another patient's job and another clinic's |
| **178_accept_treatment_plan.sql** | `accept_treatment_plan`, `new_treatment_plan_version`, `cancel_treatment_plan`; the SQL totals twin | accept without a fresh code is refused; with one it books N visits, makes one deposit invoice (one payment only with `payments.write`), the schedule, the hash and the audit row; expired prices are refused; the totals twin equals fixtures 1 and 3; a new version keeps v1 and moves the deposit |

No migration touches `jobs`, `visits`, `invoices`, `payments`, `patients` or
the `clinic_settings` table. The price list's new fields live in its jsonb.

---

## 12. Build order: small commits, each testable

**Every step:**
- is on `testing`;
- has its tests, the app's i18n in en/et/ru, the patient dictionary in
  en/et/ru/lv, and screens checked with the preview shots.

**On the ladder (decision 5):** in 2.5, after self-serve onboarding's steps
1–5, as **four releases** (docs/ROADMAP-2.5.md, block C).

**Steps 1–2 need no migration** and can be built while self-serve's steps
are being tested.

**Release 1: the builder (steps 1–4)**

1. **`shared/plan/` arithmetic:** totals, discounts, the split, the ready
   date, the schedule, `mouthMapSvg`'s data model. Fixtures 1–4 from the
   boards. No UI. *Test:* `npm test`.
2. **The plan layer on the mouth map:** dashed planned, the extraction
   cross, Today / Plan on top / Only plan, and `mouthMapSvg` for the PDF.
   Existing maps are unchanged. *Test:* chart tests and `chart:shots`, and
   byte-equal snapshots of today's maps.
3. **sql/174, the module and the price list's plan part:**
   - the `treatment_plans` module and the two keys in the app (presets,
     admin list, labels, docs/PERMISSIONS.md);
   - the "Treatment plans" part of Settings → Patient price list;
   - the allowlist test (nothing new reaches the website).

   *Test:* the function and grant tests; enter the boards' five treatments
   on the test copy; the website preview is unchanged.
4. **sql/175 and step 1, the builder:**
   - from the patient card: drafts, options A–D, items, material, shade or
     "Decide later", price override, live totals;
   - the Treatment plans panel on Details & visits.

   *Test:* build the board's Plan A on the test copy and see 3 120 / −156 /
   2 964.

**Release 2: options, PDF and the copy (steps 5–6)**

5. **sql/176 and step 2, the options view and the PDF:**
   - the full-screen patient view in four languages, the language switch,
     "Doctor recommends";
   - leaving the view with the lock;
   - the PDF with the export audit and the `presented` snapshot.

   *Test:* three options as on the board, in each language; the PDF holds
   no partner name; the audit row exists; the missing-name list appears for
   a name without Latvian.
6. **The access copy:** plans in "Export for the patient", and the new
   patient-tables guard test. *Test:* `patientExport.test.ts`.

**Release 3: visits, payment and accept (steps 7–8)**

7. **sql/177 and step 3, visits and payment:** Auto-split, drag, + Visit,
   days and times, the pay modes (per visit, all at once, own instalments),
   the schedule. *Test:* the board's 4 visits and 678 / 0 / 988 / 798.
8. **sql/178 and step 4, accept:**
   - the checklist, the fresh code, booking, the deposit invoice, the
     schedule, the freeze;
   - "New version" and "Cancel plan".

   *Test:* accept on the test copy; the visits are in the calendar; the
   deposit invoice is in Invoices; editing the accepted plan is refused;
   v2 keeps v1.

**Release 4: jobs and the patient card (steps 9–10)**

9. **Jobs at the scan visit:** "Make jobs", Add Job pre-filled (with the new
   `initialCase` / `initialShare`), grouping, linking back, a "Decide later"
   shade made required. *Test:* make the board's three jobs; the e.max job
   is shared with the partner, who sees no patient; the plan shows
   "→ Job …".
10. **Patient card "Show plan",** the "Plan on 21" tooth action, the
    What's new text, and the Testing.md steps.

---

## 13. What is in v1, and what waits

| v1 | Waits, and for what |
|---|---|
| The patient price list extended for plans (prices, materials, partner, lab days and extra days, step kinds, names in four languages) | – |
| The `treatment_plans` module in the licence | Its price on the "Build your Wivo" page and in Stripe (self-serve step 9) |
| The builder, options A–D, the map with the plan layer, "Decide later", the price override | – |
| The options view on the desktop, full screen, and the PDF, in en, et, ru and lv | **The same view in the web app on a tablet** (the phone app has no plan screens yet); the rest of the app in Latvian (ROADMAP-2.5 L2) |
| Every PDF kept as a snapshot, prices valid until | Sending the PDF by e-mail from Wivo (needs the clinic's e-mail on, and a check of what an e-mail may carry) |
| Auto-split and hand editing, days and times typed in | **Date proposals from the calendar** (`freeSlots` on the desktop, needs a doctor or chair per visit; visits have no doctor FK or room today) and `estimateReady` with people's availability (WORK-STEPS-PLAN §8) |
| Per visit, all at once, and the clinic's own instalments (`payment_plans`) | **An instalment partner** (financing): a provider, a contract, and the lawyer on credit advertising |
| The deposit invoiced on accepting; the payment recorded with `payments.write` | Paying the deposit online (Montonio, ROADMAP-2.5 C4, PATIENT-PORTAL §6) |
| Accepting with the doctor's fresh code and "patient agreed in person" | **A drawn signature** (decision 3: after the lawyer); **the patient confirming in the portal** (PATIENT-PORTAL §5) |
| Jobs made at the scan visit through Add Job, shared with partners as today | **Outgoing Network orders** to a partner (3.0, WORK-STEPS-PLAN §6); a partner's step dates feeding the plan |
| – | **Stock reservation** from the accepted plan, and ordering (VISION steps 2 and 4, docs/STOCK.md §9) |
| – | The patient card's time slider; a tooth's history with the treatment card's entries (ROADMAP-2.5 T1, T2) |

---

## 14. Tests that guard the rules

- **The wording:** a test fails if any plan key (`plan.*`) in the app's i18n
  (en, et, ru), or any entry of the patient dictionary (en, et, ru, lv),
  contains "generat", "AI", "suggest", "recommended by Wivo", "best", or
  their et, ru and lv forms. "Doctor recommends" is the one allowed form,
  and it always carries the doctor's name.
- **The patient dictionary is complete:** every key exists in all four
  languages, with no empty value and no fallback to English.
- **No clinical defaults:**
  - a new clinic's price list has no plan part;
  - `shared/plan/` has no built-in steps, waits or materials (a test reads
    the module for literals);
  - Auto-split with no steps puts everything in one visit.
- **Order:** options keep the doctor's order, and the treatment rail keeps
  the clinic's order, whatever the prices.
- **The website:** `toPublicCatalogue` with a fully filled plan part
  returns exactly what it returned without it.
- **The patient's view and the PDF:** rendered with a partner material, they
  contain no partner name and no lab note.
- **Money:** fixtures 1–4 in TypeScript and in SQL give the same numbers.
- **Health data:**
  - the leak tests for every table and for `patient_price_list()`;
  - `requireMfa`, `anonFunctions`;
  - the access copy test and the new patient-tables guard;
  - a partner's `partner_job_view` of a job made from a plan holds no plan
    data.
- **The module:** `shared/permissions.test.ts` (every permission's module
  exists); without the module, the plan entry points are absent.
- **`noSqlInstructions`, `noHardcodedText`,** and `appVersion` for any Edge
  Function (none planned).

---

## 15. Decisions (Kevin, 2026-12-02)

| # | Question | Decision |
|---|---|---|
| Q1 | The patient price list | **Separate patient prices, in the one existing Settings → Patient price list** (the one online booking and the website use), extended for plans. No second patient price list (§4.1, §5.1). |
| Q2 | The licence | **A new paid licence module, `treatment_plans`** (§5.8). |
| Q3 | Who gets the permissions by default | **Owner, admin and doctors: read and write. Secretary: read. Technicians: none** (§5.8). Existing doctors and secretaries get them in sql/174. |
| Q4 | The signature | **No drawn signature in v1:** a fresh code and the tick. A drawn signature later, after the lawyer (§4.2). |
| Q5 | The discounts | **Decided: default.** The package discount is the doctor's entry per option, starting from the clinic's default (`planDiscountPct`) and capped by its maximum (`planDiscountMaxPct`). "All at once" is applied on top of it, as on the board (§5.6, §6.4). |
| Q6 | Instalments and the deposit's paperwork | **Decided: default.** The clinic's own interest-free instalments are enough for v1; a financing partner later, with the lawyer. The deposit is paid first and the instalments cover the rest. The deposit invoice says "Deposit (advance payment)", with the clinic's usual VAT treatment; the accountant checks the wording before release 3 (§4.7, §6.4, §9.2). |
| Q7 | The tablet hand-off | **Decided: default.** Leaving the patient's view needs the app lock. The desktop full-screen view is enough for v1; the web app on a tablet later (§8.3, §13). |
| Q8 | The access copy | **Decided: default.** Drafts are included, marked "draft". Nothing about who makes the work (§10). |
| Q9 | Languages | **Everything the patient sees (the options view and the PDF) in en, et, ru and lv from v1.** The rest of the app's Latvian is separate work (§8.3, §8.6). |
| Q10 | Logging reads | **Decided: default.** Opening a plan is not logged, as the patient card (§5.9). |
| Q11 | Jobs and times | **Decided: default.** One job per item, joined for connected teeth with the same maker; the doctor can split or join. Every visit needs a time before accepting (§5.5, §8.4). |
| Q12 | Deleting a patient | **Decided: default.** Plans and their snapshots go with the patient (cascade) (§5.2, §5.9). If Latvian medical record rules (ROADMAP-2.5 T1) require keeping them, that is a later change with its own migration. |
| Q13 | Where it sits | **In 2.5, after self-serve steps 1–5,** as four releases (§12; ROADMAP-2.5 T4). |

**Still for others, not for Kevin's decision here:**
- the accountant on the deposit invoice's wording and VAT (Q6), before
  release 3;
- the lawyer on a drawn signature (Q4) and on an instalment partner (Q6),
  both after v1;
- native speakers for the patient dictionary's Russian and Latvian, before
  release 2 (ROADMAP-2.5 §4 already lists them).

---

## 16. Test feedback (Kevin, 2026-12-04)

What changed after Kevin's first test of plans on the test copy. The
commits on `testing` say each item; docs/BUILD-LOG.md has the migrations and
what to test.

| # | What | Where |
|---|---|---|
| A1 | Options: **Present** (the doctor's, beside the patient: choose, or back to the plan; quick tweaks that re-present after a pause) and **Hand the tablet to the patient** (kiosk: no doctor controls, left by "Doctor" and the person's PIN or password). Q11 and Q41 in docs/OPEN-QUESTIONS.md | PlanOptions.tsx, PlanBuilder.tsx; sql/192 `staff_pins`, `set_my_pin`, `my_pin_set`, `check_my_pin`; Settings -> Security |
| A2 | No second title before a name that has one, in every language | shared/plan/patientText.ts |
| A3 | The patient's view is a plan page (light text on navy in Contrast), its buttons page buttons | PlanOptions.tsx |
| A4 | A service of 3 visits with empty waits is 3 visits (the next working day), not one | shared/plan/split.ts |
| A5 | The website says "from 1 200 € / tooth" for a per-tooth price, worked out from the one price | shared/portal/publicQuote.ts |
| A6, B | One editor for a service of the patient price list; issues said inline | Settings/ServiceEditor.tsx; Q44 |
| C1 | Per item: material, a framework (bar) with its price unit, the shade A1 to D4 | PlanBuilder.tsx, planDraft.ts, shared/plan/totals.ts |
| C2 | Per item: who makes it; a partner's usual wait as a hint | PlanBuilder.tsx, usePlanLabHints.ts |
| D1 | "Paid here" as a % of the option per visit, adding up to 100 | PlanVisits.tsx; sql/193 `pay_pct` |
| D2 | Visit fees: none, held; Q42 | |
| D3 | An accepted plan's schedule changed (the rest at once, a part in instalments), audited; an instalment invoiced like a visit | PlanReschedule.tsx, shared/plan/reschedule.ts; sql/194 |
| E1 | Each visit names its own type | sql/193 `visit_type` |
| E2 | The usual lab wait from the clinic's own jobs (median, 3 jobs at least), never applied by itself; Q43 | shared/plan/labTurnaround.ts |
| E3 | A wait in hours, days, weeks or months | sql/193 `wait_unit`, `wait_n` |
| E4 | No hint for a healing wait | shared/plan/labTurnaround.ts |
| F | The smile illustration: a plan, no code | docs/PLAN-SMILE-PREVIEW.md |
| G1 | The release tool's `--check` after a refresh | scripts/release.mjs |
| G2 | Bars: Q33, Q34 (the unit, sql/195), Q40 decided | docs/OPEN-QUESTIONS.md, docs/PLAN-FRAMEWORK.md |

