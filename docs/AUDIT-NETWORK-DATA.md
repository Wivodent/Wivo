# Audit: what the Wivo Network project can see or store

> Read-only audit, 2026-12-02, branch `testing` (after c2fcd05). No code was
> changed. Facts are read from this repository; where a fact depends on a
> provider's standard behaviour or a dashboard setting, it says so ("not in
> our code"). Nothing was checked against a live project.
>
> The legal drafts that follow from it: docs/legal/network-connection-terms.md
> (new), network-terms.md, network-privacy.md, clinic-dpa.md.
>
> **The two live pages.** network-terms.md and network-privacy.md are shown
> in the app (/network/terms, /network/privacy), so they carry only what is
> true of the code today. Their lawyer's notes, and the text waiting for the
> proposals below, are in docs/legal/QUESTIONS-FOR-LAWYER.md ("Moved from the
> live pages"). Each piece goes back into its page with the change that builds
> it.
>
> **Decisions (Kevin, 2026-12-02):**
> - **F1b:** yes, stored file names are renamed too.
> - **Read-only history:** it stays when a clinic turns off Network orders
>   (6.1).

**The goal:** Wivo, as the Network's operator, never stores or sees order
content, messages or files. The Network holds only accounts, connections,
routing and (proposed) ratings and a business summary with no patient data.

## 1. The short answer

- **The Network project (`tfeqekkjyvzqvsmacaon`) stores no order content
  today.** It has three tables (`account`, `clinic`, `connection`), two Edge
  Functions (`network-token`, `network-clinic`) and no storage bucket in our
  code. A test checks that it has only these tables and that no column is
  about a patient, order, price, file, message or note
  (network/test/network.test.ts:117).
- **Orders, messages and files never pass through it.** The browser asks the
  Network for a 5-minute token for one clinic. After that it talks only to that
  clinic's own `network-client` function. File bytes go from the browser
  straight into the clinic's own Storage, through an upload URL signed by the
  clinic (src/renderer/src/lib/network.ts `sendFile`).
- **There are gaps, but they are on the clinic's side, not the Network's.**
  The clinic is the controller there, and Wivo has no access after setup. Even
  so, they matter for minimisation:
  1. Original file names are kept on orders and can contain a patient's name.
  2. DICOM files are uploaded unchanged, with the patient's name in them.
  3. A reference typed by the client goes into e-mail subjects.
  4. Nothing warns the user before an upload.
- **The history layers the proposal asks for do not exist yet.** An ended
  connection loses all access. There is no business summary and no "Download
  my orders" (section 6).

## 2. The Network project, part by part

### 2.1 Tables (network/sql/001–006)

| Table | What is stored | Content-like? |
|---|---|---|
| `account` | sign-in id, kind, role, display name, company, country, city, `about` (no screen writes it), e-mail notices on/off, billing e-mail, language, accepted terms version and time | No. Personal data about the professional user only. |
| `clinic` | the clinic's name, country, city, `api_url` (its Supabase address), listed, invite code, the clinic's public key, `last_request_ms` | No. A sole trader's clinic name is personal data. |
| `connection` | account, clinic, state (`requested` / `confirmed` / `ended`), requested, confirmed and ended times, who ended it | No. It does show that this person orders from this clinic, which is business data. |

**Not there:** orders, order references, patient references, teeth, prices,
ratings, messages, notices, file names, file contents.

### 2.2 Supabase Auth (not in our code)

- **What Auth keeps:** the sign-in e-mail, a password hash and the TOTP
  secret. It also keeps sessions and refresh tokens with the IP address and
  user agent, and an audit log of sign-ins.
- **User metadata:** at sign-up the app writes `terms_version`,
  `terms_accepted_at` and `lang` (DATA-MAP 2).
- **Not stored:** order content.

### 2.3 Storage buckets

- **None in our code.** No Network migration creates a bucket, and no Network
  function uses Storage.
- **To verify (read only, Kevin, Supabase dashboard → Storage):** the project
  has no bucket.

### 2.4 Edge Functions

| Function | Input | Output | Passes through | Logs in our code |
|---|---|---|---|---|
| `network-token` (network/functions/network-token) | the account's JWT and `{ clinicId }` | a token carrying account id, connection id, name, kind, role, company, country, sign-in e-mail, e-mail choice, billing e-mail, language; plus `apiUrl` | profile data only | none |
| `network-clinic` (network/functions/network-clinic) | a request the clinic signed: `get`, or `set listed` | listed, invite code, name, city, country | the directory entry only | none |

**Who calls `network-clinic`:** only the clinic's `network-directory`
function, server to server, to turn "show me in the directory" on or off.
Nothing about orders is in it (supabase/functions/_shared/networkDirectory.ts).

### 2.5 Logs (not in our code: Supabase platform)

| Log | What it holds for the Network | Order content? |
|---|---|---|
| API gateway (PostgREST) | path, query string, IP, time. The directory search puts the typed text into the URL (`directory()`: `ilike name=%…%`, lib/network.ts) | No. The search is for clinic names. A user could type anything there, though. |
| Auth | sign-ins, e-mail, IP | No |
| Edge Function logs | invocation metadata (time, status, IP); the functions print nothing | No |
| Postgres logs | errors; the messages name functions, not data | No |

**Retention** depends on the Supabase plan (DATA-MAP 7). The Privacy Notice
draft says 7 days.

### 2.6 What else reaches Wivo (outside the Network project)

| Path | What Wivo could receive | Today |
|---|---|---|
| **Cloudflare Pages** (Wivo's account): app.wivodent.com and each clinic's phone address | page requests (IP address, user agent) | Data calls go from the browser to Supabase, not through Cloudflare. **To verify:** Cloudflare Web Analytics is off for `wivo`, `wivo-test` and `wivo-dentiks` (a dashboard setting). |
| **The code Wivo serves** to app.wivodent.com | everything the user sees, in the user's browser | The code sends content only to the clinic's address (`validApiUrl`: `https://<20 chars>.supabase.co` only). **"Wivo never sees" is a promise about this code, not a technical wall:** Wivo ships the JavaScript. Fix F7 narrows it with a CSP. |
| **Sentry** (error reports) | scrubbed error messages | The `/network` app does not load Sentry. Clinic builds (`build-clinic.mjs`) and the shared build (`shared-build.mjs`) blank both DSNs. Only a build that sets a DSN would report, and then with e-mails, phones, codes, query strings, `extra`, `user` and local variables removed (shared/privacy/scrub.ts). A bare name in an error message cannot be recognised. |
| **Setup and `network:connect`** | administrator access to the clinic's project, for the setup window only | Rule: Wivo's access is revoked at the end (CLAUDE.md). The connect script reads and writes only `network_settings` and the clinic id (scripts/network-connect.mjs). |
| **Signed updates** (`wivo-update`) | run with full rights in the clinic's database | The DPA promises that updates never read, copy or send data (DPA 3). |

## 3. The client's upload path, traced

**Sending a message:**

1. The browser calls `POST https://<clinic>.supabase.co/functions/v1/network-client`
   with `{ action: 'message', session, orderId, body }`.
2. `network-client` runs `client_post_message`, which stores the text in
   `client_order_message`, in the clinic's database.
3. The Network is not involved.

**Sending a file** (lib/network.ts `sendFile`):

1. **Cleaned on the device:** `cleanForUpload` (lib/fileClean.ts) runs first.
   It is covered in section 4.
2. **The slot:** `network-client` gets `{ action: 'upload', orderId, name,
   size, sha256, mime }` and runs `client_file_slot`. That makes a
   `client_order_file` row and the path
   `client-orders/<org>/<order>/<random uuid>`, which carries no name.
3. **The upload URL:** the clinic's function signs an upload URL for that
   path in the clinic's bucket `job-files`. The browser refuses a URL that does
   not start with `<clinic api_url>/storage/v1/`.
4. **The bytes:** `PUT` from the browser straight to the clinic's Storage.
5. **Done:** `upload_done`, then `client_file_done` checks that the object
   exists.

**Downloading a file:**

1. `download` runs `client_file_path`.
2. The clinic signs a 60-second URL to its own Storage.
3. The browser fetches the file from there.

**Conclusion:** no byte, no message text and no file name ever goes to the
Network project. All of it goes from the browser to the clinic's project. On
the way back, the clinic's e-mail (its own Resend account) carries only a
subject and a link (section 4.3).

## 4. File names, metadata and free text (the clinic's side)

### 4.1 File names keep the original name

- **On the order:** the original name is kept in
  `client_order_file.file_name`.
  - The only changes: `/` and `\` become `_`, and the name is cut at 200
    characters (lib/network.ts `sendFile`; sql/138 `client_file_slot`;
    sql/143 `client_message_file_slot`).
  - Names like `Mari_Tamm_lower.stl` stay as they are. Both sides see them:
    the clinic's inbox (`OrderThread.tsx`) and the client's order screen.
- **Files the clinic's staff send back** keep their original name too
  (sql/143 `order_file_slot`).
- **On the job:** when the order is accepted, the job's copy (`job_file`) is
  renamed to `<job code> <n>.<ext>` (sql/138, 158, 163). The order's own row
  keeps the original name.
- **On download:** the `download` action takes `name` from the client and
  puts it into the signed URL's `download=` parameter, which becomes the file
  name the browser saves. That parameter lands in the clinic's Storage logs.

### 4.2 Metadata

| Format | What happens before upload (lib/fileClean.ts) |
|---|---|
| JPEG, PNG, WebP, HEIF, TIFF | all metadata removed (EXIF incl. GPS, camera, dates, owner, thumbnail; XMP; IPTC; comments); orientation and colour profile kept |
| STL (ASCII and binary) | the `solid <name>` line and the 80-byte binary header cleared |
| PLY | `comment` and `obj_info` lines removed |
| OBJ / MTL | `#` comment lines removed |
| **DICOM** (`.dcm`, X-ray, CT) | **kept unchanged** (`isDicom` → returned as is). Patient name, ID, birth date, institution and referring doctor stay in the header. |
| **3MF, ZIP, 3Shape `.3oxz`, PDF, anything else** | **unchanged.** 3MF and `.3oxz` are ZIP archives with XML metadata; a PDF can print a name. |

- **No warning in the Network app.** The Network app shows no warning before
  an upload. shared/i18n has no hint about DICOM or visible names on the
  Network screens.
- **Only the Terms ask the user to check:** network-terms.md 5 asks the user
  to check their files.
- **The desktop is different:** its shared-job path asks first
  (`sharedUpload.ts`).

### 4.3 Free text that can name a patient

- **Where free text is stored:** `patient_ref` (1–40 characters, any text),
  `notes` (2000), messages (4000), reject, cancel and problem reasons, fit
  notes, rating comments. All of these are in the clinic's database, never in
  the Network.
- **What `patient_ref` holds:** it is the generated reference
  (`TF-DE-261127-001`: the orderer's initials, not the patient's) unless the
  client types its own (sql/140 `ref_claim`).
- **Where it goes next:** into `client_notification.ref` (sql/142), and from
  there into **e-mail subjects**: "New message on {ref} from {clinic}"
  (shared/network/clientMail.ts).
  - So a reference typed as a patient's name ends up in an e-mail subject.
  - It is sent through the clinic's Resend account, which keeps sent-mail
    logs.

## 5. Fix plan (no code in this change)

Each fix is a later step on `testing`. Database changes are new migration
files only. The next free numbers are taken when the work starts: today
177–178 are treatment plans, so 179 and up, and Network 007 and up.

| # | Fix | Where | Size |
|---|---|---|---|
| **F1** | **Uploads are named after the order reference.** The device sends only the extension: the name sent becomes `file.<ext>`, so the original never leaves the device. The server stores `<order ref> <n>.<ext>`, the same rule `job_file` already uses. This covers `client_file_slot`, `client_message_file_slot` and `order_file_slot`. `download` takes the name from the database, not from the client. | new clinic migration; lib/network.ts; networkClient.ts | small |
| F1b | **Existing rows** in `client_order_file.file_name` are renamed by the same rule in that migration. The original names are then gone, and the bytes do not change. **Decided (Kevin, 2026-12-02): yes**, stored names are renamed too. | same migration | small |
| **F2** | **DICOM de-identified on the Network path.** Before upload, overwrite the patient, institution and physician tags in place: patient name, ID, birth date, sex, age, address and phone, other patient IDs, institution name and address, referring and performing physicians, accession number. Same length, padded with spaces, so offsets hold, as the TIFF cleaner already does. Only for Network uploads and shares to a partner. A clinic's own archive stays unchanged (the rule in fileClean.ts). **[LAWYER]:** MDR record-keeping (section 7). | lib/fileClean.ts (`cleanDicomForPartner`), lib/network.ts | medium |
| F3 | **3MF and `.3oxz`:** metadata XML inside the ZIP blanked, or the file refused with a message. **PDF and unknown formats:** a confirmation before upload, "Check that no patient name is visible in these files", as `sharedUpload.ts` does on the desktop. Also a hint under the reference field: "a code, never a name". | fileClean.ts, NetworkApp.tsx, i18n | medium |
| **F4** | **E-mail subjects carry only a reference the clinic generated.** When the client typed its own reference, the subject says "your order" (the existing `yourOrder` word). Rule: send `ref` only when it is in `order_reference` with origin "generated". The bell inside the app keeps the full reference. | clinic migration (the `client_notification.ref` filling) or send-notifications; clientMail.test.ts | small |
| F5 | **Log hygiene in the Network.** The directory search moves from a URL filter to an RPC with the text in the POST body (`directory_search(p_text)`), so typed text stays out of the gateway logs. A test fails for any `console.*` in network/functions and supabase/functions/network-client. | Network 007; network/test | small |
| F6 | **A rule for push (not built yet).** The push follow-up in PLAN-NETWORK-1 would put a send function in the Network. It may take only `{ kind, clinic name, opaque id }`, never a reference or any text. Better: keep the browser's subscription in the clinic's project, so pushes never touch the Network. | PLAN-NETWORK-1, when push is built | none now |
| F7 | **A CSP for app.wivodent.com** that allows network calls only to `'self'`, the Network's address and `https://*.supabase.co`. This turns "the code sends content only to the clinic" into something the browser enforces. Start in Report-Only (the `%CSP_REPORT_ONLY%` slot exists in `_headers`). | mobile-static/_headers, vite.mobile.config.ts | small |
| F8 | **Read-only checks, Kevin, dashboards:** the Network has no Storage bucket and exactly two functions; Cloudflare Web Analytics is off for the three Pages projects; the log retention of the Network's plan. | none | — |
| F9 | **A guard test** that the Network's tables stay free of content columns, extended to the proposed `order_summary` (section 6.2): a fixed list of allowed columns, and a test that fails for any other. | network/test | small |

**Order:** F1 and F4 first: they are small, and they close the two paths
where a name travels furthest. Then F3 and F2, then F5 and F7. F6 and F9 come
with the work they guard.

## 6. Proposal: history for Network accounts after a partnership ends

Three layers. Layer 1 and layer 3 keep content in the clinic's project.
Layer 2 is the only one that adds data to the Network, and it holds no patient
data.

### 6.1 Layer 1: an ended connection stays readable

**Today:**

- **Ending stops everything.** Both sides set `state = 'ended'` and nothing is
  deleted: Network 001 `end_connection` and `report_connection_state`; clinic
  sql/138 `client_end` and `network_end_client`. That part matches the
  proposal.
- **But the client loses all access.**
  - The Network signs no token for an ended connection (`token_claims`:
    `state <> 'ended'`).
  - The clinic's session check requires `state = 'confirmed'`
    (sql/138 `network_session_client`).
  - So the client cannot read its own past orders, files or messages.
- **Turning the portal off** ends every session at that clinic
  (`network_save_settings`).
- **Invoices:** clients get invoices only by e-mail. `network-client` has no
  invoice action.

**What is missing, and how:**

| Piece | Proposal |
|---|---|
| A token for history | **Network 007:** `history_claims(p_clinic)`. Like `token_claims`, but also for an **ended** connection. The token says `v: 2, mode: 'history'`. **An older clinic refuses it:** `verifyNetworkToken` takes only `v: 1` (shared/network/token.ts:92). That matters, because an older clinic's `connect` would turn an ended client back into "requested" (sql/138 `network_connect`, the `on conflict` branch). |
| A read-only session | **Clinic migration:** `network_client_session.read_only boolean`. A new action `history` in `network-client` takes only a `mode: 'history'` token and gives a read-only session to a client whose state is `ended` and that was confirmed once (`confirmed_at` not null). It never changes the client's state. |
| Reads and writes split | **Same migration.** `network_session_reader(p_session)` accepts confirmed, or ended with a read-only session. The current `network_session_client` stays the writer's check: confirmed and not read-only. Every read function (`client_orders`, `client_order_detail`, `client_file_path`, `client_feedback`, `client_notifications`) moves to the reader. Every write (new order, message, upload, fit, rating, price decision, received, problem, review, end) keeps the writer. A test lists every `client_*` function and fails for any that is not classified. |
| What it may see | The same `can_see` as before the end (status, messages, files, prices). |
| The clinic's choice | `network_settings.history_access`, **on by default**. The clinic may turn it off, for example after a dispute. **[LAWYER]:** may a clinic refuse a former client access to its own orders? (connection terms 7). |
| Portal off | **Decided (Kevin, 2026-12-02): read-only history stays** when the clinic turns off Network orders. Reading works while the clinic still has `network_settings` with a key, even with `enabled = false`. The reader's check therefore does not test `enabled`; the writer's check keeps testing it. Only `history_access = false` ends history. |
| Invoices | New read actions: `invoices` (the client's own invoices: number, date, total, state) and `invoice_pdf` (a signed 60-second link, as for files). |
| The Network app | Ended connections are listed under "Past partners" with **View orders** and **Download my orders**. No New order, no message box, no upload. |

### 6.2 Layer 2: a permanent business summary in the Network (no patient data)

**Today:** none. The Network holds no order data at all. `job_rating.published`
in the clinic's project is prepared for a shared profile, and nothing reads it
(sql/144). docs/WIVO-NETWORK.md already designs a similar signed,
patient-free **work record** for staff. Layer 2 reuses its rules.

**The record** (one per order, updated when the order changes state):

| Field | From | Why it is safe |
|---|---|---|
| `record_id` | random, made by the clinic for this order | Not the order id or job id. The clinic keeps the map `record_id → order`, and the Network never gets it. |
| `account_id`, `clinic_id` | the connection | already in the Network |
| `ordered_on` | the order's date, **day only** | no time of day |
| `work_type` | the clinic's catalogue name (`client_new_order` only accepts catalogue names) and a fixed `work_kind` (crown, bridge, veneer…) | the clinic's list, never per-order text |
| `quantity` | the number of teeth or items | a count |
| `price`, `currency` | **the confirmed price only** (`price_state = confirmed`) | the clinic's business data; **the clinic opts in** (below) |
| `status` | a fixed list: `sent`, `accepted`, `rejected`, `cancelled`, `shipped`, `received`, `fitted`, `adjusted`, plus `status_on` (a day) | a fixed word; the reason is never sent |
| `rating_by_client`, `rating_by_clinic` | the 1–5 scores only | **never the comment** (free text can name a patient) |

**Never in a record:** the patient reference, the order reference (a typed one
can be a name), teeth, shade, options, implants, notes, due date, reasons,
comments, messages, files or file names, or the staff who did the work.

**How it travels:**

1. A trigger in the clinic's project fires on an order's state change.
2. It writes the record, built by one whitelisting SQL function, into a
   clinic table `network_summary_outbox`.
3. A scheduled call (pg_cron and pg_net, as sql/077 runs `send-notifications`)
   runs the clinic's function.
4. That function signs the records with the clinic's own Network key, under
   its own domain prefix `WIVO-SUMMARY-1\n`, so the signature can never pass
   for a token, a licence or a work record.
5. It POSTs them to a new **Network** function `network-summary`.
6. `network-summary` checks the signature against the clinic's public key, as
   `network-clinic` does, and upserts by `(clinic_id, record_id)`.
7. **Withdrawing a record:** the clinic sends `withdrawn`, and the Network
   deletes the row.

**Who reads it:**

- **The account:** only its own rows (RLS `account_id = auth.uid()`). This is
  its history, its CV.
- **The clinic:** only through its signed function, and only for its own
  rows, for example to see what was sent.
- **Others:** nobody. Showing anything to others is a later decision with a
  new terms version (QUESTIONS-FOR-LAWYER 20).

**Retention:**

- **While the account exists.** When the account is deleted, its rows are
  deleted with it (`on delete cascade`).
- **When a clinic leaves the Network:** its rows stay as the account's
  history. **[LAWYER]:** confirm.

**Consent:**

- **The clinic** turns on "Send order summaries to Wivo Network" in
  Settings → Network: `network_settings.summary_on`, off until the connection
  terms that cover it are accepted.
- **The account** sees in the Privacy Notice that its history is kept.
  **[LAWYER]:** opt-in or by contract?

**Migrations:**

- **Network 007:** `order_summary` with RLS, the aal2 policy and a fixed
  column list; `history_claims`; `directory_search` (F5).
- **Clinic:** `network_summary_outbox`, the trigger and its whitelisting
  builder; `network_settings.summary_on` and `history_access`;
  `network_client_session.read_only`; the reader and writer split; the
  invoice actions; the cron entry.
- **Edge Functions:**
  - Network `network-summary`.
  - Clinic: `network-client` gets `history`, `invoices` and `invoice_pdf`.
  - Clinic: a new `network-summary-send`, or the work added to
    `network-directory`.

### 6.3 Layer 3: "Download my orders"

**Today:** none for a Network client. The client can download one file at a
time. The clinic has its own exports, which are audited (sql/106).

**Proposal:**

- **Always available:** in each clinic's screen, for a live or an ended
  connection (layer 1).
- **What it makes:** a ZIP in the browser.
  - **A PDF** listing the client's orders at that clinic: reference, date,
    work, status, price where the client may see prices, and the messages.
  - **The files**, named after the order reference (F1).
- **Where the bytes go:** from the clinic's Storage to the browser through
  60-second links. **Nothing passes through Wivo.** One file at a time, so a
  large order does not need an Edge Function to hold it.
- **Recorded first:** a new action `export_started` records an audit entry in
  the clinic's project (orders counted, files counted, never the rows), as
  sql/106 does for staff exports. Then the files are fetched.
- **Offered before a connection ends:**
  - **When the client ends it:** the confirmation offers "Download my orders
    first".
  - **When the clinic ends it:** the client's notice (`client_notification`,
    a new kind `ended`) says that the orders stay readable and links to the
    download.
  - **When a clinic stops using Wivo altogether:** clients are told a notice
    period ahead. **[LAWYER]:** how long (connection terms 9).
- **Packing:** a ZIP library in the browser. None is in package.json today,
  so adding one is a dependency decision when this is built.

### 6.4 What exists today, per layer

| Layer | Exists | Missing |
|---|---|---|
| 1. Ended, read-only | `ended` state on both sides; nothing deleted | a history token, a read-only session, the reader/writer split, invoices for the client, the "Past partners" screens |
| 2. Business summary | the design rules of the work record (docs/WIVO-NETWORK.md); `job_rating.published` (unused) | everything: tables, outbox, signing, the Network function, consent switches |
| 3. Download my orders | single-file downloads; staff export audit (sql/106) | the export action and its audit, PDF and ZIP in the browser, the offer before ending, the `ended` notice |

## 7. Legal points for the lawyer

These points are also marked **[LAWYER]** in the drafts.

1. **Roles for order content.**
   - The clinic that receives an order is the controller of what it stores.
   - **[LAWYER]:** are the sender (a doctor, a clinic) and the receiving lab
     separate controllers, joint controllers, or is the lab the sender's
     processor? (QUESTIONS-FOR-LAWYER 3.)
   - The connection terms draft assumes **separate controllers**, each with
     its own legal duties.
2. **MDR record-keeping.**
   - A lab that makes a custom-made device keeps its documentation for at
     least 10 years, 15 for implantables (MDR art. 52(8), Annex XIII
     section 4).
   - The device statement identifies the patient "by name, an acronym or a
     numerical code" (Annex XIII section 1).
   - **[LAWYER]:** confirm that a code is enough. Then F1 (no names in file
     names) and F2 (de-identified DICOM) do not conflict with MDR.
   - **[LAWYER]:** does the duty to keep records override a sender's request to
     delete an order?
3. **The business summary (layer 2).**
   - **Wivo would be the controller** of a new set of data: who ordered what
     kind of work, from whom, when, for how much, and how it was rated.
     **[LAWYER]:**
     - The legal basis for the account: contract (a history feature) or
       consent.
     - The legal basis for the clinic's side: it discloses its own price and
       its rating to Wivo.
     - Is a confirmed price a trade secret that needs the clinic's explicit
       opt-in? The draft says yes.
   - **[LAWYER]:** confirm that the summary is **not** personal data about
     patients.
     - It holds no reference, teeth, dates finer than a day, or text.
     - Wivo has no means to link it to a patient.
     - Only the sender and the clinic, who hold the order, could.
4. **Read-only access after the end (layer 1).**
   - Is the client's access to its own past orders a right (art. 15 for any
     personal data in them, or a contractual right)?
   - May the clinic switch it off?
   - How long must it last?
5. **Export (layer 3).**
   - Is "Download my orders" the clinic meeting a data-portability or access
     request (art. 20 and 15)? Or a contractual feature?
   - Must a clinic that leaves Wivo give its Network clients a notice period?
6. **"Wivo never sees content".**
   - Wivo ships the code that runs in the user's browser, and has
     administrator access during a clinic's setup.
   - **[LAWYER]:** is the promise worded rightly as "Wivo's systems never
     receive or store…", with the measures named (no content tables, direct
     upload, CSP F7, revoked setup access)?
   - Does serving the code make Wivo a processor for the orders?
     (QUESTIONS-FOR-LAWYER 1.)
7. **E-mail subjects.** After F4, may a generated reference such as
   `TF-DE-261127-001` appear in a notice e-mail? It carries the orderer's
   initials and a date, not the patient's.
