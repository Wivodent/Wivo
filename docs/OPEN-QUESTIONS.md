# Open questions

Questions from the work queue (docs/BUILD-LOG.md) that touch a locked or
approved decision. Each has its context and the conservative default that was
built until Kevin answers. Nothing here was changed in CLAUDE.md, docs/VISION.md,
wivo-2.0-spec.md or an approved plan.

---

1. **A build with its own address: when does RIGA-GO-LIVE.md B1.1 apply?**
   (step 1, part B)
   - **Context.** B1.1 (approved 2026-11-19) says a packaged build ignores
     `VITE_SUPABASE_*` even if something baked them in. Dentiks's installer is
     built with its address in (`npm run dist:clinic -- --clinic dentiks`),
     and Dentiks's installed licence has `api` and `org` but no connection. If
     B1.1 applied to it, Dentiks's next release would open on "Connect Wivo to
     your clinic" on every machine. docs/PLAN-SELF-SERVE-ONBOARDING.md §5.6 M2
     (2026-12-02) plans the bridge release instead: "takes its connection from
     the licence, refusing if it differs from the baked one".
   - **Built (conservative default).** A build with its own address keeps
     using it, and its licence restricts it through `api` as before. A licence
     that names a connection must name the same address, or the app refuses to
     connect (`licence-conn`, the M2 rule). Only a build without an address
     (main's, once CI writes none; the shared build) takes the licence's
     connection, and connects nowhere without one.
   - **To decide.** Whether B1.1 is read as "a build without an address of its
     own" until Dentiks has moved (M7), which is what is built, or whether the
     bridge release should already ignore the built-in address once Dentiks's
     M1 licence (with `conn`) is installed everywhere.

2. **Two licences on one day for Dentiks's desktops of 2.4.0** (step 1)
   - **Context.** Plan §8.4 says: "desktops with this plan's code take a
     licence with the same `iat` and a higher `seq`. Older desktops keep the
     day rule and take it the next day." The second sentence does not hold: a
     2.4.0 desktop compares the published licence's `iat` with its own, and a
     licence issued today is never "a later day" than one issued today, so it
     is never taken, not even tomorrow, until a licence of a later day is
     published.
   - **Built (conservative default).** The app accepts the same day with a
     higher `seq`. `make-license.mjs --publish --clinic <id>` keeps refusing a
     second licence of the same day (`not_newer`), because the per-clinic feed
     is read by 2.4.0 desktops. Pasting in Settings → Licence stays the way to
     fix a licence on the same day.
   - **To decide.** Whether the shared channel's publisher (`--publish-shared`,
     build step 4) may use `seq` from the start (its readers are all new
     builds), which is what the plan intends; and whether §8.4's sentence about
     older desktops should be corrected.
   - **Step 3 (the shared channel) built the plan's intent:** `make-license.mjs
     … --publish-shared` orders two licences of one day by `seq`, because only
     shared builds (`wivo`) read `licences/<org>.json`. The per-clinic feed
     (`--publish --clinic`) still keeps the day rule.

3. **Read-only checks before an install** (step 2, database packages)
   - **Context.** docs/DB-UPDATES-PLAN.md §4 says: "Before each install: the
     read-only checks also run first, and the install is refused if they
     already return rows." A package's `schema_check.sql` describes the schema
     *after* its migrations, so on the database before the install it always
     finds the new objects missing: every install would be refused.
   - **Built (conservative default).** The checks run first, as a gate, only
     where the database must already be exactly what the package builds: the
     one-time adopt (nothing written unless they find nothing). On an install
     they run after the migrations, and their row counts are recorded and
     shown, as before.
   - **To decide.** Whether an install should also run a pre-check, which would
     need each package to carry the previous version's schema check (or a
     check generated for "before this package").

4. **The first install and sql/052, 056** (step 2, onboarding §6.3)
   - **Context.** sql/052 and sql/056 refuse to run until a person pastes a
     service key into them (`<SERVICE_ROLE_KEY>`), and 052 points the invoice
     job at Wivo's old production project. A first install by `wivo-update` has
     no key to paste and must never be given one. Migrations are never edited
     (CLAUDE.md).
   - **Built (conservative default).** The files are not changed. For exactly
     those two files, and only that literal, `wivo-update` runs them with a
     stand-in that passes their check and is no key
     (`eyJ.wivo-first-install.no-key`, wivoUpdate.ts `firstInstallText`), as
     scripts/fresh-schema.mjs and the test harness already do; the ledger keeps
     the signed files' sha256. `wivo_first_install_finish()` (sql/171) then
     removes the stand-in from the Vault and the production-pointing invoice
     job. A test fails if any other migration contains the placeholder.
   - **To decide.** Whether this is acceptable for the first install, or
     whether new clinics should start from a baseline (docs/MIGRATIONS.md §1)
     that has neither file, which the time limit may require anyway (measure in
     docs/CLINIC-ROLLOUT.md §6.8).

5. **The test copy's migrations through packages** (step 2)
   - **Context.** CLAUDE.md: "Kevin applies every migration himself in the
     Supabase SQL Editor, in order, on the test copy." The work queue asks to
     adopt the test copy first and install the first database package there,
     before Dentiks. After the test copy adopts, its migrations would arrive
     through Settings → Updates (Kevin, as the test copy's owner), not the SQL
     Editor.
   - **Built (conservative default).** Nothing in CLAUDE.md changed. The steps
     (docs/CLINIC-ROLLOUT.md §6) still have Kevin apply 170 and 171 by hand on
     the test copy; adopting it and installing later packages there is the
     rehearsal the queue asks for, done by Kevin.
   - **To decide.** Whether CLAUDE.md's sentence should say "through a signed
     package installed by Kevin in Settings → Updates, once the test copy has
     adopted" (Kevin applies it), and whether the test copy should stay on
     Dentiks's list (`WIVO_BUILD=dentiks`) or get a test channel of its own.

6. **The shared build is released from `main`, while main's CI still publishes**
   (step 3, the shared channel)
   - **Context.** Plan §5.4 (decided 2026-12-02): the release tool builds the
     shared build from `main` (with `testing` merged and the version bump the
     last commit), and §13 row 4 lists "CI publishes nothing" in the same step.
     Today `.github/workflows/build.yml` still builds `main` and publishes an
     unsigned installer to `Wivodent/Wivo` on every push with a new version
     (CLAUDE.md, Branches: "A push to `main` with a new version in package.json
     publishes the desktop update to every machine"). So the first shared
     release's version bump on `main` would also publish main's own installer.
   - **Built (conservative default).** Nothing in CI or CLAUDE.md changed. The
     release tool's `--channel` accepts only `main` or a hotfix branch, as the
     plan says, and publishes nothing by itself without the R2 settings. Main's
     builds still read package.json's GitHub feed (build `main`), so they never
     read the shared channel, and the shared build never reads GitHub.
   - **To decide.** When CI stops publishing (decision 12, RIGA-GO-LIVE.md B2):
     before the first `--channel beta` release (M0), which is what the plan's
     order implies, or later; and CLAUDE.md's Branches sentence about a version
     bump on `main` then changes (Kevin applies it).

7. **The beta channel for a clinic's database needed a migration (sql/172)**
   (step 3, the shared channel)
   - **Context.** Plan §13 row 4 says the shared channel needs no migration.
     But §5.1 and §5.3 put database packages on `beta` too ("a database package
     never reaches stable before beta has installed it"), and decision 9 keeps
     `beta` for "the desktop channel (and its database packages)". A clinic's
     database follows one channel, fixed in `wivo_instance.channel`, whose
     check (sql/119) allows only `stable` and `test`. Without a change, a
     project set up with `WIVO_CHANNEL=beta` would fail at adopt or the first
     install, and a beta desktop would wait for a database update its database
     could never get.
   - **Built (conservative default).** sql/172 (written, not applied) widens
     the check to `stable`, `beta`, `test` and nothing else; no other change,
     and nothing changes on any existing project (a channel is set once, when
     the instance is made). `wivo-update` accepts `WIVO_CHANNEL=beta`.
     Without sql/172 applied, nothing is different from before.
   - **To decide.** Whether beta clinics' databases should follow beta (what is
     built, and what M0 needs for its demo project), or whether beta should be
     for desktops only, with every database on stable; then sql/172 is simply
     never applied anywhere, and beta desktops must only get releases whose
     `schema` stable already has.

8. **The claim is callable before sign-in, but no database function is**
   (step 4, the owner claim)
   - **Context.** Plan §6.5 step 3 says `wivo-update`'s `claim` action is
     "anon-callable for this alone, so `anon_allowed_functions()` names it
     with the reason", and §16 lists "`claim` named in
     `anon_allowed_functions()`". `anon_allowed_functions()` (sql/101) is about
     database functions the anon key may run. The queue's text for this step
     preferred keeping every claim function off the anon key.
   - **Built (conservative default).** Nothing new is callable with the anon
     key, or by any app role, at the database level: the six functions of
     sql/173 run only over `wivo-update`'s own database connection, and the
     claim table has RLS on with every privilege revoked (service_role
     included). The only door before sign-in is the Edge Function itself
     (gateway JWT check already off for `wivo-update`), which checks the input,
     hashes the code, and lets the database decide. `anon_allowed_functions()`
     is unchanged, and sql/test/anonFunctions.test.ts still lists only
     `pre_request()` and `require_mfa_for_api()`.
   - **To decide.** Whether §6.5 step 3 and §16 should be reworded to "the
     `claim` action of `wivo-update` is reachable before sign-in; no database
     function is", which is what is built.

9. **The lost-code fallback makes a second organisation** (step 4, the owner
   claim)
   - **Context.** §6.5 step 5: with a lost or expired code, the buyer adds
     the owner in their own dashboard (*Authentication* → *Users* → *Add
     user*), "then the app's existing first-clinic flow attaches them to the
     organisation". The existing first-clinic flow (ClinicSetupWizard) does
     not attach anyone to an organisation: it **creates a new one**. On a
     provisioned project that would be a second organisation, with another id
     than the one the licence names, while the provisioned one stays ownerless
     (its claim then answers "owned" only for an owner of that organisation).
   - **Built (conservative default).** Nothing: the fallback stays
     documentation, as the queue says. sql/173 counts any owner of the
     provisioned organisation as "owned", so a fallback that does attach the
     owner closes the claim too (tested).
   - **To decide.** One of: (a) the first-clinic flow, on a project whose
     instance names an ownerless organisation, offers to become that
     organisation's owner instead of making a new one (a new database
     function for a signed-in user with no clinic; it needs its own security
     review: anyone the buyer adds in the dashboard first would win); (b) the
     fallback stays "a new organisation", and Wivo signs a new licence naming
     its id; (c) a lost code means
     a new claim code set through a signed database update (no Wivo access,
     but a package per clinic). (b) works today without code.

10. **`treatment_plans` needs `patients` in a licence** (step 5.1, treatment
    plans release 1)
    - **Context.** docs/PLAN-TREATMENT-PLAN.md 5.8 makes `treatment_plans` a
      new paid module and says nothing about what it depends on. Every entry
      point is on the patient card (8.1), which the `patients` module opens;
      a licence with `treatment_plans` and without `patients` would sell a
      module with no way in.
    - **Built (conservative default).** `MODULE_REQUIRES.treatment_plans =
      ['patients']` (shared/license/token.ts, and `REQUIRES` in
      scripts/make-license.mjs): the issuing tool refuses such a set, as it
      refuses `ratings` without `jobs`. The app reads licences as before: a
      licence that names it anyway is not refused by any build.
    - **To decide.** Keep it, or drop the dependency (a later web view of
      plans outside the patient card would be the reason).

11. **"Back to doctor view" needs the app lock, and Wivo has none** (step
    5.2, treatment plans release 2)
    - **Context.** docs/PLAN-TREATMENT-PLAN.md 8.3 and Q7 (decided: default):
      leaving the patient's full-screen options view "needs the app lock (or a
      long press plus the PIN), so a patient holding the screen can't wander
      into the app". Wivo has no app lock and no PIN: nothing locks the
      desktop app today, and no PIN is stored anywhere.
    - **Built (conservative default).** A long press (1.5 s, mouse, finger or
      keyboard) on "Back to doctor view", then a code from the signed-in
      person's authenticator app (the existing FreshCodeDialog, sql/120's
      fresh code; nothing new is stored). Escape and the app's shortcuts do
      nothing while the view is open. A project without the second factor has
      no code to ask, and then the long press alone leaves (the database
      refuses plans to such a session anyway, sql/098). If the code cannot be
      checked (no connection), the view stays until the app is restarted.
    - **To decide.** Keep the authenticator code, or build a real app lock
      (a short PIN per person, set in Settings, or locking the whole app after
      a time) and use it here.
    - **Decided (Kevin, 2026-12-04, treatment plan test feedback A1).** A
      4-digit PIN per person, set in Settings -> Security (sql/192), or the
      account password instead. Built: "Hand the tablet to the patient" is
      the locked kiosk mode, left by "Doctor" and the PIN (see 41 for whose).

12. **Two tables about a patient are not in the access copy** (step 5.2, the
    new patient-tables guard)
    - **Context.** docs/PLAN-TREATMENT-PLAN.md 10 asks for a guard: every
      table with a `patient_id` (or reaching a patient through a plan) is
      read by "Export for the patient" or on a written exempt list with the
      reason. Built (sql/test/patientTablesInCopy.test.ts), it finds two the
      copy has never read: `patient_teeth` (the tooth chart's hand marks:
      missing, implant ..., with a note) and `payment_plans` (the clinic's
      own instalment plan; its invoices and payments are in the copy).
      `profiles.patient_id` is the patient login's link, not a record.
    - **Built (conservative default).** All three are on the exempt list with
      their reasons; the copy's content outside the plans is as Kevin decided
      it on 2026-12-01.
    - **To decide.** Whether the copy gains "Teeth marked on the chart" (each
      tooth's mark and its note) and the instalment plan as such (total,
      count, status). Both are the patient's data under Art. 15; the tooth
      marks are health data. Adding them is a small change in
      patientExportData.ts and moves them from the exempt list to the read
      list.

13. **The deposit invoice's words and VAT, before release 3 ships** (step
    5.3, treatment plans release 3)
    - **Context.** docs/PLAN-TREATMENT-PLAN.md Q6 (decided: default): the
      deposit invoice says "Deposit (advance payment)", "with the clinic's
      usual VAT treatment; the accountant checks the wording before release
      3". A plan's amounts are what the patient pays; an invoice line is net
      and the invoice adds its VAT.
    - **Built (conservative default).** sql/178: the deposit invoice is issued
      on accepting, one line "Deposit (advance payment), treatment plan v2"
      (et "Ettemaks (deposiit), raviplaan v2", lv "Depozīts (avansa
      maksājums), ārstēšanas plāns v2"), in the clinic's invoice language
      (Settings → Invoices, else its country's), the clinic's VAT exactly as
      automatic invoicing takes it (`kmVaba` with its note, else `kmMaar`).
      With VAT on top, the line's net is worked back so the invoice comes to
      the deposit (500 € with 21 %: 413.22 + 86.78). The same for the
      instalment invoices and "Invoice this visit" ("Less deposit (invoice no.
      N)" as a negative line). A clinic that is VAT exempt (the usual case for
      treatment) sees the amounts as they are.
    - **To decide (the accountant).** The wording in et, lv and en; whether
      an advance payment invoice for exempt treatment needs anything more
      (e.g. "advance payment" as a document type, or no VAT line at all);
      whether a clinic that charges VAT on treatment should have the plan's
      prices read as net instead.

14. **A new version's booked visits: kept, rebooked or listed** (step 5.3)
    - **Context.** §9.3: on accepting a new version, "the old version's
      booked visits that are not in the new one are listed for the user to
      cancel or keep. Nothing is cancelled silently." The plan does not say
      what happens to a visit that IS in the new version but at another time.
    - **Built (conservative default).** "New version" copies the visits with
      their bookings. On accepting it, a visit whose booking still exists
      (booked, not cancelled) at the same time keeps it; any other visit is
      booked anew. The old version's bookings the new one no longer uses (a
      removed visit, or one moved to another time) are listed after
      accepting, with "Cancel these visits" (Edit visits) or "Keep them";
      nothing in the calendar is moved or cancelled by itself.
    - **To decide.** Whether a visit moved in the new version should move its
      booking instead (one booking changed, nothing to list), which changes a
      calendar entry without the receptionist seeing it happen.

15. **"Invoice this visit" makes a draft, and "Make jobs" waits for release
    4** (step 5.3)
    - **Context.** §9.2: the invoices for each visit "are offered on the
      visit, the way a job's invoice is offered today". §8.4's "Make jobs" at
      the scan visit is release 4 (§12 step 9).
    - **Built (conservative default).** On an accepted plan, each visit's row
      of the schedule has "Invoice this visit" for Edit payments
      (sql/178 `invoice_plan_payment`): a DRAFT invoice to the patient (no
      number until it is issued, as every new invoice since sql/149), the
      plan's amount and, where the deposit was taken off, "Less deposit
      (invoice no. N)" as a negative line. Reception checks and issues it in
      Invoices. It is offered on the plan's Visits & payment screen, not yet
      on the visit in the calendar. `link_plan_job` is in sql/177 and tested;
      nothing calls it until release 4.
    - **To decide.** Whether the visit's invoice should be issued at once
      (numbered) and offered from the calendar's visit too.

16. **"Make jobs" is on the plan's visit, not yet on the calendar's** (step
    5.4)
    - **Context.** §8.4: "At the scan visit (once accepted), the visit's
      panel in the plan, and the visit in the calendar, offer Make jobs."
    - **Built (conservative default).** "Make jobs" is on the accepted plan's
      Visits & payment screen, on each visit where lab work starts (a scan,
      or a step the next one waits for the lab after) and has no job yet.
      The calendar's visit does not offer it: the calendar would have to
      find the plan from its booked visit (`treatment_plan_visits.visit_id`),
      read the patient price list and the plan's rows, and open the plan's
      screens from the calendar, for someone with both Edit jobs and
      treatment_plans.write. Nothing in the calendar changed.
    - **To decide.** Whether the calendar's visit should get "Make jobs" (or
      only "Open the treatment plan", which then offers it).

17. **Joining jobs of different makers is refused** (step 5.4)
    - **Context.** Q11: "One job per item, joined for connected teeth with
      the same maker; the doctor can split or join them."
    - **Built (conservative default).** The doctor splits any job into one
      per item and joins any jobs of ONE maker (in-house, or the same
      partner). Joining in-house work with a partner's, or two partners', is
      refused with "Only work of one maker can be one job": a job is shared
      with one partner or none (`share_job`), and a joined job would send the
      in-house work to the partner too.
    - **To decide.** Whether a mixed job should be allowed (shared with the
      partner for its stages only).

18. **Add Job's own draft opens before a plan's job** (step 5.4)
    - **Context.** Add Job keeps one unfinished job on this computer (its
      draft). "New job on 21" already leaves another patient's draft as it
      was. A plan's job brings a whole case.
    - **Built (conservative default).** A plan's job replaces only a blank
      draft, and resumes its own draft (the same group of the same visit)
      as it was. Any other unfinished job opens first, as it was, with
      "Start over" (which then gives the plan's job); "Make jobs" says so
      before it opens Add Job. A job made from that other draft is not
      linked to the plan.
    - **To decide.** Whether a plan's jobs should keep drafts of their own,
      apart from Add Job's one draft.

19. **Who else needs the allergies: assistants and secretaries lose them**
    (step 6a, health notes for doctors only)
    - **Context.** docs/PLAN-PATIENT-CARD.md item 1: "Health notes, for
      doctors only". docs/PERMISSIONS.md's deliberate choices (Kevin,
      2026-11-04) said `patients.read` covers the medical card; sql/179
      changes that for the six health notes only (contacts, history and the
      tooth chart stay on `patients.read`).
    - **Built (conservative default).** `patients.health` for owners, admins,
      every `org_role = 'doctor'` and every member whose grants are exactly
      the doctor preset; nobody else. An assistant or secretary with
      `patients.read` no longer sees the allergies. The owner can grant
      "Health notes" in Team to anyone, and
      sql/maintenance/check-patient-health-access.sql lists everyone who
      loses them before 179 is applied.
    - **To decide.** Whether assistants (`org_role = 'assistant'`), who may
      prepare the patient for a visit, should get `patients.health` by
      default too, or a narrower right (allergies only).

20. **Material and shade preferences are behind `patients.health` too**
    (step 6a)
    - **Context.** The six columns moved together: treatment notes,
      allergies, material preferences (`eelistused`), shade preferences
      (`varvi_eelistus`), occlusion, TMJ; the code has labelled all six GDPR
      Art. 9 since sql/001 and 003. A technician with `patients.read` used to
      read the patient's shade and material preferences on the card.
    - **Built (conservative default).** All six need `patients.health`. A
      job's own shade, material and notes are unchanged (the job, not the
      card), so the work itself still carries what the lab needs.
    - **To decide.** Whether material and shade preferences are working
      data for the lab rather than health notes, and should go back to
      `patients.read` (a later migration moving the two fields back to
      `patients`, or into a table of their own).

21. **An item added in Edit job is not put into the job's flow** (priority:
    Edit job on the case editor)
    - **Context.** A flow job's steps name their items (job_stage
      `work_item_ids`, sql/159). Add Job builds each item's steps from the
      template; Edit job never writes the flow (Kevin: "the flow is never
      dropped or rebuilt by an edit that doesn't touch the flow").
    - **Built (conservative default).** A new item is saved with no steps,
      and Edit job says so ("give it steps with Edit flow on the job
      page"). A removed item's steps stay until Edit flow changes them.
    - **To decide.** Whether saving Edit job should add the template's
      steps for a new item (and drop a removed item's undone steps) by
      itself.

22. **The job's own glaze and texture have no column** (priority: Edit job)
    - **Context.** Add Job writes the job-level glaze and texture into the
      description (composeKirjeldus); only the stump shade is a column
      (`kondivarv`).
    - **Built (conservative default).** In Edit job, More changes the job's
      stump shade; glaze and texture are an item's own ("Same for all
      items" off), stored on the item. The description keeps what Add Job
      wrote.
    - **To decide.** Whether glaze and texture should become job columns (a
      migration), so Edit job can change them for the whole job.

23. **Items made before "Same for all items" keep their differences**
    (priority: Edit job)
    - **Context.** Since 2026-11-30 an edit of shade, material, method or
      machine reaches every item of the same kind that shares it. Jobs made
      before had no such rule: two crowns, e.max and zirconia.
    - **Built (conservative default).** When Edit job opens a job, a shared
      field whose value differs between items is each item's own
      (`ownWhereDifferent`); items that agree keep sharing, as Add Job made
      them. Existing items also keep their work type when their material
      changes.
    - **To decide.** Nothing, unless Kevin wants Add Job's rule for old jobs
      too.

24. **Marketing consent stays on `patients`, apart from the new consent
    history** (step 6b)
    - **Context.** sql/180 adds `patient_consents`, an append-only history
      for data processing, SMS reminders and recording consultations. The
      marketing consent is `patients.turundusnousolek` with
      `nousoleku_aeg` (sql/053): every build up to 2.4.0 reads and writes it
      there, and the marketing export reads it.
    - **Built (conservative default).** Marketing stays where it is and the
      Consent block shows it beside the three new ones ("changed with Edit,
      above"). Its changes are in the audit log (old -> new), but it has no
      history rows of its own and no "how" (paper, verbally ...).
    - **To decide.** Whether marketing should move into `patient_consents`
      too (a later migration: the history as the truth, the old columns kept
      in step by a trigger until every machine runs the new build,
      docs/MIN-VERSION.md).

25. **Who recorded a consent is not in the patient's access copy** (step 6b)
    - **Context.** Kevin's decision 5 (2026-12-01): the access copy holds
      everything on the card that is about the patient; who in the clinic did
      the work stays out. sql/180 keeps, for each consent entry, who recorded
      it and their name then (so the clinic can prove it).
    - **Built (conservative default).** The copy lists each entry's day, the
      consent, given or withdrawn, how, and when it was recorded, but not who
      recorded it (as for "Last checked", step 6a).
    - **To decide.** With the lawyer, whether the patient's copy should name
      the person who recorded each consent.

26. **Anticoagulants and smoking are behind `patients.health`** (step 6b)
    - **Context.** The board puts anticoagulants and smoker under Health
      notes, for doctors only (GDPR Art. 9). sql/181 put them in
      `patient_health`, so only `patients.health` reads them (owners, admins,
      doctors). An assistant preparing a patient for surgery may need to know
      about blood thinners.
    - **Built (conservative default).** Health data: `patients.health` only,
      like allergies (OPEN-QUESTIONS 19 asks the same for assistants).
    - **To decide.** Together with 19: whether assistants get
      `patients.health`, or a narrower right that shows allergies and
      anticoagulants only.

27. **A patient's X-rays and OPGs are read with `patients.read`** (step 6c)
    - **Context.** sql/183 adds files of the patient, not of a job (an OPG,
      an X-ray, a photo, a signed consent). An X-ray is health data (GDPR
      Art. 9). The step asked for `patients.read` to see them, as a job's
      X-ray is seen with `jobs.read` today; the health notes need
      `patients.health` since sql/179.
    - **Built (as asked).** `patients.read` lists and downloads them (each
      download audited), `patients.write` adds and deletes them.
    - **To decide.** Whether the patient's own files (or only some kinds:
      X-ray, OPG) should need `patients.health` instead, as the notes do
      (together with 19 and 26). It would be a policy change in a new
      migration; the files themselves would not move.

28. **A deleted patient's own files are kept** (step 6c)
    - **Context.** The step asked for "the same retention as job files". A
      job's files are never deleted for real (sql/072, 089): a deleted file is
      marked, a deleted job stays in the bin, and a patient's deletion sets
      `jobs.patient_id` to null and keeps the job and its files.
    - **Built (conservative default).** The same for `patient_files`: Delete
      marks a file; deleting the patient sets `patient_id` to null and keeps
      the row and the stored file, shown to nobody (no screen, no download).
      Only the clinic's own deletion (organisation exit) removes the rows.
    - **To decide.** With the lawyer: how long a deleted patient's files (and
      a deleted file) are kept, and who may erase them for good on a
      patient's request (Art. 17) against the medical records' retention
      rules. Wivo has no purge for any file yet.

29. **The time slider knows a hand mark only from its last change** (step 6c)
    - **Context.** The time slider (Mouth & history) draws the mouth as it
      was on a day from the jobs, the tooth history entries (sql/184) and the
      hand marks. `patient_teeth` keeps one row per tooth with `updated_at`,
      not a history.
    - **Built (conservative default).** A hand mark is drawn from the day it
      was last set; on an earlier day the tooth shows what the jobs and the
      history entries say. A job finished with no done date counts as
      finished from the day it came in. The tooth history entries are the
      dated record (and the patient's copy lists them, never who wrote them,
      as 25).
    - **To decide.** Whether hand marks should also be written as dated
      tooth history entries (so the slider knows when a tooth was marked
      missing), and whether the copy should name who wrote an entry.

30. **Per-person step times are shown to owners and admins only, and the
    duty to inform staff is not settled** (step 8)
    - **Context.** docs/PLAN-STATS.md's decision 2 asks whether a member sees
      their own durations or only owners and admins; docs/ROADMAP-2.5.md ST1
      leaves "who sees the per-person figures" to Kevin, and names the duty to
      inform staff (the figures measure people) as a question for the lawyer.
    - **Built (conservative default).** `step_durations` and `waiting_steps`
      (sql/185) give who did a step, its people and which job only to owners
      and organisation admins; anyone else with View statistics gets the
      lab's numbers with those left out (By step, By kind of work; no By
      person), and a member sees no numbers of their own. Reports says "Times
      per person are shown to owners and admins only".
    - **To decide.** Whether members should see their own numbers (the plan's
      option), and, with the lawyer, what the clinic must tell its staff
      before the per-person view is used (a notice in Team, a line in the
      staff agreement). In a small lab a step done by one person only is
      readable by step too; the plan accepts that.

31. **The ready-date estimate is shown to owners and admins only** (step 8)
    - **Context.** docs/PLAN-STATS.md's decision 3: the estimate for everyone
      on the job, or only owners and admins at first.
    - **Built (conservative default).** `ready_estimates` /
      `job_ready_estimate` (sql/186) refuse everyone but owners and
      organisation admins; the job page line and the board's amber warning
      are shown only to them. Never to a client or a partner (no view,
      notice or e-mail carries it).
    - **To decide.** Whether technicians and the secretary should see it
      (the function would let them through with a new migration).

32. **Start stays optional before Mark done** (step 8)
    - **Context.** docs/PLAN-STATS.md's decision 5: making Start required
      gives better work times (one more click per step).
    - **Built (conservative default).** Nothing changed in the flow: Start
      stays optional. A step without a Start has no work time; Reports says
      how many steps had a Start, and the estimate falls back to the lab's
      lead time for a step nobody starts (and says so on the job page).
    - **To decide.** Whether to require Start (a change to
      `mark_job_node_done`, every build's step bar, and the phone).

33. **A bar with one item is priced by its framework type, not by the
    option's per-type price** (shared framework, docs/PLAN-FRAMEWORK.md §16.1)
    - **Context.** Today a metal bar can be 400 € on an All-on-4 and 600 € on
      an All-on-6 (`valikuHinnad`, the option's price per work type). A bar
      made as its own item is priced by its framework type: one price, or a
      price per unit of its span with tiers.
    - **Built (default).** A one-item bar is a bar like any other
      (`makeBar` allows it; `quoteJob` prices it from its type only). The
      option's per-type price is not read for a bar.
    - **To decide.** Whether a one-item bar should keep the option's price
      for the item's work type instead.
    - **Decided (Kevin, 2026-12-04).** The bar's price is set per work type
      in the price list: its framework type's price, as built. The option's
      per-type price is not read for a bar. **No migration.**

34. **A bar's units with a gap are the items' teeth** (shared framework,
    §16.2)
    - **Context.** Items on 15–14 and 12–11, nothing on 13.
    - **Built (default).** The bar's teeth (`hambad`) are the union of its
      items' teeth (`spanOf`: 4 units), and a per-tooth price counts those;
      the map's line is drawn from the first tooth to the last (15–11).
      Changing it is one function (`spanOf` in shared/case/framework.ts).
    - **To decide.** 4 units (the items' teeth) or 5 (first to last tooth).
    - **Decided (Kevin, 2026-12-04).** The clinic chooses how each framework
      type is priced (Settings -> Prices, the type's "Framework" block,
      "Priced"): per bar (the default), per unit of its span, or per implant
      that carries it. Per unit of the span still counts the items' teeth
      (`spanOf`, 4 units in the example; not changed). Per implant counts the
      distinct implants of the bar's items, tiers by that count; a bar with
      no implant marked has no price (quoted by hand). Stored as
      `hinnaTyyp: 'hammas'` plus `raamYhik: 'implant'`, so an older build
      prices it per unit of the span, never as free. **Needs migration 195**
      (sql/195_order_bar_implant.sql) for Network orders: the clinic's
      estimate and its catalogue (`framework_unit`); the app's own quotes
      need none. The treatment plan's frameworks already had the three units
      (test feedback C1).

35. **A bar already made: no "Only correct the record" answer** (shared
    framework, §16.3)
    - **Context.** Kevin named "revision or new bar" when a done bar's items
      change. A person who only ticked the wrong item may want to correct the
      record without a remake.
    - **Built (default).** Planned for step 5 (Edit job on an existing job):
      [Remake the bar] and [Make a new bar] only. Not built in steps 1–4: Add
      Job and Edit job change the bar freely; the done-steps warning comes
      with step 5.
    - **To decide.** Whether to add "Only correct the record" for owners and
      admins.

36. **Where the bar sits on the ladder** (shared framework, §16.4)
    - **Context.** Releases A and B have no migration; release C (Network
      orders version 4, sql/191) has one.
    - **Built (default).** Steps 1–4 of release A on `testing` (the model, the
      price list and quote, the case editor, the steps), no migration, no
      version bump. Release C is not started.
    - **To decide.** Releases A and B in 2.4.x; release C with them, or later
      when a Network client asks for it.

37. **A framework type without its own steps takes the job's template up to
    its first making step** (shared framework, §16.5)
    - **Context.** A bar's own steps come first, then merge into its items'
      later steps. A framework type may have no step template of its own.
    - **Built (default).** `barOwnSteps` (shared/workflow/frameworkFlow.ts)
      takes the type's template without the final step; with none, the job's
      template up to and including its first milling or printing step; with
      none of those, the first step only. Settings does not require a
      template.
    - **To decide.** Keep the fallback, or require a template for every
      framework type.

38. **The minimum version is not raised for bars** (shared framework, §16.6)
    - **Context.** An older build reads a bar as an ordinary item and keeps
      its `framework` key, but can change a tooth under it or delete one of
      its items (docs/PLAN-FRAMEWORK.md §9.3).
    - **Built (default).** No database guard and no minimum raised; the new
      build never repairs a stored bar on its own (`settleFrameworks` runs
      only on an edit, never on the case a job opens with). [Fix the bar] in
      Edit job comes with step 5. Kevin can raise a clinic's minimum with the
      release tool (docs/RELEASE.md §6a) when it starts using bars.
    - **To decide.** Raise the minimum to the bar release, or leave it with
      [Fix the bar].

39. **A treatment plan's item carries no bar** (shared framework, §16.7)
    - **Context.** A plan's items (sql/175) are priced from the clinic's
      patient price list; the lab's bar line never reaches the patient's
      plan.
    - **Built (default).** Nothing changed in treatment plans. The lab adds
      the bar in Add Job when the jobs are made from a plan.
    - **To decide.** Whether a plan's item should carry a bar later.

40. **An "Only with option Metal bar" pay rule moves to the bar, paid once**
    (shared framework, §16.8)
    - **Context.** Option pay rules (`worker_rates.option_key`) match per
      item, so a bar on two items paid twice when each item carried the
      option.
    - **Built (default).** Planned for step 6 (lib/earnings.ts): the rule
      matches a bar whose type stands for that option (`raamValik`), once,
      for the bar's teeth; the items no longer carry the option. Not built in
      steps 1–4; per-type rules already pay the bar once as one item of its
      type.
    - **To decide.** Whether a bar is paid only by the framework type's own
      rates, with option rules kept for old jobs only.
    - **Decided (Kevin, 2026-12-04).** The rule moves to the bar and is paid
      once, not per item: what lib/earnings.ts does (`barChoice`, §7.5).
      **No migration.**

41. **The kiosk is left with the PIN of whoever's session it is**
    (treatment plan test feedback A1, sql/192)
    - **Context.** Each person sets their own PIN. The tablet is signed in
      as one person: the doctor who handed it over, or a shared clinic
      account.
    - **Built (default).** `check_my_pin` checks the signed-in person's PIN
      only: the person whose session it is unlocks it, or enters their
      account password. Five wrong PINs lock it for 5 minutes. A person
      without a PIN is asked to set one before handing the tablet over.
    - **To decide.** Whether another member of the clinic (an assistant
      collecting the tablet) may unlock it with their own PIN. That needs a
      new function that checks a PIN against the clinic's members and a
      second answer for "whose PIN was it" in the audit log.
    - **Decided (Kevin, 2026-12-04).** Any member of the clinic who may write
      treatment plans (`treatment_plans.write`) unlocks the kiosk with their
      own PIN. Every unlock goes in the audit log with that person's name.
      Built in sql/196 (`check_clinic_pin`, docs/BUILD-LOG.md).

42. **Visit fees in treatment plans** (treatment plan test feedback D2,
    held)
    - **Context.** Kevin asked whether the builder, the split or the
      schedule add a visit fee.
    - **Answer.** No. A plan's price is its items (and the options' discount);
      the split into visits and the payment schedule only divide it. The
      only visit fee in Wivo is online booking's `broneering.visiiditasu`
      (paid through Montonio, sql/061), and plans never read it.
    - **To decide.** Whether a plan's visit should carry a fee of its own
      (e.g. a consultation fee on visit 1). Not built; it would be an item
      kind of its own and would change the plan's totals.
    - **Decided (Kevin, 2026-12-04).** "Visit fees included" means:
      (a) if the patient paid an online booking fee (Montonio) for visit 1
      of this service, that amount is credited against the plan's first
      payment; (b) if the plan also has a separate visit or consultation
      service for the same visits, the builder warns "Already included in
      <service>". Built: (a) in sql/198, (b) as a warning on the item in the builder and on the visits board (shared/plan/visitFees.ts; docs/BUILD-LOG.md).

43. **A partner's usual lab wait from its own profile** (treatment plan test
    feedback E2)
    - **Context.** The hint next to a visit that waits for a partner's lab
      is the median of this clinic's own jobs with that partner
      (shared/plan/labTurnaround.ts), and needs 3 of them.
    - **Built (default).** Only the clinic's own data; nothing leaves its
      database. No hint for a partner it has sent fewer than 3 jobs.
    - **To decide.** Later (Wivo Network, 5.0): a partner could publish its
      usual turnaround in its Network profile, used when the clinic has too
      few jobs of its own. Not before the Network profile exists.
    - **Decided (Kevin, 2026-12-04).** Later, as written: the clinic's own
      jobs only until the Network profile exists. Nothing changes now.

44. **The patient price list's new service editor: five defaults**
    (treatment plan test feedback B, A6)
    - **Context.** Settings -> Patient price list -> a service is edited in
      one editor now (Settings/ServiceEditor.tsx), the website calculator's
      own editor removed.
    - **Built (defaults).**
      1. Visit 1 is always the visit online booking books (`broneeritavSamm`
         is set to 0 when the service is saved).
      2. The visit type per kind of visit has no screen any more:
         `planVisitTypes` stays as stored and is still read; each visit now
         names its own type (sql/193).
      3. A missing name is flagged in every language (en, et, ru, lv), not
         only the clinic's own.
      4. Volume tiers and add-ons still turn on the website calculator.
      5. A wait in hours counts as 0 days for the website and for older
         builds.
    - **To decide.** Each of the five; 3 is the likeliest to change (only
      the languages the clinic shows its patients).
    - **Decided (Kevin, 2026-12-04).** 1, 2, 4 and 5 as built. 3 changed: a
      missing name is flagged only in the clinic's own patient languages:
      its own language and the ones ticked in Settings -> Patient price list
      -> Treatment plan defaults -> "Your patients' languages"
      (`planPatientLangs` in `clinic_settings.pricing`, no migration; empty:
      the clinic's own language only).

