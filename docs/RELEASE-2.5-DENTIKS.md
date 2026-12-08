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
      (Flakiness, 2026-12-08, at `4df5622`: the whole suite three times in a
      row, 2 012 suites and 5 604 tests each time, **no test failed even
      once**, none skipped. The closest to its time limit is
      `src/renderer/src/lib/testCopy.test.ts` "pointed at production …":
      21 s of its 30 s every run, by design (three addresses, each waiting
      out supabase-js's ~7 s retry; timers, not CPU), so it is left as it
      is. The browser tests vary most, `caseLists.browser.test.ts` 17–33 s
      of 180 s and `stageToggle.browser.test.ts` 8–17 s of 120 s, far from
      their limits.)
- [ ] **A day before: the 169 checks on Dentiks (2f)** came back empty
      (schema, trigger, orphan users), so any drift is known before the
      evening, not found in the middle of it.
- [ ] **The health-notes check (2b) has been run on Dentiks and gone through
      with Gary:** every `LOSES` row either made a doctor before 179 or
      noted for a Health notes grant after it.
- [ ] **Gary knows** that the reception no longer sees health notes (2b),
      and that treatment plans come later, after a demo (2e).
- [ ] **The dump (2d) is rehearsed:** made and restored on the rehearsal
      project, the 169 checks empty after the restore, its time written down.
      Gary has agreed that the dump is made and where it is kept.
- [ ] **How 170–205 run is decided** (part 4): one file at a time, or all in
      one transaction (all or nothing). The rehearsal has done the chosen way.
- [ ] **The licence stays as it is:** no `treatment_plans` in 2.5.0 (2e).
- [ ] **What's new** opens with "Treatment plans", which Dentiks will not see
      in 2.5.0: Kevin decides whether its text says plans come after a demo
      (release-notes/2.5.0, en, et, ru, lv) before the release is built.
- [x] **The "Set up database updates" button** (part 8): hidden in 2.5.0.
      It shows again only when Dentiks's own `wivo-update` answers that it
      can do the setup.
- [ ] **A native speaker has checked at least the patient-facing Latvian and
      Russian** (docs/TRANSLATIONS-TO-REVIEW.md: plan, Present mode, the
      tablet screen, PDF, smile, patient price list, kiosk; and the "words
      to decide first"). The rest of the interface may follow in 2.5.x.
- [ ] Gary has agreed the evening, and nobody works from 20:00.

**On the evening, in this order** (part 3)

- [ ] The dump made right before the first migration (2d), its files
      checked.
- [ ] Dentiks at 205: every migration and every check ok; schema, trigger
      and orphan checks empty; `wivo-step-due-reminders` in `cron.job`.
- [ ] The four Edge Functions deployed (part 5); `wivo-update` not.
- [ ] Only then `testing` pushed, with the **version bump to 2.5.0 as its last
      commit** (app.wivodent.com builds from it).
- [ ] The release built, signed and published, **without**
      `--min-version`. No licence is published.
- [ ] `riga` moved to the release's commit **after** the release is published.
- [ ] One Dentiks desktop updated and the test list's first items passed.

**After**

- [ ] The minimum version raised to 2.5.0 **only after one machine has
      installed 2.5.0** and passed the test list (part 7).
- [ ] The dump deleted once 2.5 is confirmed (2d).
- [ ] **Electron 32 upgraded in its own release right after 2.5**
      (2.5.1 or the next step; docs/NPM-AUDIT-2.5.md). It is out of support,
      and nothing else goes into that release.
- [ ] Treatment plans for Dentiks: a demo for Gary first, then the licence
      with the module (2e), as its own step.

**Known, and not blocking**

- The Network legal texts are drafts waiting for the lawyer; the pages keep
  their Draft banner, as in 2.4.2 (part 11).
- Latvian is not an app language yet (needs a migration, ROADMAP-2.5 L2):
  the patient's plan, PDF, screen and smile label are in Latvian; the staff
  interface is en / et / ru.
- Electron 32 is out of support. **It is upgraded in its own release right
  after 2.5** (on the After list above; docs/NPM-AUDIT-2.5.md). 53 npm audit
  findings remain, each with its reason there.
- Online booking: Dentiks does not use it, so `public-booking` is not
  deployed (part 5).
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

### 2c. Who sees treatment plans (174), once they are switched on

Not in 2.5.0: the licence has no `treatment_plans` module (2e), so nobody
sees a plan whatever the permissions say. The permissions below are what
174 sets up for later.

`treatment_plans.read` and `.write` go to org_role `doctor` and to members
whose grants are exactly the doctor preset. **Read only** goes to members
whose grants are exactly the secretary preset (`jobs.read`, `network.orders`).
Owners and admins have both without a grant. Technicians get nothing. The
owner changes it in Team. `check-patient-price-list.sql` (after 174) lists
who got what.

### 2d. The dump, right before the upgrade (instead of point-in-time recovery)

Decided: **no point-in-time recovery.** Instead a full dump of Dentiks's
database (roles, schema and data) is made **right before the first
migration**, with `supabase db dump` and the database password. A restore
from it goes back to that minute; nobody works in between.

**Storage is not part of it, and does not need to be:** the migrations
170–205 change no file in Storage and no bucket. The only Storage change is
one new upload policy (183, `patient_files_insert`), which is database, not
files. A file uploaded after the upgrade and before a restore stays in
Storage without its row; it harms nothing and can be listed later.

**The dump holds every patient of Dentiks.** CLAUDE.md: Wivo does not keep a
clinic's data. So, agreed with Gary beforehand:
- made on Kevin's machine into a folder **outside the repository and outside
  any synced folder** (not OneDrive, not Dropbox), on an encrypted disk
  (BitLocker on);
- never sent, copied or attached anywhere;
- **deleted** (the folder, and the recycle bin emptied) once 2.5 is confirmed
  on Dentiks: after the morning's test list and the minimum version (part 7),
  at the latest 7 days after. From then on the daily backups cover it.

**Needs:** the database password (Dentiks's project → Database settings; Gary
or whoever holds it gives it for the evening, and resets it after if it was
shared), the Supabase CLI and **Docker Desktop running** (`supabase db dump`
runs `pg_dump` in a container), psql 18 (as in the rehearsal), and the
session pooler's address (Connect → Session pooler, port 5432).
`supabase db dump` takes the database's address (`--db-url`), not
`--project-ref`; the address names Dentiks's project, and no `supabase link`
is made (CLAUDE.md).

#### Making it (the evening, step 2 of part 3)

PowerShell, in the backup folder (e.g. `D:\dentiks-2.5-dump`, never inside
the repository):

```powershell
$pw  = Read-Host "Dentiks database password" -AsSecureString
$url = "postgresql://postgres.fwsrnsdrlrlmjfkkkhvp:" + [uri]::EscapeDataString([Net.NetworkCredential]::new('', $pw).Password) + "@<SESSION_POOLER_HOST>:5432/postgres"

npx supabase db dump --db-url $url -f roles.sql --role-only
npx supabase db dump --db-url $url -f schema.sql --schema public
npx supabase db dump --db-url $url -f data.sql --schema public --data-only --use-copy
npx supabase db dump --db-url $url -f data-all.sql --data-only --use-copy

Remove-Variable pw, url
Get-ChildItem | Select-Object Name, Length
Get-FileHash *.sql | Select-Object Hash, Path | Out-File hashes.txt
```

- `roles.sql`: the project's own roles; `schema.sql`: everything in
  `public` (tables, functions, policies, grants, triggers); `data.sql`:
  every row of `public`; `data-all.sql`: every row of every schema Supabase
  lets it dump (Auth's users too), for a restore into a **new** project if
  Dentiks's own were ever lost (Supabase's own restore order: roles, schema,
  `set session_replication_role = replica`, data).
- Check before going on: none is empty; `schema.sql` contains
  `CREATE TABLE IF NOT EXISTS "public"."patients"` (or `CREATE TABLE
  "public"."patients"`); `data.sql` contains `COPY "public"."patients"`.
  Anything else: stop, no migration tonight.
- The password is typed once, with the echo off, and is in no file or
  history. (`--db-url` puts it in the command line of the `npx` process while
  it runs; nobody else uses the machine then.)

#### The restore, in place (only if the data is damaged after 170–205 ran)

One psql transaction: nothing changes until its `commit`, and the 169 checks
are read **inside** it, before deciding. Needs the dump's files and the 169
checks (2f) in the same folder, and
`sql/maintenance/restore-169-outside-public.sql` from the repository.

```powershell
& "C:\Program Files\PostgreSQL\18\bin\psql.exe" "postgresql://postgres.fwsrnsdrlrlmjfkkkhvp@<SESSION_POOLER_HOST>:5432/postgres" -W
```

Then in psql, line by line (forward slashes in the paths):

```sql
\set ON_ERROR_STOP on
begin;
-- What 170-205 made outside public: 190's job (and 170's, if it exists), 183's policy.
select cron.unschedule(jobid) from cron.job where jobname in ('wivo-step-due-reminders', 'wivo-update-check');
drop policy if exists "patient_files_insert" on storage.objects;
-- public as at 169: the schema, then the rows without firing triggers again.
drop schema public cascade;
\i D:/dentiks-2.5-dump/schema.sql
set session_replication_role = replica;
\i D:/dentiks-2.5-dump/data.sql
set session_replication_role = origin;
-- What lives outside public at 169 and went with the cascade.
\i C:/Users/fullg/Documents/GitHub/Wivo/sql/maintenance/restore-169-outside-public.sql
-- The 169 checks, inside the transaction: each must return NO rows.
\i D:/dentiks-2.5-dump/schema_check-169.sql
\i D:/dentiks-2.5-dump/trigger_check-169.sql
\i D:/dentiks-2.5-dump/orphan_users.sql
```

- All three empty: `commit;` then `notify pgrst, 'reload schema';`. Dentiks
  is at 169, as before the evening.
- Any row, or any `ERROR` on the way (psql stops at it): `rollback;`.
  Nothing has changed; Dentiks is as it was before the restore. Keep the
  output and decide with the daily backup (Database → Backups) as the last
  resort.
- `roles.sql` is not needed in place: the roles are still there. Auth's
  users and Storage's files are not touched by the migrations nor by this.
- `restore-169-outside-public.sql` puts back what `drop schema public
  cascade` takes with it outside `public` (the two triggers on `auth.users`,
  the four policies on `storage.objects`, `public`'s tables in the realtime
  publication), idempotently, so it is right whether or not `schema.sql`
  already made them (`sql/test/restore169OutsidePublic.test.ts`).

**Rehearsed first, timed** (docs/REHEARSAL-2.5-DENTIKS.md): the dump made on
the rehearsal project at 169, 170–205 run, the restore above, the three 169
checks empty, then 170–205 again. Not done on Dentiks before it has worked
there.

### 2f. A day before: the 169 checks on Dentiks

To find drift early, not on the evening: the read-only checks **as they were
at 169**, in Dentiks's SQL Editor. Today's `sql/checks/` describe 205, so at
169 they list everything 170–205 adds; the 169 ones are in git, at the
published 2.4.2 commit `3127eb2`. In **Git Bash** (it keeps the bytes as they
are; PowerShell's `>` would re-encode them), into the dump folder:

```sh
cd /d/dentiks-2.5-dump
git -C /c/Users/fullg/Documents/GitHub/Wivo show 3127eb2:sql/checks/schema_check.sql > schema_check-169.sql
git -C /c/Users/fullg/Documents/GitHub/Wivo show 3127eb2:sql/checks/trigger_check.sql > trigger_check-169.sql
git -C /c/Users/fullg/Documents/GitHub/Wivo show 3127eb2:sql/checks/orphan_users.sql > orphan_users.sql
```

(`schema_check.sql` last changed with 169 itself, `350c40d`; the trigger
check with 163; both are the same at `3127eb2`.) Open each, copy it whole,
paste, Run, in Dentiks's SQL Editor. **No rows each.**

- A row: drift (something on Dentiks that the migrations do not describe,
  or the other way round). Do not fix it by hand. Bring the output (it names
  no patient) to the test copy and the rehearsal; a fix is a new migration.
  The evening waits until it is understood.
- The same three files are used again inside the restore (2d), and on the
  rehearsal project at 169 (they must be empty there too).

### 2e. The licence: no treatment plans in 2.5.0

Decided: **the `treatment_plans` licence module stays OFF in 2.5.0.** Dentiks
keeps its current licence (jobs, payroll, stock, invoices, patients, stats,
partners, ratings, portal; plan labor, 10 seats, until 2027-11-27). Nothing
is signed or published on the evening. Without the module nobody sees a
treatment plan (src/renderer/src/components/TreatmentPlan/planAccess.ts):
no plans panel, no Present mode, no tablet screen. 174–205 still run (the
tables are there, empty); the patient price list in Settings works without
the module, so the owner may fill it in.

**Turning it on later is its own step**, after 2.5 is confirmed:

1. A demo of treatment plans for Gary (on the test copy or the rehearsal
   project, never with Dentiks's patients).
2. Gary decides who writes plans (2c) and agrees the day.
3. The licence with the same terms and the module, YubiKey C:

   ```
   node scripts/make-license.mjs sign --org 0641ae3d-5bdb-4e67-b147-6cc45ba59bb4 --name "Dentiks" --api https://fwsrnsdrlrlmjfkkkhvp.supabase.co --modules jobs,payroll,stock,invoices,patients,stats,partners,ratings,portal,treatment_plans --plan labor --seats 10 --until 2027-11-27 --publish --clinic dentiks
   ```

4. Then the plan part of the test list: a plan with two options and their
   totals; Present mode in Latvian and Russian, kiosk mode asking for a
   colleague's PIN; **Show on a tablet or phone** (the QR code opens the plan
   on wivo.dentiks.lv, a choice there shows on the desktop); the PDF in
   Latvian; visits and payment, **Accept** (visits booked, invoices, lab
   jobs); the smile preview.

`riga` must be at 2.5's commit by then (part 3), or the QR code opens 2.4's
phone app, which has no plan screen.

## 3. The evening

**When:** after Dentiks closes and the last person is out. Riga time
(EET, the same as Tallinn), from 20:00 at the earliest, on a Monday to
Thursday, so that Kevin and Gary are both reachable the next morning. Tell
Gary the day before: nobody uses Wivo, desktop or phone, from 20:00 until
Kevin says it is done. Plan for **2 hours**, more if the rehearsal's 179 was
slow (Dentiks has many more patients than the fake clinic's 30).

Order (do not reorder):

1. Check nobody is signed in and working (ask Gary).
2. **The dump** (2d), right before the first migration. Its files checked.
3. **Migrations 170 to 205** (part 4): one file at a time with its check, or
   all in one transaction, as decided.
4. **Edge Functions** (part 5).
5. **Push `testing`** (Kevin). Only now: app.wivodent.com builds from it, and
   from this push it runs code that needs 205. Before the Dentiks database is
   at 205, it must not be pushed.
6. The version bump to 2.5.0 in package.json is the **last commit** on
   `testing` (made before the push in step 5, with nothing after it).
7. **No licence.** Dentiks keeps its licence without `treatment_plans` (2e).
8. **The release:** `npm run release -- --clinic dentiks` (it must report
   schema `205_clinic_opening_hours.sql` and new migrations 170–205; it builds
   the database package, every file of which is transaction safe),
   `npm run release:sign -- --clinic dentiks` (it asks to confirm the
   database is ready: it is, after step 3), `npm run release:publish --
   --clinic dentiks`. **No `--min-version` yet** (part 7).
9. **Move `riga`** to the release's commit, with the command the release tool
   prints (`git push origin <commit>:refs/heads/riga`, never forced). Dentiks's
   phones need it for 2.5's phone app (and, once plans are on, the tablet
   screen `wivo.dentiks.lv/screen`).
10. On one Dentiks desktop: Settings → Updates → Check now, install, restart,
    sign in. Then the test list (part 9), at least items 1–4.
11. Next morning: the minimum version (part 7).

## 4. Migrations 170 to 205

Two ways; Kevin decides before the evening, and the rehearsal does the
chosen one.

### 4a. All at once: one transaction (all or nothing)

Every file from 170 to 205 in **one** transaction: if anything fails,
nothing of 170–205 stays and Dentiks is at 169 as before, with no restore.

**Checked first (2026-12-08):**
- No file has its own `BEGIN`, `COMMIT`, `ROLLBACK`, `SAVEPOINT`, `VACUUM`,
  `CONCURRENTLY`, `ALTER SYSTEM` or `CREATE/DROP DATABASE`, and none adds an
  enum value (`transactionSafe`, the same function the release tool and
  `wivo-update` use; `sql/test/upgradeFrom169.test.ts`).
- The only settings a file leaves for the next are `set lock_timeout =
  '10s'` (every file) and 179's `set constraints all immediate`; the files
  after 179 run correctly with both.
- `sql/test/upgradeFrom169.test.ts` runs exactly this on every `npm test`:
  169 with the fake clinic, then 170 onwards in one transaction with nothing
  in between, then every check ok and the schema and trigger checks empty;
  and a run that fails in its last statement leaves 169 untouched.
- PGlite has no real pg_cron, Vault or Storage, so the rehearsal on a real
  project (docs/REHEARSAL-2.5-DENTIKS.md) does it once the same way.

**Before it:** the health-notes check (2b, `check-patient-health-access.sql`)
in the SQL Editor, read only, as on the day before.

**How** (psql 18 as in the rehearsal, the session pooler, port 5432; from the
repository folder on `testing`, at the commit to be released):

```powershell
$files = Get-ChildItem sql -Filter '*.sql' | Where-Object { $_.Name -match '^(1[7-9][0-9]|20[0-5])_' } | Sort-Object Name
$files.Count   # 36
$psqlArgs = @('-v', 'ON_ERROR_STOP=1', '--single-transaction') + ($files | ForEach-Object { '-f'; $_.FullName })
& "C:\Program Files\PostgreSQL\18\bin\psql.exe" "postgresql://postgres.fwsrnsdrlrlmjfkkkhvp@<SESSION_POOLER_HOST>:5432/postgres" -W @psqlArgs
```

`--single-transaction` with `ON_ERROR_STOP` sends `BEGIN` before the first
file and `COMMIT` after the last; at the first error psql stops and the whole
transaction is rolled back. It ends with no `ERROR` (a failed run prints the
file and line). Then, in the SQL Editor:

1. `notify pgrst, 'reload schema';`
2. Every check of the table below, in order (not 179's "before" one): every
   row `ok = true`.
3. The schema, trigger and orphan checks: no rows.

If it fails: nothing changed. Stop, keep the output, compare with the
rehearsal (part 6). No restore is needed.

### 4b. One file at a time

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
- `public-booking`. Its shared price code changed in 2.5 (A5 of
  docs/PLAN-TREATMENT-PLAN.md: "from 1 200 € / tooth",
  shared/portal/publicQuote.ts), but **Dentiks does not use online
  booking**: the function has never been deployed there (docs/CLINIC-SETUP.md
  8.2: "`public-booking` ja `wivo-update` Riiale ei lähe: veebibroneeringut
  Riia ei kasuta"; docs/REPORT-2.2.5.md). If Dentiks ever starts using it,
  that is its own setup (CLINIC-SETUP.md, the Turnstile and the other
  secrets first), then
  `npx supabase functions deploy public-booking --project-ref fwsrnsdrlrlmjfkkkhvp --no-verify-jwt --use-api`.
- The central Wivo Network project (`network/`) is unchanged since 2.4.0.

## 6. Rollback

**During the migrations, all at once (4a).** An error rolls back all of
170–205: Dentiks is at 169, as before. Stop; nothing to restore.

**During the migrations, one at a time (4b).** Each file is one transaction:
an error changes nothing for that file. **Stop there.** Do not edit the file and run it again,
and do not run the next one. 2.4.2 desktops keep working on whatever level
was reached (every step is additive). Fix forward: a **new** migration, tested
on the test copy and on a fresh rehearsal project, on another evening. Do not
push `testing` or publish the release until Dentiks is at 205.

**A check that is not all ok** after a file that ran: the same. Stop, keep
the output (it names no patient), compare with the rehearsal.

**Data damaged** (the migrations ran and the data is wrong, e.g. 179's check
says a field did not copy): restore the dump (2d, "The restore"). It goes
back to the minute before the first migration; nobody worked in between.

- The restore is one transaction: until its `commit`, Dentiks is as it was.
- Storage's files need nothing: the migrations do not change them (2d).
- The daily backup (Database → Backups) stays the last resort: it goes back
  to the night before.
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

**When `wivo-update` is deployed on Dentiks for that step**, it needs the
function secret **`WIVO_ADOPT_ORG` = `0641ae3d-5bdb-4e67-b147-6cc45ba59bb4`**
(clinics/dentiks.json `orgId`) beside `WIVO_BUILD` and `WIVO_RELEASES_REPO`
(docs/CLINIC-ROLLOUT.md 6.2, 6.5). Without it the function refuses to set up
and does not offer it (docs/SECURITY-REVIEW-2026-12.md H1): the setup binds
the project's updates for good to the clinic of whoever presses it, so it is
done only for Dentiks's own organisation. Nothing of this is part of 2.5.0's
evening.

## 9. Test list for Gary's team

On one desktop first, then the rest. About 30 minutes.

1. Settings → Updates says 2.5.0; What's new opens by itself. No "Set up
   database updates" button (part 8).
2. Owner: Settings → Patient price list: add three or four prices (ready for
   when plans are switched on).
3. A doctor: a patient's card shows **no** treatment plans (the module is
   off, 2e), and everything else on the card works as before.
4. (Treatment plans, Present mode, the tablet screen, the PDF, Accept and the
   smile preview are tested after the demo, when the module is switched on:
   the list in 2e.)
5. **Health notes:** a doctor sees a patient's notes as before. Someone at the
   reception sees that they are for doctors (or sees them, if granted in Team,
   2b).
6. A consent, a new field, a file on the patient's card (upload, open).
7. In the lab: a job's steps have due dates; Statistics → Step times.
8. On a phone: wivo.dentiks.lv shows 2.5's What's new; a job opens.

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

## 12. After the security review (docs/SECURITY-REVIEW-2026-12.md)

The review found no critical finding and two high ones, both fixed on
`testing` (H1, H2). What that changes here:

**Migrations and check files: none new.** Neither fix needs one: 2.5.0 is
still 170–205 with the checks of part 4, and the next free number stays 206.
`sql/test/upgradeFrom169.test.ts` covers whatever follows 169, so a later
migration would join it by itself.

**Edge Functions on the evening: no change.** The four of part 5 are as
listed; `wivo-update` is still not deployed on Dentiks.

**What changed, for later steps:**
- `wivo-update` (H1) has a new action `capabilities` and a new function
  secret **`WIVO_ADOPT_ORG`**: setting up database updates goes ahead only
  for that organisation, and is not offered without it. Whenever
  `wivo-update` is deployed on a project to be set up (Dentiks after 2.5,
  part 8), the secret is set first (docs/CLINIC-ROLLOUT.md 6.2, 6.5).
- `make-license.mjs renew` and `terminate` (H2) refuse an old token not
  signed by licence key C or D (docs/RELEASE.md §7). The treatment-plan
  licence of 2e is made with `sign`, so it is not affected; a later `renew`
  takes Dentiks's token from `licences/<org>.json` in its releases.

**On the test copy (Kevin, when `wivo-update` is next used there):** no SQL.

1. Find the organisation the test copy's owner signs in to: Settings →
   Licence in `npm run dev:test` shows the licence's organisation (or the
   `org` of the licence used with the test copy).
2. Dashboard of the test copy (`jhqyvancrzykxhzwnost`) → Edge Functions →
   Secrets → add `WIVO_ADOPT_ORG` = that organisation's id.
3. From the repository on `testing`:

   ```
   npx supabase functions deploy wivo-update --project-ref jhqyvancrzykxhzwnost --no-verify-jwt --use-api
   ```

   It ends with `Deployed Functions on project jhqyvancrzykxhzwnost`.
4. Check, in `npm run dev:test` as the owner: Settings → Updates.
   - If the test copy is already set up for database updates (it has an
     installed version): nothing changes there.
   - If it is not: "Set up database updates" shows only now (with the
     secret). Signed in as anyone else, it does not.
   - Then delete the secret, or set it to another organisation's id: the
     button goes (the function no longer offers it), which shows the
     refusal works.

Until step 3, an older `wivo-update` on the test copy does not answer
`capabilities`, so the button stays hidden there too (part 8).
