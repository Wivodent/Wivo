# The shared update channel: `updates.wivodent.com`

**Status: the code is built on `testing` (self-serve step 4, docs/BUILD-LOG.md
step 3). Nothing is set up on Cloudflare yet, nothing has been published, and
nothing changes for Dentiks.** Plan: docs/PLAN-SELF-SERVE-ONBOARDING.md §5,
§8.5, §3.2 (decisions 5, 8, 9, 16). How a signed release works in general:
docs/RELEASE.md.

---

## 1. What it is

One installer for every clinic, **build `wivo`**, with no address, key or
organisation inside. It connects to the clinic its licence names
("Connect Wivo to your clinic", RIGA-GO-LIVE.md part B) and reads its updates
and its next licence from Wivo's own domain:

```
https://updates.wivodent.com/
  stable/latest.yml               electron-updater's feed
  stable/updates.json             the signed list (index, certificates, release statement)
  stable/Wivo-Setup-<v>.exe       + .blockmap when there is one
  stable/wivo-update-<v>.json     the signed database package, when the release has one
  beta/…                          the same, for the beta channel
  Wivo-Setup.exe                  the permanent download link (newest stable)
  licences/<org-uuid>.json        each clinic's current licence
```

- **Which channel** a desktop follows is in its licence (`channel`: `stable` or
  `beta`, absent = stable), signed, so only Wivo moves a clinic. Only the
  shared build reads it; every other build is on `stable`
  (shared/release `desktopChannel`).
- **A desktop on stable refuses a beta list, and the reverse** (the list's
  signed `channel`). Each channel keeps its own serial floor on the desktop
  (`release-floor.json`, `release-floor-beta.json`), so a clinic moved from beta
  to stable is not held to beta's higher list numbers.
- **The web app has no beta** (decision 9).
- **A clinic's database** follows the channel its `wivo-update` was set up with
  (`WIVO_CHANNEL`, fixed once the project is an instance). Beta for a database
  needs sql/172.
- **The address is not trusted.** Every file is checked against Wivo's
  signatures exactly as from GitHub (docs/RELEASE.md §3, §4): a changed file on
  R2 is refused by every desktop and every `wivo-update`.

### What is behind a switch, and what is not

Nothing reads the shared channel unless it is **build `wivo`**:

| Who | Reads | Changed by this step? |
|---|---|---|
| Dentiks's installer (`--clinic dentiks`) | `Wivodent/wivo-dentiks-releases`, release `stable`, and its `licence.json` there | **No** |
| Dentiks's `wivo-update` (`WIVO_BUILD=dentiks`, `WIVO_RELEASES_REPO=…`) | the same repository | **No** |
| main's build (`npm run dist`, CI) | package.json's feed (GitHub `Wivodent/Wivo`) | **No** |
| The shared build (`npm run release -- --channel …`, `npm run dist:shared`) | `updates.wivodent.com/<channel>/`, `licences/<org>.json` | new |
| A `wivo-update` with `WIVO_BUILD=wivo` | `updates.wivodent.com/<WIVO_CHANNEL>/` | new |

The release tool's `--channel` makes the shared build; only Kevin runs it.
Uploading needs the four `WIVO_R2_*` settings in the window (§4): without them
the tool refuses and sends nothing. The bridge release and Dentiks's move
(M0–M7, plan §5.6) are queue step 5, not built here.

---

## 2. What must NOT be public

- **The R2 API token** (access key id and secret): on Kevin's machine only
  (§4). Never in the repository, never in `.env`, never in GitHub or
  Cloudflare Pages secrets, never in a chat.
- **No listing.** The bucket is public only through the custom domain, which
  serves a file by its exact name and lists nothing. The `r2.dev` address
  stays **off**. Organisation ids are random UUIDs, so a licence file cannot
  be found by guessing (plan §8.5).
- **Only these paths are written** (scripts/r2.mjs `objectKeyProblem`):
  `stable/<file>`, `beta/<file>`, `licences/<org-uuid>.json`, `Wivo-Setup.exe`.
  Nothing from `releases/` other than the signed outputs: not `release.json`,
  not the unsigned `database.json`, no `.env`, nothing from `clinics/`.
- **What a licence file shows** (by design, plan §4.1): the clinic's name, its
  organisation id, its database address and its **publishable** key (the same
  values every phone of the clinic already has), the modules, the dates. Never
  a secret key: make-license.mjs refuses one, and the app refuses a licence
  that has one.

---

## 3. What the tools do

### Releases (scripts/release.mjs, `--channel stable|beta`)

```
npm run release -- --channel beta [--first]           build (from main or hotfix-X.Y.Z), releases/wivo/<v>/
npm run release:sign -- --channel beta [--first]      YubiKey C signs onto beta: releases/wivo/<v>/beta/
npm run release:publish -- --channel beta             upload to R2, read back from updates.wivodent.com
npm run release:sign -- --channel stable [--first]    the same files onto stable, only after beta has them
npm run release:publish -- --channel stable           stable/ and, last, Wivo-Setup.exe
release:sign / release:publish -- --channel <c> --refresh   a new list for that channel (releases/wivo/refresh-<c>/)
```

- **The build** (scripts/build-shared.mjs, also `npm run dist:shared`): the
  clinic values (`VITE_SUPABASE_*`, `VITE_PHONE_URL`, `VITE_VAPID_PUBLIC_KEY`,
  `MAIN_VITE_WIVO_API/ORG/RELEASES_REPO`, the Sentry DSNs) are set **empty**,
  so the root `.env` cannot supply one; build id `wivo`; then the bundle and the
  package are **scanned**: no `*.supabase.co` address and no key except the
  Wivo Network's public ones (Wivo-wide, §3.2) and the test copy's address
  (lib/testCopy.ts names it to refuse it); no secret of any shape. Output
  `dist-wivo/Wivo-Setup-<v>.exe`, feed `https://updates.wivodent.com/stable`.
- **The database** is always packed at build. At sign, the channel's own list
  decides whether a package goes out: when the release brings a migration no
  package on that channel has yet, and always on a channel's first release (a
  new clinic's first install needs one).
- **Stable only after beta** (§5.3): sign onto stable is refused unless the
  version was signed onto beta on this machine and beta's published release is
  this version or later. So a database package never reaches stable first.
- **Upload order:** the version's files (installer, blockmap, package), then
  `updates.json`, then `latest.yml`, and on stable `Wivo-Setup.exe` last. Each
  is re-read from `https://updates.wivodent.com/…` and must be byte for byte
  the same; the list is checked with the app's own code before anything is
  uploaded.
- **Cache rules** set on each object (scripts/r2.mjs `cacheControlFor`):
  `updates.json`, `latest.yml` and `licences/*` `no-cache, max-age=0`;
  `Wivo-Setup.exe` `max-age=300`; a versioned installer, blockmap or package
  `max-age=31536000, immutable`.

### Licences (`make-license.mjs … --publish-shared`)

```
node scripts/make-license.mjs sign --org <uuid> --name "<clinic>" --api https://<ref>.supabase.co \
     --publishable sb_publishable_… --modules all --months 1 [--channel beta] --publish-shared
node scripts/make-license.mjs renew WIVO1.… --months 1 --publish-shared
```

- Refused before the key is asked: no connection (`--publishable`), an
  organisation that is not a UUID, production's database, a file key.
- Judged with the app's own rules against the licence published there now.
  The readers are all shared builds, so **two licences of one day are ordered
  by `seq`** (docs/OPEN-QUESTIONS.md, 2). A licence that would move installed
  apps to another database is refused.
- Always written to `releases/wivo/licences/<org>.json`; uploaded only with
  the R2 settings, then read back. Without them the tool says "Written for
  upload, NOT published" and the token still works pasted in Settings → Licence.

### `wivo-update` on a clinic's project that follows the shared channel

Function secrets (instead of Dentiks's two):

```
WIVO_BUILD=wivo
WIVO_CHANNEL=stable        (or beta; needs sql/172; set BEFORE adopt or the first install: it is fixed after)
```

`WIVO_RELEASES_REPO` is not read for `wivo`. Dentiks keeps
`WIVO_BUILD=dentiks` and its repository until its move (plan §5.6).

---

## 4. What Kevin sets up on Cloudflare (once)

Everything in the dashboard of the Cloudflare account that has the
`wivodent.com` zone. Nothing here is done by Claude.

1. **The bucket.** R2 → Create bucket → name **`wivo-updates`**, location hint
   **Europe (WEUR)**, default storage class Standard. Leave **Public access →
   R2.dev subdomain: Disabled**.
2. **The domain.** Bucket `wivo-updates` → Settings → Custom Domains → Connect
   Domain → `updates.wivodent.com` → Connect. Cloudflare adds the DNS record
   and the certificate; wait until the status says Active. (Minimum TLS 1.2 is
   fine.)
3. **Caching.** Nothing to add: each object carries its own `Cache-Control`
   (§3), and Cloudflare honours it. Do **not** add a "Cache Everything" rule
   with an edge TTL that overrides the origin: `updates.json`, `latest.yml` and
   the licences must be fresh at once. If a rule is ever needed, make it
   **Bypass cache** for `updates.wivodent.com/*/updates.json`,
   `updates.wivodent.com/*/latest.yml` and `updates.wivodent.com/licences/*`.
4. **CORS: none.** The desktop downloads through Node (no CORS), and the web
   app's `/connection` will be served by its own Worker on the clinic's own
   origin (plan §4.4). Leave the bucket's CORS policy empty.
5. **The API token.** R2 → Manage R2 API Tokens → Create API token:
   - name `wivo-release-<machine>`;
   - permissions **Object Read & Write**;
   - **Specify bucket(s): `wivo-updates` only**;
   - TTL: as you like (a year is fine; a new one is three clicks);
   - no IP filter, unless your connection has a fixed address.
   Copy the **Access Key ID** and **Secret Access Key** into your password
   manager **at once** (the secret is shown once). The **Account ID** is on the
   R2 overview page (right side). Store nothing else anywhere.
6. **Before a publish**, in the same PowerShell window (and only there):
   ```powershell
   $env:WIVO_R2_ACCOUNT_ID = '<account id, 32 hex>'
   $env:WIVO_R2_BUCKET = 'wivo-updates'
   $env:WIVO_R2_ACCESS_KEY_ID = '<access key id>'
   $env:WIVO_R2_SECRET_ACCESS_KEY = '<secret access key>'
   ```
   Close the window afterwards. The tools never print, store or pass these on
   (the build drops every `*access_key*`/`*secret*` variable before it starts).
7. **If the token leaks:** R2 → Manage R2 API Tokens → Roll or Delete it. A
   leaked token can replace files, but every desktop and every `wivo-update`
   refuses a file Wivo's YubiKeys did not sign: the worst it does is stop
   updates until the files are put back.

### Checking it with curl (read only)

```powershell
curl.exe -sI https://updates.wivodent.com/stable/updates.json   # 404 before the first release; then 200,
                                                                # content-type: application/json, cache-control: no-cache, max-age=0
curl.exe -sI https://updates.wivodent.com/                      # 404: nothing is listed
curl.exe -sI https://updates.wivodent.com/stable/               # 404
curl.exe -s  -X PUT --data x https://updates.wivodent.com/stable/x   # refused (4xx): the public domain only reads
curl.exe -sI https://wivo-updates.<account>.r2.dev/stable/updates.json   # must not answer: r2.dev is off
```

After a release: `curl.exe -s https://updates.wivodent.com/beta/latest.yml`
shows the version, and `curl.exe -sI https://updates.wivodent.com/beta/Wivo-Setup-<v>.exe`
shows `cache-control: public, max-age=31536000, immutable`. A licence:
`curl.exe -s https://updates.wivodent.com/licences/<org-uuid>.json`.

---

## 5. The first time (M0 of plan §5.6, when Kevin decides)

The shared build is released **from `main`** (plan §5.4). Before the first
one, see docs/OPEN-QUESTIONS.md, 6: main's CI still publishes an installer on
every version bump.

1. §4 done; `curl` shows 404 for `stable/updates.json`.
2. A fresh **demo** Supabase project (never Dentiks's, never the test copy),
   with `wivo-update` deployed and the secrets `WIVO_BUILD=wivo`,
   `WIVO_CHANNEL=beta` (and `WIVO_SETUP_SECRET` for its first install,
   docs/CLINIC-ROLLOUT.md §6.8).
3. On `main` (after `testing` is merged and the version bumped):
   `npm run release -- --channel beta --first`, `npm run release:sign -- --channel beta --first`,
   `npm run release:publish -- --channel beta` (with the §4 settings).
4. The demo project's first install takes the beta package.
5. A licence for the demo project with `--channel beta --publish-shared`; on a
   Wivo test machine, install `dist-wivo/Wivo-Setup-<v>.exe`, open the licence:
   it connects to the demo project.
6. Release the next version on beta; the test machine updates (twice, as M0
   asks); `updater.log` says `build wivo: updates from https://updates.wivodent.com/beta`
   and "Wivo's signature checks out (build wivo)".
7. Only then: `npm run release:sign -- --channel stable --first` and publish.

---

## 6. Files

| Where | What |
|---|---|
| `dist-wivo/` | the shared installer (not tracked) |
| `releases/wivo/<v>/` | installer, `latest.yml`, `release.json`, `database.json` (not tracked) |
| `releases/wivo/<v>/<channel>/` | the signed `updates.json` and `wivo-update-<v>.json` for that channel |
| `releases/wivo/refresh-<channel>/` | a re-signed list |
| `releases/wivo/licences/<org>.json` | the last licence written with `--publish-shared` |
| scripts/shared-build.mjs, build-shared.mjs, electron-builder.shared.cjs | the shared build |
| scripts/r2.mjs | the upload (S3 API, SigV4), the allowed paths and cache rules |
| shared/release `SHARED_BUILD`, `SHARED_SOURCE`, `desktopChannel`, `sharedLicencePath` | what the app and `wivo-update` read |
| userData `release-floor-beta.json` | a beta desktop's serial floor |
