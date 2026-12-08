# 2.5.0 for Dentiks: database, Edge Functions, release

For Kevin. Dentiks's project is `fwsrnsdrlrlmjfkkkhvp` (clinics/dentiks.json);
its phone app is https://wivo.dentiks.lv, built from `riga`. Everything here
has been done on the test copy (at 205), and is rehearsed first on a fresh
169 database (docs/REHEARSAL-2.5-DENTIKS.md). Nothing in this document has
been run on Dentiks.

## Release blockers

2.5.0 does not ship to Dentiks until every box is ticked.

**Before the evening**

- [ ] **The rehearsal is done** (docs/REHEARSAL-2.5-DENTIKS.md): 170–205 on a
      fresh 169 project, every check ok, schema / trigger / orphan checks
      empty, the four functions deployed, the app tried against it. **Each
      file's time is written down**, 179 above all, and the evening is
      planned from them (part 3).
- [ ] `sql/test/upgradeFrom169.test.ts` and the whole `npm test` pass on the
      commit to be released.
- [ ] **The health-notes check (2b) has been run on Dentiks and gone through
      with Gary:** every `LOSES` row either made a doctor before 179 or
      noted for a Health notes grant after it.
- [ ] **Gary knows who gets treatment plans** (2c), and that the reception
      no longer sees health notes.
- [ ] **The backup:** the newest backup's time is known, and the decision on
      point-in-time recovery for the window is made (2d).
- [ ] **The licence with `treatment_plans`** is signed and ready (2e); it is
      published only after the database.
- [x] **The "Set up database updates" button** (part 8): hidden in 2.5.0.
      It shows again only when Dentiks's own `wivo-update` answers that it
      can do the setup.
- [ ] **A native speaker has checked at least the patient-facing Latvian and
      Russian** (docs/TRANSLATIONS-TO-REVIEW.md: plan, Present mode, the
      tablet screen, PDF, smile, patient price list, kiosk; and the "words
      to decide first"). The rest of the interface may follow in 2.5.x.
- [ ] Gary has agreed the evening, and nobody works from 20:00.

**On the evening, in this order** (part 3)

- [ ] Dentiks at 205: every migration and every check ok; schema, trigger
      and orphan checks empty; `wivo-step-due-reminders` in `cron.job`.
- [ ] The four Edge Functions deployed (part 5); `wivo-update` not.
- [ ] Only then `testing` pushed, with the **version bump to 2.5.0 as its last
      commit** (app.wivodent.com builds from it).
- [ ] The licence published; the release built, signed and published,
      **without** `--min-version`.
- [ ] `riga` moved to the release's commit **after** the release is published.
- [ ] One Dentiks desktop updated and the test list's first items passed.

**After**

- [ ] The minimum version raised to 2.5.0 **only after one machine has
      installed 2.5.0** and passed the test list (part 7).

**Known, and not blocking**

- The Network legal texts are drafts waiting for the lawyer; the pages keep
  their Draft banner, as in 2.4.2 (part 11).
- Latvian is not an app language yet (needs a migration, ROADMAP-2.5 L2):
  the patient's plan, PDF, screen and smile label are in Latvian; the staff
  interface is en / et / ru.
- Electron 32 is out of support; the upgrade is its own release after 2.5
  (docs/NPM-AUDIT-2.5.md). 53 npm audit findings remain, each with its
  reason there.
- Database updates (adoption) are not part of 2.5 (part 8).

---

## 1. Where Dentiks is now: 169

| Release | Commit | Schema (`release.json`) |
|---|---|---|
| 2.4.1 | `edf79b2` | `169_app_devices.sql` |
| 2.4.2 (published, current) | `3127eb2` | `169_app_devices.sql` |

From `releases/dentiks/2.4.2/release.json` and docs/RELEASE-2.4.2-DENTIKS.md
("No migration … Dentiks stays on schema 169_app_devices.sql"). The fixes of
2.4.1 and 2.4.2 are already on `testing` (cherry-picked, `dbf79fa`).

So 2.5.0 needs **migrations 170 to 205**, 36 files, and four Edge Functions.

## 2. Before the evening

### 2a. The rehearsal

docs/REHEARSAL-2.5-DENTIKS.md, all steps, with the times written down. The
PGlite part (`sql/test/upgradeFrom169.test.ts`) passes on every `npm test`.

### 2b. Who loses the health notes at 179 (earlier that day, with Gary)

179 moves the patients' health notes (treatment notes, allergies, material and
shade preferences, occlusion, TMJ) out of `patients` into `patient_health`,
readable only with the new permission `patients.health`. After 179 it is held
by:

- owners, and admins (org_role owner or admin);
- org_role `doctor`;
- a member whose grants are **exactly** the doctor preset (with or without
  the treatment plan permissions);
- anyone who already had `patients.health` set (a refusal stays a refusal).

**Everyone else who reads patients today loses the notes on the card.** In a
clinic that is typically the reception and assistants. That is the intent
(health data for the people who treat), but Gary must know it before, not
discover it after.

Run `sql/maintenance/check-patient-health-access.sql` on Dentiks in the SQL
Editor. It is read only and lists one row per member: name, role, org_role,
and `keeps` / `LOSES` / `-`. No patient is named. Go through every `LOSES`
row with Gary:

- needs the notes: make them a doctor (org_role) **before** 179, or grant
  **Health notes** in Team **after** 179;
- doesn't: nothing to do.

### 2c. Who sees treatment plans (174)

`treatment_plans.read` and `.write` go to org_role `doctor` and to members
whose grants are exactly the doctor preset. **Read only** goes to members
whose grants are exactly the secretary preset (`jobs.read`, `network.orders`).
Owners and admins have both without a grant. Technicians get nothing. The
owner changes it in Team. `check-patient-price-list.sql` (after 174) lists
who got what.

### 2d. The backup

Dentiks's project is on Pro: a daily backup, kept 7 days, **no
point-in-time recovery** (it is a paid add-on). On the day:

- Database → Backups: note the time of the newest backup. A restore goes
  back to that moment; everything written after it is lost.
- **Decide on point-in-time recovery** for the release window (whoever pays
  for Dentiks's project): with it, a restore goes back to the minute before
  the first migration, not to last night. It can be switched off again after.
- No `pg_dump` to Kevin's machine. It would put the clinic's patients on
  Wivo's side (CLAUDE.md).

### 2e. The licence

Dentiks's licence has no `treatment_plans` module (jobs, payroll, stock,
invoices, patients, stats, partners, ratings, portal; plan labor, 10 seats,
until 2027-11-27). Without it nobody sees a treatment plan (src/renderer/src/components/TreatmentPlan/planAccess.ts).
A new licence with the same terms and the module, YubiKey C:

```
node scripts/make-license.mjs sign --org 0641ae3d-5bdb-4e67-b147-6cc45ba59bb4 --name "Dentiks" --api https://fwsrnsdrlrlmjfkkkhvp.supabase.co --modules jobs,payroll,stock,invoices,patients,stats,partners,ratings,portal,treatment_plans --plan labor --seats 10 --until 2027-11-27 --publish --clinic dentiks
```

Make it ready beforehand; publish it on the evening, after the database
(step 3.6). A desktop that gets the module before 174 has run shows a plan
screen that can't load.

## 3. The evening

**When:** after Dentiks closes and the last person is out. Riga time
(EET, the same as Tallinn), from 20:00 at the earliest, on a Monday to
Thursday, so that Kevin and Gary are both reachable the next morning. Tell
Gary the day before: nobody uses Wivo, desktop or phone, from 20:00 until
Kevin says it is done. Plan for **2 hours**, more if the rehearsal's 179 was
slow (Dentiks has many more patients than the fake clinic's 30).

Order (do not reorder):

1. Check nobody is signed in and working (ask Gary). Note the backup time
   (2d), or confirm point-in-time recovery is on.
2. **Migrations 170 to 205** (part 4), each with its check.
3. **Edge Functions** (part 5).
4. **Push `testing`** (Kevin). Only now: app.wivodent.com builds from it, and
   from this push it runs code that needs 205. Before the Dentiks database is
   at 205, it must not be pushed.
5. The version bump to 2.5.0 in package.json is the **last commit** on
   `testing` (made before the push in step 4, with nothing after it).
6. **The licence** (2e), `--publish`.
7. **The release:** `npm run release -- --clinic dentiks` (it must report
   schema `205_clinic_opening_hours.sql` and new migrations 170–205; it builds
   the database package, every file of which is transaction safe),
   `npm run release:sign -- --clinic dentiks` (it asks to confirm the
   database is ready: it is, after step 2), `npm run release:publish --
   --clinic dentiks`. **No `--min-version` yet** (part 7).
8. **Move `riga`** to the release's commit, with the command the release tool
   prints (`git push origin <commit>:refs/heads/riga`, never forced). Dentiks's
   phones and the tablet screen (`wivo.dentiks.lv/screen`, the QR code of
   plan-screen) need it: until then the QR code opens 2.4's phone app, which
   has no plan screen.
9. On one Dentiks desktop: Settings → Updates → Check now, install, restart,
   sign in. Then the test list (part 9), at least items 1–4.
10. Next morning: the minimum version (part 7).

## 4. Migrations 170 to 205

In Dentiks's **SQL Editor**, each file on its own, in this order:

1. open the file, copy it whole, paste, Run;
2. `notify pgrst, 'reload schema';` as a separate query;
3. its check (`sql/maintenance/…`), pasted whole: **every row `ok = true`**.
   Not all ok: stop (part 6).

Every file is ASCII only and runs as one transaction: an error leaves that
file with no effect.

| # | File | What | Check |
|---|---|---|---|
| 170 | `170_db_packages.sql` | signed database packages (the ground for later; adopts nothing) | `check-db-packages.sql` |
| 171 | `171_project_secrets.sql` | a project's own secrets in the Vault (schedules nothing on Dentiks) | `check-project-secrets.sql` |
| 172 | `172_beta_channel.sql` | the beta channel for a clinic's database | `check-beta-channel.sql` |
| 173 | `173_owner_claim.sql` | the clinic's organisation row and the owner claim | `check-owner-claim.sql` |
| 174 | `174_patient_price_list_plans.sql` | the patient price list; `treatment_plans.*` permissions (2c) | `check-patient-price-list.sql` |
| 175 | `175_treatment_plans.sql` | treatment plans and their options | `check-treatment-plans.sql` |
| 176 | `176_treatment_plan_pdf_export.sql` | the plan PDF's audit entry | `check-treatment-plan-pdf.sql` |
| 177 | `177_treatment_plan_visits.sql` | a plan's visits | `check-treatment-plan-visits.sql` |
| 178 | `178_accept_treatment_plan.sql` | Accept: visits, invoices, lab jobs | `check-accept-treatment-plan.sql` |
| 179 | `179_patient_health.sql` | **health notes for doctors** (2b). Rewrites every patient row | **before:** `check-patient-health-access.sql`; after: `check-patient-health.sql` |
| 180 | `180_patient_consents.sql` | consents with their history | `check-patient-consents.sql` |
| 181 | `181_patient_fields.sql` | sex, language, preferred doctor, blood thinners, smoker | `check-patient-fields.sql` |
| 182 | `182_visit_teeth.sql` | teeth on a visit | `check-visit-teeth.sql` |
| 183 | `183_patient_files.sql` | the patient's own files (needs `file-link`, part 5) | `check-patient-files.sql` |
| 184 | `184_tooth_history.sql` | each tooth's history | `check-tooth-history.sql` |
| 185 | `185_step_durations.sql` | Statistics → Step times | `check-step-durations.sql` |
| 186 | `186_ready_estimate.sql` | when a job is likely ready | `check-ready-estimate.sql` |
| 187 | `187_pay_rate_audit.sql` | pay rates in the audit log | `check-pay-rate-audit.sql` |
| 188 | `188_partner_no_replaced_work.sql` | a partner never sees replaced work | `check-partner-no-replaced-work.sql` |
| 189 | `189_case_lists_keep.sql` | the clinic's case lists survive an older build's save | `check-case-lists-keep.sql` |
| 190 | `190_step_due_dates.sql` | a due date per step; **schedules `wivo-step-due-reminders`** (pg_cron, below) | `check-step-due-dates.sql` |
| 191 | `191_order_framework.sql` | Network order v4: frameworks | `check-order-framework.sql` |
| 192 | `192_kiosk_pin.sql` | each person's 4-digit PIN for leaving kiosk mode | `check-kiosk-pin.sql` |
| 193 | `193_plan_pay_shares.sql` | a plan's visit types, waits and "Paid here" | `check-plan-pay-shares.sql` |
| 194 | `194_plan_reschedule.sql` | changing an accepted plan's schedule; invoicing a part | `check-plan-reschedule.sql` |
| 195 | `195_order_bar_implant.sql` | a bar priced per implant | `check-order-bar-implant.sql` |
| 196 | `196_clinic_pin_unlock.sql` | any colleague who may write plans unlocks kiosk mode with their PIN | `check-clinic-pin-unlock.sql` |
| 197 | `197_accept_without_code.sql` | accepting a plan needs no authenticator code | `check-accept-without-code.sql` |
| 198 | `198_plan_booking_fee.sql` | the online booking fee counted to the first payment | `check-plan-booking-fee.sql` |
| 199 | `199_plan_discount_override.sql` | an option's package discount, capped by "Most a doctor may give" | `check-plan-discount-override.sql` |
| 200 | `200_plan_jobs_setup.sql` | an accepted plan's lab jobs are never lost | `check-plan-jobs-setup.sql` |
| 201 | `201_natural_shade.sql` | the patient's natural shade (smile preview) | `check-natural-shade.sql` |
| 202 | `202_plan_screens.sql` | the tablet / phone screen (needs `plan-screen`, part 5) | `check-plan-screens.sql` |
| 203 | `203_plan_lab_cost.sql` | an item's lab cost and margin, shown to the clinic only | `check-plan-lab-cost.sql` |
| 204 | `204_plan_shade_thirds.sql` | incisal and cervical shades | `check-plan-shade-thirds.sql` |
| 205 | `205_clinic_opening_hours.sql` | the clinic's opening hours and chairs, for booking a plan's visits | `check-clinic-opening-hours.sql` |

**At the end:** `sql/checks/schema_check.sql`, `sql/checks/trigger_check.sql`
and `sql/checks/orphan_users.sql`: no rows each.

**What 2.4.2 desktops do meanwhile:** every migration is additive, and old
builds keep working against 205. After 179 the old health columns hold a
"moved" text; an old build that tries to save a health note gets "Update
Wivo" (PT426) instead of overwriting. So the release does not have to follow
within minutes, but it follows the same evening.

### pg_cron

Dentiks has `pg_cron` and `pg_net` (since sql/052).

- **190** schedules `wivo-step-due-reminders` at `4,19,34,49 * * * *` (every
  15 minutes): it marks steps past their due date, for `send-notifications`
  to tell their people once. `check-step-due-dates.sql` fails without it.
- **170** schedules `wivo-update-check` only on a database set up for
  database updates. Dentiks is not (part 8), so none is made, and
  `check-db-packages.sql` passes without it.
- **171** schedules nothing on Dentiks.

After 205: `select jobname, schedule from cron.job order by 1;` shows
`wivo-step-due-reminders` beside the jobs Dentiks already had, and no
`wivo-update-check`.

## 5. Edge Functions (after all migrations)

Changed since Dentiks's 2.4.0 deploy (`4b32bf4`):

```
npx supabase functions deploy file-link --project-ref fwsrnsdrlrlmjfkkkhvp --use-api
npx supabase functions deploy plan-screen --project-ref fwsrnsdrlrlmjfkkkhvp --no-verify-jwt --use-api
npx supabase functions deploy send-notifications --project-ref fwsrnsdrlrlmjfkkkhvp --no-verify-jwt --use-api
npx supabase functions deploy network-client --project-ref fwsrnsdrlrlmjfkkkhvp --no-verify-jwt --use-api
```

| Function | Why | JWT |
|---|---|---|
| `file-link` | the patient's own files (183) | **verified by the gateway**: not in `supabase/config.toml`, and docs/CLINIC-SETUP.md deploys it without `--no-verify-jwt` |
| `plan-screen` | **new**: the tablet / phone screen of a plan (202) | `verify_jwt = false` (config.toml); it checks the screen's code itself |
| `send-notifications` | overdue steps (190) | `verify_jwt = false`; the job's own secret |
| `network-client` | Network order v4, the bar (191, 195) | `verify_jwt = false`; checks its caller itself |

Each ends with `Deployed Functions on project fwsrnsdrlrlmjfkkkhvp`. No
secret changes.

**Not deployed:**
- `wivo-update`. Adopting database updates is not part of 2.5 (part 8), and
  docs/CLINIC-SETUP.md keeps `wivo-update` and `public-booking` off Dentiks.
- `account-security`, `team-account`, `send-invoice`, `send-invoices`: only
  an additive export in a shared module changed; their behaviour is the same.
- The central Wivo Network project (`network/`) is unchanged since 2.4.0.

## 6. Rollback

**During the migrations.** Each file is one transaction: an error changes
nothing for that file. **Stop there.** Do not edit the file and run it again,
and do not run the next one. 2.4.2 desktops keep working on whatever level
was reached (every step is additive). Fix forward: a **new** migration, tested
on the test copy and on a fresh rehearsal project, on another evening. Do not
push `testing` or publish the release until Dentiks is at 205.

**A check that is not all ok** after a file that ran: the same. Stop, keep
the output (it names no patient), compare with the rehearsal.

**Data damaged** (a migration ran and the data is wrong, e.g. 179's check
says a field did not copy): restore Dentiks's backup, Database → Backups.

- A daily backup goes back to the time noted in 2d: **everything written
  after it is lost** (that day's work). With point-in-time recovery on: to
  the minute before 170.
- The project is down while it restores (the rehearsal's step 10 gives the
  time, if done on a paid plan).
- After a restore Dentiks is at 169 with 2.4.2 desktops: as before the
  evening. Nothing else to undo, as long as `testing` was not pushed, the
  licence not published and the release not published (part 3's order).

**After the release is published** (an app problem, the database fine):
electron-updater never downgrades, so the way back is forward: a hotfix
branch `hotfix-2.5.1` from the release's commit (Kevin makes it), the fix,
`release`. The minimum version stays at 2.4.0 until 2.5 is confirmed (part 7),
so a desktop that has not updated yet keeps working.

## 7. The minimum version

Today the signed list says `min_version` 2.4.0.

- **On the evening:** leave it. Publish 2.5.0 without `--min-version`.
- **After one Dentiks machine has installed 2.5.0** and passed the test list
  (the next morning at the earliest), raise it:

  ```
  npm run release:sign -- --clinic dentiks --refresh --min-version 2.5.0
  npm run release:publish -- --clinic dentiks --refresh
  ```

  A 2.4.2 desktop then saves nothing until it updates (docs/RELEASE.md §6a),
  which matters for the health notes (179). If an update fails anywhere,
  `--refresh --min-version 2.4.0` takes it back within 30 minutes.
- The database minimum (`app_min_version`, docs/MIN-VERSION.md) is not
  needed: the signed list does it, without SQL on Dentiks.

## 8. Not in 2.5: database updates

Setting Dentiks up for database updates (`wivo-update`, the signed packages,
`wivo-update-check`) is **not part of this release**. 170 and 171 add the
tables those need; nothing is adopted, nothing is scheduled, `wivo-update` is
not deployed. 2.5's migrations are applied by hand, as above.

**The "Set up database updates" button is hidden in 2.5.0** (decided).
After 170 the owner would qualify for it (`offersSetup`: owner, database not
set up), but Dentiks's deployed `wivo-update` is older than the setup it
calls, so pressing it would only fail. The app now also asks the clinic's own
`wivo-update` what it can do (`{ action: 'capabilities' }`) and shows the
button only when the answer lists `adopt`. Dentiks's function predates that
question and answers `bad_request`, so the button stays hidden. The code is
kept: it shows by itself once a `wivo-update` that can do the setup is
deployed on Dentiks, which is its own step after 2.5.

## 9. Test list for Gary's team

On one desktop first, then the rest. About 30 minutes.

1. Settings → Updates says 2.5.0; What's new opens by itself.
2. Owner: Settings → Patient price list: add three or four prices.
3. A doctor: on a patient's card, a treatment plan with two options; the
   totals add up.
4. Present mode, in Latvian, then Russian. Kiosk mode: leaving it asks for a
   colleague's PIN.
5. **Show on a tablet or phone:** scan the QR code; the plan opens on
   wivo.dentiks.lv; choose an option there; the desktop shows the choice.
6. The PDF, in Latvian.
7. Visits and payment; **Accept** with the patient: the visits are booked,
   the invoices follow, the lab jobs are made.
8. The smile preview.
9. **Health notes:** a doctor sees a patient's notes as before. Someone at the
   reception sees that they are for doctors (or sees them, if granted in Team,
   2b).
10. A consent, a new field, a file on the patient's card (upload, open).
11. In the lab: a job's steps have due dates; Statistics → Step times.
12. On a phone: wivo.dentiks.lv shows 2.5's What's new; a job opens.

Anything wrong: a screenshot and the time, to Kevin. No patient names in the
message.

## 10. What's new

`release-notes/2.5.0/`: `en.md`, `et.md`, `ru.md`, `lv.md`. The app shows en,
et and ru (Russian for Dentiks). `lv.md` is ready for when Latvian becomes an
app language (ROADMAP-2.5 L2, a migration); until then a Latvian reader sees
English.

The Latvian and Russian texts of the app itself are machine-drafted (2.5);
docs/TRANSLATIONS-TO-REVIEW.md lists every one, patient-facing first.

## 11. Legal texts

**The pages exist.** `/network/terms` and `/network/privacy`
(`LEGAL_PATHS` in src/renderer/src/lib/legal.ts, shown by the Network app's
`LegalPage`; the site's `_redirects` sends every path to the app, so both
addresses open directly). They show **docs/legal/network-terms.md** and
**network-privacy.md**, in English only (other languages say a translation
is coming).

**They are drafts.** `LEGAL_PUBLISHED = false` and `TERMS_VERSION =
'2026-11-draft'`, as in 2.4.2: both pages carry a **Draft** banner, and an
account accepts the draft version. legal.test.ts refuses
`LEGAL_PUBLISHED = true` while a text has a placeholder or its draft line.
2.5 changes neither; it edits the texts (both pages show the new wording).

Every text in docs/legal still says "DRAFT – pending legal review":

| Text | What it is | Waiting for |
|---|---|---|
| `network-terms.md` | Wivo Network's Terms of Use (the page) | the lawyer; `[EFFECTIVE DATE]` |
| `network-privacy.md` | Wivo Network's Privacy Notice (the page) | the lawyer; `[EFFECTIVE DATE]` |
| `network-connection-terms.md` | terms between two connected clinics | the lawyer; `[EFFECTIVE DATE]`, 15 × `[LAWYER]` |
| `clinic-dpa.md` | the data processing agreement with a clinic | the lawyer; clinic name, address, registry code, `[EFFECTIVE DATE]`, 4 × `[LAWYER]` |
| `DATA-MAP.md` | what personal data is where (for the lawyer) | the lawyer's review |
| `QUESTIONS-FOR-LAWYER.md` | the questions | **6 open:** roles in patient data; Wivo's role towards the clinic; retention after a connection ends; the liability cap (500 €); the language of the texts; the final review of all four |
| `Wivo-Network-legal-drafts.docx` | the same four texts, for the lawyer | as above |

The company's own details (name, registry code, address, contact e-mail,
court, retention periods) are still placeholders in the questions file.

**Also waiting for the lawyer, and not in 2.5** (docs/ROADMAP-2.5.md):
the refund rule for online booking fees (C4: 2.5 counts a fee towards the
first payment; it takes no money); a drawn signature on a treatment plan
(not in v1: a plan is accepted with the patient, 197); the patient's own
photo in the smile preview (2.5 draws a face, no photo); Latvian medical
record rules, if Wivo replaces Dentas (T1); the partnership questions Q3–Q6
before the first real shared job. The wording of a plan's deposit invoice
waits for the accountant.

None of this blocks 2.5 for Dentiks: it ships with the Draft banner, as
2.4.2 does.
