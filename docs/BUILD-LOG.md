# Build log

One entry per step of the work queue (Kevin, 2026-12-02). Each entry says
what was built, which migrations it added (written, **never applied**), and
what Kevin must test. Questions that would change a locked rule are in
docs/OPEN-QUESTIONS.md.

The baseline before step 0 (`testing` at `425abc2`): 347 test files, 4 119
tests green (`npx vitest run --mode unit`); both typechecks clean
(`npx tsc --noEmit -p tsconfig.node.json`, `-p tsconfig.web.json`).

---

## Step 0: can the release tool build 2.4.1 from `hotfix-2.4.1`?

**Yes, once the branch says 2.4.1. No change to the tool was needed.**

- `hotfix-2.4.1` (local and `origin`) is at `425abc2`: the Devices commit
  `350c40d` plus the two docs-only treatment plan commits.
- `releaseBranchProblem` (scripts/release-lib.mjs), run with the branch's real
  values:
  - **as it is now:** refused, because package.json on the branch says `2.4.0`
    and a hotfix branch is named after the version it releases;
  - **after the version bump to 2.4.1 on that branch:** accepted. The branch
    contains `4b32bf4`, the commit Dentiks's published 2.4.0 was built from
    (releases/dentiks/2.4.0/release.json), and 2.4.1 is above 2.4.0.
- **Kevin, on `hotfix-2.4.1`:**
  1. bump package.json to 2.4.1, add What's new;
  2. commit; the tree must be clean;
  3. run `npm run release -- --clinic dentiks`.
- **Note: the branch carries a migration,** sql/169 (`app_device_seen`).
  CLAUDE.md's hotfix rule says "no migration". The self-serve plan wants
  Devices released to Dentiks (§5.6, build step 1), so this is a deliberate
  exception. The tool does not check for migrations, and the release lists
  `169_app_devices.sql` as its new migration. Dentiks's owner must apply it
  before the Devices page shows anything. Until then the page shows the
  neutral "not available yet".

---

## Step 1: self-serve step 2, the connection from the licence (Part B)

**Built on `testing`. No migration.** Plan: docs/PLAN-SELF-SERVE-ONBOARDING.md
§3, §4.1–§4.2, §4.4 (the web app's side only), §13 row 2; RIGA-GO-LIVE.md
B1, B2. Tests: 352 files, 4 191 tests green; both typechecks clean.

**The licence** (shared/license/token.ts)
- New optional v2 fields: `conn` (`[{url, key}]`, the first is used),
  `slug`, `web`, `channel` (`stable`/`beta`, absent = stable), `seq` (issue
  time in seconds), `locations`. Every `conn` url must also be in `api`.
- This app refuses a licence whose new fields are wrong (a `conn` url not in
  `api`, a secret key, a bad slug or address) as a whole.
- An app of 2.4.0 still accepts a licence with the new fields and keeps its
  `api` restriction (a test runs 2.4.0's parser, copied unchanged).
- The licence keys moved to shared/license/keys.ts, so the web app checks
  against the same two (YubiKey C and D).
- A licence from the clinic's feed: refused when its connection is another
  address than the app's (`other_conn`: a delivered licence never moves an
  app); two of one day are ordered by `seq` in the app.

**The signing tools**
- `make-license.mjs`: `--publishable <key>` (the first `--api` address with
  that key becomes `conn`), `--slug`, `--web`, `--channel`, `--locations`;
  `seq` on every licence; `renew` keeps and can add them; `terminate` keeps
  them. Refused before the key is asked: a secret or service_role key, a
  `conn` url not in `api`, wrong fields.
- `publish-licence.mjs`: also refuses a licence whose connection is not the
  clinic's database (`clinicLicenceProblem`). It still publishes only a
  licence of a later day: 2.4.0 desktops read that feed (docs/OPEN-QUESTIONS.md, 2).

**Where the desktop connects** (lib/testCopy `supabaseTarget`, lib/supabase.ts)
- **A build with its own address** (Dentiks's installer, `.env` for
  `npm run dev`): unchanged. It connects to its address, and the licence
  restricts it through `api` as before. A licence with a `conn` must name the
  same address, else "LICENCE" banner, not connected (the bridge rule, §5.6
  M2). See docs/OPEN-QUESTIONS.md, 1.
- **A build without an address** (main's from now on, the coming shared
  build): connects to the licence's `conn`. Without a valid licence it
  connects nowhere: no request to any Supabase host, and the app opens on
  **"Connect Wivo to your clinic"**.
- **Production is refused in every mode**, from the build or from a licence
  (B1.6). Test mode (`npm run dev:test`) is unchanged.
- A build that checks no licence (no keys) never takes a connection from one.
- The phone address in What's new and the setup list: the build's
  `VITE_PHONE_URL`, else the licence's `web`.

**"Connect Wivo to your clinic"** (components/Connect/ConnectClinic.tsx)
- Open the licence file or paste it; the main process checks the signature;
  the screen shows the clinic's name, database and end date; "Connect to …"
  installs it and reloads; the sign-in follows.
- `.wivolicence` is registered by the installer (package.json and the clinic
  config). Opening one starts Wivo with it filled in (or fills Settings →
  Licence when Wivo is already connected). Nothing is installed without a
  click.
- The owner claim (§6.5, queue step 5) is not built. Its hook:
  `afterConnect()` in lib/connectClinic.ts.
- Screenshots: docs/connect-preview/ (`npm run connect:shots`).

**The web app** (mobile/main.tsx, lib/webConnection.ts)
- It resolves its connection before the app loads: the build's own address
  (Dentiks at wivo.dentiks.lv, the test site: unchanged), else `/connection`
  on its own origin, else the licence kept in the browser, else its own
  "Connect" page (paste or open the licence).
- A licence is checked in the browser (WebCrypto Ed25519, the same two keys).
  At `<slug>.wivodent.com` its `slug` must be the host's first label; on any
  other domain its `web` must be exactly the page's origin.
- The Cloudflare Worker that serves `/connection` is not built (§4.4).

**CI** (.github/workflows/build.yml)
- The "Create .env file" step is removed (B2), and main's build no longer
  ships a `.env` file. config/noBuiltInAddress.test.ts fails if the workflow
  writes any `VITE_SUPABASE_*` value again.
- **Before the next push to `main` that carries this** (a release merge),
  Kevin deletes the GitHub secrets `VITE_SUPABASE_URL` and
  `VITE_SUPABASE_ANON_KEY`, and the same two variables of the Cloudflare
  project `wivo` (RIGA-GO-LIVE.md B2, release step 4). An installer from
  `main` then opens on "Connect Wivo to your clinic".

**Not in this step**
- Build id `wivo`, `UPDATE_SOURCES` and the desktop `beta` channel: the shared
  channel, queue step 4. The licence's `channel` is read and carried; the
  update check stays `stable`, the only channel that exists.
- `VITE_VAPID_PUBLIC_KEY` from the database: queue step 3 (§6.3).
- The scan of the shared build's bundle for an address: the release tool of
  step 4.
- The phone QR code of B1.7: the phone pastes or opens the licence instead.
- A browser without WebCrypto Ed25519 (Chrome on Android before 137, Safari
  before 17) cannot check a licence and says so. Dentiks's phones are not
  affected: their app has its address built in.

**What Kevin tests**
1. **Test mode, as before.** `npm run dev:test`: the TEST COPY frame, sign in,
   open a job. Nothing should look different.
2. **Dentiks's installer, as before** (the check you do for every Dentiks
   release): `npm run dist:clinic -- --clinic dentiks` on a clean tree. On the
   machine with Dentiks's licence it opens on the sign-in, Settings → Licence
   shows the licence as before, no red banner.
3. **The shared path, packaged.** On a machine or Windows user **without**
   an installed Wivo (the installer replaces an installed one and shares its
   licence file):
   1. move `.env` aside, `npm run dist`, install `dist/Wivo-Setup-2.4.0.exe`;
   2. it opens on "Connect Wivo to your clinic";
   3. paste Dentiks's current licence: "does not say which clinic database";
   4. sign one with YubiKey C for the test copy:
      `node scripts/make-license.mjs sign --org <the test copy's organisation id> --name "Wivo test copy" --api https://jhqyvancrzykxhzwnost.supabase.co --publishable <VITE_SUPABASE_ANON_KEY from config/test-copy.env> --modules all --months 1`;
      save the token as `test.wivolicence` and double-click it;
   5. Wivo shows "Wivo test copy" and the test copy's address; "Connect to
      Wivo test copy"; it reloads to the sign-in; sign in with a test copy
      account; Settings → Licence shows the licence;
   6. put `.env` back.
4. **The phone apps, as before**, after `riga` and `wivo-test` have this
   commit: wivo.dentiks.lv and wivo-test.pages.dev open and sign in as today.
   (`/connection` itself is tested when the Worker exists.)
5. **Optional, the web app's connect page:** `npm run mobile:dev` with no
   `VITE_SUPABASE_*` in `.env`: http://localhost:5174 shows "Connect Wivo to
   your clinic"; a pasted licence is refused as "not for this web address"
   (localhost is no clinic's address).

---

## Step 2: self-serve step 3, signed database packages and the first install

**Built on `testing`. Two migrations, written, not applied: sql/170, sql/171.**
Plan: docs/DB-UPDATES-PLAN.md §6 (items 1–6), then
docs/PLAN-SELF-SERVE-ONBOARDING.md §6.0's first install and §6.3's secrets made
inside the project. Tests: 356 files, 4 249 tests green; both
typechecks clean. Nothing deployed, nothing connected to any project.

**Decisions taken as the plan recommends** (DB-UPDATES-PLAN §7, no recorded
decision): 1, adopt for Dentiks's hand-built database; 2, `wivo-update` reads
its list from function secrets (`WIVO_BUILD`, `WIVO_RELEASES_REPO`); 3, Edge
Functions stay a manual deploy (a package with `functions/` is refused); 5, the
desktop waits for its database (it does not install and run read-only).

**Database packages in the release tool** (scripts/release.mjs, release-lib.mjs)
- `npm run release -- --clinic <id>` packs `database.json` when sql/ has a
  migration no listed package has yet (`--database` forces one): every
  `sql/NNN_*.sql` in order (cumulative) and three read-only checks.
- **Only three checks go into a package:** `schema_check.sql`,
  `trigger_check.sql`, `orphan_users.sql`, the ones that find no rows on a
  healthy database. Left out: `production_check.sql` (production only),
  `scheduled_jobs.sql` (a report, always rows) and `sign_in_account.sql` (a
  template). With them, adopt could never pass.
- `transactionSafe` (moved into shared/release, so the tool and `wivo-update`
  run the same function) is run on every migration at build and again at
  sign: refused by name, never stripped, nothing signed.
- `release:sign`: YubiKey C's update key signs the **manifest first** (its own
  PIN round, one touch), because the list names the signed package's exact
  bytes; the package is checked with `wivo-update`'s own `checkPackage`; then
  the list and the release statement as before. The list gets a `versions`
  entry: sha256, exact size, `manual_only`, the migrations it brings, the
  optional `--note`.
- `release:publish` uploads the installer, the package, `updates.json`, then
  `latest.yml`, and reads the package back too.
- Tests (scripts/releaseTool.test.ts): the bytes the key signed are the bytes
  `checkPackage` verifies; a non-transaction-safe migration is refused before
  the key is asked; upload order; a refreshed list keeps the package.

**Adopt** (supabase/functions/_shared/wivoUpdate.ts, sql/170 `adopt_approval`)
- `{ action: 'adopt' }`: the owner, with a code under 5 minutes old, only while
  there is no instance and the ledger is empty.
- The newest listed package (or the one asked for) is fetched and checked as
  for an install; its read-only checks run **first** and must all find
  nothing; then, in one transaction: the instance (stable), claimed for the
  owner's clinic; the list and its keys; **one ledger row per migration with
  the signed manifest's sha256, mode `setup`, nothing run**; the job secret in
  the Vault; the nightly check scheduled; the adoption in
  `wivo_update_install` and the clinic's audit log. Refusals are recorded.
- In the app: Settings → Licence, the database block shows **"Set up database
  updates"** to the owner while the project is not set up (screenshots:
  docs/updates-preview/, `npm run updates:shots`).
- Tests on PGlite with the real migrations and the real checks
  (wivoUpdate.test.ts, new wivoUpdateSetup.test.ts): who may adopt; a drifted
  database is refused with nothing written; adopt records every migration with
  its signed sha256 and runs none; it cannot run twice; **the next package
  installs only the new migration**.

**Where `wivo-update` reads its list** (`sourcesFromEnv`)
- `WIVO_BUILD` + `WIVO_RELEASES_REPO`, through the same `updateSourcesFor` /
  `clinicReleaseSource` as the desktop. Unknown build, a clinic build without
  a repository, or main's repository: no source (tested). The shared channel
  (queue step 4) plugs in by config: a build whose sources shared/release
  knows.

**The desktop waits for its database** (src/main/databaseWait.ts, updater.ts,
components/DatabaseWait.tsx, sql/170 `ledger_has`)
- A staged update whose release names a `schema` stays staged: Settings →
  Updates says "<v> is downloaded and waits for this clinic's database
  update". The window asks `ledger_has(schema)` every 5 minutes and right after
  an install; when the database has it, the main process marks it ready and it
  installs at the next start (or with "Restart and update").
- A database that is not set up for database updates (no instance), or older
  than sql/170, does not make anyone wait: as before.

**The nightly check** (sql/170 `wivo_schedule_update_check`): pg_cron, 03:23
UTC, `{ "action": "check" }` with the job secret (else the Vault's service
key); scheduled only on an instance: by the migration where one exists, else
by adopt or the first install.

**Onboarding's additions** (sql/171, wivoUpdate.ts)
- **The first install** on an empty project: `{ action: 'first_install' }` with
  `Authorization: Bearer <WIVO_SETUP_SECRET>` (at least 32 characters; nothing
  else opens it), only when `public` has no table. Every migration in order,
  then the instance, the ledger, the project's secrets and jobs, in one
  transaction; then the checks. Returns the project's publishable key, never
  a secret. sql/052 and 056 run with a stand-in for the pasted key
  (docs/OPEN-QUESTIONS.md, 4). Tested on an empty PGlite: all migrations, the
  checks find nothing, refused once done.
- **Secrets made inside the project** (`wivo_make_secrets`): the functions
  address, a random job secret (made by the database), and the push key pair
  (made by `wivo-update`), each only where missing, none returned.
- **Functions read the Vault:** `send-notifications` takes the push pair from
  the Vault when it is there (else its function secrets, as Dentiks has them),
  and accepts the job secret as well as the service key. `wivo-update` accepts
  the job secret for `check`.
- **The apps read the public push key** from `vapid_public_key()` (stable),
  and fall back to the built-in `VITE_VAPID_PUBLIC_KEY`.
- **Not in this step** (later queue steps): the owner claim (§6.5), the
  organisation row and audit record of §6.3 step 6, Settings → E-mail (§9),
  OAuth / Connect Supabase, the platform, function bundles in packages.

**Migrations (written, not applied)**
- **sql/170_db_packages.sql:** `adopt_approval()`, `ledger_has(file)` (both
  stable, signed-in users), `wivo_schedule_update_check()` (no app role).
  Check: sql/maintenance/check-db-packages.sql.
- **sql/171_project_secrets.sql:** `wivo_make_secrets`,
  `wivo_first_install_finish` (no app role), `wivo_is_job_secret`,
  `wivo_push_keys` (the service role only), `vapid_public_key()` (stable,
  signed-in users). Check: sql/maintenance/check-project-secrets.sql.
- No new table. Both end with `lock_anon_functions()`. The schema check is
  regenerated. Nothing changes on a project that is not an instance.

**The security review is the gate** (DB-UPDATES-PLAN §5): nothing of this
reaches Dentiks before it. Kevin starts it: `/code-review` at its highest
level over the update path (the files in docs/CLINIC-ROLLOUT.md §6.0), and the
adversarial run on a fresh empty project with made-up data (never the test
copy or Dentiks). Findings fixed and re-tested first.

**What Kevin does, in order** (step by step, in Estonian: docs/CLINIC-ROLLOUT.md §6)
1. **The review** above, including the first install on the fresh project
   (§6.8): set `WIVO_SETUP_SECRET`, one call, **write down how long it took**
   (the Edge Function time limit; a baseline if it doesn't fit), delete the
   secret, call again: refused.
2. **The test copy:** apply 170, then 171, each on its own, `notify pgrst,
   'reload schema';`, then the two maintenance checks (all `ok`) and
   `schema_check.sql` (no rows).
3. **Deploy to the test copy:** `wivo-update` and `send-notifications`
   (`--project-ref jhqyvancrzykxhzwnost --no-verify-jwt --use-api`); secrets
   `WIVO_BUILD=dentiks`, `WIVO_RELEASES_REPO=Wivodent/wivo-dentiks-releases`.
4. **The next Dentiks release** (from `testing`): the build prints the database
   package that brings 170 and 171. Apply 170 and 171 to Dentiks by hand
   before signing (the last time). Sign: the PIN twice, three touches.
   Publish.
5. **Adopt the test copy:** `npm run dev:test`, sign in as its owner, Settings
   → Licence → **Set up database updates**, fresh code. Expect "Database
   updates are set up"; the block then shows the version, Stable, the list,
   and "set up" in the history. Read-only checks: the ledger has as many rows
   as the package has migrations; `wivo-update-check` is scheduled. A worker
   does not see the button.
6. **Dentiks:** deploy the same two functions with
   `--project-ref fwsrnsdrlrlmjfkkkhvp`, the same two secrets; then Dentiks's
   owner presses **Set up database updates**.
7. **The next release with a migration (172 on):** do **not** apply it by
   hand. Publish; the test copy's owner installs "Database update <v>" first
   (Settings, fresh code), then Dentiks's owner. A Dentiks desktop that
   downloaded the release first says it waits for the database update, and
   installs at the first start after Dentiks's owner installed the package.

**Open questions** (docs/OPEN-QUESTIONS.md): 3, read-only checks before an
install; 4, the first install and sql/052, 056; 5, the test copy's migrations
through packages (CLAUDE.md's wording).

---

## Step 3: self-serve step 4, the shared channel (code side)

**Built on `testing`. One migration, written, not applied: sql/172.** Plan:
docs/PLAN-SELF-SERVE-ONBOARDING.md §5.1–§5.5, §8.5, §3.2, §13 row 4, §16,
§17 (decisions 5, 8, 9, 16). The new guide, with what Kevin sets up on
Cloudflare: **docs/UPDATES-CHANNEL.md**. Tests: 360 files, 4 306 tests green;
both typechecks clean. Nothing deployed, nothing set up on Cloudflare, nothing
uploaded, no network in any test.

**Nothing changes for Dentiks.** Only build `wivo` reads the shared channel.
Dentiks's installer (`--clinic dentiks`), its releases repository, its
`licence.json` feed and its `wivo-update` secrets (`WIVO_BUILD=dentiks`,
`WIVO_RELEASES_REPO`) read exactly what they read before (tests in
releaseCheck, licenceFeed, wivoUpdateSetup, release.test say so), and main's
build keeps package.json's GitHub feed. The bridge and the move (M0–M7, §5.6)
are queue step 5: not built.

**Build `wivo` and its sources** (shared/release)
- `SHARED_BUILD = 'wivo'`, `SHARED_SOURCE = 'https://updates.wivodent.com'`;
  `updateSourcesFor('wivo')` is the shared channel. The build id is the
  switch: only the release tool's `--channel` makes it.
- `Channel` gains `beta`. A list or package for one channel is refused on any
  other: a stable desktop refuses a beta list, and the reverse (§16).
- `desktopChannel(build, licence channel)`: the licence's channel for build
  `wivo` only; every other build is `stable`.
- `sharedLicencePath(org)`: `licences/<org>.json`, a UUID only.

**The desktop** (src/main)
- releaseCheck: `feedUrlFor(build, source, channel)`; `LICENCE_SOURCE`; a
  serial floor per channel (`release-floor.json` for stable as before,
  `release-floor-beta.json`).
- updater: the channel is read from the installed licence at every check
  (`pointFeed`), so a new licence moves the shared build between stable and
  beta; the minimum-version check and the signature check use it too.
- licenceFeed: the shared build reads `licences/<org>.json`, the organisation
  being the installed licence's (none installed: it asks for nothing). Same
  rules as before (shared/license/published), with `seq` for two of one day.
- Settings → Database shows "Beta" for a beta database (en, et, ru).

**The release tool** (scripts/release.mjs, release-lib.mjs)
- `--channel stable|beta` instead of `--clinic <id>` (never both). Built from
  `main` or `hotfix-X.Y.Z` (`releaseBranchProblem` with `home: 'main'`; a
  clinic's still from `testing`), kept in `releases/wivo/<v>/`, signed per
  channel into `releases/wivo/<v>/<channel>/`.
- The shared build always packs the database; at sign, the channel's own list
  decides whether a package goes out (always on a channel's first release,
  which a new clinic's first install needs). Manifest and list carry the
  channel.
- **Stable only after beta:** sign onto stable is refused unless the version
  was signed onto beta here and beta's published release is this version or
  later (`promotionProblem`), so a database package never reaches stable first.
- **Publishing to R2** (scripts/r2.mjs): S3 API with Signature V4 (checked
  against AWS's published example), only with all four `WIVO_R2_*` settings
  in the environment, else refused with nothing sent. Only the channel's paths
  may be written; each object gets its cache rule. Order: version files, then
  `updates.json`, then `latest.yml`, on stable `Wivo-Setup.exe` last; each read
  back from updates.wivodent.com. No phone-branch instruction for the shared
  build.
- **The build** (scripts/build-shared.mjs, `npm run dist:shared`,
  scripts/electron-builder.shared.cjs): every clinic value set empty so the
  root `.env` cannot supply it, build id `wivo`, no secret variable passed on;
  then the bundle and the package are scanned (scripts/shared-build.mjs
  `sharedBundleProblems`): no `*.supabase.co` address and no key except the
  Wivo Network's public ones and the test copy's address (lib/testCopy.ts names
  it to refuse it), no secret. Output `dist-wivo/Wivo-Setup-<v>.exe`, feed
  `updates.wivodent.com/stable`. A real `electron-vite build` with this
  environment was scanned here: 141 files, nothing found (not packaged).
- `wivo` is no clinic id (clinics/wivo.json is refused).

**Licences on the shared channel** (make-license.mjs `--publish-shared`,
publish-licence.mjs)
- Refused before the key is asked: no connection, an organisation that is not
  a UUID, production's database, a file key, `--publish` with it.
- Judged with the app's rules against what is published there; ordered by
  `seq` (docs/OPEN-QUESTIONS.md, 2: all readers are new builds); a licence that
  would move installed apps to another database is refused.
- Always written to `releases/wivo/licences/<org>.json`; uploaded and read
  back only with the R2 settings.

**`wivo-update`** (supabase/functions/_shared/wivoUpdate.ts)
- `WIVO_BUILD=wivo` reads the shared channel (`sourcesFromEnv`, no repository
  needed); `WIVO_CHANNEL` may be `beta` (needs sql/172). Function code changes
  only in comments and `channelFromEnv`; redeploying it changes nothing for a
  project with Dentiks's secrets.

**Migration (written, not applied)**
- **sql/172_beta_channel.sql:** `wivo_instance.channel` may be `stable`,
  `beta` or `test`. No new table or function; nothing changes on an existing
  project (a channel is set once). Check: sql/maintenance/check-beta-channel.sql.
  Schema check regenerated. Test: sql/test/betaChannel.test.ts.

**Also fixed:** shared/i18n/noSqlInstructions.test.ts failed on
src/renderer/src/dev/updatesPreview.tsx (a migration file name as a string in
the step-2 preview); the preview builds it from parts now.

**What Kevin does and tests**
1. **Nothing changes now:** `npm run dev:test` and the next Dentiks release
   (`--clinic dentiks`) work as before; Settings → Updates on a Dentiks machine
   still names `github.com/Wivodent/wivo-dentiks-releases`.
2. **Apply sql/172** on the test copy when convenient (on its own, then
   `notify pgrst, 'reload schema';`), then sql/maintenance/check-beta-channel.sql
   (all `ok`) and `schema_check.sql` (no rows). Dentiks gets it with its next
   database package.
3. **Cloudflare, once** (docs/UPDATES-CHANNEL.md §4): bucket `wivo-updates`,
   custom domain `updates.wivodent.com`, r2.dev off, no CORS, no cache rule
   that overrides the origin, an R2 token for that one bucket (Object Read &
   Write) kept only in your password manager. Then the read-only `curl` checks
   of §4.
4. **Decide** docs/OPEN-QUESTIONS.md 6 (main's CI still publishes) and 7 (beta
   for databases) before the first shared release.
5. **M0, when you choose** (docs/UPDATES-CHANNEL.md §5): a fresh demo project
   with `WIVO_BUILD=wivo`, `WIVO_CHANNEL=beta`; `npm run release -- --channel
   beta --first`, sign, publish with the `WIVO_R2_*` settings in the window; a
   licence with `--channel beta --publish-shared`; a test machine installs
   `dist-wivo/Wivo-Setup-<v>.exe`, connects, and updates twice; `updater.log`
   says `build wivo: updates from https://updates.wivodent.com/beta`. Only then
   stable.

**Not in this step (later)**
- The bridge release and Dentiks's move (M0–M7): queue step 5.
- CI publishing nothing (OPEN-QUESTIONS 6), and CLAUDE.md's Branches text.
- Showing the desktop's channel (Stable/Beta) in Settings → Updates.
- The Worker for `<slug>.wivodent.com` and `/connection` (§4.4).
- Moving a clinic's database between channels (it is fixed once).

**Open questions** (docs/OPEN-QUESTIONS.md): 6, the shared build from `main`
while main's CI publishes; 7, the beta channel for databases (sql/172). Item 2
notes that `--publish-shared` orders by `seq`.

---

## Step 4: the owner claim (self-serve §6.5)

**Built on `testing`. One migration, written, not applied: sql/173.** Plan:
docs/PLAN-SELF-SERVE-ONBOARDING.md §6.5, §6.3 step 6 (the organisation row and
its audit record, which step 2 did not build), §6.0, §1, §16, §17 (decision
15: the code lives 14 days). Tests: 366 files, 4 367 tests green; both
typechecks clean. Nothing deployed, nothing connected to any project, no
network in any test.

**Which step this is.** Kevin's queue called this "self-serve step 5". The
plan's §13 step 5 is Dentiks's move (M0–M4, release work Kevin runs; its code
side, the M2 bridge rule, was built in step 1). The owner claim belongs to
§13 step 3's onboarding additions, and was built as the queue's text says.

**The organisation row** (sql/173 `wivo_setup_clinic`; `wivo-update`
`{ action: 'setup_clinic', org, name, code_prefix?, country, language,
claim_sha256 }`)
- Only with the one-time setup secret (`WIVO_SETUP_SECRET`, as the first
  install), only once the first install has made the project an instance with
  no clinic, only while the project has no clinic at all.
- Makes the clinic with the id the provisioning side chose (the licence names
  it) and **no owner** (`created_by` empty, no profile), claims the instance
  for it (`wivo_instance_claim`), stores the claim code's SHA-256 with its
  time, and records the setup in the clinic's own audit log (new action
  `setup`: name, country, language, prefix, until when the code works; never
  the hash).
- A retry for the same organisation answers `already` and changes nothing;
  another organisation is refused.
- **A separate action after `first_install`**, not inside its transaction as
  §6.3 step 6 lists it (the queue allowed either). It keeps the first install
  unchanged and retry-safe on its own; the setup secret guards both.

**The claim** (sql/173, supabase/functions/_shared/ownerClaim.ts)
- `{ action: 'claim_status', org }` before sign-in: `none`, `open` (with when
  it expires), `owned`, `locked` (until) or `expired`. Never the hash.
- `{ action: 'claim', org, email, password, code }` before sign-in. The input
  is checked first (address, password 10–72 bytes, something that can be a
  code: not counted). Then, in one database transaction holding the claim's
  row lock: `wivo_claim_try` decides (`none`, `owned`, `locked`, `expired`,
  `wrong` with tries left, or `match`); only on `match` is the account made
  (Auth's admin API, the project's own service key, `email_confirm` on: the
  clinic has no e-mail connected yet, §9), and `wivo_claim_finish` checks
  everything again and makes it the owner (profile: the clinic, role and
  org_role `owner`), the claim used for good. If the owner cannot be
  recorded, the account is deleted again. Two claims at once: the second
  waits on the lock, then finds the clinic owned.
- **Rules, in the database:** only while the organisation has no owner (any
  owner, also one made another way) and the claim is unused; the code under
  **14 days** old; **three wrong codes in a row lock claiming for an hour**
  (then three new tries); the hashes compared as digests of digests (the time
  taken says nothing about the stored one, as `wivo_is_job_secret`); one use;
  the hash and its time never change, a use is never undone (a guard trigger).
- **Every attempt in the clinic's audit log** (new action `claim`): claimed
  (by the new owner), wrong code (tries left, or locked until), locked,
  expired, owned, failed (the code was right, Auth refused: `email_taken`,
  `weak_password`, `auth`, `error`). No password, no code, no hash, and no
  address typed (an attempt that fails is anyone's). Settings → Audit log
  shows them in words (en, et, ru).
- **Nothing new is callable with the anon key at the database level.** The
  claim table: `org_id`, RLS on, no policy, every privilege revoked from anon,
  authenticated **and service_role**, the second-factor policy
  (`ensure_mfa_policies()`). The six functions: no app role may run them;
  only `wivo-update` over its own database connection. `anon_allowed_functions()`
  is unchanged (docs/OPEN-QUESTIONS.md 8: the plan's text says the claim is
  named there).
- `wivo-update/index.ts` gains a service client (`serviceClientKey`, as
  team-account) used only to create, or remove again, the owner's account.
- **A known limit:** anyone with the licence's organisation id can lock
  claiming for an hour with three wrong codes, again and again. The code
  stays safe (80 bits, three tries an hour); the buyer's way out is the
  lost-code fallback, or waiting.

**The tool for Step 0** (scripts/setup-clinic.mjs, `npm run setup-clinic`)
- `--url https://<ref>.supabase.co --name … --country … --language …
  [--prefix …] [--org <uuid>] [--dry-run]`; the setup secret from
  `WIVO_SETUP_SECRET` or asked for, hidden, never an argument.
- Refuses production, the test copy and every `clinics/*.json` project before
  anything is sent (`refusedRef`).
- Makes the code with Node's crypto RNG (16 characters from 32, no I, O, 0,
  1; `XXXX-XXXX-XXXX-XXXX`), sends **only its hash**, prints the organisation
  id and the code **once** (and on a retry, no new code: the first stands).
- The code's rules are one file, shared/onboarding/claimCode.ts, copied for
  the Edge Functions (`_shared/generated/claimCode.ts`); the tool's own copy
  is checked against it by its test. `provision-clinic` (§13 step 7) will call
  the same setup later.

**The app** (desktop; the web app does not need it)
- "Connect Wivo to your clinic" now marks the licence's organisation before
  the reload (`afterConnect(org)` in lib/connectClinic.ts). The next sign-in
  screen (`SignInOrClaim`, components/Auth/OwnerClaim.tsx, from AuthGuard)
  asks the clinic's own `wivo-update` once: `open`, `locked` or `expired`
  shows **"Create the owner account"** (e-mail, password twice, claim code,
  the clinic's name); `owned` or `none` shows the sign-in and forgets the
  mark; no answer shows the sign-in with "New clinic? Create the owner
  account". Any sign-in clears the mark. Nothing changes for a build with its
  own address (Dentiks) or for anyone who did not just connect.
- On success: signs in with the new account; MfaGate then requires the
  authenticator at once (nobody skips it), and the profile already has its
  clinic, so no first-clinic wizard. If the sign-in fails, the sign-in screen
  opens with the address filled in and "The owner account is ready".
- Errors in plain words: wrong code (with tries left), locked (try again after
  HH:MM), expired (14 days; contact Wivo support), "This clinic already has an
  owner", the address already has an account, no connection. en, et, ru.
- Screenshots: docs/connect-preview/desktop-claim*.png (open, wrong, locked,
  expired, owned, the sign-in after a claim; Light and Contrast),
  `npm run connect:shots`.

**Tests**
- sql/test/ownerClaim.test.ts (PGlite, real migrations): the organisation row
  once, after the first install, no owner, retry harmless, audit record;
  three wrong codes lock for an hour and the right code waits; open at 13
  days 23 hours, expired at 14 days; owner set once, a second claim refused
  and recorded; a member of another clinic cannot be made owner; the guard;
  no audit entry holds the code, the hash or an address; anon, a signed-in
  owner and service_role run nothing and read nothing; ASCII only.
- supabase/functions/_shared/ownerClaim.test.ts: through
  `handleUpdateRequest` on PGlite with a made-up Auth: setup only with the
  secret; input refused before the database and not counted; the lockout;
  Auth's refusals keep the claim open and are recorded; an owner that cannot
  be recorded leaves no account; one use; expired; nothing to claim.
- shared/onboarding/claimCode.test.ts, scripts/setupClinic.test.ts (no
  network: a made-up fetch), src/renderer/src/lib/ownerClaim.test.ts,
  components/Auth/OwnerClaim.test.tsx (the screen's states rendered),
  auditSearch and connectClinic tests extended; securityAdvisor lists the new
  locked-shut table. The generic RLS leak test covers the new table.

**Migration (written, not applied)**
- **sql/173_owner_claim.sql:** `wivo_owner_claim` (org_id, RLS, no app
  privilege, `ensure_mfa_policies()`), its guard, `wivo_setup_clinic`,
  `wivo_claim_status` (stable), `wivo_claim_try`, `wivo_claim_finish`,
  `wivo_claim_failed`, `wivo_claim_audit`, `wivo_claim_hash_matches`;
  `audit_log_action_valid` redefined with the full list plus `setup` and
  `claim`. Ends with `lock_anon_functions()`. Nothing changes on a project
  without a claim (Dentiks, the test copy). Check:
  sql/maintenance/check-owner-claim.sql. Schema and trigger checks
  regenerated.

**What Kevin does and tests**
1. **Nothing changes now:** `npm run dev:test` signs in as before (the test
   copy has no claim; nothing is asked unless a licence was just connected
   through "Connect Wivo to your clinic").
2. **Apply sql/173** on the test copy when convenient (on its own, then
   `notify pgrst, 'reload schema';`), then sql/maintenance/check-owner-claim.sql
   (all `ok`) and `schema_check.sql` (no rows). Dentiks gets it with its next
   database package.
3. **The real test, on a fresh demo project** (never the test copy, never a
   clinic: it creates a clinic and an account), as the first-install
   rehearsal of step 2 (docs/CLINIC-ROLLOUT.md §6.8):
   1. deploy `wivo-update` (`--project-ref <demo ref> --no-verify-jwt
      --use-api`), set `WIVO_SETUP_SECRET`, run the first install;
   2. `npm run setup-clinic -- --url https://<demo ref>.supabase.co --name
      "Wivo demo" --country EE --language et` (the secret asked hidden): note
      the organisation id and the code;
   3. run it again with `--org <that id>`: "already set up", no new code;
   4. delete `WIVO_SETUP_SECRET`;
   5. sign a licence for the demo project with `--org <that id>`; on a machine
      with the shared build (or main's build without `.env`): connect with it;
      Wivo shows "Create the owner account";
   6. a wrong code three times: "tries left 2", "1", then locked until a time
      an hour away; the right code is refused while locked;
   7. after the hour, the right code with a new address and password: Wivo
      signs in and asks for the authenticator at once; after it, the app
      opens with the clinic and its name;
   8. on another Windows user, connect the same licence: it opens on the
      sign-in, not on the claim (the clinic has its owner). "This clinic
      already has an owner" shows only to a claim screen that was already
      open when someone else claimed (or the code was used another way);
   9. Settings → Audit log: the setup, the wrong codes, the lock, the claim
      and the refusal, none showing a code or an address.
4. **Decide** docs/OPEN-QUESTIONS.md 8 (the plan's wording about
   `anon_allowed_functions()`) and 9 (the lost-code fallback makes a second
   organisation).

**Not in this step (later)**
- The platform's worker making the code and putting it in the welcome e-mail
  and status page (§7, step 10), and `provision-clinic` (step 7), which will
  call the same setup.
- The setup record of §6.4 step 6 (access granted, revoked, checked) beyond
  the `setup` entry written here.
- The web app's claim screen (owner set-up is on the desktop).
- Settings → E-mail (§9): until then the owner's address is not verified by
  e-mail.

**Open questions** (docs/OPEN-QUESTIONS.md): 8, the claim before sign-in with
no anon database function; 9, the lost-code fallback.

---

## Step 7 (done early, plan only): docs/PLAN-LOCATIONS.md

Written while step 1 was being built, because it touches no code (commit
`43b572f`).

- **What:** one organisation with many locations, for a 70-clinic chain that
  is one company. It covers:
  - the `locations` and `profile_locations` tables;
  - `location_id` on the tables where work happens (`jobs` also gets a
    production location for a central lab);
  - shared patients, with two visibility models;
  - permissions per location (`worker_permissions.location_id`,
    `has_perm_at`, `my_locations`, the location manager);
  - head office reporting, with no clinical rankings;
  - licence and billing per self-serve §12.3;
  - moving today's clinics with no visible change, and old builds;
  - nine build steps (L1–L9) and the risks.
- **Migrations:** none (plan only).
- **Kevin:** answer §12's eight questions. The first is for the lawyer, before
  a chain is sold.
