# Self-serve onboarding: from wivodent.com to a working Wivo, without Kevin

**Status: plan, with Kevin's decisions of 2026-12-02 (§17). Built on
`testing`, not yet released (docs/BUILD-LOG.md): build steps 1 and 2 (§13);
step 3's database packages, first install and project-made secrets; step 4's
code side; and the owner claim with the organisation row of §6.3 step 6
(§6.5, sql/173). Not built: Settings → E-mail (§9), Dentiks's move (step 5),
`provision-clinic` (step 7) and the platform (steps 9 on).**
What is still open is listed at the end of §17. Where this plan changes an
earlier rule or decision, §2 says how it was resolved.

**The goal (Kevin):** a lab or clinic signs up on wivodent.com, chooses its
modules, pays, and has a working Wivo, without Kevin touching anything.

**Every clinic owns its Supabase account and project, always** (Kevin,
2026-12-02). There is no Wivo-hosted mode. Wivo's access ends when
provisioning ends.

Read with: RIGA-GO-LIVE.md (part B: the licence names the project),
docs/ARCHITECTURE-INSTANCES.md (§0, §5, §6), **docs/DB-UPDATES-PLAN.md (the
signed database path this plan builds on, §6.0)**, docs/MIGRATIONS.md (the
older migration plan, §6.0), docs/RELEASE.md, docs/RIGA-TEMPORARY.md,
clinics/README.md, docs/ADMIN-CONSOLE.md, docs/WEBSITE-PLAN.md,
docs/ROADMAP-2.5.md.

---

## In short

1. **"Wivo never sees your data" is a product rule with no exceptions** (§1).
   Every step below is checked against it.
2. **One codebase, one signed Windows installer, one web app** for every clinic.
   The clinic's settings come from its **signed licence** at first start.
   Per-clinic builds, release repositories and Cloudflare projects stop (§3, §4).
3. **One public signed update channel** on **Cloudflare R2 behind
   `updates.wivodent.com`**, with `stable` and `beta` for the desktop. The web
   app is built from `main` and served at **`<slug>.wivodent.com`** (§4.4, §5).
4. **Dentiks moves first and is watched while it moves.** Settings → Devices
   comes first, then the bridge release (§5.6).
5. **Connect Supabase** (OAuth) creates the project in the buyer's own
   organisation, for the setup only. The token is revoked and the revocation
   proven. Afterwards the project changes only through `wivo-update`, run by
   the clinic (§6). Supabase's documentation does not yet guarantee that an
   OAuth token is held to its scopes, so the buyer is told so in plain words
   (§6.2).
6. **No Wivo e-mail.** The buyer connects their own e-mail as a guided step.
   Wivo works without it; invites and resets by e-mail wait for it (§9).
7. **The pipeline:** Stripe Checkout (with Stripe Tax), webhook, a worker in
   `wivo-platform` (its own Supabase organisation, code in a new private
   repository `Wivodent/wivo-platform`), a licence, a welcome e-mail (§7).
8. **Licences:** YubiKey C signs every licence until build step 11, including
   paid orders (the worker hands them to Kevin). Then a KMS key certified by
   root A. Monthly licences, renewed while paid; a cancelled subscription just
   stops renewing (§8).
9. **Step 0:** `npm run provision -- …`, run by Kevin, about 10 minutes, the
   same steps and the same revocation (§11).
10. **Multi-clinic organisations** (a chain): one project and one licence per
    legal entity, locations inside it, one slug (§12).
11. **Build order:** steps 1–5 are 2.4.x patch steps; the platform comes after
    the treatment plan builder; cloud code signing for Windows is a gate before
    live payments (§13).

---

## 1. The product principle: Wivo never sees your data

**After provisioning, Wivo has no way into a clinic's project. During
provisioning, Wivo has only what installing needs, and it keeps nothing.**
There are no exceptions to this rule. Each section below is checked against it.

1. **No standing access.** Wivo is not a member of the clinic's Supabase
   organisation, holds no token for it, and has no user in the clinic's Wivo.
   When provisioning ends, the OAuth grant is revoked, and the revocation is
   checked and recorded (§6.4). Step 0's temporary access ends the same way
   (§11).
2. **No secret key leaves the project.** The worker never reads the project's
   secret or `service_role` key and does not even ask for the permission that
   would show it (§6.2). Secrets the project needs (the scheduled jobs' secret,
   the VAPID pair for push) are made inside the project by `wivo-update` and
   stay there (§6.3).
3. **No passwords.** The database password Supabase asks for at project
   creation is random, used once, never stored or shown; the buyer can reset it
   in their own dashboard. The first owner sets their own password on their own
   computer (§6.5).
4. **Nothing kept.** The worker logs the step, the API call's method and path
   template, the status code and the time. Never a token, key, password or
   body (§7.5).
5. **Later changes only through the signed path.** Migrations and Edge
   Functions reach the clinic as signed packages installed by the clinic's own
   `wivo-update` (ARCHITECTURE-INSTANCES.md §5b, §5c; docs/DB-UPDATES-PLAN.md).
   Wivo's provisioning access is never used for an update.
6. **E-mail is the clinic's own.** Wivo sends no e-mail for a clinic. The
   clinic's e-mail key goes from the owner's computer into the clinic's Vault,
   never through Wivo (§9).
7. **The licence holds no secret.** It carries the project address and the
   publishable key, which are in every phone's bundle anyway (RIGA-GO-LIVE.md
   B1.2).
8. **No telemetry by default.** Wivo learns which versions run only from what
   is public anyway (requests to the update channel) or from what the clinic
   chooses to send (docs/ADMIN-CONSOLE.md §5).
9. **Support without access.** Wivo helps by screen share at the clinic's
   invitation, never by signing in.

**The honest limits** (also in the contract, ARCHITECTURE-INSTANCES.md §5d):
- a signed update runs with full rights in the clinic's database, so the
  update key is trust, not a technical barrier;
- the app runs on the clinic's computers with their users' sessions;
- during the minutes of provisioning, Wivo's worker holds an OAuth token for
  the buyer's organisation, and Supabase decides what that token can really do
  (§6.2). The buyer is told this before they connect.

---

## 2. Conflicts with earlier decisions, and how they were resolved

| # | Before | Now | Resolved |
|---|---|---|---|
| C1 | "No clinic ever sends Wivo a token" (ARCHITECTURE-INSTANCES.md §5, decision 4); an OAuth app "not recommended" (§5c, option 2) | Connect Supabase is an OAuth grant to Wivo's worker, **for the setup window only**, revoked and proven (§6.2, §6.4). Decision 4 holds for everything after setup: updates never use a Wivo token | **Decided** (Kevin, 2026-12-02, decision 1) |
| C2 | Each clinic's own Resend account and domain (§6c, decision 3) | Unchanged. No Wivo default sending; the buyer connects their own e-mail during setup (§9) | **Decided**: §6c stands (decision 2) |
| C3 | The licence key on YubiKey C, D the spare (§5e, decisions 11 and 13) | YubiKey C signs every licence until build step 11. From step 11, the worker's licences are signed by a KMS key certified by root A; YubiKey C keeps signing Kevin's own (§8) | **Decided** (decision 3) |
| C4 | The admin console never acts on clinics and never signs (docs/ADMIN-CONSOLE.md §1) | The worker lives in `wivo-platform`, its own Supabase organisation and repository. The console stays as it is and later shows orders read-only | **Decided** (decision 4) |
| C5 | A clinic is `clinics/<id>.json`; one releases repository per clinic (docs/RELEASE.md §4); `riga` is Dentiks's phone branch | New clinics are rows in `wivo-platform`. One shared channel and one web app. `clinics/dentiks.json`, the old repository and `riga` stay until Dentiks has moved (§5.6) | **Decided** (decision 5) |
| C6 | CLAUDE.md: "A clinic's own project changes only through `wivo-update` or the setup tool, run by the clinic" | "A clinic's project changes only through `wivo-update` or the provisioning the clinic authorises." The schema still goes in only through `wivo-update` from the signed package | **Decided** (decision 6); Kevin updates CLAUDE.md |
| C7 | ROADMAP-2.5.md: "one build for every clinic" (U3) and "setup without Wivo" (SE3) in 2.6 | Build steps 1–5 (U3 among them) are 2.4.x patch steps; the platform (SE3's successor) comes after the treatment plan builder (§13) | **Decided** (decision 7) |
| C8 | Annual licences; a delivered licence wins only if issued on a later **day** (docs/RELEASE.md §7) | Monthly licences with `seq`, so two licences on the same day are ordered (§8.4) | **Decided** (decision 8) |
| C9 | A release statement names one clinic's build; "one clinic's release never reaches another" (docs/RELEASE.md §4) | Every clinic runs build `wivo`. The other two locks (signatures; separate write access) stay | **Decided** with the shared channel (decision 5) |
| C10 | The DPA draft: Supabase and Resend are the clinic's own contracts, not Wivo's sub-processors (docs/legal/clinic-dpa.md §5, Annex 2) | Unchanged: no Wivo e-mail, and the project is the clinic's. Stripe and the KMS hold only Wivo's own customer records | **No conflict left** (decision 2) |

**What never changed:** the app uses only the anon (publishable) key; the
service-role key exists only inside the clinic's Edge Functions; every table
has `org_id`, RLS and the second factor; no personal data crosses between
clinics; Kevin does every push; production is never changed; nobody is told to
run SQL; Wivo is not a medical device.

---

## 3. One codebase, one installer, one web app

### 3.1 What exists today

| Piece | Today | Where it is set |
|---|---|---|
| Desktop installer | One per clinic: `npm run dist:clinic -- --clinic dentiks`, with the clinic's address, key, build id, releases repository and organisation baked in (`MAIN_VITE_WIVO_BUILD`, `MAIN_VITE_WIVO_RELEASES_REPO`, `MAIN_VITE_WIVO_API`, `MAIN_VITE_WIVO_ORG`, `VITE_SUPABASE_*`, `VITE_PHONE_URL`) | scripts/build-clinic.mjs, scripts/electron-builder.clinic.cjs, clinics/dentiks.json, clinics/dentiks.env |
| Desktop updates | The clinic's own public repository, release `stable` (`Wivodent/wivo-dentiks-releases`). The app refuses a statement that does not name its build. | docs/RELEASE.md §1–§3, shared/release `clinicReleaseSource`, src/main/releaseCheck.ts |
| Licence delivery | `licence.json` in the clinic's `stable` release | docs/RELEASE.md §7, src/main/licenceFeed.ts |
| Phone app | One Cloudflare Pages project per clinic (`wivo-dentiks`, branch `riga`, domain `wivo.dentiks.lv`), with the clinic's URL, key, VAPID public key and phone address in its variables | docs/RIGA-TEMPORARY.md part B |
| main's build | CI writes production's address into `.env` and publishes an unsigned installer to `Wivodent/Wivo` | .github/workflows/build.yml |
| Connection from the licence | **Not built.** The licence's `api` only restricts (`supabaseTarget`). | RIGA-GO-LIVE.md parts A and B |

The installer's identity is already shared: `appId` `com.wivo.dental` and
`productName` `Wivo` are the same in every build
(scripts/electron-builder.clinic.cjs), so one installer updates another in
place and keeps userData, including the installed licence.

### 3.2 After

| Piece | After |
|---|---|
| Desktop installer | **One build, id `wivo`**, built and signed on Kevin's machine by the release tool (YubiKey C, as now). No address, key or organisation inside. A packaged build without a valid licence connects nowhere (RIGA-GO-LIVE.md B1.5). |
| First start | "Connect Wivo to your clinic": open the licence file or paste the licence; the app shows the clinic's name and asks to confirm; it reloads and connects (B1.4). If the clinic has no owner yet: **Create the owner account** (§6.5). |
| Desktop updates | The shared channel (§5): `https://updates.wivodent.com/<channel>/…`, the channel from the licence. |
| Licence delivery | `https://updates.wivodent.com/licences/<org-uuid>.json` (§8.5) |
| Web app | One build from `main`, served for every clinic at `<slug>.wivodent.com` (§4.4). A clinic's own domain stays possible. |
| main's CI | Builds and tests every push and **publishes nothing** (ARCHITECTURE-INSTANCES.md §5e step 4, decision 12; RIGA-GO-LIVE.md B2). |
| A new clinic | A row in `wivo-platform` (§7). No file here, no repository, no Cloudflare project, no branch. |

**Build-time values that move to run time** (from the `import.meta.env` uses
in `src/`):

| Value | Today | After |
|---|---|---|
| `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` | baked per clinic | the licence's connection (`conn`) |
| `MAIN_VITE_WIVO_API`, `MAIN_VITE_WIVO_ORG` | baked per clinic | the licence (`conn`, `org`) |
| `MAIN_VITE_WIVO_BUILD` | the clinic's id | `wivo` for everyone |
| `MAIN_VITE_WIVO_RELEASES_REPO` | the clinic's repository | gone; `UPDATE_SOURCES` in shared/release names the shared channel |
| `VITE_PHONE_URL` | baked per clinic | the licence (`web`) |
| `VITE_VAPID_PUBLIC_KEY` | a Cloudflare variable per clinic | read from the clinic's database (a `stable` function, public value), because the pair is made inside the project (§6.3) |
| `MAIN_VITE_SENTRY_DSN`, `VITE_SENTRY_DSN` | blanked in clinic builds | blank in the shared build (§1.8) |
| `VITE_NETWORK_URL`, `VITE_NETWORK_ANON_KEY`, `VITE_WIVO_CONTACT_EMAIL` | Wivo-wide | unchanged (Wivo-wide, public) |

**Checks:** a test fails if `build.yml` writes any `VITE_SUPABASE_*` value
(RIGA-GO-LIVE.md B2); the shared build's bundle contains no `*.supabase.co`
address and no key (the scan scripts/build-clinic.mjs already runs); a
packaged build with no licence sends no request to any Supabase host; a
packaged build refuses `PRODUCTION_REF` in every mode (B1.6).

---

## 4. The licence as the clinic's configuration

### 4.1 What the licence carries

Today's v2 payload (shared/license/token.ts) has `name`, `plan`, `seats`,
`iat`, `exp`, `org`, `api: string[]` and `modules`. Part B planned to change
`api` into a list of connections, because no v2 licence had been issued.
**Dentiks has one now** (docs/CLINIC-SETUP.md §12), so `api` keeps its shape
and new optional fields are added:

```json
{
  "v": 2, "name": "Dentiks", "plan": "labor", "seats": 10,
  "iat": "2026-12-02", "exp": "2027-01-09",
  "org": "<organisation uuid>",
  "api": ["https://<ref>.supabase.co"],
  "conn": [{ "url": "https://<ref>.supabase.co", "key": "sb_publishable_…" }],
  "modules": ["jobs", "payroll", "stock"],
  "slug": "dentiks",
  "web": "https://wivo.dentiks.lv",
  "channel": "stable",
  "seq": 1764681600
}
```

- `conn`: the connections, first one used (B1.3). Every `conn` url must also be
  in `api`, so older apps that read only `api` keep their restriction.
- `slug`: the clinic's web name (`<slug>.wivodent.com`).
- `web`: where its people open the web app (replaces `VITE_PHONE_URL`).
- `channel`: the desktop's update channel, `stable` or `beta`; absent means
  `stable`.
- `seq`: issue time in seconds, so two licences issued the same day are
  ordered (§8.4).
- `locations`: for a multi-clinic organisation, the number of locations
  licensed, advisory like `seats` (§12).

**Checks:** an older build accepts a licence with the new fields and ignores
them (a test with today's verifier); a licence whose `conn` url is not in `api`
is refused by the new app and by both signing paths.

### 4.2 Desktop: first start

RIGA-GO-LIVE.md B1.4–B1.6 as planned, plus a file association for
`.wivolicence` (the welcome e-mail's attachment opens Wivo) and the owner
claim (§6.5).

### 4.3 Who signs

YubiKey C (slot 83) signs every licence until build step 11, then the online
key signs the worker's licences (§8). Both verify in the app; neither can sign
an update or a release.

### 4.4 The web app at `<slug>.wivodent.com`

- **One build from `main`,** served for every clinic. Each clinic's origin is
  its own, so session, storage, service worker and installed app stay
  separate, even for one person who works in two clinics.
- **The connection without a QR code.** `https://<slug>.wivodent.com/connection`
  serves the clinic's current licence (public, signed). The web app checks the
  signature in the browser (WebCrypto Ed25519, as B1.7 planned) against the
  pinned licence keys and certificates, checks that the licence's `slug`
  matches the host name, shows the clinic's name, and connects. The QR on the
  owner's Licence page (B1.7) stays for a clinic on its own domain.
- **What serves it:** one Cloudflare Worker with static assets (the built web
  app) on a wildcard route `*.wivodent.com/*`, reading `slug → licence` from
  Workers KV, which the worker writes. Nothing is created per clinic in
  Cloudflare. To verify before building: that the wildcard route does not
  capture `www`, `app` and `admin` (Pages custom domains), and that Universal
  SSL covers `*.wivodent.com` (first-level wildcards are covered).
- **Reserved slugs:** `www`, `app`, `admin`, `api`, `updates`, `mail`,
  `status`, `help`, `docs`, `beta`, `test`, `wivo`, and anything Kevin adds. A
  slug is lowercase letters, digits and `-`, as `isBuildId`.
- **A clinic's own domain** (`wivo.dentiks.lv`): a Cloudflare for SaaS custom
  hostname on the same Worker, mapped to the slug (priced per hostname above a
  free allowance; verify). Asked for by the clinic, not part of self-serve.
- **Supabase Auth** in each project: Site URL `https://<slug>.wivodent.com`,
  and `…/auth/confirm` in the redirect list (§6.3).
- **What `/connection` reveals:** that the clinic uses Wivo, its project
  address and its publishable key, all in the phone bundle today. RLS and the
  second factor protect the data (B1.7).
- **No beta web app** (decision 9). `beta` exists only for the desktop and the
  database packages.
- **Not solved here:** the web app runs whatever Cloudflare serves
  (ARCHITECTURE-INSTANCES.md §10, question 25). That stays its own plan.

---

## 5. Shared release channels (replacing the per-clinic ones)

### 5.1 What is published, and where the app reads it

```
https://updates.wivodent.com/
  stable/latest.yml               electron-updater's feed
  stable/updates.json             the signed list (index, certificates, app statement)
  stable/Wivo-Setup-<v>.exe       + .blockmap
  stable/wivo-update-<v>.json     database packages (docs/DB-UPDATES-PLAN.md §2.1)
  beta/…                          the same, for the desktop beta channel
  Wivo-Setup.exe                  the permanent download link (newest stable)
  licences/<org-uuid>.json        each clinic's current licence (§8.5)
```

- **The formats are today's** (`listAddress`, `packageAddress`:
  `<source>/<channel>/<file>`; the list, the package and its checks as
  docs/RELEASE.md §2 and docs/DB-UPDATES-PLAN.md §1–§2 define them). What
  changes: `UPDATE_SOURCES` names the shared channel, the build id is `wivo`,
  and the list's `channel` gains `beta` next to `stable` and `test`.
- **`wivo-update` reads the same address for every clinic.**
  docs/DB-UPDATES-PLAN.md §2.3 proposed per-clinic function secrets
  (`WIVO_BUILD`, `WIVO_RELEASES_REPO`); with one channel it is one value,
  built in.
- **`auto_after`** (ARCHITECTURE-INSTANCES.md §5a) gives beta clinics a head
  start over stable.

### 5.2 Cloudflare R2 behind `updates.wivodent.com` (decided)

Compared with a shared GitHub releases repository:

| | GitHub Releases | R2 behind `updates.wivodent.com` |
|---|---|---|
| Cost | Free | Storage about $0.015/GB-month, no egress fee, reads free up to a monthly allowance (verify) |
| Address in installers | Depends on the organisation and repository name (the `SniperInSuit` → `Wivodent` move works only by GitHub's redirect, CLAUDE.md) | Wivo's own domain; can point anywhere later without touching an installer |
| Atomic release | One tag overwritten file by file | Each version at its own path; `latest.yml` and `updates.json` written last |
| Seeing old installs fade | `download_count` per file | Cloudflare's request analytics per path |
| New keys | None | One R2 token limited to one bucket, used by the release tool on Kevin's machine |
| Trust | Not trusted: every file checked against signatures (docs/RELEASE.md §4) | Same |

**Decided: R2** (decision 5). The address goes into every installer for years,
and only a domain Wivo owns never needs someone else's redirect. Signing
stays on YubiKey C on Kevin's machine.

### 5.3 Stable and beta (desktop only)

- **Which channel a clinic's desktops follow** is in its licence, signed, so
  only Wivo moves a clinic between channels.
- **A beta release** is a normal signed release on `beta`. When it has run
  without problems, the same installer and package are signed onto `stable`
  (a new list, same files). A database package never reaches stable before
  beta has installed it.
- **The web app has no beta** (decision 9).

### 5.4 Branches

- **`main` is the stable branch for the shared web app** (decision 9). After
  part B, `main` is tied to no database, and CI no longer publishes the
  desktop. The signed desktop release is built from the same commit.
- **No new branch.** CLAUDE.md's list stays: `main`, `testing`, `riga` until
  Dentiks has moved, and a short-lived `hotfix-X.Y.Z`.
- **The release tool builds from `main`** (`testing` merged, the version bump
  the last commit, as CLAUDE.md says for a release) or from a hotfix branch.
  Today it builds clinic releases from `testing` (docs/RELEASE.md §1).
  `releaseBranchProblem` checks against `releases/wivo/<version>/release.json`.
- **`riga` retires** with Dentiks's move (§5.6).

### 5.5 What changes in the release tool

- `--clinic <id>` becomes `--channel stable|beta`; the build id is always `wivo`.
- Publishing goes to R2. Files of the version first, then `updates.json`, then
  `latest.yml`; then both are re-read from the public address and checked with
  `checkAppUpdate`, as now.
- `make-license.mjs --publish` writes `licences/<org>.json` on the shared
  channel and checks the token against the order's values (§8.1).
- The phone-branch instruction it prints today goes away.
- For Dentiks only, the old commands keep working until §5.6 step M7.

### 5.6 Moving Dentiks without breaking its updates

**Today on Dentiks's machines:** build `dentiks`, reading
`Wivodent/wivo-dentiks-releases` (`stable`) every 30 minutes, taking only
statements that name `dentiks`, and a licence from the same release. Phones at
`wivo.dentiks.lv` (Pages `wivo-dentiks`, branch `riga`).

**Rule: the new channel runs next to the old one. The old one retires only
when every machine has moved. Nothing is renamed before that.** The
repository, the branch and the Cloudflare project keep their names; a renamed
repository would depend on a redirect again (CLAUDE.md's `SniperInSuit`
warning).

**First, so the move can be watched (decision 16):** Settings → Devices ships
to Dentiks in an ordinary `dentiks` release (build step 1, §13): a table in
the clinic's own database, `app_device_seen` (a random id per installation,
desktop or phone, version, last seen), with `org_id`, RLS so only the owner
and admins read it, `ensure_mfa_policies()`, a leak test and
`lock_anon_functions()` (CLAUDE.md). It stays in the clinic's project; Wivo
cannot read it. Dentiks's owner reads it out to Kevin.

| Step | What | Check before going on |
|---|---|---|
| M0 | The shared channel exists; build `wivo` is released on `beta`; a Wivo test machine with a licence for a fresh demo project (never Dentiks's) updates through it twice | Both updates installed and signed; `updater.log` clean |
| M1 | **Dentiks's new licence** with `conn`, `slug`, `web`, `channel: stable` and `seq`, signed by YubiKey C, published through **today's** feed (`make-license.mjs renew … --publish --clinic dentiks`). Today's app installs it and ignores the new fields | Settings → Licence on one Dentiks machine shows the new issue date |
| M2 | **The bridge release**, the last `dentiks` build, on the old repository. Its code is the shared code: it takes its connection from the licence (refusing if it differs from the baked one), and **reads updates from the shared channel first and the old repository second**. From the shared channel it accepts statements for build `wivo`; from the old one only for `dentiks` | Settings → Devices: every desktop on the bridge |
| M3 | **The first shared stable release**, build `wivo`. The bridge installs it. From this version on, the app reads only the shared channel | Devices: the first desktops on it; Settings shows "Updates: updates.wivodent.com" |
| M4 | **The phones.** `wivo.dentiks.lv` moves from Pages `wivo-dentiks` to the shared Worker (a custom hostname mapped to `dentiks`). The origin stays, so phones keep their sessions, installed app and push subscriptions. The VAPID public key read from the database must be the one Dentiks uses today | A Dentiks phone opens without signing in again and receives a push |
| M5 | **Watching the stragglers** (below) | No machine below M3's version for 14 days |
| M6 | **Stragglers** (a machine off for weeks): the old list gets `min_version` = the bridge (docs/RELEASE.md §6a), so it takes the bridge at its next start, then the shared release | — |
| M7 | **Retiring:** the old list is no longer re-signed (it expires after 30 days, which stops nothing); the old repository is archived read-only and kept; `riga` is no longer moved, and deleting it is Kevin's call; Pages `wivo-dentiks` is deleted once `wivo-dentiks.pages.dev` is out of Dentiks's Auth redirect list; `clinics/dentiks.json` moves to `wivo-platform` and is removed here; CLAUDE.md's Branches section is updated | All of M5 |

**How the move is observed, without telemetry:**
- **Settings → Devices** (above): the owner sees every installation's version.
- **The old channel's download counts.** A desktop below M3 fetches
  `latest.yml` from the old repository every 30 minutes (about 48 times a day).
  `gh api repos/Wivodent/wivo-dentiks-releases/releases/tags/stable` gives
  each file's `download_count`. The daily increase divided by about 48 is
  roughly the number of machines still on the old channel; after M3 it falls
  to zero. (Check before M2 that the count grows as expected: it counts
  requests, not machines.)
- **Later, with consent:** the clinic's version report to the admin console
  (docs/ADMIN-CONSOLE.md §5), after the lawyer.

**If something goes wrong:** the bridge keeps the old repository as a second
source, so a fix can still reach it as a `dentiks` release; until M4 nothing
has changed for the phones; a refused update never stops work (docs/RELEASE.md §3).

---

## 6. Provisioning a clinic's Supabase project (clinic-owned, always)

### 6.0 How this fits the existing update path

This plan does **not** re-specify the signed database path. It is defined in:
- **ARCHITECTURE-INSTANCES.md §5a–§5c:** the signed package, the list, who
  approves, the functions token, the checks `wivo-update` runs;
- **docs/DB-UPDATES-PLAN.md:** what is built (the ledger, `wivo-update`'s
  check and install, one transaction, the read-only checks, Settings →
  Updates) and what is missing (packages from the release tool, the "adopt"
  step for Dentiks, the desktop waiting for its database, the daily check).

**Onboarding adds four things, and only these:**
1. **The first install on an empty project** through a one-time setup secret
   (ARCHITECTURE-INSTANCES.md §6b step 3.3, not built). DB-UPDATES-PLAN.md's
   "adopt" is for Dentiks's hand-built database; a new clinic starts empty.
2. **Secrets made inside the project** (the scheduled jobs' secret, the VAPID
   pair), and functions that read their settings from Vault (as §5c already
   asks), so no secret is ever copied into the project from outside.
3. **The owner claim** (§6.5).
4. **Settings → E-mail**, which stores the clinic's own e-mail key in its Vault
   (§9).

**How docs/MIGRATIONS.md relates.** It is the older plan (3 November 2026):
GitHub Actions that push migrations to the test copy and to production with
the Supabase CLI.
- **For clinics it is superseded** by the signed path above: no clinic ever
  gives Wivo or CI a token (ARCHITECTURE-INSTANCES.md §0), and production is
  never migrated again (RIGA-GO-LIVE.md).
- **What still holds from it, for every project:** "add now, remove later"
  (expand, then contract); migrations that run in one transaction; the
  read-only checks; the baseline (§1), which would shorten a first install if
  it proves too slow (§6.3).
- **Wivo's own projects:** the new test project with demo data only
  (RIGA-GO-LIVE.md D4) is set up and updated like a clinic, through
  `provision-clinic` and `wivo-update`, so the clinic path is tested on it.
  `wivo-platform` and `wivo-admin` are not clinic projects: their own
  migrations live in their own repositories and Kevin applies them, as
  `wivo-admin`'s docs/SETUP.md does. MIGRATIONS.md §2's approved-workflow
  pattern is the option for them later.

### 6.1 What the buyer does on Supabase's side, step by step

The status page (§7.6) shows this as a checklist with screenshots, and checks
each step through the API once the buyer has connected. The account, the
organisation and the card are the clinic's; Wivo cannot create them.

1. **Create a Supabase account:** supabase.com → *Start your project* → sign
   up with the clinic's work e-mail (this account will own the clinic's data).
2. **Turn on two-factor sign-in:** avatar → *Account preferences* →
   *Security* → *Add new factor* (authenticator app).
3. **Create an organisation:** *New organization* → name: the company; type:
   *Company*; plan: **Pro**.
4. **Add a card:** *Organization settings* → *Billing* → *Payment method*;
   billing address and VAT number for Supabase's invoices. Leave the **spend
   cap on** (as Dentiks, docs/CLINIC-SETUP.md §1).
5. **Do not create a project.** Wivo creates it.
6. Back on the status page: **Connect Supabase** (§6.2). The buyer must be the
   organisation's Owner: Supabase lets a member approve only when their role
   covers every scope asked for.
7. After provisioning: **connect your e-mail** (§9.2) and, if needed, **raise
   the upload limit** (§6.3, one field in the dashboard).

**Why Pro:** free projects pause after a week without use and have a 50 MB
file limit, too small for scans (ROADMAP-2.5.md §4). What the clinic pays
Supabase is shown at checkout (§14).

### 6.2 Connect Supabase: what Wivo asks for, and what Supabase guarantees

**What Supabase's documentation says (read 2026-12-02):**
- [Scopes for your OAuth App](https://supabase.com/docs/guides/platform/oauth-apps/oauth-scopes):
  "Scopes restrict access to the specific Supabase Management API endpoints
  for OAuth tokens." Scopes are set on the OAuth app when it is created (the
  request's `scope` parameter is deprecated), and "a member can approve it only
  when their role covers every scope it requests, unless you turn on partial
  grants".
- [Build a Supabase OAuth integration](https://supabase.com/docs/guides/integrations/build-a-supabase-oauth-integration)
  and [Publish an OAuth app](https://supabase.com/docs/guides/platform/oauth-apps/publish-an-oauth-app):
  the tokens "grant your application full access to the Management API on
  behalf of the user". Choosing projects ("scoped access") "is in private
  beta"; the token response's `project_refs` is `null` when the grant covers
  every project. The token exchange sends the client id and secret as basic
  auth; PKCE is "strongly recommended". No access-token lifetime is stated.
  When a user revokes access, "access tokens will stop working".
- [Revoke token](https://supabase.com/docs/reference/api/v1-revoke-token):
  `POST /v1/oauth/revoke` with `client_id`, `client_secret` and
  `refresh_token`, answering 204; it "revoke[s] oauth app authorization and
  it's corresponding tokens". Marked **experimental**.

**So:** the scope page says scopes restrict endpoints; the integration guide
still says full access. The documentation does not settle it. Until two things
are done, Wivo treats the token as able to do anything the buyer's role can:
1. **a test** with the registered app: a token without the Database scope
   tries `POST /v1/projects/{ref}/database/query` on a demo project and must be
   refused (403), and the same for one endpoint of each scope not asked for;
2. **Supabase support confirms in writing** that OAuth tokens are held to the
   app's scopes.

Project scoping cannot help here even after its beta: the project does not
exist yet when the buyer authorises.

**The buyer-facing sentence**, on the Connect screen and in §7.6, while the
two checks above are not both done:

> "Supabase's documentation does not yet guarantee that this connection is
> limited to the permissions listed above. It may be able to do anything your
> Supabase role can do in this organisation. Wivo uses only the permissions
> listed, only while setting up, and ends the connection as soon as setup is
> done. This page will show when it ended, and how to check it yourself."

When both are done, the sentence becomes: "This connection can do only what
is listed above, and Wivo ends it as soon as setup is done."

**The scopes asked for** (names as on Supabase's scope page):

| Scope | Used for | Not used for |
|---|---|---|
| Organizations: Read | The organisation's plan (Pro); its members, listed at the end to prove there is no Wivo member | — |
| Projects: Read, Write | Create `wivo-<slug>` in the chosen EU region; poll until healthy; find it again on a retry | Upgrades, network rules |
| Edge Functions: Read, Write | Deploy `wivo-update` and the other functions from the signed package's bundles; on a retry, see which are deployed | Deleting functions |
| Secrets: Write | Set the one-time setup secret for `wivo-update`, then delete it | Anything else |
| Auth: Read, Write | Site URL, redirect URLs, sign-up off, password length, OTP lifetime, MFA (TOTP) on, the e-mail templates | SMTP (the clinic's own step, §9) |

**Not asked for:** **Secrets: Read** (it covers "a project's API keys", so it
would show the secret and `service_role` keys too); Database (read or write);
Storage; Domains; Environment; Rest; Analytics. Consequences:
- **The publishable key for the licence comes from inside the project:**
  `wivo-update`'s first install returns it (a public value, from its own
  environment; verify which variable Supabase injects for the publishable key).
- **The schema goes in through `wivo-update`,** which uses the project's own
  database connection and needs no token (§5b).
- **The project's upload limit** (`PATCH /v1/projects/{ref}/config/storage`)
  has no scope on Supabase's list. If none of the scopes above covers it
  (verify), raising it from the default to 1 GB (docs/CLINIC-SETUP.md §4) is a
  guided one-field step for the buyer (§6.1 step 7). The `job-files` bucket's
  own limit is set by the migration.

### 6.3 What gets provisioned, in order

Each step first checks whether it is already done, so a retry changes nothing
(the pattern of scripts/network-connect.mjs).

1. **Check the organisation:** Pro plan; no project named `wivo-<slug>`.
2. **Create the project:** `wivo-<slug>`, region **`eu-north-1` (Stockholm)**
   by default or **`eu-central-1` (Frankfurt)** if chosen (lawyer L2), Data API
   on, automatic RLS off (docs/CLINIC-SETUP.md §1; verify both are API
   options). The database password is random, held for this one call, never
   stored or shown.
3. **Wait until healthy.**
4. **Deploy `wivo-update`** from the signed package's bundle, after checking
   the package against the signed list with `shared/release`.
5. **Set the one-time setup secret.**
6. **First install through `wivo-update`** with that secret, accepted only
   while the ledger is empty. The install itself (every migration and its
   ledger row in one transaction, then the read-only checks) is
   docs/DB-UPDATES-PLAN.md's. Onboarding adds, in the same transaction:
   - the Storage buckets and policies, the scheduled jobs;
   - **Vault values made inside the project:** the functions address, a random
     secret for the scheduled jobs, the VAPID pair. None is returned;
   - the organisation row with the id the worker chose (so the licence can
     name it), its name, code prefix, country and language;
   - the hash of the owner's claim code (§6.5);
   - the setup record in the clinic's own audit log;
   - and it returns the publishable key (§6.2).
7. **Deploy the other functions** from the same package: `send-notifications`,
   `team-account`, `account-security`, `file-link` (as docs/CLINIC-SETUP.md
   §8.2). Not `public-booking`, `send-invoice(s)` or the Network functions:
   those are the clinic's later choices.
8. **Auth settings:** Site URL and redirect URL (§4.4); sign-up off; minimum
   password 10; e-mail OTP 24 hours; MFA TOTP on; confirm e-mail and secure
   e-mail change on; the templates from docs/auth-email-templates/. SMTP is
   left to the clinic (§9).
9. **The read-only checks** through `wivo-update`. Any row stops provisioning.
10. **Delete the setup secret.**
11. **Drop Wivo's access** (§6.4).

Then, without any access to the project: the licence (§8), `licences/<org>.json`,
the slug's `/connection`, the welcome e-mail (§7.7).

**Code this needs, beyond docs/DB-UPDATES-PLAN.md §6** (which comes first):
- the first-install path with the setup secret;
- functions reading their settings (scheduled-job secret, VAPID pair, e-mail
  key) from Vault instead of function secrets, and the scheduled jobs' caller
  checked against the Vault secret instead of `WIVO_SERVICE_SECRET_KEY`
  (`_shared/serviceAuth.ts`), so no Supabase secret key is copied anywhere
  (a new project's gateway refused the legacy JWT, docs/CLINIC-SETUP.md §3);
- a `stable` function that returns the VAPID public key to the app;
- the `claim` action (§6.5) and Settings → E-mail (§9.2);
- measuring the first install (~170 migrations) against Supabase's Edge
  Function time limit; the baseline of docs/MIGRATIONS.md §1 if it is too slow.

**After provisioning, the clinic's own steps,** none involving Wivo:
- **function updates:** Settings → Updates asks the owner for the
  functions-only token (§5c option 1) or uses the short-lived one per update
  (option 4); until then migrations still install and function updates wait;
- **e-mail** (§9);
- **the Wivo Network, online booking, invoices by e-mail:** each its own
  opt-in later.

### 6.4 Dropping Wivo's access, and proving it

1. **Revoke** with `POST /v1/oauth/revoke` (§6.2). Because the endpoint is
   experimental, the worker also treats a 404 or 410 from it as a failure, not
   as success.
2. **Check:** `GET /v1/projects` with the old access token must be refused
   (401 or 403). A 200 stops the order in `needs_attention` and alerts Kevin.
3. **Check the members**, listed with the token just before revoking: no
   member is Wivo or Kevin.
4. **Delete** the encrypted token record and its per-order key in
   `wivo-platform`. What stays is the event: "access granted at …, scopes …,
   revoked at …, check refused at …".
5. **Tell the buyer** on the status page and in the welcome e-mail: "Wivo's
   access to your Supabase organisation ended at 12:04 and was checked." With
   how to check it themselves: *Organization settings* → the OAuth apps the
   organisation has authorised (Wivo is not there), *Team* (only their people),
   *Account* → *Access tokens* (none from Wivo). Verify the dashboard's current
   names for these pages when writing the screenshots.
6. **The same record** goes into the clinic's own audit log: the setup record
   of §6.3 step 6, completed by a last `wivo-update` call before revoking
   ("access ends now") and confirmed by the app at the owner's first sign-in
   (from the order's public status).

**If revocation fails:** the order stays in `needs_attention`; Kevin retries
and, if needed, asks the buyer to remove the app's authorisation in their
organisation. Provisioning is not "done" until access is gone.

**A hard limit:** whatever happens, the worker revokes and deletes the token
**24 hours** after the grant. A provisioning not finished by then asks the
buyer to connect again.

### 6.5 The first owner

**The owner sets their own password on their own computer.** No invite link
passes through any e-mail, and Wivo never sets a password.

1. The worker makes a **claim code** (for example 4 × 4 characters), shows it
   on the status page, puts it in the welcome e-mail, and sends only its
   **hash** to `wivo-update` (§6.3 step 6). It forgets the code once the e-mail
   is sent.
2. The buyer installs Wivo, opens the licence, and sees **Create the owner
   account**: e-mail, password twice, claim code.
3. `wivo-update`'s `claim` action (anon-callable for this alone, so
   `anon_allowed_functions()` names it with the reason, CLAUDE.md) creates the
   user and makes them the owner **only if** the organisation has no owner, the
   hash matches and the code is under **14 days** old (decision 15). Three
   wrong codes lock it for an hour. The claim is in the clinic's audit log.
4. The owner signs in and **must enrol the authenticator** at once (sql/098).
5. **A lost or expired code:** Wivo cannot make a new one without access. The
   status page walks the buyer through their own dashboard instead:
   *Authentication* → *Users* → *Add user* (docs/CLINIC-SETUP.md §11.1), then
   the app's existing first-clinic flow attaches them to the organisation.

**Why the code is safe enough:** the worker could in theory use it first. The
buyer's claim would then fail with "This clinic already has an owner", and
their own audit log would show when. One use, 14 days.

**Built (2026-12-02, docs/BUILD-LOG.md step 4; sql/173, written, not
applied):**
- `wivo-update` `setup_clinic` (the setup secret only): the organisation row
  with the id the provisioning side chose and no owner, the instance claimed
  for it, the code's SHA-256, and the setup in the clinic's audit log. A
  separate action after `first_install`, not inside its transaction; a retry
  for the same organisation changes nothing.
- `claim_status` and `claim` (before sign-in, through the Edge Function only:
  **no database function is anon-callable**, docs/OPEN-QUESTIONS.md 8). The
  database decides (state, lock, 14 days, the hash compared as digests of
  digests); the account is made with Auth's admin API inside the transaction
  that holds the claim's lock, and removed again if the owner cannot be
  recorded. Every attempt is in the audit log, with no password, code, hash
  or address.
- The tool for Step 0 until `provision-clinic` exists:
  `npm run setup-clinic` (scripts/setup-clinic.mjs), which makes the code with
  a crypto RNG, sends only its hash and prints the code once.
- The desktop: after "Connect Wivo to your clinic", "Create the owner
  account" while the clinic can be claimed; then the sign-in and the
  authenticator at once (MfaGate). Not on the web app.
- Step 5 above (the lost code) stays documentation, and the first-clinic flow
  makes a new organisation rather than attaching to this one
  (docs/OPEN-QUESTIONS.md 9).

---

## 7. The pipeline: Checkout → webhook → worker → licence → e-mail

### 7.1 Where it runs

- **Supabase project `wivo-platform`, in its own Supabase organisation**
  (decision 4), EU (Stockholm), Pro. It holds Wivo's strongest online
  credentials (the OAuth client secret, the Stripe secret key, from step 11 the
  KMS signer, the Cloudflare tokens for KV and R2), so it shares an
  organisation with nothing else: not `wivo-admin`, not the Network, not a test
  project.
- **Edge Functions:** `checkout`, `stripe-webhook`, `oauth-callback`,
  `provision-step`, `order-status`.
- **Database:** orders, steps, events, acceptances (§10), RLS on every table,
  nothing for the anon key except what `order-status` returns, and the
  console's discipline (a test fails for a table without RLS).
- **The driver:** pg_cron every minute calls `provision-step`, which takes due
  orders with `for update skip locked` and advances **one step per call**; a
  slow step is "start", then later "is it done?".
- **Code: a new private repository, `Wivodent/wivo-platform`** (a new name,
  never one of the old `SniperInSuit` names, CLAUDE.md).
- **`shared/provision/` stays in this repository,** next to `shared/license`
  and `shared/release`, which it uses. Both the Step 0 command (§11) and the
  worker run it, with every outside call passed in (as `connectClinic()` in
  scripts/network-connect.mjs), so one test suite covers both.
- **How `wivo-platform` uses it: a pinned, checked copy** (recommended). A
  script in `wivo-platform`, `npm run vendor:wivo -- <commit>`, copies
  `shared/provision`, `shared/license` and `shared/release` from that commit of
  this repository into `vendor/wivo/`, with a file naming the commit and each
  file's SHA-256; a test there fails if a copied file no longer matches its
  hash. This is the pattern already used for Edge Functions here
  (scripts/copy-shared-to-functions.mjs, `_shared/generated/`,
  generatedCopy.test.ts), because a Supabase deploy bundles only files inside
  the repository. A git dependency on a private repository would need a token
  in CI; a published package would need a registry. Neither is worth it for
  three folders.
- **The admin console** later shows orders read-only (decision 4), through a
  read-only view the console's own function fetches. The console still signs
  and acts on nothing.

### 7.2 Stripe Checkout

- The **Build your Wivo** page (docs/WEBSITE-PLAN.md §6) collects modules,
  seats, locations (§12), country, the clinic's name and the wished slug, then
  calls `checkout`.
- `checkout` checks the module set with `moduleSetProblem` (shared/license)
  and the slug (free, not reserved), then makes a Checkout session:
  - `mode: subscription`, one Stripe Price per module (quantity = seats where
    priced per seat, plus a locations item, §12), monthly or yearly;
  - **Stripe Tax** on, `tax_id_collection` on (VAT number), billing address
    required (decision 12);
  - `consent_collection.terms_of_service: required`, with text linking the
    exact versions of the terms and the DPA (§10);
  - `client_reference_id` = the order id; metadata = slug, modules, seats,
    locations, region, language;
  - success URL = the status page (§7.6).
- No card data touches Wivo. Stripe processes Wivo's own customer records,
  never clinic data.

### 7.3 The webhook

- `stripe-webhook` verifies the `Stripe-Signature` header, stores the event
  (**unique on the event id**, so a repeat does nothing), and answers 200 at
  once. Work happens in `provision-step`.
- Events:
  - `checkout.session.completed` with `payment_status: paid`, or
    `checkout.session.async_payment_succeeded`: the order is `paid`. An unpaid
    session never starts provisioning;
  - `invoice.paid`: the next licence (§8.4);
  - `invoice.payment_failed`: the owner is told; Stripe retries;
  - `customer.subscription.updated`: modules, seats or locations changed, a new
    licence;
  - `customer.subscription.deleted`: renewals stop (§8.4).

### 7.4 The order's states

```
paid → waiting_for_supabase → org_checked → project_created → project_healthy
     → update_function_deployed → schema_installed → functions_deployed
     → auth_configured → checks_passed → setup_secret_deleted → access_dropped
     → licence_pending → licence_issued → welcome_sent → ready
any automatic step → retry (backoff) → needs_attention (Kevin alerted)
```

- **Access is dropped before the licence,** so Wivo's access never waits for a
  person. The licence needs only the organisation id and the publishable key,
  both known by then.
- **`licence_pending`:** until build step 11, Kevin signs (§8.1). From step 11,
  the worker signs and this state lasts seconds.
- `waiting_for_supabase` waits for the buyer, with reminders after 1 and 3 days.

### 7.5 Idempotency, retries and failure

- **One order per Checkout session** (unique on the session id).
- **Every step is re-entrant:** it first looks for what it would create (the
  project by name, a function's version, a setting's value) and records
  outside ids as soon as they come back.
- **Retries:** 1 min, 5 min, 15 min, 1 h, 6 h; after the fifth failure the
  order is `needs_attention`, Kevin gets an e-mail, and the buyer reads "We are
  on it. You don't need to do anything."
- **A refusal that will not get better** (organisation not on Pro, slug taken
  meanwhile) goes straight to a message the buyer can act on.
- **The token's 24-hour limit** (§6.4) holds through retries.
- **What is logged:** the step, method and path template
  (`POST /v1/projects/{ref}/secrets`), status code, duration, an error code.
  **Never** a body, a header, a token, a key or a password. `logSafe.ts`
  (supabase/functions/_shared) is the pattern; a test sends a response with a
  key-shaped string in it and asserts that no log line or row contains it.
- **The OAuth token between steps** is stored encrypted with a per-order key
  from the function's secrets, and both are deleted at §6.4.
- **Refunds:** by hand, by Kevin in Stripe (decision 11).

### 7.6 The buyer's status page

`https://wivodent.com/welcome/<order id>#<status token>`. The token is in the
fragment, so it never reaches a server log; `order-status` returns only:
- the step list with ✓, "in progress" or "waiting for you";
- for `waiting_for_supabase`: §6.1's checklist, then **Connect Supabase**,
  with the scopes table of §6.2 and **the buyer-facing sentence of §6.2**
  directly above the button;
- for `licence_pending` before step 11: "Wivo is signing your licence. This
  usually takes less than one working day.";
- at the end: the download link, the licence file, the claim code, the web
  address, **"Wivo's access ended at … (checked)"**, and the guided e-mail step
  (§9.2) with "Do it later".

No key, no error text. English first, then the site's languages
(docs/WEBSITE-PLAN.md §3).

### 7.7 The welcome e-mail

Sent by Wivo to the buyer, about Wivo's own business (Wivo's own sending
domain for Wivo's own customer mail, not a clinic's e-mail):
- the installer link (`https://updates.wivodent.com/Wivo-Setup.exe`) and its
  SHA-256;
- the licence as a `.wivolicence` attachment and as text;
- the claim code (§6.5) and the web address `https://<slug>.wivodent.com`;
- "Wivo's access to your Supabase organisation ended at …";
- next steps: install, open the licence, create the owner account, add the
  authenticator, connect e-mail (§9.2), add the team.

---

## 8. Licences

### 8.1 Until build step 11: YubiKey C signs every licence

- **Step 0 clinics and the worker's paid orders alike** (decision 3).
- **How the worker hands it to Kevin:** at `licence_pending` the order's
  values are fixed (organisation id, address, publishable key, slug, web
  address, modules, seats, locations, channel, paid-until). Kevin gets an
  e-mail with the exact command:

  ```
  node scripts/make-license.mjs sign --order <order id> --org <uuid> --name "<name>" \
    --api https://<ref>.supabase.co --key <publishable> --slug <slug> \
    --modules jobs,payroll --seats 10 --until <paid-until + 7 days> --publish-shared
  ```

  `make-license.mjs` signs with YubiKey C (PIN, touch), checks the token with
  the app's own rules, and publishes `licences/<org>.json` on the shared
  channel. It gets no password or key to `wivo-platform`: nothing on the
  signing machine can write there (as docs/ADMIN-CONSOLE.md §4.2).
- **The worker sees it** by reading the public `licences/<org>.json`, checks
  the signature and that every value equals the order's, writes the slug's
  `/connection`, and moves on to the welcome e-mail.
- **Renewals** (`invoice.paid`) come to Kevin the same way, as a monthly batch
  he signs (one touch per licence) until step 11.

### 8.2 From build step 11: the online key

- **An Ed25519 key in a cloud KMS, hardware-backed, in the EU.** Never one of
  the YubiKeys. The worker's KMS identity may only sign with that one key
  version: no export, no create, no destroy. Candidates (verify Ed25519
  support, HSM level and EU location): Google Cloud KMS (`EC_SIGN_ED25519`);
  AWS KMS (check). Azure Key Vault does not offer Ed25519.
- **Certified by root A** (option (a), decision 3): a certificate of purpose
  `licence`, signed at a root ceremony (docs/YUBIKEYS.md), valid a year, carried
  in the update list's certificates. The app and the web app accept a licence
  key a pinned root certified for `licence` and that is not revoked. This needs
  certificate support in the licence check, which today uses a fixed list
  (`LICENCE_PUBLIC_KEYS`, src/main/license.ts).
- **It signs exactly the licence's bytes** (`WIVO-LICENCE-1\nWIVO1.<payload>`,
  shared/license).

### 8.3 What a leaked online key could do, and the limits on it

A licence decides where an app connects, so a thief could make a licence for
a look-alike project and send it to a clinic's staff.
- **A delivered licence never moves an installed app:** the feed accepts only
  the same organisation and address (docs/RELEASE.md §7). Only a fresh install
  where someone opens a forged licence is exposed, and the app shows the
  clinic's name and asks to confirm (B1.4).
- **The worker refuses to sign** for an organisation that is not one of its
  orders, or an address that is not the project it created.
- **Every signature is recorded** in `wivo-platform` and can be compared with
  the KMS's own audit log.
- **Revocation** through root A, in the update list.

### 8.4 Renew, change and end with payment (decision 8)

- **Term = the paid period plus 7 days**, monthly or yearly. After `exp`, the
  app's 14 days of grace (`GRACE_DAYS`), then read-only (docs/RELEASE.md §7a).
- **`invoice.paid`** → the next licence, published to `licences/<org>.json`;
  desktops take it within 30 minutes.
- **`invoice.payment_failed`** → the owner is told; Stripe retries (Smart
  Retries, set to end before the licence's grace ends).
- **A cancelled subscription** (`customer.subscription.deleted`) → **renewals
  stop. Nothing else:** no terminating licence. The current one runs out, then
  grace, then read-only. Nothing is deleted: the data and the project are the
  clinic's, and export keeps working.
- **A module bought or dropped** → a new licence the same day. `seq` orders it
  after the morning's licence; desktops with this plan's code take a licence
  with the same `iat` and a higher `seq`. Older desktops keep the day rule and
  take it the next day.

### 8.5 The licence feed

`https://updates.wivodent.com/licences/<org-uuid>.json`, the format of today's
`licence.json` (`shared/license/published.ts`), written by the worker (online
key) or by `make-license.mjs --publish-shared` (YubiKey C). The desktop's
rules stay as docs/RELEASE.md §7, with "this clinic's build" read as "build
`wivo` and this licence's organisation". Organisation ids are random UUIDs, so
the files cannot be found by guessing. The `/connection` of §4.4 serves the
same file.

---

## 9. E-mail: the clinic's own, connected during setup

**Decided (decision 2): Wivo sends no e-mail for a clinic.**
ARCHITECTURE-INSTANCES.md §6c stands: the clinic's own provider account and
domain. Wivo supplies the templates and texts.

### 9.1 What works before e-mail is connected, and what waits

| Works without e-mail | Waits for e-mail |
|---|---|
| The owner claim (§6.5) and signing in with password and authenticator | Staff invites by e-mail (docs/ACCOUNTS.md §2) |
| Everything in the app | "Forgot password?" by e-mail, and e-mail change |
| Staff accounts with a username, password set by the owner (docs/ACCOUNTS.md, stand-in addresses) | Job notifications by e-mail (push to phones works without it) |
| Push notifications on phones (the VAPID pair is made at setup) | Bug reports by e-mail |
| | Invoices by e-mail: a separate setting anyway, through the clinic's own mailbox (`SMTP_*`) |

**The owner's own lost password before e-mail is connected:** the owner owns
the project, so they reset it in their dashboard (*Authentication* →
*Users*); the authenticator is still required at sign-in. The status page and
the app's setup list say so.

### 9.2 The guided step

Shown on the status page after provisioning, and as an item in the app's
setup list until done. Resend is the example (as Dentiks); any provider with
SMTP and an API key works.

1. **Create a Resend account** with the clinic's work e-mail, two-factor on,
   the EU region.
2. **Add a domain,** for example `mail.<clinic-domain>`, and give the DNS
   records Resend shows (SPF, DKIM, return path, plus DMARC) to whoever runs
   the clinic's DNS. Verification can take hours.
3. **Create an API key** with sending access for that domain only.
4. **Supabase dashboard** → the project → *Authentication* → *Emails* → *SMTP
   settings*: custom SMTP on, Resend's SMTP host, port, user and the key as
   password, sender address and name (screenshots; verify the dashboard's
   current names and Resend's SMTP values when writing them).
5. **In Wivo, as the owner:** Settings → E-mail → paste the key and the sender,
   enter a fresh authenticator code. `wivo-update` stores it in the clinic's
   Vault; the functions read it from there (§6.3). Settings → E-mail sends a
   test e-mail.

**Why the key is not typed on the status page:** it would pass through Wivo's
worker. Typed into the dashboard and into the owner's own Wivo, it goes from
the clinic's computer to the clinic's project and nowhere else (§1.6).

---

## 10. Terms and DPA at checkout, with an audit trail

- **Two documents, versioned:** Wivo's terms (with ARCHITECTURE-INSTANCES.md
  §5d's clauses and the not-a-medical-device line) and the DPA
  (docs/legal/clinic-dpa.md). **Both go to the lawyer first** (decision 10).
  Each published version is frozen at a fixed address
  (`wivodent.com/legal/terms/2026-12`) and its SHA-256 recorded.
- **Before Checkout,** two ticks: "I accept the terms and the data processing
  agreement (links)" and "I am authorised to accept them for <company>".
  Stripe's own terms consent at Checkout is required as well (§7.2).
- **The record,** in an append-only table in `wivo-platform` (a trigger
  refuses update and delete, for anyone, as the console's `audit_log`): order
  id, company, VAT number, the person's name and e-mail, the documents'
  versions and hashes, the time, **the IP address, kept 3 years like the audit
  log (lawyer L3), pending the lawyer's confirmation** (decision 10), the
  Checkout session id and Stripe's consent record.
- **A copy to the buyer:** the welcome e-mail attaches both documents as
  accepted (PDF), with their hashes.
- **A new version of the terms:** shown to the owner in the app and accepted
  with a fresh authenticator code (lawyer L5), recorded in the clinic's own
  audit log; the fact (who, which version, when, nothing else) reaches
  `wivo-platform` with the next licence renewal.
- **The lawyer decides** whether a click-through acceptance is enough for the
  DPA (GDPR Art. 28(9): "in writing, including in electronic form").

---

## 11. Step 0: `provision-clinic`, run by Kevin

Before any website or Stripe automation: **one command, about 10 minutes**,
with the same steps, scopes, revocation and records as the worker.

```powershell
npm run provision -- --slug <slug> --name "Clinic name" --country LV --language en `
  --region eu-north-1 --modules jobs,payroll,stock --seats 10 --owner-email owner@example.lv
```

1. **The buyer** does §6.1 steps 1–5.
2. **Kevin runs the command.** It prints an authorisation link.
3. **The buyer opens it,** reads the scopes and the sentence of §6.2, chooses
   the organisation and approves. Supabase redirects to a static page on
   wivodent.com that shows a one-time code ("Give this code to Wivo"). The
   buyer reads it to Kevin. The code is useless without the command's PKCE
   verifier and the client secret.
4. **The command** exchanges the code (the client secret from Kevin's password
   manager, typed hidden; never an argument or a file), runs §6.3 steps 1–10,
   and prints each step as it finishes.
5. **Kevin's access ends** (§6.4): the command revokes the token, checks the
   refusal and the member list, and will not print "done" otherwise.
6. **The licence:** YubiKey C, `make-license.mjs … --publish-shared` (§8.1).
7. **The setup record** for the buyer (as §6b step 8.4): what was done, which
   version, when Kevin's access ended, and that Wivo kept nothing. The same
   record is in the clinic's audit log.

**Fallback, only if the OAuth app is not yet usable** (registration or the
scope test of §6.2 not done): the buyer invites Kevin to the organisation with
the least role that can create a project, deploy functions and set secrets
(verify which), Kevin runs the command with a personal access token made for
this run only, with the shortest expiry. At the end **Kevin's access is
dropped the same way:** the buyer removes Kevin under *Team*, Kevin deletes
the token, and the command checks both (the project no longer appears in
Kevin's `GET /v1/projects`; the token is refused) and writes them into the
setup record. For the first one or two clinics at most.

**Rules the command keeps:**
- refuses `PRODUCTION_REF`, the test copy's ref and any ref in `clinics/*.json`
  (scripts/fake-project.mjs `clinicRefs`);
- every `supabase` CLI call, if any, has `--project-ref`; never `supabase link`;
- no token, key or password on a command line, in an environment file or on
  disk; its state file (`provisioning/<slug>.json`, not tracked) holds public
  values and step results only, and a test checks it for key-shaped strings;
- `--dry-run` sends nothing; a second run continues where the first stopped;
- **Claude writes it; Kevin runs it.** Claude never connects to the buyer's
  project (CLAUDE.md).

**The 10 minutes:** project creation about 2; functions about 3; the first
install under 1 (verify, §6.3); settings and checks under 1; revocation
seconds; the licence with a touch under 1. The buyer's §6.1 and §9.2 are not
in the 10 minutes.

**Tests:** the whole run against a fake Management API (as
scripts/networkConnect.test.ts): a retry after each step changes nothing; a
response with a secret key never reaches the state file or the output; a
failed revocation ends in "not done". Then a rehearsal on a fresh project with
demo data only, in an organisation made for it (never the test copy, never a
clinic).

---

## 12. Multi-clinic organisations (a chain)

**Example:** an Italian group with clinics in Milan, Rome and Turin wants one
Wivo.

### 12.1 How the schema models it today

- **An organisation is a `clinics` row** (sql/070: "`clinics` already is the
  tenant"). New tables carry `org_id` referencing it; older ones `clinic_id`.
  RLS scopes every row to the signed-in user's organisation (`my_clinic_id()`,
  sql/016; `my_org_id()`, sql/070).
- **A person belongs to exactly one organisation** (`profiles.clinic_id`).
- **There is no "location" inside an organisation.** Stock has a
  `location_org` (sql/093), which is another organisation (a partner's shelf),
  not a site of the same one.
- **Several organisations in one project** are possible, kept apart by RLS and
  joined only by local partnerships (sql/070), which follow the partner rules:
  a partner never learns who the patient is (sql/092).
  ARCHITECTURE-INSTANCES.md §7 kept local partnerships for "a group running
  several sites in one project".

### 12.2 The recommendation: one project, one organisation, one licence per legal entity

- **A chain that is one company** (one controller of the patient data): **one
  Supabase project, one organisation, locations inside it.** Locations are a
  new dimension that does not exist yet: a `locations` table (`org_id`, RLS,
  MFA policies, leak test) and a location on what is done at a place (jobs,
  visits, stock, staff's home location), with a location switcher in the app
  and a permission "all locations" for the people who need it. This is a
  feature of its own, with its own plan, not part of onboarding.
- **A group of separate companies** (each clinic its own controller): **each
  company is its own customer**, with its own project and licence, as today.
  They work together through partnerships (3.0), and the partner rules apply
  between them. Putting several companies' organisations into one project
  under one owner's Supabase account is not recommended, because the account
  owner could read every company's data; it is a question for the lawyer (§17).

### 12.3 Licence, slug, provisioning and billing for a one-company chain

- **One licence per organisation** (recommended): modules for the whole
  organisation; `seats` counts people across all locations; the new
  `locations` field (§4.1) counts locations. Both advisory, as `seats` is today
  (docs/MODULES-AND-RATINGS.md).
- **One slug** (`<chain>.wivodent.com`), one connection; the location is chosen
  inside the app and remembered per device. Per-location slugs would add
  nothing but a preselected location; they can be aliases later if asked for.
- **Provisioning:** one project and one first owner, exactly as §6. **Adding a
  location later** is an in-app action of the owner (with a fresh code), no new
  project and no Wivo access. The subscription's locations quantity changes in
  Stripe (from the app's Licence page, through Stripe's customer portal), and
  the next licence carries the new count.
- **Billing:** one Stripe customer, one subscription: module items with seat
  quantities, plus a locations item. Stripe Tax as for everyone.

### 12.4 "No personal data across clinics" inside one organisation

- The lawyer's rule (2 November 2026, sql/092) is about **separate clinics**,
  each the controller of its own patients: a partner never learns who the
  patient is.
- **Inside one company,** locations share one controller and one set of
  patient records; who sees what is the company's choice, set with roles and
  permissions (sql/102), for example "Milan's staff see Milan's patients only"
  through the location permission.
- **For the lawyer** (§17): confirm that the rule does not apply between
  locations of one legal entity, and whether Italy (or any country) requires
  separation between a company's sites.
- **"Wivo never sees your data" is unchanged:** the chain's project is the
  chain's, in its own Supabase account.

---

## 13. Build order, on the version ladder

App pieces ship as **patch steps**, each tested and released on its own
(CLAUDE.md, docs/ROADMAP.md). The platform is outside the ladder, like the
website and the console (docs/WEBSITE-PLAN.md §11). **Steps 1–5 are 2.4.x
patch steps** (decision 7), slotted among block C's steps before the
treatment plan builder; block C's later numbers in ROADMAP-2.5.md move up
accordingly. **Steps 9–14 come after the treatment plan builder** (ROADMAP-2.5
T4, block C's 2.4.7 today; docs/VISION.md: "treatment plan builder", never
"generator").

| # | What | Where | Size | Migr. | Depends on |
|---|---|---|---|---|---|
| 1 | **Settings → Devices** (`app_device_seen`), released to Dentiks so its move can be watched (§5.6) | app, 2.4.x | S | yes (169+) | – |
| 2 | **Part B:** the connection from the licence (`conn`, `slug`, `web`, `channel`, `seq`), fail closed, "Connect Wivo", the web app's `/connection`; per-clinic build values moved to run time (§3.2) | app, 2.4.x | L | no | YubiKey C |
| 3 | **docs/DB-UPDATES-PLAN.md §6 as planned** (packages, adopt, the desktop waiting for its database, the daily check, its security review), **then onboarding's additions** (§6.0): the first install on an empty project, Vault-made secrets and functions reading Vault, the VAPID key function, the claim, Settings → E-mail | app + functions, 2.4.x | L | yes | DB-UPDATES-PLAN.md §5's review |
| 4 | **The shared channel:** R2 and `updates.wivodent.com`; desktop `beta`; the release tool's `--channel`; `licences/<org>.json`; build `wivo`; CI publishes nothing | tools + app, 2.4.x | M | no | 2 |
| 5 | **Dentiks's move** M0–M4 (§5.6) with the bridge release | release, 2.4.x | M | no | 1, 4 |
| 6 | **The OAuth app** registered in Supabase; the scope test and Supabase's written answer (§6.2) | Kevin | S | – | – |
| 7 | **Step 0:** `provision-clinic` and `shared/provision/` (§11); a rehearsal on Wivo's new demo test project | tools | M | no | 2, 3, 4, 6 |
| 8 | **The first clinic by Step 0,** when a customer is ready; licence by YubiKey C | Kevin | – | – | 7 |
| – | *The treatment plan builder (ROADMAP-2.5 T4)* | *app* | | | |
| 9 | **`wivo-platform`:** the repository, the project in its own organisation, schema, the acceptance record, Stripe and Stripe Tax in test mode, `checkout`, `stripe-webhook`; Kevin approves each paid order and runs Step 0 | platform | M | own | the lawyer's texts (§10) |
| 10 | **The worker** runs the steps; status page; welcome e-mail; alerts; licences handed to Kevin (§8.1) | platform | L | own | 7, 9 |
| 11 | **The online licence key** (KMS), root A's certificate (a root ceremony), certificate support in the app's licence check, automatic renewals | platform + app | M | no | 10 |
| 12 | **The guided e-mail step** on the status page (§9.2) | platform | S | no | 3, 10 |
| 13 | **Cloud code signing for Windows** (Authenticode) in the release tool: **a gate before live payments** (decision 13) | tools | M | no | Kevin: the signing account |
| 14 | **A security review** of the platform, the OAuth handling, the claim and the KMS signing; then **live Stripe** | – | M | – | 10–13 |
| 15 | **Dentiks's old channel retired** (M5–M7), when the counts and Devices show nobody left | Kevin, docs | S | no | 5 |

**Calendar (Kevin's testing is the limit, ARCHITECTURE-INSTANCES.md §9):**
steps 1–5 about 4–5 weeks of releases, interleaved with block C up to the
treatment plan builder; 6–8 about a week, any time after 5; after the
treatment plan builder, 9–12 about 3–4 weeks; 13 about a week plus the
certificate provider's identity check; 14 on its own schedule. Live self-serve
payments: after 14.

---

## 14. Costs per clinic

The clinic's Supabase and e-mail are the clinic's own contracts and bills.
Every figure is an **estimate to verify** on the provider's current price page.

**What the clinic pays others** (shown at checkout, so the total is clear):

| Item | Estimate |
|---|---|
| Supabase Pro organisation | about $25/month, including about $10 of compute credit, enough for one Micro project |
| Above Supabase's quotas | storage above 100 GB about $0.021/GB-month; egress above 250 GB about $0.09/GB. Scans are large (CT series 150–600 MB, docs/CLINIC-SETUP.md §4), so storage grows |
| E-mail (their own Resend) | free plan 100 e-mails a day (as Dentiks, RIGA-GO-LIVE.md); about $20/month for more |

**What one clinic costs Wivo:**

| Item | Estimate | Note |
|---|---|---|
| Stripe | about 1.5% + €0.25 per EEA card payment, plus Billing about 0.7% of billed volume; more for non-EEA cards | On €150 a month: about €3.50 |
| Stripe Tax | about 0.5% per transaction (decision 12) | On €150: about €0.75 |
| Cloudflare (R2, Worker, KV, DNS) | likely within free allowances; Workers Paid $5/month for the whole account if needed | 100 clinics × 10 desktops × 48 checks a day ≈ 1.4 million reads a month |
| KMS (from step 11) | about $1–3 per key per month plus fractions of a cent per signature | For all clinics together |
| `wivo-platform` | about $25/month as its own Pro organisation | For all clinics together |
| Windows code signing (step 13) | a cloud signing service, about $10/month (verify the provider and its eligibility for an Estonian company) | For all clinics together |

---

## 15. Risks

| Risk | What limits it |
|---|---|
| **The OAuth token can do more than Wivo uses** (the documentation is not settled, §6.2) | The buyer is told before connecting; revocation within the run, proven; a 24-hour hard limit; the scope test and Supabase's written answer (step 6); the security review |
| **The revoke endpoint is experimental** and may change | The check after revoking (a refused call), not the endpoint's answer, decides "done"; failure keeps the order open and alerts Kevin |
| **The worker is Wivo's most valuable online system** | Its own organisation and repository; least-privilege tokens (KV and R2 for one namespace and bucket, KMS sign-only); nothing secret logged; alerts on `needs_attention`; the security review |
| **A leaked online licence key** points new installs at a fake project (§8.3) | A delivered licence cannot move an installed app; the name check on install; the record of every signature; revocation through root A |
| **The buyer never connects e-mail** | Wivo works without it (§9.1); the setup list keeps reminding the owner; the owner can reset their own password in the dashboard |
| **Kevin's licence signing is a bottleneck before step 11** | The status page says so; renewals go out in a monthly batch; step 11 removes it |
| **Dentiks's move strands a machine** | Devices first; the bridge reads both sources; the old channel stays until nobody is left; `min_version` for stragglers (§5.6) |
| **The first install is too long for one Edge Function call** | Measured in step 3; the baseline (docs/MIGRATIONS.md §1) if needed |
| **Supabase's Management API changes** | All calls in one library with a fake-API test; a failed step is an order in `needs_attention`, never a half-made clinic left silently |
| **Payment fraud** | Provisioning starts only on a paid session; the clinic pays Supabase itself |
| **"Unknown publisher" scares self-serve buyers** | Cloud code signing before live payments (step 13) |
| **Self-serve buyers without an onboarding call** | The status page's checklist, the in-app setup list (ROADMAP-2.5 SE1, H1), help pages; Kevin watches the first orders |
| **The web app runs whatever Cloudflare serves** | Unchanged (ARCHITECTURE-INSTANCES.md §10, question 25); hardware second factor on the Cloudflare account |
| **Signup wording drifts toward MDR** | The website's claims check (docs/WEBSITE-PLAN.md §8) covers the checkout pages |

---

## 16. Checks, in one list

- The shared build contains no Supabase address or key; a packaged build with
  no licence sends nothing (§3.2).
- An older build accepts a licence with the new fields (§4.1).
- The web app refuses a `/connection` licence whose `slug` is not the host's.
- A desktop on `stable` refuses a `beta` list, and the reverse.
- The bridge accepts `wivo` statements only from the shared channel and
  `dentiks` statements only from the old one.
- The worker and Step 0 never store, log or print a secret key, token or
  password; no scope that shows API keys is requested (§6.2, §7.5, §11).
- A first install on an empty project, then the read-only checks, return no
  rows (§6.3).
- After §6.4 the old token is refused and the organisation has no Wivo member;
  both are recorded, in `wivo-platform` and in the clinic's audit log.
- The claim works once, only with no owner, only with the right code, only for
  14 days, and is rate-limited (§6.5).
- The e-mail key never passes through `wivo-platform` (§9.2).
- A repeated webhook event does nothing; an unpaid session starts nothing.
- Every provisioning step can be repeated without change.
- The acceptance table refuses update and delete (§10).
- New clinic-database tables: `org_id`, RLS, `ensure_mfa_policies()`, leak
  test; new functions: `lock_anon_functions()`, and `claim` named in
  `anon_allowed_functions()`; migrations new files only, ASCII only
  (CLAUDE.md).

---

## 17. Decisions (Kevin, 2026-12-02)

1. **OAuth for the setup window only,** revoked and proven (§6.2, §6.4).
   Decision 4 of ARCHITECTURE-INSTANCES.md §10 holds for everything after
   setup. Scope enforcement was checked against Supabase's documentation on
   2026-12-02 and is not settled; the buyer-facing sentence of §6.2 applies
   until the test and Supabase's written answer are in.
2. **No Wivo default e-mail.** The buyer connects their own e-mail during
   setup (§9); §1 has no exceptions.
3. **The online licence key:** a KMS key certified by root A (option (a)),
   built at step 11. Until then YubiKey C signs every licence, including Step 0
   clinics and paid orders (§8.1).
4. **`wivo-platform`** in its own Supabase organisation; code in a new private
   repository **`Wivodent/wivo-platform`**; `shared/provision` stays here and
   is copied in pinned to a commit (§7.1). The admin console shows orders
   read-only later.
5. **R2 + `updates.wivodent.com`.** New clinics are rows in `wivo-platform`;
   `clinics/dentiks.json` stays until Dentiks has moved.
6. **CLAUDE.md:** "a clinic's project changes only through `wivo-update` or the
   provisioning the clinic authorises" (Kevin applies it).
7. **Steps 1–5 in 2.4.x;** steps 9–14 after the treatment plan builder; 6–8 in
   between (§13).
8. **Monthly licences with `seq`.** A cancelled subscription only stops
   renewing; no terminating licence.
9. **`main`** for the web app, no new branch, **no beta web app**; `beta`
   only for the desktop channel (and its database packages).
10. **Legal texts to the lawyer.** The buyer's IP address is kept 3 years like
    the audit log, pending the lawyer.
11. **Refunds by hand.**
12. **Stripe with Stripe Tax** (not Montonio, for this).
13. **Cloud code signing for Windows** before public self-serve: a gate before
    live payments (step 13).
14. **`<slug>.wivodent.com`.**
15. **The claim code lives 14 days.**
16. **Dentiks: M0–M7 as written,** with Settings → Devices first.

**Still open:**
- **OAuth scope enforcement:** the test with the registered app and
  Supabase's written answer (§6.2, step 6).
- **The upload-limit scope:** whether any OAuth scope covers the project's
  storage settings; otherwise it stays a guided buyer step (§6.2).
- **Supabase details to verify when building:** the variable that gives
  `wivo-update` the publishable key; the project-creation options (Data API,
  automatic RLS); the Edge Function time limit for the first install; the
  dashboard's page names for the buyer's checks (§6.4) and SMTP (§9.2).
- **The lawyer:** the terms and the DPA; click-through acceptance for the DPA;
  the 3-year IP retention; for chains, that the 2 November rule does not apply
  between locations of one company, whether any country requires separation
  between a company's sites, and whether several companies may share one
  project under one owner (§12).
- **Choices made when their step comes:** the KMS provider (step 11); the
  Windows signing provider (step 13); the reserved slugs; Cloudflare's
  wildcard route and certificate (§4.4); how `wivo-platform`'s own migrations
  are applied (by Kevin, or later a workflow as docs/MIGRATIONS.md §2).
- **Locations inside an organisation** (§12.2) need their own plan before any
  chain is sold.
