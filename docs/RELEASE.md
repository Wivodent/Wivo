# Signed desktop releases for a clinic

**Status: built on `testing` (November 2026), not yet run with the real YubiKey.**
Names follow the clinic, never the country or the city. Dentiks (in Riga) is
the first clinic and the example throughout. Its settings are in
`clinics/dentiks.json` (clinics/README.md), and the next clinic is one more file
there.
Kevin's step-by-step guide is docs/CLINIC-ROLLOUT.md (in Estonian). This file
says how an update travels, what the signature covers and why that is safe.
Background: docs/ARCHITECTURE-INSTANCES.md §5a, 5e, 5g (phase 1, slices 1 and 9).

**The shared channel** (one installer, build `wivo`, for every clinic, at
`https://updates.wivodent.com/<channel>/`, stable and beta): the same signing
and checks, with `--channel stable|beta` instead of `--clinic <id>`. How it
works, what Kevin sets up on Cloudflare R2 and how to test it:
docs/UPDATES-CHANNEL.md. Nothing in this file changes for Dentiks.

## 1. The path of one update

```
Kevin's Windows machine (clean `testing`, or a hotfix branch: "Which branch" below)
  npm run release -- --clinic dentiks
                                  build the installer with the clinic's project, phone
                                  address and feed (clinics/dentiks.json), write
                                  releases/dentiks/<version>/ (nothing signed yet)
  npm run release:sign -- --clinic dentiks
                                  (with a database package, first its manifest: §5)
                                  YubiKey C (PIN once, two touches) signs
                                    - the list (updates.json, update key, slot 9c)
                                    - the release statement (app key, slot 82)
                                  then checks both with the app's own code
  npm run release:publish -- --clinic dentiks
                                  uploads to the clinic's repository
                                  (Wivodent/wivo-dentiks-releases), release `stable`:
                                    Wivo-dentiks-Setup-<v>.exe, its .blockmap,
                                    updates.json, then latest.yml
            │
            ▼
A Dentiks desktop (installed from a Dentiks installer, 2.0.5 or later)
  every 30 minutes: electron-updater reads
      https://github.com/Wivodent/wivo-dentiks-releases/releases/download/stable/latest.yml
  a newer version → downloads the installer in the background (sha512 from latest.yml)
  before staging it: fetches updates.json from the same place and checks the signatures
  (src/main/releaseCheck.ts → shared/release checkAppUpdate); refused → stays on its version
  next start: checks it again, installs silently, opens the new version
```

**Where the app reads it:** scripts/build-clinic.mjs builds two values from
`clinics/<id>.json` into the app: the build id (`MAIN_VITE_WIVO_BUILD`, the
clinic's id) and its releases repository (`MAIN_VITE_WIVO_RELEASES_REPO`).
`clinicReleaseSource` in shared/release/release.ts turns the repository into the
address above, and refuses anything that is not `owner/name` and main's own
repository. The main process points electron-updater at that address
(`setFeedURL`), and the signature check reads the list from the same place. The
installer's `app-update.yml` says the same (scripts/electron-builder.clinic.cjs),
and the build checks it. A clinic's build without a repository has no source, so
it refuses every update.

### Which branch (from 2.2.6)

`npm run release` builds from a clean `testing`, as always, **or from a hotfix
branch** `hotfix-X.Y.Z`. A hotfix branch is a small fix on top of what the
clinic already runs, without anything else from `testing`. The build step
allows it only when all four hold, and otherwise refuses and says which one
failed (scripts/release-lib.mjs `releaseBranchProblem`, tested in
scripts/releaseBranch.test.ts):

1. **The branch name is package.json's version.** `hotfix-2.2.6` releases
   2.2.6, nothing else.
2. **The branch contains the commit of the published release.** That commit
   comes from the published version's own `releases/<clinic>/<version>/release.json`
   (the signed statement carries none). The check is `git merge-base
   --is-ancestor <that commit> HEAD`. If that release.json is missing on this
   machine, the build refuses, because it can't tell where the hotfix must start.
3. **The version is above the published one.** With nothing published there is
   nothing to fix: the first release comes from `testing`.
4. **The working tree is clean.**

Starting one, from the commit the clinic runs (2.2.5: `c5f0752`):

```powershell
git switch -c hotfix-2.2.6 c5f0752
# the fix, then npm version 2.2.6 --no-git-tag-version, commit
npm run release -- --clinic dentiks
```

The installer build (scripts/build-clinic.mjs, which `npm run release` runs
and which also runs alone as `npm run dist:clinic`) applies the same four
conditions. It reads no published list, so it checks against the newest
release this machine built for the clinic below the version being built
(`releases/<clinic>/<version>/release.json`). A rebuild of the same version
does not count its own earlier build.

release.json records the branch, and the publish step's phone instruction
names it: push the hotfix branch, then point the clinic's phone branch at the
release commit. Afterwards the fix goes onto `testing` too (cherry-pick), so
the next release from `testing` still has it. A hotfix carries **no
migration**: anything with a migration is released from `testing`.

On the command line, PowerShell may drop the `--` of `npm run release -- --clinic
dentiks`. The options still arrive, because npm passes them on as
`npm_config_clinic` (scripts/clinic-config.mjs `cliOptions`).
`node scripts/release.mjs build --clinic dentiks` also works.

## 1a. The Network app (app.wivodent.com), with 2.6.1

The Network app is a website. It is not in the installer, is not signed, and
none of the commands above touches it: **a push of `testing` is its release.**

| | |
|---|---|
| Address | https://app.wivodent.com |
| Cloudflare Pages project | `wivo` |
| Branch it builds from | `testing` (the project's production branch) |
| What makes it Network only | `VITE_NETWORK_ONLY=true` in that project's variables, with `VITE_NETWORK_URL` and `VITE_NETWORK_ANON_KEY` (docs/NETWORK-SETUP.md, A7) |
| Also published by the same push | the test site, Cloudflare project `wivo-test` |

A clinic's phone app has the same screens at its own address plus `/network`
(Dentiks: https://wivo.dentiks.lv/network). That one is built from the clinic's
phone branch (`riga`), so it changes when `riga` is moved, not before.

So app.wivodent.com is updated in the same step that pushes `testing`, **after
the clinic's build, signature and publish are done** (docs/RELEASE-2.6.1-DENTIKS.md,
step 6), and `testing` is not pushed before that for any reason. The push
publishes everything on `testing`: whatever a screen there needs from a
database has to be in that database first. The 2.6.1 Network screens need
nothing new.

**The check** (five minutes, a phone and a computer, signed in):

1. Cloudflare → `wivo` → Deployments: the newest one is green and its commit is
   the one just pushed.
2. https://app.wivodent.com → Profile: the line at the bottom says
   `Wivo Network · 2.6.1 · <that commit>`. An older number: close the app
   fully and open it again.
3. Phone: a tab bar with the round **+**. Tap it: the tab bar is gone and
   Back / Next is at the bottom. Leave the order: the tab bar is back.
4. Phone: open a sent order → **Add file** → pick any file: a sheet shows the
   file and "Send to …". Press **Cancel**. Nothing appears in the order's
   messages.
5. Computer (a window of at least 1024 px): the navy sidebar, and an order with
   its price beside the status.

Do not send a test order or a test file to a real lab for this.

## 2. What is signed

`updates.json` holds two tokens in shared/release's format. The key signs a
short statement with the SHA-256 of the signed text (docs/YUBIKEYS.md §2):

| Token | Signed by | Says |
|---|---|---|
| the list (`WIVOIDX1`) | YubiKey C's **update** key (D's is the spare) | channel `stable`, a serial that grows, an expiry (30 days by default, at most 30), and the latest desktop release: version, file name, **sha512 and exact size of the installer** |
| the release statement (`WIVOAPP1`) | YubiKey C's **app** key | the same version, file, sha512 and size, the build (the clinic's id, `dentiks`), and the database it needs (the newest migration, `schema`) |

`updates.json` also carries root A's four certificates for C's and D's keys
(shared/release/certificates.ts). They count only because a pinned root signed them.

## 3. What the app refuses

Every check runs on the downloaded bytes, before the update is staged and again
before it installs (src/main/updater.ts):

- **unsigned, or a bad signature:** the list and the statement must each be signed
  by a key with a valid certificate from a pinned root (A or B), for that
  purpose, and not revoked;
- **another file:** the installer's sha512 and size must equal both signed values;
- **another build:** the statement must name this clinic. A `main` release, or
  another clinic's, is refused even when it is signed;
- **an older or the same version:** it must be newer than the running app;
- **an old list:** an expired list, or a serial lower than one this computer has
  already accepted (`release-floor.json` in userData), is refused.

A refusal never stops anyone working. The app stays on its version, the log
(`updater.log`) says why, and Settings → Licence → Updates shows it.

## 4. Why this is safe

- **The address is not trusted.** GitHub, the network or a stolen GitHub
  sign-in can withhold an update or serve an old one. None of them can make a
  clinic's desktop install anything: that needs a signature from a hardware
  key, with its PIN and a touch. The private keys never leave YubiKeys C and D.
- **Main's releases can never reach a clinic, and one clinic's never reaches
  another.** There are three separate locks:
  - main's CI publishes to `Wivodent/Wivo`, which a clinic's app never reads,
    and the tool and the app both refuse that repository as a clinic's;
  - main's `GITHUB_TOKEN` cannot write to a clinic's repository;
  - a clinic's app refuses any release statement that does not name its clinic.
- **The checker is the one the app runs.** `release:sign` checks the new
  `updates.json` against the installer on disk with `checkAppUpdate`, the same
  function the desktop calls, before it writes anything. `publish` checks it
  again. A test signs through a stand-in `ykman` and verifies with the app's code
  (scripts/releaseTool.test.ts).
- **Why GitHub Releases, with a repository per clinic:**
  - the installer is ~90 MB, and Cloudflare Pages takes files up to 25 MiB;
  - R2 would need a new account and API token;
  - GitHub Releases is free and already Kevin's (hardware second factor);
  - it serves `releases/download/<tag>/<file>`, which matches the list's address
    format (`<source>/stable/updates.json`) exactly;
  - a repository per clinic keeps each clinic apart from main and from the other
    clinics.

  The repository holds only release files and is public. The clinic's address
  and public key are in its phone app's bundle anyway, and the installer holds
  nothing else (the build refuses any secret).

**What this does not cover:**
- The first install (2.0.5, the last one by hand) is trusted through its SHA-256,
  handed over by another channel. The `.exe` carries no Authenticode certificate,
  so Windows still says "unknown publisher".
- The phone app (Cloudflare `wivo-dentiks`, which builds the `riga` branch) runs
  whatever Cloudflare serves (ARCHITECTURE-INSTANCES.md §5g, decision 25).
- A Mac or Windows machine with malware could ask the key to sign something else
  while Kevin touches it for a release. The tool shows what is signed.

## 5. Database migrations: signed database packages

Built on `testing` (docs/BUILD-LOG.md, step 2; docs/DB-UPDATES-PLAN.md). **Not
switched on for any clinic until the security review of DB-UPDATES-PLAN §5 is
done** and the steps of docs/CLINIC-ROLLOUT.md §6 are through on the test copy.
Until a clinic's database is set up for them, migrations are applied by hand
as before (5c).

### 5a. What the release tool makes

```
npm run release -- --clinic dentiks [--database] [--note "…"]
    when sql/ has a migration that no listed package has yet (or --database):
    releases/dentiks/<v>/database.json   every migration sql/NNN_*.sql, in order, and the
                                         read-only checks schema_check.sql, trigger_check.sql,
                                         orphan_users.sql (each finds NO rows on a healthy
                                         database); a migration that would end the install's
                                         transaction (COMMIT, BEGIN, VACUUM, CONCURRENTLY…) is
                                         refused here, never stripped (shared/release transactionSafe)
npm run release:sign -- --clinic dentiks
    YubiKey C, update key (slot 9c): the package's MANIFEST (one touch, its own PIN round:
                                     the list names the signed package's exact bytes, so the
                                     manifest is signed first), checked with wivo-update's own
                                     checkPackage, then
    YubiKey C: the list and the release statement, as before (two touches)
    releases/dentiks/<v>/wivo-update-<v>.json   the package: the signed manifest, root A's
                                                certificates, every file as base64
    updates.json's list gets a `versions` entry: the package's sha256 and exact size,
                                                the migrations it brings, the note
npm run release:publish -- --clinic dentiks
    uploads the installer, then the package, then updates.json, then latest.yml,
    and reads them back
```

- **Packages are cumulative.** Every package has every migration; the clinic's
  ledger (`wivo_schema_migration`, sql/119) decides what runs, and refuses a
  package whose history differs from what it installed (planInstall).
- **`manual_only`.** An approver installs each package (owner, or a member
  with Install updates, with a fresh code). Automatic installs are not built.
- **Edge Functions are not in packages yet** (DB-UPDATES-PLAN decision 3):
  function changes stay a deploy by Kevin, and the release notes say which.
- A release with no new migration ships no package; the list keeps the
  earlier ones.

### 5b. In the clinic, once its database is set up for database updates

1. The project's own `wivo-update` checks Wivo's signed list every night
   (pg_cron, 03:23 UTC, sql/170), and when an approver presses **Check now**.
2. Approvers see **"Database update <v> is ready"** with the migrations it
   brings. **Install** asks for a fresh authenticator code; `wivo-update`
   fetches the package itself, checks it against the list and Wivo's
   signature, runs the new migrations and their ledger rows in **one
   transaction** (a failure changes nothing), then the read-only checks.
3. **Desktops wait for their database.** A desktop update whose release names
   a migration (`schema`) the clinic's database has not installed stays staged:
   Settings → Updates says "<v> is downloaded and waits for this clinic's
   database update". It installs at the first start after the database has it
   (`ledger_has`, sql/170; src/main/databaseWait.ts). The version that runs
   keeps working meanwhile.

Setting a database up is one of two things, each allowed once:
- **Adopt** (a database built by hand, as Dentiks's): the owner, in Settings →
  Updates, **Set up database updates**, with a fresh code. `wivo-update` runs
  the newest package's read-only checks first and goes on only if they find
  nothing (the database is exactly what the package's migrations build); then
  it records every migration of the package in the ledger with the signed
  sha256, runs none of them, makes the scheduled jobs' secret in the project's
  Vault and schedules the nightly check.
- **The first install** (an empty project, docs/PLAN-SELF-SERVE-ONBOARDING.md
  §6.3): only with the one-time setup secret (`WIVO_SETUP_SECRET`); every
  migration, the ledger, the project's own secrets (job secret, push key
  pair) and jobs, in one transaction. Used by the provisioning of later steps.

### 5c. By hand, for a database that is not set up yet

1. `npm run release -- --clinic <id>` prints the newest migration this version
   needs (`schema`) and the migrations added since the last published release.
2. **Run them in the clinic's database before signing.** Kevin runs them after
   the test copy, in the SQL Editor, then `notify pgrst, 'reload schema';` and the
   read-only checks (`sql/checks/schema_check.sql`, `trigger_check.sql`).
3. `release:sign` lists them again and asks you to confirm that the database is
   ready for them (set up for database updates, or applied by hand).

A desktop whose database is not set up for database updates does not wait
(`ledger_has` answers "not set up"). If it updates before its database does, it
keeps working: screens that need a new column fall back (the existing
"database is behind" handling), and Settings → Database shows what is missing.
It never tells anyone to run SQL.

## 6. The list's expiry

The list expires **30 days** after signing. That is the default and also the
most (Kevin, November 2026; before that 14 days, §5g). Every release makes a new
list. A clinic's desktops read the list only when they download a new version,
so an expired list matters only for a computer that downloads after it expired:
that computer waits for the next list.

To re-sign without a new version (one touch):

```
npm run release:sign -- --clinic dentiks --refresh
npm run release:publish -- --clinic dentiks --refresh
```

`--days N` signs a shorter list.

The build (`npm run release`) takes no `--refresh`: it refuses and names these
two commands.

## 6a. The minimum version (from 2.2.1)

The list can say which desktop version is the oldest that may still save:
`min_version`, signed with the list by the update key (YubiKey C, slot 9c).
It needs no SQL and no access to the clinic's database. It reaches every
desktop within 30 minutes, the same way as an update.

**What a desktop below it does:**
- a full screen: "Please update Wivo", the running version and the minimum,
  with **Update now** and **View only**;
- **Update now** fetches the update at once, then becomes **Restart and
  update**;
- **View only** hides the full screen; a bar stays at the top with **Update
  now**;
- **nothing is saved**: the app refuses every save before it is sent (tables,
  saving functions, uploads, deletions, account changes) with the same "Update
  Wivo" message the database gives an old build (docs/MIN-VERSION.md);
- **reading goes on**: lists, jobs, files, previews, exports, chat history,
  and the audit entries that reading leaves (opening a job, a download, an
  export).

**Which desktops:** 2.2.1 and later. A build before 2.2.1 doesn't read the
minimum, so the first release that can ask anything is the one after 2.2.1.
Before that, the only ways are a restart (the update installs at the next start)
or the database minimum (docs/MIN-VERSION.md).

**Setting it, with a release:**

```
npm run release -- --clinic dentiks --min-version 2.2.1
npm run release:sign -- --clinic dentiks
npm run release:publish -- --clinic dentiks
```

`--min-version` can also be given to `release:sign`. There it wins over the one
given to the build.

**Setting it without a release** (one touch, the published release stays):

```
npm run release:sign -- --clinic dentiks --refresh --min-version 2.2.1
npm run release:publish -- --clinic dentiks --refresh
```

**Removing it:** `--min-version off`, the same way.

**Rules the tool keeps:**
- not given: the next list keeps the published minimum. A release never
  drops it by accident;
- **never above the release the list names**: a desktop below the minimum
  would have nothing to update to. The tool refuses it before the key signs;
- the tool shows "Minimum version: … (new / unchanged / was …)" before
  signing, and the key's prompt names it too.

**What the desktop accepts:** only a list it would accept for an update:
- signed by a certified update key;
- the `stable` channel;
- not expired;
- a serial not lower than one it has already seen;
- a release statement for **its own clinic's build**.

A list copied from another clinic, or from main, sets nothing.

The last minimum accepted is kept in userData (`release-minimum.json`). It
holds from the first second after a restart. It also holds while the list
can't be reached or has expired. Only a newer valid list raises it, lowers it
or takes it away. `updater.log` says when it changed.

**Beware:**
- A desktop below the minimum can update only if the update installs. Set a
  minimum only once that release is published and you have seen one machine
  install it.
- If the update fails, lower the minimum or turn it off (`--refresh
  --min-version off`). Desktops follow at their next check: within 30
  minutes, or at once with Settings → Updates → Check now.
- The phone app is not affected. It loads the newest version from Cloudflare
  on every start.

## 7. A licence, with the updates

From 2.0.7 a clinic's desktops take a new licence from the clinic's own
releases. Nobody pastes it. YubiKey C signs it, the same tool publishes it:

```
node scripts/make-license.mjs renew WIVO1.… --months 12 --publish --clinic dentiks
node scripts/make-license.mjs sign --org <uuid> --name "Dentiks" --api https://<ref>.supabase.co --modules … --months 12 --publish --clinic dentiks
node scripts/make-license.mjs terminate WIVO1.… --publish --clinic dentiks        # the end of a contract, §7a
```

The tool checks before the key is asked to sign:
- for `renew` and `terminate`: the old token is signed by licence key C or D
  (docs/SECURITY-REVIEW-2026-12.md H2). Everything in it is signed again, so
  take it as Wivo issued it (the clinic's releases, `licences/<org>.json`),
  never as a clinic sent it;
- `clinics/<id>.json` has the clinic's `orgId`;
- `--org` is that organisation;
- `--api` names the clinic's database.

After signing, it judges the token with the app's own rules
(`shared/license/published.ts`). Then it uploads `licence.json` to the
`stable` release and reads it back from the public address. The token is
printed either way, so pasting stays possible.

Each desktop checks `licence.json` with every update check: 30 seconds after
start, every 30 minutes, and on "Check now". It installs the licence only when
all of these hold:
- the file names this clinic's build;
- a pinned licence key (C or D) signed it;
- it is a v2 key;
- its organisation is the clinic's: the build's `orgId`, else the installed
  licence's;
- it names the address the app uses;
- it was **issued on a later day** than the licence installed now.

Anything else is refused. The machine keeps its licence, and `updater.log`
says why. The owner then sees **"Licence updated"** with what changed: modules,
users, expiry, plan. A licence fixed on the same day goes by pasting in Settings
→ Licence, which stays the fallback.

The licence is a public signed statement, like the release list. Nothing secret
is in `licence.json`.

A licence's end is `--months N` from today (12 by default) or a date:
`--until YYYY-MM-DD`, with `sign` and with `renew`. Not both.

**The connection in the licence** (RIGA-GO-LIVE.md part B, built on `testing`
after 2.4.0; docs/PLAN-SELF-SERVE-ONBOARDING.md §4.1). `--publishable
<key>` adds `conn`: the first `--api` address with the project's publishable
key, where a build without an address of its own connects. `--slug`, `--web`,
`--channel stable|beta` and `--locations N` add the other optional fields;
every licence gets `seq`, its issue time in seconds. `renew` keeps them and
can add them (Dentiks's M1: `renew WIVO1.… --months 12 --publishable … --slug
dentiks --web https://wivo.dentiks.lv --channel stable --publish --clinic
dentiks`). Apps of 2.4.0 and older ignore the new fields. Refused by the tool,
before the key is asked: a secret key, a `conn` address that is not in
`--api`, and (with `--publish`) a first connection that is not the clinic's
database: a delivered licence never moves an installed app. Desktops with the
new code also refuse such a licence from the feed (`other_conn`), and order
two licences of one day by `seq`; the tool still publishes only a licence of a
later day, because desktops of 2.4.0 keep the day rule.

## 7a. Lepingu lõpetamine (ending a contract)

When a clinic's contract ends, its licence is re-issued with an earlier end. It
reaches the desktops the same way as a renewal. Nobody at the clinic has to do
anything.

```
node scripts/make-license.mjs terminate WIVO1.… --publish --clinic dentiks
node scripts/make-license.mjs terminate WIVO1.… --until 2026-12-31 --publish --clinic dentiks
```

`WIVO1.…` is the clinic's current licence: the last one published
(`releases/<id>/licence/licence.json`) or the one shown in Settings → Licence.

**What the tool makes:**
- the same licence: name, plan, seats, organisation, database address,
  modules;
- issued today;
- ending on `--until`. Without it: **today + 14 days**, or the licence's own
  end if that comes sooner.

**What the tool refuses:**
- an end after the licence's own end (that is a renewal: use `renew`);
- `--months`;
- a change of terms (`--name`, `--plan`, `--seats`, `--modules`, `--org`,
  `--api`);
- a licence that has already ended.

Before the key signs, it shows the old and the new dates, and the day Wivo
starts only reading.

**Why the desktops take it, though it ends sooner:** a delivered licence
replaces the installed one when it was **issued on a later day**. Its end
doesn't count (§7). So the shorter licence wins, and an older token
re-published by mistake can't bring the longer one back. Tests:
`src/main/licenceFeed.test.ts` and `scripts/makeLicense.test.ts`.

**What the clinic sees:**
1. within 30 minutes, at each desktop's next check: "Licence updated", with the
   new end;
2. until the end date: everything works;
3. after it: **14 days of grace**. Saves still work, and the app reminds them;
4. then **Wivo only reads**. Everything can still be seen and exported, but
   nothing can be saved.

So with the default (today + 14 days), saves stop after about four weeks. To
stop them on a given day D, use `--until` with D minus 15 days.

**What this does not do:**
- **There is no offline lock.** A machine that never goes online again keeps
  the licence it has until that licence's own end.
- **The same day as the last licence:** a desktop takes only a licence issued
  on a later day. Terminating on the day the current licence was issued is
  refused at `--publish` ("not_newer"). Terminate the next day, or paste the
  new key in Settings → Licence on each machine.
- **The clinic's data stays theirs.** Ending the licence deletes nothing, and
  the clinic's database is the clinic's. The handover of data follows the
  contract (export: `scripts/export-clinic.mjs`).
- **The phone app checks no licence.** It keeps working for as long as the
  clinic's database and its phone address do. The licence stops only the
  desktops.

## 8. Files

| Where | What |
|---|---|
| `clinics/<id>.json` | the clinic's public settings (tracked) |
| `clinics/<id>.env` | its public key, on Kevin's machine only (not tracked) |
| `dist-<id>/` | the installer the build made (not tracked) |
| `releases/<id>/<version>/` | the installer, `latest.yml`, `release.json`, `database.json` (when there is a package), then the signed `updates.json` and `wivo-update-<version>.json` (not tracked) |
| `releases/<id>/refresh/` | a re-signed list |
| `releases/<id>/licence/licence.json` | the last licence published with `--publish` (not tracked) |
| userData `release-minimum.json` | on each desktop: the last minimum version accepted (§6a) |
| `releases/wivo/…`, `dist-wivo/` | the shared build's releases (docs/UPDATES-CHANNEL.md §6) |
