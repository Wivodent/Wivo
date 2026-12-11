# Plan: a shared framework (bar) across items

**Status: all 8 steps built on `testing` (2026-12-03; see docs/BUILD-LOG.md
"A shared framework (bar), steps 1–4", "steps 5–6" and "steps 7–8").
Migration sql/191 (step 8) is written, not applied: Kevin applies it on the
test copy.**
Kevin's target is quoted in §1. Where the build differs from what was first
written here, the text below says what was built ("Built:").
Where Kevin has not decided, the plan takes a default, marked
**decided: default**. The real questions are in §16.

**On the ladder:** small release steps in 2.4.x, before 2.5.0 (§14). The
Network part (§11) is its own, later step, with the only migration (sql/191).

**Read with:**
- docs/WORKTYPE-OPTIONS-PLAN.md and `shared/pricing/workOptions.ts` (options
  today);
- docs/ADD-JOB-PLAN.md §1 and `shared/case/` (the case: items, teeth, one
  tooth one restoration);
- docs/WORK-STEPS-PLAN.md §13 and `shared/workflow/flow.ts` (the case flow,
  multi-item nodes, "Do together");
- docs/WIVO-ORDER-FORMAT.md (Network orders, versions 1 to 3);
- sql/155 (step pay), sql/159 (`job_stage.work_item_ids`), sql/163 (Network
  case orders), sql/114 (the audit of a job's work items), sql/188 (what a
  partner sees of work items).

---

## In short

1. **A framework (a bar) is a work item of its own**, stored in
   `jobs.work_items` like every item, with one new key:
   `"framework": { "on": [<item ids>] }`. Its teeth are the union of its
   items' teeth. No new table, no new column, no RLS change (§4).
2. **It is priced from the price list once, as its own line:** its work type
   is a **framework type** (`WorkType.raam: true`), priced per job (fixed) or
   per tooth (per unit of its span), with tiers, like any type. The items on
   it no longer carry the framework option (§6).
3. **Its steps come first and then merge into its items' later steps**, with
   the existing multi-item nodes: the bar's own steps are its own lane; from
   the first step after them, the bar and its items share one node per step
   (§7).
4. **Older builds stay safe by construction:** to them the bar is an ordinary
   item of its work type. They price it once, show it, invoice it in one
   line, give it steps, and keep its `framework` key when they save (§9).
5. **Existing jobs are never changed or repriced.** A job whose items carry
   the framework option offers "Make one bar", done only by a person (§10).
6. **Every bar change is in the job's History** through the existing audit of
   work items (sql/114): no migration for it (§8.6).
7. **Network orders get version 4** (an item may be a framework on other
   items, by their place in the order). This is the only migration, sql/191,
   and the last step (§11).
8. **Build order:** eight small commits in three releases (§14).

---

## 1. Kevin's target (2026-12-03)

> Shared framework (metal/titanium bar) across items. A framework is its own
> case component shared by several items:
> - When a framework is chosen, ask "Which items are on this bar?"
>   (checkboxes); its span = the union of their teeth; shown on the map as a
>   bar line under those teeth.
> - Priced ONCE as its own line (from the price list), not per item.
> - Its own steps (e.g. bar design, milling) come first, then merge into the
>   items' later steps (layering, glaze) using the existing multi-item flow
>   nodes.
> - If another item picks a framework, offer "Same bar as <item>?" so there is
>   never a duplicate by mistake.
> - The bar stays editable: "Edit bar" in Add Job and Edit job (tick/untick
>   items, span and map update). When an item is added to a job that has a
>   bar, ask "Is this on the existing bar (15–11)?". If the bar's own steps
>   are already done (e.g. milled), warn and offer a revision (existing
>   revisions flow, with reason and cost) or a new bar. Price recalculates if
>   it depends on the span; if already invoiced, offer the usual credit/extra
>   line. Every bar change goes to the job's History.
> - Works in Add Job, Edit job, job page, PDF, invoice lines (one line),
>   Network orders (v3) and pay per step.

Edge cases Kevin named: one item removed from the bar; the bar removed. The
others are in §12.

---

## 2. What happens today

Checked in the code on 2026-12-03. Kevin asked to be told.

**A framework is a work option of one item.** Two items that both pick it are
two independent copies: nothing links them.

1. **Data.** An option is `WorkOption { id, nimi, lisahind, kulu, yhik }` in
   `clinic_settings.pricing.tooValikud` (shared/pricing/workOptions.ts:37-50).
   A work type offers it through its groups (`valikuGrupid`, :52-61) and may
   set its own price for it (`valikuHinnad`, :63-73). Wivo's catalogue has
   a FRAMEWORK group (metal-bar, zirconia-framework, cocr-framework,
   peek-bar), only on the full-arch types
   (shared/pricing/workTypeCatalogue.ts:56-60, 124-133); implant crowns and
   bridges get RETENTION and ATTACHMENTS instead (:116-119). Each item stores
   its own choice: `valikud` (group key → option ids) and `valikuTegijad`
   (who makes it) (types/job.ts:173,179; shared/case/types.ts:143-144). "Copy
   from" and "Same as" copy `valikud` (shared/case/ops.ts:75, 406, 434).
2. **Price.** Each item's options are priced on that item, once (per job) or
   times the item's teeth (per tooth) (workOptions.ts:254-274). `quoteJob`
   makes one line per item per option, "<type> · Metal bar"
   (shared/pricing/quote.ts:170-177), and the rush multiplies it (:187-191).
   With a type's own option price, the type's unit counts (workOptions.ts:
   189-195). **So a metal bar on a 3-unit bridge and a 2-unit bridge, at
   200 € per tooth, costs 200 × 3 + 200 × 2 = 1 000 €; at 200 € per job it is
   400 €, charged twice.** The invoice makes one line per quote line
   (lib/invoiceCandidates.ts:81-101), so the bar is two invoice lines. Our
   cost is per item too (lib/jobCosts.ts:257-260; finance.ts).
3. **Flow.** No option adds a step. The only "only if" rules are digital,
   conventional, implants_gt_1, print, mill, printed_model
   (shared/workflow/workflow.ts:15); workOptions.ts:31 says "Not yet: stages
   that depend on an option". The case flow (useCaseFlow.ts) never reads
   `valikud`. An option can be turned into a step by hand (Convert to step,
   sql/155). Multi-item nodes exist: `job_stage.work_item_ids`
   (sql/159; flow.ts), one node per item per step by default (flow.ts
   `buildFlow`), "Do together" (`mergeNodes`) and Split (`splitNode`).
4. **Display.** The job page and the board card show one chip per item and
   option (lib/optionDoers.ts; JobDetail/OptionDoers.tsx; Board/JobCard.tsx;
   mobile/MobileJob.tsx). The print (JobReadView) does not show options;
   Case details does not name them, but the item's price includes them.
5. **Pay.** Option pay rules ("Only with option") match per item
   (lib/earnings.ts:338-368), so a bar on two items pays twice. Step pay
   (sql/155) pays per `job_stage` row: split nodes pay twice, a merged node
   once.
6. **Network v3.** Options travel per item (lib/orderView.ts;
   mobile/network/NetworkCaseBuilder.tsx; sql/163) and are priced per item
   with the client's option prices (lib/orderPrice.ts; sql/158).
7. **Related.** Item ids are UUIDs (`newItemId`, ops.ts:32-34). A `bar`
   restoration exists, as one of the joined kinds (bridge, implant bridge,
   bar: shared/case/types.ts), meaning an All-on-X bar item, not a part
   under other items. Nothing in Wivo prices one thing per job across items.

---

## 3. Locked rules this plan keeps

| Rule | Here |
|---|---|
| Wivo is not a medical device | Wivo never proposes a bar, never decides which items go on one, never ranks options. Every question ("Which items are on this bar?", "Is this on the existing bar?") asks about the order the person is entering. Nothing reads the patient's data to suggest a bar. |
| No personal data to partners | A bar carries no free text except its `note`, which `partner_work_items` already strips (sql/188). `framework.on` holds item ids of the same job only. |
| Migrations | Only sql/191 (Network v4), ASCII only, a new file, never applied by Claude, with the read-only check and `lock_anon_functions()`. |
| Never reprice silently | No job's price changes without a person choosing it (§8.3, §10). The bulk repricer never turns options into bars. |
| Old builds | Nothing a build before this one does may lose the bar or charge it twice (§9). |
| i18n | All new text in en, et, ru (the patient dictionary is not touched). |

---

## 4. The data model

### 4.1 Decided: the bar is a work item with a `framework` key

Three places were weighed:

| Where | Old builds | Price, steps, pay, invoice, Network | Verdict |
|---|---|---|---|
| `case_meta.frameworks` (sql/157) | An old Edit job rewrites `case_meta` as `{ missing }` whenever the missing teeth change (JobDetail/jobEdit.ts:238), so it **drops the bar**; an old build never prices it. | All new code. | No |
| A new table | Old builds never see it: no price, no step, no line. RLS, MFA policy, leak test, partner view, Network: all new. | All new code. | No |
| **A work item with `framework`** | Old builds read it as an item of its work type: priced once, invoiced in one line, given steps, kept when saved (`itemsToStore` and `caseItemOf` keep every stored key). | Reuses quote, invoice, cost, flow nodes, step pay, pay rules, audit, partner view and Network items. | **Yes** |

### 4.2 The stored shape (`jobs.work_items[]`)

```json
{
  "id": "6f1c…",
  "too": "Titanium bar",
  "hambad": "15,14,13,12,11",
  "restoration": "framework",
  "framework": { "on": ["a41e…", "b7d2…"] },
  "materjal": "Ti Grade 5", "materialId": "ti-grade-5", "method": "milled", "masina": "DWX-52",
  "designed_by": null,
  "note": "…"
}
```

| Key | Rule |
|---|---|
| `framework.on` | The ids of the items on the bar, in the case's order, at least 1 (§12: a bar on no item is only allowed when the person chose "Keep it"). **The link lives only here**: the items on the bar get no key back. One place, so it cannot disagree with itself. |
| `hambad` | The union of the items' teeth, in chart order. Written by the new build on every change of the bar or its items. Read as stored (§4.4). |
| `restoration` | `'framework'`. The marker is `framework`, not this: an old build that edits the item may rewrite `restoration` (see §9), and the new build sets it back on read. |
| `too` | A framework type (§6.1). |
| `materjal`, `materialId`, `method`, `masina`, `designed_by`, `note` | As on any item. No `shade`, no `finish`, no `valikud`, no `implantaadid`, no `pontics`. |
| `hind` | Only on a Network job (sql/163), as on any item. |

No other key changes. An item on a bar loses its framework option
(`valikud.framework`, or whichever of its groups holds the bar's option,
§6.2) when it is put on the bar; nothing else on it changes.

### 4.3 Types (`shared/case/types.ts`)

- `RESTORATIONS` gets `'framework'` (after `'bar'`). `CATEGORY_OF.framework =
  'bar'`. `RESTORATIONS_OF` is unchanged: the bar is not a brush; it is
  made by "Add bar" or by its option (§5).
- `export interface FrameworkLink { on: string[] }` and
  `CaseFields.framework?: FrameworkLink`.
- `export const UNDER: ReadonlySet<Restoration> = new Set(['framework'])`
  and `export const takesNoTooth = (r: Restoration) => OVERLAY.has(r) ||
  UNDER.has(r)`. A bar lies under its items: it takes no tooth away from
  them and is not a tooth's owner.
- `takesFinish('framework')` is false (no shade, glaze, stump shade).
- `SHARED_FIELDS` ("Same for all items") never reach a bar from a crown or a
  crown from a bar: sharing is by kind, and the bar's kind is its own.

### 4.4 Pure functions: `shared/case/framework.ts` (new, exported from `shared/case/index.ts`)

| Function | Does |
|---|---|
| `isFramework(item)` | `!!item.framework` |
| `barOf(state, itemId)` | The bar an item is on, or null |
| `membersOf(state, bar)` | Its items that exist, in the case's order |
| `canBeOnBar(state, item, bar?)` | Not a bar, not an overlay (`OVERLAY`), some teeth, all of them on one jaw, the bar's jaw when a bar is given. Returns a reason when not (`'framework'`, `'overlay'`, `'no_teeth'`, `'both_jaws'`, `'other_jaw'`, `'on_other_bar'`); null when it can. Built: it takes the case (for `'on_other_bar'`) |
| `spanOf(state, bar)` | The union of its members' teeth, chart order |
| `makeBar(state, typeName, itemIds, spec?)` | A new bar item after the last of its items, with `framework.on`, `hambad`, `restoration: 'framework'`; the bar's option taken off those items. Returns `{ state, made }` |
| `setBarItems(state, barId, itemIds)` | Tick / untick: `on` and `hambad` follow; an item now on the bar loses the bar's option |
| `removeBar(state, barId)` | The bar item goes; its items stay as they are |
| `settleFrameworks(state)` | After any change in the editor: ids of items no longer in the case leave `on`; an item on two bars stays only on the first; `hambad` follows `spanOf`; `restoration` is `'framework'`. A bar left with no item is kept and named by `frameworkProblems` (the editor then asks, §12) |
| `frameworkProblems(state)` | What a stored case says that the new build would not have written: a bar whose `hambad` is not its span, an id that is no item, an item on two bars, a bar on no item, a bar across both jaws. Used by Edit job's notice and its "Fix" (§9.3) |
| `askExistingBar(state, newItem)` | The bar to ask about when an item is added: a bar on the same jaw whose span the new item's teeth touch or lie within (one tooth of margin), else null |
| `sameBarOffer(state, item)` | A bar on the item's jaw, for "Same bar as <item>?", else null |

`ops.ts`: every `OVERLAY.has(...)` that decides who owns a tooth or whose
teeth are freed (`ownerOf`, `freeTeeth`, `applyRestoration`, `extendItem`,
`caseProblems`' "tooth twice") uses `takesNoTooth`. `removeItemsAt` (remove
the items on these teeth) leaves a bar alone: a bar is removed only by
"Remove bar". Built: `resetTeeth` leaves the bar's teeth as they are too; the
bar follows its items on the next `settleFrameworks`. "Copy from" never
crosses between a bar and an item (`copyShape` 'framework').

Also built: `framework.ts` exports `barsOf`, `barIds` (a stored `on` read
defensively), `barJaw`, `withoutOption`; a work type with `raam` makes
`'framework'` (`restorationOfType`), so a framework type is never offered for
an All-on-X bar or another kind, while an item of such a type WITHOUT the
`framework` key reads by its words as before (`restorationFor`): the marker
is the key.

`legacy.ts`: `caseItemOf` sets `restoration = 'framework'` when the stored
item has `framework`. Nothing else is changed on read, so a job opened and
saved unchanged still writes nothing (§9.3).

`chartModel.ts`: `ToothState` gets `bars: CaseItem[]` (the bars under the
tooth). A bar is never the tooth's `owner`.

---

## 5. Making and editing a bar (Add Job, Edit job, the phone)

One case editor serves Add Job, Edit job and the phone (useCaseEditor,
CasePanel, ItemFields, SelectionBar, ToothMenu). Every action below is a pure
change of the case, so Undo / Redo work.

### 5.1 The two ways to make one

1. **The item's framework option.** In an item's options, an option that a
   framework type stands for (`WorkType.raamValik`, §6.1) is shown as
   "Metal bar (one bar for several items)". Picking it does not store the
   option: it opens **"Which items are on this bar?"** with this item ticked.
   An option no framework type stands for behaves as today (an option on the
   item), so a clinic that has set nothing up sees no change. Built: the item
   editor and the tooth menu both go through `editor.setOptions`.
2. **"Add bar"** in the item list and in the selection bar (with teeth
   selected: the items on them are ticked). It lists the clinic's framework
   types. A clinic with none: "Add a framework type in Settings → Prices".
   Built: the words only, no link (the dialog has no way to Settings); the
   Network's order form offers no bar (`useCaseEditor({ bars: false })`)
   until order version 4 (§11).

### 5.2 "Which items are on this bar?" (`FrameworkDialog.tsx`, new, in NewJobWizard/case/)

- The bar's type (the clinic's framework types; the option's type is
  chosen when it came from an option).
- A checkbox per item of the case, in the case's order, with its colour,
  kind and teeth. An item that cannot be on it is shown greyed with the
  reason (`canBeOnBar`): "On the other jaw", "Has teeth on both jaws",
  "Lies over the teeth", "On the bar 23–25".
- Below: the span ("15–11 · 5 units") and, with payments.read, the price
  from the price list ("720 € · 5 × 144 €" or "650 €").
- Save, Cancel, and in "Edit bar" also **Remove bar**.

On the map the bar is a line **under** its teeth, from its first tooth to its
last, in the bar item's colour (MouthMap.tsx, SquareChart.tsx; the PDF's
`lib/mouthMapSvg.ts`). Clicking the line opens "Edit bar".

### 5.3 "Same bar as <item>?"

When an item picks a framework option, or "Add bar" is used, while the case
already has a bar on that jaw (`sameBarOffer`): **"Same bar as Implant bridge
15–13 (Titanium bar)?"** [Same bar] [A new bar]. Same bar: the item joins
it (`setBarItems`). A new bar: the dialog of §5.2 opens with this item
ticked. **Decided: default:** asked for any bar on the same jaw, whatever its
type, so a second bar is always a choice, never an accident.

### 5.4 "Is this on the existing bar (15–11)?"

When an item is added (Add Job or Edit job) and `askExistingBar` names a bar:
[Yes, on the bar] [No]. Not asked for an item that cannot be on it. **Decided:
default:** not asked for an item on the same jaw far from the bar (more than
one tooth away); "Edit bar" is always there.

### 5.5 The bar's row

The bar is a row of its own in the item list and in Case details: "Titanium
bar 15–11 · under Implant bridge 15–13, Crowns 12, 11", with its material,
method, machine, note and designer (ItemFields, without shade). Its price in
Case details is its own line. Each item on a bar shows a small "on the bar"
mark.

Built (step 6): the job page's work items (JobReadView, and so its print:
Print prints the Details tab) and the Mouth map's rows (JobMouthMap
`jobMapRowIn`) say "15–11 · 5 units · Under Implant bridge 15–13, Crown 12,
11" on the bar (no teeth count of its own) and "On the bar 15–11" on its
items (JobDetail/frameworkRead.ts); the maps draw its line (the live map since
step 3, lib/mouthMapSvg.ts for the PDF now). The patient's mouth
(Patients/mouthToday.ts) never gives a bar a tooth: it is drawn as a line
under the teeth its items still show, in its first item's colour, and not at
all once later work has taken all of them; it stays in each tooth's history,
never the work a tooth shows today, so the case editor's "Replace the
existing …?" (caseHistory) is about the crown on the tooth, never the bar.

### 5.6 After every change

`settleFrameworks` runs on every change made in the editor (in
useCaseEditor's commit, after `settleCase`), so the span and the map follow
the items at once: a tooth added to a crown on the bar widens the bar. It does
**not** run on the case Edit job opens with (§9.3).

---

## 6. Price, cost, rush, invoice

### 6.1 The price list entry: a framework type

`WorkType` (shared/pricing/workTypes.ts) gets two optional keys:

| Key | Meaning |
|---|---|
| `raam?: boolean` | A framework type: its items are bars under other items. Shown in Settings → Prices as "Framework (one for several items)". |
| `raamValik?: string` | The option id it stands for (`metal-bar`), so picking that option on an item makes a bar (§5.1). At most one type per option. |

Every build since 1.23 keeps a type's keys it does not know (the note on
`hiddenInPayRates`), so an older build saving the work types keeps both.

Its price is the type's own, read as for every type (`workTypePriceFor`):

- `hinnaTyyp: 'too'`: a fixed price for the bar;
- `hinnaTyyp: 'hammas'`: per unit of its span (its `hambad`, the union of its
  items' teeth), with tiers (`astmed`) if set;
- `soodushind`, `kulud` (our cost: the blank, the screws), `workflowId` (its
  own steps, §7) as on any type.

**Decided: default:** the catalogue gets five framework entries, kind
`'framework'`, unit `'too'`, not implant-based: `titanium-bar`, `metal-bar`,
`zirconia-framework`, `cocr-framework`, `peek-bar`
(shared/pricing/workTypeCatalogue.ts; their pictures are the options'
pictures, assets/worktypes/3d/options/<id>.webp). Added from the catalogue,
`raam` is true and `raamValik` is the entry's id when the clinic's option
library has that option. Settings → Prices pre-fills the price, unit and cost
from that option's library values, and says "Items that pick Metal bar will
share one bar from now on. Jobs made before keep their price."

A framework type must have a price: Settings refuses to save one without
`hind` ("A framework needs a price"). Built: the toggle cannot be turned on
without a price, and a framework type's price cannot be cleared
(Settings/FrameworkTypeBlock.tsx); the five catalogue entries' pictures are
the options' pictures, copied to assets/worktypes/3d/<id>.webp (every entry
has its own file there, workType3d.test.ts).

### 6.2 The quote (`shared/pricing/quote.ts`)

The bar is an item, so `quoteJob` already prices it once: one line "Titanium
bar", from its type, per job or times its teeth. Two changes:

1. `QuoteItem.framework?: boolean`. For a bar, `priceItem` stops after the
   type: no material and no €/tooth fallback (a bar priced as 5 teeth of
   zirconia is wrong). No type price: it is `unpriced`
   ("Titanium bar: no price in the price list").
2. Every caller passes it: the job page (JobDetailPanel.tsx), the wizard
   (`wizardQuoteInput`, toJobInput.ts), Case details (CaseDetails.tsx),
   invoices (lib/invoiceCandidates.ts `jobLines`), the repricer
   (lib/repriceJobs.ts), the order price (lib/orderPrice.ts).

The items on the bar no longer carry its option, so nothing is charged twice.

**The pricing unit (Q34, decided 2026-12-04; sql/195).** The clinic chooses
per framework type: per bar (the default, `hinnaTyyp: 'too'`), per unit of
its span (`'hammas'`, the items' teeth), or per implant that carries it
(`'hammas'` plus `raamYhik: 'implant'`; read through `frameworkUnitOf`). Per
implant counts the distinct implants (`implantaadid`) of the items in the
bar's `framework.on`, so every caller passes the job's items with the bar
(`quoteItemOf(item, items)`; `barImplantCount`). Tiers count implants too. No
implant marked: unpriced ("priced per implant, and no implant is marked on
its items"). A Network order's estimate does the same in the clinic's
database (sql/195 `client_order_estimate`, from the items at the bar's
places; an order can never say the count itself), and the catalogue says
`framework_unit: 'implant'` so the phone estimates and labels it alike
("300 € / implant").

### 6.3 Rush, cost, stock

- **Rush:** the bar is production, so the rush multiplies it like the work it
  belongs to. Nothing to change.
- **Our cost:** its type's `kulud` (per job or per unit of the span) and its
  material, through lib/jobCosts.ts and finance.ts as for any item. Nothing
  to change; tested.
- **Stock** (docs/STOCK.md): the bar's material and machine are an item's;
  consumption works as for any item.

### 6.4 The invoice: one line

`jobLines` (lib/invoiceCandidates.ts) makes one line per quote line, so the bar
is one line: "Titanium bar · teeth 15–11 · 720 €". Network jobs with item
prices (`itemPricesHold`, sql/163 `auto_invoice_make`) have a line per item,
the bar's included. `workWithOptionsLabel` lists the bar's type once.
Nothing in SQL changes.

### 6.5 The job's `too` and `hambad`

The job's flat `too` is the first item's type: the bar is stored after its
items, and the flat `too` is the first item **that is not a bar** (a job of
only a bar: the bar's). `hambad` is all items' teeth; the bar adds none.
(toJobInput.ts, JobDetail/jobEdit.ts `formWithCase`.)

### 6.6 The treatment plan (patient price list)

**Decided: default: no change in this plan.** A plan's items (sql/175) have no
bar: the patient's price for "All-on-4 on a bar" is one treatment in the
clinic's patient price list. When the jobs are made at the scan visit (Add
Job pre-filled), the lab adds the bar there. The lab's bar line never reaches
the patient's plan. (A bar inside a plan item is §16, question 7.)

---

## 7. Steps: the bar's own first, then shared with its items

### 7.1 The rule (`shared/workflow/frameworkFlow.ts`, new)

Given the bar's steps and its items' steps (each made as today:
useCaseFlow `defaults`, from its work type's template, else the job's):

1. **The bar's own steps** are its type's template (Settings → Case setup →
   Steps per work type), without the clinic's final step. **Decided:
   default:** a framework type with no template of its own takes the job's
   template up to and including its first making step (a step whose icon is
   milling or printing, `stageIconOf`); with none, the first step only.
2. **The items' later steps** are each item's steps that come after the
   bar's last own step in the clinic's step order (`orderKeys` with the
   stage order), the final step included.
3. The bar's path is its own steps, then every later step any of its items
   has. On each later step, the bar and the items that have it share **one
   node** (the same `group`: `~bar:<bar id>`, made here, as "Do together"
   does).
4. An item's steps before the merge stay its own, one node per item, as
   today (the crowns' design runs beside the bar's design). A step the bar and
   an item both have before the merge (both milled) stays two nodes; "Do
   together" joins them if wanted.

Example: bar = [Bar design, Milling]; crowns 12, 11 = [Design, Milling,
Layering, Glaze, Done]; implant bridge 15–13 = [Design, Layering, Glaze,
Done]. Nodes: Design (crowns), Design (bridge), Bar design (bar), Milling
(crowns), Milling (bar), then Layering, Glaze and Done each one node for
[bar, crowns, bridge]. Layering is "now" only when Milling of the bar, and each
item's earlier steps, are done, because the bar's path runs through it.

Built: `frameworkFlow.ts` exports `barOwnSteps(steps, hasOwnTemplate,
finalKey, isMaking)` (rule 1: useCaseFlow's defaults for a bar item),
`barSteps(steps, bars, stageOrder): FlowSteps` (rules 2–4 on the case's
steps: every bar's later steps and its items' shared ones grouped
`~bar:<id>`, the items' `base` too, so a rebuild does not take the group for
an edit; an item off a bar leaves it; a step put elsewhere by hand, or Split,
stays; the same object back when nothing changes) and `rejoinBar(nodes,
items, { barId, memberIds, wasOn }, stageOrder, own?): FlowSteps` (§7.3).
useCaseFlow.ts applies `barSteps` after `reconcileFlow` on every change, and
`flowForCreate` once more, so `madeFrom` needs no bar: a change of the bar's
items regroups the steps at once, without a rebuild offer.

### 7.2 Nothing new in the database

A node is a `job_stage` row with `work_item_ids` (sql/159); the bar's id is an
item id like any other. `create_job`'s flow, `save_job_flow`, step due dates
(sql/190), the ready-date estimate (sql/186) and step durations (sql/185) read
nodes and need no change.

### 7.3 An existing job

Edit job never writes the flow (jobEdit.ts, unchanged). After a bar is made,
changed or removed in Edit job, the job page's flow card (JobFlowNow.tsx)
says, as it does for a new item: **"The bar's items changed: update the
steps"**, which opens Edit flow with `rejoinBar` applied: the bar's not-done
later nodes take the bar's items now; an item no longer on it leaves them
(Split); **a done node is never changed**. A new bar's own steps are added
before its items' first not-done later step.

Built: shared/workflow/frameworkFlow.ts `barsOffTheirSteps(nodes, bars)`
finds a bar whose steps no longer follow its items, from the stored job alone
(nothing is remembered from the edit): a bar with items and no node, or one
whose shared nodes not yet done hold other items than it is on now (a done
node never asks, since it is never changed); `wasOn` is every item its nodes
share. `rejoinBars` applies `rejoinBar` to each, one after the other. The job
page's flow (JobSteps.tsx) shows "The bar's items changed: update the steps"
with [Update the steps], which opens Edit flow with the result; a new bar's
own steps are `barOwnSteps` of its type's template, else the job's
(`template_id`), else the default. In Edit job, the flow card (JobFlowNow)
says "The bar's items changed: after saving, update the steps on the job
page" (Edit flow is reached only after saving, as for a new item).

### 7.4 Pay per step: counted once, no change

Step pay (sql/155 `step_pay_amount`) pays per node and, inside a node, per
item by that item's type and rate. The bar is one item:

- on its own nodes, its type's rate for that step (per tooth: its span;
  per item or per job: once);
- on a shared node, its type's rate for that step if the clinic set one,
  plus each item's. A merged node pays once, as today.

So the bar is paid once per step, by its own rate, which Payroll → Pay rates
shows as the framework type's row. Nothing changes in sql/155 or
shared/workflow/stepPay.ts; a test proves it (§15).

### 7.5 Pay per item (lib/earnings.ts)

- Rules per work type pay the bar once, as one item of its type.
- **Decided: default:** a rule "Only with option Metal bar"
  (`worker_rates.option_key`) matches a bar whose type stands for that option
  (`raamValik`), **once**, for the bar's teeth, and no longer matches its
  items (they do not carry the option). `rateHasOption` gets the bar's
  synthetic choice `{ framework: [raamValik] }`. The doer is the bar's
  designer or the job's technician (a bar has no `valikuTegijad`).
- The board card and the job page show one chip for the bar
  (lib/optionDoers.ts, OptionDoers.tsx, JobCard.tsx, MobileJob.tsx): "Titanium
  bar" and the people of its current step, instead of one chip per item.

Built (step 6): lib/earnings.ts gives a bar's pay item `framework: true`
and `rateCovers` reads its options as `barChoice(type)` (`{ framework:
[raamValik] }`), so an option rule pays the bar once (per job: once; per
tooth: its span) and its items, which no longer carry the option, not at
all; a per-type rule pays it as one item of its type. The chip (lib/
optionDoers `barChips`, OptionDoers.tsx: the board card, the job page, the
phone) is "Titanium bar 15–11" with the bar's designer, else the job's
technician, the same person its pay goes to: **not the people of its current
step** (the card does not read the steps; a step's people are on the flow).
It has no person button (a bar has no option doers). The step pay test is in
sql/test/caseFlow.test.ts (a flow job's nodes are where step pay counts the
bar): the bar's own Milling pays its type's rate for its 5 units, the merged
Layering node of bar + 2 items is one line.

---

## 8. Changing a bar on an existing job (Edit job)

### 8.1 What counts as a change

Ticking or unticking an item, an item on it removed from the job, its type,
removing the bar, and any change of its items' teeth (its span follows).

### 8.2 The bar's own steps are already done

Edit job knows the job's nodes (useJobNodes). When a change alters the span
or the items of a bar whose own nodes have a done mark, before saving:

> **The bar is already milled** (Milling done 2 Dec, Kadri).
> Changing which items are on it means making it again.
> [Remake the bar] [Make a new bar] [Cancel]

- **Remake the bar:** the case change is saved, then the revision form
  (RevisionBlock / RevisionEditFullscreen) opens with `work_items` = [the
  bar as it is now], the usual reasons and cost (`price`, `taspidev`,
  `extra_costs`). Nothing new: it is the existing remake.
- **Make a new bar:** the old bar keeps its items and steps as they were;
  the change becomes a new bar item (a new id, its own steps through §7.3).
  The items moved to the new bar leave the old one; if the old one is left on
  no item, §12's question follows.
- **Decided: default:** no third "only correct the record" choice; see §16,
  question 3 (docs/OPEN-QUESTIONS.md 35).

Built: JobDetail/frameworkEdit.ts (pure) and FrameworkEditParts.tsx. The
question is asked on Save (`doneBarAsk`: a bar this edit changes, §8.1, whose
own nodes, those with the bar and none of the items it was on, have a done
mark; it names the last one: "The bar's Milling is already done · Milling
done 2 Dec, Kadri"), once per bar per edit. A job made before the flow (its
steps cover every item) has no own steps of a bar, so it never asks. **Make a
new bar** deviates slightly: the old bar keeps what it was made as (type,
material, teeth, note, steps) and is left on **no item** (all its items are
the new bar's or were taken off), and "The old bar is on no item now. Remove
it too?" follows at once ([Remove the bar] / [Keep it]); the plan's "the
items moved leave the old one" would have left an unticked crown alone on the
old bar. Nothing is saved until Save. **Remake the bar** saves the change,
then opens the remake form (RevisionEditFullscreen) with `work_items` = [the
bar as it is now] and the note "Remake the bar: Titanium bar 15–11". A done
bar **removed** asks too, with [Remove the bar] [Cancel].

### 8.3 The price

When the bar's quote line changes (per-unit price and a new span, a new type,
a bar added or removed), Edit job shows under the price, with payments.read:

> The bar's price: 600 € → 720 € (5 → 6 units). [Use the new price]

The job's price (`hind`) changes only on that click, as for any work change
on a priced job today (JobDetailPanel `hindAutoRef`). Never silently.

**Already invoiced** (the job is on an invoice that is not cancelled,
`billedKeys`):

- the price goes **up**: [Bill the difference] adds a revision charged to
  the client with the difference as its client price (2.5.0, sql/210) and
  the note "Bar changed: 15–11 → 16–11"; it is billed as its own line, as
  charged remakes are (invoiceCandidates by `job_id:revision_id`);
- the price goes **down**: "This job is on invoice 2026-041. To give the
  difference back, make a credit note." with a link to the invoice
  (InvoiceLifecycle "Create credit note"); the job's new price is then billed
  again;
- the job's own price is not changed on an issued invoice.

These are the existing tools; nothing new in the database.

Built: `barPriceChanges` (each bar's quote line before and after the edit,
its type's price only, the rush and the discount as on the job) under the
price in Edit job, with payments.read, for an existing job that has a price
(one without is priced automatically, as before). [Use the new price] moves
the job's price by the difference (so a price set by hand keeps its own
adjustment). On an invoice (`jobInvoice`: not cancelled, the job's own line)
[Use the new price] is not offered: higher, [Bill the difference] adds a
revision charged to the client with the difference as its client price
(2.5.0: `bill_to: 'client'`, no `price`, it cost the lab nothing), done at once (status the done
stage, its finished date today) and paying nobody (`taspidev: false`), the
note "Bar changed: 15–11 → 16–11"; it is billed as its own line. Lower: "This
job is on invoice 2026-041. To give the difference back, make a credit note
(Invoices → 2026-041 → Create credit note)": the invoice is named, not
linked (the job page has no way to the Invoices page).

### 8.4 One item off the bar

Untick (or the item's own menu: "Take off the bar"). The span and the price
line follow (§8.3); §8.2 if the bar is done. The item keeps everything else.
It does not get the framework option back. **Decided: default:** the screen
says "Not on a bar any more" and the person picks a framework for it if one
is wanted.

### 8.5 The bar removed

"Remove bar" in "Edit bar" or the bar's row: "Remove the bar? Its items stay."
§8.2 when its steps are done. Its nodes are left to Edit flow, as for any
item removed today (JobFlowNow).

### 8.6 History

The job's History already records every change of a work item (sql/114
`audit_list_changes`, read by lib/auditSearch.ts):

- a bar made: "Added: Titanium bar 15,14,13,12,11";
- items ticked or unticked: "Titanium bar 15,…: Teeth 15,14,13,12 →
  15,14,13,12,11, Items on the bar changed" (an unknown key is recorded as
  `changed` by default; its label is new: `audit.field.framework`, "Items on
  the bar");
- its type, material, price: as for any item;
- removed: "Removed: Titanium bar 15,14,13,12,11";
- a remake of it: the remake's own entries.

No migration: only the label in lib/auditSearch.ts (`fieldLabel`) and i18n.

Built: the key is `auditField.framework` ("Items on the bar"), as every field
label in lib/auditSearch.ts is named (`auditField.*`, not `audit.field.*`).
sql/test/auditEdits.test.ts proves on sql/114 as it is that a bar made, its
items changed (teeth old → new, "framework" changed) and removed are each in
the job's History.

---

## 9. Older builds

### 9.1 What they see

Every build before this one reads the bar as an ordinary item of its work type:

| Where | An older build |
|---|---|
| The item list, Case details, the job page | "Titanium bar 15,14,13,12,11", an item like any other |
| The map | Its kind from its type's words: "Titanium bar" reads as `bar` (classify.ts `\bbar\b`), a zirconia framework as `other`; it may hide the marks of the crowns under it. Cosmetic only. |
| Price | Its type's price, once; the items without the option: the same total as the new build |
| Invoice | One line for the bar |
| Steps | Edit flow shows it as an item's lane, with its nodes |
| Step pay, pay rules | As the new build (the database pays; per-type rules match the bar's type) |
| A partner's build | As above; the partner sees no patient data in it (§13) |

### 9.2 What they must not break, and why they do not

- **Saving the job.** The released builds (up to 2.4.2, the Dentiks
  hotfix) edit work items in JobDetail/WorkItemsField.tsx, which changes an
  item as `{ ...item, ...patch }` and leaves the others as they are. The case
  editor's Edit job (on `testing` since 2026-12-02) writes an item it did not
  change exactly as stored and a changed one from `caseItemOf`, which keeps
  every stored key (jobEdit.ts `itemsToStore`). `framework` survives all of
  them.
- **Pricing on save.** An old build re-prices only when the work changed and
  the job had no price (`hindAutoRef`); its quote prices the bar from its type,
  once. If the bar's type had no price, an old build would fall back to
  material or €/tooth: Settings requires a price for a framework type (§6.1).
- **`case_meta`.** Untouched by this plan, so an old build's rewrite of it
  loses nothing.

### 9.3 What they can still do wrong, and how the new build shows it

An old build does not know the bar's rules, so a person on it can:

1. apply a restoration to a tooth under the bar, which takes the tooth out of
   the bar item (it is not an overlay there);
2. delete an item on the bar (its id stays in `on`);
3. change an item's teeth (the bar's span is then stale);
4. delete the bar (fine: its items stay).

**Decided: default:** the new build never repairs a stored job on its own.
Opening it, `frameworkProblems` lists 1–3; Edit job shows "The bar was
changed in an older version of Wivo: 15–12 is stored, its items cover 15–11"
with **[Fix the bar]**, which applies `settleFrameworks` as an edit (the case
changes, so the price offer of §8.3 follows). The job page draws what is
stored. Opening and saving a job unchanged still writes nothing (the round
trip of jobEdit.ts).

Built: `oldBuildProblems` shows the stale span, an item that is gone and an
item on two bars ("The bar was changed in an older version of Wivo: 15–11 is
stored, its items cover 15–12") above Edit job's case editor, with [Fix the
bar] (`settleFrameworks` as an edit). A bar on no item (a choice) and a bar
across both jaws (no build writes it, settle cannot mend it) are not offered.
Any other change in the editor settles the bar too (§5.6), so the notice goes
with it.

**Decided: default:** no database guard against older builds (none is
needed for safety; §9.2). Kevin raises the minimum version with the release
tool (docs/RELEASE.md §6a) when a clinic starts using bars; §16, question 6.

---

## 10. Existing jobs with the framework option on items

- **They stay exactly as they are**: the option on each item, priced per item,
  forever. No migration touches them, the repricer (lib/repriceJobs.ts) never
  converts them, and their invoices do not change.
- **"Make one bar"** is offered on the job page and in Edit job when at least
  two items of the job carry the same framework option, the clinic has a
  framework type that stands for it (`raamValik`), and the items are on one
  jaw. It opens Edit job with the bar proposed (`makeBar` on those items, the
  option taken off them) and shows the price before and after:

  > Now: Metal bar on 2 items, 400 €. As one bar: 250 €.
  > [Use the new price] (or, invoiced: §8.3)

  Nothing is saved until the person saves. Steps: §7.3. History: §8.6.
- A job whose items carry the option and the clinic has no framework type:
  nothing is offered.

Built (step 7): JobDetail/makeOneBar.ts (pure) `oneBarOffers(kase, types,
options)`: per option the items carry, `frameworkTypeFor` names the type;
the items that carry it and can be on a bar (`canBeOnBar`, not already on
one) are grouped by jaw, and a jaw with two or more is one offer (items on
both jaws: one offer per jaw, never one bar across them). `proposeOneBar` is
`makeBar(kase, type, items, { option })`. The job page shows "Metal bar is on
2 items (Implant bridge 15–13, Crown 12, 11). They can share one bar of
Titanium bar, priced once." with [Make one bar] (with Edit jobs), which opens
Edit job (`startEditing(offer)`: `openCase` with the stored case, then the
bar applied with `setCase`, so `caseStart` stays the stored case); Edit job
shows the same offer above the work. The price: `barPriceChanges` knows a bar
made in this edit on items that carried its type's option (`fromOption`) and
says "Now: Metal bar on 2 items, 900 €. As one bar (Titanium bar 15–11):
720 €." under the price; "Now" is the option's lines on those items
(`optionLines`, the rush as on the job), so it equals the job's quote before
minus after. [Use the new price] / [Bill the difference] / the credit note
are §8.3's (`BarPriceLine`, `differenceRevision`: "Made one bar: Metal bar on
2 items → Titanium bar 15–11"). Steps: the job page's "update the steps"
(§7.3, a bar with no node). The repricer is unchanged and proved never to
convert (makeOneBar.test.ts).

---

## 11. Network orders: version 4 (sql/191)

### 11.1 Why a new version

A version never changes once a clinic has it (docs/WIVO-ORDER-FORMAT.md,
"Versions"), and version 3's item keys are a closed set (shared/network/order.ts
`ITEM_KEYS`; sql/158 `order_case_problem`). So a bar is **version 4**: version
3 plus one optional item key.

```json
{
  "format": "wivo-order", "version": 4,
  "items": [
    { "work_type": "Implant bridge", "teeth": "15,14,13", "implants": "15,13", "restoration": "implant_bridge", "pontics": "14" },
    { "work_type": "Zirconia crown", "teeth": "12,11", "restoration": "crown" },
    { "work_type": "Titanium bar", "teeth": "15,14,13,12,11", "restoration": "framework", "framework": { "on": [0, 1] } }
  ],
  "shade": "A2", "due": "2026-12-20", "patient_ref": "TF-DE-261203-004", "notes": null
}
```

| Rule | |
|---|---|
| item `framework.on` | 1 to 19 distinct integers, each the place (0-based) of **another** item of the order that is not itself a framework; an item is on at most one framework |
| item `restoration` | `framework` allowed only with `framework`, and required with it |
| item `teeth` of a framework | equal, as a set, to the union of its items' teeth; one jaw |
| item `work_type` of a framework | a catalogue entry marked `framework: true` |
| no new free text | the patient is still named only by `patient_ref` |

### 11.2 sql/191 (`191_order_framework.sql`)

Each function is taken from its **latest** migration (grep `create or replace
function public.<name>` in sql/) and changed only as said:

1. `order_case_problem(p_org, p)`: accepts `version` 4 with the rules of
   §11.1; `restoration` list gets `framework`.
2. `client_new_order(p_session, p_payload)`: accepts `'4'` (version 3's path).
3. `client_order_estimate(p_org, p_customer, p_payload)`: version 4 as 3 (the
   bar is an item priced once by its type's client price).
4. `client_catalog(p_session)`: `order_version` 4, and `framework: true` on an
   entry whose work type has `raam`.
5. `accept_order_case(...)`: version 4 as 3, then each framework item's
   `framework.on` mapped from places to the new item ids (as
   `order_flow_nodes` maps the flow's places), `restoration: 'framework'`,
   no `bridge`.
6. Every other `version = '3'` branch (sql/158, sql/163: the order's status
   and items) reads `in ('3', '4')`.
7. Ends with `select public.lock_anon_functions();`. No new table; the
   read-only check `sql/maintenance/check-order-framework.sql`; the schema
   check regenerated (`WRITE_SCHEMA_CHECK=1 npx vitest run --mode unit
   sql/test/schemaCheck.test.ts`). ASCII only.

### 11.3 The apps

- shared/network/order.ts: `KEYS[4]`, `ITEM_KEYS_V4` (+ `framework`),
  `caseProblems` for version 4, `ORDER_VERSIONS` includes 4; the Edge
  Functions that check orders (`network-client`) are deployed after sql/191.
- The client's case builder (mobile/network/NetworkCaseBuilder.tsx) uses the
  same editor and dialog (§5). It sends version 4 only to a clinic whose
  catalogue says 4. To a clinic on version 3 a bar cannot be sent: "This lab
  does not take a shared bar yet: choose the framework on each item", and the
  options per item work as today.
- lib/orderView.ts shows the bar's row; lib/orderPrice.ts prices it once.
- The client reads its order back as before; the bar is an item of it.

Built (step 8): sql/191_order_framework.sql redefines, each from its latest
migration, `order_case_problem` (version 4's rules; the messages "A bar names
the items it is under", "A bar's teeth are its items' teeth", "A bar is on one
jaw", "A bar's work type is a framework type"), `client_order_estimate`,
`client_catalog` (`order_version` 4, `framework`, and also
`framework_option` = the type's `raamValik`, so an option picked on an item
makes a bar on the client's side too), `client_new_order` (the order's
`work_type` is its first item that is not a bar), `accept_order_case` (a
place that is not another item, or names a bar or itself, is **left out**
on accepting, never trusted: the order was checked when it came in) and
`quote_client_order`. `order_flow_nodes` needed no change: the flow names
the bar by its place like any item. shared/network/order.ts: `WivoOrderV4`,
`OrderItemV4`, `isCaseOrder`, `ORDER_VERSIONS` 1–4, the problem
`'framework'`; its generated copy for `network-client`. The client's form
(NetworkCaseBuilder `bars`) has Add bar, Edit bar, the dialogs and the
option path only when `orderVersionFor(catalog) >= 4`; **a case is sent as
version 4 only when it has a bar** (`caseOrder`), any other as version 3, so
nothing changes for a case without one. A bar refused anyway (the function
not deployed again): "This clinic does not take a shared bar yet: choose the
framework on each item", bars off for that order; a bar in a case sent again
to a clinic on version 3 says the same and blocks Send. The clinic's Accept:
the bar priced once by its type (`quoteItemOf`), its own steps first and then
one node with its items (lib/orderFlow `barOwnSteps` / `barSteps`, the
making step from the clinic's stage icons); CaseOrderView (both sides) shows
"15–11 · 5 units · Under …" and "On the bar 15–11".

---

## 12. Edge cases

| Case | What happens |
|---|---|
| One item taken off the bar | §8.4: span and price line follow; warning if the bar is done |
| The bar removed | §8.5: its items stay; warning if done |
| **The last item taken off** (untick, delete, or moved to another bar) | **Asked:** "The bar is on no item now. Remove the bar too?" [Remove the bar] (default) [Keep it]. Kept: the bar keeps its stored teeth and is flagged on the job page ("On no item") until an item is ticked or it is removed. |
| An item on the bar deleted from the job | As taking it off (§8.4), then the item goes. The last one: the question above. |
| Two bars in one job (left and right, or upper and lower) | Two bar items, each with its own `on`, line, price line and steps. Their spans cannot overlap: an item is on one bar, and one tooth belongs to one item. |
| A bar with a single item | Allowed: a bar is a bar, priced by its type, with its steps. §16, question 1, on All-on-X single-item prices. |
| An item with teeth on both jaws ("Crowns 16, 46") | Cannot be ticked ("Has teeth on both jaws"); the person splits it into two items first. |
| An item on the other jaw | Cannot be ticked ("On the other jaw"). |
| An overlay (night guard, wax-up, guide) | Cannot be on a bar. |
| A bar picked on an item already on a bar | "Same bar as …?" never makes a second bar on the same item: the item is on that bar; changing its type is "Edit bar". |
| "Copy from" / "Same as" from an item on a bar | Copies the item's settings, never the bar membership. If the target is on the same jaw, §5.4 asks. |
| Duplicate job | The case is copied with its ids (as today), so `on` stays valid. A new build that gives new ids maps `on` with them. |
| An old build changed the job | §9.3: notice and [Fix the bar]. |
| A partner's shared job | §13. |
| Rush | §6.3: multiplied like the rest of production. |
| Price per unit with a gap (items on 15–14 and 12–11, nothing on 13) | **Decided: default:** units = the union of the items' teeth (4); the line is drawn 15–11. §16, question 2. |
| The bar's type deleted or archived in Settings | As any type: archived types stay on old jobs and keep pricing. Not offered for new bars. |
| A framework type set to `raam: false` later | Existing bars keep `framework` and stay bars; new bars cannot use the type. |
| Treatment plan | §6.6: no bar in plans in this plan. |

---

## 13. Partners and shared jobs

- A partner organisation (sql/092) sees a shared job's work items through
  `partner_work_items` (sql/188), which removes `note`, `designed_by` and
  `replaces`. The bar's `framework.on` (ids of the job's own items),
  `too`, `hambad`, material and method are job information, not about the
  patient. **No change to sql/188.** A test proves the bar reaches the partner
  without its note (§15).
- A partner sees the bar line on its map and the bar's row, as job info.
- The save guard on shared jobs (sql/092) treats the bar like any item.
- Network clients (§11) are not partners: they send their own order and read
  back only that order.

---

## 14. Build order: small commits, each testable

**Every step:** on `testing`; its tests; en/et/ru; screens checked with the
preview shots; What's new text when it reaches the customer.

**Release A (no migration): the bar in the case, the price list and the flow**

1. **The model, pure.** shared/case/types.ts (`framework` restoration,
   `FrameworkLink`, `UNDER`, `takesNoTooth`), shared/case/framework.ts (§4.4),
   ops.ts (`takesNoTooth`, `removeItemsAt`), legacy.ts (`caseItemOf`),
   chartModel.ts (`bars`). *Test:* `shared/case/framework.test.ts` (make,
   tick, untick, remove, settle, problems, both-jaw and overlay refusals, two
   bars); legacy.test.ts (a stored bar comes back key for key); ops tests
   (a crown applied under a bar does not shrink the bar; nothing else in
   ops changes).
2. **The price list.** `WorkType.raam` / `raamValik`, the catalogue's five
   entries (`kind: 'framework'`), Settings → Prices (the toggle, "Stands for
   option", the required price, the pre-fill), `QuoteItem.framework` and its
   callers (§6.2), the job's flat `too` (§6.5). *Test:* quote.test.ts (a bar
   per job and per unit with tiers, rush, no material fallback, unpriced
   without a type price); workTypes keep-unknown-keys test; invoiceCandidates
   test (one bar line); jobCosts test (the bar's `kulud` once).
3. **The case editor.** FrameworkDialog.tsx, "Add bar", the option path
   (§5.1), "Same bar as …?", "Is this on the existing bar?", "Edit bar", the
   bar's row, the last-item question, the map line (MouthMap, SquareChart),
   `settleFrameworks` on commit; Add Job, Edit job and the phone's Add Job.
   *Test:* caseScreens tests for each question; a crown 13 added to a
   15–11 case asks; untick the last item asks; mapUnchanged snapshots stay
   equal for a case without a bar.
4. **The flow.** shared/workflow/frameworkFlow.ts (`barSteps`, `rejoinBar`),
   useCaseFlow.ts. *Test:* frameworkFlow.test.ts (the §7.1 example node by
   node; Layering is "waiting" until the bar's Milling is done; a done node
   is never changed by `rejoinBar`; an untick splits the item out of the
   shared nodes); flowForCreate sends the bar's id in `work_item_ids`.
5. **Edit job on an existing job.** The done-steps warning and its two
   answers (§8.2), the price line (§8.3) with the invoiced cases, the flow
   card's "update the steps" (§7.3), `frameworkProblems` and [Fix the bar]
   (§9.3), the History label (§8.6). *Test:* jobEdit.test.ts (a job with a
   bar opened and saved unchanged writes nothing; untick writes the bar's
   `hambad` and `framework` and nothing else; a stale stored bar is shown, not
   rewritten, until Fix); auditSearch test ("Items on the bar").
6. **The read side and pay.** The job page (JobCaseDetails), the print and
   PDF (JobReadView, lib/mouthMapSvg.ts), the board card and phone chip
   (optionDoers), the patient card's mouth (Patients/mouthToday.ts: a bar is
   drawn as a line and never owns a tooth), the case history layer
   (caseHistory.ts: "Replace the existing …?" never asks about a bar),
   lib/earnings.ts option rules (§7.5). *Test:* mouthToday and caseHistory
   tests; earnings test (an option rule pays the bar once); a step pay test
   in PGlite (sql/test): a merged Layering node of bar + 2 items pays once,
   the bar's own Milling node pays the bar's rate for its span.

**Release B (no migration): existing jobs**

7. **"Make one bar"** (§10). *Test:* offered only with ≥ 2 items with the
   same option, a type that stands for it, one jaw; nothing saved without
   Save; the price changes only on [Use the new price]; the repricer never
   converts.

**Release C: Network**

8. **sql/191 and order version 4** (§11). *Test:*
   `sql/test/networkFramework.test.ts` (a v4 order is accepted into one job
   whose bar's `on` holds the new ids; refused: an `on` naming itself, a
   framework, an item twice, a missing place, teeth not the union, both
   jaws; a v3 order with `framework` is refused; a clinic on 3 never gets a
   4); shared/network/order.test.ts; anonFunctions, requireMfa (no new
   table), schemaCheck regenerated, the ASCII test. Kevin's steps: apply
   sql/191 on the test copy, `notify pgrst, 'reload schema';`, deploy
   `network-client`, run the read-only check.

**Docs, with the steps that change them:** docs/WORKTYPE-OPTIONS-PLAN.md (the
option that a framework type stands for), docs/WIVO-ORDER-FORMAT.md (version
4), docs/BUILD-LOG.md, Testing.md (a bar on two items end to end: Add Job, the
board, Edit job untick, the invoice line, the pay line).

---

## 15. Tests that guard the rules

| Test | Guards |
|---|---|
| legacy.test.ts: a stored bar round-trips key for key | Old and new builds keep `framework` |
| jobEdit.test.ts: `itemsToStore` keeps `framework` on a changed and an unchanged item (the released builds' WorkItemsField spreads items, §9.2; checked by reading, once, in the build log) | An older build's save keeps the bar |
| quote.test.ts: a bar never falls back to material or €/tooth | A bar is never priced as teeth |
| invoiceCandidates test: one line for the bar | "One line" |
| sql/test step pay: bar + items merged node pays once | "Pay per step counts it once" |
| sql/test partner: `partner_work_items` keeps `framework`, strips the bar's `note` | No patient data to partners |
| framework.test.ts: nothing in shared/case/framework.ts reads patient data; the questions are asked only from the case | Not a medical device |
| repriceJobs test: a job with the option on two items is repriced as before, never converted | Never reprice silently |
| noSqlInstructions, i18n parity | As for every screen |

---

## 16. Open questions for Kevin

In docs/OPEN-QUESTIONS.md as 33–40, each with the default built.

**Decided (Kevin, 2026-12-04):** 1 (Q33): the bar's price is set per work
type in the price list, as built, no migration. 2 (Q34): the clinic chooses
the unit, per bar (default), per unit of the span (the items' teeth, as
built) or per implant (§6.2), with migration 195 for Network orders. 8
(Q40): paid once, on the bar, as built in lib/earnings.ts, no migration.

1. **A bar with one item, and per-type option prices.** Today a metal bar can
   be 400 € on an All-on-4 and 600 € on an All-on-6 (`valikuHinnad`). A bar
   priced by its framework type has one price (or a price per unit with
   tiers, which follows the span). Plan: a one-item bar is a bar like any
   other. Should a one-item bar keep the option's per-type price instead?
2. **Units with a gap.** Items on 15–14 and 12–11, nothing on 13: is the bar
   4 units (the items' teeth, the plan's default) or 5 (first to last tooth)?
3. **A done bar: a third answer?** Kevin named "revision or new bar". A
   person who only ticked the wrong item may want "Only correct the record"
   (no remake). Add it, for owners and admins?
4. **Where on the ladder.** Releases A and B in 2.4.x; release C (Network v4)
   with them or later, when a Network client asks for it?
5. **The bar's own steps without a template.** The plan's fallback is the
   job's template up to its first milling or printing step. Or require a
   template for every framework type (Settings asks for one)?
6. **The minimum version.** Raise the clinic's minimum to the bar release
   when it starts using bars (no old build can then change a job with a
   bar), or leave it, with [Fix the bar] for what an old build changes?
7. **The treatment plan.** Should a plan's item carry a bar later (the
   patient's price stays the patient price list's)? Not in this plan.
8. **Option pay rules.** The plan moves an "Only with option Metal bar" rule
   to the bar, paid once. Or should a bar be paid only by the framework
   type's own rates, and the option rules stay for old jobs?
