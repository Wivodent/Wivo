# Rehearsal: Dentiks's 2.5 upgrade on a fresh 169 database

For Kevin. Do this **before** the evening on Dentiks (docs/RELEASE-2.5-DENTIKS.md).
It runs the same upgrade, the same way, on a database that is where Dentiks is
today (sql/169) but holds **only made-up data**.

Why not a copy of Dentiks: a restore of Dentiks's backup into another project
puts a clinic's patients in a project the clinic did not authorise, and Wivo
never holds a clinic's data (CLAUDE.md). Why not the test copy: it is at 205
already, and it holds real data. So: a new, empty project, the schema to 169,
the fake clinic, then 170 to 205.

Takes about an hour and a half. Everything below is in a project you make and
delete; nothing touches Dentiks, production or the test copy (the scripts
refuse their keys and addresses).

---

## Step 1. The rehearsal that runs by itself (2 minutes)

```powershell
npx vitest run --mode unit sql/test/upgradeFrom169.test.ts
```

It builds a database to 169 in PGlite, fills it with the fake clinic and
health notes in the old columns, then runs 170 to 205 one file at a time and,
after each, the read-only check that migration names. Passing means: every
migration ran on data, every check said ok, 179 moved the notes, and the
schema and trigger checks find nothing. It is part of `npm test`.

What it cannot show: Supabase itself (pg_cron, the Vault, Storage, the SQL
Editor's own behaviour, timing, the Edge Functions). That is steps 2 to 9.

## Step 2. A new project

Dashboard → **New project**, in your own organisation:

| Field | Value |
|---|---|
| Name | `wivo-rehearsal-169` |
| Region | the same as Dentiks's (Dashboard of Dentiks → Settings → General) |
| Database password | generate, keep it in the password manager |

Write down its **Project ref**. Then, in Dentiks's dashboard (read only),
Settings → Infrastructure: note the **Postgres version**. If the new project's
is newer, note it here; the rehearsal is still useful, but a difference that
only one version shows would not be caught.

## Step 3. The schema up to 169

The same as docs/DEMO-SETUP.md step 2, with `--upto 169`:

```powershell
node scripts/fresh-schema.mjs --upto 169 > fresh-169.sql
```

It asks for the **new project's** service-role key (hidden) and refuses
production's, the test copy's and every clinic's. The first line of the file
must say `000_jobs.sql … 169_app_devices.sql (170 files)`.

```powershell
& "C:\Program Files\PostgreSQL\18\bin\psql.exe" "postgresql://postgres.<REF>@<SESSION_POOLER_HOST>:5432/postgres" -W -v ON_ERROR_STOP=1 -f fresh-169.sql
Remove-Item fresh-169.sql
```

(The file holds the key: delete it.) Ends with `NOTIFY` and no `ERROR`.

Do **not** run `sql/checks/schema_check.sql` now: it describes 205, so at 169
it lists everything 170 to 205 adds. It is run at the end (step 7).

## Step 4. The fake clinic, and what Dentiks has that it lacks

```powershell
node scripts/seed-fake-clinic.mjs
```

(docs/TEST-PROJECT.md step 3: it refuses every real project by its id, and
the SQL refuses any database with a real clinic or user. Ends with clinic 1,
people 6, patients 30, jobs 40.)

Then, in the rehearsal project's SQL Editor, the things a 169 database of a
working clinic has and a fresh one does not:

```sql
-- Health notes in the old columns, for 179 to move (made-up words only).
update public.patients set allergiad = 'Penicillin (fake)', ravikaart = 'Fake treatment note',
       varvi_eelistus = 'A2 (fake)'
 where id in (select id from public.patients order by id limit 8);
```

Check the scheduled jobs are the rehearsal project's own, never another
project's: paste `sql/checks/scheduled_jobs.sql` and run it. Every job must
name this project (fresh-schema already removed sql/052's production job).

## Step 4b. The 169 checks, then the dump (release doc 2d, 2f)

Exactly as on Dentiks, with the rehearsal project's ref and its database
password:

1. The three 169 checks (release doc 2f: `git show 3127eb2:...` into a
   folder outside the repository): **no rows each** on this fresh 169.
   A row here is not drift but a difference between the checks and a
   fresh 169: note it, it would show on Dentiks too.
2. The dump (release doc 2d, "Making it"), into that folder. **Write down how
   long each `supabase db dump` took** and the files' sizes (the fake clinic
   is small; Dentiks's will take longer).

## Step 5. Before 179: who loses the health notes

Paste `sql/maintenance/check-patient-health-access.sql` and run it. With the
fake clinic, **Sammy Samplewell (reception, `assistant`) says LOSES**: reads
patients, is no doctor. That is the row Gary's team will see for their own
reception (release doc, step 2). Nothing to change here; just see that the
check reads as the release doc says.

## Step 6. Exactly the Dentiks runbook, timed

Open docs/RELEASE-2.5-DENTIKS.md, part "Migrations", and do every step of it
on the rehearsal project, the way Kevin chose for the evening:

- **All at once (4a):** the psql command there, with this project's ref;
  write down the total time. Then every check and the three schema checks.
  (To try both ways: do 4a, then Step 10's restore, then 4b.)
- **One file at a time (4b):** in the SQL Editor (not psql), exactly as on
  Dentiks:

1. Each file on its own, in order, 170 to 205: open the file, copy it whole,
   paste, Run.
2. After each: `notify pgrst, 'reload schema';` as a separate query.
3. Then that file's check (the table names it); every row `ok = true`.
4. **Write down how long each file took** (the Editor shows it). 179 is the
   one that rewrites every patient row (it moves the health notes and checks
   the copy field by field); Dentiks has many more patients than the fake
   clinic's 30, so every time here is a floor.

Note anything that differs from the runbook: a check that is not all ok, an
error, a step that is unclear. Fix the runbook before Dentiks, never the
migration (a fix is a new file).

## Step 7. At the end: the whole schema

- `sql/checks/schema_check.sql`: **no rows**.
- `sql/checks/trigger_check.sql`: no rows.
- `sql/checks/orphan_users.sql`: no rows.
- `select jobname, schedule from cron.job order by 1;` must list
  `wivo-step-due-reminders` (`4,19,34,49 * * * *`, sql/190) beside the jobs
  the project already had, and **no** `wivo-update-check` (sql/170 schedules
  it only for a database set up for database updates, which 2.5 does not do).

## Step 8. The Edge Functions

The same commands as the release doc's part "Edge Functions", with the
rehearsal project's ref instead of Dentiks's. Each ends with `Deployed
Functions on project <REF>`. (`send-notifications` needs the project's own
secrets to send anything; deploying it is what is rehearsed here.)

## Step 9. The app against it

`config/test-fake.env` with the rehearsal project's URL and **anon** key
(docs/TEST-PROJECT.md step 4), then:

```powershell
npm run dev:fake
```

Sign in as `owner@fake.wivodent.com` and go through the release doc's test
list for Gary's team. The treatment plan shows only when the licence in use
has the `treatment_plans` module (planAccess.ts): if a patient card has no
Treatment plan, that is the licence: on Dentiks the module stays off in
2.5.0 (release doc 2e), so the plan part of the test list is tried here
with a licence that has it, for the demo later. Two windows (`npm run dev:fake:2` as
`desk@fake.wivodent.com`) show the health-notes change from the reception's
side: the card says the notes are for doctors.

The second screen (QR code) needs the phone app on this computer's network:
`npm run mobile:test` (config/screenOrigin.ts), as on the test copy.

## Step 10. The restore from the dump (not optional)

The release doc's 2d, "The restore, in place", on this project at 205, with
the dump from step 4b:

- it ends with the three 169 checks **empty inside the transaction**, then
  `commit`; the project is at 169 again (`select count(*) from
  pg_tables where schemaname = 'public' and tablename = 'patient_health'` is 0);
- **write down how long it took**;
- sign in with the app (step 9's `npm run dev:fake`): the fake clinic is
  there, with its health notes in the old columns;
- then 170–205 again, as in step 6: the evening's way works after a restore.

If anything stops it (an `ERROR`, for example `drop schema public cascade`
refused because some object in `public` is not the `postgres` role's, or a
check with rows): `rollback`, keep the output, and the release doc's restore
is fixed before Dentiks's evening. A restore that has not worked here is not
used on Dentiks.

Optional, on a paid plan: Database → Backups, restore the newest backup and
see how long the project is down. That is the last resort's number.

## Then

- Write the times from step 6 and anything unexpected into the release doc
  (part "Timing").
- Delete the project (Settings → General → Delete project). It holds only
  made-up data; nothing to keep.
