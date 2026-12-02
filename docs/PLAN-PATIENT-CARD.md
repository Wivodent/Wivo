# Patient card: two tabs (the boards PatientMouth and PatientInfo)

Kevin, 2026-12-01. The canvas boards PatientMouth ("Mouth & history") and
PatientInfo ("Details & visits"). The order was: plan first, list what data
exists and what needs a migration, build what needs no migration, and stop
before any migration.

## What the boards ask for

**Tab 1, Mouth & history**
- The real mouth map: the patient's current state, built from all their jobs
  and visits (crowns, veneers, implants, bridges and pontics, missing,
  planned), with a legend.
- Click a tooth to see its history (jobs, visits, files), with
  "+ Note on 21" and "New job on 21".
- Today / Show plan / Time slider.
- A table of all jobs and treatments below: date, reference, work, teeth,
  status, made by, price.

**Tab 2, Details & visits**
- Personal: date of birth and age, sex, phone, e-mail, language, preferred
  doctor.
- Health notes, for doctors only (GDPR Art. 9): allergy, anticoagulants,
  smoker, and when last checked and by whom.
- Consent and contact: data processing (when signed), SMS reminders,
  marketing e-mails, recording consultations, and "Download patient data".
- Visits: date, what, doctor, length and state.
- Treatment plans: Plan A / B with their prices, which is chosen, deposit.
- Money: billed / paid / open, instalments, invoices.
- Files: x-rays, OPG, signed consent, "+ 6 from jobs".

**The header:** the name, age, number and doctor, chips (next visit, jobs in
production, allergy note), and + Visit, Treatment plan, + New job.

## The data Wivo has today (no migration)

| Board asks | Where it is |
|---|---|
| Name, date of birth (so age), phone, e-mail, referring doctor, clinic | `patients` (sql/001, 003) |
| Health: treatment notes, allergies, material and shade preferences, occlusion, TMJ | `patients.ravikaart`, `allergiad`, `eelistused`, `varvi_eelistus`, `lougad`, `lougaliiges` |
| Marketing consent, and when | `patients.turundusnousolek`, `nousoleku_aeg` (sql/053) |
| Dated notes | `patients.markused` |
| Every job's teeth and what was made: kind, bridge and pontics, implants, material, shade | `jobs.work_items` (CaseFields, 2.3.2), `jobs.case_meta.missing` (sql/157), read by `caseOfJob` |
| Whether a job is finished | the job's step (`status`, the pipeline's last step), `delivery_status`, `fitted_at` |
| A tooth marked by hand: treated / missing / healthy, and a note | `patient_teeth` (sql/003); a hand mark wins over the jobs |
| Visits: when, how long, type, doctor, note, state (booked / arrived / done / no-show / cancelled) | `visits` (sql/007, 045) |
| Billed, paid, open; instalments | invoices, payments, payment plans (sql/049) |
| Files | `job_files` of each of the patient's jobs (sql/072), through `request_file_download` |

## What needs a migration (not built; for Kevin to decide)

1. **Health notes for doctors only.** Today anyone with `patients.read` sees
   them; hiding them on screen would protect nothing, because the columns
   still reach the app. This needs a permission (e.g. `patients.health`)
   that the database enforces: the health fields in a table of their own
   with RLS, or a view that leaves them out, plus an RLS leak test. The
   "last checked by" line needs a column too.
   **Written (sql/179, not applied; docs/BUILD-LOG.md step 6a,
   docs/PERMISSIONS.md "sql/179"):** `patient_health` with `patients.health`,
   "Last checked by … on …" and "Mark checked"; the old columns hold only a
   "moved" text; old builds keep working.
2. **Consents other than marketing.** Data processing (when signed),
   SMS reminders and recording consultations: new columns, or a `consents`
   table with the time and who, so a consent can be proven.
   **Written (sql/180, not applied; docs/BUILD-LOG.md step 6b):**
   `patient_consents`, one row per event (given / withdrawn), append-only,
   the current state derived; marketing stays on `patients`, shown beside
   them (OPEN-QUESTIONS 24).
3. **Patient fields the boards show and Wivo lacks:** sex, language,
   preferred doctor (`arst` is the referring doctor), anticoagulants,
   smoker. New `patients` columns.
   **Written (sql/181, not applied):** sex, language and
   `preferred_doctor_id` on `patients`; anticoagulants (with which medicine)
   and smoker are health data, so in `patient_health` behind
   `patients.health`, not on `patients`.
4. **Visits on a tooth.** A visit has no teeth, so a tooth's history cannot
   show its visits. This needs `visits.hambad`, or a `visit_teeth` table.
   **Written (sql/182, not applied):** `visits.teeth` (smallint[], FDI), a
   column so the visit's own row level security covers it; the visit form's
   optional teeth picker, "Visits on 21" and "+ Visit on 21" on a tooth's
   card.
5. **Files of the patient, not of a job** (an OPG, a signed consent). This
   needs `patient_files` with storage, RLS, an audit entry on download, and
   the same retention as job files.
   **Written (sql/183, not applied; docs/BUILD-LOG.md step 6c):**
   `patient_files` (kind xray / opg / photo / consent / other, teeth, the
   day taken) in the job files' private bucket under `patients/...`; uploads
   to a registered slot only, downloads only through `file-link` with an
   audit entry; delete marks, the patient's deletion keeps them
   (OPEN-QUESTIONS 27, 28); the card's Files block beside "+ N from jobs";
   in the access copy and its ZIP.
6. **Treatment plans** (Plan A / B, price, chosen, deposit). This needs new
   tables. Payment plans are something else: how a price is paid off.
7. **History from before Wivo** ("Crown, metal-ceramic · 2019 · imported")
   and "+ Note on 21" as a dated history entry. `patient_teeth.markus` is one
   note per tooth, tied to a hand mark. This needs a tooth history table.
   **Written (sql/184, not applied):** `tooth_history`, dated entries per
   tooth (a note, or imported with what the tooth had and the material),
   append-only, a correction as a new entry naming the original; on the
   tooth's timeline with its jobs and visits; in the access copy.
8. **"Show plan" and the time slider** need 6, and the dates of the
   entries in 7.
   **Built (step 6c, no migration of its own):** the time slider on Mouth &
   history (`mouthOn` beside `mouthToday`): a stop on every day something
   happened, Today, the tooth's timeline as it was then; "Show plan" works
   over either (OPEN-QUESTIONS 29).

Wivo is not a medical device: none of this recommends or ranks a treatment.
The map only shows what was made and what was marked.

## Built now (no migration)

- **The patient card has two tabs**, Mouth & history and Details & visits.
  The header (who, edit, delete) and the stat strip stay above both.
- **Mouth today** uses the same mouth map as Add Job and the job page.
  - It is built from all the patient's jobs: for each tooth, the latest
    job's work wins. Appliances (guards, trays, wax-ups) take no tooth.
  - A job not finished yet shows as *in production*.
  - Missing teeth come from the jobs' case (case_meta) and from hand marks.
  - A hand mark always wins, as on the old chart: missing makes the tooth
    missing, healthy clears it, and treated ("Ravi olemas", work made
    elsewhere) shows it as treated.
  - It has a legend, and "Built from every job. Click a tooth for its
    history."
- **A tooth's history**:
  - each job on that tooth, newest first, with its date, work, step and
    whether it is finished;
  - the hand mark and its note;
  - the files of those jobs;
  - "New job on 21", which opens Add Job with the patient and the tooth
    already picked.

  Visits are listed there since sql/182 (migration 4, step 6b).
- **All jobs** below: the existing job history table (date, reference,
  work, teeth, step, price for `payments.read`), unchanged.
- **Details & visits**:
  - Personal and Health (today's fields, labelled GDPR Art. 9);
  - Consent: marketing, as today;
  - Visits: the patient's visits, with + Visit;
  - Money, Notes, and Last modified;
  - Files: all the patient's job files, by job.

  Treatment plans are not shown, because no data exists yet (migration 6).
- The old tooth chart's hand marks (treated / missing / healthy) stay, on
  the selected tooth's panel, through the same patient_teeth rows
  (`patients.write`).

## Later: an internal note (plan only)

Kevin's decision 5, 2026-12-01. The patient's access copy ("Export for the
patient") now holds everything on the card that is about them, the general
notes (the dated ones and the free text) and the visit notes included. What
the clinic writes for itself, and that is not the patient's to receive,
needs a field of its own. Nothing is built yet.

- **What:** an "Internal note" per patient (and optionally per visit),
  marked on screen as not part of the patient's copy, with a one-line hint:
  "Not in the patient's copy. Write here only what the clinic may keep to
  itself."
- **Where it is stored:** new columns or a table (a migration):
  `patient_internal_notes (id, clinic_id, patient_id, ts, author_id, text)`.
  It gets RLS like the patient's (patients.read to read, patients.write to
  write), `ensure_mfa_policies()`, and an RLS leak test.
- **The copy:** "Export for the patient" never reads it
  (patientExportData.ownRecords takes no internal notes). A test fails if
  it ever does.
- **To decide first, with the lawyer:** what may be kept out of an Art. 15
  copy at all. Most notes about a person are theirs to receive. An
  internal note is for the clinic's own working remarks (who to call, a
  reminder), never for withholding information about the patient's
  health or treatment.
- **Not changed by it:** a job's own notes and step threads stay out of the
  copy, as now (they are the team's working notes about the work, not about
  the patient).
