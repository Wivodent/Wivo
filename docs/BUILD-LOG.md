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

## Step 5.1: treatment plans, release 1: the builder

**Built on `testing`. Two migrations, written, not applied: sql/174 and
sql/175.** Plan: docs/PLAN-TREATMENT-PLAN.md §12 steps 1–4 (with Kevin's
decisions of 2026-12-02, §15). Tests: 372 files, 4 436 tests green; both
typechecks clean. Nothing deployed, nothing connected to any project.

**Renumbered.** The plan's sql/170–173 are now 174–177 (self-serve took
170–173): docs/PLAN-TREATMENT-PLAN.md and docs/ROADMAP-2.5.md (block C rows)
say so.

**1. The arithmetic** (`shared/plan/`, pure, no imports outside `shared/`)
- `itemTotal`, `optionTotals` (the package discount once, on the option's
  total; a fixed amount or a percentage; never below zero), `unitPriceFor`
  (material → calculator with its tiers → plan price → none: never guessed),
  `qtyFor`, `offeredInPlans` (the clinic's `jarjekord`, nothing else).
- `splitIntoVisits` / `estimateOption` (§6.2–6.3): calendar arithmetic over the
  clinic's own steps; working days less the closed days; scans together; the
  longest visit. No steps at all: one visit.
- `paymentSchedule` (§6.4): per visit (pro rata discount, cents on the last,
  the deposit off the first payment above zero and carried on), all at once
  (on top of the package discount), the clinic's own instalments.
- `planSettingsOf` (§5.6, `clinic_settings.pricing`, each key with its
  default), `forbiddenWords` (§14, en/et/ru/lv), `nameIn`, `missingNames`.
- Fixtures 1–4 from the boards: 3 120 / −156 / 2 964; the four visits
  (surgery + extraction; all scans; bridge + crown 17 fits; the e.max fit);
  678 / 0 / 988 / 798 after the 500 deposit; 2 875.08 all at once; 12 ×
  205.33; a 1 500 deposit carried to visit 3. A test reads the module for
  built-in steps, waits, prices, materials and stray numbers.

**2. The plan layer on the mouth map**
- `CaseChart` / `MouthMap` / `SquareChart` take an optional `plan`
  (`PlanLayer`: the view, the planned items, each tooth's mark): Today / Plan
  on top (planned teeth dashed in their colour, an extraction a red cross, a
  planned implant a dashed ring, a filling a dot) / Only plan (the plan drawn
  as the case). Screen readers hear "planned" / "planned extraction".
- **Existing maps unchanged:** mapUnchanged.test.tsx hashes the whole markup
  of the mouth map and the square chart (28/32, mirrored, read only), the
  hashes taken BEFORE the layer existed; "Today" draws byte for byte the map
  without a plan.
- `mouthMapSvg()` (lib/mouthMapSvg.ts): one static SVG string from the map's
  layout for the PDF (JavaScript off there): outlines, colours, the plan's
  marks, the FDI numbers; no picture, script or link; the title escaped.

**3. sql/174, the module, the permissions, the price list's plan part**
- `patient_price_list()`: stable, security definer, the second factor; the
  caller's own clinic only; `treatment_plans.read` holders get the list
  without `sisemine`, owners and admins with it; plus the clinic's closed
  days (only those of `broneering`) for the estimate. The answer is
  `{services, closed}` (see deviations).
- Default grants (§5.8): both keys to every worker with `org_role` doctor or
  exactly the doctor preset; read to exactly the secretary preset (jobs.read,
  network.orders); a permission already set stays as it is.
  sql/maintenance/check-patient-price-list.sql lists who has them, by name.
- The app: `treatment_plans` in `MODULE_KEYS` (and make-license's list),
  needing `patients` (docs/OPEN-QUESTIONS.md 10); `treatment_plans.read` /
  `.write` in `PERMISSION_KEYS`, `PERMISSION_MODULE`, `ADMIN_PERMISSIONS`; the
  doctor preset gets both, the secretary read, the technician nothing; Team's
  labels; Settings → Licence's module name; docs/PERMISSIONS.md. A licence
  naming the module is read by older builds as before (an unknown name is
  dropped: tested).
- Settings → Patient price list: per service a **Treatment plans** part
  (offered in the builder; price per tooth / bridge unit / jaw / mouth /
  once; the map mark; Add Job's kind and the work type; the price per unit;
  the patient's words in en, et, ru, lv; materials with the patient price per
  unit, in-house or a partner (active partnerships only), lab days, extra
  days, shade asked, archived); each step's kind, "waits for the lab" and
  "paid at this visit"; a warning when a plan price is outside the website's
  range; **Treatment plan settings** (the starting and the largest package
  discount, the longest visit, scans together). Nothing is offered until the
  owner turns it on: a new clinic's list has no plan part.
- The allowlist test: `toPublicCatalogue` with a fully filled plan part
  returns exactly what it returned without it, and none of its values.

**4. sql/175 and the builder**
- Tables `treatment_plans`, `treatment_plan_options`, `treatment_plan_items`,
  `treatment_plan_snapshots` as §5.2–5.4 and 5.7 (`org_id`, RLS by
  `has_perm_or_admin`, `ensure_mfa_policies`, nothing for anon; snapshots
  read only). Guards: the patient, doctor, previous version and chosen option
  are the clinic's own; an item takes its option's plan and clinic, an option
  its plan's; at most four options; at most one "Doctor recommends" (partial
  unique index); the language defaults to the clinic's; the app may not set
  the status, the acceptance, the validity or the version (only the
  functions, marking their own write); a draft is deleted, a presented plan
  is not; **the freeze** after accepting (only the links, and accepted →
  replaced / cancelled); a snapshot is never changed or deleted except with
  its patient; its SHA-256 is computed in the database. Plans go with the
  patient (cascade).
- `present_treatment_plan(plan, shown)` (for release 2): the `presented`
  snapshot (no partner, lab note, lab days or override marker), the status,
  valid until today + `planValidDays` (kept while valid), the audit entry
  `plan_present` with the hash, version, option count and language only.
- Audit actions `plan_present`, `plan_version`, `plan_cancel`, `plan_accept`
  (the constraint redefined with the full list; Settings → Audit log names
  them). sql/maintenance/check-treatment-plans.sql.
- **The builder** (components/TreatmentPlan/PlanBuilder.tsx), over the patient
  card: the patient, the doctor, the date, the title, the patient's language,
  Save draft; on the left the clinic's treatments in its order, nothing
  picked; the map with Today / Plan on top / Only plan and its legend; on the
  right options A–D (+ Option B copies the current one; removing relabels),
  the doctor's title, sub-line and "… recommends this option" (off), the
  items with price, material, "In-house" / "Partner: Dentiks · +4 days", the
  shade or "Decide later", "Price changed"; the item card (material with its
  price per unit and who makes it, an ended partnership "Partner not
  connected" and not choosable; the shade or "Decide later"; "Change price";
  the note for the lab); the live total with the package discount (capped by
  the clinic's maximum) and "≈ 4 visits · about 4 months · ready earliest …";
  the footer line, always. Leaving with unsaved changes asks; a database
  without the migrations says "not available yet".
- Entry points: "Treatment plan" in the patient card's header (write) and the
  **Treatment plans** panel on Details & visits (each plan's version, status,
  option totals, the chosen one, the deposit; marked sensitive). Both need
  the module, the clinical side and the permission (`planAccess`).
- Screenshots: docs/plan-preview/ (`npm run plan:shots`, `npm run
  plan:preview`): the builder in Light and Contrast, an open item, Only plan,
  Today, option B, a new plan, a laptop and a narrow window; the panel; the
  price list's plan part.

**Tests:** shared/plan/plan.test.ts; shared/portal/publicQuote.test.ts (the
allowlist); sql/test/patientPriceList.test.ts and treatmentPlans.test.ts
(PGlite: the reader, the grants on a database before 174, leak tests for each
table and actor (another clinic, no permission, read only, a patient login,
password only, anon), the guards, presenting, the freeze, the cascade, both
read-only checks); rlsTenantIsolation, requireMfa, anonFunctions and
securityAdvisor cover the new tables; mapUnchanged.test.tsx;
TreatmentPlan/planDraft.test.ts and treatmentPlanScreens.test.tsx (the
board's Plan A in the builder shows 3120 € / −156 € / 2964 €, the rail's
order, the map layer, `mouthMapSvg`, the gate, and §14's wording test over
every plan key in en, et, ru).

**Deviations from the plan**
- `patient_price_list()` returns `{services, closed}`: the estimate needs the
  clinic's closed days, which a doctor cannot read otherwise (`broneering` is
  owner-only). Nothing else of `broneering` is given.
- "Next · compare options" and "Show to patient" are not on the builder yet:
  they open release 2's screens, and a button that does nothing was left out.
- A draft is not kept locally while editing (§8.2): Save draft writes the
  rows; leaving with unsaved changes asks, and a restart waits.
- A bridge's pontics are set in Add Job when the job is made (release 4); the
  item's case item carries the kind, teeth, material and shade.
- `XXXX-XXXX-XXXX-XXXX` (the claim code's placeholder from step 4) is added to
  noHardcodedText's not-language list: that guard already failed on `testing`.

**Kevin, to test** (apply sql/174, then sql/175, each on its own in the SQL
Editor on the test copy, then `notify pgrst, 'reload schema';`; run both
read-only checks)
1. check-patient-price-list.sql and check-treatment-plans.sql: all ok; the
   doctors and secretaries listed are the ones you expect.
2. Settings → Patient price list: enter the board's five treatments (Crown:
   Zirconia 320 / Metal-ceramic 240 in-house; e.max layered 420, partner
   Dentiks, 5 + 4 days; Implant 1 150 with Surgery 60 min "paid at this
   visit" and Scan after 90 days; Bridge: Zirconia 240 per unit; Extraction
   90), with their steps (scan, then a fit that "waits for the lab"). The
   website preview is unchanged.
3. A patient → "Treatment plan": build the board's Plan A (extraction 47,
   implant 36, bridge 35–37 zirconia, e.max 21 22 A2, crown 17 zirconia
   "Decide later"), package discount 5 %: **3 120 / −156 / 2 964**, "≈ 4
   visits". Save draft, close, open it again from Details & visits →
   Treatment plans.
4. + Option B (a copy): change it, set "recommends" on B, then on A (one at a
   time); remove B.
5. As a secretary (read): the panel and the plan open read only. As a
   technician: no panel and no button. With the module off in the licence:
   no panel and no button for anyone.
6. Settings → Audit log is unchanged until release 2 presents a plan.

---

## Step 5.2: treatment plans, release 2: options for the patient, the PDF, the access copy

**Built on `testing`. One migration, written, not applied: sql/176.** Plan:
docs/PLAN-TREATMENT-PLAN.md §12 steps 5–6 (§8.3, §8.6, §10, §14). Tests: 376
files, 4 478 tests green; both typechecks clean. Nothing deployed, nothing
connected to any project.

**Renumbered.** Release 2 needed a migration (below), so it took 176; release
3's are now 177 (visits and payment) and 178 (accept): docs/PLAN-TREATMENT-PLAN.md
(status, §5.5, §9, §11, §12) and docs/ROADMAP-2.5.md (T4, 2.4.8, 2.4.9) say so.

**1. The patient's words** (`shared/plan/patientText.ts`, `patientView.ts`)
- The patient dictionary in en, et, ru **and lv** (decision 4): the heading,
  the greeting, "Option A", "Dr. Kask recommends", total, "incl. package
  discount", "or 12 × 205,33 €, from the clinic, no interest", "Choose option
  A", the deposit sentence, "Prices valid until …", VAT, the jaws, the map's
  right/left and legend, the PDF's header words. Money and dates as each
  language writes them (`planMoney`, `planDate`). No `t()`.
- `patientOptions()`: the options in the doctor's order; the lines from the
  clinic's own patient words in the plan's language (the word copied onto the
  item, else the price list's current one, else the clinic's `nimi`) plus the
  teeth or the jaw and the material; the doctor's title or "Option A"; the
  totals (a changed price counts, never marked); the monthly amount only with
  the clinic's own instalments, the figure the schedule uses after the
  deposit; "{doctor} recommends" only where the doctor set it, with the name.
  Its output has no field for a partner, a lab note, lab days or an
  override, so none can reach the patient. `missingPatientNames()` (the
  "No Latvian name for: …" list), `vatOf()`, `shownForSnapshot()` (what
  was shown, for the snapshot).

**2. The options view** (`components/TreatmentPlan/PlanOptions.tsx`)
- The builder gains **"Show to patient"** (header) and **"Next · compare
  options"** (under the total). Both save the draft first; a plan with no
  item says so.
- "Next · compare options": the doctor's look at what the patient will see,
  in the plan's language, with the language choice, **Make PDF** and **Show to
  patient**. Nothing is presented from here.
- "Show to patient": the whole screen (the window goes full screen), the plan's
  language, the options side by side, each with its own live map (today's
  mouth with the plan on top; even "Right"/"Left" in the plan's language),
  the lines, the total, the monthly amount if on, "Dr. Kask recommends",
  **Choose option …** (marks `chosen_option_id`), the deposit sentence and
  the validity; a language switch (English, Eesti, Русский, Latviešu) that
  changes the plan's language and presents it again in it. No partner, no lab
  note, no "Price changed", no navigation: Escape and the app's shortcuts do
  nothing. **Leaving:** "Back to doctor view" held 1.5 s, then a code from the
  doctor's authenticator app (OPEN-QUESTIONS 11: Wivo has no app lock).
- **Settings → Patient price list → Treatment plan settings** gains the
  deposit (default 500 €), how many days presented prices hold (default 30)
  and the clinic's own instalments in months (empty: off), in
  `clinic_settings.pricing` as §5.6 planned.
- Before presenting (screen or PDF), a name missing in the plan's language
  is listed ("Names missing in Latviešu … Crown, Zirconia"); the clinic's
  own name is shown only after "Show the clinic's names".
- Presenting calls `present_treatment_plan` (sql/175) with what was shown:
  the `presented` snapshot, the status, the prices' validity, `plan_present`.

**3. The PDF** (`components/TreatmentPlan/planPdf.ts`)
- From "Compare options" → Make PDF: `recordExport('treatment_plan_pdf', 1,
  { options, language })` **first**, then `present_treatment_plan` (the
  snapshot and `plan_present`), then the file (`wivo:html-to-pdf`, JS off;
  in a browser the HTML). Either failing: no file (`makePlanPdf`).
- The page: the clinic, "Treatment plan", the plan's title, the patient, the
  date, the doctor, the version; each option with its static map
  (`mouthMapSvg`), lines, total, discount, monthly amount, "recommends";
  the map legend; the doctor's note; the deposit sentence; "Prices valid
  until …" (the date the database set); VAT. In the plan's language. Never a
  partner, lab price, cost, lab note or override marker; a map that is not
  ours (script, link, picture) is left out.
- Settings → Audit log names it "PDF: Treatment plan".

**4. The access copy** ("Export for the patient", §10)
- `ExportRecords.plans`: the patient's plans by `patient_id`, their options,
  items (fetched **without** `partner_org`, `made_by`, `lab_note`,
  `lab_days`, `extra_days`, `case_item`), snapshots (date and hash only)
  and, once release 3 makes them, visits and payment schedule; the doctor by
  name. `ownRecords` keeps only her plans and only the allowed fields,
  whatever is passed.
- The section replaces "Treatment plans: None.": each plan with its title,
  version and status (**drafts marked "Draft"**), made, doctor, valid until,
  accepted, deposit, the doctor's note; each option's lines (in the copy's
  language, from the words copied onto the items) and total, the chosen one,
  the one the doctor recommended; visits; schedule; "Given to you" /
  "Accepted" with the date and SHA-256. Plan prices show with
  treatment_plans.read (§5.8). Without that permission the copy says the plans
  are left out.
- **The new guard** (sql/test/patientTablesInCopy.test.ts): every table with
  a `patient_id` or reaching a patient through a plan, in a database built
  from every migration, is read by PatientExport.tsx or on a written exempt
  list with the reason. It found `patient_teeth` and `payment_plans`, never
  in the copy: exempt for now, OPEN-QUESTIONS 12. `profiles` is exempt (the
  patient login's link).

**5. sql/176_treatment_plan_pdf_export.sql**
- `export_kinds()` redefined with the full list plus `treatment_plan_pdf`
  (`audit_export` refuses a kind it does not know). No table, no new
  function. Ends with `lock_anon_functions()`. ASCII; the schema check
  regenerated. Read-only check: sql/maintenance/check-treatment-plan-pdf.sql.

**Tests:** shared/plan/patientText.test.ts (the dictionary complete in four
languages, nothing left in English, the same placeholders, the forbidden
words; the lines, the order, "recommends", the monthly amount, the missing
names, VAT, nothing internal); TreatmentPlan/planOptions.test.tsx (the
patient's view in each language and the doctor's look, the PDF in each
language, rendered with a partner material, a lab note and a changed price:
no partner name, no lab note, no "In-house"/"Partner", no "Price changed";
no navigation but the held Back; the PDF recorded → presented → made, and
nothing after a failure); treatmentPlanScreens.test.tsx (the two new
buttons); patientExport.test.ts (her plans and only hers, drafts marked, the
hash, nothing about who makes the work, left out without the permission, the
query's columns); sql/test/treatmentPlanPdf.test.ts (PGlite: the export kind,
then presenting; neither entry names the patient, a tooth, a treatment, a
partner or a price; the snapshot holds no partner or lab note; the read-only
check); auditExports (the new kind); the new guard.

**Screenshots** (`npm run plan:shots`, docs/plan-preview/): options-en,
options-et, options-ru, options-lv, options-lv-contrast, options-tablet
(1180 × 820), options-compare, pdf-lv, pdf-en; the release 1 shots again.

**Deviations from the plan**
- **A migration in release 2** (the plan said none): the PDF must be recorded
  before the file, and `audit_export` knows only its listed kinds. Release
  3's migrations moved to 177 and 178.
- **No app lock exists**: a long press plus the authenticator code
  (OPEN-QUESTIONS 11).
- **The PDF is made from the doctor's "Compare options"**, not from the
  patient's full-screen view: a file dialog is not for the patient's hands.
- The board's "you get this as a PDF" line is left out of the screen: the
  screen cannot know a PDF will be made. The board's "orders the materials"
  is left out of the deposit sentence (§4.5: v1 orders nothing).
- **The visits and schedule on the PDF** come with release 3, which makes them;
  the access copy already shows them once the tables exist.
- The access copy's lines use the words copied onto the items (it does not
  read the price list), in the clinic's default language (en, et or ru).

**Before release: a native speaker** must check the patient dictionary's
Russian and Latvian (shared/plan/patientText.ts; §15), and the Estonian and
Russian app texts added (`plan.*`, `patientExport.plan*`).

**Kevin, to test** (apply sql/176 on its own in the SQL Editor on the test
copy, after 174 and 175, then `notify pgrst, 'reload schema';`; run
sql/maintenance/check-treatment-plan-pdf.sql: all ok)
1. Settings → Patient price list: give the board's treatments their patient
   words in en, et, ru (and leave Latvian out of one, e.g. Crown).
2. Open the board's Plan A; + Option B (implants, "recommends" on), + Option
   C. **Next · compare options**: three cards in the doctor's order, the
   totals 2 964 / … ; switch the plan's language through all four.
3. Choose Latviešu: **Show to patient** lists "Names missing in Latviešu:
   Crown"; "Show the clinic's names". The screen fills the window; no
   partner, lab note or "Price changed" anywhere; Escape does nothing;
   "Choose option B" marks it. Switch to Русский on the patient's view.
4. Hold "Back to doctor view": the code dialog; a wrong code stays; the right
   code leaves. Settings → Audit log: "Treatment plan presented" for each
   presenting.
5. **Make PDF**: the file opens in the plan's language with three maps, no
   partner name; Settings → Audit log has "PDF: Treatment plan" (1 row,
   options 3, language) **before** the "presented" entry.
6. The patient card → **Export for the patient**: the plans are in the PDF
   (the draft marked, the presented one with its date and hash), no partner
   and no lab note. As a member without treatment_plans.read: "Treatment plans
   are left out".
7. Settings → Patient price list → Treatment plan settings: "Clinic's own
   instalments, months" 12: the cards and the PDF show "or 12 × 205,33 €,
   from the clinic, no interest" (Plan A, after the 500 € deposit); empty: no
   monthly amount. "Deposit, €" 0: no deposit sentence.

---

## Step 5.3: treatment plans, release 3: visits, payment and accept

**Built on `testing`. Two migrations, written, not applied: sql/177 and
sql/178.** Plan: docs/PLAN-TREATMENT-PLAN.md §12 steps 7–8 (§5.5, §5.7, §5.8,
§6.3–6.4, §8.4, §8.5, §9). Tests: 380 files, 4 533 tests green;
both typechecks clean. Nothing deployed, nothing connected to any project.

**1. The board** (`shared/plan/visitBoard.ts`, pure)
- `boardFromSplit` (Auto-split over the clinic's own steps; a step keeps its
  id when split again), `moveStep` (never refused; the chair times and the
  visits' kinds follow), `addVisit`, `removeVisit` (only an empty one),
  `setVisit` (day, time, length; the visits re-number by day), `earlyMarks`
  ("earlier than the step before it plus its wait": calendar days, or the
  lab's working days less the closed days), `splitOf` (the board as the
  schedule reads it), `boardProblems` (no visit, a visit with no time, work
  at no visit), `withMissingItems` / `withoutGoneItems` (a treatment added or
  removed in the builder after the split). `paymentSchedule` gains each row's
  `depositApplied` (the "Less deposit" line of the visit's invoice).
- The plan settings gain `planVisitTypes` (the calendar's visit type a booked
  plan visit gets, by its main kind; §9.2 "mapped in settings").

**2. sql/177_treatment_plan_visits.sql**
- `treatment_plan_visits` (option, seq, kind, day, start, chair time, wait
  note, the booked `visit_id`), `treatment_plan_steps` (item, step number,
  title, kind, chair time, the wait before it, the visit, `bills`, `job_id`;
  one row per item and step), `treatment_plan_payments` (seq, kind, visit,
  due, amount, `deposit_applied`, `invoice_id`), each with `org_id`, RLS by
  `treatment_plans.read` / `.write`, `ensure_mfa_policies`, nothing for anon.
- Guards: a visit takes its option's plan and clinic, a step its item's; a
  step goes to a visit of its own option, a payment to one of its plan; a
  time sets the day in the clinic's own clock; **the freeze extended**: after
  accepting nothing changes but the links (`visit_id`, `job_id`,
  `invoice_id`), which only the functions set and which may always go back to
  empty (deleting the booking, the job or a draft invoice empties them).
- `link_plan_job(steps, job)`: an accepted plan's steps, the same clinic's
  job of the same patient (another patient's, another clinic's, a job with no
  patient: refused); audited `link_jobs`. Release 4 calls it.
- Read-only check: sql/maintenance/check-treatment-plan-visits.sql. The 175
  check now counts only its own four tables' policies (it counted every
  `treatment_plan%` table and would have failed on 177).

**3. sql/178_accept_treatment_plan.sql**
- **The totals twin**: `treatment_plan_option_totals(option)` and
  `treatment_plan_schedule(option, mode, deposit, all-at-once %, months)`,
  the arithmetic of shared/plan from the rows (functions only).
- **`accept_treatment_plan(plan, option, pay mode, deposit method,
  agreed)`**: security definer; the caller's clinic, `treatment_plans.write`,
  `fresh_second_factor(120)`, a draft or presented plan, prices still valid,
  the option is the plan's and has treatment, every visit has a time, every
  piece of work (and every item) at a visit, the agreement; then the schedule
  from the twin (the draft's rows replaced), a `planeeritud` visit per plan
  visit (time, length, the mapped type, the note "Raviplaan v1, visiit 1/4:
  extraction 47, implant 36" in the clinic's language), the **deposit
  invoice** issued with one line in the invoice language and the clinic's
  VAT, its **payment only for `payments.write` with a method** (the invoice
  then paid), the clinic's own instalments as the app makes them (the
  `payment_plans` row and its numbered invoices), the `accepted` snapshot and
  its SHA-256, the previous version `replaced`, the audit entry `plan_accept`
  (hash, version, option letter, pay mode, visits, booked, deposit paid or
  moved: never a price or a tooth).
- **`new_treatment_plan_version(plan)`**: an accepted plan's options, items,
  visits (with their bookings) and steps copied into a draft v + 1; the
  deposit invoice moves (no new deposit); an open new version is returned
  again. On accepting it, a booking at the same time is kept, the rest is
  booked anew, and the old version's bookings no longer used are **listed**,
  never cancelled (OPEN-QUESTIONS 14).
- **`cancel_treatment_plan(plan, reason)`**: an accepted plan `cancelled`
  (`closed_at`, `closed_reason`, new columns); its booked visits listed; a
  refund stays a credit note of the deposit invoice, by `payments.write`.
- **`invoice_plan_payment(payment)`** ("Invoice this visit"): a draft invoice
  of a visit's (or all-at-once) payment, the plan's amount and "Less deposit
  (invoice no. N)" as a negative line; `payments.write` only; once.
- `treatment_plans_guard` (sql/175) redefined: the closing columns are the
  functions', a link may always be emptied. Read-only check:
  sql/maintenance/check-accept-treatment-plan.sql. The invoice and visit
  words in et, lv, ru, en are written as U&'' escapes (the file stays ASCII).

**4. The screens**
- **Visits & payment** (`PlanVisits.tsx`, in `PlanVisitsStep.tsx`), from the
  builder's new "Visits & payment" button and "Compare options" → "Next ·
  visits & payment": the option (A, B …), Auto-split, + Visit; each visit with
  its day, time (the app's 24-hour field), length, the wait before it, its
  work as chips coloured by kind, "Booked" once accepted, and "Paid at this
  visit"; a chip **drags** to another visit, or from the keyboard: pick it,
  then "Move here" (or "Take off the visits"); work placed too early is marked
  and explained, never blocked; changing a day lists the calendar's visits of
  that day (times, lengths and types only, no names). "How the patient pays":
  per visit, all at once ("3 % off · 2 875.08 €"), the clinic's own
  instalments only when on; the deposit (fixed when it moved from v1); the
  schedule with the deposit first. Save draft writes the visits, steps and
  the draft schedule.
- **Accept** (`PlanAccept.tsx`): the checklist (PDF given = a presented
  snapshot; the deposit "received now" with the method for Edit payments,
  else "Deposit invoiced; reception records the payment"; moved; none; "The
  patient agreed to option A in person"), what stops it, **"Accept plan ·
  book 4 visits"** → the authenticator code (FreshCodeDialog, as the
  database update and the patient view's exit) → the result (visits booked,
  the deposit invoice paid / open / kept, the fingerprint) and the earlier
  version's left-over visits with "Cancel these visits" (Edit visits) or
  "Keep them".
- **An accepted plan** opens read only: the booked visits, the frozen
  schedule (the database's numbers) with each invoice and **"Invoice this
  visit"** for Edit payments, **"New version"** (opens the new draft) and
  **"Cancel plan"** (with the reason; its bookings listed). The builder
  follows the plan's status from the database.
- **The PDF** gains the chosen option's visits and how the patient pays, in
  the plan's language (patient dictionary: "Your visits, option A", "Visit
  1", "How you pay", "Deposit, when you accept the plan", "At visit 3",
  "Instalment 3 of 12", in en, et, ru, lv), once the plan is split.
- **Settings → Patient price list → Treatment plan settings** gains the "all
  at once" discount and the visit type per step kind.

**Tests:** shared/plan/visitBoard.test.ts (fixture 2 on the board, fixture 3
from it, the moves and marks, re-split keeps ids, visits by hand);
TreatmentPlan/planVisits.test.tsx (the board's screen: four visits, 678 / 0 /
988 / 798, nine draggable chips, the schedule with the deposit first, the pay
modes, a moved fit marked; read only with "Invoice this visit"; the Accept
checklist with and without Edit payments, moved, none, problems, agreed; the
result and left-over visits; the rows saved and read back; the PDF's section
in four languages with no partner or lab note; the accepted schedule; the
refusals in words; the wording rule over every `plan.*` / `planPrice.*` key);
sql/test/treatmentPlanVisits.test.ts (PGlite: leak tests for the three tables
and each actor, the parents, a step's option, the clock, no link from the app,
the freeze and an emptied link, the cascade, `link_plan_job`, the read-only
checks); sql/test/acceptTreatmentPlan.test.ts (PGlite: the twin equals fixtures
1, 3 and 4; no fresh code (or a code 10 minutes old) refused and nothing
changed; another clinic, read only, password only, anon, no agreement,
instalments off, a visit with no time, work at no visit, a treatment with no
step, expired prices; with a code: 4 visits booked, one deposit invoice in
Latvian, VAT exempt, no payment for a doctor without Edit payments, the frozen
schedule, the snapshot's hash, the audit row with no price or tooth, every
edit refused; the payment and "paid" with Edit payments and a method; the
instalments' plan and 12 invoices; VAT on top still 500; v2 keeps v1, moves
the deposit, keeps two bookings, rebooks one, lists two, cancels none, v1
replaced; cancelling; "Invoice this visit"; the read-only check);
patientTablesInCopy (the visits and payments are in the copy, the steps
exempt with the reason). treatmentPlanPdf.test.ts no longer fails when a hash
or an id happens to contain "21".

**Screenshots** (`npm run plan:shots`, docs/plan-preview/): visits-light,
visits-contrast, visits-moved (a fit moved to visit 1, marked), visits-narrow,
accept-light, accept-contrast, accept-code (the authenticator code),
visits-accepted (booked, frozen, "Invoice this visit", New version, Cancel
plan); the earlier shots again (the preview plan is now "given to the
patient", with option A chosen).

**Deviations from the plan**
- **"Make jobs" at the scan visit is release 4** (§12 step 9), as the step
  said; `link_plan_job` is written and tested now (§11 177).
- **"Invoice this visit" makes a draft** (numbered when reception issues it,
  as every invoice since sql/149) and is offered on the plan, not yet on the
  calendar's visit (OPEN-QUESTIONS 15).
- **A visit moved in a new version is booked anew**, its old booking listed
  (OPEN-QUESTIONS 14).
- **Cancelling needs a reason**, kept on the plan (`closed_reason`, new
  columns on `treatment_plans` in 178, set only by the function); the audit
  entry holds no text.
- **A plan with no presented snapshot can be accepted**: the PDF line of the
  checklist shows it unticked, as §9.2 lists no such check.
- **The visit type** of a booked visit comes from a new pricing key,
  `planVisitTypes` (empty: no type), as §9.2's "mapped in settings".
- **The deposit's VAT and words** wait for the accountant (OPEN-QUESTIONS 13).
- The day picker shows the calendar's visits of that day by time only, with
  no patient's name.

**Kevin, to test** (apply sql/177, then sql/178, each on its own in the SQL
Editor on the test copy, after 174–176, then `notify pgrst, 'reload
schema';`; run sql/maintenance/check-treatment-plan-visits.sql and
check-accept-treatment-plan.sql (all ok) and check-treatment-plans.sql again)
1. Settings → Patient price list → Treatment plan settings: "All at once"
   discount 3 %; map the step kinds to visit types (e.g. Surgery → your
   surgery type).
2. The board's Plan A (release 1's test) → **Visits & payment**: four visits
   (surgery + extraction; all scans; bridge + crown 17; the e.max), "Paid at
   this visit" **678 / 0 / 988 / 798**, the schedule 500 first, total 2 964.
   All at once: 2 875.08 €. Drag the e.max fit to visit 1: it moves and is
   marked; move it back (drag, or click it and "Move here"). Change a day:
   that day's calendar visits are listed. Give every visit a time; Save draft;
   close and open again: the same.
3. **Next · accept** as a doctor without Edit payments: "Deposit invoiced;
   reception records the payment"; tick "The patient agreed…" → **Accept plan
   · book 4 visits** → the authenticator code (an old code is refused:
   wait 2 minutes after the last code before trying "Accept" without one).
   The 4 visits are in the calendar with the plan's note; Invoices has the
   deposit invoice (issued, open, one line); Settings → Audit log has
   "plan_accept" with no price.
4. The plan opens read only: editing anything is refused. As someone with
   Edit payments: "Invoice this visit" on visit 1 → a draft invoice 1 178 €
   less deposit (−500 €) = 678 €.
5. Accept another plan as the owner with "Deposit received now · Card": the
   deposit invoice is paid. With "Clinic's own instalments" 12 and pay mode
   instalments: Invoices → Payment plans has the plan and its 12 invoices.
6. **New version** on an accepted plan: v2 opens as a draft; move one visit's
   time, remove a visit; accept: the left-over bookings of v1 are listed
   ("Cancel these visits" / "Keep them"); v1 shows "Replaced"; no second
   deposit invoice.
7. **Cancel plan** (a reason): its booked visits are listed, nothing is
   cancelled until you choose.
8. Make the PDF of a split plan: the visits and "How you pay" in the plan's
   language.

---

## Step 5.4: treatment plans, release 4: jobs at the scan visit, Show plan

**Built on `testing`. No migration.** Plan: docs/PLAN-TREATMENT-PLAN.md §12
steps 9–10 (§5.4, §5.5, §5.9, §7, §8.1, §8.4; Q11). Tests: 384 files,
4 572 tests green; both typechecks clean. Nothing deployed, nothing
connected to any project.

**1. The jobs of a visit** (`shared/plan/planJobs.ts`, pure)
- `jobItemsAt`: the items whose lab work starts at a visit: Add Job's case
  item (copied when the plan was built, §5.4) and a step there that is a
  scan, or that the next step waits for the lab after.
- `defaultJobGroups` (Q11): one job per item, joined for connected teeth
  (the same tooth, or neighbours in one jaw, 11 and 21 too) with the same
  maker (in-house, or the same partner). The board's Plan A gives its three
  jobs: the bridge 35–37 with the implant 36, the e.max 21 22, the crown 17.
  `splitJobGroup`, `joinJobGroups`, `canJoinJobs` (one maker only, see
  OPEN-QUESTIONS 17).
- `planJobSeed`: Add Job's pre-fill for one group: the case (the case items,
  their shade; a planned implant under other work of the group folds into
  it, "36 on an implant" of the bridge, as the board's one job; a work type
  the clinic does not have is left empty for Add Job to ask; new ids, so the
  job holds no id of the plan), the shades left for later (required), the
  deadline (the working day before the earliest fit visit, less the
  clinic's closed days, 17:00; `workingDayBefore`), the notes for the lab
  (the job's description), the partner (only when all the work is one
  partner's), the steps to link (each item's start step and every one
  after it), and a key for the group. No price, visit day, plan or option.

**2. Add Job takes a plan's job** (`NewJobWizard`, `useNewJobWizard`,
`shared/wizard`)
- New props `initialCase` (a `CaseState`), `initialDescription`,
  `requireShade`, `seedKey`, `initialShare` (a `ShareSpec`) and
  `afterCreate`. `newJobStateFrom(init)` builds the state from the case as
  the case editor writes it (the per-type fields from `wizardFieldsFromCase`).
- **The draft is not overwritten** (as "New job on 21"): a plan's job takes
  the place of a blank draft only; the same group's draft resumes as it was
  (the doctor's own deadline kept); any other unfinished job opens first, as
  it was, and "Start over" gives the plan's job (OPEN-QUESTIONS 18).
  `openingState` is the boot, exported and tested.
- **"Decide later" must be decided here:** `validateCase` refuses an item
  of `requireShade` with no shade ("Crown 17: choose the shade. It was left
  for later in the treatment plan.", en/et/ru/lv).
- The partner (`initialShare`: lab work, partial as always, no stages, no
  price) is pre-filled in "Assign stages to a partner" only on the plan's own
  job; the doctor picks the stages and enters the partner's price there, as
  today. Every check of the wizard is unchanged; nothing is made without
  "Create job".
- `afterCreate` runs after the insert and the share, with the seed key the
  job was made with; the job's id is written to the steps only for the
  plan's own job (`linkAfterCreate` → `link_plan_job`, sql/177); a failure is
  a warning on the success screen, the job stays.

**3. The screens**
- **Visits & payment** (accepted plan): on a visit where lab work starts with
  no job yet, **"Make jobs"** (only for treatment_plans.write and Edit jobs);
  on every visit, the jobs made from its work: **"→ Job 2026-0142"**
  (`planJobRows.ts`, the numbers read from `jobs`).
- **"Make jobs"** (`PlanJobs.tsx`, loaded when opened): "Jobs from visit 2",
  each job with its items, material, shade or "shade: choose it in Add Job",
  "In-house" / "Partner: Dentiks" / "Partner not connected", the deadline,
  the lab note; pick two and **Join** (one maker), **Split**; **Open in Add
  Job**; "Jobs made"; a warning when Add Job holds another unfinished job.
- **The patient card, Mouth & history: "Show plan"** (with the module, the
  clinical side and treatment_plans.read): the accepted plan's chosen option,
  else the latest open plan's (chosen, else its first option with work),
  dashed over the mouth today with the extraction cross and the implant
  ring (release 1's layer), "Plan, version 1 · option A · Accepted", and the
  legend. Off by default; a cancelled, declined or replaced plan is never
  shown (`shownPlan.ts`).
- **A tooth's card: "Plan on 21"** (treatment_plans.write, the module, the
  clinical side): a new plan with 21 picked, "Picked: 21. Choose its
  treatment above."; the treatment the doctor picks next starts on it
  (another tap adds or removes a tooth). Nothing is chosen for the doctor.
- i18n: 26 `plan.*` keys and `wizardRules.caseShadeFromPlan` in en, et, ru
  (and lv for the wizard rule); §14's wording test covers them.

**Tests:** shared/plan/planJobs.test.ts (the start of the work, neighbours,
the board's three jobs, different makers split and the same partner joins,
split / join / one maker, the seed of each job: the folded implant, the
deadline before the fit less the closed days, the partner, the lab note,
"Decide later" required and its error in Add Job, an unknown work type left
empty, new ids, the key, no price or day; the wizard state from a seed);
NewJobWizard/state/planSeed.test.ts (no draft, a blank draft, the same job
resumed with its own deadline, another job's draft not overwritten, Start
over, the link after the insert and the share); TreatmentPlan/planJobs.test.tsx
("Make jobs" only at the scan visit and only while something has no job,
"→ Job …", the gate, the list, join only for one maker, the other-draft
warning, the partner pre-filled as lab work, the link only for the plan's
own job and a failure said, "Show plan"'s choice and its layer on the map,
"Plan on 21"'s gate, the builder's pick, the wording rule);
sql/test/planJobPartner.test.ts (PGlite: the board's plan accepted, the
e.max job linked and shared partial; `partner_job_view` and `partner_jobs()`
as the partner hold the work, the lab note and the shade, and no plan,
option, item, step or visit id, plan title or note, plan price, deposit,
visit day or patient name; no plan table readable and `link_plan_job`
refused for the partner; a lab note naming the patient refused on sharing,
WV001). patientCard.test.tsx follows the wizard's changed condition.

**Screenshots** (`npm run plan:shots`, docs/plan-preview/): jobs-light,
jobs-contrast (the three jobs of visit 2), jobs-addjob (Add Job opened, the
patient linked), jobs-addjob-case (the e.max on 21 22, shade A2),
jobs-addjob-review (the partner pre-filled, due 25 Mar 17:00),
jobs-addjob-shade (crown 17 stopped: "choose the shade"), mouth-plan,
mouth-plan-contrast ("Show plan" and "Plan on 21"), builder-tooth-21; the
earlier shots again. The preview starts every shot without Add Job's draft.

**Deviations from the plan**
- **"Make jobs" is on the plan's visit only,** not on the calendar's visit
  (OPEN-QUESTIONS 16).
- **Joining is for one maker only** (OPEN-QUESTIONS 17).
- **Another unfinished job in Add Job opens first** (OPEN-QUESTIONS 18).
- **A planned implant under a bridge of the same job is folded into it**
  (the bridge with 36 on an implant), so Add Job does not see one tooth
  twice; alone, it is its own implant crown job.
- **The job's case items get new ids** (not the plan item's): a partner
  reading the work items learns no id of the plan.
- **A work type the clinic does not have** (an entry with no "Work type of
  its job") is left empty in Add Job, which asks for it.
- **"Plan on 21" opens a new plan**, as the header's "Treatment plan" does,
  not an open draft.
- **What's new** is not written into release-notes/: its folders are named
  by version, the next one (2.4.1) is Dentiks's hotfix with Devices only,
  and the treatment plans' version is not decided. The draft is below.
- Add Job's partner section still says "the patient's age" in its help text
  (partners.labWorkHelp); sql/167 stopped giving partners the age. Left as
  it is (not this step's text); worth a fix of its own.

**What's new, draft** (for the version that ships treatment plans; copy into
release-notes/<version>/en.md, et.md, ru.md when it is decided)

en:
```
## Treatment plans (with the Treatment plans module)

- **Plan a patient's treatment** from the patient card ("Treatment plan"):
  options A to D priced from Settings → Patient price list, the plan drawn
  dashed on the mouth map, the total with the package discount, and about
  how many visits it takes. The doctor decides the treatment; Wivo only adds
  up prices and times.
- **Show the options to the patient** on the whole screen, in English,
  Estonian, Russian or Latvian, or give them as a PDF.
- **Visits and payment:** the plan split into visits, the deposit first, per
  visit, all at once or the clinic's own instalments. Accepting books the
  visits and invoices the deposit, with a code from your authenticator app.
- **Jobs at the scan visit:** "Make jobs" opens Add Job filled in from the
  plan (the work, the shade, the due date, the partner); the visit then
  shows the job's number.
- On the patient card, **Show plan** draws the plan over the mouth today, and
  a tooth's card has **Plan on 21**.
```
et:
```
## Raviplaanid (moodul Raviplaanid)

- **Koosta patsiendi raviplaan** patsiendi kaardilt („Raviplaan"):
  variandid A–D hindadega Seaded → Patsiendi hinnakirjast, plaan
  katkendjoonega suu kaardil, summa paketi allahindlusega ja ligikaudne
  visiitide arv. Ravi otsustab arst; Wivo ainult liidab hinnad ja ajad.
- **Näita variante patsiendile** täisekraanil inglise, eesti, vene või läti
  keeles või anna need PDF-ina.
- **Visiidid ja makse:** plaan visiitideks jagatud, ettemaks esimesena,
  visiidi kaupa, korraga või kliiniku enda osamaksetena. Kinnitamine
  broneerib visiidid ja teeb ettemaksu arve, autentimisrakenduse koodiga.
- **Tööd skannivisiidil:** „Tee tööd" avab töö lisamise plaani järgi
  täidetuna (töö, toon, tähtaeg, partner); visiidil on siis töö number.
- Patsiendi kaardil **Näita plaani** joonistab plaani tänase suu peale ja
  hamba kaardil on **Plaan hambale 21**.
```
ru:
```
## Планы лечения (модуль «Планы лечения»)

- **Составьте план лечения** с карточки пациента («План лечения»): варианты
  A–D с ценами из Настройки → Прайс-лист для пациентов, план пунктиром на
  схеме зубов, сумма со скидкой на пакет и примерное число визитов. Решение
  о лечении принимает врач; Wivo только складывает цены и сроки.
- **Покажите варианты пациенту** на весь экран на английском, эстонском,
  русском или латышском или дайте их в PDF.
- **Визиты и оплата:** план по визитам, предоплата первой, по визитам,
  сразу или собственной рассрочкой клиники. Принятие плана записывает
  визиты и выставляет счёт на предоплату, с кодом из приложения
  аутентификации.
- **Работы на визите сканирования:** «Создать работы» открывает «Добавить
  работу», заполненную по плану (работа, оттенок, срок, партнёр); на
  визите затем виден номер работы.
- На карточке пациента **Показать план** рисует план поверх сегодняшних
  зубов, а в карточке зуба есть **План на 21**.
```
A native speaker checks the Estonian and Russian (and the new `plan.*`
texts) before it ships.

**Kevin, to test** (no migration in this release; 174–178 applied as in the
closing note below)
1. Testing.md → "Raviplaan", step 6: on the accepted Plan A, Visits &
   payment → visit 2 → **Make jobs**: three jobs (bridge 35–37 with the
   implant 36, in-house; e.max 21 22, Partner: Dentiks; crown 17 "shade:
   choose it in Add Job"), each due the working day before its fit visit at
   17:00. Join job 1 and 2: refused (one maker); join 1 and 3, then Split.
2. Job 1 → Open in Add Job: the patient linked, step 2 the bridge 35–37 with
   36 on an implant, shade A2; create it: the visit shows "→ Job 2026-…".
3. Crown 17: Add Job does not go on until a shade is chosen; choose A1,
   create it.
4. e.max: step 3 has Dentiks pre-filled as lab work; choose the stages and
   the partner's price; create it. As Dentiks: the job shows the teeth,
   material, shade, the note and the due date, and no name, plan, price or
   visit day. A lab note with the patient's name is refused on sharing.
5. With another unfinished job in Add Job: "Make jobs" warns; that job opens
   first; "Start over" gives the plan's job; a job made from the other
   draft is not linked to the plan.
6. Testing.md step 7: Mouth & history → **Show plan** (the plan dashed,
   "Plan, version 1 · option A · Accepted"); a tooth → **Plan on 21** (a new
   plan, 21 picked; choose Crown). As a secretary: Show plan, no Plan on 21.
   As a technician, or with the module off: neither.

**The treatment plan, closing note (releases 1–4).** The four releases added
five migrations, all written, none applied; release 4 adds none:

| Order | File | Release | What | Read-only check (sql/maintenance/) |
|---|---|---|---|---|
| 1 | sql/174_patient_price_list_plans.sql | 1 | `patient_price_list()`, the default grants | check-patient-price-list.sql |
| 2 | sql/175_treatment_plans.sql | 1 | plans, options, items, snapshots, RLS, the freeze, `present_treatment_plan`, the audit actions | check-treatment-plans.sql |
| 3 | sql/176_treatment_plan_pdf_export.sql | 2 | the PDF's export kind | check-treatment-plan-pdf.sql |
| 4 | sql/177_treatment_plan_visits.sql | 3 | visits, steps, payments, `link_plan_job` | check-treatment-plan-visits.sql |
| 5 | sql/178_accept_treatment_plan.sql | 3 | the totals twin, accepting, new versions, cancelling, "Invoice this visit" | check-accept-treatment-plan.sql |

**How Kevin applies them** (the test copy only; production is never
migrated; Dentiks gets them in a signed package through `wivo-update`): in
the Supabase SQL Editor, one file at a time, in the order 174, 175, 176, 177,
178, each only after the one before it ran without an error; after each,
`notify pgrst, 'reload schema';` as its own query, then that file's
read-only check (all rows ok). After 177, run check-treatment-plans.sql
again; after 178, all five checks once more. Then the test steps of 5.1,
5.2, 5.3 and this step (Testing.md → "Raviplaan"). The clinic's licence must
name the `treatment_plans` module (or have no module list), and the clinical
side must be on.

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

## Step 6a: patient card, health notes for doctors only

**Built on `testing`. Migration sql/179 written, not applied.** Plan:
docs/PLAN-PATIENT-CARD.md, "What needs a migration" 1. Tests: 386 files,
4 603 tests green;
both typechecks clean. Nothing deployed, nothing connected to any project.

**Why.** Anyone with `patients.read` read the six health notes (GDPR Art. 9:
treatment notes, allergies, material and shade preferences, occlusion, TMJ)
through the API, whatever the card showed. Now the database gives them only
to the new permission `patients.health`.

**1. The database (sql/179)**
- `patient_health`: one row per patient, the six notes, `checked_at` /
  `checked_by` (the database's clock and the signed-in person, whatever the
  app sends; a check is never taken back), `updated_at` / `updated_by`.
  `org_id` is set from the patient (nobody attaches a note to another
  clinic's patient). RLS: read `patients.health` (owners and admins always),
  insert and update also `patients.write`, delete nobody (the patient's
  deletion cascades); a patient-role login, another clinic, anon and a
  password-only session get nothing; `ensure_mfa_policies()`; in the
  realtime publication; audited under the patient as "changed", never the
  text ("Mark checked" as the time).
- **The data moves in the same transaction:** every clinic patient's six
  notes are copied verbatim and compared field by field; one difference
  stops the migration with nothing changed.
- **The old columns stay** (nothing dropped) but hold only "Health notes
  moved: update Wivo to see them." for every patient of a clinic, so
  `select *` and realtime show nobody a note. A row of no clinic (RLS shows
  it to nobody) is left as it was.
- **Old builds (2.4.0 on Dentiks) keep working; no minimum version is
  needed first:** `patients_health_route` (before every insert and update
  of `patients`) treats the moved text sent back as no change, so saving a
  patient's other fields works; a note typed in an old build goes into
  `patient_health` for `patients.health` when the note there is empty or
  the same; anything else (overwriting a note the old build cannot see, or
  no `patients.health`) is refused with "Update Wivo" (PT426, HTTP 426, as
  sql/104), so nothing is overwritten unseen or lost. An old build shows
  the moved text in the six fields (and in its own access copy) instead of
  an empty allergy field. Emptying a field in an old build changes nothing.
  - Not column privileges (as 102/117/118): a column privilege is the same
    for every signed-in user, and `select *` with one column not granted is
    refused whole. 2.4.0 reads `patients` with `*` in the list, the card,
    Add Job's patient picker and after every save: they would fail for
    everyone, doctors included.
- **`patients.health` given to** every worker with `org_role = 'doctor'` and
  every member whose grants are exactly the doctor preset (as sql/174 left
  it, or before); a refusal already set stays. Owners have every permission;
  admins have it without a grant. **A technician, assistant or secretary
  with `patients.read` loses the notes** (OPEN-QUESTIONS 19, 20).
- `audit_field_rules()` redefined (as sql/157) with patient_health's columns.
- sql/checks regenerated (schema_check, trigger_check).

**2. The app**
- `shared/permissions.ts`: `patients.health` (module `patients`; the doctor
  preset; ADMIN_PERMISSIONS; a read, so an expired licence keeps it, and
  writing also needs `patients.write`). Team shows "Health notes" with its
  help; `patients.write`'s help now says the notes need Health notes too.
- `lib/patientHealth.ts`, `hooks/usePatientHealth.ts`: the notes from
  `patient_health` (live), saved apart, "Mark checked". On a database
  without 179 (no table) they are read and written on `patients` for
  `patients.read` / `patients.write`, as before, and nothing is checked.
- `usePatients` reads `PATIENT_COLUMNS`, never `*` or a note; `Patient` no
  longer has the six fields.
- The patient card (Details & visits): the health panel only with
  `patients.health` ("Last checked by Dr Kask on 30.11.2026", or "Not
  checked yet", and "Mark checked"); typed only with `patients.write` too,
  and only when the notes had loaded as editing began. Without it the panel
  is "Additional notes" with "Health notes are shown only to people with the
  permission Health notes." The general notes stay for everyone.
- "Export for the patient": the notes from `patient_health` (and when they
  were last checked, never who) for `patients.health`; otherwise "Health
  notes are left out: the person who made this copy may not see them".
- The audit log names the permission and "Health notes checked".
- i18n: 10 new keys in en, et, ru; `usePermissions.canEditPatientHealthData`
  reworded.

**Tests:** `sql/test/patientHealth.test.ts` (PGlite, 18: the move on a
database with notes, verbatim, spaces kept, the orphan untouched,
`updated_at` untouched, a second run changes nothing; the grants by role and
both preset shapes, nobody else, a refusal kept; both read-only checks; the
doctor, owner and admin read; `patients.read` alone gets no row, no note in
`select *` on patients, a join, `patient_export`, any stable uuid RPC or the
audit log, and writes nothing by the table or the old columns; another
clinic, a patient login, anon and a password-only session nothing; no note
on another clinic's patient; "Mark checked" stamped by the database and
never taken back; the audit entry; no delete but by the patient's;
realtime; the old build: the moved text sent back saves, a note into an
empty field is routed, an overwrite or no permission refused with PT426 /
update_required). `auditEdits.test.ts` (patient_health's columns all have a
rule; a note's entry; an old build's note and the rest as two entries),
`patientTablesInCopy.test.ts` (the copy reads patient_health),
`realtimePublication.test.ts`, `shared/permissions.test.ts`,
`components/Patients/healthNotes.test.tsx` (the gate, the panel with and
without the permission, last checked, read only without `patients.write`,
the card's wiring, and a scan that fails for code reading `patients` with
`*`, no columns or a note), `patientExport.test.ts` (the notes from
patient_health, left out without the permission, another patient's never).

**Screenshots** (the chart preview: `STATES=patient-health,patient-health-hidden
npm run chart:shots`, into docs/chart-preview/, not tracked):
patient-health (the notes, last checked, Mark checked) and
patient-health-hidden (a reader without the permission), Light and Contrast.

**Kevin, before applying (test copy first)**
1. `sql/maintenance/check-patient-health-access.sql` (read only): every
   `LOSES` row reads the notes today and will not after 179. For each one
   who needs them: set their `org_role` to doctor before 179, or grant
   "Health notes" in Team after it.
2. Run `sql/179_patient_health.sql` on its own, then
   `notify pgrst, 'reload schema';` as a separate query.
3. `sql/maintenance/check-patient-health.sql`: every `ok` true; the counts
   of notes look right.

**Kevin, to test (`npm run dev:test`)**
- A doctor (or the owner): Details & visits shows the notes as before;
  Edit, change the allergy, Save; "Mark checked" gives "Last checked by
  <you> on <today>"; another computer sees it live.
- A technician with View patients only: the panel says "Health notes are
  shown only to people with the permission Health notes"; the general notes
  still show; "Export for the patient" says the notes are left out.
- Team: tick "Health notes" for that technician: the notes appear.
- A doctor's access copy holds the notes and "Last checked on ...".
- An installed 2.4.0 against the test copy: the patient list and card open;
  the six fields show "Health notes moved: update Wivo to see them.";
  saving a phone number works; typing over an allergy is refused with
  "Update Wivo".
- The audit log: "Health notes checked" and the changed note, no text.

**Later (not in this step):** once every machine runs the release with this
step, the old columns can be dropped in a migration of their own (the
minimum version first, docs/MIN-VERSION.md).

---

## Priority: Edit job on the case editor

Kevin (2026-12-02): "Edit job still uses the OLD editor. Make Edit job use
the same case editor as Add Job ... so editing looks and works exactly like
adding." No migration.

**What changed**
- **Edit job is Add Job's page.** Pressing Edit opens the whole window (as
  the wizard does, whatever the job page's position): a card "Job" (status,
  Rush / Model, Model ID, date, due date and time, patient, client and its
  reference, and at the done stage the completion date and delivery), a
  card "Who makes it" (Done by, Designer or a designer per item, the
  designer's teeth as on Add Job's step 3, capsules, Print ID, Design ID,
  description), then **Teeth & work: Add Job's case board** (the brush rail
  with Quick jobs, What | mouth map | How on a window 1280 px and wider, one
  column narrower, the item legend, Case details with Copy from / Remove,
  the tooth menu, Undo / Redo), then extra services, Price and payment
  (payments.read only, as before) and Revisions. Delete, Duplicate and the
  revisions overlay are unchanged.
- **The board is one component** (`NewJobWizard/case/CaseBoard.tsx`), cut
  out of StepCase; Add Job draws it with its steps and the case flow under
  it, Edit job without them (`JobDetail/JobCaseEditor.tsx`).
- **Gone from Edit job:** the square tooth chart, the work-type grid and its
  chips, the per-field material / shade / machine buttons, the abutment
  field and the separate VITA / stump shade pickers. The shade is the
  item's (as in Add Job); the stump shade is the item editor's More (the
  job's `kondivarv`). The job's glaze and texture have no column (Add Job
  writes them into the description), so in Edit job More offers them as an
  item's own only, and says so (OPEN-QUESTIONS 22).
- **Status.** A job with its own flow (job_stage rows naming items, sql/159
  `job_is_flow`) has no Status buttons: "Now / Next" read only, "x of y
  done", and **Edit flow on the job page**, which leaves Edit job and opens
  the job page's Edit flow (it asks to save or cancel first when something
  is unsaved). Every other job (no steps, or a job from before the flow,
  drawn as a line) keeps its Status buttons. While the steps are being
  read, neither shows.
- **Saving** (`JobDetail/jobEdit.ts`, pure): the form and the case are put
  together and only what changed is sent, over the job as it stood (J1 /
  2.2.3 conflict check kept; Reload after a conflict keeps my case where
  nobody else changed it, `rebaseCase`).
  - The case Edit job opens is `caseForEdit` (shared/case): `caseOfJob`
    plus what the job says for its items (the job's material, machine and
    shade on items without one; a "Same for all items" field whose value
    differs between items is each item's own, so changing one crown never
    changes another: OPEN-QUESTIONS 23), settled like every change
    (`settleCase`).
  - Unchanged case: no work column is sent. Changed: `work_items`, where an
    item the edit did not touch is written **exactly as stored** (price
    `hind`, implants with their specs and codes, options and their doers,
    bridge, pontics, designer, design teeth); the flat `materjal`, `masina`,
    `varv` follow the case only where its answer for them changed;
    `case_meta` only when the missing teeth changed.
  - Opening and saving with nothing changed writes nothing (no request).
    Three old behaviours that broke that are fixed: a job already at the
    done stage without a completion date is no longer stamped on every save
    (only when moved there here); an old job's single revision is moved
    into the list only with a real change; the auto price of a job without
    a price runs only once its work changes.
  - The flow (job_stage) is never written by Edit job; item ids are kept,
    so the steps keep their items. An item added here has no steps until
    Edit flow gives it some (OPEN-QUESTIONS 21).
- Existing items keep their work type when their material changes (as a
  type chosen by hand); "Let Wivo choose the work type again" is there.
- Case details shows each item's price from the client's price list only
  with payments.read.
- The phone (mobile/MobileJob.tsx) has no edit form for the work (photos,
  steps, delete only): nothing shared, unchanged. Revisions keep their own
  editor (RevisionBlock / RevisionEditFullscreen, WorkItemsField), as asked.

**Tests:** 388 files, 4 654 tests green; both typechecks clean.
`JobDetail/jobEdit.test.ts` (35), with a fixture job of every kind
(`dev/previewEditJobs.ts`: a crown with catalog material, three-part shade,
option and item price; a bridge and a crown with missing teeth and an
item's own material; an implant bridge with specs and codes; an All-on-4
bar with rush, model, extras, extra costs and a cost override; a flow job;
an old job with pre-2.3.2 items; a job from before work items with the old
single revision): open + save = nothing; a commit that changes nothing =
nothing; change then undo = nothing; one item's material changed = that
item only (the other byte for byte as stored) and `materjal`; two crowns of
different materials stay apart; a pontic made an implant keeps the other
implants' specs and codes; an old item written untouched (no restoration
added); the pre-items job writes its one item and moves the old revision; a
flow job never sends `status` or `template_id`; a field beside the case
sends only itself; the done-date rule; rebaseCase; Duplicate.
`jobEditScreens.test.tsx` (12): the board for each kind, wide and stacked,
no prices without the price book, the old pickers gone from the panel, a
flow job's read-only status and Edit flow. `shared/case/legacy.test.ts` +4
(caseForEdit, ownWhereDifferent).

**Screenshots** (`ONLY=edit- npm run job:shots`, into docs/job-preview/, not
tracked; `PORT=` / `CDP=` choose other ports):
`edit-<kind>-<light|contrast>-<1920|1366>.png` for single, bridge,
implantBridge, allOn4, flow, oldItems and preItems, the first item open.
The phone has no Edit job.

**Kevin, to test (`npm run dev:test`)**
1. Open one job of each kind on the test copy (a crown, a bridge, an
   implant bridge, an All-on-4, a flow job, an old job from before 2.3.2,
   one from before work items). Edit, change nothing, Save: the audit log
   shows no change and the job's "updated" time does not move.
2. On a two-item job change one item's material: only that item (and, if it
   is the first, the job's material) changes; its price and the other item
   stay; Mouth map and Case details on the job page agree.
3. A flow job: Edit shows Now / Next and no Status buttons; "Edit flow on
   the job page" opens Edit flow; with an unsaved change it asks to save
   first. A job without a flow: the Status buttons move it as before.
4. Add an item to a flow job, save, then give it steps with Edit flow.
5. A worker without Payments: no prices in Case details, no Price card.
6. Two computers: change another field of the same job on one while
   editing on the other; Save keeps both.

---

## 2.4.1's tooth selection brought to `testing` (cherry-pick of `64b3700`)

- **What:** the tooth-selection fix released to Dentiks as 2.4.1:
  - a click adds or removes a tooth;
  - the selection bar with Clear;
  - the selection is empty again after making something;
  - "Select from here to…" and "Select whole arch";
  - a bridge from its end teeth makes the inside tooth a pontic;
  - with nothing selected, a click on an item's tooth opens the item.
- **The conflicts:** `useCaseEditor.ts` (kept Edit job's `settleCase` and
  `lockedTypes`, with `Mods` now coming from `toothSelection.ts`) and
  `StepCase.tsx`. Add Job's board moved to `case/CaseBoard.tsx` in the Edit job
  change, so 2.4.1's edits to `StepCase.tsx` were applied to `CaseBoard.tsx`
  instead:
  - the selection bar above the map;
  - the toolbar's Clear removed;
  - `clearSelection` after making something;
  - Escape also cancels a range;
  - the tooth menu's selection actions and `selected`;
  - the range start drawn as the anchor.
- **Edit job has the same selection,** because it uses the same `CaseBoard`
  and `useCaseEditor`. A new test in `jobEditScreens.test.tsx` checks that
  Edit job shows the selection bar and no toolbar Clear.
- **Tests:** 389 files, 4 681 tests green; both typechecks clean.
- **Kevin:** in Edit job on a bridge job:
  1. click 14 and 16: both stay selected and the bar says so;
  2. Clear empties the selection;
  3. with nothing selected, a click on 15 opens the bridge.

---

## Step 6b: patient card, consents, patient fields, visits on teeth

**Built on `testing`. Migrations sql/180, 181 and 182 written, not applied.**
Plan: docs/PLAN-PATIENT-CARD.md, "What needs a migration" 2, 3 and 4. Tests:
393 files, 4 733 tests green; both typechecks clean. Nothing deployed, nothing connected to any
project. Not in this step: patient files (5), the tooth history entries (7),
the time slider (8), the internal note (waits for the lawyer).

**1. Consents (sql/180)**
- `patient_consents`: one row per event, never per consent: `kind`
  (data_processing, sms_reminders, recording), `state` (given, withdrawn),
  `signed_on` (the day the patient gave it; not in the future), `method`
  (paper, verbal, electronic, optional), `recorded_at` and `recorded_by`
  (the database's clock and the signed-in person, whatever the app sends),
  `recorded_by_name` (their name then). `org_id` is set from the patient.
- **Append-only, so a consent can be proven:** signed-in users may only
  select and insert; a trigger refuses every update and every delete, for
  the owner, the service key and the SQL Editor too, except the cascade of
  the patient's (or clinic's) deletion. `recorded_by` has no foreign key (as
  sql/115 for the audit log): deleting an account neither empties who
  recorded a consent nor is refused by it.
- RLS: read `patients.read`, record `patients.write`; another clinic, a
  patient-role login, anon and a password-only session get nothing;
  `ensure_mfa_policies()`; in the realtime publication.
- The current state is derived (the latest entry of each kind by
  `signed_on`, then `recorded_at`: `lib/patientConsents.currentConsents`),
  never stored apart, so it cannot drift from the history.
- **Marketing stays on `patients`** (turundusnousolek, nousoleku_aeg): old
  builds and the marketing export read it there. No sync trigger; the card
  shows it beside the three (OPEN-QUESTIONS 24).

**2. Patient fields (sql/181)**
- `patients.sex` (female / male / other), `patients.language` (a two- or
  three-letter code), `patients.preferred_doctor_id` (a profile of the
  patient's clinic, checked by a trigger; set to null when that account is
  deleted). All nullable. `arst` stays the referring doctor.
- **Anticoagulants and smoker are health data:**
  `patient_health.anticoagulants` (yes / no), `anticoagulants_note` (which
  medicine and dose) and `smoker` (no / yes / former), behind
  `patients.health` by sql/179's own RLS (OPEN-QUESTIONS 26).
  `patient_health_guard()` redefined so they stamp `updated_at` /
  `updated_by` too.
- `audit_field_rules()` redefined (as sql/179, plus six): sex, language and
  the two notes as "changed" (never the value), the preferred doctor by name
  (`member`).

**3. Visits on teeth (sql/182)**
- `visits.teeth smallint[] not null default '{}'`, only FDI teeth, a GIN
  index.
- **Why a column and not a `visit_teeth` table:** the teeth are part of the
  visit, so the visit's own policies cover them exactly (`visits.read` /
  `visits.write`, the clinic, no patient-role login, MFA: sql/064, 068, 165),
  with no second set of policies that could drift from them; the visit and
  its teeth save in one request; realtime already carries visits; old builds
  ignore the extra column, create visits with no teeth and save their form
  without touching it.

**4. Old builds (2.4.0 on Dentiks)** keep working without a minimum version:
`select *` on patients and visits returns the new columns, which they
ignore; they save patients and visits with their own form's fields, never
the new ones, so nothing is emptied; what they create gets nulls / no teeth.
They never read `patient_consents` or `patient_health`. Tested in PGlite
with the 2.4.0 forms' exact columns.

**5. The app**
- **Details & visits:** a new **Personal** panel (date of birth and age,
  sex, phone, e-mail, language, preferred doctor; sex, language and doctor
  chosen in the card's Edit, doctors first, never a patient login) and a new
  **Consent and contact** panel (data processing, SMS reminders, recording,
  each "Given 01.10.2026" / "Withdrawn ..." / "Not recorded" with how;
  "Record" for `patients.write`: given or withdrawn, the day, how; marketing
  beside them; "History (n)" with every entry, who recorded it and when).
  The health panel has **Anticoagulants** (Not asked / No / Yes, and which
  medicine) and **Smoker** (Not asked / No / Yes / Former smoker), only with
  `patients.health`.
- **Mouth & history:** a tooth's card lists **Visits on 21** (date, type,
  doctor, state; a click opens the visit with `visits.write`) and offers
  **+ Visit on 21** (a new visit with the patient and the tooth).
- **The visit form** (calendar and card): an optional **Teeth** picker, the
  mouth map closed until "Pick teeth"; a click adds a tooth, again removes
  it, a sweep adds. The patient's Visits panel shows each visit's teeth.
- **"Export for the patient":** sex, language and the preferred doctor;
  each visit's teeth; the consent history (the day, which, given or
  withdrawn, how, when recorded; never who recorded it, OPEN-QUESTIONS 25);
  anticoagulants and smoker with the health notes (only for
  `patients.health`, else left out as before). `patient_consents` is in
  sql/test/patientTablesInCopy.test.ts's READ list.
- **A database without the migrations** works as before: patients are read
  without sql/181's columns (the three are hidden, and never sent: an
  undefined field is left out of the save), the health panel without the two
  notes, the consent panel shows marketing and "not available yet", the
  teeth picker is hidden (a `limit 0` probe of `visits.teeth`) and a visit
  is saved without teeth. Settings' migration list probes all three.
- The audit log names the new fields ("Preferred doctor: nobody -> Dr ...").
- i18n: 77 new keys in en, et and ru.
- Dev: `scripts/chart-preview-shots.mjs` takes `PORT=` (another session held
  5180).

**Tests:** `sql/test/patientConsents.test.ts` (12: recorded with the
database's clock and person; a withdrawal is a new row; patients.read reads,
patients.write records; another clinic, a patient login, anon, aal1 nothing;
another clinic's patient refused; no update or delete by the API, the owner,
the service role or the SQL Editor; future dates and bad values refused; an
account's deletion keeps who recorded; the patient's deletion cascades; an
old build's save untouched; realtime; the read-only check),
`sql/test/patientFields.test.ts` (12: the fields by patients.read / .write;
leaks; values; the preferred doctor only of the clinic; the old build's
`select *`, its form save keeping them, its insert; the audit; an account's
deletion; anticoagulants and smoker never on patients, only for
patients.health, written only with it, stamped, audited as "changed"; the
read-only check), `sql/test/visitTeeth.test.ts` (6: visits.read / .write; a
tooth's visits; leaks; FDI only; the old build; the read-only check),
`auditEdits.test.ts` (the rules name the new columns),
`realtimePublication.test.ts`, `patientTablesInCopy.test.ts`,
`components/Patients/patientDetails.test.tsx` (16: Personal, the derived
consent state, the consent panel with and without patients.write and
sql/180, the two health notes, a tooth's visits, the picker, the form's
wiring), `patientExport.test.ts` (4 new), `auditSearch.test.ts`,
`healthNotes.test.tsx`.

**Screenshots** (the chart preview, `PORT=5193
STATES=patient-details,patient-details-edit,patient-tooth,visit-teeth npm run
chart:shots`, into docs/chart-preview/, not tracked): patient-details,
patient-details-edit, patient-tooth (now with its visits and "+ Visit on
21"), visit-teeth; Light and Contrast.

**Kevin, to apply (test copy first, in this order, each on its own)**
1. `sql/180_patient_consents.sql`, then `notify pgrst, 'reload schema';`;
   `sql/maintenance/check-patient-consents.sql`: every `ok` true.
2. `sql/181_patient_fields.sql`, then the reload;
   `sql/maintenance/check-patient-fields.sql`.
3. `sql/182_visit_teeth.sql`, then the reload;
   `sql/maintenance/check-visit-teeth.sql`.
   (`sql/checks/schema_check.sql` is regenerated with all three.)

**Kevin, to test (`npm run dev:test`)**
- Details & visits: Edit, set sex, language and a preferred doctor, Save;
  they show in Personal; the audit log has "Preferred doctor: ... -> ...".
- Consent: record data processing as given (yesterday, on paper), then SMS
  reminders given and later withdrawn: each shows its latest state; History
  lists every entry with who recorded it; another computer sees it live.
  Marketing still changes with Edit in the header.
- A technician with View patients only: sees Personal and the consents, no
  Record button, no health notes (no anticoagulants or smoker).
- A doctor: Anticoagulants Yes "Warfarin 5 mg", Smoker Former; saved and
  shown; the audit log says "changed", never the text.
- Calendar: a new visit, Pick teeth, 21 and 22, save; edit it, the teeth are
  there. The patient's Mouth & history, tooth 21: "Visits on 21" lists it;
  "+ Visit on 21" opens a new visit with 21 picked.
- "Export for the patient": the new personal fields, each visit's teeth,
  the consent history (no name of who recorded), anticoagulants and smoker
  only in a doctor's copy.
- An installed 2.4.0 against the test copy: the patient list and card open;
  saving a phone number keeps sex, language and doctor; the calendar opens;
  moving or editing a visit keeps its teeth.

---

## Step 6c: patient card, patient files, tooth history, the time slider

**Built on `testing`. Migrations sql/183 and sql/184 written, not applied.**
Plan: docs/PLAN-PATIENT-CARD.md, "What needs a migration" 5, 7 and 8. Tests:
397 files, 4 791 tests green; both typechecks clean. Nothing deployed,
nothing connected to any project. Not in this step: the clinical visit note
by tooth (ROADMAP-2.5 T1), the internal note (waits for the lawyer).

**1. Files of the patient, not of a job (sql/183)**
- `patient_files`: kind (xray, opg, photo, consent, other), the teeth it
  shows (FDI, optional), the day it was taken or signed (optional, not in the
  future), sha256, size, type, `file_name` made by the database
  (`opg_2026-11-30_7c1e09aa.jpg`: the kind, the day, a short id; never the
  name on the computer, which may name the patient), `storage_path`,
  uploaded by / at, completed, deleted by / at. `org_id` is the patient's
  clinic.
- **Storage: the job files' private bucket `job-files`, under
  `patients/<clinic>/<patient>/<file id>`** (as sql/138 put Network order
  files under `client-orders/`). No new bucket, so no new bucket setting; the
  500 MB limit and the privacy are the job files'. One new insert policy,
  `patient_files_insert`: only a path this user registered and has not
  filled (`patient_upload_slot_open`). No select, update or delete policy
  (sql/137's rule): nobody signed in reads, signs, replaces or removes an
  object through the API.
- **Upload** through the app's upload queue (`enqueuePatientUpload`): cleaned
  like a job's file (fileClean: all photo metadata off; DICOM untouched),
  `register_patient_file` (rights, the name, the path, an `upload` audit
  entry) -> resumable upload to that path -> `confirm_patient_file`.
- **Download only through `file-link`** (`{ patientFileId }`, new in
  `_shared/fileLink.ts`): `request_patient_file_download` AS THE USER (the
  rights, a `download` audit entry under the patient with the file's id and
  kind, a two-minute grant as a record), then `patient_file_name`, then the
  service key signs 60 s. The viewer (images, PDFs) and Save use it.
- **Rights:** list and download `patients.read`; add and delete
  `patients.write`; the patient's clinic only; never a patient-role login;
  `has_mfa()` in every function besides `ensure_mfa_policies()` on the table;
  the app only selects the table (no insert, update or delete grant).
- **Retention as the job files' (sql/072, 089):** Delete marks the file
  (`delete_patient_file`, a `file_deleted` audit entry with the kind, never
  the name); the row and the object stay. Deleting the patient sets
  `patient_id` to null and keeps both, shown to nobody (OPEN-QUESTIONS 28).
- Realtime publication; `lock_anon_functions()`.

**2. A tooth's history (sql/184)**
- `tooth_history`: per tooth (FDI), `happened_on` with `date_precision`
  (day, month, year: "2019"), `source` (note, imported: from before Wivo),
  `state` (crown, veneer, inlay, implant, bridge, denture, treated, missing,
  healthy; optional), `material` (optional), `body`, `amends`, `struck`,
  `created_at` / `created_by` / `created_by_name` (the database's clock and
  person, whatever the app sends; the name kept, no foreign key, as sql/180).
- **Append-only:** select and insert only; a trigger refuses every update
  and delete for everyone (owner, service key, SQL Editor) except the
  cascade of the patient's or clinic's deletion. A correction is a new entry
  whose `amends` names the chain's first entry (a correction of a
  correction is set to the same original), on the same patient and tooth;
  `struck` (entered in error) only as a correction; an entry must say
  something (a state or a text).
- RLS: read `patients.read`, write `patients.write`; another clinic, a
  patient-role login, anon, a password-only session nothing;
  `ensure_mfa_policies()`; realtime. `patient_teeth.markus` stays the hand
  mark's note. Not the visit note by tooth (T1); nothing suggests a
  treatment.

**3. The time slider (no migration of its own)**
- `mouthOn(day, ...)` beside `mouthToday` (one core, `buildMouth`): only jobs
  received by then, finished only if finished by then (done date, fitted,
  handed over; a finished job with no day counts from the day it came in),
  history entries dated by then (their newest correction; a struck one
  nothing), hand marks set by then (their last change, OPEN-QUESTIONS 29).
  `mouthToday` now also draws history entries with a state: "Crown,
  metal-ceramic . 2019 . imported" takes 46 from 2019 until a later job.
- `mouthDays`: a stop on every day something happened (jobs in and
  finished, history entries, marks, visits on teeth), Today the last.
- Mouth & history: the slider over the map ("Mouth on 20 Jun 2019"), Today;
  on a past day the tooth's card shows what had happened by then ("Then:
  Crown"), entries as they stood then, and offers no hand mark, new job,
  visit or note. "Show plan" still draws the plan over the map shown.

**4. The app**
- **A tooth's card is one timeline**, newest first: its jobs, its visits
  (step 6b) and its history entries (`toothTimeline`, pure). An entry shows
  what (state, material), the text, the day by its precision, "imported",
  "Corrected" with "Earlier versions", or struck through "Entered in
  error"; who wrote it and when. With `patients.write`: **+ Note on 21**
  (a note, or from before Wivo with the date to the year, what the tooth had,
  the material), **Correct** (a new entry naming it) and **Mark as entered
  in error** (asked first). The tooth's files: its jobs' and the patient's
  own that show it.
- **Details & visits, Files:** the patient's own files (kind, day, teeth,
  name; open in the viewer or save, both through file-link; delete with
  `patients.write`, asked first), the add form (kind, the day, teeth) for
  `patients.write`, the upload progress, and **+ N from jobs** opening the
  job files by job as before. A database without sql/183 shows only the
  files from jobs, as before.
- **"Export for the patient":** the patient's files listed (kind, day,
  teeth) and in the ZIP under `files/patient/`, each fetched through
  file-link (its own audit entry, after the export's own entry); the tooth
  history (every entry, imported, corrected with the earlier version,
  struck; never who wrote it). `patient_files` and `tooth_history` are in
  sql/test/patientTablesInCopy.test.ts's READ list.
- The audit log names a patient file's kind for upload, download and delete.
- Settings' migration list probes both tables.
- i18n: 63 new keys in en, et and ru.
- Dev: chart preview states patient-tooth-history, patient-time,
  patient-files (fixtures in dev/previewPatient).

**Old builds (2.4.0 on Dentiks)** never read either table; the new storage
policy only adds a way to fill a registered path; nothing they do changes.
An app of this step on a database without 183/184 works as before (the
tables answer "missing": no Files block of its own, no notes, the slider
still works on jobs and marks).

**Tests:** `sql/test/patientFiles.test.ts` (11: the name and path made by
the database, audited; an upload only to the person's open slot, confirm
needs the bytes, a filled slot closed; no read, update or delete of an
object for anyone signed in; patients.read lists, cannot add or delete;
another clinic, a patient login, anon, aal1 nothing; the download only
through the function, audited, a grant on record, not before the bytes, no
audit without the right; delete marks, keeps row and object, once; bad
values; the patient's deletion keeps the rows and objects, shown to nobody;
the storage policies; realtime and the read-only check),
`sql/test/toothHistory.test.ts` (11: who and when the database's; imported
entries; corrections to the chain's first; same patient and tooth only;
patients.read / .write; leaks; append-only for the API, the owner, the
service role and the SQL Editor; bad values and future dates; an account's
deletion keeps who wrote; the patient's deletion cascades; patient_teeth
unchanged; the read-only check), `fileLink.test.ts` (2 new),
`filesOnlyFileLink.test.ts`, `realtimePublication.test.ts`,
`patientTablesInCopy.test.ts`, the harness (a sample text for the new check),
`components/Patients/mouthOn.test.ts` (9), `patientFilesHistory.test.tsx`
(17: chains, dates, the timeline on a day, the card, + Note and Correct only
with patients.write and sql/184, the files on a tooth, a past day, the form,
the slider, the Files block with and without patients.write and sql/183,
typed teeth, file-link only, the wiring), `patientExport.test.ts` (4 new),
`patientDetails.test.tsx` (the visits on the timeline), `uploadQueue.test.ts`
(1 new), `auditSearch.test.ts` (1 new).

**Screenshots** (the chart preview, `PORT=5197
STATES=patient-tooth-history,patient-time,patient-files,patient-mouth npm run
chart:shots`, into docs/chart-preview/, not tracked), Light and Contrast.

**Kevin, to apply (test copy first, each on its own)**
1. `sql/183_patient_files.sql`, then `notify pgrst, 'reload schema';`;
   `sql/maintenance/check-patient-files.sql`: every `ok` true.
2. `sql/184_tooth_history.sql`, then the reload;
   `sql/maintenance/check-tooth-history.sql`.
   (`sql/checks/schema_check.sql` and `trigger_check.sql` are regenerated
   with both.)
3. **Deploy `file-link`** to the test copy
   (`supabase functions deploy file-link --project-ref <test copy ref>`):
   until then the patient's files upload and list but open, save and the
   access copy say "not available yet".
4. **Storage, in the dashboard (nothing to change, only to check):** the
   bucket `job-files` is still **private** (Public off) with its 500 MB
   limit; Storage -> Policies on `objects` shows for it only INSERT
   policies (`job_files_insert`, `order_files_insert`,
   `patient_files_insert`) and the restrictive `mfa_required`: no SELECT,
   UPDATE or DELETE policy. The read-only check tests the same.

**Kevin, to test (`npm run dev:test`)**
- Details & visits, Files: as a doctor add an OPG (day yesterday) and an
  X-ray of 21, 22; they list with their kind and day; open the X-ray (the
  viewer), save the OPG; the audit log has "Upload" and "Download" under
  the patient with the kind, never the file name. Delete the OPG: gone from
  the list; the audit log has the deletion. "+ N from jobs" opens the job
  files as before.
- A technician with View patients only: lists and opens the files; no add
  form, no delete.
- Mouth & history, tooth 21: the X-ray is in "Files for 21"; "+ Note on 21",
  write "Sensitive to cold", save: it is on the timeline with your name;
  Correct it: "Corrected", "Earlier versions (1)"; another computer sees it
  live. From before Wivo on 46: year 2016, Crown, metal-ceramic: 46 turns
  crown on the map (unless a later job is on it). Mark an entry as entered
  in error: struck through, still there.
- The time slider: move it back; the title says "Mouth on ..."; later jobs
  are gone or "in production" if not finished then; a tooth's card shows
  only what had happened by then; Today brings the mouth back. "Show plan"
  still works.
- "Export for the patient": the files listed, and in the ZIP under
  `files/patient/`; the tooth history with "From before Wivo", corrections
  and struck entries; no name of who wrote them.
- An installed 2.4.0 against the test copy: the patient card, uploads on a
  job and job file downloads work as before.

### Step 6 closed: its migrations, in apply order

Each on its own, then `notify pgrst, 'reload schema';`, then its read-only
check (test copy first; a clinic gets them from the signed package):
1. `sql/179_patient_health.sql` (first `check-patient-health-access.sql`),
   then `check-patient-health.sql`
2. `sql/180_patient_consents.sql`, `check-patient-consents.sql`
3. `sql/181_patient_fields.sql`, `check-patient-fields.sql`
4. `sql/182_visit_teeth.sql`, `check-visit-teeth.sql`
5. `sql/183_patient_files.sql`, `check-patient-files.sql`, then deploy
   `file-link`
6. `sql/184_tooth_history.sql`, `check-tooth-history.sql`
Treatment plans (migration 6 of the plan) are sql/175-178 (docs/PLAN-TREATMENT-PLAN.md).

## Step 8: step durations and the ready-date estimate

**Built on `testing`. Migrations sql/185 and sql/186 written, not applied.**
Plan: docs/PLAN-STATS.md, all of it (parts 1 and 2, build order 1-4). Tests:
403 files, 4 853 tests green; both typechecks clean. Nothing deployed,
nothing connected to any project. Nothing stored: every number and every
estimate is worked out when it is asked for. Dates and durations of the lab's
own work only; nothing about a patient, nothing recommended (Wivo is not a
medical device).

**1. The lab's working hours and "usually takes" (sql/185, build order 2)**
- A clinic setting, no new table: `clinic_settings.calendar.labHours`
  `{ days: [1..7], start: "HH:MM", end: "HH:MM" }` (ISO weekdays, the
  clinic's own time, `clinic_timezone`) and `calendar.stepHours`
  `{ <stage key>: working hours }`. Not set or not usable: **calendar
  hours**, and Reports says so in amber.
- Settings -> Calendar & mode (under Clinic; its tile already says "Working
  hours"): "Working hours" with "Count only working hours", the days, from
  and to, "8 h a day, 40 h a week"; "Usually takes" per step in hours (empty
  = not set). The owner edits (the page greys clinic groups for others).
- An older build writes `calendar` without the new keys:
  `clinic_settings_keep_step_times` keeps them (a key sent, null included, is
  taken as sent).
- `lab_seconds(from, to, hours, tz)` (working seconds between two moments)
  and `lab_add_seconds(from, secs, hours, tz)`; shared/schedule/labHours.ts
  mirrors the validation (`normaliseLabHours`, `normaliseStepHours`).

**2. Step durations (sql/185, build order 1)**
- `step_durations(p_from date, p_to date)` (`stable`): one row per done step
  whose Mark done falls in the clinic's days from .. to (both included):
  step, kind of work (the work types of its items, "Crown + Veneer"), item
  count, teeth, done at, had a Start, was redone, **work / wait / lead hours**
  in working hours, and an outlier mark per measure. As the plan defines:
  only a real Mark done counts (`done_by`; sql/162's bulk marks are left out,
  and the wait after them is unknown); became current = the latest done of
  the steps before it on its items' paths (or the job's creation), not before
  the node existed; **an undone attempt is dropped** (the redo waits from its
  Undo done and works from the Start pressed after it, both from the audit
  log; no Start after the undo = no work time); **a combined node is one row**
  with its item count; skipped steps are no rows.
- **Outliers:** longer than 10 working days (10 x the day's hours; 240 h in
  calendar hours), or above the 95th percentile of its group (same step,
  kind, item count) when the group has at least 20 values. Kept, marked, left
  out of the typical values, listed on their own.
- `waiting_steps()` (`stable`): the current steps, the longest waiting first
  (at most 200), with their waiting hours. `job_has_open_work` skips the
  clinic's finished jobs with one index look each (here and in the estimate's
  queues).
- **Who:** `stats.read`, owners and organisation admins always
  (`has_perm_or_admin`; `stats.read` joins `ADMIN_PERMISSIONS`, so an admin
  now sees Statistics in the menu; docs/PERMISSIONS.md updated). Who did a
  step, its people, which job: **owners and admins only**; anyone else with
  View statistics gets the lab's numbers without them. Refused: no
  `stats.read`, a password-only session, a patient login, anon. Every row is
  the caller's clinic's: another clinic or a partner sees nothing. The
  internal functions are nobody's to call.
- `export_kinds()` + `step_durations`: the CSV goes through `audit_export`.

**3. Reports -> Step times (build order 1)**
- A fourth tab on Statistics, "Step times", using the page's period:
  by step, by kind of work ("Crown x2" apart from "Crown"), and **by person
  (owners and admins only, "Times per person are shown to owners and admins
  only")**: steps done and how many with a Start, the median and the 80 %
  of work time, wait and lead time; fewer than 5: "Too few to say"; per step
  the trend (this month's median lead time against the three months before:
  "Faster / Slower / As the 3 months before", or "Too few to compare");
  "N steps took much longer than usual" (opens the list; job and person for
  owners and admins); "Waiting longest now" (top 10, who for owners and
  admins); "60 steps done in the period, 50 with a Start". Export CSV through
  `auditedCsvExport('step_durations', ...)` (filters: from, to; the person and
  job columns only for owners and admins).
- shared/stats/stepTimes.ts (pure): `percentile` as PostgreSQL's
  `percentile_cont`, `groupSteps`, `outlierRows`, `trendsByStep`.
- A database without sql/185: "This part of Wivo isn't available on your
  database yet" (no SQL named).

**4. The ready-date estimate (sql/186, build order 3 and 4)**
- `ready_estimates(p_jobs uuid[])` (the board, at most 500) and
  `job_ready_estimate(p_job)` (the job page), both `stable`, computed when
  asked, nothing stored. The plan's walk: the job's open steps on each
  item's path (a job made before the flow is ready at its last step, as the
  board shows it); each step's expected time from the last 180 days (outliers
  out): the person's median work time for the same step, kind and item
  count (at least 5), else the lab's, else the lab's **lead** time (where
  nobody presses Start; then no queue is added), else "Usually takes", else
  unknown (**no date**: "Estimated ready: not enough history yet"); a started
  step counts only what is left; the queue in front: the person's other
  current steps that became current earlier (then the earlier due date), all
  of them for a step not yet current; several people: whoever would finish
  first; nobody on it: the lab's median wait for the step. In working hours
  from now, turned into a moment by `lab_add_seconds`. The range from the
  80th percentiles ("at the latest").
- **Job page** (Details, under Due date, the job only, not a revision):
  "Estimated ready: Mon 7 Dec, at the latest Wed 9 Dec", what it rests on
  ("Steps: 2 timed from Start · 1 from "Usually takes""; "calendar hours"
  when not set), and in amber "3 days after the due date". The due date is
  unchanged.
- **Board:** only the amber chip "Ready ~2 days late" beside the deadline, on
  open cards (not the done column), one call for the whole board.
- **Who:** owners and organisation admins only (refused for everyone else,
  with or without `stats.read`); never a client or partner.
- shared/schedule/readyEstimate.ts (pure): `estimateView` (the date, "at the
  latest" only when a later day, calendar days after the due date's day),
  `lateDaysOf`.

**Decisions for Kevin (docs/PLAN-STATS.md), the default taken**
1. Working hours: **a new setting, calendar hours until it is set** (the
   plan's Definitions describe exactly this; the screen says which).
2. A member's own durations: **owners and admins only** (no recommendation in
   the plan; ROADMAP-2.5 ST1 leaves the per-person figures undecided and
   names the duty to inform staff). Others with View statistics see the
   lab's numbers without who. OPEN-QUESTIONS 30.
3. The estimate: **owners and admins only at first** (the conservative
   option). OPEN-QUESTIONS 31.
4. Where on the ladder: **no version bump in this step**; part 1 adds nothing
   outside Reports, part 2 is customer-visible (to owners and admins), with
   2.5 at the latest as the plan says. Kevin picks the release.
5. Start required before Mark done: **no, Start stays optional** (the plan
   works without it; Reports and the job page say how many steps had a
   Start). OPEN-QUESTIONS 32.
Also chosen here (not in the plan's list): the estimate's history window (180
days), at least 5 steps for any typical value, the 95th percentile only in
groups of 20 or more, "Usually takes" capped at 1000 h, and the setting in
Settings -> Calendar & mode (the Clinic section's tile that already says
"Working hours").

**Tests**
- PGlite, sql/test/stepDurations.test.ts (21): working seconds across a
  weekend and in calendar hours, adding them, settings that are not usable;
  Design Friday 15:00 -> Monday 10:00 = 3 h work, 1 h wait, 4 h lead; an
  undone Milling (done, Undo done, Start again the next day) = 1 h work, 4 h
  wait; two crowns designed together = one row, 2 items, 3 teeth; a skipped
  node no row; sql/162's bulk marks left out and the wait after them unknown;
  the period's days; calendar hours flagged; 12 working days = outlier; 24
  inlays with one 4 h among 1 h = only it marked; View statistics: no person
  or job; an admin without the grant: everything; refused without
  `stats.read` (also for one's own steps), without the second factor, a
  patient login, anon; another clinic gets nothing; the internal functions
  refused; waiting_steps with and without people; an older build's
  `calendar` write keeps the setting; a finished job made before the flow
  waits for nothing; the CSV kind; the read-only check.
- PGlite, sql/test/readyEstimate.test.ts (14): no date when a step has no
  history and no "usually takes"; with it 3.5 h (2 + 1 + 0.5), at the latest
  4.7 h (3 + 1.2 + 0.5); X waits for Q's design (5.5 h, at the latest 7.7 h),
  Q not for X; both at once as the board asks; lead time where nobody starts
  (3 h left of 4); nobody on a step: the lab's wait (2 h 15 min); a started
  step counts what is left; all done: no date; a job made before the flow;
  working hours turn the same hours into the lab's days; owners and admins
  only (View statistics refused), no second factor, anon; another clinic's
  owner gets nothing; helpers refused; at most 500; the read-only check.
- sql/test/auditEdits.test.ts: the two internal functions that take the
  moments of Undo done and Start from the audit log are named there.
- Pure: shared/stats/stepTimes.test.ts, shared/schedule/labHours.test.ts,
  shared/schedule/readyEstimate.test.ts; shared/permissions.test.ts (an admin
  sees Statistics). Screen states: components/Dashboard/stepTimesView.test.tsx
  (the owner's view, View statistics without person, calendar hours, empty,
  not available, refused; the job page line, late or not, not enough
  history, nothing when finished, only owners and admins ask).
- `sql/checks/schema_check.sql` and `trigger_check.sql` regenerated.

**Screenshots** (the job preview: `PORT=5191 CDP=9351 ONLY=steptimes npm run
job:shots`, also `ONLY=estimate` and `ONLY=workinghours`; into
docs/job-preview/, not tracked): steptimes-light / -contrast / -person,
estimate-light / -contrast (the job page line), estimate-card (the board's
warning), workinghours-light / -contrast.

**Kevin, to apply (test copy first, each on its own)**
1. `sql/185_step_durations.sql`, then `notify pgrst, 'reload schema';`;
   `sql/maintenance/check-step-durations.sql`: every `ok` true; its last rows
   say per clinic whether working hours are set and how many steps had a real
   Mark done and a Start.
2. `sql/186_ready_estimate.sql`, then the reload;
   `sql/maintenance/check-ready-estimate.sql`.

**Kevin, to test (`npm run dev:test`)**
- Settings -> Calendar & mode: Working hours off -> Statistics -> Step times
  shows the amber "calendar hours" note. Turn it on (Mon-Fri 08:00-17:00): the
  note is gone, and a step started Friday afternoon and done Monday morning
  counts a few hours. Set "Usually takes" for Valmis (e.g. 0.5).
- Statistics -> Step times as the owner: by step, by kind of work, by person;
  the trend; "took much longer than usual" opens the list; "Waiting longest
  now"; Export CSV makes the file and Settings -> Audit log has "Step times"
  with the period. As a technician with View statistics only: no "By person",
  no names, no job codes; without View statistics: no Statistics at all. As
  an admin without the grant: Statistics is in the menu, everything shown.
- Undo done a step and do it again (with Start): its row in the CSV counts
  only the redo.
- A job page as the owner: under Due date "Estimated ready: ...", "at the
  latest ...", what it rests on, and in amber "N days after the due date" for
  a job that will be late (or "not enough history yet" in a lab with little
  history and no "Usually takes"). As a technician: no line.
- The board as the owner: the amber "Ready ~N days late" on a card that will
  be late; nothing in the done column; nothing as a technician.
- An installed 2.4.x against the test copy: Settings -> Calendar still saves,
  and the working hours stay set (check-step-durations.sql says "set").

---

## 2.4.2 brought to `testing` (cherry-picks of the `hotfix-2.4.2` release)

- **What:** the five commits of Dentiks's 2.4.2, each its own commit on
  `testing` with its original message:
  - `db53ab4` (from `82eb776`) Pay rates: own rates in bulk, Copy rules to…,
    the sticky step column, work types hidden from the table;
  - `ec2adef` (from `710bdd1`) the clinic's own materials first and "Other…"
    in every case list; the tooth menu always fits the window, Missing first;
  - `c540f2d` (from `7ccfc97`) a crown on a missing tooth asks "implant crown
    or bridge pontic?";
  - `fea7b9a` (from `5324c33`) one draft per case, Add Job's drafts list;
  - `4ed33b9` (from `3127eb2`) release-notes/2.4.2, the CHANGELOG,
    docs/RELEASE-2.4.2-DENTIKS.md and the preview states; **not** the version
    (testing's package.json stays as it was).
- **The conflicts and how they were resolved:**
  - Pay rates: en/et/ru, both sides added keys at the end; both kept.
  - Materials: Add Job's board is `case/CaseBoard.tsx` on `testing`, so
    `StepCase.tsx` kept testing's version with `useEditorCatalog()`;
    `JobCaseEditor.tsx` (Edit job) reads `useEditorCatalog()` too, as
    `JobCaseDetails.tsx` already did from the pick. The hotfix's material
    button in `JobDetailPanel.tsx` was dropped (Edit job is the case editor on
    `testing`), and its key `jobDetail.materialNotOnList` with it.
    `jobEditScreens.test.tsx` mocks `useEditorCatalog`.
  - Missing tooth: the `StepCase.tsx` edits went to `CaseBoard.tsx`
    (`sameAs: editor.sameAs`, `<MissingToothDialog>` next to `<ToothMenu>`).
    Edit job renders `CaseBoard`, so it asks too; a new test in
    `jobEditScreens.test.tsx` pins both, and `useEditorCatalog` in Edit job.
  - Drafts: `NewJobWizard.tsx` is the hotfix's wrapper (the drafts list) over
    a body that keeps the treatment plan's props. A plan's job (`seedKey`)
    skips the list: its own draft (`draftOfSeed`, new in `state/draft.ts`)
    resumes, otherwise a new draft starts. `useNewJobWizard.ts` keeps
    `openingState` (now with the draft's id, or a new one) and
    `newJobStateFrom` for Start over, and takes the hotfix's draft id,
    `draftFailed` and stricter patient rule (`!seeded &&` kept in front). The
    line pinned in `patientCard.test.tsx` was re-pinned to the merged line.
    The plan's "Add Job has an unfinished job of its own. It opens first"
    notice (`PlanJobs.tsx`, `plan.otherDraft`) was removed: with one draft per
    case it is no longer true. Tests added for `draftOfSeed`, the draft id in
    `openingState` and the seeded open.
  - Release: package.json and package-lock.json restored to testing's. The
    CHANGELOG takes [2.4.2] and also [2.4.1], which `testing` lacked.
- **Tests:** 411 files, 4 915 tests green; both typechecks clean.
- **Kevin, to check (`npm run dev:test`):**
  1. Edit job on a job with a missing tooth: Crown on it asks implant crown or
     bridge pontic, as Add Job does; the material list shows the clinic's
     Settings -> Materials first and "Other…".
  2. Add Job with drafts kept: the list comes first (Continue / Start new
     job); two cases stay two drafts.
  3. A treatment plan's "Open in Add Job": no drafts list; closed and opened
     again, the same plan job resumes; another plan job starts fresh, and
     the plain Add Job's drafts are untouched.
  4. Pay rates: bulk add and Copy rules to….

---

## Pay rates in the audit log (sql/187)

**Built on `testing`. Migration sql/187 written, not applied.**

- **What:** Kevin, 2026-12-03: every own pay rate added (one at a time, in
  bulk, or by "Copy rules to..."), changed or removed leaves an audit entry.
  2.4.2's bulk add and copy (`db53ab4`) wrote none, as the single add never
  had.
  - **The database writes it** (`sql/187_pay_rate_audit.sql`): a trigger on
    `step_rate`, after every insert, update and delete by a signed-in person,
    one entry per rule, action `pay_rate`. Under the person (`user:<id>`, the
    name stored with it) for an own rate; under "Clinic's pay table"
    (`pay_rates`) for a cell of the clinic's own table, which falls out of the
    same trigger. The detail: add / edit / remove, the step, the work type
    (or all work types), unit and amount, and for a change old -> new. No app
    build and no other way of saving can skip it: 2.4.2 and older are logged
    too. A save that changes no amount, unit, step, work type or person
    (updated_at only) writes nothing; a refused save writes nothing; a deleted
    account or clinic taking its rates with it writes nothing (the deletion
    has its own entry); the SQL Editor (nobody signed in) writes nothing, as
    sql/114.
  - **Batches:** the app now sends `x-wivo-batch: bulk:<uuid>` with each rule
    of a bulk add of more than one rule, and `copy:<uuid>:<from whom>` with
    each rule of a copy (`saveStepRate` in hooks/useStepPay.ts, `payBatch` in
    Workers/bulkPayRules.ts). The database reads it only as a label (anything
    else, or a "from" outside the clinic, is left out). Settings -> Audit log
    shows the batch as one row that opens: "Added 6 rules (bulk)", "Copied 4
    rules from Anna to Mari, Jaan"; each rule below it with its person,
    "Added: Design · Crown · 10 €/tooth". A step is named as on the clinic's
    pipeline. A single add and the person page's rules stay one row each.
  - **Who sees the amounts:** the audit log is read by owners and admins, pay
    only by whoever manages payroll. `audit_search` (and `audit_entries` for
    older builds) give an admin without payroll a `pay_rate` entry without its
    amounts ("Changed: Design · Crown"); the table itself (`audit_log_select`)
    shows `pay_rate` rows only to someone who manages payroll.
  - Not covered: the older per-person rules (`worker_rates`, the person
    page's "per tooth / per job / % / hour / month" rules) are still not
    audited (docs/AUDIT.md says so).
- **Tests:** 413 files, 4 944 tests green; both typechecks clean.
  - PGlite, sql/test/payRateAudit.test.ts (16): a single add (no header, as
    an older build) with step, work type, unit, amount and the person's name;
    a change old -> new, and none for a save that changes nothing; a removal;
    a clinic table cell; a bulk add logged per rule with its batch; a copy
    with from whom; a broken header or a "from" from another clinic left out,
    the rule still logged; a refused save, the SQL Editor and a deleted
    account write nothing; a clinic deleted with its rates goes through; the
    owner sees the amounts, an admin without payroll never (search, older
    builds' audit_entries, and the table); a technician and a payroll manager
    who is not an admin read nothing (as before); another clinic sees
    nothing; the helpers refused; the read-only check.
  - lib/auditSearch.test.ts: the action's name, the texts for add / change /
    remove (and without amounts), the bulk and copy rows, an older build's
    rules one row each, et/ru present. hooks/useStepPay.test.ts: the header
    only on a batch's rules, never in the row. bulkPayRules.test.ts: payBatch.
  - `sql/checks/schema_check.sql` and `trigger_check.sql` regenerated.

**Kevin, to apply (test copy first, on its own)**
1. `sql/187_pay_rate_audit.sql`, then `notify pgrst, 'reload schema';`.
2. `sql/maintenance/check-pay-rate-audit.sql`: every `ok` true; its last
   rows count the pay rate entries per clinic (0 right after applying).

**Kevin, to test (`npm run dev:test`)**
1. Payroll -> Pay rates as the owner: add one own rate; add in bulk (2
   people x 2 steps); open a person and "Copy rules to..." two others; change
   one rate's amount; remove one; set a cell of the clinic's table.
2. Settings -> Audit log, action "Pay rate": one row per single add, change
   and removal (old -> new on the change); the bulk add as "Added 4 rules
   (bulk)" and the copy as "Copied N rules from <person> to <people>", each
   opening to its rules. If a bulk add or copy fails at once with a network
   error, the browser refused the new header: tell Claude (PostgREST answers
   with the headers asked for, as for x-wivo-version, so it should not).
3. Signed in as an admin without "Manage payroll": the same rows, no
   amounts.
4. An installed 2.4.2 against the test copy: a bulk add is logged rule by
   rule, without the batch row.
5. The check again: the counts went up.

---

## The patient's mouth in Add Job and Edit job (the patient's history on the case map)

**Built on `testing`. No migration.**

- **What:** Kevin, 2026-12-03: Add Job (and Edit job) shows the selected
  patient's mouth today, the patient card's "Mouth today" builder
  (`Patients/mouthToday`: every job of the patient, the tooth history
  entries of sql/184, the hand marks), under the case being made.
  - **The layer:** with a patient linked by id, their earlier work is drawn
    faded under the case on every tooth the case leaves free: a light tint
    in the kind's colour and a thin dashed edge (crowns, veneers, bridges and
    pontics, implant crowns with a hollow implant mark, work in production),
    a tooth recorded missing as a faded ghost. What the case has on a tooth
    is drawn over it as always. "Show history" (on by default) above the map
    hides it, with a small legend and "Faded: this patient's earlier work, as
    recorded in Wivo. What you add is drawn on top." A screen reader hears
    "Tooth 13, earlier: Crown". The square chart (narrow screens) does the
    same. New code: `case/caseHistory.ts` (built from `mouthToday`),
    `case/recordedFacts.ts` (the pure pre-fill rules), `case/useCaseHistory.ts`
    (the reads), `case/historyLines.ts`, `case/ReplaceDialog.tsx`; the layer
    in `MouthMap.tsx` / `SquareChart.tsx` (`history` prop, `HistoryLayer` in
    `chartModel.ts`), the toggle in `CaseBoard.tsx`.
  - **The tooth menu** lists the tooth's history first, newest first:
    "Crown · e.max · 14 Oct 2026 · TF-26-0003", the history entries
    ("Crown · Metal-ceramic · 2016 · imported") and the hand mark; at most 4
    lines, then "+ N more on the patient card". In Add Job a job's line opens
    that job: the wizard keeps its draft first (as "Change type" does), then
    closes and the job opens in the panel; the draft comes back as
    "Continue: …" on the next Add Job. If the draft cannot be saved, nothing
    happens (a job is never left behind for another). The menu's focus lands
    on its first action, never on a history line. In Edit job the lines are
    words only (opening another job would leave the edit).
  - **Pre-fills from what was recorded** (the person confirms or changes
    every one; none is advice):
    - a **recorded implant**: Crown (or Temporary) on it is made as an implant
      crown, its implant details (system, platform, connection, Ti base,
      scan body) as the newest job that recorded them; a note under the map:
      "An implant is recorded on 26: made as an implant crown. Implant details
      on 26 filled in as recorded in TF-25-0010: check them in the item."
      Details the person already set on the implant brush are kept. One Undo
      step;
    - a **recorded missing tooth**: marked missing on the new case when step 2
      first has the history (once per patient, `state.historySeed`; not an
      Undo step, and not counted as a change for the close/draft check), so
      2.4.2's "implant crown or bridge pontic?" comes when work is put on it;
    - **recorded finished work** (crown, partial crown, inlay, onlay, veneer,
      temporary, bridge, implant crown, implant bridge; not appliances,
      dentures, bars or work still in production; a bridge counts the teeth
      it spans): "Replace the existing crown?" with what is recorded there
      ("13 · Crown · 14 Oct 2026 · TF-26-0003"). Yes: the new item keeps
      `replaces: [{ jobId, itemId, teeth, restoration, jobCode }]` in its
      `work_items` JSON (optional; older builds ignore it), shown in Case
      details (the wizard's, the review's and the job page's) as "Replaces
      crown from TF-26-0003 (13)". No: made without a link. Cancel: nothing.
  - **Edit job** draws the same layer, menu lines and questions, with the job
    being edited left out, and marks nothing missing (the job's case is what
    it says). Another patient picked on its form takes the links off.
  - **Whose data:** only jobs linked by `patient_id` (never by name); a typed
    name or a new patient: the empty map as before, nothing read. Without
    patients.read: no layer and nothing read (`usePatientTeeth` got an
    `enabled` flag). The jobs come from the jobs list the app already holds
    (`useJobs`, as the patient card); the marks and entries from the patient
    card's own hooks, through RLS. The history is computed in the same render
    from the patient's id, so a change of patient shows the new one's at once.
    A change of patient in Add Job (or typing a name over the picked one)
    takes the previous patient's marked missing teeth and every `replaces`
    link back out of the case (`forgetOtherPatient`, in the wizard's `patch`).
  - The Wivo Network's case editor never reaches the patient card's reads:
    the pre-fill rules are in `recordedFacts.ts` (networkOnly.test.ts
    caught the first version pulling `lib/supabase` into app.wivodent.com).
    Four keys got a Latvian line (the Network's menu and map use them).
- **Tests:** 415 files, 4 971 tests green; both typechecks clean.
  - `case/caseHistory.test.tsx` (17): Anna (by id) with a crown on 13, an
    implant on 26 and 36 missing: Add Job's step 2 draws all three (and her
    imported crown on 21) under the case, the legend and the hint; a new
    crown on 13 is drawn as the case's; a name-only patient and another
    patient show nothing; "Show history" off hides the layer; the menu's
    lines and the open-job button; the question; "Replaces crown from …" in
    Case details; the patient switch taking the marked teeth and links off;
    the wiring (Edit job's exclusion, the draft-first open); no word of
    advice in the new texts.
  - `case/caseHistoryEditor.test.ts` (10), the editor click by click: Crown
    on 26 -> implant crown with Straumann BLX RC / Ti base from TF-25-0010,
    the note, Undo; the crown brush the same; Replace Yes / No / Cancel and
    the stored link; a bridge over 13 asks; an appliance does not; 36 marked
    missing asks 2.4.2's question; `useCaseHistory`: by id only, the next
    patient's in the next render, nothing read without patients.read or
    without an id, Edit job without its own job.
  - Preview states (`npm run chart:preview`): `case-history`,
    `case-history-menu`, `case-replace`, `case-implant`, `case-history-off`,
    `case-edit-history` (data: `dev/previewCaseHistory.ts`).

**Kevin, to test (`npm run dev:test`)**
1. Patients: pick a patient with a few finished jobs (a crown, an implant
   crown with its system filled in, a missing tooth). "New job" from the
   card, or Add Job and pick that patient: step 2 shows the earlier work
   faded, the missing tooth marked missing; "Show history" hides and shows it.
2. Right-click a tooth with earlier work: its history first; click a job line:
   Add Job closes, the job opens; Add Job again: "Continue: …" brings the case
   back as it was.
3. Crown on the implant tooth: asked to replace the existing implant crown
   (either answer); it becomes an implant crown with the system, platform and
   connection filled in, and the note says from which job. Check them in the
   item; Undo.
4. Crown on the crowned tooth: "Replace the existing crown?" Yes; Case details
   says "Replaces crown from <code> (<tooth>)"; create the job and open it:
   the job page's Case details says the same.
5. Crown on the missing tooth: the 2.4.2 question.
6. Back to step 1, pick another patient (or type a name instead): step 2 shows
   only theirs (or nothing); the previous patient's missing teeth and links
   are gone from the case.
7. Edit job on one of that patient's jobs: the job's own work in colour, the
   rest of the patient's history faded, the job itself not in it.
8. A login without "View patients": Add Job shows no history at all.

---

## A partner never sees which earlier work an item replaces (sql/188)

**Built on `testing`. Migration sql/188 written, not applied.**

- **What:** since `04f8986` a work item can carry
  `replaces: [{ jobId, itemId, teeth, restoration, jobCode }]` ("Replace the
  existing crown?" in Add Job): the patient's EARLIER job this item replaces.
  That links a shared job to the patient's history in the owner's lab, so it is
  not job information, and a partner organisation must never get it (the
  lawyer's locked rule, sql/092).
  - **One place:** everything a partner reads of a work item goes through
    `partner_work_items()` (sql/084): `partner_jobs()` and so
    `partner_job_view` and `open_partner_job()` (sql/167), `partner_revisions()`
    for a remake's work items, `partner_visible_text()` and the save guard on
    shared jobs (sql/092). It stripped `note` and `designed_by`; sql/188 makes
    it strip `replaces` too. Same name, arguments and result, so every caller
    and every app build keeps working; the stored work items are not touched
    (the owner's lab keeps the link).
  - Looked at and not a partner path: Network orders (sql/138, 163) give the
    client clinic back only its own order, never the lab's work items; step
    threads (sql/160) use item ids only.
- **Tests:** 416 files, 4 978 tests green; both typechecks clean.
  - PGlite, sql/test/partnerNoReplacedWork.test.ts (7): the partner's view has
    the item without `replaces`, a remake's items too; nothing from
    `partner_jobs()`, `partner_job_view` or `open_partner_job()` contains the
    earlier job's id or code; the owner keeps the link as stored; the note and
    designer still stripped; a shared job may still be saved with a link; the
    read-only check is all ok, and finds a database without sql/188.
  - `sql/checks/schema_check.sql` regenerated (the function's body).

**Kevin, to apply (test copy first, on its own)**
1. `sql/188_partner_no_replaced_work.sql`, then `notify pgrst, 'reload schema';`.
2. `sql/maintenance/check-partner-no-replaced-work.sql`: every `ok` true.

**Kevin, to test (`npm run dev:test`)**
1. In the owner lab: Add Job for a patient with a finished crown, crown on the
   same tooth, "Replace the existing crown?" Yes; share the job with a partner.
2. As the partner: open the shared job. The item is there (type, teeth,
   material); nothing says "Replaces ... from <code>".
3. In the owner lab the job page still says "Replaces crown from <code>".

---

## Every case list the clinic's own: Settings -> Case setup (sql/189)

**Built on `testing`. Migration sql/189 written, not applied.**

- **What:** Kevin, 2026-12-03: "All case lists are hard-coded today ... The
  clinic can't add or edit them and doesn't find them anywhere." Built on
  2.4.2's `useEditorCatalog` and "Other..." in every case list.
  - **Settings -> Case setup holds every case list** (`Settings/CaseSetupSection.tsx`):
    materials, implant systems (with their platforms), connections, Ti bases,
    scan bodies, how it is made (methods), design modes and machines. Each:
    **add** ("+ New" by name, and for materials, implant systems, Ti bases and
    scan bodies "Add from Wivo catalogue": grouped, materials by kind and the
    rest by maker, one click adds it at the end with its catalogue id, a
    ticked entry is already on the list, a hidden one is shown again),
    **edit** in place, **hide** (eye; "Show hidden (n)"; "Hidden: not offered
    for new jobs. Jobs that have it keep it."), **reorder** (up / down; the
    order is the order Add Job offers), remove (the clinic's own entries;
    Wivo's built-in connections, methods and design modes are marked "Wivo"
    and can only be hidden). Only the owner changes them (as the database
    allows: clinic_settings is the owner's, sql/019); anyone else sees them.
    The tooth chart, the work type mapping and the steps per work type stay.
  - **Wivo's built-in lists are the catalogue** (`DEFAULT_CATALOG`). A clinic
    that never saved a list starts with: its Settings -> Materials as its
    materials, its Settings -> Machines as its machines, and Wivo's implant
    systems, Ti bases, scan bodies, connections, methods and design modes, all
    shown (as before).
  - **The editor reads the clinic's lists** (Add Job, Edit job, the phone's
    New job; `ItemFields.tsx`): in the clinic's order, hidden entries left
    out, the clinic's own methods, connections and design modes as choices of
    their own. Wivo's catalogue materials are no longer offered after the
    clinic's own (2.4.2 did): Case setup adds them.
  - **"Add to your list?"** (`case/caseListOffer.tsx`): under a value typed in
    "Other..." (material, method, machine, implant system, platform of a
    system on the list, connection, Ti base, scan body, design mode), a small
    line `Add "Locator" to your list? [+ Add to list]`, only for the owner
    (`CaseListOfferProvider` in the desktop and phone roots; never in the
    Network form). The value goes on the clinic's list (a hidden entry of that
    name is shown again) and the field then has it chosen.
  - **Existing jobs keep their stored values.** Nothing touches a job. An item
    keeps its material id and label, a built-in key or the typed words; Edit
    job shows a hidden entry as chosen, and a Wivo catalogue material an old
    job chose before the clinic had its own list (editorLists adds the
    catalogue, hidden, for that only).
- **ONE materials list** (and one machines list):
  - Settings -> Materials and Settings -> Machines now draw the same cards as
    Case setup (`MaterialsListCard`, `MachinesListCard`), "One list with
    Settings -> Case setup: a change here is a change there." An add in either
    is in Add Job's list, and the other way round.
  - **Storage, no new column:** every list in `clinic_settings.pricing.caseCatalog`
    (the sections older builds know keep their shape: materials,
    implantSystems, tiBases, scanBodies, mapping; new: connections, methods,
    designModes, machines, and `listed`); the SHOWN materials and machines, in
    order, in `clinic_settings.materials` / `machines` as before. This build
    writes the catalog and both columns in one save (`withCaseLists` in
    stores/useSettings), so every older build's Settings -> Materials, job
    page buttons, price rows and stock read the one list. A rename moves the
    material's prices (and a machine's capsule mark and default) to the new
    name. `settings.materjalid` / `masinad` stay the shown names, so prices,
    stock and the job page read them unchanged.
  - **Migration of what is there (in the app, on read; written at the first
    save):** Settings -> Materials' names first, shown, each on its saved Case
    setup entry if there is one (its id, kind, methods, stock link kept;
    a catalogue name keeps the catalogue id, as 2.4.2); then every other saved
    Case setup material as it was (the clinic's own and the changed ones
    shown, archived ones hidden); Wivo's catalogue entries exactly as they
    came (frozen by 2.4.x's first save of Case setup, never chosen by the
    clinic) are kept HIDDEN, so nothing is lost and they do not flood
    Settings -> Materials and the price table. Pure: `shared/case/caseLists.ts`
    (`clinicLists`, `mergeColumn`).
  - **Older builds (2.4.x) keep working**, both ways:
    - they read `materials` / `machines` (the shown names) and their Case setup
      reads `caseCatalog`'s known sections, hidden entries as archived;
    - their Settings -> Materials writes only the column: `listed` (the column
      as 2.4.3 last wrote it) tells what changed: a name added is shown on the
      one list, a name taken off is HIDDEN (never deleted), one name changed in
      place renames the same entry; their Case setup writes only the catalog:
      an entry added is shown, one archived hidden;
    - their price changes write `pricing` from their own copy without the new
      sections: **sql/189's trigger keeps them** (below). Decided: a trigger,
      as sql/185 does for `calendar`, rather than a second key, because an
      older build drops every key of `caseCatalog` it does not know whatever
      its name.
- **Migration sql/189** (`sql/189_case_lists_keep.sql`):
  `clinic_settings_keep_case_lists()`, before every update of clinic_settings:
  `pricing` written without `caseCatalog` while the row had one keeps it (a
  build before 2.3), and `caseCatalog` written without a section the row had
  keeps that section (2.4.x). A key that is sent, null included, is taken as
  sent; 2.4.3 always sends every section. No new table, no permission change,
  `lock_anon_functions()`, ASCII only.
- **Tests:** 422 files, 5 030 tests green; both typechecks clean.
  - `shared/case/caseLists.test.ts` (23): the start lists; migrating 2.4.x
    (column first, every saved entry kept, untouched catalogue entries hidden,
    the read back the same); an older build's add / removal / rename in the
    column and add / archive in Case setup; machines the same way; order kept
    with the hidden in place; built-ins kept whole; words and values; "Add to
    your list?" for every kind; the catalogue grouped, one click, show again;
    old jobs' hidden and catalogue materials still found.
  - `stores/caseListsStore.test.ts` (5, the real store): an add in Settings ->
    Materials is in Add Job's list and Case setup; an add from Add Job / Case
    setup is on Settings -> Materials, the clinic gets the catalog and both
    columns with `listed`; hide; a rename moves the price; an older build's
    column add arriving from the clinic.
  - `Settings/caseSetup.test.tsx` (7): every list drawn, the clinic's order,
    hidden behind "Show hidden", Wivo marks, up / down at the ends, "+ New"
    on all eight and the catalogue on four, read-only for a non-owner;
    Settings -> Materials / Machines the same cards.
  - `case/caseListOffer.test.tsx` (7): the offer for every kind, only with the
    owner's context, never for a value on the list; the clinic's own method a
    choice of its own; hidden material / machine / connection not offered but
    shown chosen on an old job; an old job's catalogue material shown chosen.
  - `dev/caseLists.browser.test.ts` (headless Edge on the job preview, the real
    store; skipped without a browser): catalogue click, "+ New", edit, hide,
    move up; Settings -> Materials the same list in the same order and the
    column the shown names; Edit job's material list that list without the
    hidden one; a machine typed under "Other...", "Add to list", then on
    Settings -> Machines.
  - PGlite `sql/test/caseListsKeep.test.ts` (9): 2.4.3's save as sent; 2.4.2's
    price change keeps the new lists and `listed`; a build before 2.3 keeps the
    whole catalog; a key sent (null too) is taken; the column alone as sent; a
    row without a catalog untouched; a worker and another clinic change
    nothing; the read-only check ok, and finds a database without 189.
  - `typedValues.test.tsx`: the material list is the clinic's, no catalogue.
  - `sql/checks/schema_check.sql` and `trigger_check.sql` regenerated.
- **Screenshots** (`ONLY=caselists- npm run job:shots -- <dir>`, job preview
  `?lists=demo`, dev/previewCaseLists): caselists-light / -contrast /
  -catalogue / -hidden / -new / -materials / -machines / -phone,
  caselists-offer-light / -contrast.

**Kevin, to apply (test copy first, on its own, after 188)**
1. `sql/189_case_lists_keep.sql`, then `notify pgrst, 'reload schema';`.
2. `sql/maintenance/check-case-lists-keep.sql`: every `ok` true; the last row
   counts the clinics whose lists 2.4.3 has saved (0 right after applying).

**Kevin, to test (`npm run dev:test`, as the owner)**
1. Settings -> Materials: the list as before (your names first). Settings ->
   Case setup: the same materials, then any Case setup material you had saved;
   "Show hidden" lists Wivo's catalogue entries 2.4.x had frozen.
2. Case setup -> Materials: "Add from Wivo catalogue", click one: it is at the
   end, ticked in the catalogue. "+ New material", type, Add. Move it up. Hide
   one. Settings -> Materials: the same list, same order, the hidden one gone;
   Prices -> Price by material has a row for the new one.
3. The same on implant systems (a platform added in the platforms field),
   connections (+ New "Locator", hide one of Wivo's), Ti bases, scan bodies,
   methods, design modes, machines (Settings -> Machines shows the change).
4. Add Job: each list is yours, in your order, nothing hidden. Choose
   "Other..." on the machine and type one: `Add "..." to your list?` -> Add to
   list: chosen, and on Settings -> Machines. The same for a material, a
   connection, a design mode.
5. Edit job on an older job with a material or machine you have now hidden: it
   shows as chosen; saving the job without touching it changes nothing.
6. Signed in as a technician: no "Add to your list?"; Case setup is read only.
7. An installed 2.4.2 against the test copy: Settings -> Materials shows the
   shown names; add one there, then open 2.4.3: it is on the one list. Change a
   price in 2.4.2: 2.4.3's connections, methods and machines are still there.

## A due date per step (sql/190)

**Built on `testing`. Migration sql/190 written, not applied.**

- **What:** Kevin, 2026-12-03: each step of a job's flow can have its own due
  date, proposed backwards from the job's due date, shown on the flow, the
  board card and the phone, red when overdue; an overdue step moves the
  ready-date estimate and tells the step's people and the owner once.
- **Stored** (`job_stage`, sql/190): `due_at` (a moment, as `jobs.valmis_aeg`:
  a date and an optional time, 17:00 when none is given, as Add Job does for
  the job), `due_manual` (set by hand), `due_told_at` (the overdue notice
  went). `job_stage` is still written only by database functions; the dates
  are read with the job (`job_stage_select`), never by another clinic or a
  partner organisation.
- **The proposal** (pure, `shared/schedule/stepDue.ts`): each open step is due
  when the earliest step after it on any of its items' paths must start; the
  last step of a path at the job's due date. A step starts its expected time
  before it is due, in the lab's working hours (Settings -> Calendar & mode;
  calendar hours without them), so a weekend is stepped over, parallel
  branches are planned each on its own and a combined node (one step for
  several items) is due before the earliest step after it on any of them.
  Expected time, the first of: the lab's typical time for the step, kind and
  item count (`step_plan_hours()`, the same lab-wide medians the estimate
  uses: work median plus the step's median wait, else the lead median; at
  least 5 done steps of 180 days, outliers out); the clinic's "usually
  takes"; else, **decided**, as long as the job's known steps on that path
  take on average, never more than they leave of the time from now to the due
  date, shared evenly by the unknown ones; with no step known at all, the time
  from now to the due date **spread evenly**. A proposed date is rounded down
  to the quarter hour (the job's own due date never). A proposal may fall
  before now when the due date leaves too little time: it is shown red at
  once, never moved.
- **Manual vs proposed (decided):** a date typed in a step's editor is set by
  hand and is never replaced: not by a new proposal, not when the job's due
  date moves. Every other date is the proposal's: in Add Job and in Edit flow
  it follows the job's due date and the flow live; "Use the proposed date
  (…)" gives a hand-set date back. When the job's due date changes (any build,
  any screen), a database trigger (`jobs_shift_step_dues`) moves every
  proposed date of a step not done and not skipped by the same working time
  (it keeps its working-hours distance before the job's due date,
  `lab_sub_seconds`); the job's due date cleared takes the proposed dates
  away. No question asked: the hand-set dates are exactly the ones that stay.
- **Where the dates are set:**
  - Add Job: the flow on step 2 (node editor: who, skip, … and now the due
    date) and step 3 (where the due date is chosen: the flow shows each
    step's proposed date and a node opens its date alone). `create_job`'s
    flow carries `due_at` / `due_manual` per node; the job_stage insert
    trigger (`job_stage_due_keep`) reads them from the flow being made, so
    sql/159's own insert trigger is unchanged. The phone's New job the same.
  - The job page: Edit flow proposes the dates, a node's editor sets one by
    hand, Save sends every node's date (`save_job_flow`, redefined from
    sql/162: a node sent with `due_at` gets it, a node sent without keeps
    its own, a node turned into another step keeps the replaced node's date).
    "Plan step dates" opens Edit flow with the proposal for a job with a due
    date whose open steps have none yet.
  - Edit job: setting the due date of a job whose open steps have no dates
    yet saves the proposal (`set_job_step_dues`, whoever may change the job's
    steps; anyone else: nothing happens). Steps that have dates follow the
    new due date in the database.
- **Shown:** each node of the flow (job page, Edit flow, Add Job): "Due 4 Dec
  17:00", or in red "Overdue · 3 Dec 15:00" when passed and the step is not
  done (the full date and "Set by hand" on hover); none on a done or skipped
  step. The board card: the current step's date ("Milling · due …", red
  "Milling overdue · …"), for flow jobs and for jobs made before the flow (the
  step at the job's status). The phone: the job screen's list and each own
  job's row on Home the same.
- **The estimate** (`ready_estimates` / `job_ready_estimate` redefined, two
  more columns `from_due`, `overdue_steps`; older builds read the columns
  they know): a step with no history and no "usually takes" but a due date is
  no longer "not enough history": it takes the working time from the date of
  the step before it (or the job's creation) to its own, less what it has
  had since it became current. An overdue step not done is never assumed done
  before now, and the steps after it keep their own time after it, so the
  estimate moves later by the delay and the amber "Ready ~N days late"
  follows. The job page says in red "1 step is past the due date". Still
  owners and admins only (sql/186).
- **Overdue notice** (`step_due_reminders()`, pg_cron every 15 minutes as
  sql/145's delivery reminders, where the project has pg_cron): a step not
  done, not skipped, of a job not deleted, past its date: its people and the
  clinic's owners, once (`due_told_at`), kind `step_overdue` (the job's code
  and the step's key; nothing about the patient; only profiles of the job's
  own clinic, never a partner). A date moved into the future may be told
  again when it passes; a date set or moved to a moment already past is not
  told (whoever set it sees it red). The bell: "Milling on job X is past its
  due date"; the e-mail subject in `notifySender.ts` (deploy
  `send-notifications` for it: until then the e-mail says "New files on job
  X", the fallback for a kind it does not know). The push says "New
  notification" (no job, as every push).
- **Old builds:** they never read the new columns. Nothing they do wipes a
  date: `job_stage` has no write policy; their Edit flow sends no date, so
  every kept node keeps its own, and a node they turn into another step keeps
  the date of the one it replaces; their due date changes move the proposed
  dates in the database. Their bell shows a `step_overdue` notice as "New
  question on job X" (the text they give a kind they do not know).
- **Who reads what:** `step_plan_hours()` is lab-wide medians with no person,
  job or count, for anyone who may make a job or change its steps (jobs.write,
  pipeline.write, owners, organisation admins); the ready estimate stays
  owners and admins only.
- **Migration sql/190** (`sql/190_step_due_dates.sql`): the three columns and
  an index; `job_stage_due_keep` (before insert or update of `due_at`);
  `lab_sub_seconds`; `jobs_shift_step_dues` (after update of `valmis_aeg`);
  `set_job_step_dues(uuid, jsonb)`; `save_job_flow` redefined (sql/162's
  body, plus the dates); `step_plan_hours()` (stable); `notification_kind_valid`
  with `step_overdue`; `step_due_reminders()` and its pg_cron job
  `wivo-step-due-reminders` (`4,19,34,49 * * * *`); `ready_estimates` and
  `job_ready_estimate` dropped and made again with `from_due`,
  `overdue_steps`. Internal helpers revoked; `lock_anon_functions()`. No new
  table. ASCII only.
- **Tests:**
  - pure `shared/schedule/stepDue.test.ts` (16): working time both ways over a
    weekend; a line of steps in working hours; parallel paths; a combined
    node; no step known (even spread); unknown steps at the known average and
    within what is left; nothing left; done and skipped left out; a step of a
    job made before the flow; quarter-hour rounding; the step's expected time
    (stats by kind, "usually takes", none); manual / done / skipped kept by the
    proposal; overdue; the board's current step date.
  - `shared/workflow/flow.test.ts` (+4): a row's date through Edit flow and
    back in the payload; a node whose date is not known sent without one (as
    an older build); set by hand and given back; a rebuild keeps a hand-set
    date. `shared/schedule/readyEstimate.test.ts` (+1).
  - PGlite `sql/test/stepDueDates.test.ts` (19): read with the job, no write
    for anyone, nothing for another clinic or the partner; create_job's dates;
    an older build's Edit flow keeps every date and a re-stepped node keeps
    its date; this build sets, sets by hand, clears; nonsense refused before
    anything is written; set_job_step_dues who may (owner yes; a viewer, a
    step's person, another clinic, anon no), audit, a done step kept, another
    job's step refused; the due date moved in working hours (and over a
    weekend), a hand-set date stays, cleared takes the proposed ones; working
    time backwards; plan hours (no person; who may read them); the estimate
    with a step's date and an overdue step (moves by the delay,
    `overdue_steps`); the notice once to the step's people and the owner, not
    for a date set in the past, again after moved and passed, not for done,
    skipped or deleted, another clinic's only to its owner, the partner
    nothing; nobody runs the reminder; pg_cron's schedule; the read-only check.
  - screens `components/flow/stepDueScreens.test.tsx` (10): the flow's dates
    (red with "Overdue", plain, none on done), no date = the old height; the
    phone's list; the node editor (proposed, by hand with "Use the proposed
    date", step 3's date alone, no job due date); the board chip and the
    card; the estimate's overdue line and "from step due dates".
  - `lib/releaseMinimum.ts`: `step_plan_hours` is a read.
  - `sql/checks/schema_check.sql` and `trigger_check.sql` regenerated.
- **Screenshots** (`ONLY=stepdue- npm run job:shots -- <dir>`; the preview's
  dates are relative to now, dev/previewStepDues): stepdue-job-light /
  -contrast (the flow with an overdue and a hand-set step, the estimate's red
  line), stepdue-editflow (a node's date in Edit flow), stepdue-card /
  -card-contrast, stepdue-phone, stepdue-addjob (the dates proposed),
  stepdue-addjob-editor (step 3: the date alone).

**Kevin, to apply (test copy first, on its own, after 189)**
1. `sql/190_step_due_dates.sql`, then `notify pgrst, 'reload schema';`.
2. `sql/maintenance/check-step-due-dates.sql`: every `ok` true (the pg_cron
   row needs pg_cron, as sql/170's update check); the last row counts the
   steps with a date (0 right after applying).
3. Deploy `send-notifications` for the e-mail subject (optional; without it
   the overdue e-mail's subject is the generic one).

**Kevin, to test (`npm run dev:test`)**
1. Settings -> Calendar & mode: working hours on (e.g. Mon-Fri 08-16).
2. Add Job with two items (a crown and veneers), a due date in three working
   days: step 3 shows each step's date, backwards from the due date, the
   weekend left out; the last step at the due date. Click a step on step 3:
   only its date; change it: "Set by hand"; "Use the proposed date" gives it
   back. Change the job's due date: the other dates follow, the hand-set one
   stays. Create: the job page shows the same dates.
3. Edit job: move the due date one day later: every proposed step date moves
   one working day, the hand-set one stays. Clear the due date: the proposed
   dates go.
4. An older job with a due date and no step dates: "Plan step dates" -> Edit
   flow with the dates -> Save flow. Or Edit job, set its due date: the dates
   appear.
5. Set a step's date (by hand) a few minutes ahead and wait: within 15
   minutes the step's person and the owner each get one bell notice (and the
   e-mail if on); the step is red on the flow, on the board card and on the
   phone; the job page's estimate says "1 step is past the due date" and
   moves later. No second notice. Move the date to tomorrow: plain again.
6. As a technician without Edit flow: no "Plan step dates"; the dates show.
7. An installed 2.4.x against the test copy: Edit flow -> Save flow: the
   dates stay (look again in this build). Change the due date in 2.4.x: the
   proposed dates move.

## The release build refuses --refresh

`npm run release -- --clinic <id> --refresh` (or `--channel <c> --refresh`)
used to be read as an ordinary build. Now the build refuses it before it reads
anything and names the two commands that make a new list for the published
release (docs/RELEASE.md §6 and §6a):

```
npm run release:sign -- --clinic dentiks --refresh
npm run release:publish -- --clinic dentiks --refresh
```

scripts/release.mjs `build()`; test in scripts/releaseTool.test.ts ("the build
refuses --refresh"). No migration. hotfix-2.4.2 had no commit for this, so it
was built here.

**Kevin, to test:** `npm run release -- --clinic dentiks --refresh`: it stops
at once with the two commands; nothing is built.

## A shared framework (bar), steps 1–4 (docs/PLAN-FRAMEWORK.md, Release A part 1)

A framework (a metal / titanium bar) is a case item of its own, shared by
several items: chosen once, priced once as its own line, its own steps first
and then shared with its items. **No migration**: the bar is a work item with
one new key, `"framework": { "on": [item ids] }`, kept by every build (older
builds read it as an ordinary item of its work type). Four commits:

1. **The model, pure** (shared/case/framework.ts): makeBar, setBarItems,
   removeBar, settleFrameworks, frameworkProblems, askExistingBar,
   sameBarOffer, canBeOnBar; `'framework'` restoration, UNDER /
   takesNoTooth (a bar lies under its items, never owns a tooth); a stored
   `framework` reads back key for key (legacy.ts, jobEdit itemsToStore).
   Checked by reading (§15): the released builds' item editor
   (JobDetail/WorkItemsField.tsx on `hotfix-2.4.2`) changes an item as
   `{ ...item, ... }` everywhere, so it keeps `framework`.
   The plan's open questions are docs/OPEN-QUESTIONS.md 33–40.
2. **The price list and the quote**: WorkType.raam (Settings → Prices
   "Framework (one for several items)", a price required) and raamValik
   ("Stands for option", pre-filled from the option's price, unit and cost);
   the catalogue's five framework entries (Titanium bar, Metal bar, Zirconia
   framework, CoCr framework, PEEK bar); quoteJob prices a bar from its type
   only, once (per job, or per unit of its span with tiers, the rush on it),
   never by material or €/tooth: no type price is "no price in the price
   list". One invoice line for the bar.
3. **The case editor** (Add Job, Edit job, the phone's Add Job): "Which items
   are on this bar?", "Same bar as …?", "Is this on the existing bar
   (15–11)?", "Remove the bar too?", Edit bar (tick / untick, Remove bar),
   Add bar, the option shown as "Metal bar (one bar for several items)", the
   bar's line under its teeth on the map (both views), its row in Case
   details ("Under …") and "On the bar 15–11" on its items.
4. **The steps** (shared/workflow/frameworkFlow.ts): the bar's own steps (its
   type's template without the final step, else the job's up to its first
   milling or printing step), then one shared node per later step for the
   bar and its items; rejoinBar for an existing job's Edit flow (a done node
   never changed). Step due dates (sql/190) plan through the bar unchanged.

Not yet (steps 5–8): Edit job's warning when the bar's own steps are done,
the price line and the invoiced cases, the job page's "update the steps",
[Fix the bar] for what an older build changed, the History label; the job
page, the print / PDF, the board chip, the patient card's mouth, the case
history layer and option pay rules; "Make one bar" on existing jobs; Network
order version 4 (sql/191).

Tests: 432 files, 5 187 tests green (from 425 / 5 081), both typechecks
clean. Screenshots: `STATES=framework-which-items,framework-same-bar,framework-edit-bar,framework-existing,framework-last-item,framework-map-line npm run chart:shots`.

**Kevin, to test (on the test copy, nothing to apply):**
1. Settings → Prices → Add from catalogue → Frameworks → Titanium bar. Its
   card: "Framework (one for several items)" on; "Stands for option" → Metal
   bar (with the option in the library: its price is taken when the type has
   none); clearing the price is refused, "A framework needs a price".
2. Add Job: an implant bridge 15–13 and crowns 12, 11. Add bar (the legend,
   or with 12 selected in the selection bar): tick both, the span says
   "15–11 · 5 units" and the price; Save. The map shows a line under 15–11;
   Case details has the bar's own price line and "Under …".
3. Add a crown 16: "Is this on the existing bar (15–11)?" Yes: the bar is
   16–11. Add a crown 24 and pick Metal bar in its options: "Same bar as …?"
   (a new bar is a choice, never an accident). A crown on 36: greyed in the
   dialog, "On the other jaw".
4. Edit bar (the line on the map, or the bar's row): untick everything, Save:
   "The bar is on no item now. Remove the bar too?"
5. The case flow under the chart: the bar's own steps beside the items', then
   Layering / Glaze / Done one node for the bar and its items; create the
   job: the job page's flow shows the same nodes.
6. The job's price: the bar once, by its type; the invoice for it: one
   "Titanium bar · teeth 15–11" line.
7. An installed 2.4.x on the test copy: open that job, change a crown's note
   in Edit job and save; in this build the bar is still there with its items.

## A shared framework (bar), steps 5–6 (docs/PLAN-FRAMEWORK.md, Release A part 2)

Release A's last two steps: a bar on an existing job in Edit job, and the
read side and pay. **No migration.** Two commits:

5. **Edit job on an existing job** (JobDetail/frameworkEdit.ts, pure;
   FrameworkEditParts.tsx):
   - the bar's own steps done (its nodes with none of its items, e.g. its
     Milling) and its items, teeth or type changed: on Save, "The bar's
     Milling is already done · Milling done 2 Dec, Kadri" with **[Remake the
     bar]** (the change saved, then the remake form on the bar with its
     reasons and cost) and **[Make a new bar]** (a new bar item on the items
     it is on now; the old one keeps what it was made as, on no item, and
     "Remove it too?" follows). A done bar removed: [Remove the bar]
     [Cancel]. A job made before the flow never asks (its bar has no steps of
     its own);
   - the bar's price line under the price, with payments.read: "The bar's
     price (Titanium bar 15–13): 720 € → 432 € (5 → 3 units)", **[Use the new
     price]** moves the job's price by the difference, only on that click. On
     an invoice: higher, **[Bill the difference]** (a revision with the
     difference as its price, done, paying nobody: its own invoice line);
     lower, the invoice named for a credit note;
   - an older build's change (a stale span, an item gone, an item on two
     bars): "The bar was changed in an older version of Wivo: 15–11 is
     stored, its items cover 15–12" with **[Fix the bar]**; opened and saved
     unchanged still writes nothing;
   - the job page's flow: "The bar's items changed: update the steps" with
     [Update the steps] (Edit flow with rejoinBar: an item taken off leaves
     the shared nodes not done, a new bar gets its own steps; done nodes never
     change); Edit job's flow card says the steps follow after saving;
   - History: "Items on the bar changed" (`auditField.framework`), proved on
     sql/114 in PGlite (made, changed, removed).
6. **The read side and pay**: the job page and its print say the bar once,
   "15–11 · 5 units · Under Implant bridge 15–13, Crown 12, 11", and "On the
   bar 15–11" on its items (the Mouth map's rows too); the PDF's static map
   (lib/mouthMapSvg) draws its line; one chip for the bar on the board card,
   the job page and the phone ("Titanium bar 15–11", its designer else the
   technician); the patient's mouth draws it as a line and never gives it a
   tooth (mouthToday), so "Replace the existing …?" is never about a bar;
   an "Only with option Metal bar" pay rule pays the bar once (per job once,
   per tooth its span) and no longer its items; step pay counts it once (the
   bar's own Milling at its type's rate for its span, a merged Layering node
   of bar + 2 items one line), with no change to sql/155.

Deviations (the plan's "Built:" notes): Make a new bar leaves the old bar on
no item (not on the items "not moved"); the History label is
`auditField.framework`; the invoice is named, not linked, for a credit note;
the bar's chip names the bar's designer or the technician, not the people of
its current step.

Tests: 434 files, 5 230 tests green (from 432 / 5 187), both typechecks clean.
Screenshots: `ONLY=framework- npm run job:shots` (?job=framework, &bar=damaged,
&bar=unticked, &invoiced=1): framework-edit-done, framework-edit-price,
framework-edit-invoiced, framework-fix, framework-steps-off,
framework-steps-updated, framework-job-page, framework-mouthmap,
framework-card.

**Kevin, to test (on the test copy, nothing to apply):**
1. Make the job of steps 1–4's test (implant bridge 15–13, crowns 12, 11,
   Titanium bar under both), with a flow. Mark done the bar's Design and its
   Milling (or Printing) on the job page.
2. Edit job → Edit bar → untick the crowns → Save: "The bar's Milling is
   already done" with the date and who. Cancel: nothing saved. Save again →
   Remake the bar: the job is saved and the remake form opens with the bar
   and "Remake the bar: …"; give a reason and cost, save it.
3. Again on a fresh copy of the job: Make a new bar → "The old bar is on no
   item now. Remove it too?" → Keep it; Case details shows the old bar "On
   no item" and the new one under the bridge; Save (no question again).
4. Under the price (with Payments): "The bar's price … 720 € → 432 € (5 → 3
   units)"; the price does not change until Use the new price.
5. Put the job on an invoice, then Edit job, add a tooth to the crowns: Bill
   the difference → save → a new invoice offers the difference as its own
   line; take a tooth off instead: the invoice is named for a credit note.
6. On the job page after saving step 2: "The bar's items changed: update the
   steps" → Update the steps → Edit flow: the crowns have their own
   Layering / Done, the bar and the bridge share theirs; the done nodes as
   they were; Save flow.
7. History tab: "Titanium bar …: Teeth … → …, Items on the bar changed".
8. Pay: a rule "Only with option Metal bar" for the technician (Titanium bar
   standing for Metal bar): one line for the bar; step rates: the bar's
   Milling paid once for its 5 units.
9. Patient card → Mouth today: the bridge and crowns in their colours, the
   bar a line under them; Add Job for that patient, a crown on 12: "Replace
   the existing crown?" names the crown.
10. An installed 2.4.x: change the crowns' teeth in its Edit job and save;
    in this build Edit job shows "The bar was changed in an older version"
    and Fix the bar mends it.

## A shared framework (bar), steps 7–8 (docs/PLAN-FRAMEWORK.md, Releases B and C)

The last two steps: existing jobs, and Network orders. Step 7 has no
migration; step 8 is **sql/191**, the plan's only one. Two commits:

7. **"Make one bar" on existing jobs** (JobDetail/makeOneBar.ts, pure; §10):
   a job made before bars with the framework option (Metal bar) on two items
   or more, one jaw, and a framework type standing for it, stays exactly as
   it is; the job page says "Metal bar is on 2 items (Implant bridge 15–13,
   Crown 12, 11). They can share one bar of Titanium bar, priced once." with
   **[Make one bar]**, which opens Edit job with the bar proposed (makeBar on
   those items, the option taken off them) over the stored case: nothing is
   saved until Save. Edit job offers it too. Under the price: "Now: Metal bar
   on 2 items, 900 €. As one bar (Titanium bar 15–11): 720 €." with [Use the
   new price] (only on a click); on an invoice [Bill the difference] or the
   invoice named for a credit note (step 5's tools). Steps follow through the
   job page's "update the steps". Items on both jaws: one offer per jaw. The
   repricer never converts (test).
8. **Network order version 4** (sql/191, shared/network/order.ts; §11): an
   item may be a bar on the order's other items by their place
   (`"framework": { "on": [0, 1] }`, kind `framework`, its teeth their union,
   one jaw, a framework type). The catalogue says `order_version` 4 and marks
   framework types (`framework`, `framework_option`). The estimate and the
   Accept price price the bar once by its type. Accepting maps the places to
   the new job items' ids; the flow gives the bar its own steps, then one node
   with its items. The client's form has Add bar / Edit bar only for a clinic
   whose catalogue says 4, and sends version 4 only for a case with a bar
   (any other case stays version 3). Both sides show the bar's row ("15–11 ·
   5 units · Under …") on the case map.

Deviations (the plan's "Built:" notes): the catalogue also carries
`framework_option`, so picking the option on the client's side makes a bar as
on the clinic's; a malformed `on` that reached the database anyway is left
out on accepting (never trusted), not refused there (it is refused when the
order comes in); a v4 order without a bar is never sent (version 3 instead);
"Make one bar" with items on both jaws is one offer per jaw, never one bar
across them.

**Migration sql/191_order_framework.sql** (ASCII; redefines
`order_case_problem`, `client_order_estimate`, `client_catalog`,
`client_new_order`, `accept_order_case`, `quote_client_order`, each from its
latest migration, sql/158 / sql/163; no new table; ends with
`lock_anon_functions()`; schema check regenerated). Kevin's steps, on the
test copy only:
1. SQL Editor: paste sql/191_order_framework.sql whole, run.
2. Then, as a separate query: `notify pgrst, 'reload schema';`
3. Deploy the Edge Function `network-client` (its generated
   `_shared/generated/order.ts` now knows version 4):
   `supabase functions deploy network-client --project-ref <test copy ref>`.
4. Read-only check: paste sql/maintenance/check-order-framework.sql. Expect
   `takes_v4 = true`, `framework_types` = the clinic's framework types,
   `bars_broken = 0`.

Tests: 437 files, 5 273 tests green (from 434 / 5 230), both typechecks clean.
New: makeOneBar.test.ts, sql/test/networkFramework.test.ts (PGlite: v4
accepted with the new ids and the flow, the bar priced once, every refusal,
a malformed `on` left out, v3 unchanged, another clinic sees and accepts
nothing, a database before 191 refuses v4 by name, the read-only check),
lib/orderFramework.test.ts, shared/network/order.test.ts (v4),
networkCaseBuilder.test.tsx (bars), jobEditScreens.test.tsx.
sql/test/orderCases and orderImplants now expect `order_version` 4.
Screenshots: `ONLY=framework-make-one-bar npm run job:shots` (?job=oneBar);
`ONLY=framework- npm run network:shots` (?bars=1): framework-network-order,
framework-network-builder.

**Kevin, to test:**
1. (Step 7, nothing to apply.) A job with Metal bar on two items made before
   bars (on the test copy, or make one: pick Metal bar on two items while no
   type stands for it, then add Titanium bar standing for Metal bar). Job
   page: the offer; Make one bar → Edit job with the bar and "Now … As one
   bar …"; Cancel: nothing changed; again → Save: one bar, the items without
   the option, the price unchanged until Use the new price. On an invoiced
   job: Bill the difference / the credit note. Job page: "update the steps".
2. Settings → Prices → Reprice: such a job is priced with the option on each
   item, never converted.
3. (Step 8, after the steps above.) As a Network client of the test copy: new
   order, implant bridge 15–13, crowns 12, 11, Add bar → tick both → the
   estimate has the bar once; send. As the clinic: the order shows the bar
   "Under …"; Accept → the job has the bar on both items, its own steps then
   shared ones; the price the bar once.
4. A clinic not yet on 191 (or before deploying the function): the client
   has no Add bar; an order sent again with a bar says "This clinic does not
   take a shared bar yet"; a case without a bar goes in as version 3.

---

## Treatment plans: Kevin's test feedback A–G (2026-12-04)

Everything in docs/PLAN-TREATMENT-PLAN.md §16, one commit per group on
`testing` (8fe4673 to the commit with this entry). Decisions Kevin still has:
docs/OPEN-QUESTIONS.md 41 to 44 (whose PIN unlocks the kiosk; visit fees,
D2, held with the answer; a partner's turnaround from its Network profile;
the service editor's five defaults). Q33, Q34 and Q40 (bars) are decided
and recorded there and in docs/PLAN-FRAMEWORK.md §6.2 and §16.

**Migrations (written, never applied), in this order, on the test copy
(`jhqyvancrzykxhzwnost`, now at 191) only. Each in its own query in the SQL
Editor, then `notify pgrst, 'reload schema';` as a separate query, then its
read-only check (every row `ok = true`):**

1. sql/192_kiosk_pin.sql: `staff_pins` (salted hash only, no grants, RLS,
   MFA policies), `set_my_pin`, `my_pin_set`, `check_my_pin`. Check:
   sql/maintenance/check-kiosk-pin.sql.
2. sql/193_plan_pay_shares.sql: a plan visit's `visit_type`; a step's
   `pay_pct`, `wait_unit`, `wait_n`; `treatment_plan_schedule`,
   `accept_treatment_plan` (hint `pay_pct_sum`) and
   `new_treatment_plan_version` redefined. Check:
   sql/maintenance/check-plan-pay-shares.sql.
3. sql/194_plan_reschedule.sql: `reschedule_plan_payments`, the payments
   guard, `invoice_plan_payment` (instalments), the audit action
   `plan_schedule`. Check: sql/maintenance/check-plan-reschedule.sql.
4. sql/195_order_bar_implant.sql: `client_order_estimate` and
   `client_catalog` (a bar priced per implant, Q34). Check:
   sql/maintenance/check-order-bar-implant.sql.

**Deploy (test copy only), after the migrations:**
- `supabase functions deploy public-booking --project-ref jhqyvancrzykxhzwnost --no-verify-jwt`
  (shared/portal/publicQuote.ts changed: A5's "from … / tooth").
- `supabase functions deploy network-client --project-ref jhqyvancrzykxhzwnost`
  (its generated order.ts has the catalogue's new `framework_unit`; a type
  only, the catalogue already passes through).

Dentiks is not touched, and nothing uses "Set up database updates".

Tests: 444 files, 5 349 tests green, both typechecks clean. New in this
round: sql/test/kioskPin, planPayShares, planReschedule, orderBarImplant
(PGlite, each with its read-only check); shared/plan/feedback.test.ts,
Settings/serviceEditor.test.tsx, lib/barPerImplant.test.tsx.

**Kevin, to test (after the steps above):**
1. Settings -> Security: set a 4-digit PIN. A plan -> Show to patient:
   Present (Back to plan, Choose this option, quick tweaks re-present after
   a pause). Hand the tablet to the patient: no doctor controls; Doctor ->
   the PIN (five wrong: locked 5 minutes) or the password.
2. A service of 3 visits with empty waits makes 3 visits; titles are not
   doubled; the patient's view is readable in Contrast.
3. Visits & payment: Paid here % per visit (must add up to 100), waits in
   hours to months, each visit's type, the lab hint (3 jobs at least) next
   to a lab wait only.
4. An item: material, framework (bar) with its price, shade A1 to D4, who
   makes it.
5. An accepted plan: Change the schedule -> the rest at once, or a part in
   6 instalments; the audit log has `plan_schedule`; invoice an instalment.
6. Settings -> Patient price list: the new service editor.
7. Settings -> Prices: a framework type -> Priced -> Per implant. A job with
   an implant bridge (2 implants) and crowns on one bar: the bar is
   2 x its price. As a Network client: the estimate and "/ implant" agree.

---

## Treatment plans, round 2: decisions 41–44, test findings T1–T9, smile preview v1, themes (2026-12-04)

One commit per part on `testing`, 0df4793 to the commit with this entry:
Q41–44 recorded and public-booking's `verify_jwt` (0df4793), the kiosk
unlocked by a colleague's PIN (8fc9975), Accept without the authenticator
code (T9, 71b5162), the booking fee credited (D2, f3d0825), the Latvian list
(docs/i18n/PLAN-LATVIAN.md, 81bb853), the discount above the maximum (T1,
01254c7), the buttons after Accept and on navy (T3, T4, 0b028d4), the item
card (T6, T7, d10a236), the plan's jobs (T5, 1ed091b), the smile preview
(T8, cf06bcd), the themes (H, d1ab229), the second screen by QR code (T2,
a40a0af, a965de3).

**Migrations (written, never applied), in this order, on the test copy
(`jhqyvancrzykxhzwnost`, now at 195) only. Each in its own query in the SQL
Editor, then `notify pgrst, 'reload schema';` as a separate query, then its
read-only check (every row `ok = true`):**

1. sql/196_clinic_pin_unlock.sql: any colleague who may write plans unlocks
   the kiosk (and the idle Accept screen) with their own PIN, audited by
   name. Check: sql/maintenance/check-clinic-pin-unlock.sql.
2. sql/197_accept_without_code.sql: Accept needs no authenticator code
   unless the clinic turns it on; cancelling after a payment and deleting
   still ask. Check: sql/maintenance/check-accept-without-code.sql.
3. sql/198_plan_booking_fee.sql: an online booking fee credited against
   the plan's first payment. Check: sql/maintenance/check-plan-booking-fee.sql.
4. sql/199_plan_discount_override.sql: the owner or an admin above the
   clinic's maximum, with a reason, audited. Check:
   sql/maintenance/check-plan-discount-override.sql.
5. sql/200_plan_jobs_setup.sql: the bell notice for a plan's job,
   `plan_jobs()`. Check: sql/maintenance/check-plan-jobs-setup.sql.
6. sql/201_natural_shade.sql: `patients.natural_shade`. Check:
   sql/maintenance/check-natural-shade.sql.
7. sql/202_plan_screens.sql: `plan_screens` (the code's hash only, 2 hours,
   revocable), the PC's start/push/stop, the device's read/choose (service
   key only), the audit action `plan_screen`, in the realtime publication.
   Check: sql/maintenance/check-plan-screens.sql.

**Deploy (test copy only), after migration 7:**
- `supabase functions deploy plan-screen --no-verify-jwt --project-ref jhqyvancrzykxhzwnost`
  (new; the patient's device has no token, so the gateway check is off,
  as in config.toml).

No other function changed in this round. Dentiks is not touched, and
nothing uses "Set up database updates". After pulling: `npm install` (new
dependency `qrcode-generator` 2.0.4, MIT, for the QR code).

**The second screen needs the test site built from this `testing`:** the
QR code opens `https://wivo-test.pages.dev/screen#<code>` in test mode
(`npm run dev:test`). In plain `npm run dev` it opens app.wivodent.com,
where there is no such page yet. (Corrected in round 3: do not push
`testing` for this. app.wivodent.com also builds from `testing` and serves
Dentiks's users; use `npm run mobile:test` on this computer's network.)

Tests: 462 files, 5 491 tests green, both typechecks clean. New: sql/test/
clinicPinUnlock, acceptWithoutCode, planBookingFee, planDiscountOverride,
planJobsSetup, naturalShade, planScreens (PGlite, each with its read-only
check); shared/smile, shared/screen; styles/themes (WCAG AA for every
theme), stores/themeChoice; TreatmentPlan/smile and screen screens;
supabase/functions/_shared/planScreen.

**Kevin, to decide or know:**
1. The on-screen mouth map's tooth labels follow the app's language, not
   the plan's (docs/i18n/PLAN-LATVIAN.md): (a) leave them, or (b) give the
   map the plan's language in Present mode and on the second screen.
2. The smile picture's label says "AI-generated illustration, not a shade
   match" (in all four languages): the one place the wording rule's
   forbidden words are used, as you asked.
3. T7: Wivo has no partner price list. A partner's lab cost is the last
   price it agreed in an earlier job share for that work type.
4. T5: the job page names its plan as text ("Paid by the patient through
   plan v2"), not as a link.
5. The smile's face is kept on this computer under the plan, and in the
   presented snapshot; another computer starts from the default face. The
   natural shade is on the patient (patients.read/write, like the mouth
   record), not in the health record.
6. "Whitening" is a new tick on a service in the patient price list: that
   item's shade is the target for the natural teeth.
7. Themes: someone who never chose a theme now gets the clinic's default,
   else Navy (before: Light). The Network app stays Navy.
8. The phone and web app cannot draw the smile (it has no tooth model);
   the second screen shows the pictures the PC drew.
9. T9's signature on the tablet or the QR device is not built (no drawn
   signature in v1, decision Q4).

**Kevin, to test (after the steps above, in `npm run dev:test`):**
1. Kiosk: hand the tablet over; Doctor -> a colleague's PIN who may write
   plans unlocks; the audit log names them. A reader's PIN does not.
2. Accept: no authenticator code; idle more than 15 minutes -> the PIN.
   Settings: "Ask for a code when accepting a plan" brings the code back.
3. A patient with a paid online booking for the plan's first service: the
   deposit row says "incl. booking fee", Accept asks for the rest. A
   separate consultation item at that visit: "Already included in …".
4. Discount: a doctor is capped at the maximum ("max 10 %"); the owner
   types a reason to go above it; the audit log has it.
5. After Accept: "Done · back to patient", the plan's jobs (each with what
   it still needs and "Set up now"), "Change the schedule" beside them,
   the fingerprint under Details. Every button on the navy page readable.
6. Builder: a treatment without materials says where to add them; maker
   and shade on every treatment; "Use <partner>'s price"; the doctor-only
   lab cost and margin.
7. Jobs board: "From treatment plans · needs setup", the sidebar badge,
   the bell for the owner and admins.
8. Smile: the patient's Mouth tab -> Natural shade; the builder's panel
   (Now / After, woman or man, under 50 or 50+, beard, six tones, show);
   Present cards and the PDF carry the picture and its label.
9. Settings -> Appearance: Navy, Foam, Lagoon, each with its preview,
   switching at once; the owner's clinic default; Present mode and the PDF
   follow the theme, the PDF page stays white.
10. Second screen: Present mode -> "Show on a tablet or phone" -> scan the
    code with a phone. The options in the plan's language and the PC's
    theme; a tweak or a language change on the PC shows there in about two
    seconds; "Choose this option" on the phone marks it chosen on the PC.
    The dialog counts the opens; "Stop showing" or Back to plan -> the
    phone says the code has ended. The audit log has start, open (with
    the phone's browser), choose and stop.

## Treatment plans, round 3: Kevin's answers and smile/plan feedback S1–S6 (2026-12-04)

One commit per part on `testing`: themes (7ff3cd4), the second screen
without pushing (a5bb22a), the mouth map in the plan's language (232be04),
the plan link on the job (74cea06), the lab cost's source and the doctor's
own figure (c8bfad3, sql/203), S4 the readable disabled button (156fbaf),
S3 Now / After (b586a00), S1 and S2 the smile's look and placement
(d3b79d3, sql/204), S5 booking a plan visit (e670942, sql/205).

**Migrations (written, never applied), in this order, on the test copy
(`jhqyvancrzykxhzwnost`, still at 195) only. This list replaces round 2's
(it is round 2's seven plus three). Each in its own query in the SQL Editor,
then `notify pgrst, 'reload schema';` as a separate query, then its
read-only check (every row `ok = true`):**

1. sql/196_clinic_pin_unlock.sql. Check: sql/maintenance/check-clinic-pin-unlock.sql.
2. sql/197_accept_without_code.sql. Check: sql/maintenance/check-accept-without-code.sql.
3. sql/198_plan_booking_fee.sql. Check: sql/maintenance/check-plan-booking-fee.sql.
4. sql/199_plan_discount_override.sql. Check: sql/maintenance/check-plan-discount-override.sql.
5. sql/200_plan_jobs_setup.sql. Check: sql/maintenance/check-plan-jobs-setup.sql.
6. sql/201_natural_shade.sql. Check: sql/maintenance/check-natural-shade.sql.
7. sql/202_plan_screens.sql. Check: sql/maintenance/check-plan-screens.sql.
8. sql/203_plan_lab_cost.sql: `treatment_plan_items.lab_cost`, the lab cost
   the doctor set for this plan; a new version carries it; never in the
   patient's snapshot or copy. Check: sql/maintenance/check-plan-lab-cost.sql.
9. sql/204_plan_shade_thirds.sql: `shade_incisal` and `shade_cervical` on
   a plan item (the smile draws the thirds in them); a new version carries
   them. Check: sql/maintenance/check-plan-shade-thirds.sql.
10. sql/205_clinic_opening_hours.sql: `clinic_opening_hours()`, the hours,
    breaks, closed days, chairs and step from the booking settings, for
    whoever may read the calendar (nothing else from those settings).
    Check: sql/maintenance/check-clinic-opening-hours.sql.

The app works with or without 203–205: without them the lab cost is the
usual figure, the incisal and cervical shades are not kept, and the
booking warning checks the other visits only (the week says the hours are
not set).

**Deploy (test copy only), after migration 7:**
- `supabase functions deploy plan-screen --no-verify-jwt --project-ref jhqyvancrzykxhzwnost`

After pulling: `npm install` (`qrcode-generator`, from round 2). Dentiks is
not touched, nothing uses "Set up database updates", nothing was pushed.

**The second screen without pushing `testing`** (app.wivodent.com and the
clinics' web apps are not touched):
1. `npm run mobile:test`: the phone app on this computer, against the
   test copy only (config/test-copy.env; it is never built). It prints a
   Network address, e.g. `http://192.168.1.20:5174`. Allow Node through
   the Windows firewall on a private network if asked.
2. In a second terminal: `$env:WIVO_SCREEN_ORIGIN='http://192.168.1.20:5174'; npm run dev:test`.
   The plan's QR code then opens that address. Only test mode reads the
   variable; a wrong value stops test mode with the reason.
3. The phone on the same Wi-Fi scans the code.
Not a push of `testing`: app.wivodent.com (Cloudflare `wivo`) builds from
`testing` too and serves Dentiks's users, so `testing` is pushed only when a
Dentiks release is ready (CLAUDE.md).

**What was decided here (Kevin's answers):**
- Themes: nobody who used Wivo before sees a change. Accounts made before
  2026-12-05 keep exactly their look (Light when they never chose);
  accounts made from 2026-12-05 on get Navy. A clinic default the owner
  sets applies to everyone who never chose. Light stays a first choice; in
  Light the PDF and Present mode are as before. No migration.
- The mouth map in Present mode and on the second screen speaks the plan's
  language; the builder's stays in the app's.
- The job page's "Paid by the patient through plan v2" opens the plan.
- The partner's lab cost says where it came from ("from job #123, 12 Nov
  2026"); the doctor may set another figure for this plan (sql/203).

**S1–S6 (the smile and the plan screen):**
- S1: each face is calibrated by the white of its eyes
  (scripts/smile-face-data.py measures it into faces.json, next to the
  pictures): A1 is drawn just below it, in the photo's white balance, and
  every other shade keeps its own distance from A1. The enamel has a clear
  coat and a highlight; the incisal third is a little translucent and
  bluish, the cervical third warmer (the item's Incisal and Cervical shades
  when set, sql/204); occlusion between the teeth, a darker buccal
  corridor, a shadow under the upper lip; a very light blur and grain.
  Note: these illustrations' eye whites are not bright (L* 65–79), so
  "A1 just below the sclera" makes A1 about as light as the eye whites,
  not paper white. The step is one number, `A1_BELOW_SCLERA` in
  shared/smile/shade.ts (2 now; a negative number makes the teeth lighter
  than the eyes).
- S2: the teeth sit by each face's own mouth opening. The calibration
  screen, for Kevin only: `npm run smile:calibrate` ->
  http://localhost:5192/smile-calibrate.html (this computer only, never
  built). Pick a face, move scale, x, y and the lip line, Save: it writes
  that face's `tune` into src/renderer/src/assets/smile/faces/faces.json
  (commit the file afterwards). `*` marks the faces already tuned; the
  shade picker is only for looking.
- S3: After draws every item's shade (the rest natural); Now the natural
  shade with the missing teeth as gaps. Tested.
- S4: a disabled button on the page is dashed and fully readable, and says
  why under it ("Show to patient": add a treatment first, or wait while saving).
- S5: picking a visit's day or time opens the clinic's week: the
  calendar's visits in red with their type and length only (the plan never
  asks the calendar for names), green where this visit fits; picking a
  green slot sets the day and time. Under the visit, a warning when all
  the clinic's chairs are booked at that time, outside its hours or over
  its break, on a closed day, or on another visit of the same plan. The
  calendar records no treating doctor or chair per visit, so the warning
  counts the visits against the clinic's chairs (Settings -> Online
  booking -> hours and "how many at once"); a doctor's own diary would
  need a doctor on each visit (a later migration).
- S6: the PDF still carries the smile with its label (unchanged path,
  tested).

Tests: 471 files, 5 550 tests green, both typechecks clean.

**Kevin, to test (after the steps above, in `npm run dev:test`):**
1. Settings -> Appearance on an existing account: the look is as before;
   a new account starts in Navy.
2. Present mode and the second screen: the mouth map's labels in the
   plan's language.
3. A job made from a plan: "Paid by the patient through plan v2" opens it.
4. A partner item: "Lab cost … (Dentiks, from job #…, date)"; Change lab
   cost -> a figure for this plan; "Use the usual figure" removes it.
5. The builder's top right "Show to patient" on a plan with no treatment:
   dashed, readable, the reason under it.
6. Smile: Now and After differ with an item at A4; an Incisal or Cervical
   shade on the item changes that third. Then `npm run smile:calibrate`
   and tune any face that is off.
7. Visits & payment: click a visit's time: the week opens; a red block
   shows only its type and length; a green slot sets the time; a taken
   time, a time after closing, a Saturday and the same time as another
   visit of the plan each give their warning. Without 205 (or with no
   hours set) the week says the hours are not set.
8. Make PDF: the smile and its label are on each option.
