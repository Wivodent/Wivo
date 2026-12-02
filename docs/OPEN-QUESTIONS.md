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
