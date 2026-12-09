# Wivo security review, December 2026

**State:** branch `testing`, after 2.5.0's migrations (sql/205), 2026-12-08.
**Why now:** before `wivo-update` is ever deployed to a clinic that was set up
by hand (Dentiks, the test copy), and before 2.5.0 ships to Dentiks.
**How:** code and migrations read; the database checked in the local PGlite
built from every migration (`sql/test/harness.ts`, read-only catalog
queries); the existing tests run. No real project was touched: not the test
copy, not production, not Dentiks. Nothing was deployed.
**Not covered:** the `wivo-admin` repository; the Supabase and Cloudflare
dashboards (Auth limits, session time-box, HSTS); a penetration test (SEC1,
the independent consultant); the Electron fuses of the packaged app; whether
denomailer encodes CR/LF in headers (L9, needs its source).
The previous review is docs/SECURITY-REVIEW-2026-11.md (in Estonian). Its
E1–E4 fixes still hold (below).

Severity: **critical** = data leaks now, with no precondition; **high** =
directly exploitable (by a signed-in member of another organisation, a member
without the right, anyone without an account, or through a normal routine of
Wivo's); **medium** = needs a precondition, or defence in depth; **low** =
small impact.

**Summary**

- No critical finding.
- **Two high, both fixed in this review** (H1, H2), each with tests:
  - H1: setting up database updates (`adopt`) would hand the clinic's
    update approvals to whoever owns *any* clinic in the project, including
    a removed worker whose account still exists. It is not reachable today
    (no deployed `wivo-update` can adopt, and 2.5.0 hides the button), but it
    would have been the moment `wivo-update` is deployed.
  - H2: renewing or ending a licence signed whatever the old token said
    without checking its signature: an edited token sent in for renewal came
    back as a genuine licence.
- Seven medium, eleven low and a few notes, none fixed here (the list at the
  end says why, each).
- The base is sound: every table has RLS and the second factor, every
  definer function sets `search_path`, anon runs nothing, the signed update
  chain checks every byte before anything runs, tokens are random and stored
  hashed.

---

## 1. Threat model

**What is protected**
- Patients' personal and health data in each clinic's own Supabase project.
- Money: invoices, payments, payroll; their numbering and audit trail.
- The integrity of what runs: the desktop installer, the database packages
  (`wivo-update` runs their SQL with the project's database connection), the
  licence (it decides which project a desktop connects to and which modules
  it has).
- The clinic's ability to work (availability), and its mailbox's reputation.

**Who might attack**

| Who | Has | Wants |
|---|---|---|
| Anyone on the internet | the public addresses: `*.supabase.co/functions/v1/*`, the phone app, the clinic's website widget, the published licence and releases (they name the org id and the project address) | data, a foothold, sending mail as the clinic, taking the clinic offline |
| A patient holding a second screen | the plan-screen code (QR), 2 hours | change what is chosen, read more than their plan |
| A member without a right | an account with second factor in the clinic | read health notes, prices, other people's PINs; act as a colleague |
| A removed worker | an auth account that may still exist, their old second factor | come back in |
| Another organisation in the same project, or a Network partner | their own owner account / a Network session | another clinic's patients (locked decision: never) |
| Someone who can write to where releases are published | the releases repository or R2 | an old or altered list or package |
| A customer asking for a renewal | their own licence token | more modules, another address, an unrestricted licence |

**Trust boundaries**
- The app holds only the anon key; the database decides everything (RLS,
  definer functions, `pre_request` requiring the second factor).
- Edge Functions hold the service key; each checks its caller first (a user's
  token through PostgREST, the service key or job secret in constant time,
  a Network signature, a setup secret, a screen code, a claim code).
- Signed artefacts are trusted only through the keys pinned in the code
  (YubiKeys C and D for licences; the release roots for updates), never
  through where they were fetched from.
- Kevin's machine signs (YubiKey); it is trusted, but what it is asked to
  sign is not (H2).

---

## 2. Findings

### High (fixed)

| # | Where | What is wrong | How it could be abused | Fix | Status |
|---|---|---|---|---|---|
| H1 | `sql/170_db_packages.sql:50-66` (`adopt_approval`), `supabase/functions/_shared/wivoUpdate.ts:675` (adopt), reached through `sql/014_clinics.sql:39` (`clinic_insert`: any signed-in user) and `sql/085_second_review_fixes.sql:106-110` (a clinic-less user who creates a clinic becomes its owner) | `adopt` binds the project's update instance (`wivo_instance.org_id`, permanent: `wivo_instance_guard`) to the caller's own clinic, checking only that the caller owns *a* clinic. Nothing ties it to the clinic the project belongs to. | Once an adopt-capable `wivo-update` is deployed on a hand-built project (Dentiks, the test copy): a removed worker whose auth account still exists (profile `clinic_id` null), an account an owner made but never attached, or the owner of another organisation in the project inserts a clinic, becomes its owner, enters a fresh code and posts `{action:'adopt'}`. Their organisation becomes the update approvers: they see `update_status`, get the update notices and decide when signed packages install; the real owner gets `already_set_up` for good, unless someone edits the database by hand. (Packages stay signed: they cannot run their own SQL.) | `wivo-update` adopts only for the organisation named in its own secret **`WIVO_ADOPT_ORG`** (set by Kevin at deploy, from `clinics/<id>.json`'s `orgId`): another clinic's owner gets `not_this_clinic`; without the secret adopt is refused (`not_available`), and `capabilities` does not list `adopt`, so the app does not offer the button. No migration. | **Fixed.** `wivoUpdateSetup.test.ts` ("only for the organisation in WIVO_ADOPT_ORG"), `wivoUpdate.test.ts` (capabilities). Deploy step in docs/RELEASE-2.5-DENTIKS.md part 8. |
| H2 | `scripts/make-license.mjs:435` (`oldPayload`), used by `renew` (:534) and `terminate` (:555) | The old token is only base64-decoded ("Not checked here"). Its `org`, `api`, `modules`, `conn`, `slug`, `web`, `channel` are copied into a new payload and signed with the YubiKey. `v: 1` renews as v1, which means "every module, any address". | A customer edits their own token's payload (more modules, another `api` / `conn`, or `v: 1`) and asks for a renewal. Kevin runs `renew` with it and touches the YubiKey: a genuinely signed licence comes out. | `oldPayload` accepts only a token signed by a pinned licence key (`verifyPinned`, the same check the publish step and the app use), and refuses anything else before the YubiKey is asked. | **Fixed.** `scripts/makeLicense.test.ts` ("renew and terminate refuse an old token that is not signed by a pinned key"). |

### Medium (M3, M4 and M6 fixed in the follow-up, section 4)

| # | Where | What is wrong | How it could be abused | Fix |
|---|---|---|---|---|
| M1 | `sql/173_owner_claim.sql:266` (locked state refuses even the right code), `:275-281` (3 wrong codes lock the whole org for 1 h, then reset); `wivoUpdate.ts:648-649` (`claim_status`, `claim`: no token, no rate limit) | The owner claim can be kept locked by anyone who knows the org id, and nothing can issue a new code. | The org id and the project address are in the published licence. A script sends 3 wrong codes an hour for the claim's 14 days: the buyer only ever sees "locked", the claim expires, the clinic has no owner, and recovering needs SQL by hand. (Guessing the 80-bit code is not possible.) `claim_status` also confirms whether an org id exists. | Compare the code before the lock (a correct code wins even while locked); lock per (org, hashed IP); a per-IP limit (`ipKey`/`take`) on `claim` and `claim_status` in the function; a way to issue a new code under the setup secret while the claim is unused. Needs a migration. |
| M2 | `supabase/functions/wivo-update/index.ts:103`; `wivoUpdate.ts:610` (`isJobRequest`), `:648-649` | Every request may open a direct Postgres connection, and three paths do so without any credential: any `Bearer` of 32–200 characters (the job-secret lookup), `claim_status`, `claim`. No rate limit. | A few hundred parallel requests hold connections until the project's `max_connections` is used up; Auth, Storage and the app then fail for the clinic while it lasts. (How many connections and isolates the platform allows is unverified; try on the test copy.) | Check the job secret through the service client's RPC (PostgREST's pool), as `send-notifications` does; open `postgres()` only after the caller is known; `ipKey`/`take` before the token-less actions; `connect_timeout` and `idle_timeout`. |
| M3 | `sql/148_invoice_countries.sql:150` (`sent_today` counts *invoices* sent in 24 h), `:174-176` (`invoice_send_record` sets `sent_at` again on each send); `shared/billing/sendGuard.ts:210` | The daily cap on hand-sent invoices counts invoices, not sends: sending the same invoice again counts once. Each send: up to 10 recipients, a free subject (300) and message (10 000). | A member with `payments.write`, or a stolen session with its second factor, loops `send-invoice` on one invoice: unlimited mail from the clinic's own mailbox, to anyone, with any text (phishing from a trusted address), until the mailbox is blacklisted. | Count `invoice_send_log` rows (`ok`, last 24 h, recipients summed) per clinic, plus a per-person limit. Migration. **Fixed** in part (follow-up, section 4): the clinic-wide count; no per-person limit. |
| M4 | `src/main/license.ts:138-147` (`installLicence` writes `license.key` once the signature is good); `src/renderer/src/components/Settings/LicenseSection.tsx:34-48` (decides `other-server` / `reconnect` only afterwards) | A genuine licence of *another* clinic replaces this clinic's licence before the page says "the key is for another server … nothing was lost". On the shared build it reconnects to that licence's project after 1.2 s, without the name-and-address confirmation the first-start screen asks for. | A `.wivolicence` file made from any clinic's public licence is sent to the clinic; opening it fills the field, someone presses Install. The dedicated build no longer connects at the next start; the shared build moves to another project, where staff then type their passwords. | Decide the outcome (`previewLicence`, `licenceInstallOutcome`) before writing; never write for `other-server`; ask with the name and address for `reconnect` or a different `org`. **Fixed** (follow-up, section 4). |
| M5 | `sql/014_clinics.sql:39`, `sql/085_second_review_fixes.sql:106-110` | Any signed-in account without a clinic may create a clinic in the project and becomes its owner. On a clinic's own project that is a removed worker whose account still exists, or an account made but not attached. | A removed worker signs in again and has an organisation of their own inside the clinic's project: a foothold (their own rows, files, definer functions as owner of that org). It was the way into H1. No other clinic's rows (RLS). | On a clinic's own project nobody but the setup creates clinics: allow `clinic_insert` only while the project has no clinic with members, or only through setup; and delete (not only detach) a removed worker's auth account, or block it. Migration; check the self-serve onboarding first (docs/PLAN-SELF-SERVE-ONBOARDING.md). |
| M6 | `src/renderer/src/components/BugReportButton.tsx:41` (`p_message` sent as typed); `supabase/functions/_shared/notifySender.ts:215` (mailed to Wivo through Resend) | The bug report's free text leaves the clinic unscrubbed; only the recent errors are scrubbed. | Staff write "Mari Maasikas' card won't open": a patient's name goes to Wivo and to Resend. Conflicts with "Wivo never sees a clinic's data" (CLAUDE.md). Not an attack; a personal-data path. | `scrubPersonalData` on the message before it is sent, and a line under the field that no patient may be named; or mail only the report's id. **Fixed** (follow-up, section 4): scrubbed, shown before sending, the line added; scrubbed again in `send-notifications`. |
| M7 | `scripts/make-license.mjs` (`issue()`, the summary is printed after the YubiKey touch) | Related to H2: what is about to be signed is shown only after signing. | Any mistake (a wrong module list, another org) is noticed after a valid licence exists. | Print the payload summary and ask before the touch. |

### Low (not fixed here)

| # | Where | What | Abuse | Fix |
|---|---|---|---|---|
| L1 | `sql/196_clinic_pin_unlock.sql:95-130` (`check_clinic_pin`) | Any member with a session and second factor may test a 4-digit PIN against every colleague's; no plan right is required; 5 tries per 5 minutes, forever. A match names the colleague. | About 1 440 guesses a day: with ten PINs set, someone's is found within a day; then `pin_unlock` audit entries in that colleague's name and the kiosk unlocked as them. Accepting a plan does not trust the PIN (`accept_treatment_plan` uses `auth.uid()`). | Require `treatment_plans.write` (not the patient role); lengthen the lock with each lockout. |
| L2 | `shared/release/release.ts:836-840` (floor per `key_id`), `src/main/releaseMinimum.ts:94-95`, `sql/119_update_ledger.sql:477-488` | Rollback protection keeps a serial floor per signing key, but serials are numbered across both keys (`scripts/release.mjs:326,429`). | Someone who can write where the list is published re-publishes an older list (within its 30 days) signed by the other key: a withdrawn package offered again, a lower minimum version, an older app. | Refuse `serial < max(floor of every non-revoked key)`, in all three places. |
| L3 | `sql/202_plan_screens.sql:237-256` (`plan_screen_read`) | The screen stays readable after the plan is accepted or cancelled (only `choose` checks the status, :295), until the 2 hours end if the PC never stopped it; every `open` adds an audit row and `opens + 1`, up to 200 a minute per IP (`plan-screen/index.ts:33`). | A photographed QR code reads the plan's options later; audit-log noise. No patient name is on the screen. | Check the plan's status in `plan_screen_read`; audit an open at most once a minute per screen. |
| L4 | `supabase/functions/_shared/accountSecurity.ts:157-159, 188, 197, 231` | Raw database and Auth error texts returned to the caller (the class of the old E4). | Internal wording to a signed-in caller; no data. | Fixed codes, a scrubbed log line. |
| L5 | `supabase/functions/send-invoices/index.ts:190-192, 235-245`; `_shared/notifySender.ts:177` | The cron answers carry recipients' e-mail addresses and provider error texts; `net.http_post` keeps answers in `net._http_response`. | Patients' addresses sit in a log table nobody reads or prunes. | Return counts and ids only. |
| L6 | `supabase/functions/network-client/index.ts:34-35` (`Content-Length` only); `public-booking/index.ts:276-277, 350-352, 397` | No real body size limit; the booking `valik` array is unbounded and stored as sent. | Large or odd JSON from anyone into a clinic's inbox. Dentiks does not use online booking. | A capped stream reader; at most 50 `valik` entries, only those matching the published catalogue. |
| L7 | `public-booking/index.ts:70`, `:342-345` | The clinic-wide cap (30 an hour) can be filled by an attacker who solves Turnstile 30 times an hour. | Real patients get "try later". A deliberate trade-off. | Tell the clinic when the cap is hit. |
| L8 | `public-booking/index.ts:96-102`; `_shared/montonio.ts:180-184` | A payment token with a bad signature still marks a pending payment failed. | Whoever knows the order's Montonio id (in practice the patient) flips it; the real webhook settles it afterwards. | Write nothing on a bad signature. |
| L9 | `supabase/functions/_shared/sendInvoice.ts:175`, `_shared/mail.ts:94` | The subject and the sender's name may contain CR/LF; whether denomailer refuses them is unverified. | If not: a `Bcc:` header past the recipient limit. | Replace CR/LF with a space; quote the display name. |
| L10 | `sql/149_invoice_language_and_lifecycle.sql` (`invoice_for_change` without `for update`; `invoices_credit_of_idx` not unique; `invoice_issue` without re-checking `draft:`) | Two clicks at once: two credit notes for one invoice, or two numbers for one draft. Read from the code, not reproduced. | A gap or a duplicate in the numbering (an accounting problem, not a leak). | A unique partial index on `credit_of`; `for update`; the `draft:` re-check. |
| L11 | `supabase/functions/_shared/settings.ts:37-41` | `public-booking` reads `SUPABASE_SERVICE_ROLE_KEY` directly, not `serviceClientKey`. | Breaks on a project with only `sb_secret_` keys (availability, not security). | `serviceClientKey(env)`. |

### Notes

- **The licence is enforced in the app only** (`useLicense.ts:102`), with the
  computer's clock; nothing in the database checks it. The stated design
  ("an honest bar"), not a control.
- **The test licence key** is accepted when `app.isPackaged` is false
  (`src/main/license.ts:52-66`). Running the shipped `app.asar` with a stock
  Electron makes it false. Needs code execution on the machine; worth
  confirming the Electron fuses (OnlyLoadFromAsar, asar integrity) with the
  Electron upgrade after 2.5.
- **`search_path`** is set on every one of the 566 functions in `public` (559
  `public`, 7 `public, extensions`); none ends with `pg_temp`, so Postgres
  searches `pg_temp` first. Not reachable through PostgREST (no temp objects
  can be made there); add `, pg_temp` when functions are touched anyway.
- **The plan guards' GUC** (`wivo.plan_fn = 'on'`, sql/178:80-154) skips the
  triggers; safe while no exposed function sets an arbitrary setting (none
  does: every `set_config` names a literal `wivo.*`).
- **public-booking, functional:** Montonio's `returnUrl` and
  `notificationUrl` are built as `${url.origin}/public-booking/...`
  (`public-booking/index.ts:411-412`), without `/functions/v1`; and a
  function's HTML may be served as `text/plain`. Check on the test copy
  before online booking takes real fees.

---

- **plan-screen has no server-side module flag (accepted low risk, Kevin, 2026-12-09).**
  The `treatment_plans` module is a licence the app enforces; the database and
  the `plan-screen` function cannot see it. With the module off the app shows
  no plan screen (planModuleOff.test.ts). Someone with `treatment_plans.write`
  could still make a code through the database directly, but only for an
  existing plan, and Dentiks has none while the module is off. No migration.
  Revisit when plans are turned on for a clinic.

## 3. What was checked and is in order

**Edge Functions**
- Who calls them: `send-notifications`, `send-invoices` need the project's
  service key or job secret, compared in constant time (`serviceAuth.ts:77-90`,
  `wivoUpdate.ts:595-607`; sql/171:91-99 compares digests). `account-security`,
  `team-account`, `send-invoice`, `wivo-update` call the database as the user
  first; the service key is used only after (`accountSecurity.ts:182, 207`,
  `teamAccount.ts:298`). `network-client` checks the Network's Ed25519
  signature, its audience and lifetime before any write
  (`generated/networkToken.ts:141-155`), then a session the database checks.
  `plan-screen` needs a 244-bit code. `file-link` and `network-directory` keep
  the gateway's JWT check.
- Second factor: `pre_request` → `require_mfa_for_api` (sql/098) on every call
  as a user; `team-account`, `file-link`, `network-directory` also check
  `sessionHasMfa`.
- CORS: `public-booking` an allow-list with `Vary: Origin` (`_shared/cors.ts`);
  the others `*` with bearer tokens, no cookies; allowed headers
  `APP_ALLOWED_HEADERS`; the cron functions none.
- The 2026-11 findings: E1 (the IP from `CF-Connecting-IP` or the last
  `X-Forwarded-For` hop, `_shared/clientIp.ts`; a clinic-wide cap; Turnstile
  required), E2 (logs only through `_shared/logSafe.ts`, scrubbed and cut;
  `wivo-update` logs codes), E3 (`returnUrl.ts`: `https:` only), E4
  (`fileLink.ts:123` a fixed answer): all hold.
- SSRF: push endpoints allow-listed in the function and the database; the
  Network's address must match a pattern; `wivo-update` fetches only from its
  configured sources, size-limited, and trusts only signatures.
- HTML: invoice e-mails escape every value (`invoiceHtml.ts:36-40`); the other
  mails are plain text.

**The database package system (sql/119, 170–173)**
- The ledger is append-only and revoked from every app role; its writers run
  only over `wivo-update`'s own connection. `wivo_instance` is set once
  (`wivo_instance_guard`); the channel cannot be changed (172's check).
- A package is fetched to exactly its listed size, its sha256 checked against
  the signed list before it is parsed; the manifest's signature, channel and
  version must match; every file's hash and size; extra files refused; paths
  checked (`isPackagePath`); migrations must be transaction-safe; an older
  version, a changed applied migration, a withdrawn version all refused; the
  list's serial and expiry checked by the database's clock.
- `install` needs an approver with a code under 5 minutes old; a job request
  can only `check`; `first_install` and `setup_clinic` need the setup secret
  (at least 32 characters, constant time).
- `project_secrets` (171): decrypted secrets are read only by definer
  functions granted to `service_role`; no function returns the job secret;
  the cron command reads it from the Vault when it runs.

**SECURITY DEFINER functions**
- 461 of 566 functions in `public` are definers, every one with
  `search_path`. 216 are callable by `authenticated`; the 120 last defined in
  135–205 were read: each checks the organisation and a right, directly or
  through a helper (`may_edit_job_stages`, `may_read_job_files`,
  `invoice_for_change`, `may_handle_orders`, `may_*_patient_files`); uuid
  parameters are checked against the caller's organisation (`link_plan_job`,
  `set_job_step_dues`, `save_job_flow`, the plan screens); row locks where
  money or state is at stake (`accept_treatment_plan`,
  `reschedule_plan_payments`, `invoice_plan_payment`, the PIN checks).
- No dynamic SQL from input in 135–205: every `execute format` uses `%I` on
  constants.
- `anon` runs only trigger functions, `pre_request()` and
  `require_mfa_for_api()` (`sql/test/anonFunctions.test.ts`).
- Views: all five are `security_invoker`.
- Partners (sql/092): every plan table, `patient_health`, `patient_consents`,
  `patient_files`, `tooth_history` and `plan_screens` is limited to the
  caller's organisation and a right; `partner_work_items` (188) strips the
  replaced work. No new path from a partner to a patient.

**Licence and release signing**
- Licences: Ed25519 over the exact payload bytes (no canonicalisation to get
  wrong), keys C and D pinned in the code (`keys.ts`), a v2 licence signed
  under its own prefix so it cannot pass as an update signature, `conn` must
  be inside `api`, `sb_secret_` keys and production's ref refused, no
  connection without a valid licence (fails closed). A delivered licence must
  match the org and address and be issued later.
- Desktop updates: pinned roots → certificates → update and app keys, each
  with its own prefix; the installer's sha512, size, version and build bound
  in the list and the app statement; checked before staging and again before
  install; an older version refused; the list expires within 30 days and is
  bound to its channel.

**The owner claim code (173)**: 80 bits from a cryptographic source; only its
SHA-256 stored, compared as digests; 14 days; once; the row lock serialises
two claims; the account is removed again if the owner cannot be recorded;
no code, hash or password in the audit log. (M1: its lock.)

**The second-screen QR code (202)**: two `gen_random_uuid()` (about 244 bits),
only its SHA-256 stored; one plan; 2 hours, a push does not extend it;
revoked by Stop, a new code, or leaving Present mode; the device functions
are for `service_role` only; the device can only choose an option of that
plan while it is a draft or presented; every open and choice audited; the
code travels in the URL fragment (no Referer, no server log) and the page
removes it from the address; rate limit keyed on the platform's IP; the
state is parsed strictly, the mouth map shown as an `<img>`, the smile only
as a PNG. The screen shows the doctor's name, the options with their
treatments, prices and the tooth chart: no patient name or identifier.
(L3: after the plan closes.)

**Secrets**: `config/test-copy.env` holds the URL and anon key only
(`config/testCopyEnv.test.ts`); nothing but `VITE_*` / `MAIN_VITE_*` public
values in the bundles; the setup secret is deleted after a first install;
no function echoes a secret.

---

## 4. What was fixed in this review

| Finding | Commit | Tests | Migration |
|---|---|---|---|
| H1 | "wivo-update adopts only for the organisation in WIVO_ADOPT_ORG" | `supabase/functions/_shared/wivoUpdateSetup.test.ts`, `wivoUpdate.test.ts`, `src/renderer/src/lib/databaseUpdate.test.ts` | none |
| H2 | "make-license renew and terminate: only an old token signed by a pinned key" | `scripts/makeLicense.test.ts` | none |
| M3 | "Security M3: the daily cap on hand-sent invoices counts every send" (follow-up). `sql/206_invoice_send_cap.sql` recreates `invoice_send_prepare`: `sent_today` sums the recipients of every successful send in `invoice_send_log` in 24 h (re-sends included; one when the test address took it), plus the automatic sender's invoices (no log row). `mayHandSendInvoice` refuses a send whose recipients do not fit in what is left. | `sql/test/invoiceSendCap.test.ts` (fails on 205: a re-send counted once), `shared/billing/invoiceCountries.test.ts` | `206_invoice_send_cap.sql`, check `sql/maintenance/check-invoice-send-cap.sql` |
| M4 | "Security M4: a licence is checked before it is written; another clinic's is asked about" (follow-up). Settings -> Licence asks the main process for the payload (`wivo:licence-check`, nothing written), decides with `licenceInstallPlan`, never writes for `other-server`, and shows the clinic's name and address with "Don't install" / "Install anyway" for `reconnect` or another `org`. The confirmed token is the one checked. | `src/renderer/src/lib/connectClinic.test.ts` ("licenceInstallPlan: decided before anything is written") | none |
| M6 | "Security M6: a bug report shows exactly what is sent, scrubbed" (follow-up). "Report a bug" makes the payload once (`lib/bugReport` `bugReportPayload`: the description scrubbed with `scrubPersonalData` like the errors), shows it on a review step (description, version, screen, organisation, screenshot, errors) and sends that same object; a line under the field asks for no patient name. `send-notifications` scrubs the description and errors again before mailing (a desktop older than 2.5 sends them as typed). A bare name still cannot be recognised: the review asks the person to check. | `src/renderer/src/lib/bugReport.test.ts`, `supabase/functions/_shared/notifySender.test.ts` ("a bug report, mailed to Wivo") | none |

Neither high fix needs a migration. The follow-up's M3 is `206`, with its
check file; the next free number is 207, and docs/RELEASE-2.5-DENTIKS.md
(parts 4 and 12) lists 206 with the steps for the test copy. H1 adds one
function secret, `WIVO_ADOPT_ORG`, to set whenever `wivo-update` is deployed on a project that
is to be adopted (docs/RELEASE-2.5-DENTIKS.md part 8; nothing in 2.5.0's
evening changes, since `wivo-update` is not deployed then).

## 5. What was not fixed, and why

The brief was the critical and high findings; none is critical, and both
highs are fixed. The follow-up fixed M3 (clinic-wide), M4 and M6. The rest
wait, each for a reason:

| Finding | Why not now | When |
|---|---|---|
| M1 owner claim lock | Needs a migration to 173's logic and a function change; it matters only for a clinic set up by the onboarding tool, which no clinic uses yet. | Before the first self-serve clinic (docs/PLAN-SELF-SERVE-ONBOARDING.md). |
| M2 `wivo-update` connections | Availability, not data; the function is not deployed anywhere that matters until database updates are adopted. Its numbers (connections, isolates) are to be measured on the test copy first. | Before `wivo-update` is deployed on Dentiks (part 8's own step). |
| M3, the per-person part | The clinic-wide cap now counts every send (206). A limit per person needs Kevin's numbers (how many a day one person may send) and a setting. | When a clinic asks, or with the next change to sending. |
| M5 any account may create a clinic | Changes onboarding (the first-run wizard depends on it); Kevin decides how removed accounts are handled. H1 no longer depends on it. Public sign-up off on Dentiks (docs/RELEASE-2.5-DENTIKS.md 2h) stops outsiders making an account at all; a removed worker's existing account remains the gap. | With the self-serve onboarding work. |
| M7 summary before the touch | A convenience on Kevin's own machine; H2 already removes the dangerous case. | When `make-license.mjs` is next changed. |
| L1–L11 | Low impact each; listed for the backlog (docs/BACKLOG.md). L2 and L3 are worth doing with the next change to their files. | Backlog. |
