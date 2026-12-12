# Latvian for the treatment plan: what the patient reads, and what is missing

For the Dentiks 2.5 release (Kevin, 2026-12-04: "every missing lv text for the
patient-facing plan, the patient view and the PDF must exist before the
release"). Written 2026-12-04 on `testing`, after sql/198.

The app itself is not offered in Latvian yet (docs/ROADMAP-2.5.md L2). What a
patient reads about a plan does not use the app's language: it is in the
plan's language (en, et, ru or lv), from the patient dictionary
(shared/plan/patientText.ts) and the invoice words in the database.

## 1. Summary

| Where the patient reads it | Latvian today | Missing |
|---|---|---|
| The options view on the screen (Present) and in kiosk mode: headings, greeting, option cards, totals, discount, monthly line, deposit, prices valid until, VAT, the map's legend and its sides | all 40 entries of the patient dictionary (table in section 4) | nothing in the code; a native speaker's check (section 4) |
| The plan PDF: the same, plus patient, date, doctor, version, the doctor's note, the visits and the payment schedule | the same dictionary; dates and amounts written the Latvian way (`lv-LV`) | nothing in the code; the same check |
| The invoices a plan makes (deposit, each visit, all at once, instalments, less the deposit, less the booking fee) | sql/178 and sql/198, when the clinic's invoice language is Latvian (`arveKeel` lv, or the clinic's country LV) | nothing; the native speaker's check (section 5) |
| **The names of the treatments and materials** (the lines on each option: "Kronis 21, cirkonijs") | **the clinic's own data**: the Latvian name of each service and material in Settings, Patient price list | **every name Dentiks has not given in Latvian** (section 2) |
| **The words on the mouth map on the screen**, when the patient points at a tooth (Present and kiosk only; the PDF's map has only tooth numbers) | in the app's language, not the plan's | **section 3**: a fix is needed or the words are hidden |
| The kiosk's "Doctor" button and the PIN window | in the app's language | the doctor's controls, not the patient's: left as they are |
| The smile preview's label and the tablet/phone page by QR code (being built in this round: T2, T8) | not yet | added to the patient dictionary in all four languages, Latvian included, when they are built |

Also changed with this list: a new plan starts in the **patient's own
language** when it is en, et, ru or lv (the patient card's "Language"). Before,
it started in the clinic's default language, which cannot be Latvian (sql/070),
so every Dentiks plan had to be switched by hand.

## 2. The clinic's own names (Dentiks does this, in the app)

The lines of an option are the clinic's names, not Wivo's. For each plan
treatment and each of its materials, Settings, Patient price list, the service
editor's "What" section has a name per language.

1. Settings, Patient price list, "Your patients' languages": tick **Latvian**
   (and Russian and English if Dentiks shows plans in them). From then on the
   service editor marks a language with no name yet ("No name in this
   language yet"), only for the languages ticked (Q44, change 3).
2. Give each marked service and material its Latvian name.
3. Before presenting, the builder still lists what has no Latvian name
   ("Names missing in Latvian"), and the clinic's own name is shown instead
   only after the doctor confirms.

Wivo cannot list Dentiks's missing names from here: the price list is in
Dentiks's own project, which Wivo does not read. The service editor's list
after step 1 is that list.

## 3. The mouth map on the screen

The options view on the screen draws the interactive map (CaseChart). Its
words come from the app's i18n, so they follow the app's language (en, et or
ru), not the plan's. A patient reads them as a tooltip when pointing at a tooth
(the `title`), and a screen reader reads them as the tooth's label:

| Key (shared/i18n) | English | In lv.ts (for the Network) |
|---|---|---|
| `caseChart.tooth` | Tooth {tooth} | yes |
| `case.r.*` (crown, bridge, implant, ... via `restorationLabel`) | the kind of restoration on the tooth | yes |
| `icon.pontic` | Pontic | yes |
| `case.r.missing` | Missing tooth | yes |
| `caseChart.onImplant` | on an implant | yes |
| `plan.mapPlanned`, `plan.mapExtraction` | planned, planned extraction | yes |
| `framework.mapLine` | Bar {teeth}: edit | yes, but "edit" is wrong for a patient |
| `wizard.upperJaw`, `wizard.lowerJaw` | Upper jaw, Lower jaw (the jaws' group labels) | yes |
| the material of a restoration already in the mouth (`owner.materjal`) | as the lab or the clinic typed it | data, any language |

Latvian exists for every one of them (shared/i18n/lv.ts), but the app's `t()`
has one language at a time, so on a Russian or English app a Latvian plan's
map says "Tooth 21, crown" in that language. Two ways to fix it before the
release (to decide):

- **(a) recommended:** in Present and kiosk, the map shows no tooltip and its
  labels come from the patient dictionary (tooth, planned, planned extraction:
  three new entries in all four languages);
- (b) the map takes the plan's language for its words (a second `t()` for one
  language), which also needs lv for every restoration kind on the map.

## 4. The patient dictionary in Latvian, for a native speaker

shared/plan/patientText.ts, `lv`. Written without a native speaker
(docs/PLAN-TREATMENT-PLAN.md 15). `{name}`, `{amount}` and the like are filled
in by the app; keep them as they are.

| Key | English | Latvian |
|---|---|---|
| `yourOptions` | Your treatment options | Jūsu ārstēšanas iespējas |
| `greetingOne` | {name}, here is your treatment plan | {name}, šeit ir jūsu ārstēšanas plāns |
| `greetingMany` | {name}, here are your options | {name}, šeit ir jūsu iespējas |
| `option` | Option {label} | Variants {label} |
| `doctor` | Dr. {name} | Dr. {name} |
| `doctorRecommends` | {doctor} recommends | {doctor} iesaka |
| `theDoctor` | Your doctor | Jūsu ārsts |
| `total` | Total | Kopā |
| `discountIncluded` | incl. package discount −{amount} | ieskaitot paketes atlaidi −{amount} |
| `monthly` | or {months} × {amount}, from the clinic, no interest | vai {months} × {amount}, no klīnikas, bez procentiem |
| `choose` | Choose option {label} | Izvēlēties variantu {label} |
| `chooseThis` | Choose this option | Izvēlēties šo variantu |
| `chosen` | Your choice | Jūsu izvēle |
| `deposit` | When you choose a plan, your visits are booked. A {amount} deposit holds the plan; it is part of the total. | Kad izvēlaties plānu, jūsu vizītes tiek pierakstītas. {amount} avanss nodrošina plānu; tas ir daļa no kopsummas. |
| `validUntil` | Prices valid until {date} | Cenas spēkā līdz {date} |
| `vatIncluded` | Prices include VAT. | Cenās ir iekļauts PVN. |
| `vatAdded` | + VAT | + PVN |
| `vatNotIncluded` | VAT is added to these prices. | Cenām tiek pieskaitīts PVN. |
| `upperJaw` | upper jaw | augšžoklis |
| `lowerJaw` | lower jaw | apakšžoklis |
| `bothJaws` | both jaws | abi žokļi |
| `noItems` | Nothing in this option yet. | Šajā variantā vēl nekā nav. |
| `pdfTitle` | Treatment plan | Ārstēšanas plāns |
| `patient` | Patient | Pacients |
| `date` | Date | Datums |
| `doctorLabel` | Doctor | Ārsts |
| `version` | Version {n} | Versija {n} |
| `noteFromDoctor` | From your doctor | No jūsu ārsta |
| `mapLegend` | Solid: already there · dashed: planned · red cross: extraction | Pilns: jau ir · raustīta līnija: plānots · sarkans krusts: zoba ekstrakcija |
| `mapOf` | The mouth, option {label} | Zobi, variants {label} |
| `language` | Language | Valoda |
| `right` | Right | Labā |
| `left` | Left | Kreisā |
| `visitsTitle` | Your visits, option {label} | Jūsu vizītes, variants {label} |
| `visitN` | Visit {n} | Vizīte {n} |
| `scheduleTitle` | How you pay | Kā jūs maksājat |
| `depositRow` | Deposit, when you accept the plan | Avanss, kad pieņemat plānu |
| `payAtVisit` | At visit {n} | Vizītē {n} |
| `payAllAtOnce` | All at once, at visit {n} | Visu uzreiz, vizītē {n} |
| `instalmentN` | Instalment {n} of {count} | Iemaksa {n} no {count} |

## 5. The invoice words in Latvian, for a native speaker

sql/178 (`treatment_plan_word`) and sql/198 (`treatment_plan_fee_word`). The
files are ASCII only: the Latvian is written as `U&'...'` escapes. A
correction is a new migration that redefines the function, never an edit of
178 or 198. `%s` is the version, the visit, the invoice number or the amount.

| Key | English | Latvian |
|---|---|---|
| `plan` | Treatment plan | Ārstēšanas plāns |
| `visit` | visit | vizīte |
| `deposit_line` | Deposit (advance payment), treatment plan v%s | Depozīts (avansa maksājums), ārstēšanas plāns v%s |
| `visit_line` | Treatment plan v%s, visit %s/%s | Ārstēšanas plāns v%s, vizīte %s/%s |
| `all_line` | Treatment plan v%s, paid at once | Ārstēšanas plāns v%s, samaksāts uzreiz |
| `instalment_line` | Treatment plan v%s, instalment %s/%s | Ārstēšanas plāns v%s, iemaksa %s/%s |
| `less_deposit` | Less deposit (invoice no. %s) | Atskaitīts depozīts (rēķins nr. %s) |
| `fee_word` | less the online booking fee paid, %s EUR | atskaitot tiešsaistē samaksāto rezervācijas maksu, %s EUR |

## 6. What the tests hold

- shared/plan/patientText.test.ts: every key in all four languages, none
  empty, no English left in a translation, none of the forbidden words
  (shared/plan/wording.ts) in any language.
- sql/test/planBookingFee.test.ts: the booking-fee words in each language.
- src/renderer/src/components/TreatmentPlan/planDraft.test.ts: a Latvian
  patient's new plan starts in Latvian.
