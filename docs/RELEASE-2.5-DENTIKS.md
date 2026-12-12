# 2.5.0 for Dentiks: database, Edge Functions, release

For Kevin. Dentiks's project is `fwsrnsdrlrlmjfkkkhvp` (clinics/dentiks.json);
its phone app is https://wivo.dentiks.lv, built from `riga`. Everything here
has been done on the test copy (206 to 214 too, 12 December, part 12), and
is rehearsed first on a fresh 169 database (docs/REHEARSAL-2.5-DENTIKS.md).
Nothing in this document has been run on Dentiks, apart from the read-only
checks of 2b and 2f. The upgrade runs on **Sunday 13 December 2026** (moved
from Saturday 12 on 12 December), a day nobody at Dentiks works (part 3);
Saturday 12 December is "the day before". No copy of Dentiks's data leaves
Supabase.

**Where the safety comes from** (Dentiks has no point-in-time recovery):

1. **170–214 run as one transaction** (part 4): a failure anywhere leaves
   Dentiks at 169, exactly as before, with nothing to restore.
2. **The day-before checks at 169** (2f), on Saturday: drift is found before
   Sunday, not in the middle of the upgrade.
3. **The rehearsal on a restored copy of Dentiks's own data** (2g, Gary has
   agreed): the whole upgrade done once on the real data, timed.
4. **Sunday's daily backup is a complete restore point** (2d): it runs at
   04:20 UTC (06:20 in Riga), and nobody works after it, so restoring it
   loses nothing. The upgrade starts any time after it is listed.

## Release blockers

2.5.0 does not ship to Dentiks until every box is ticked.

**Agreed with Gary (2026-12-10)**

- [x] **The upgrade runs on Sunday 13 December**, when nobody at Dentiks
      works: nobody uses Wivo (desktop or phone) from Sunday's 04:20 UTC
      backup until Kevin says it is done. With no point-in-time recovery,
      that makes Sunday's backup a complete restore point (2d). Saturday 12
      December is the day before (3a). (Moved from Saturday 12 December
      on 12 December 2026.)
- [x] **The rehearsal on a restored copy of Dentiks's own data** (2g): a
      copy of his patients inside his own Supabase organisation, deleted the
      same day. Still to be done (below), at the latest on Saturday.
- [x] **A native speaker reviews the Russian texts**
      (docs/TRANSLATIONS-TO-REVIEW.md: What's new 2.5.0 first, then the
      "words to decide first"). The review itself is still to be done
      (below).
- [x] **The Network orders permission for the four people** Gary named:
      Team → each of them → **Network orders** (`network.orders`, a
      permission of its own since 163 in 2.4.0; docs/RELEASE-2.4.0-DENTIKS.md).
      It exists at 169, so the owner can grant it any day, at the latest on
      Sunday (3b step 9); `sql/maintenance/check-network-case-orders.sql`
      then lists nobody of the four as missing it.

**Before Saturday**

- [x] **206 is on the test copy** (part 12: pasted, its check all ok,
      schema check empty) and a hand-sent invoice tried there.
- [x] **207 is on the test copy** (part 12: pasted, its check all ok,
      schema and trigger checks empty) and a job done there through Mark
      done on its last step shows today's completion date.
- [x] **208 is on the test copy** (part 12: pasted, its check all ok,
      schema and trigger checks empty) and FUL-26-0140 tried there: an own
      step rate on a step with no clinic price pays when the step is done.
- [x] **209 is on the test copy** (part 12: pasted, its check all ok,
      schema and trigger checks empty) and a job done before 1 December there keeps its steps off when a step rate is added.
- [x] **210 is on the test copy** (part 12: pasted, its check all ok,
      schema and trigger checks empty)
- [x] **211 is on the test copy** (part 12: pasted, its check all ok,
      schema and trigger checks empty)
- [x] **212 is on the test copy** (part 12: pasted, its check all ok,
      schema and trigger checks empty)
- [x] **213 is on the test copy** (part 12: pasted, its check all ok,
      schema and trigger checks empty)
- [x] **214 is on the test copy** (part 12: pasted, its check all ok,
      schema and trigger checks empty)
      (Done 12 December: 206–214 on the test copy, every check ok, and
      hand-tested by Kevin.)
- [ ] **The rehearsal is done** (docs/REHEARSAL-2.5-DENTIKS.md): 170–214 in
      one transaction on a fresh 169 project, every check ok, schema /
      trigger / orphan checks empty, the four functions deployed, the app
      tried against it. **Its times are written down**, 179 above all, and
      Sunday is planned from them (part 3).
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
      (Timeouts, 2026-12-10: after the Done column and smile crop commits,
      `npm test` failed one test per run, a different one each time, every
      one a 5 s timeout under load that passes alone: two release and licence
      script tests, a PGlite migration test, the scan for SQL advice. Fixed
      by a realistic time limit, not by skipping anything: 20 s for every test
      in `vitest.config.mts`, 30 s in the four script test files that start
      child processes (`scripts/makeLicense`, `releaseTool`, `releaseBranch`,
      `releaseShared`), each with a comment why. Then the whole suite three
      times in a row: 479 files and 5 655 tests each time, **no test failed**,
      about 140 s a run.)
- [x] **The health-notes check (2b) has been run on Dentiks and gone through
      with Gary:** every `LOSES` row either made a doctor before 179 or
      noted for a Health notes grant after it.
      (12 December: four `LOSES`: Dr. Blat, Manager Tatjana, Mark and
      Vitalij. All four are noted for a grant after the update: Gary grants
      "Health notes" to them himself in Team once Dentiks is at 214. He also
      grants Network orders to his four people himself.)
- [ ] **Gary knows** that the reception no longer sees health notes (2b),
      and that treatment plans come later, after a demo (2e).
- [ ] **Gary has confirmed Sunday:** nobody works, nobody uses Wivo
      (desktop or phone) from Sunday's backup until Kevin says it is done,
      and Gary is reachable that day.
- [ ] **The rehearsal on Dentiks's own data is done** (2g): restored to a
      new project, 170–214 and every check ok there, **each step timed**,
      the restore's own time noted, the copy deleted the same day. At the
      latest on Saturday (3a step 5).
- [ ] **The restore is understood** (2d): Sunday's 04:20 UTC (06:20
      Riga) backup, with nobody working after it, loses nothing if
      restored; the upgrade starts only once it is listed.
- [ ] **Public sign-up is off on Dentiks** (2h): "Allow new users to sign
      up" off, and adding a team member still works.
- [ ] **The licence stays as it is:** no `treatment_plans` in 2.5.0 (2e).
- [x] **The "Set up database updates" button** (part 8): hidden in 2.5.0.
      It shows again only when Dentiks's own `wivo-update` answers that it
      can do the setup.
- [ ] **The native speaker's review of the Russian is done** (agreed above)
      and the corrections are in: at least the patient-facing texts and
      What's new 2.5.0. Latvian is not shown to anyone in 2.5.0 (not an app
      language yet, and the Latvian plan texts wait for the module, 2e), so
      its review follows later; the rest of the Russian interface may follow
      in 2.5.x.

**Saturday 12 December, the day before** (part 3a)

- [x] The version bump to 2.5.0 committed on `testing`, the **last commit**
      (12 December: the commit "2.5.0").
- [ ] The release built and signed (YubiKey); not published.
- [x] The day-before checks on Dentiks (2f): the three 169 checks empty
      (12 December 23:12: no rows, all three).
- [ ] The rehearsal on Dentiks's own data (2g), if not done yet.

**Sunday 13 December, in this order** (part 3b)

- [ ] Sunday's backup listed in Database → Backups (2d); nobody working.
- [ ] The health-notes check, read only.
- [ ] 170–214 as one transaction (part 4); every check ok; schema, trigger
      and orphan checks empty; `wivo-step-due-reminders` in `cron.job`.
- [ ] The four Edge Functions deployed (part 5); `wivo-update` not.
- [ ] `testing` and `riga` pushed (app.wivodent.com and wivo.dentiks.lv
      build from them).
- [ ] The release published, **without** `--min-version`. No licence.
- [ ] One Dentiks desktop updated and the test list's first items passed.
- [ ] Network orders granted to the four people (agreed above), if not yet:
      Gary does it himself in Team, with "Health notes" for the four of 2b.

**After**

- [ ] The minimum version raised to 2.5.0 **only after one machine has
      installed 2.5.0** and passed the test list (part 7).
- [ ] The restored copy of 2g deleted the same day it was made, and Gary
      told.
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

So 2.5.0 needs **migrations 170 to 214**, 45 files, and four Edge Functions.
(206 came with the security review's follow-up, 207 with the completion date
of a job done through its steps, 208 and 209 with step pay: part 12.)

## 2. Before Sunday

### 2a. The rehearsal

docs/REHEARSAL-2.5-DENTIKS.md, all steps, with the times written down. The
PGlite part (`sql/test/upgradeFrom169.test.ts`) passes on every `npm test`.

### 2b. Who loses the health notes at 179 (a day or more before, with Gary; again on Sunday)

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

### 2d. The backup: Sunday's, a complete restore point

No copy of Dentiks's data leaves Supabase: no dump, nothing on Kevin's
machine ("Wivo never sees a clinic's data", CLAUDE.md).

- Dentiks's project is on Pro: a **daily backup at 04:20 UTC (06:20 in
  Riga in winter, EET)**, kept 7 days. **No point-in-time recovery.**
- The upgrade runs on **Sunday 13 December**, when nobody at Dentiks
  works. Nobody uses Wivo after Sunday's backup, so it holds everything
  the clinic has: **restoring it loses nothing**; it undoes only the
  upgrade's own changes. That is why the upgrade starts **only once
  Sunday's backup is listed** in Database → Backups, any time after
  06:20 Riga.
- It stays a complete restore point only while nobody works: if someone
  did use Wivo on Sunday (a phone, the website), say so before deciding
  to restore, as that would be lost.
- The migrations and the rest of the upgrade run inside Supabase (the SQL
  Editor, psql over Supabase's pooler, the CLI's deploys); no table is read
  out of it. The checks print rows that name no patient.

**The restore, step by step (Dashboard)**: only on part 6's word:

1. Supabase Dashboard → Dentiks's project (`fwsrnsdrlrlmjfkkkhvp`) →
   **Database → Backups** → **Scheduled backups**.
2. Find **Sunday's** backup (13 December, 04:20 UTC, i.e. 06:20 in Riga)
   and press **Restore** on it. Not Saturday's: that one lacks Saturday's work.
3. Read the confirmation: it names the backup's time and says the project
   is unavailable while it restores. Confirm.
4. Wait. The project shows that it is restoring; it can take from minutes to
   much longer, depending on the database's size (2g measures it on
   Dentiks's own data). The dashboard says when it is done.
5. Then, in the SQL Editor: `notify pgrst, 'reload schema';` and the three
   169 checks (2f): **no rows each**. `select count(*) from pg_tables where
   schemaname = 'public' and tablename = 'patient_health';` is `0` (169).
6. Part 6's remaining steps (the old Edge Functions).

**What is lost:** whatever was written to the database after Sunday's
04:20 UTC backup. Nobody works on Sunday, so that is **nothing** but the
upgrade itself. Restoring after the clinic's next work day has begun would
also undo that work, so the decision to restore is made **on Sunday**
(part 3b step 4).

### 2e. The licence: no treatment plans in 2.5.0

Decided: **the `treatment_plans` licence module stays OFF in 2.5.0.** Dentiks
keeps its current licence (jobs, payroll, stock, invoices, patients, stats,
partners, ratings, portal; plan labor, 10 seats, until 2027-11-27). Nothing
is signed or published for it on Sunday. Without the module nobody sees a
treatment plan (src/renderer/src/components/TreatmentPlan/planAccess.ts):
no plans panel, no Present mode, no tablet screen. 174–214 still run (the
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

### 2f. Saturday: the 169 checks on Dentiks

To find drift early, not on Sunday itself: the read-only checks **as they were
at 169**, in Dentiks's SQL Editor. Today's `sql/checks/` describe 214, so at
169 they list everything 170–214 adds; the 169 ones are in git, at the
published 2.4.2 commit `3127eb2`. In **Git Bash** (it keeps the bytes as they
are; PowerShell's `>` would re-encode them), into a folder outside the
repository (they hold no data, only the checks' text):

```sh
mkdir -p ~/dentiks-169-checks && cd ~/dentiks-169-checks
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
  Sunday waits until it is understood.
- The same three files are used again after a restore (2d step 5), and on
  the rehearsal project at 169 (they must be empty there too).

### 2g. The upgrade rehearsed on Dentiks's own data (Gary agreed, 2026-12-10)

Gary has agreed (it is a copy of his patients, inside his own Supabase
organisation; it never leaves Supabase, and it is deleted the same day). It
is one of the things the upgrade's safety rests on, so it is done **at the
latest on Saturday** (3a step 5), after the fresh-169 rehearsal (2a).
Its times replace the rough minutes of 3b.

1. Dentiks's Dashboard → Database → Backups → the latest backup →
   **Restore to new project** (if the dashboard offers it on Dentiks's plan;
   the new project is billed while it exists, to whoever pays for
   Dentiks's). Note how long it takes: that is also roughly what a restore
   of Dentiks itself would take.
2. **First, before anything else, on the new project** (its SQL Editor):
   `select cron.unschedule(jobid) from cron.job;` then
   `select count(*) from cron.job;` is `0`. The copy's scheduled jobs carry
   **Dentiks's own** functions address and key (in its Vault): left running,
   they would call Dentiks's real `send-notifications` and `send-invoices`.
3. On the new project: the whole upgrade (part 3b, steps 2–5: health-notes
   check, 170–214 in one transaction, every check, the four functions), with
   its ref in place of Dentiks's. **Time each step.** Then unschedule again
   (190 adds `wivo-step-due-reminders`; harmless, but nothing should run).
   Nobody signs in to it with the app; no phone. Deploy no `send-invoices`
   there and set no function secret (no mail can go out).
4. **Delete the new project the same day** (Settings → General → Delete
   project), and tell Gary it is gone.

Anything not ok there (a check, an error, a step much slower than planned):
Sunday on Dentiks does not go ahead until it is understood; a fix is a
new migration, tried on the test copy and rehearsed again.

### 2h. Public sign-up off on Dentiks (any day before; independent of 2.5)

Nothing in Wivo needs an account to be made with the public key on a
clinic's own project, so nobody should be able to make one there. Checked in
the code on 2026-12-08:

- **Team members** are made by `team-account` with the admin API
  (`generateLink` invite, `createUser`; supabase/functions/_shared/teamAccount.ts),
  which works with sign-up off (docs/ACCOUNTS.md §5).
- **The owner claim** (a clinic set up by provisioning, §6.5 of
  docs/PLAN-SELF-SERVE-ONBOARDING.md) makes the owner with the admin
  `createUser` in `wivo-update`. Dentiks has an owner and does not use it.
- **Password reset, e-mail change, the second factor** are for accounts
  that exist; sign-up does not touch them.
- **The app calls `auth.signUp` in one place only**: Wivo Network's sign-up
  (src/renderer/src/mobile/network/NetworkApp.tsx), against the central
  Network project, not Dentiks's. Leave sign-up **on** there.
- Desktops of 2.0.2 and older made accounts with the public `signUp`;
  Dentiks runs 2.4.2.

docs/CLINIC-SETUP.md (Auth, step 3) already says "off" for a clinic's
project; nothing records whether it was done on Dentiks. So:

1. Dentiks's Dashboard (`fwsrnsdrlrlmjfkkkhvp`) → Authentication → Sign In /
   Providers → **"Allow new users to sign up"**: if on, turn it **off** and
   save. Nothing else on that page changes.
2. Check, with the owner (or Gary), in the app: Team → add a member with a
   real address of the clinic's: the invite e-mail arrives and the link
   sets a password. Then remove the test member again, if it was not a real
   one. (Do the same on the test copy first if you want it seen before
   Dentiks: the same switch, then `npm run dev:test`.)

**What would break with it off:** for Dentiks, nothing Wivo does. Only an
account made with the public key fails ("Signups not allowed"): a desktop
of 2.0.2 or older adding a member (none at Dentiks), or anyone outside the
clinic who has the project address and public key (both are in the app)
making an account of their own, which is the point. With it off that person
cannot reach the "create a clinic" step either (security review M5).
**Turn it back on** only if a future Wivo feature on the clinic's project
needs public sign-up; none does today.

## 3. Saturday, and Sunday

**When:** **Sunday 13 December 2026**, a day nobody at Dentiks works;
Saturday 12 December is the day before. Riga time (EET in winter, UTC+2).
Gary is reachable on Sunday; nobody uses Wivo from Sunday's backup until
Kevin says it is done. Dentiks's team tries 2.5 on its next work day (part 9).

### 3a. Saturday 12 December, the day before (about 1 hour, plus the rehearsal if still to do; nothing changes for Dentiks)

| # | Step | Rough minutes |
|---|---|---|
| 1 | `testing` clean, at the commit to be released, `npm test` passing. **The version bump to 2.5.0** in package.json committed: the **last commit** on `testing`, nothing after it. Not pushed. | 10 |
| 2 | **Build:** `npm run release -- --clinic dentiks`. It must report schema `214_start_takes_step.sql` and new migrations 170–214, and print the `riga` command for Sunday (write it down). | 20 |
| 3 | **Sign** (YubiKey): `npm run release:sign -- --clinic dentiks`, **no `--min-version`** (part 7). It asks whether Dentiks's database is ready for 170–214: answer `yes`. The signed files stay on this machine; they are published only on Sunday, after the database is at 214 (3b step 7). | 10 |
| 4 | **The day-before checks** on Dentiks (2f): the three 169 checks, no rows each. A row: stop, Sunday waits. | 15 |
| 5 | **The rehearsal on Dentiks's own data** (2g), if not done yet: restore to a new project, unschedule, Sunday's steps 2–5 timed, delete it. Anything not ok: stop, Sunday waits. | about 90–120, most of it waiting for the restore |
| 6 | Confirm with Gary: Sunday stands, nobody works, he is reachable; the four people for Network orders (blockers, "Agreed"). | 5 |

### 3b. Sunday 13 December (about 1 h 30 min, any time after the backup is listed)

Dentiks's backup runs at 04:20 UTC, 06:20 Riga time; start any time once it
is listed. Times are rough until the rehearsal on Dentiks's data (2g)
replaces them; 179 grows with Dentiks's number of patients. "From start" is
the time since step 1 began.

| # | Step | Rough minutes | From start |
|---|---|---|---|
| 1 | **Sunday's backup is listed** in Database → Backups, 13 December 04:20 UTC (2d). Not listed: wait; nothing starts without it. Nobody signed in and working (ask Gary). | 5 | 0:05 |
| 2 | **The health-notes check** (2b), read only: the same rows as gone through with Gary. A new `LOSES`: decide with Gary now, or stop. | 5 | 0:10 |
| 3 | **170–214 as one transaction** (part 4). Fails: nothing changed, Dentiks is at 169; stop, no restore needed (part 6). | 10 | 0:20 |
| 4 | **The checks** (part 4): `notify pgrst`, every file's check `ok`, schema / trigger / orphan checks empty, `cron.job` as in part 4. **The decision point:** anything wrong here, restore Sunday's backup now (2d, part 6); it loses nothing. Nothing is pushed or published before this is all ok. | 20 | 0:40 |
| 5 | **The four Edge Functions** (part 5). | 10 | 0:50 |
| 6 | **Push `testing`** (Kevin; app.wivodent.com builds from it, and needs 206 from now) and **`riga`** with the command from 3a step 2 (`git push origin <commit>:refs/heads/riga`, never forced; wivo.dentiks.lv builds from it). Cloudflare builds both in a few minutes. | 5 | 0:55 |
| 7 | **Publish:** `npm run release:publish -- --clinic dentiks`. No licence (2e). | 5 | 1:00 |
| 8 | On one Dentiks desktop: Settings → Updates → Check now, install, restart, sign in; the test list (part 9) items 1–5. On a phone: wivo.dentiks.lv shows 2.5. | 20 | 1:20 |
| 9 | If not granted yet: the owner gives **Network orders** to the four people in Team (blockers, "Agreed"); `check-network-case-orders.sql` shows none of them missing it. | 5 | 1:25 |
| 10 | Tell Gary it is done. | – | 1:25 |

If a restore is needed (part 6), add its time (2g measures it) after step 4.
It is done on Sunday, before the clinic's next work day, and loses nothing.

After the first work day at the earliest: the minimum version (part 7).

## 4. Migrations 170 to 214: one transaction (all or nothing)

Every file from 170 to 214 in **one** transaction: if anything fails,
nothing of 170–214 stays and Dentiks is at 169 as before, with no restore.

**Checked (2026-12-08):**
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
  project (docs/REHEARSAL-2.5-DENTIKS.md) does it the same way.

**Before it:** the health-notes check (2b, `check-patient-health-access.sql`)
in the SQL Editor, read only (3b step 2).

**How** (psql 18 as in the rehearsal, Supabase's session pooler, port 5432;
from the repository folder on `testing`, at the release's commit). psql asks
for Dentiks's database password (`-W`): typed, not stored; Gary or whoever
holds it gives it for Sunday and may reset it after. Nothing is read
out of the database: psql prints only notices and errors.

```powershell
$files = Get-ChildItem sql -Filter '*.sql' | Where-Object { $_.Name -match '^\d{3}_' -and [int]$_.Name.Substring(0, 3) -ge 170 } | Sort-Object Name
$files.Count   # 45
$psqlArgs = @('-v', 'ON_ERROR_STOP=1', '--single-transaction') + ($files | ForEach-Object { '-f'; $_.FullName })
& "C:\Program Files\PostgreSQL\18\bin\psql.exe" "postgresql://postgres.fwsrnsdrlrlmjfkkkhvp@<SESSION_POOLER_HOST>:5432/postgres" -W @psqlArgs
```

`--single-transaction` with `ON_ERROR_STOP` sends `BEGIN` before the first
file and `COMMIT` after the last; at the first error psql stops and the whole
transaction is rolled back. It ends with no `ERROR` (a failed run prints the
file and line). Then, in the SQL Editor (3b step 4):

1. `notify pgrst, 'reload schema';`
2. Every check of the table below, in order (not 179's "before" one): every
   row `ok = true`.
3. The schema, trigger and orphan checks: no rows.
4. `cron.job` as under "pg_cron" below.

If it fails: nothing changed. Stop (part 6). No restore is needed.

Every file is ASCII only.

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
| 206 | `206_invoice_send_cap.sql` | the daily cap on hand-sent invoices counts every send, re-sends included (security review M3) | `check-invoice-send-cap.sql` |
| 207 | `207_step_completion_date.sql` | a job done through Mark done on its last step gets its completion date; Undo done clears it (part 12) | `check-step-completion-date.sql` |
| 208 | `208_step_pay_own_rates.sql` | a person's own step rate pays on a step with no clinic price; a step not done is decided again when its people or a step rate change (part 12) | `check-step-pay-own-rates.sql` |
| 209 | `209_step_pay_old_jobs.sql` | a job completed before the clinic's step pay start (2026-12-01) or whose old-rule pay is in a payout never switches to step pay, not even its steps never marked done (part 12) | `check-step-pay-old-jobs.sql` |
| 210 | `210_revision_billing.sql` | a remake goes on the client's invoice only when it is charged to the client, at its client price; the lab's cost (the default, and every older remake) never; a partner sees neither (part 12) | `check-revision-billing.sql` |
| 211 | `211_revision_step_pay.sql` | a remake's redone steps pay their doer by each step's "Pay again on redo", once per remake, only where the job's step pays by step; not for a remake marked not paid or a job on the old rules (part 12) | `check-revision-step-pay.sql` |
| 212 | `212_one_doer.sql` | A job's step has one doer; a template's several people become its possible doers (part 12) | `check-one-doer.sql` |
| 213 | `213_open_steps.sql` | Open steps: workers take a step themselves (first wins), give it back until started, or ask the owner when the clinic wants an OK (part 12) | `check-open-steps.sql` |
| 214 | `214_start_takes_step.sql` | Starting a free step of a flow job takes it: the move rule and step pay follow the doer (part 12) | `check-start-takes-step.sql` |

**At the end:** `sql/checks/schema_check.sql`, `sql/checks/trigger_check.sql`
and `sql/checks/orphan_users.sql`: no rows each.

**What 2.4.2 desktops do meanwhile:** every migration is additive, and old
builds keep working against 214. After 179 the old health columns hold a
"moved" text; an old build that tries to save a health note gets "Update
Wivo" (PT426) instead of overwriting. So the release does not have to follow
within minutes, but it follows the same Sunday.

### pg_cron

Dentiks has `pg_cron` and `pg_net` (since sql/052).

- **190** schedules `wivo-step-due-reminders` at `4,19,34,49 * * * *` (every
  15 minutes): it marks steps past their due date, for `send-notifications`
  to tell their people once. `check-step-due-dates.sql` fails without it.
- **170** schedules `wivo-update-check` only on a database set up for
  database updates. Dentiks is not (part 8), so none is made, and
  `check-db-packages.sql` passes without it.
- **171** schedules nothing on Dentiks.

After 214: `select jobname, schedule from cron.job order by 1;` shows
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

**The transaction fails (3b step 3).** Nothing of 170–214 stays: Dentiks is
at 169, as before. Stop. No restore. Keep the output (psql names the file
and line; no patient), compare with the rehearsals. Fix forward: a **new**
migration, tested on the test copy and a fresh rehearsal, on another day
nobody works. 2.4.2 desktops keep working; the signed release stays
unpublished.

**A check is not all ok, or the data is wrong** (3b step 4, e.g. 179's check
says a field did not copy): **restore Sunday's backup** (2d, the Dashboard
steps), on Sunday. Nobody worked after it, so it loses nothing. Then:

- If the four Edge Functions were already deployed (3b step 5), put back
  ones that fit 169, from 2.4.2's commit `3127eb2` (the 2.5 ones expect
  206):

  ```powershell
  git switch --detach 3127eb2
  npx supabase functions deploy file-link --project-ref fwsrnsdrlrlmjfkkkhvp --use-api
  npx supabase functions deploy send-notifications --project-ref fwsrnsdrlrlmjfkkkhvp --no-verify-jwt --use-api
  npx supabase functions deploy network-client --project-ref fwsrnsdrlrlmjfkkkhvp --no-verify-jwt --use-api
  npx supabase functions delete plan-screen --project-ref fwsrnsdrlrlmjfkkkhvp
  git switch testing
  ```

  (`plan-screen` did not exist before 2.5; with 202 gone it has nothing to
  read.)
- `testing` and `riga` are not pushed yet: the restore is decided at step 4,
  before any push (step 6). That order is why: a pushed `testing` cannot be
  taken back, and app.wivodent.com would run 2.5 against 169.
- After the restore Dentiks is at 169 with 2.4.2 desktops: as before
  Sunday. The signed release stays unpublished; it can be published on the
  next attempt only if nothing on `testing` changed (else build and sign
  again). The fix is a **new** migration, tried on the test copy and a
  rehearsal first.

**After the release is published** (an app problem, the database fine):
electron-updater never downgrades, so the way back is forward: a hotfix
branch `hotfix-2.5.1` from the release's commit (Kevin makes it), the fix,
`release`. The minimum version stays at 2.4.0 until 2.5 is confirmed (part 7),
so a desktop that has not updated yet keeps working.

## 7. The minimum version

Today the signed list says `min_version` 2.4.0.

- **On Sunday:** leave it. Publish 2.5.0 without `--min-version`.
- **After one Dentiks machine has installed 2.5.0** and passed the test list
  (after the clinic's first work day on 2.5 at the earliest), raise it:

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
Sunday.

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

**It leads with what Dentiks gets in 2.5.0:** the patient card (health notes
for doctors first, with "ask the owner" for whoever no longer sees them),
then the lab, then "Your work and pay" (free steps, one person per step,
remakes from a step with who pays, pay on each job, saved accounts on the
login screen; added 12 December), then themes and Russian. Treatment plans are one line, "come
later … after a short demo" (2e). Its Latvian and Russian are listed first
in docs/TRANSLATIONS-TO-REVIEW.md (4.0), for the native speaker.

The Latvian and Russian texts of the app itself are machine-drafted (2.5);
docs/TRANSLATIONS-TO-REVIEW.md lists every one, What's new first.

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

**Migrations and check files.** Neither high fix needs one. The follow-up
fixes three medium findings too (M3, M4, M6); M3 is a migration:

| # | File | What it does | Check (`sql/maintenance/`) |
|---|---|---|---|
| 206 | `206_invoice_send_cap.sql` | `invoice_send_prepare` only: the daily cap on hand-sent invoices counts every successful send in the last 24 hours, re-sends of the same invoice included, by its recipients (one when the test address took it), plus the automatic sender's invoices. No table, column or policy. | `check-invoice-send-cap.sql` |

So 2.5.0 is 170–214 (part 4 lists it; the PowerShell filter and the count
include it), and the next free number is 215.
`sql/test/upgradeFrom169.test.ts` covers whatever follows 169, so 206 is in
its one-transaction run by itself. M4 (licence install) is an app change
only. M6 (bug reports) is the app, plus `send-notifications`, which now
scrubs a bug report again before mailing it to Wivo (for desktops older than
2.5); it is one of the four functions deployed on Sunday anyway
(part 5), so nothing is added to Sunday.

**206 on the test copy (Kevin, before the rehearsal).** Done: the test copy
is at 206. It was at 205. In its SQL Editor (`jhqyvancrzykxhzwnost`), from the repository on
`testing`:

1. Paste the whole of `sql/206_invoice_send_cap.sql` and run it. It ends
   with one row from `lock_anon_functions()`.
2. On its own: `notify pgrst, 'reload schema';`
3. Paste `sql/maintenance/check-invoice-send-cap.sql`: four rows `ok = true`,
   then a line with the last 24 hours' hand sends (numbers only).
4. Paste `sql/checks/schema_check.sql`: no rows (it now expects 206's
   `invoice_send_prepare`; before step 1 it shows exactly that one row).
5. In `npm run dev:test`: send one invoice by hand to the test address
   twice. Both go; the cap is now counted per send, so a clinic with a low
   daily cap (Settings → Email) reaches it after that many sends, re-sends
   included, and is told "daily limit".

Dentiks gets 206 on Sunday with the rest (part 4); nothing is run on
Dentiks for it beforehand.

**207: the completion date of a job done through its steps** (Dentiks 2.4.2,
job DEN-26-0012: "Completion date: missing, pay went by the due date"). A job
that reached the done stage through **Mark done** on its last step got no
completion date (`jobs.valmis_kuupaev`): only the board's drag stamped it.
Payroll then counted the job by its due date.

| # | File | What it does | Check (`sql/maintenance/`) |
|---|---|---|---|
| 207 | `207_step_completion_date.sql` | one trigger on `jobs` (`stamp_step_completion`): when the database moves a job by its steps (Mark done, Undo done, a flow job's status sync, `move_job_stage`), into the done stage with no completion date: today's date; out of it: the date cleared. A date already there is kept. A direct update (the board, the edit form) is as before. No table, column or policy; step pay, step rates and the worker rules are unchanged. Existing jobs are not changed. | `check-step-completion-date.sql` |

**207 on the test copy (Kevin, before the rehearsal).** The test copy is at
206. In its SQL Editor (`jhqyvancrzykxhzwnost`), from the repository on
`testing`:

1. Paste the whole of `sql/207_step_completion_date.sql` and run it. It ends
   with one row from `lock_anon_functions()`.
2. On its own: `notify pgrst, 'reload schema';`
3. Paste `sql/maintenance/check-step-completion-date.sql`: four rows
   `ok = true`, then a line with how many done jobs have no completion date
   (a number only).
4. Paste `sql/checks/schema_check.sql` and `sql/checks/trigger_check.sql`: no
   rows each (before step 1 they show 207's function, its grant and its
   trigger: three rows and one).
5. In `npm run dev:test`: a job's last step before Done → **Mark done**: the
   job is in Done and its page shows today's completion date. **Undo done** on
   that step: the job goes back and the date is empty.

**The done jobs that already have no date** (read only, any time, before or
after 207): `sql/maintenance/list-done-without-completion-date.sql`. One row
per job: its number, the stage, the due date, the day it arrived, the last
change, whether it is step-by-step and its last step event. No patient, client
or price. It changes nothing. Each date is put right by hand on the job (Edit
→ Completion date), with Gary; a job already in a payout goes to the payroll
manager first. On Dentiks it is run on Sunday after the upgrade, or before,
by whoever holds the password; nothing in 2.5.0 changes these jobs.

**208: own step rates pay** (test copy, job FUL-26-0140, steps split between
two people). A person's own step rate paid nothing when the step had no
clinic price: a step paid by step only when the clinic's table priced it,
decided once when the step was made (`job_stage.step_pay`, sql/155). The step
rates page says "Everyone gets these, unless they have their own rate".

| # | File | What it does | Check (`sql/maintenance/`) |
|---|---|---|---|
| 208 | `208_step_pay_own_rates.sql` | a step pays by step when the clinic's table prices it **or** one of its people (set on the step, else who started it, else who marked it done) has an own rate above 0 for it (`stage_pays_by_step`). Decided again while the step is not done: when its people change, when it is started or marked done, when a step rate is added, changed or removed. A done step keeps its value, and so does one whose line is in a payout. Steps not done yet are decided once when it runs. No table, column or policy; the amounts and the worker rules are unchanged. | `check-step-pay-own-rates.sql` |

What it changes for a clinic: a price added to the step table (clinic or
own) now also reaches the jobs already open, for their steps not done yet;
before 208 only jobs made afterwards got it. A step already done is never
paid afresh. The worker rules still pay as before: where a rule and a step
both pay the same work, the step rates page and the rule say so ("both pay"),
and so does the job's pay card.

**208 on the test copy (Kevin, before the rehearsal).** The test copy is at
207 (after the steps above). In its SQL Editor (`jhqyvancrzykxhzwnost`), from
the repository on `testing`:

1. Paste the whole of `sql/208_step_pay_own_rates.sql` and run it. It ends
   with one row from `lock_anon_functions()`.
2. On its own: `notify pgrst, 'reload schema';`
3. Paste `sql/maintenance/check-step-pay-own-rates.sql`: eight rows
   `ok = true`, then a line with how many steps not done pay by step, and how
   many of them by an own rate only (numbers only).
4. Paste `sql/checks/schema_check.sql` and `sql/checks/trigger_check.sql`: no
   rows each.
5. In `npm run dev:test`, on FUL-26-0140: the pay card lists testkasutaja's
   and Tehnik's steps as expected, by their own rates; **Mark done** on
   testkasutaja's Printimine: the card shows it as paid, and Payroll has the
   line.

**The step pay cutover** (sql/maintenance/dentiks-step-pay-cutover, at 169,
before Sunday) decides its switched steps by the same rule: a clinic price
or an own rate of the step's people, from its mapping. Sunday's 208 then
finds nothing to change on those steps.

**209: a job paid by the old rules never switches to step pay** (Kevin,
2026-12-11). A job completed before the clinic's step pay start, or whose own
pay by the old rules is already in a payout, stays on the old rules for good:
not even a step never marked done (a board move jumped over it) is paid by
step if it is marked done later.

| # | File | What it does | Check (`sql/maintenance/`) |
|---|---|---|---|
| 209 | `209_step_pay_old_jobs.sql` | new column `clinic_settings.step_pay_from` (date), set to 2026-12-01 for every clinic with settings. `job_old_rule_pay(job)`: done and its pay date (completion, else due, else arrival) before that day, or its `job:` / `design:` / `mudel:` / `extra:` / `option:` line in a payout. Such a job's steps are off: when a step is added, started, marked done, its people or a step rate change (208's triggers), when a payout takes its pay (new trigger on `worker_payout_lines`), and when the job is done, reopened or its dates change (new trigger on `jobs`). Its steps not done are turned off when 209 runs. No line is made, changed or removed. | `check-step-pay-old-jobs.sql` |

These are exactly the jobs the step pay cutover leaves on the old rules, so
on Dentiks 209 turns off what 208 alone would have switched on them, in the
same transaction.

**209 on the test copy (Kevin, before the rehearsal).** After 208:

1. Paste the whole of `sql/209_step_pay_old_jobs.sql` and run it. It ends
   with one row from `lock_anon_functions()`.
2. On its own: `notify pgrst, 'reload schema';`
3. Paste `sql/maintenance/check-step-pay-old-jobs.sql`: nine rows `ok =
   true`, then how many jobs are on the old rules (numbers only).
4. Paste `sql/checks/schema_check.sql` and `sql/checks/trigger_check.sql`: no
   rows each.

**210: who pays for a remake** (Kevin, 2026-12-11, 2.5.0 A3). A remake is
the lab's cost and never invoiced (the default, and what every remake made
before is), or charged to the client: then it is on the client's invoice
like a normal item, at its client price (filled from the price list on the
remake, editable). Its "price" stays what it cost the lab.

| # | File | What it does | Check (`sql/maintenance/`) |
|---|---|---|---|
| 210 | `210_revision_billing.sql` | new `revision_charged(rev)`: `bill_to = 'client'` and a client price above 0. `auto_invoice_make` (sql/163) bills a remake only when charged, at its client price; before, any remake with a price was billed at that price (the lab's cost). `partner_revisions` (sql/084) also drops `client_price` and `bill_to`. No table, column or policy. | `check-revision-billing.sql` |

**Behaviour change:** a remake made before 210 is the lab's cost: it is no
longer offered on "Invoice unbilled work" nor put on an automatic invoice
(it was, at its internal cost, when it had one). One already on an invoice
stays there. In the app, a charged remake also counts in what the job is
worth (paid / owed, Finance) and in turnover; the lab's cost does not.

**210 on the test copy (Kevin, before the rehearsal).** After 209:

1. Paste the whole of `sql/210_revision_billing.sql` and run it. It ends
   with one row from `lock_anon_functions()`.
2. On its own: `notify pgrst, 'reload schema';`
3. Paste `sql/maintenance/check-revision-billing.sql`: four rows `ok =
   true`, then how many remakes are charged to clients (a number only; 0
   until the app with 2.5.0 charges one).
4. Paste `sql/checks/schema_check.sql` and `sql/checks/trigger_check.sql`: no
   rows each.

**211: a remake pays its redone steps by "Pay again on redo"** (Kevin,
2026-12-11, 2.5.0 A4). A remake made with 2.5.0 starts again from a step of
the job and names the steps it redoes. When it moves past one of them, that
step pays its doer again, once per remake, by the step's own "Pay again on
redo" (Pay rates), as a step marked done a second time already does.

| # | File | What it does | Check (`sql/maintenance/`) |
|---|---|---|---|
| 211 | `211_revision_step_pay.sql` | new `revision_step_pay_amount` and `make_revision_step_pay`, and a trigger on `jobs` after a change of its remakes. A redone step pays when the remake's status moves past it (all of them on reaching the done stage), only where the job's step pays by step, "Pay again on redo" is on, the remake is not marked not paid and the job is not on the old rules (209). Who: the step's doer (208); how much: each person's step rate for the remake's own items, times the remake's rush; the line goes on the job's step, next round, earned today, with the remake's id. No table, column or policy. A remake from before 2.5.0 names no steps: nothing changes for it. | `check-revision-step-pay.sql` |

In the app, the job's pay card now lists a remake's pay (by the rules once
it is finished, and its redone steps), and Pay rates says "pays again" or
"free" beside each step's box.

**211 on the test copy (Kevin, before the rehearsal).** After 210:

1. Paste the whole of `sql/211_revision_step_pay.sql` and run it. It ends
   with one row from `lock_anon_functions()`.
2. On its own: `notify pgrst, 'reload schema';`
3. Paste `sql/maintenance/check-revision-step-pay.sql`: five rows `ok =
   true`, then how many redone steps have been paid (numbers only; 0 until
   a remake made with 2.5.0 moves past a step).
4. Paste `sql/checks/schema_check.sql` and `sql/checks/trigger_check.sql`: no
   rows each.

**212: a job's step has one doer** (Kevin, 2026-12-11, 2.5.0 B2). A
template step can name several people, but step pay splits a step's pay
equally between its people, so two names on one step paid half of one
person's work to the other. From 212 a job's step has one doer at most: a
template step with one person gets that person; with several, they become
the step's possible doers and the step is open (taken by one of them in
2.5.0 B3, or assigned by the owner).

| # | File | What it does | Check (`sql/maintenance/`) |
|---|---|---|---|
| 212 | `212_one_doer.sql` | new column `job_stage.possible_people` (who may do the step; empty: everyone who works on jobs); new `flow_node_candidates`; `on_job_created_stages` redefined: a template's or Add Job's several people for a step become its possible people and the step gets no doer; a trigger on `job_stage_person` refuses a second person on a step. Existing jobs are not changed: a step that has several people today keeps them, and pays as before. | `check-one-doer.sql` |

In the app, a step's editor (Add Job, Edit job) and the stage bar choose
one person: choosing another replaces them; the template's people are listed
first, marked "can do it". An app older than 2.5.0 that sends several
people for a step gets them as its possible doers, and changing an existing
step to several people is refused.

**212 on the test copy (Kevin, before the rehearsal).** After 211:

1. Paste the whole of `sql/212_one_doer.sql` and run it. It ends with one
   row from `lock_anon_functions()`.
2. On its own: `notify pgrst, 'reload schema';`
3. Paste `sql/maintenance/check-one-doer.sql`: six rows, all `ok = true`;
   the last two carry numbers: steps with possible people, and steps that
   still have several people from before 212 (they keep them).
4. Paste `sql/checks/schema_check.sql` and `sql/checks/trigger_check.sql`: no
   rows each.

**213: free steps, taken by the workers themselves** (Kevin, 2026-12-11,
2.5.0 B3). A step with nobody on it is free. Everyone who may do it (its
possible people from 212, else everyone with "Edit jobs") sees it on the
board ("Free steps"), on its job card, on the phone's Home and on the job
page, with their own pay for it ("Printing · 4 teeth · your pay EUR 40.00":
their own rate, else the clinic's, times the units). "Take this step" makes
them its only doer; of two at once the first wins and the second reads
"This step is already taken". They can give it back until they start it;
the owner can always reassign. A new clinic setting in Settings -> Stages &
templates, "Taking steps": at once (the default) or with the owner's OK.
When a step is marked done, the next step, if free, tells who may take it
(the bell only). The final Done step is never offered.

| # | File | What it does | Check (`sql/maintenance/`) |
|---|---|---|---|
| 213 | `213_open_steps.sql` | new columns `clinic_settings.step_take_needs_ok` (read by members) and `job_stage.take_requested_by` / `take_requested_at`; new `free_job_steps`, `take_job_step`, `give_back_job_step`, `answer_step_take`, `set_step_take_needs_ok` and three helpers; a trigger on `job_stage_person` ends a request when someone is put on the step; three notification kinds (`step_free`, `step_take_request`, `step_take_answer`), the bell only; `notify_flow_turn` (159), `pending_notification_emails` and `pending_pushes` (130) redefined. No table, no policy. Starting and marking done are unchanged: a step's doer, else as before. | `check-open-steps.sql` |

**213 on the test copy (Kevin, before the rehearsal).** After 212:

1. Paste the whole of `sql/213_open_steps.sql` and run it. It ends with one
   row from `lock_anon_functions()`.
2. On its own: `notify pgrst, 'reload schema';`
3. Paste `sql/maintenance/check-open-steps.sql`: seven rows, all `ok =
   true`; the last carries a number: steps waiting for the owner's OK (0).
4. Paste `sql/checks/schema_check.sql` and `sql/checks/trigger_check.sql`: no
   rows each.

**214: the move rule and step pay follow the doer** (Kevin, 2026-12-11,
2.5.0 B4). Both already follow a step's doer: only they (or the owner) start
a step and mark it done, and step pay goes to them. A free step has nobody,
so on a job where every step was free anyone could start one and be paid as
its starter without being its doer. From 214, on a job run by its steps,
whoever starts a free step and may take it becomes its doer, as if they had
pressed "Take this step". A job of the older rules (moved by its status) is
not changed.

| # | File | What it does | Check (`sql/maintenance/`) |
|---|---|---|---|
| 214 | `214_start_takes_step.sql` | a trigger on `job_stage` after its start: a free step of a flow job gets its starter as its only doer when they may take it (213). No table, column or policy. | `check-start-takes-step.sql` |

**214 on the test copy (Kevin, before the rehearsal).** After 213:

1. Paste the whole of `sql/214_start_takes_step.sql` and run it. It ends
   with one row from `lock_anon_functions()`.
2. On its own: `notify pgrst, 'reload schema';`
3. Paste `sql/maintenance/check-start-takes-step.sql`: two rows, both `ok =
   true`.
4. Paste `sql/checks/schema_check.sql` and `sql/checks/trigger_check.sql`: no
   rows each.

The step pay cutover (above, `sql/maintenance/dentiks-step-pay-cutover`)
needs no change for 212 to 214: it only reads who a step's people are (its
README).

**Edge Functions on Sunday: no change.** The four of part 5 are as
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
