# Self-serve onboarding: from wivodent.com to a working Wivo, without Kevin

**Status: plan only (2026-12-02). Nothing is built and nothing here is decided
until Kevin says so.** Where it conflicts with a rule or a decision already
made, it says so in §2 and asks in §16. It does not override anything silently.

**The goal (Kevin):** a lab or clinic signs up on wivodent.com, chooses its
modules, pays, and has a working Wivo, without Kevin touching anything.

**Kevin's decision while this was written (2026-12-02):** there is **no
Wivo-hosted mode**. Every clinic owns its Supabase account and project, always.
Wivo's access ends when provisioning ends.

Read with: RIGA-GO-LIVE.md (part B: the licence names the project),
docs/ARCHITECTURE-INSTANCES.md (§0, §5, §6), docs/DB-UPDATES-PLAN.md,
docs/RELEASE.md, docs/RIGA-TEMPORARY.md, clinics/README.md,
docs/ADMIN-CONSOLE.md, docs/WEBSITE-PLAN.md, docs/ROADMAP-2.5.md.

---

## In short

1. **"Wivo never sees your data" is a product rule**, not just a promise (§1).
   Every step below is checked against it.
2. **One codebase, one signed Windows installer, one web app** for every clinic.
   The clinic's settings (its Supabase address, public key, organisation,
   modules, update channel, web address) come from its **signed licence**
   when the app first starts. Per-clinic builds, per-clinic release repositories
   and per-clinic Cloudflare projects stop (§3, §4).
3. **One public signed update channel for everyone**, with `stable` and `beta`.
   Recommended: **Cloudflare R2 behind `updates.wivodent.com`** (§5). The web app
   is built from `main` and served at **`<clinic>.wivodent.com`** (§4.4).
4. **Dentiks moves without breaking its updates.** The new channel runs next to
   the old one. One last Dentiks release switches its source. The old
   repository, the `riga` branch and `wivo-dentiks` are retired only after
   every Dentiks machine is seen on the new channel. Nothing is renamed before
   that (§5.6).
5. **Supabase: the clinic's own account, always.** The buyer clicks **Connect
   Supabase** (Supabase OAuth). Wivo creates the project in the buyer's
   organisation, installs Wivo through the signed `wivo-update` path, then
   **revokes its own token and checks that it no longer works**. Later changes
   to the project come only through `wivo-update`, run by the clinic (§6).
6. **The pipeline:** Stripe Checkout, webhook, a provisioning worker in a
   separate Wivo project (`wivo-platform`), a licence, a welcome e-mail. Each
   step is idempotent and retried, and the buyer sees a status page (§7).
7. **Licences for paying customers** are signed by a **separate online licence
   key in a cloud KMS**, certified by root A. It is never a YubiKey key. Licences
   run with the paid period and stop renewing when payment stops (§8).
8. **E-mail:** Wivo's sending domain by default, until the clinic connects its
   own. This is the one place where Wivo's provider carries the clinic's
   e-mails, so it is an open question against §1 (§9, Q2).
9. **Step 0, before any automation:** `npm run provision -- …`, one command
   Kevin runs, about 10 minutes from end to end. It uses the same steps,
   permissions and revocation as the worker (§11).

---

## 1. The product principle: Wivo never sees your data

**After provisioning, Wivo has no way into a clinic's project. During
provisioning, Wivo has only what installing needs, and it keeps nothing.**

What this means in practice. Each section below is checked against it.

1. **No standing access.** Wivo is not a member of the clinic's Supabase
   organisation, holds no token for it, and has no user in the clinic's Wivo.
   When provisioning ends, the OAuth grant is revoked, and the revocation is
   checked and recorded (§6.4).
2. **No secret key ever leaves the project.** The worker never asks for the
   project's secret or `service_role` key, and never reads one. Secrets the
   project needs (the scheduled jobs' key, the VAPID pair for push) are made
   **inside the project** by `wivo-update` at first install, and stay there
   (§6.3).
3. **No passwords.** The database password Supabase asks for at project
   creation is random, used once and never stored or shown. The buyer can reset
   it in their own dashboard. The first owner sets their own password on their
   own computer (§6.5).
4. **Nothing kept.** The worker does not log request or response bodies. Its
   records name the step, the API call's method and path template, the status
   code and the time, never a token, key or body (§7.5).
5. **Later changes go only through the signed path.** Migrations and Edge
   Functions reach the clinic as signed packages that the clinic's own
   `wivo-update` installs (ARCHITECTURE-INSTANCES.md §5b, §5c). Wivo's
   provisioning access is never used for updates.
6. **The licence holds no secret.** It carries the project address and the
   publishable key, which are in every phone's bundle anyway (RIGA-GO-LIVE.md
   B1.2).
7. **No telemetry by default.** Wivo learns which versions run only from what
   is public anyway (download counts on the update channel) or from what the
   clinic chooses to send (docs/ADMIN-CONSOLE.md §5).
8. **Support without access.** Wivo helps by screen share at the clinic's
   invitation, never by signing in.

**The honest limits** (also in the contract, ARCHITECTURE-INSTANCES.md §5d):
- a signed update runs with full rights in the clinic's database, so the
  update key is trust, not a technical barrier;
- the app runs on the clinic's computers with their users' sessions;
- during the minutes of provisioning, Wivo's worker holds an OAuth token for
  the buyer's organisation. Supabase decides what that token can really do
  (§6.2, Q1);
- while the clinic uses Wivo's default e-mail sending, Wivo's e-mail provider
  carries the clinic's e-mails (§9, Q2).

---

## 2. Where this conflicts with what is decided today

Each is a question for Kevin (§16), not a change made here.

| # | Today | This plan | Where |
|---|---|---|---|
| C1 | "No clinic ever sends Wivo a token" (ARCHITECTURE-INSTANCES.md §5, decision 4). A Supabase OAuth app is "not recommended" because the client secret puts Wivo in the token's path (§5c, option 2). | The **Connect Supabase** button is a Supabase OAuth grant to Wivo's worker, for the setup only, revoked at the end. §6b already allowed a broad setup token used once and deleted; this is the same exception, moved from the owner's computer to Wivo's worker. | Q1 |
| C2 | The clinic's own Resend account and domain, because Wivo's account would see every recipient and every e-mail (§6c, decision 3). | Wivo's sending domain by default, until the clinic connects its own. Conflicts with §1 as well. | Q2 |
| C3 | The licence key lives on YubiKey C (slot 83), with D as the spare (§5e, decisions 11 and 13). | Self-serve licences are signed by an **online key in a KMS**, certified by root A. YubiKey C keeps signing the licences Kevin makes by hand. | Q3 |
| C4 | The admin console "knows about clinics but cannot act on them" and never signs (docs/ADMIN-CONSOLE.md §1). | The worker acts and signs, so it lives in a **separate project** (`wivo-platform`), not in `wivo-admin`. The console's rule stays. | Q4 |
| C5 | CLAUDE.md: a clinic's settings are `clinics/<id>.json`, "a new clinic is one new file"; one releases repository per clinic (docs/RELEASE.md §4); `riga` is Dentiks's phone branch. | New clinics are rows in `wivo-platform`, not files. One shared channel and one web app. `clinics/dentiks.json`, the old repository and `riga` stay until Dentiks has moved (§5.6). | Q5 |
| C6 | CLAUDE.md: "A clinic's own project changes only through Wivo's signed updates (`wivo-update`) or the setup tool, run by the clinic." | The worker (or Kevin's Step 0 command) does the setup, on the buyer's authorisation, in the buyer's organisation. The schema still goes in only through `wivo-update` from the signed package. After setup, only `wivo-update`. The rule's wording needs "or the provisioning the clinic authorises". | Q6 |
| C7 | ROADMAP-2.5.md puts "one build for every clinic" (U3) and "setup without Wivo" (SE3) in **2.6**, and 2.6–2.9 add nothing a customer sees. | The app-side groundwork comes earlier, as patch steps (§12). | Q7 |
| C8 | Licences are annual and "cannot be revoked before they expire" (shared/license/token.ts). A delivered licence wins only if it was issued on a later **day** (docs/RELEASE.md §7). | Monthly paid periods, renewed by the worker. Same-day changes (a module bought today) need a finer order than the day (§8.4). | Q8 |
| C9 | The release statement names one clinic's build, and "one clinic's release never reaches another" is one of three locks (docs/RELEASE.md §4). | Every clinic runs the same build (`wivo`). The lock is no longer needed, because the code is identical everywhere. The other two locks (signatures, separate write access) stay. | Q5 |
| C10 | The DPA draft says the clinic contracts Supabase and Resend itself, and they are not Wivo's sub-processors (docs/legal/clinic-dpa.md §5, Annex 2). | Supabase stays the clinic's own contract. Wivo's default e-mail provider would become a Wivo sub-processor. Stripe and the KMS hold no clinic data (Wivo's own customer records only). | Q2, Q10 |

**What does not change:** the app uses only the anon (publishable) key; the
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
| main's build | CI writes production's address into `.env` and publishes an unsigned installer to `Wivodent/Wivo` | .github/workflows/build.yml ("Create .env file", "Package for Windows") |
| Connection from the licence | **Not built.** The licence's `api` only restricts (`supabaseTarget`). | RIGA-GO-LIVE.md part A, B |

The installer's identity is already shared: `appId` `com.wivo.dental` and
`productName` `Wivo` are the same in every build
(scripts/electron-builder.clinic.cjs), so one installer updates another in
place and keeps userData (the installed licence among it).

### 3.2 After

| Piece | After |
|---|---|
| Desktop installer | **One build, id `wivo`**, built and signed on Kevin's machine by the release tool (YubiKey C, as now). No address, no key, no organisation inside. A packaged build without a valid licence connects nowhere (RIGA-GO-LIVE.md B1.5). |
| First start | "Connect Wivo to your clinic": paste the licence or open the licence file. The app shows the clinic's name from the licence and asks to confirm. Then it reloads and connects (B1.4). |
| Desktop updates | The shared channel (§5): `https://updates.wivodent.com/<channel>/…`. The channel (`stable` or `beta`) comes from the licence. |
| Licence delivery | `https://updates.wivodent.com/licences/<org-uuid>.json`, checked with the same rules as today's `licence.json` (§8.5) |
| Web app | One build from `main`, served for every clinic at `<slug>.wivodent.com` (§4.4). A clinic's own domain (`wivo.dentiks.lv`) stays possible. |
| Per-clinic values in the web app | Read at run time from the clinic's signed connection (§4.4) and from the clinic's database (the VAPID public key), never baked in. |
| main's CI | Builds and tests every push. **Publishes nothing** (ARCHITECTURE-INSTANCES.md §5e step 4, decision 12; RIGA-GO-LIVE.md B2: the "Create .env file" step goes). |
| A new clinic | A row in `wivo-platform` (§7). No file in this repository, no repository, no Cloudflare project, no branch. |

**Build-time values that must move to run time** (from the `import.meta.env`
uses in `src/`):

| Value | Today | After |
|---|---|---|
| `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` | baked per clinic | the licence's connection |
| `MAIN_VITE_WIVO_API`, `MAIN_VITE_WIVO_ORG` | baked per clinic | the licence (`conn`, `org`) |
| `MAIN_VITE_WIVO_BUILD` | the clinic's id | `wivo` for everyone |
| `MAIN_VITE_WIVO_RELEASES_REPO` | the clinic's repository | gone: `UPDATE_SOURCES` in shared/release names the shared channel |
| `VITE_PHONE_URL` | baked per clinic | the licence (`web`) |
| `VITE_VAPID_PUBLIC_KEY` | a Cloudflare variable per clinic | read from the clinic's database (a `stable` function, public value), because the pair is now made inside the project (§6.3) |
| `MAIN_VITE_SENTRY_DSN`, `VITE_SENTRY_DSN` | blanked in clinic builds | blank in the shared build (§1.7) |
| `VITE_NETWORK_URL`, `VITE_NETWORK_ANON_KEY`, `VITE_WIVO_CONTACT_EMAIL` | Wivo-wide | unchanged (Wivo-wide, public) |

**Checks:**
- a test fails if `build.yml` writes any `VITE_SUPABASE_*` value (RIGA-GO-LIVE.md B2);
- a test fails if the shared build's bundle contains any `*.supabase.co`
  address or any key (the scan scripts/build-clinic.mjs already does);
- a packaged build with no licence sends no request to any Supabase host;
- a packaged build refuses `PRODUCTION_REF` in every mode (B1.6).

---

## 4. The licence as the clinic's configuration

### 4.1 What the licence carries

Today's v2 payload (shared/license/token.ts) has `name`, `plan`, `seats`,
`iat`, `exp`, `org`, `api: string[]` and `modules`. Part B planned to change
`api` into a list of connections, on the grounds that no v2 licence had been
issued. **Since then Dentiks has one** (docs/CLINIC-SETUP.md §12), so the
shape of `api` must not change. Instead, new optional fields:

```json
{
  "v": 2, "name": "Dentiks", "plan": "labor", "seats": 10,
  "iat": "2026-12-02", "exp": "2027-12-31",
  "org": "<clinic uuid>",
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
- `slug`: the clinic's web name (`<slug>.wivodent.com`, §4.4).
- `web`: where its people open the web app (replaces `VITE_PHONE_URL`).
- `channel`: `stable` or `beta` (§5.3). Absent means `stable`.
- `seq`: issue time in seconds, so two licences issued the same day are
  ordered (§8.4, C8).

**Checks:** an older build accepts a licence with the new fields and ignores
them (a test with today's verifier); a licence whose `conn` url is not in `api`
is refused by the new app and by both signing tools.

### 4.2 Desktop: first start

RIGA-GO-LIVE.md B1.4–B1.6 as planned, plus:
- the licence file from the welcome e-mail opens Wivo directly (a file
  association for `.wivolicence`), as well as pasting;
- after the licence, if the clinic has no owner yet, the app shows **Create
  the owner account** (§6.5).

### 4.3 Who signs

- **YubiKey C** (slot 83), as today, for licences Kevin makes by hand
  (`make-license.mjs`) and for Step 0 (§11).
- **The online licence key** (§8) for licences the worker makes.

Both verify in the app. Neither can sign an update or a release.

### 4.4 The web app at `<slug>.wivodent.com`

- **One build from `main`,** served for every clinic. A clinic's origin is its
  own, so each clinic's session, storage, service worker and installed app are
  separate, even for one person working in two clinics.
- **The connection without a QR code.** `https://<slug>.wivodent.com/connection`
  serves that clinic's current licence (public, signed). The app checks the
  signature in the browser (WebCrypto Ed25519, as B1.7 planned) against the
  pinned licence keys and certificates, checks that the licence's `slug`
  matches the host name, shows the clinic's name, and connects. The QR on the
  owner's Licence page (B1.7) stays for a clinic on its own domain.
- **What serves it.** Recommended: **one Cloudflare Worker with static assets**
  (the built web app) on a wildcard route `*.wivodent.com/*`, reading
  `slug → licence` from Workers KV, which the worker writes (§7). There is
  nothing to create per clinic in Cloudflare. To verify before building:
  - that a wildcard Worker route does not capture `www`, `app` and `admin`,
    which are Pages custom domains (if it does, either list them as excluded
    routes or put clinics under a zone of their own);
  - that Cloudflare's Universal SSL covers `*.wivodent.com` (first-level
    wildcards are covered; `*.app.wivodent.com` would need Advanced Certificate
    Manager).
- **Reserved slugs:** `www`, `app`, `admin`, `api`, `updates`, `mail`,
  `status`, `help`, `docs`, `beta`, `test`, `wivo`, and anything Kevin adds. A
  slug is lowercase letters, digits and `-`, as `isBuildId`.
- **A clinic's own domain** (`wivo.dentiks.lv`): a Cloudflare for SaaS custom
  hostname on the same Worker, mapped to the slug (Cloudflare for SaaS bills
  per hostname above a free allowance; verify the current price). It is a step
  the clinic asks for, not part of self-serve.
- **Supabase Auth** in each project: Site URL `https://<slug>.wivodent.com`
  and `https://<slug>.wivodent.com/auth/confirm` in the redirect list (§6.3).
- **What a public `/connection` reveals:** that the clinic uses Wivo, its
  project address and its publishable key. All of it ships in the phone bundle
  today. RLS and the second factor protect the data (B1.7).
- **Not solved here:** the web app still runs whatever Cloudflare serves
  (ARCHITECTURE-INSTANCES.md §10, question 25). That stays its own plan.

---

## 5. Shared release channels (replacing the per-clinic ones)

### 5.1 What is published, and where the app reads it

```
https://updates.wivodent.com/
  stable/latest.yml               electron-updater's feed
  stable/updates.json             the signed list (index, certificates, app statement)
  stable/Wivo-Setup-<v>.exe       + .blockmap
  stable/wivo-update-<v>.json     database packages (DB-UPDATES-PLAN.md §2.1)
  beta/…                          the same, for the beta channel
  Wivo-Setup.exe                  the permanent download link (newest stable)
  licences/<org-uuid>.json        each clinic's current licence (§8.5)
```

- **Same formats as today** (`listAddress`, `packageAddress`: `<source>/<channel>/<file>`),
  so `shared/release` changes in one place: `UPDATE_SOURCES` names the shared
  channel, and the build id becomes `wivo`.
- **The list's `channel`** is `stable` or `test` today. `beta` is added, and a
  desktop accepts only lists for the channel its licence names.
- **Database packages** are the same for every clinic. `wivo-update` reads the
  same address (DB-UPDATES-PLAN.md §2.3 proposed a per-clinic function secret;
  with one channel it is one value for all).
- **`auto_after`** gives beta clinics a head start over stable (§5b).

### 5.2 GitHub Releases or Cloudflare R2

| | GitHub Releases (a new public repository, e.g. `Wivodent/wivo-releases`) | Cloudflare R2 behind `updates.wivodent.com` |
|---|---|---|
| Cost | Free | Storage about $0.015/GB-month, no egress fee, read operations free up to a monthly allowance (verify current prices). Installers for a few versions are well under 10 GB. |
| Address baked into installers | `github.com/<owner>/<repo>/…`: depends on the organisation and repository name. The `SniperInSuit` → `Wivodent` move only works because GitHub redirects (CLAUDE.md). | Wivo's own domain. It can later point anywhere without touching any installer. |
| File size | 2 GB per file | 5 GB per single upload (multipart above) |
| Publishing | `gh release upload`, as the release tool does now | An R2 API token limited to one bucket, used by the release tool on Kevin's machine |
| Atomic release | One tag (`stable`) overwritten file by file: `latest.yml` goes last, but a reader can still see a mix | Each version at its own path; only `latest.yml` and `updates.json` change, written last |
| Seeing old installs fade (§5.6) | Each file's `download_count` (`gh api`) | Cloudflare's request analytics per path |
| A second address for the list (5a, 5g) | — | The list can be mirrored to the GitHub repository cheaply |
| New accounts or keys | None | An R2 bucket and one scoped token. Kevin already runs Cloudflare. |
| Trust | Not trusted either way: every file is checked against signatures (docs/RELEASE.md §4) | Same |

**Recommendation: R2 behind `updates.wivodent.com`.** The address goes into
every installer for years, and a domain Wivo owns is the only address that
never needs a redirect from someone else. R2's other advantages (version
paths, analytics, no repository per anything) are second. The cost is one
scoped token and a bucket. If Kevin prefers no new token, a single shared
GitHub repository works with the same formats, and the recommendation for the
domain then becomes a Worker in front of it at `updates.wivodent.com`.

**What R2 does not change:** signing stays on YubiKey C on Kevin's machine
(docs/RELEASE.md §2); the tool still checks with the app's own code before
publishing.

### 5.3 Stable and beta

- **Which channel a clinic follows** is in its licence (`channel`), signed, so
  only Wivo moves a clinic between channels.
- **A beta release** is a normal signed release on `beta`. When it has run on
  beta clinics without problems, the same installer and package are signed onto
  `stable` (a new list, same files).
- **Database packages** follow the same rule. A package never reaches stable
  before beta has installed it.
- **The web app** has one stable build. A beta web app (for example
  `<slug>.beta.wivodent.com`, built from `testing`) is possible but not needed
  at first (Q9).

### 5.4 Branches

- **The stable branch for the shared web app is `main`.** After part B, `main`
  is tied to no database (RIGA-GO-LIVE.md "What this decision changes"), and
  CI no longer publishes the desktop. So `main` = what is released: the shared
  web app builds from it, and the signed desktop release is built from the same
  commit.
- **No new branch.** CLAUDE.md allows only `main`, `testing`, `riga` and a
  short-lived `hotfix-X.Y.Z`. A separate `stable` branch would need that rule
  changed (Q9).
- **The release tool builds from `main`** (after `testing` is merged and the
  version bump is the last commit, as CLAUDE.md already says for a release),
  or from a `hotfix-X.Y.Z` branch. Today it builds clinic releases from
  `testing` (docs/RELEASE.md §1, "Which branch"). `releaseBranchProblem` checks
  against `releases/wivo/<version>/release.json` instead of a clinic's.
- **`riga` retires** with Dentiks's move (§5.6). Nobody commits to it until
  then, as today.

### 5.5 What changes in the release tool

- `--clinic <id>` becomes `--channel stable|beta`. The build id is always `wivo`.
- Publishing goes to R2 (or the shared repository), not `clinics/<id>.json`'s
  `releasesRepo`.
- `release:publish` writes the version's files first, then `updates.json`,
  then `latest.yml`, then re-reads both from the public address and checks them
  with `checkAppUpdate`, as now.
- `make-license.mjs --publish` writes `licences/<org>.json` on the shared
  channel instead of a clinic's `licence.json`.
- The phone-branch instruction it prints today goes away: `main` is the web
  app.
- For Dentiks only, until §5.6 step M7, the old commands keep working
  unchanged.

### 5.6 Moving Dentiks without breaking its updates

**Today on Dentiks's machines:** build `dentiks`, reading
`Wivodent/wivo-dentiks-releases` (`stable`) every 30 minutes, taking only
statements that name `dentiks`, and a licence from the same release. Phones at
`wivo.dentiks.lv` (Pages `wivo-dentiks`, branch `riga`).

**Rule: the new channel runs next to the old one. The old one is retired
only when every machine has moved. Nothing is renamed before that** (the
repository, the branch and the Cloudflare project keep their names; CLAUDE.md
warns against reusing old `SniperInSuit` names, and a renamed repository would
depend on a redirect again).

| Step | What | Who | Check before going on |
|---|---|---|---|
| M0 | The shared channel exists (R2 and `updates.wivodent.com`), the shared build `wivo` is released on `beta`, and a Wivo test machine with a licence for a fresh demo project (never Dentiks's) updates through it twice in a row | Kevin | Both updates installed and signed; `updater.log` clean |
| M1 | **Dentiks's new licence** with `conn`, `slug`, `web`, `channel: stable` and `seq`, signed by YubiKey C, published through **today's** feed (`make-license.mjs renew … --publish --clinic dentiks`). Today's app installs it (it is v2, its `org` and `api` are Dentiks's) and ignores the new fields | Kevin | Settings → Licence on one Dentiks machine shows the new issue date |
| M2 | **The bridge release** `2.x.y`, the last `dentiks` build, published to the old repository. Its code is the shared code: it takes its connection from the licence (same as the baked one, and refuses if they differ), and **reads updates from the shared channel first, and from the old repository second**. From the shared channel it accepts statements for build `wivo`; from the old one, only for `dentiks` | Kevin | Installed on every Dentiks machine that is on (the old channel's download counts, below) |
| M3 | **The first shared stable release** `2.x.(y+1)`, build `wivo`, on `stable`. The bridge installs it from the shared channel. From this version on, the app reads only the shared channel | Kevin | One Dentiks machine shows the new version and "Updates: updates.wivodent.com" in Settings |
| M4 | **The phones.** `wivo.dentiks.lv` moves from the `wivo-dentiks` Pages project to the shared web app (a custom hostname mapped to `dentiks`). The origin stays the same, so phones keep their sessions, installed app and push subscriptions. The VAPID public key read from the database must be the one Dentiks uses today | Kevin | A Dentiks phone opens without signing in again and receives a push |
| M5 | **Watching the stragglers** (below) | Kevin | No machine below 2.x.(y+1) for 14 days |
| M6 | **Closing the old channel for stragglers.** If a machine stays behind (off for weeks), the old repository's list gets `min_version` = the bridge (docs/RELEASE.md §6a): such a machine takes the bridge at its next start, then the shared release | Kevin | — |
| M7 | **Retiring:** the old list is no longer re-signed (it expires after 30 days, which stops nothing: no machine reads it); the old repository is archived read-only and kept, not deleted or renamed; `riga` is no longer moved, and deleting it is Kevin's call; the `wivo-dentiks` Pages project is deleted once `wivo-dentiks.pages.dev` is out of Dentiks's Auth redirect list; `clinics/dentiks.json` loses `releasesRepo`, `cloudflareProject` and `phoneBranch`, and its public values move to `wivo-platform`; CLAUDE.md's Branches section is updated | Kevin, with a docs change | All of M5 |

**How the move is observed, without telemetry:**
- **The old channel's download counts.** Each Dentiks desktop below M3 fetches
  `latest.yml` from the old repository every 30 minutes (about 48 times a day
  per machine). `gh api repos/Wivodent/wivo-dentiks-releases/releases/tags/stable`
  gives each file's `download_count`. The daily increase, divided by about 48,
  is roughly the number of machines still on the old channel. After M3 it
  should fall to zero. (Verify on the old repository before M2 that the count
  grows as expected; it counts requests, not distinct machines.)
- **The owner's own view (optional, recommended).** A small table in the
  clinic's own database, `app_device_seen`: a random id per installation, the
  client (desktop or phone), the version, last seen. `org_id`, RLS so only the
  owner and admins read it, `ensure_mfa_policies()`, a leak test,
  `lock_anon_functions()` (CLAUDE.md). Settings → Devices shows "9 desktops on
  2.x.(y+1), 1 on 2.x.y, last seen 3 days ago". It stays in the clinic's
  project. Dentiks's owner can read it out to Kevin; Wivo cannot read it.
- **Later, with consent:** the clinic's version report to the admin console
  (docs/ADMIN-CONSOLE.md §5), after the lawyer.

**If something goes wrong:**
- M2 keeps the old repository as a second source, so a fix can still reach
  bridge machines as a `dentiks` release if the shared channel has a problem.
- Until M3 nothing has changed for Dentiks's phones.
- A refused update never stops work (docs/RELEASE.md §3).

---

## 6. Provisioning a clinic's Supabase project (clinic-owned, always)

### 6.1 What the buyer does on Supabase's side, step by step

The status page (§7.6) shows this as a checklist with screenshots, and checks
each step through the API once the buyer has connected. Wivo cannot do these
for them: the account, the organisation and the card are the clinic's.

1. **Create a Supabase account** at supabase.com → *Start your project* →
   sign up with the clinic's work e-mail (not a personal one; this account will
   own the clinic's data).
2. **Turn on two-factor sign-in:** avatar → *Account preferences* →
   *Security* → *Add new factor* (authenticator app).
3. **Create an organisation:** *New organization* → name: the clinic's company
   name; type: *Company*; plan: **Pro**.
4. **Add a card:** *Organization settings* → *Billing* → *Payment method* →
   add the company card; billing address and VAT number for Supabase's
   invoices. Leave the **spend cap on** (as Dentiks, docs/CLINIC-SETUP.md §1).
5. **Do not create a project.** Wivo creates it.
6. Back on Wivo's status page: **Connect Supabase**.

**Why Pro:** free projects pause after a week without use and have a 50 MB
file limit, too small for scans (ROADMAP-2.5.md §4). What the clinic pays
Supabase is shown at checkout (§13), so it is not a surprise.

### 6.2 Connect Supabase: what Wivo asks for, and why

**Connect Supabase** is a Supabase OAuth authorisation to Wivo's registered
OAuth app, with PKCE. The buyer signs in to Supabase, chooses the
organisation, and sees the permissions before approving. Wivo's worker then
exchanges the code for a token (the exchange also needs Wivo's client secret,
which is why the token passes through Wivo's server: §5c, C1).

**The permissions requested.** Names follow Supabase's OAuth scope list, which
must be checked against Supabase's current documentation when the OAuth app is
registered (the list in ARCHITECTURE-INSTANCES.md §5d's sources):

| Scope (verify the exact name) | Used for | Not used for |
|---|---|---|
| Organizations: read | Check the organisation's plan (Pro) and region rules; list members at the end to prove no Wivo member exists | — |
| Projects: write (implies read) | Create the project `wivo-<slug>` in the chosen EU region; poll until healthy | Deleting or pausing anything |
| Edge Functions: write | Deploy `wivo-update` and the other functions, from the signed package's bundles | — |
| Secrets: write | Set the one-time setup secret for `wivo-update`, set the e-mail sending settings, then **delete the setup secret** | Reading any secret |
| Auth: write | Site URL, redirect URLs, sign-up off, password length, OTP lifetime, MFA (TOTP) on, SMTP, the e-mail templates | Reading or creating users |
| Storage: write | The project's upload limit (1 GB, docs/CLINIC-SETUP.md §4) | Reading any file |
| API keys (or the scope that covers them): read | Read the **publishable** key for the licence | Never `reveal` a secret key (below) |

**Not requested:** Database (read or write), Analytics, Domains, Environment
or branches, or anything else. The schema goes in through `wivo-update`, which
uses the project's own database connection and needs no token (§5b).

**Two things to verify with Supabase before building** (Q1):
- **whether an OAuth token is really limited to its scopes.** §5c recorded that
  Supabase's guide said such tokens "may still give full Management API access
  until fine-grained control is complete". If that still holds, the table above
  is what Wivo *uses*, not what the token *can* do, and the plan must say so
  to the buyer. Revocation (§6.4) is then the real control;
- **how the publishable key is read without the secret key ever arriving.**
  The legacy keys endpoint returns the `service_role` key in full. The worker
  must use an endpoint that does not reveal secret keys (or create a
  publishable key and read only that response), and its HTTP client keeps only
  the publishable key and drops the rest before anything is stored. A test
  proves that a response containing a secret key never reaches storage or a
  log.

### 6.3 What gets provisioned, in order

Each step checks whether it is already done, so a retry changes nothing (the
pattern of scripts/network-connect.mjs).

1. **Check the organisation:** Pro plan, no existing project named
   `wivo-<slug>`.
2. **Create the project:** name `wivo-<slug>`, region **`eu-north-1`
   (Stockholm)** by default or **`eu-central-1` (Frankfurt)** if the buyer
   chose it (lawyer L2: EU), Data API on, automatic RLS off (as
   docs/CLINIC-SETUP.md §1; verify that the API exposes both). The database
   password is random, held in memory for this call only, and never stored or
   shown. The buyer can reset it in their dashboard.
3. **Wait until healthy.**
4. **Deploy `wivo-update`** from the signed package's bundle, with the root
   keys pinned in its code (§5a, §5e). The worker checks the package against
   the signed list with `shared/release` before deploying anything.
5. **Set the one-time setup secret** (a random value, also kept by the worker
   for the next step only).
6. **First install through `wivo-update`** with that secret, accepted only
   while the ledger is empty (ARCHITECTURE-INSTANCES.md §6b step 3.3). In one
   transaction, from the signed package:
   - every migration (sql/000 to the newest) and their ledger rows;
   - the Storage buckets and their policies;
   - **the Vault values, made inside the project:** the functions address; a
     random secret for the scheduled jobs; the VAPID pair for push. Nothing of
     these is returned to the worker;
   - the scheduled jobs;
   - the clinic row with the organisation id the worker chose (so the licence
     can name it), its name, code prefix, country and language;
   - the hash of the owner's claim code (§6.5);
   - the setup record in the clinic's own audit log: which version, which
     steps, when, and that Wivo's access ends next.
7. **Deploy the other functions** from the same package: `send-notifications`,
   `team-account`, `account-security`, `file-link` (as docs/CLINIC-SETUP.md
   §8.2). Not `public-booking`, `send-invoice(s)` or the Network functions:
   those are the clinic's later choices.
8. **Auth settings:** Site URL and redirect URL (§4.4); "Allow new users to
   sign up" off; minimum password 10; e-mail OTP 24 hours; MFA TOTP on;
   confirm e-mail and secure e-mail change on; SMTP through Wivo's default
   sending (§9); the templates from docs/auth-email-templates/.
9. **Storage:** upload limit 1 GB (the `job-files` bucket's own limit is set by
   the migration).
10. **The read-only checks** (`schema_check.sql`, `trigger_check.sql`,
    scheduled jobs) through `wivo-update`. Any row stops provisioning.
11. **Delete the setup secret.**
12. **Read the publishable key** (§6.2).
13. **The licence** (§8), then `licences/<org>.json` and the slug's
    `/connection` (§4.4).
14. **Drop Wivo's access** (§6.4).

**Code changes this needs before it works** (none of them built today):
- `wivo-update`'s first install on an empty project (DB-UPDATES-PLAN.md built
  the "adopt" path for Dentiks; the setup-secret path of §6b is not built);
- the database package in the release tool (DB-UPDATES-PLAN.md §2.1);
- the functions read their settings from Vault instead of function secrets
  (§5c already asks for this), and the scheduled jobs' caller is checked
  against the Vault secret instead of `WIVO_SERVICE_SECRET_KEY`
  (`_shared/serviceAuth.ts`), so no Supabase secret key has to be copied
  anywhere. To verify: which keys Supabase injects into Edge Functions today,
  since a new project's gateway refused the legacy JWT for the scheduled job
  (docs/CLINIC-SETUP.md §3);
- `send-notifications` reads the VAPID pair from Vault;
- a `stable` function that returns the VAPID public key to the app;
- the time a first install of ~170 migrations takes inside one Edge Function
  call, against Supabase's wall-clock limit (verify; if too long, the baseline
  of docs/MIGRATIONS.md §1 shortens it).

**After provisioning, the clinic's own steps** (in the app, not Wivo's):
- **Function updates:** Settings → Updates asks the owner to create the
  functions-only token (§5c option 1) or to use the short-lived one per update
  (option 4). Until then, migrations still install; function updates wait.
- **Their own e-mail domain** (§9).
- **The Wivo Network, online booking, invoices by e-mail:** each its own
  opt-in, later.

### 6.4 Dropping Wivo's access, and proving it

1. **Revoke the token** with Supabase's OAuth revoke endpoint (verify its
   address and that it revokes the refresh token and every access token from
   it).
2. **Check:** call `GET /v1/projects` with the old access token. It must be
   refused (401). A 200 stops the order in `needs_attention` and alerts Kevin.
3. **Check the organisation's members** were listed with the token just before
   revoking: no member is Wivo or Kevin. (With OAuth, Wivo is never a member.
   This check is for Step 0's fallback, §11.)
4. **Delete** the encrypted token record and the per-order encryption key in
   `wivo-platform`. What stays is the event: "access granted at …, scopes …,
   revoked at …, check 401 at …".
5. **Tell the buyer** on the status page and in the welcome e-mail: "Wivo's
   access to your Supabase organisation ended at 12:04 and was checked." With
   how to see it themselves: Supabase → *Organization settings* → the list of
   authorised OAuth apps (Wivo is not there), *Team* (only their people),
   *Account* → *Access tokens* (none from Wivo).
6. **The same record** is in the clinic's own audit log (step 6.6's setup
   record, completed by the app at the owner's first sign-in from the
   `/connection` status, or by a second `wivo-update` call before revoking).

**If revocation fails:** the order stays `needs_attention`; Kevin revokes by
hand and asks the buyer to remove the app's authorisation in their
organisation; the access token expires by itself (verify its lifetime). The
buyer is told in plain words. Provisioning is not "done" until access is gone.

**A time limit:** whatever happens, the worker revokes and deletes the token
**24 hours** after the grant. A provisioning that did not finish in that time
asks the buyer to connect again.

### 6.5 The first owner

**The owner sets their own password on their own computer.** No invite link
passes through anyone's e-mail, and Wivo never sets a password.

1. The worker makes a **claim code** (for example 4 × 4 characters), shows it
   on the status page and puts it in the welcome e-mail, and sends only its
   **hash** to `wivo-update` (§6.3 step 6). It forgets the code after the
   e-mail is sent.
2. The buyer installs Wivo, opens the licence, and sees **Create the owner
   account**: e-mail (prefilled from the licence's order, editable), password
   twice, claim code.
3. `wivo-update` (a new `claim` action, anon-callable only for this, so
   `anon_allowed_functions()` names it with the reason, CLAUDE.md) creates the
   user and makes them the clinic's owner **only if** the clinic has no owner,
   the code's hash matches, and the code is under 14 days old. Three wrong
   codes lock it for an hour. The claim is in the clinic's audit log.
4. The owner signs in and **must enrol the authenticator** at once (sql/098).
5. **If the claim code is lost or expired:** the buyer asks for a new one on
   the status page. Wivo cannot make one without access, so the fallback is
   the buyer's own Supabase dashboard: *Authentication* → *Users* → *Add
   user* (as docs/CLINIC-SETUP.md §11.1), then the app's existing first-clinic
   flow. The status page walks them through it.

**Why not a Supabase invite e-mail:** the invite link would pass through the
default e-mail sending (§9), which is Wivo's account.

**Why the code is safe enough:** the worker could in theory use it before the
buyer does. If it did, the buyer's claim would fail with "This clinic already
has an owner", and the audit log in their own project would show when. It is
a bootstrap code with one use.

---

## 7. The pipeline: Checkout → webhook → worker → licence → e-mail

### 7.1 Where it runs

**A new Supabase project, `wivo-platform`,** in a **separate Supabase
organisation** from `wivo-admin`, the Network and any test project (EU,
Stockholm, Pro). It holds the strongest credentials Wivo has online (the
OAuth client secret, the Stripe secret, the KMS signer, the Cloudflare and
e-mail tokens), so nothing else shares its organisation.

- **Edge Functions:** `checkout` (makes the Stripe Checkout session),
  `stripe-webhook`, `oauth-callback`, `provision-step`, `order-status`.
- **Database:** orders, steps, events, acceptances (§10), with RLS on every
  table, nothing for the anon key except what `order-status` returns through
  its function, and the same tests as the console (a table without RLS fails).
- **The driver:** pg_cron every minute calls `provision-step`, which takes due
  orders with `for update skip locked` and advances **one step per call**. No
  call waits on a slow step: project creation is "create", then a later call
  "is it healthy?".
- **Code:** the provisioning steps are one library with every outside call
  passed in (as `connectClinic()` in scripts/network-connect.mjs), used by both
  the Step 0 command (§11) and the worker. The library lives in this repository
  (`shared/provision/`), next to `shared/license` and `shared/release`, which it
  needs. Where the platform's own code lives (here, or a private repository like
  `Wivodent/wivo-admin`) is Q4.
- **Alternative considered:** Cloudflare Workflows (durable steps, retries and
  sleeps built in). Not recommended now: everything else Wivo runs is Supabase,
  and the PGlite tests cover a Postgres state machine.

### 7.2 Stripe Checkout

- The **Build your Wivo** page (docs/WEBSITE-PLAN.md §6) collects modules,
  seats, country, the clinic's name and the wished slug, then calls `checkout`.
- `checkout` checks the module set with `moduleSetProblem` (shared/license),
  the slug (free, not reserved), and makes a Checkout session:
  - `mode: subscription`, one Stripe Price per module (quantity = seats where
    priced per seat), monthly or yearly;
  - `tax_id_collection` on (VAT number), billing address required;
  - `consent_collection.terms_of_service: required` with text that links the
    exact versions of the terms and the DPA (§10);
  - `client_reference_id` = the order id; metadata = slug, modules, seats,
    region, language;
  - success URL = the status page (§7.6).
- No card data touches Wivo. Stripe is Wivo's own processor for Wivo's
  customers, not a processor of clinic data.

### 7.3 The webhook

- `stripe-webhook` verifies the `Stripe-Signature` header with the endpoint
  secret, stores the event (**unique on the event id**, so a repeat does
  nothing), and answers 200 at once. Work happens in `provision-step`.
- Events used:
  - `checkout.session.completed` with `payment_status: paid`, or
    `checkout.session.async_payment_succeeded` for slower methods: the order
    becomes `paid`. An unpaid session never starts provisioning;
  - `invoice.paid`: extend the licence (§8.4);
  - `invoice.payment_failed`: tell the owner, nothing else yet (Stripe retries);
  - `customer.subscription.updated`: modules or seats changed, new licence;
  - `customer.subscription.deleted`: the end of the contract (§8.4).

### 7.4 The order's states

```
paid → waiting_for_supabase → org_checked → project_created → project_healthy
     → update_function_deployed → schema_installed → functions_deployed
     → auth_configured → storage_configured → checks_passed → setup_secret_deleted
     → licence_issued → access_dropped → welcome_sent → ready
any step → retry (backoff) → needs_attention (Kevin alerted)
```

`waiting_for_supabase` waits for the buyer (§6.1), with reminders after 1 and
3 days. Everything after it is automatic.

### 7.5 Idempotency, retries and failure

- **One order per Checkout session** (unique on the session id).
- **Every step is re-entrant:** it first looks for what it would create
  (the project by name in the organisation, a function's version, a setting's
  value) and records outside ids as soon as they come back.
- **Retries:** 1 min, 5 min, 15 min, 1 h, 6 h; after the fifth failure the
  order is `needs_attention`, Kevin gets an e-mail, and the buyer's page says
  "We are on it. You don't need to do anything."
- **A 4xx that will not get better** (organisation not on Pro, region refused,
  slug taken in the meantime) goes straight to a message the buyer can act on.
- **The token's 24-hour limit** (§6.4) holds through retries.
- **What is logged:** the step, method and path template (`POST
  /v1/projects/{ref}/secrets`), the status code, the duration and an error
  code. **Never** a body, a header, a token, a key or a password. `logSafe.ts`
  (supabase/functions/_shared) is the pattern; a test sends a response
  containing a key-shaped string and asserts that no log line or table row
  contains it.
- **The OAuth token between steps** is stored encrypted with a per-order key
  held in the function's secrets, and deleted with the key at §6.4.
- **Refunds:** an order that cannot be finished is refunded by Kevin in Stripe
  (automatic refunds later, Q11).

### 7.6 The buyer's status page

`https://wivodent.com/welcome/<order id>#<status token>`. The token is in the
fragment, never sent in a log line, and `order-status` returns only:
- the step list with ✓, "in progress" or "waiting for you";
- for `waiting_for_supabase`: the checklist of §6.1 and the button;
- at the end: the download link, the licence file, the claim code, the web
  address, and **"Wivo's access ended at … (checked)"**.

No project address beyond what the licence holds, no key, no error text. It
reads in English first (i18n as the app: English source, Estonian, Russian,
Latvian as the site's languages, docs/WEBSITE-PLAN.md §3).

### 7.7 The welcome e-mail

Sent by Wivo, to the buyer, about Wivo's own business:
- the installer link (`https://updates.wivodent.com/Wivo-Setup.exe`, the
  permanent alias) and its SHA-256;
- the licence as an attached `.wivolicence` file and as text;
- the claim code (§6.5);
- the web address `https://<slug>.wivodent.com`;
- "Wivo's access to your Supabase organisation ended at …";
- what to do next: install, open the licence, create the owner account, add
  the authenticator, invite the team.

The licence holds no secret. The claim code is one-use (§6.5).

---

## 8. Licence signing with an online key

### 8.1 The key

- **A separate Ed25519 key in a cloud KMS, hardware-backed, in the EU.**
  Never one of the YubiKeys, never the release or update key.
- Candidates (verify Ed25519 support and EU locations before choosing):
  Google Cloud KMS (`EC_SIGN_ED25519`, HSM protection level); AWS KMS (check
  whether it signs Ed25519 today). Azure Key Vault does not offer Ed25519.
- **The worker can only ask it to sign.** The KMS identity it uses has the
  single permission "sign with this one key version". It cannot export, create
  or destroy keys.
- **What it signs:** exactly the licence's signed bytes
  (`WIVO-LICENCE-1\nWIVO1.<payload>`, shared/license), so a licence from it
  verifies with today's code once its key is trusted.

### 8.2 How the app trusts it

Two ways (Q3):
- **(a) Certified by root A (recommended).** A certificate of purpose
  `licence`, signed by root A at a root ceremony (docs/YUBIKEYS.md), valid a
  year, published with the update list's certificates. The app and the web app
  accept a licence key that a pinned root certified for `licence` and that is
  not revoked. A leak is answered with a root-signed revocation in the list,
  with no app release. This needs certificate support in the licence check,
  which today uses a fixed list (`LICENCE_PUBLIC_KEYS`, src/main/license.ts).
- **(b) Its public key added to `LICENCE_PUBLIC_KEYS`.** Simpler, but rotating
  or revoking it needs an app release that every machine installs.

### 8.3 What a leaked online key could do, and the limits on it

A licence now decides where an app connects. A thief with the key could make
a licence for a look-alike project and send it to a clinic's staff.
- **A delivered licence never moves an installed app:** the feed accepts only
  a licence for the same organisation and the same address (docs/RELEASE.md
  §7). Only a fresh install that someone pastes a licence into is exposed, and
  the app shows the clinic's name and asks to confirm (B1.4).
- **The worker refuses to sign** a licence whose organisation is not one of its
  own orders, or whose address is not the project it created.
- **Every licence the key signs** is recorded in `wivo-platform` (hash,
  organisation, time) and can be compared with the KMS's own audit log, so a
  signature the worker did not ask for is visible.
- **Revocation** through root A (8.2a).

### 8.4 Renew, change and end with payment

- **Term = the paid period plus 7 days.** Monthly payment → a licence to the
  end of the paid month plus 7 days; yearly → the year plus 7 days. After
  `exp`, the app's 14 days of grace (`GRACE_DAYS`), then read-only (docs/RELEASE.md §7a).
- **`invoice.paid`** → a new licence for the next period, published to
  `licences/<org>.json`. Desktops take it within 30 minutes.
- **`invoice.payment_failed`** → the owner is told (e-mail; in the app as the
  existing expiry reminder). Stripe retries over the following weeks (Smart
  Retries; set the schedule to end before the licence's grace does).
- **`customer.subscription.deleted`** (cancelled, or retries exhausted) → no
  new licence. The current one runs out, then grace, then read-only. Nothing
  is deleted: **the data and the project are the clinic's** (§1), and export
  keeps working.
- **A module bought or dropped** → a new licence with the new set, today.
  **The day rule (C8):** a desktop takes a delivered licence only if it was
  issued on a later *day*. The new `seq` field orders licences within a day;
  the app takes a licence with the same `iat` and a higher `seq`. Older
  desktops keep the day rule, so for them a same-day change waits until the
  next day (or is pasted).

### 8.5 The licence feed

`https://updates.wivodent.com/licences/<org-uuid>.json`, the same file format
as today's `licence.json` (`shared/license/published.ts`), written by the
worker (online key) or by `make-license.mjs --publish` (YubiKey C). The
desktop's rules stay as in docs/RELEASE.md §7, with the build check reading
"build `wivo` and this licence's organisation" instead of "this clinic's
build". Organisation ids are random UUIDs, so the files cannot be listed by
guessing. The `/connection` of §4.4 serves the same file.

---

## 9. E-mail: Wivo's sending domain until the clinic connects its own

**What sends e-mail in a clinic's project:** Supabase Auth (password reset,
e-mail change; invites if used) through SMTP, and `send-notifications` (job
notices: the job code and a link, never a patient's name, tooth or price,
supabase/functions/send-notifications). Invoices by e-mail go through the
clinic's own mailbox (`SMTP_*`), and stay off until the clinic sets that up.

**The default:**
- each clinic sends from `no-reply@<slug>.mail.wivodent.com`, with the
  clinic's name as the sender name;
- one sending domain per clinic, so one clinic's reputation or abuse does not
  touch another's, and a key for one domain cannot send for another;
- the worker creates the domain at Wivo's e-mail provider and its DNS records
  in the `wivodent.com` zone through Cloudflare's API, and puts a key
  restricted to that domain into the clinic's project (for SMTP and for
  `send-notifications`). DNS is Wivo's, so there is no wait for the clinic's
  IT;
- the daily limit and its log stay as sql/125 built them.

**The conflict (C2, Q2):** while this default is used, every one of the
clinic's e-mails passes through **Wivo's** provider account: the recipients'
addresses, and the content, which for password e-mails includes a sign-in
link. ARCHITECTURE-INSTANCES.md §6c rejected this for exactly that reason, and
it breaks §1 unless named as an exception. If Kevin keeps the default:
- the provider is configured to keep no message content, if it allows that
  (verify for Resend; Amazon SES keeps no content by default), with logs kept
  as short as it allows;
- Wivo's people never open the provider's message logs; the contract says so;
- the provider becomes a Wivo sub-processor in the DPA (Annex 2);
- the app shows the owner, from day one, "Your e-mails are sent through Wivo's
  e-mail service. Connect your own domain" with the button below;
- the lawyer reads it first.

**Connecting their own domain** (Settings → E-mail, owner only): the owner
creates their own account at the provider (Resend, as Dentiks), adds their
domain, pastes their key with a fresh second-factor code. `wivo-update` stores
it in their Vault and switches Auth's SMTP… **except that** changing Auth's SMTP
needs the Management API, which `wivo-update` cannot call without a token
(§5c). So either the owner pastes the SMTP settings in Supabase's dashboard
themselves (guided, with screenshots), or the functions-only token gains
"Auth: write" (a change to decision 6). Q2 again.

**The alternative that keeps §1 whole:** no default. The buyer creates their
own Resend account during §6.1 (two more steps: sign up, add the domain and
its DNS records), and provisioning waits for the DNS. Slower, and the buyer's
IT has to add DNS records, but Wivo never carries an e-mail.

---

## 10. Terms and DPA at checkout, with an audit trail

- **Two documents, versioned:** Wivo's terms (with the §5d clauses of
  ARCHITECTURE-INSTANCES.md and the not-a-medical-device line) and the DPA
  (docs/legal/clinic-dpa.md, after the lawyer). Each published version is
  frozen at a fixed address (`wivodent.com/legal/terms/2026-12`), and its
  SHA-256 is recorded.
- **Before Checkout,** the Build your Wivo page asks for two ticks: "I accept
  the terms and the data processing agreement (links)" and "I am authorised
  to accept them for <company>". Stripe's own terms consent at Checkout is
  required as well (§7.2).
- **The record,** in an append-only table in `wivo-platform` (no update, no
  delete, for anyone; a trigger refuses both; as the console's `audit_log`):
  order id, company name, VAT number, the person's name and e-mail, the two
  documents' versions and hashes, the time, the IP address (Q10: whether to
  keep it, and how long), the Checkout session id, and Stripe's own consent
  record.
- **A copy to the buyer:** the welcome e-mail attaches both documents as
  accepted (PDF) and names their hashes.
- **A new version of the terms:** shown in the app to the owner, accepted with
  a fresh second-factor code (lawyer L5: a fresh code counts as a signature),
  recorded in the clinic's own audit log and, as a fact (who, which version,
  when), reported to `wivo-platform` through the licence renewal call (Q10).
- **The lawyer decides** whether a click-through acceptance is enough for the
  DPA (GDPR Art. 28(9) asks for writing, "including in electronic form").

---

## 11. Step 0: `provision-clinic`, run by Kevin

Before any website or Stripe automation: **one command, about 10 minutes**,
with the same steps, permissions, revocation and records as the worker.

```powershell
npm run provision -- --slug dentiks2 --name "Clinic name" --country LV --language en `
  --region eu-north-1 --modules jobs,payroll,stock --seats 10 --owner-email owner@example.lv
```

**Who does what:**
1. **The buyer** does §6.1 (account, two-factor, organisation on Pro, card).
2. **Kevin runs the command.** It prints an authorisation link.
3. **The buyer opens the link,** chooses their organisation, approves. Supabase
   redirects to a static page on wivodent.com that shows a one-time code
   ("Give this code to Wivo"). The buyer reads it to Kevin.
4. **The command** exchanges the code (it holds the PKCE verifier; the client
   secret comes from Kevin's password manager, typed hidden, never an argument
   or an environment file), then runs §6.3 steps 1–12 and prints each one as it
   finishes.
5. **The licence:** YubiKey C (PIN, touch), `make-license.mjs`'s own checks,
   then `--publish` to the shared channel (until the online key exists).
6. **Wivo's access ends:** the command revokes the token, checks the 401,
   lists the organisation's members once more, and refuses to say "done"
   otherwise (§6.4).
7. **It prints a setup record** for the buyer (as §6b step 8.4): what was done,
   which version, the time access ended, and that Wivo kept nothing. The same
   record goes into the clinic's audit log.

**Rules the command keeps** (from CLAUDE.md and the existing scripts):
- refuses `PRODUCTION_REF`, the test copy's ref, and any ref in
  `clinics/*.json` (scripts/fake-project.mjs `clinicRefs` does this today);
- every `supabase` CLI call, if any, has `--project-ref`; never `supabase link`;
- no token, key or password on a command line, in an environment file or on
  disk. Its state file (`provisioning/<slug>.json`, not tracked) holds only
  public values and step results, and the test checks it for key-shaped
  strings;
- `--dry-run` sends nothing and prints the plan;
- a second run continues where the first stopped and changes nothing that is
  done;
- **Claude writes it; Kevin runs it.** Claude never connects to the buyer's
  project (CLAUDE.md).

**Kevin's access, dropped as the worker's is:** with OAuth, Kevin is never a
member of the buyer's organisation and his token is revoked at step 6.
**Fallback, if the OAuth app is not ready yet:** the buyer invites Kevin to
the organisation with the least role that can create a project, deploy
functions and set secrets (verify which role), Kevin runs the command with a
personal access token made for this run only (shortest expiry), and at the
end: the buyer removes Kevin from *Team*, Kevin deletes the token, and the
command checks both (the project is no longer in Kevin's `GET /v1/projects`;
the token gets 401) and writes it into the setup record. The fallback is for
the first one or two clinics only.

**The 10 minutes:** project creation about 2 minutes; functions about 3; the
first install under 1 (verify, §6.3); settings and checks under 1; the licence
with a touch under 1; revocation seconds. The buyer's own §6.1 is not in the 10
minutes.

**Tests:** the whole run against a fake Management API (as
scripts/networkConnect.test.ts): a retry after each step changes nothing; a
response with a secret key in it never reaches the state file or the output;
a failed revocation ends in "not done"; production's and the test copy's refs
are refused. Then one rehearsal on a **fresh project with demo data only**, in
an organisation made for it (never the test copy, never a clinic).

---

## 12. Build order, on the version ladder

The app's pieces ship as **patch steps**, each tested and released on its own
(CLAUDE.md, docs/ROADMAP.md). The platform (website checkout, worker) is
outside the ladder, like the website and the console (docs/WEBSITE-PLAN.md
§11). No minor version carries a half of this.

ROADMAP-2.5.md places U3 (one build) and SE3 (setup without Wivo) in 2.6. This
order pulls U3 forward into the current line (2.4.x, slotted between block C's
steps by Kevin), because every new clinic waits on it and Dentiks's move is
easiest early. SE3 becomes this plan's worker. Q7.

| # | What | Where | Size | Migr. | Depends on |
|---|---|---|---|---|---|
| 1 | **Part B:** the connection from the licence (`conn`, `slug`, `web`, `channel`, `seq`), fail closed, "Connect Wivo", the web app's `/connection` check; per-clinic build values moved to run time (§3.2) | app, 2.4.x | L | no | YubiKey C (licences) |
| 2 | **Signed database packages and the first install** on an empty project: DB-UPDATES-PLAN.md §2, plus the setup-secret path; Vault-made secrets (scheduled-job secret, VAPID); functions read Vault; the VAPID public key function | app + functions, 2.4.x | L | yes (169+) | the security review of DB-UPDATES-PLAN.md §5 |
| 3 | **The shared channel:** R2 and `updates.wivodent.com`; `beta`; the release tool's `--channel`; the licence feed by organisation; build `wivo`; CI publishes nothing | tools + app, 2.4.x | M | no | 1 |
| 4 | **Dentiks's move** M0–M4 (§5.6), with the bridge release | release, 2.4.x | M | no | 3 |
| 5 | **The owner's claim** (`wivo-update` `claim`, "Create the owner account") and Settings → Devices (`app_device_seen`) | app, 2.4.x | M | yes | 2 |
| 6 | **The OAuth app** registered in Supabase; the scope check of §6.2 answered | Kevin | S | – | – |
| 7 | **Step 0** `provision-clinic` and `shared/provision/` (§11); one rehearsal | tools | M | no | 1, 2, 3, 5, 6 |
| 8 | **The first self-serve-style clinic by Step 0,** licence by YubiKey C | Kevin | – | – | 7 |
| 9 | **`wivo-platform`:** project, schema, the acceptance record, Stripe in test mode, `checkout`, `stripe-webhook`; Kevin approves each paid order and runs Step 0 | platform | M | own | the lawyer's texts (§10) |
| 10 | **The worker** runs the steps; status page; welcome e-mail; alerts | platform | L | own | 7, 9 |
| 11 | **The online licence key** (KMS), root A's certificate (a root ceremony), certificate support in the licence check, renewals with payment | platform + app, 2.4.x/2.5.x | M | no | Q3 |
| 12 | **E-mail** as Q2 decides: the default sending domain and Settings → E-mail, or the buyer's own account in §6.1 | platform + app | M | maybe | Q2, the lawyer |
| 13 | **Dentiks's old channel retired** (M5–M7) | Kevin, docs | S | no | 4, and the observation |
| 14 | **A security review** of the platform, the OAuth handling and the claim, before the first real paid order; then live Stripe | – | M | – | 10, 11 |

Kevin's testing is the limit, as always (ARCHITECTURE-INSTANCES.md §9).
Rough calendar: steps 1–5 about 3–4 weeks of releases; 6–8 about a week;
9–12 about 3–4 weeks; 14 its own schedule.

---

## 13. Costs per clinic

The clinic's Supabase is the clinic's own contract and bill. Every figure is
an **estimate to verify** on the provider's current price page.

**What the clinic pays Supabase** (shown at checkout, so the total is clear):

| Item | Estimate |
|---|---|
| Supabase Pro organisation | about $25/month, which includes about $10 of compute credit, enough for one Micro project |
| Above the included quotas | storage above 100 GB about $0.021/GB-month; egress above 250 GB about $0.09/GB. Scans are large (CT series 150–600 MB, docs/CLINIC-SETUP.md §4), so storage is the item that grows |
| Point-in-time recovery | optional, about $100/month or more; not needed (daily backups, 7 days, are in Pro) |

**What one clinic costs Wivo:**

| Item | Estimate | Note |
|---|---|---|
| Stripe | about 1.5% + €0.25 per EEA card payment, plus Stripe Billing about 0.7% of billed volume; more for non-EEA cards | On a €150 monthly bill: about €3.5 |
| Stripe Tax | about 0.5% per transaction, if used | Or VAT handled by Wivo's accountant (Q12) |
| E-mail (default sending) | Resend about $20/month for 50,000 e-mails on its Pro plan, and a larger plan for more than 10 domains (one per clinic); or Amazon SES about $0.10 per 1,000 | Per clinic: cents to about $1 a month at 100 clinics. Zero if Q2 chooses no default |
| Cloudflare (R2, Worker, KV, DNS) | likely within free allowances; Workers Paid $5/month for the whole account if needed. A clinic on its own domain: a Cloudflare for SaaS hostname | 100 clinics × 10 desktops × 48 checks a day ≈ 1.4 million reads a month |
| KMS | about $1–3 per key per month (HSM level) plus fractions of a cent per signature | For all clinics together |
| `wivo-platform` | about $10/month of compute in a Pro organisation, or about $25/month as its own organisation (recommended, §7.1) | For all clinics together |

**Not per clinic, but worth deciding for self-serve:** a Windows
code-signing certificate. Today the installer says "unknown publisher"
(docs/RELEASE.md §4). With an on-site visit that is fine; for a buyer
downloading alone it is the first thing they see. Options: an OV certificate
(a few hundred euros a year) or a cloud signing service (around $10/month),
checking availability for an Estonian company (Q13).

---

## 14. Risks

| Risk | What limits it |
|---|---|
| **The OAuth token can do more than Wivo uses** (if Supabase's scopes are not enforced, §6.2) | Revocation within the run, checked; a 24-hour hard limit; the worker in its own organisation; the security review (step 14); the buyer is told plainly |
| **The worker is Wivo's most valuable online system** (OAuth client secret, Stripe secret, KMS signing, DNS and e-mail tokens) | A separate organisation and project; least-privilege tokens (the DNS token for one zone, the R2 token for one bucket, the KMS identity sign-only); no secret in logs; alerts on every `needs_attention`; the security review |
| **A leaked online licence key** points new installs at a fake project (§8.3) | A delivered licence cannot move an installed app; the name check on install; the record of every signature; revocation through root A |
| **A secret key slips into a response the worker stores** | Only endpoints that do not reveal secret keys; a response filter; a test with a key-shaped string (§6.2, §7.5) |
| **Default e-mail sending breaks "Wivo never sees your data"** | Q2: an exception named in the contract, or no default |
| **Dentiks's move strands a machine** | The bridge reads both sources; the old channel stays until the counts show zero; `min_version` on the old list for stragglers (§5.6) |
| **The first install is too long for one Edge Function call** (~170 migrations) | Measure on a fresh demo project; a baseline (docs/MIGRATIONS.md §1) if needed |
| **Supabase's Management API changes** (endpoints, scopes, project options) | All calls in one library with a fake-API test; each step's failure is an order in `needs_attention`, never a half-made clinic left silently |
| **Payment fraud** | Provisioning starts only on a paid session; the clinic pays Supabase itself, so a fraudulent order costs Wivo little beyond the licence |
| **Self-serve buyers without an onboarding call** | The status page's checklist, the in-app setup list (ROADMAP-2.5 SE1/H1), help pages; Kevin watches the first orders |
| **The web app runs whatever Cloudflare serves** | Unchanged from today (ARCHITECTURE-INSTANCES.md §10, question 25); hardware second factor on the Cloudflare account |
| **Marketing or signup wording drifts toward MDR** | The website's claims check (docs/WEBSITE-PLAN.md §8) covers the checkout pages too |
| **Rule drift** | The conflicts in §2 are decided before building, and CLAUDE.md is updated in the same change as each |

---

## 15. Checks, in one list

- The shared build contains no Supabase address or key; a packaged build with
  no licence sends nothing (§3.2).
- An older build accepts a licence with the new fields (§4.1).
- The web app refuses a `/connection` licence whose `slug` is not the host's
  (§4.4).
- A desktop on `stable` refuses a `beta` list, and the reverse (§5.3).
- The bridge accepts `wivo` statements only from the shared channel and
  `dentiks` statements only from the old one (§5.6).
- The worker and Step 0 never store or print a secret key, token or password
  (§6.2, §7.5, §11).
- A first install on an empty project, then the read-only checks, return no
  rows (§6.3).
- After §6.4, the old token gets 401 and the organisation has no Wivo member;
  both are recorded.
- The claim works once, only with no owner, only with the right code, and is
  rate-limited (§6.5).
- A repeated webhook event does nothing; an unpaid session starts nothing
  (§7.3).
- Every step can be repeated without change (§7.5).
- The acceptance table refuses update and delete (§10).
- New clinic-database tables: `org_id`, RLS, `ensure_mfa_policies()`, leak
  test; new functions: `lock_anon_functions()`; migrations ASCII only and new
  files only (CLAUDE.md).

---

## 16. Open questions for Kevin

1. **The OAuth exception (C1, C6).** Allow Wivo's worker to hold a Supabase
   OAuth token for the buyer's organisation during provisioning only, revoked
   and checked at the end? This changes "no clinic ever sends Wivo a token"
   (§5, decision 4) for the setup window, as §6b already did for the setup
   token. And: does Supabase enforce OAuth scopes today (§6.2)? If not, is the
   plan still acceptable with revocation as the control?
2. **E-mail (C2, C10).** Keep Wivo's sending domain as the default, as an
   exception to §1 named in the contract and the DPA, or drop the default and
   have the buyer create their own Resend account during §6.1? And for the
   switch to their own domain: owner pastes SMTP in the dashboard, or the
   functions-only token gains "Auth: write"?
3. **The online licence key (C3).** A KMS key certified by root A (recommended)
   or added to `LICENCE_PUBLIC_KEYS`? Which KMS?
4. **Where the platform lives (C4).** `wivo-platform` as a new project in its
   own Supabase organisation (recommended). Its code in this repository or in a
   new private repository under `Wivodent` (with a new name, never an old
   `SniperInSuit` one)? Should the admin console show orders read-only later?
5. **Shared channels (C5, C9).** One shared channel for every clinic, build
   `wivo`, R2 at `updates.wivodent.com` (recommended) or a shared GitHub
   repository? Retire `clinics/<id>.json` for new clinics?
6. **CLAUDE.md wording (C6):** "a clinic's project changes only through
   `wivo-update` or the provisioning the clinic authorises".
7. **The ladder (C7).** Pull U3 ("one build for every clinic") forward from 2.6
   into 2.4.x patch steps, as §12 proposes? Or keep it in 2.6, and self-serve
   waits until after 2.5.0?
8. **Licence terms (C8).** Monthly licences (paid period + 7 days) with `seq`
   for same-day changes? Should `customer.subscription.deleted` also publish a
   terminating licence (docs/RELEASE.md §7a), or just stop renewing?
9. **Branches.** The shared web app built from `main` (no new branch,
   recommended), or a separate `stable` branch (needs CLAUDE.md's branch rule
   changed)? A beta web app at all?
10. **Legal.** The terms and DPA texts; click-through acceptance for the DPA;
    whether to keep the buyer's IP address and for how long; the default e-mail
    provider as a sub-processor; the new terms version accepted in the app.
11. **Refunds.** By hand (recommended at first) or automatic for an order that
    cannot be provisioned?
12. **VAT and invoices.** Stripe Tax and Stripe's invoices, or Wivo's
    accountant (the console tracks invoices, docs/ADMIN-CONSOLE.md §4.4)? Stripe
    or Montonio (already used for booking fees) for the Baltic market?
13. **Windows code signing** for self-serve downloads: which option, and when?
14. **Slugs.** `<slug>.wivodent.com` (recommended) or a separate zone for
    clinics? The reserved list.
15. **The claim code's lifetime** (14 days proposed) and what the buyer does
    when it runs out (§6.5).
16. **Dentiks.** The order M0–M7, and whether Dentiks's owner should get
    Settings → Devices first so the move can be watched from both sides.
