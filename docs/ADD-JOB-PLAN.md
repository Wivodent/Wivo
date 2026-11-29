# Add Job, CEREC-level: plan

**Status: built on `testing`, to test on the test copy (2026-11-29).** Ships before Dentiks gets 2.3.2;
Dentiks gets no release until this is done. References: the CEREC photos
(restoration type per tooth, design mode, material, implant + Ti base, Case
details), canvas boards AddJobCase and AddJobPhone, docs/WORK-STEPS-PLAN.md
items O, P, R.

## 1. Data model: a case item is a work item with more said about it

**Decision: no new table, and no rewrite of existing rows.** `jobs.work_items`
(jsonb) stays the one list of what a job is made of. A case item is a
`WorkItem` with optional fields added. Everything that reads work items keeps
working unchanged: pricing, payroll, step pay (sql/155 `job_items`), invoices,
accepting a Network order, partner views.

A new table would have meant changing every one of those readers. A rewrite
of every row would fire every audit, guard and stage trigger on every job,
for data the app can work out on read. The chosen way is reversible: older
builds ignore the new fields.

New optional fields on `WorkItem` (types/job.ts):

| Field | Meaning |
|---|---|
| `restoration` | crown, partial_crown, inlay, onlay, veneer, bridge, implant_crown, implant_bridge, bar (multi-unit + bar, All-on-X), denture_full, denture_partial, night_guard, splint, surgical_guide, wax_up, tray, smile_design, temporary, other |
| `pontics` | the pontic teeth of a bridge (CSV, as `implantaadid`); abutments are `hambad` minus `pontics` |
| `cantilever`, `connector` | bridge: cantilever allowed; connector `anatomic` / `intersection` |
| `materialId` | the catalog entry; `materjal` keeps the label as before |
| `method` | milled, printed, pressed, layered, cast |
| `shade` | `{ base, incisal?, cervical? }` per item; `jobs.varv` stays the first item's base, as today |
| `implantSpecs` | per tooth: system (manufacturer + line), platform / diameter, connection (screw-retained crown, custom abutment Ti / zirconia, Ti base hybrid + Ti base maker, multi-unit), scan body. `implantaadid` and `kruvid` are still written, so pricing and consumables read what they read today |
| `designMode` | Biogeneric individual / copy / copy & mirror, or free text; optional |
| `masina` | the machine (mill / printer), as today, now per item |

**One tooth belongs to one item** (bridges span several teeth), enforced in
`shared/case`.

**Old jobs:** `caseOfJob(job)` (shared/case/legacy.ts) reads any stored shape (no `restoration`,
legacy `too` / `hambad` columns) and works out the restoration from the work
type (catalogue kind, kind of teeth, the name). Saving writes the enriched
superset and keeps every field it found. A test proves that every old item
comes back unchanged field for field, and that the views render the same.

**sql/157** (additive, no row rewritten):
- `jobs.case_meta jsonb`: what is not a work item, today the missing teeth
  (`{ missing: [..] }`);
- the clinic's catalog goes in the existing `clinic_settings.pricing` jsonb
  (`caseCatalog`), not a new column, because an older database would fail
  the settings read: materials (manufacturer, product,
  category, methods, link to a stock item), implant systems (manufacturer,
  line, platforms), Ti bases, scan bodies, and the mapping "restoration +
  material category / method → work type";
- a read-only check, `sql/maintenance/check-case-conversion.sql` (no
  function, nothing changed): per clinic, how many jobs and items there are,
  how many read only from the old columns, and that none lacks a work type or
  has teeth that are not FDI numbers.

**sql/158:** Network order format v3 (docs/WIVO-ORDER-FORMAT.md): 1–20
items, each a catalogue work type with its teeth, options, implants and
abutment, kind, pontics, shade, material and note. Accepted, one job with one
work item per item. v1 / v2 orders are accepted as before; a custom request
stays v2.

**Machine as a step's doer (item 15):** the machine chosen on an item is
shown as the doer of the job's milling / printing step (on the step bar and
in Case details). The step's people stay people; nothing about who is paid
changes.

## 2. Screens

- **New job, 3 steps** (desktop): 1 Patient & who ordered (sets the client's
  price list), 2 Teeth & work, 3 Review (with due date, people, workflow,
  price).
- **Teeth & work:**
  - quick jobs;
  - an icon rail of brushes: select, single tooth, bridge, implant,
    multi-unit / bar, splint / guard, denture;
  - the chart (2D and the existing 3D, dentist view, Upper / Lower / All /
    Clear, click / shift-click / drag, right-click / long-press menu,
    Undo / Redo, keyboard);
  - the item editor (type, material from the catalog, method, machine,
    shade, implant per tooth, bridge connector / cantilever, design mode,
    note, options, work type);
  - Case details (every item with teeth, type, material, shade, implant,
    steps, price; edit / Same as tooth… / remove).
- **Phone:** the same state and logic: the chart on top, a bottom sheet for
  type and material, the case list.
- **Settings → Case setup:** materials, implant systems, Ti bases, scan
  bodies, and the mapping to work types.
- **Job page:** a case progress bar (the steps, the current one highlighted)
  and a read-only Case details.
- **Network order form:** the same picker, on the client side.

## 3. Future (not built)

- Quick-job suggestions from the scan. The case is plain data (teeth +
  restoration + material + work type per item), so a suggestion can fill it.
- Expected ready date from the steps (docs/WORK-STEPS-PLAN.md §8).
