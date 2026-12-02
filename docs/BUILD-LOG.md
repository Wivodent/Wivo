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
