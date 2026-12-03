# 2.4.2 for Dentiks: Add Job fixes and Pay rates (app only)

For Kevin. 2.4.2 is a hotfix release from the branch `hotfix-2.4.2`, cut from
`hotfix-2.4.1` (edf79b2, the published 2.4.1 Dentiks release). It answers the
clinic owner's reports on 2.4.1. package.json is 2.4.2.

**No migration and no Edge Function.** Dentiks stays on schema
`169_app_devices.sql`. Everything new is stored in places that already exist:
optional keys in a job's `work_items` JSON, a flag on a work type in the
clinic's `work_types` setting, and the drafts in each computer's local storage.

## What was wrong, and the fix

| # | Report | Root cause | Fix |
|---|---|---|---|
| 1 | The tooth menu goes off-screen at the bottom; Missing can't be reached | The menu was kept above `window height − 420 px`, but it is up to about 800 px tall (a tooth in an item), and the text size zoom makes it taller still. Near the bottom its lower half, Missing included, was below the window. | The menu is measured once drawn and placed to fit: below the point, else flipped up, else against the edge; never taller than the window (it scrolls). It works in the zoomed pixels. Missing is first on a tooth with nothing on it. |
| 2 | Tooth marked Missing, then a Crown on it | Making a crown took the tooth out of the missing list without a word (only a bridge pontic kept the mark). The job then had a crown on a tooth that is not there. | Putting a crown, inlay, onlay, veneer or temporary on a missing tooth asks "Tooth 15 is missing: make it an implant crown or a bridge pontic?" (or Cancel). The bridge reaches the nearest tooth that is there on each side; with none on a side it is offered disabled, with the reason. Either answer keeps the tooth marked missing (an implant no longer wipes the mark either). Missing teeth now show on the job page and its print, and on each item that replaces one ("Replaces missing 15"). |
| 3 | Draft saved, then materials added, later the draft was gone | There was **one** draft for the whole computer. Every Add Job silently restored it, autosave overwrote it with whatever was open, and creating a job (or Start over) deleted it. So the next job made on that computer, or its autosave, removed the first case's draft. A failed autosave also still showed "Saved". | One draft per case (below). A wizard writes and deletes only its own draft. A failed save is said, and the first close then stays open. |
| 4 | Two cases merged into one draft | The same single draft: a new Add Job opened on the last case, and the new case was built on top of it. From a patient's card, a draft with no patient name yet also took the new patient. | Add Job lists the drafts first: "Continue: Anna · teeth: 3 · Thu 3 Dec 14:05" for each, or "Start new job" (from a patient's card, that patient's drafts first). A draft of another patient is never merged into. |
| 5 / 8 | A material added in Add Job doesn't appear in the job's material list | Add Job's material list was Wivo's built-in catalogue (Ivoclar, Kuraray, Zirkonzahn …, `shared/case/catalog` `DEFAULT_CATALOG`, until Settings → Case setup is saved), **not** the clinic's Settings → Materials. The material *was* saved on the item and as the job's material, but the job page's material buttons, the prices and stock read Settings → Materials, so it was never one of them, and it had no price. | The list is now the clinic's own materials first (exactly as written there), then the catalogue, then "Other…". Edit job shows a material that is not on the list as the chosen one. Every case list got "Other…" (below). |

What Settings → Case setup already has (asked in 8): materials, implant
systems, Ti bases and scan bodies can be added, edited and archived there,
and the material → work type mapping. Connections, methods and design modes
are fixed in the code, and Case setup's materials are a list of their own, not
Settings → Materials. One list per clinic, with "Add from Wivo catalogue",
needs a migration and is planned for `testing` (see the end).

## "Other…" in every case list

Material, how it is made, machine, implant system, platform, connection, Ti
base and scan body (the design mode already took free text). The typed value
is saved on the item as typed:

| List | Kept in |
|---|---|
| Material | `materjal` (with `materialId` null) |
| Method | `methodOther` (with `method` null) |
| Machine | `masina` |
| Implant system | the implant spec's `manufacturer` (with `systemId` null) |
| Platform, Ti base, scan body | the implant spec's `platform`, `tiBase`, `scanBody` |
| Connection | the implant spec's `connectionOther` (with `connection` null) |

They show on Case details (Add Job, Edit job), the job page's work items and
so its print. Typed values are not added to the clinic's lists in 2.4.2.

## Drafts

- Stored per computer in `wivo_newjob_drafts_v2`, one entry per case with its
  own id. The 2.4.1 draft (`wivo_newjob_draft_v1`) is moved into the list the
  first time 2.4.2 reads it, and only then removed from its old place.
- A draft of an older shape is kept but not offered; nothing deletes a draft
  without the person saying so (Delete asks first).
- Still local to each computer, as before.

## Pay rates (Payroll → Pay rates)

- Own rates in bulk: several people, several steps, several work types or All
  work types. "Adds 6 rules: 3 people × 2 steps" before adding; what is
  already set (same person, step and work type) or repeated is skipped and
  counted. One combination already set changes its amount, as before.
- "Copy rules to…" on one person's own rates: all, or the ticked ones.
- The step column stays put on a sideways scroll. The owner can hide work
  types from the table (stored as `hiddenInPayRates` on the work type; older
  builds keep the field), "N hidden · Show" brings them back. A hidden type's
  rate still pays.
- **Audit:** adding an own rate has never written an audit entry (no trigger on
  `step_rate`, no app call), so bulk adds and copies do not either. Logging
  them needs a migration; not in this hotfix.

## Older builds

All of Dentiks's computers update to 2.4.2 together. A 2.4.1 build reading a
2.4.2 job shows the typed material, the machine and the implant system as
before; it does not show `methodOther` or `connectionOther`. A 2.4.1 build's
own draft stays in the old key until that computer runs 2.4.2, which then
moves it in.

## What to check on the test copy

1. **Menu:** Add Job, right-click 36 near the bottom of the window: the menu
   opens upwards and fits; Missing tooth is the first entry. The same on a
   tooth in a crown (a long menu: it scrolls). Settings → Text size 140 %:
   still fits.
2. **Missing:** mark 15 Missing, then Crown on 15: the question appears.
   Bridge pontic: a bridge 16–14, 15 the pontic. Undo, Implant crown: an
   implant crown on 15. Either way Case details says "Missing teeth: 15", and
   after Create the job page says "Missing teeth: 15" and "Replaces missing 15";
   Print shows both. Mark 18 missing, Crown: Bridge pontic is greyed out.
3. **Drafts:** start a job for patient A, add teeth, close. Add Job again: the
   list shows A; Start new job, patient B, close. Add Job: both are listed.
   Continue A, create it: B's draft is still listed.
4. **Materials:** Settings → Materials has e.g. "Zirkoon". Add Job, a crown:
   the material list shows "Your materials: Zirkoon" first. Choose it, create:
   on Edit job "Zirkoon" is the selected material button. Choose Other…, type
   "Zolid Gen-X", create: the job page shows it, Edit job shows it selected.
5. **Other…:** an implant crown, connection Other… "Conical hybrid", scan body
   Other… "Bredent SB": the job page's work item lists both.
6. **Pay rates:** Own rates: two people, two steps, All work types: "Adds 4
   rules: 2 people × 2 steps"; add again: "All 4 are already set". Copy one
   person's rules to a third. Scroll the table sideways: the step column stays.

Screenshots of 1, 2, 4 and the job page were taken from the chart and job
previews (states `addjob-menu-bottom`, `addjob-menu-item-bottom`,
`addjob-missing-ask`, `addjob-missing-made`, `addjob-material-other`, and the
job preview's details).

## The phone

As in 2.4.1: Dentiks's phone app (Cloudflare `wivo-dentiks`) builds the
`riga` branch. It gets 2.4.2 when `riga` is moved to the commit the 2.4.2
installer is built from (`npm run release -- --clinic dentiks` prints the
command). The phone's New job gets the menu, the missing-tooth question and
"Other…"; it has no drafts.

## Then

- `npm run release -- --clinic dentiks` builds from `hotfix-2.4.2` (the branch
  name equals the version, it contains the 2.4.1 release commit edf79b2) and
  should report schema `169_app_devices.sql` and no new migration.
- What's new: `release-notes/2.4.2/` (en, et, ru).
- After the release, the fixes are cherry-picked onto `testing` (the plan is
  in the hand-over message; Add Job lives in `CaseBoard.tsx` there).
