# "Wivo order" format, versions 1 to 4

What an outside client (a technician, a doctor, a clinic or a lab with a Wivo
Network account) sends a clinic. Checked in three places that must agree:
the client's form and the clinic's Edge Function (`shared/network/order.ts`,
`orderProblems`) and the clinic's database (`client_new_order`, sql/138).

## The order

One JSON object, exactly these fields, nothing else:

```json
{
  "format": "wivo-order",
  "version": 1,
  "work_type": "Zirconia crown",
  "teeth": "11,21",
  "options": { "framework": ["metal-bar"] },
  "shade": "A2",
  "due": "2026-12-05",
  "patient_ref": "CASE-0412",
  "notes": "Please check the margin on 21."
}
```

| Field | Type | Rule |
|---|---|---|
| `format` | `"wivo-order"` | always |
| `version` | `1` | this document |
| `work_type` | text, 1–120 | a work type's name **in the receiving clinic's catalogue** (`client_catalog`) |
| `teeth` | text | FDI numbers, comma-separated, no spaces (`11,21`); `""` for work on no teeth or a whole arch |
| `options` | object | group key → option ids, from that work type's groups in the catalogue; a group that allows one option gets at most one |
| `shade` | text ≤ 20 or `null` | as the client writes it (`A2`, `3M2`) |
| `due` | `YYYY-MM-DD` or `null` | not in the past when sent |
| `patient_ref` | text, 1–40 | **the orderer's own reference**: a case number, initials, their code. Never a name, a personal code, a birth date |
| `notes` | text ≤ 2000 or `null` | about the work |

**No patient record.** There is no field for a name, a personal code, a birth
date, contact details or a medical card, and an order with any field not in
the list above is refused (`unknown_field`). The form says so next to the
reference field.

Files go separately, after the order is made: each one gets a place
(`client_file_slot`), its bytes go straight to the clinic's storage through a
signed upload link, and it is marked done (`client_file_done`). At most 30 per
order. Their names are the client's; when the clinic accepts the order they
become the job's files under the job's code.

## Version 2: implants (sql/141)

Version 1 and two more fields, both required in version 2:

```json
{
  "format": "wivo-order",
  "version": 2,
  "work_type": "Implant bridge",
  "teeth": "14,13,12",
  "implants": "14,12",
  "abutment": { "all": "MIS C1", "teeth": { "12": "Straumann BL" } },
  "options": {}, "shade": "A2", "due": null, "patient_ref": "TF-DE-261127-001", "notes": null
}
```

| Field | Type | Rule |
|---|---|---|
| `implants` | text | FDI numbers **among `teeth`** that sit on an implant, comma-separated; `""` for none |
| `abutment` | object or `null` | `all`: the screw / abutment of every implant (text 1–60 or `null`); `teeth`: FDI → code (1–60) for implants whose code differs. Only with at least one implant |

**Pontics** are a bridge's teeth that are not implants: not a field, so the
two can never disagree. On the form, work built on implants (an implant crown
or bridge, an abutment, an overdenture, a hybrid, All-on-4/5/6) marks a tooth
picked as an implant at once, exactly as Wivo's new-job form; All-on-N asks
where its N implants are and warns when the count differs.

Accepting the order makes the job's work item with exactly these:
`implantaadid` = `implants`, `kruvi` = `abutment.all`, `kruvid` =
`abutment.teeth`.

A clinic says it takes version 2 by `order_version: 2` on its catalogue
entries (`client_catalog`, sql/141); a client sends version 2 only then, and
version 1 to a clinic without it. Version 1 orders, old and new, stay valid
everywhere and open as before.

## Version 3: a whole case (sql/158)

The order form uses the same tooth chart and case as Wivo's new-job form
(docs/ADD-JOB-PLAN.md), so one order can say what a case says: several items,
each with its own work type and teeth. The work fields move into `items`; the
shade, due date, patient reference and notes stay the order's.

```json
{
  "format": "wivo-order",
  "version": 3,
  "items": [
    { "work_type": "Zirconia crown", "teeth": "11,21", "options": {}, "implants": "", "abutment": null,
      "restoration": "crown", "shade": "A2", "material": "Kuraray KATANA STML" },
    { "work_type": "Implant bridge", "teeth": "14,13,12", "options": {}, "implants": "14,12",
      "abutment": { "all": "MIS C1", "teeth": {} }, "restoration": "implant_bridge", "pontics": "13" }
  ],
  "shade": null, "due": "2026-12-10", "patient_ref": "TF-DE-261127-001", "notes": null
}
```

| Field | Type | Rule |
|---|---|---|
| `items` | array | 1 to 20 items |
| item `work_type`, `teeth`, `options`, `implants`, `abutment` | | as in version 2, for that item |
| item `restoration` | text or absent | the kind: `crown`, `partial_crown`, `inlay`, `onlay`, `veneer`, `temporary`, `bridge`, `implant_crown`, `implant_bridge`, `bar`, `night_guard`, `splint`, `surgical_guide`, `tray`, `denture_full`, `denture_partial`, `wax_up`, `smile_design`, `other` |
| item `pontics` | text or absent | FDI numbers **among the item's `teeth`** that are pontics |
| item `shade` | text ≤ 20 or `null` | the item's shade (the order's `shade` is the case's) |
| item `material` | text ≤ 80 or `null` | the material, as words |
| item `note` | text ≤ 500 or `null` | about this item |

No item and no field names the patient: `patient_ref` stays the only
reference. A "custom request" (outside the catalogue) is still a version 2
order.

The order's `work_type` column is its first item's; its estimate is the sum of
its items' (none when one item has no price), and it waits for the clinic's
price when any item's type is "on request". Accepting it makes **one job**
with one work item per item: `too`, `hambad`, `valikud`, `implantaadid`,
`kruvi`, `kruvid` as in version 2, plus `restoration`, `pontics`, `bridge`
(for a bridge, an implant bridge or a bar), `materjal`, `shade.base` and
`note`. The job's teeth are all of its items'; its shade the order's, else the
first item's.

A clinic says it takes version 3 by `order_version: 3` on its catalogue
entries (`client_catalog`, sql/158). Its Edge Function checks orders with
`shared/network/order.ts`: deploy the functions after the migration.

## Version 4: a shared bar (sql/191)

A shared framework (a metal / titanium bar) under several items
(docs/PLAN-FRAMEWORK.md) is an item of its own. Version 4 is version 3 with
one more optional item key, `framework`: the bar is on the order's other
items, named by their place in `items` (0-based).

```json
{
  "format": "wivo-order", "version": 4,
  "items": [
    { "work_type": "Implant bridge", "teeth": "15,14,13", "options": {}, "implants": "15,13", "abutment": null,
      "restoration": "implant_bridge", "pontics": "14" },
    { "work_type": "Zirconia crown", "teeth": "12,11", "options": {}, "implants": "", "abutment": null, "restoration": "crown" },
    { "work_type": "Titanium bar", "teeth": "15,14,13,12,11", "options": {}, "implants": "", "abutment": null,
      "restoration": "framework", "framework": { "on": [0, 1] } }
  ],
  "shade": "A2", "due": "2026-12-20", "patient_ref": "TF-DE-261203-004", "notes": null
}
```

| Rule | |
|---|---|
| item `framework.on` | 1 to 19 distinct integers, each the place of **another** item that is not itself a bar; an item is on one bar at most |
| item `restoration` | `framework` only with `framework`, and required with it |
| item `teeth` of a bar | equal, as a set, to the union of its items' teeth; one jaw |
| item `work_type` of a bar | a catalogue entry with `framework: true` (the clinic's framework type) |
| no new free text | the patient is still named only by `patient_ref` |

The catalogue says `order_version: 4`, and on a framework type
`framework: true` and `framework_option` (the option it stands for: picking it
on an item makes a bar). The order's `work_type` is its first item's that is
not a bar. The estimate prices the bar once, by its type's client price (per
job, or per tooth of its span). Accepting makes one job as version 3 does, the
bar a work item with `restoration: 'framework'` and `framework.on` the new
items' ids. The client's form sends version 4 only for a case with a bar,
and only to a clinic whose catalogue says 4; any other case is version 3.

## What the client sees back

`client_orders` and `client_order_detail` give an order's status, and the
reason if it was rejected:

| Status | When | Shown as |
|---|---|---|
| `received` | sent, not decided yet | New |
| `in_progress` | accepted: a job was made (also shown when the owner hides the progress) | In progress |
| `ready` | the job is at the clinic's last stage | Ready |
| `sent` | the job is on its way or handed over, and the client has not said Received | Sent |
| `arrived` | the client said Received, the clinic confirmed it by phone, or it was handed over in person (sql/145); also work sent before 145 | Received |
| `problem` | the client reported a problem with the delivery, and the clinic has not marked it resolved (sql/145) | Problem |
| `rejected` | refused, with the clinic's reason | Rejected |
| `cancelled` | the clinic deleted the job the order became, with a reason the client sees (`cancel_reason`, sql/146); restoring the job takes the order back to where it was | Cancelled by clinic |

`received` is the clinic having the order; `arrived` is the client having the
work. After `sent` the client answers through `network-client`: `received`,
or `problem` with a reason (`not_arrived`, `damaged`, `wrong_item`,
`missing_parts`, `other`), a text and photos (sent with its message). Its
messages carry `delivery_state` (`received`, `problem`, the clinic's
`resolved`) and `delivery_reason`. Fitted / Needs adjustment and the ratings
(module `ratings`, sql/144) need `arrived`.

## Versions

A new version is a new number. The clinic's database accepts only the
versions it knows (today: 1 to 4); a client sends the highest version both sides
know. A version is never changed once a clinic has it: a new field is the
next version (version 2 added `implants` and `abutment`; version 3 the case's `items`;
version 4 an item's `framework`).
