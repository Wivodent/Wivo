# Wivo Network legal texts: questions for the lawyer

> **DRAFT – pending legal review.** Points the drafts in this folder could not
> settle. Facts behind each one: DATA-MAP.md (section in brackets).

## Still open for the lawyer (6)

Everything else below has a proposed answer (2026-12-02 review). Only these six
remain. Each has our proposed position; please confirm or change it.

1. **Roles in patient data (questions 3 and 28).** Are the sender and the
   receiving clinic separate controllers, joint controllers, or is the
   receiving lab the sender's processor? Proposed: the lab is a separate
   controller for its own handling of the order and for its MDR documents,
   since keeping those is its own legal duty; the Connection Terms refer
   briefly to art. 28. Industry practice differs: 3Shape's and UK labs' DPAs
   treat the lab as the dentist's processor, while MDR makes the lab the
   manufacturer with its own retention duty. Which applies?
2. **Wivo's role towards the clinic (question 1).** Proposed: Wivo is the
   clinic's processor only for setup, support and updates, when it has access;
   not for Network order content, because Wivo never receives it. The DPA
   stays with a narrow scope (GDPR art. 4(8), 28).
3. **Retention after a connection ends (questions 8 and 30).** Proposed:
   MDR documents 10 years, implants 15; invoices 7 years in Estonia and 5/10
   years in Latvia; other content (messages, photos) 3 years after the
   connection ends. Confirm the 3 years (MDR Annex XIII 4; Estonian and
   Latvian accounting and medical-practice law). Must Wivo provide a deletion
   tool before launch?
4. **Liability cap (question 18).** 500 euros is in the Terms. Confirm the
   amount and that the cap holds against a sole trader and for a free service
   under Estonian law (standard-terms rules in the Law of Obligations Act).
5. **Language (question 23).** The texts are in English, with Estonian, Latvian
   and Russian translations for convenience, and English prevails. Is that
   acceptable for Latvian users?
6. **Final review** of the four texts after the above: network-terms,
   network-privacy, network-connection-terms, clinic-dpa. They are collected
   in Wivo-Network-legal-drafts.docx.

## Roles

1. **Is Wivo a processor for a clinic at all?** Each clinic's database is in
   the clinic's own Supabase organisation, and the clinic contracts Supabase
   and Resend itself (DATA-MAP 1). Wivo has administrator access during setup
   and `network:connect`, ships signed updates that run with full rights in
   the clinic's database, gives support on request, and serves the web app's
   files from its own Cloudflare account. The DPA draft assumes Wivo is a
   processor for exactly these activities. Is that right, or is Wivo only a
   software vendor (earlier open question Q1 in docs/ARCHITECTURE-INSTANCES.md)?

   **Open: see "Still open for the lawyer" at the top.**
2. **The Network pass.** When a Network user opens a clinic, Wivo signs a
   5-minute pass with the user's name, role, company, country and e-mails,
   and the clinic stores them (DATA-MAP 3). We treat this as Wivo (controller
   of the account) disclosing to the clinic (a new controller) at the user's
   request, under the contract with the user. Correct?

   **Proposed answer:** Correct. Wivo discloses the profile to the clinic at the user's request, as part of the contract with the user (art. 6(1)(b)).
3. **Patient data in orders.** The privacy draft says the clinic is the
   controller of what it receives and the sender is controller of what it
   sends. Are the sender and the receiving clinic separate controllers, or
   joint controllers, or is the receiving lab the sender's processor (a lab
   making a device to the doctor's order)? Does an agreement between them
   need to exist, and should Wivo provide a template?

   **Open: see "Still open for the lawyer" at the top.**
4. **Wivo as controller of the directory.** The directory holds clinic names,
   cities and countries. A sole-trader clinic's name is personal data. Any
   extra notice needed?

   **Proposed answer:** No extra notice. The directory is already in the privacy notice (section 2). A sole trader's clinic name is personal data; the basis is contract and legitimate interest (art. 6(1)(b), (f)), and the clinic switches its own listing on or off.

## Health data and minimisation

5. **DICOM files are uploaded unchanged** and can contain the patient's name
   (DATA-MAP 3). Is a warning in the Terms enough, or must the app remove the
   name from DICOM headers before upload (as it does for photos and scans)?

   **Proposed answer:** A warning alone is not enough when a technical fix is easy. Remove the patient, institution and doctor fields from DICOM headers before upload (data protection by design, art. 25 and 5(1)(c)). MDR Annex XIII 1 allows a code instead of a name, so the name is not needed.
6. **Is a patient reference (initials, case number) plus a scan health data**
   in the hands of the receiving clinic? Earlier open questions Q3 and Q4.

   **Proposed answer:** Yes. A reference plus a scan is health data in the receiving clinic's hands: pseudonymised data is still personal data while the sender can identify the patient (GDPR recital 26, art. 4(5)).
7. **Patient information and consent.** The Terms put on the sender the duty
   to inform the patient or get consent. Is that the right allocation, and
   does a cross-border order (Estonia ↔ Latvia) change it?

   **Proposed answer:** The allocation is right: the sender informs the patient or has its own lawful basis (art. 13/14). A cross-border order inside the EU (Estonia, Latvia) changes nothing (art. 1(3)). "Data is not shared between clinics" is Wivo's product rule, not a legal rule.

## Retention and deletion

8. **What a clinic keeps after a connection or an account ends.** Today the
   clinic keeps orders, files, messages and ratings with no automatic deletion
   (DATA-MAP 8). Is that acceptable as "the clinic's own business records", or
   must something be deleted, and when? MDR Annex XIII document periods (10 or
   15 years) may apply to the lab (earlier Q5).

   **Open: see "Still open for the lawyer" at the top.**
9. **Account deletion has no screen.** A user writes to Wivo and Wivo deletes
   the sign-in user; the account and connections go with it (DATA-MAP 8). Is
   that enough, or must there be a self-service delete? How long may Wivo keep
   the record of accepted terms after deletion ([RETENTION PERIOD] in the
   privacy draft)?

   **Proposed answer:** A self-service delete button is not required. A request by e-mail answered within one month is enough (art. 12(3)); the button can come later. Keep the record of accepted terms 3 years after deletion (already in the text).
10. **Acceptance history.** Only the latest accepted version and time are kept
    on the account; earlier acceptances are overwritten (DATA-MAP 10). Is a
    full history needed as evidence?

    **Proposed answer:** Keep every acceptance, not only the latest: a small table with the version and the time, so Wivo can show what a user accepted (art. 5(2)). To build.
11. **Platform log retention.** Supabase keeps API, Auth and function logs
    with IP addresses for a period set by the plan, not by us (DATA-MAP 7).
    What should the notice say ([LOG RETENTION])?

    **Proposed answer:** 7 days (Supabase Pro plan). Check that the Network project is on the Pro plan.

## Providers and transfers

12. **Cloudflare** serves the web app and sees IP addresses and page requests
    from a global network (DATA-MAP 6). Which transfer safeguard do we name,
    and is Cloudflare our sub-processor for clinics (DPA Annex 2)?

    **Proposed answer:** Yes, Cloudflare is the clinics' sub-processor (it sees IP addresses). Safeguard: EU-US Data Privacy Framework, with the Standard Contractual Clauses as fallback, as in Cloudflare's DPA.
13. **Supabase** is a US company hosting in Frankfurt. Which safeguard (EU–US
    Data Privacy Framework, SCCs in Supabase's DPA)? Has Wivo signed
    Supabase's DPA for the Network project?

    **Proposed answer:** The contracting party is Supabase Pte. Ltd. (Singapore); Supabase, Inc. (USA) gives technical support. Transfers to Singapore and the USA are under the Standard Contractual Clauses, not the Data Privacy Framework. Sign Supabase's DPA in the name of the Network project's organisation. Texts fixed: clinic-dpa Annex 2, network-privacy 6-7.
14. **Resend** sends notices to Network users, but from the clinic's own
    account (DATA-MAP 5). We left Resend out of Wivo's list. Correct?

    **Proposed answer:** Correct. Resend is the clinic's own contract, not Wivo's.
15. **Supabase's built-in mailer** sends the sign-up confirmation (no custom
    SMTP set for the Network). Should we list it separately, or move to our own
    mail provider before launch?

    **Proposed answer:** Supabase's built-in sender is for testing only. Replace it with Wivo's own e-mail service before launch and name it in the notice. This does not break "Wivo never sees your data": Network accounts are Wivo's own data, not clinic data.
16. **GitHub** hosts update packages and releases (no clinic data). Does it
    belong in Annex 2?

    **Proposed answer:** No. Remove GitHub from Annex 2: it only hosts update packages and holds no clinic data, so it is not a sub-processor (art. 28(2)-(4)). Done in clinic-dpa.

## Terms of Use

17. **Minimum age 18 and professional use only.** Added as a reasonable
    default for a professional tool. Keep?

    **Proposed answer:** Keep. Minimum age 18 and professional use only is a normal condition for a B2B tool.
18. **Liability cap** ([AMOUNT]) for a free service: what amount, and is a cap
    enforceable against a sole trader under Estonian law?

    **Open: see "Still open for the lawyer" at the top.**
19. **Court** ([COURT]): Harju County Court, or leave it to the general rules?
    Latvian users: does Latvian consumer or commercial law override the choice
    of Estonian law for them?

    **Proposed answer:** Keep Harju County Court and Estonian law. Latvian users are professionals, so the choice of law binds them (Rome I art. 3; Brussels Ia art. 25).
20. **Ratings.** Today they stay in the clinic's database and nobody outside
    sees them. A future shared profile (Network 2) would publish some. Do the
    Terms need to say more now, or only when that is built (with a new
    version)?

    **Proposed answer:** Nothing more now. Add the wording when the shared profile is built, with a new version of the terms.
21. **Changes to terms.** The draft asks users to accept a new version at the
    next sign-in. Is that enough notice, or must we e-mail users before a
    change takes effect, and how long before?

    **Proposed answer:** Enough, with one addition: e-mail users 30 days before a change that affects them, and ask for acceptance at the next sign-in. Usual between businesses.
22. **Consent for e-mail notices.** The draft treats them as consent (on by
    default, switch in the profile). Since they are service notices about the
    user's own orders, is contract or legitimate interest the better basis,
    and is "on by default" acceptable?

    **Proposed answer:** The basis is contract (art. 6(1)(b)), not consent: they are service notices about the user's own orders. "On by default" is acceptable; the switch in the profile stays. Fixed in network-privacy 3 and 9.

## Language and publication

23. **Translations.** The texts are in English. Must they be available in
    Estonian and Latvian (and Russian?) before Estonian and Latvian users
    accept them, and which version prevails?

    **Open: see "Still open for the lawyer" at the top.**
24. **Company details** ([COMPANY NAME], [REG CODE], [ADDRESS],
    [CONTACT EMAIL], [EFFECTIVE DATE]) are left as placeholders. Is a data
    protection officer needed, given that Wivo's processing touches health
    data at scale through clinics?

    **Proposed answer:** Not needed. Wivo does not process health data at scale: it never receives it (art. 37(1)(c)). The contact address is now privacy@wivodent.com.

## DPA

25. Fill-ins in the DPA: notice period for new sub-processors, breach notice
    in hours (we suggest 24 or 48), audit notice, days to delete at the end.

    **Proposed answer:** Use the values already in the text: 30 days for new sub-processors, 48 hours for a breach (inside art. 33's 72 hours), 30 days for an audit, 30 days to delete.
26. **Support access:** what consent and logging per case (earlier Q11)? The
    DPA says support only on the clinic's request and with its access.

    **Proposed answer:** Support only on the clinic's written request, per case; time-limited access; an entry in the clinic's audit log; access ended afterwards (art. 28(3)(a), 32).
27. **Signed updates:** the DPA states that updates never read, copy or send
    the clinic's data. Is that the right promise, and what audit right goes
    with it (earlier Q9)?

    **Proposed answer:** The promise stays. Audit right: the clinic can ask for the content of each signed update and the log of what it changed, and for a review of the source (art. 28(3)(h)).

## Added 2026-12-02: the Network data audit and the history proposal

These questions come from docs/AUDIT-NETWORK-DATA.md (section 7). They are
marked **[LAWYER]** in network-connection-terms.md (new), network-terms.md,
network-privacy.md and clinic-dpa.md.

28. **The Connection Terms.**
    - Does a click-through text between a clinic and its Network client work
      as their agreement?
    - If they are joint controllers, can it be their art. 26 arrangement?
    - Which law and court apply between a Latvian clinic and an Estonian
      client?

    **Proposed answer:** Yes: click-through acceptance works. A processor agreement (art. 28) can be electronic, and an art. 26 arrangement can sit in standard terms. Law and court: those of the clinic's (lab's) place, which is also the default when the parties choose none. Final once question 3 is answered.
29. **MDR and minimisation.**
    - Is a code enough to identify the patient in a custom-made device's
      statement (Annex XIII section 1)? If so, the app can rename files after
      the order reference and blank the names in DICOM files sent to another
      clinic.
    - Does the 10- or 15-year documentation duty (Annex XIII section 4)
      override a sender's request to delete an order?

    **Proposed answer:** Yes: a code is enough (MDR Annex XIII 1 allows a name, short name or code). Where MDR requires keeping the documentation, it overrides a sender's request to delete (art. 17(3)(b)).
30. **Retention after a connection ends.**
    - For how long does the clinic keep orders, messages and photos that are
      not part of the device documentation?
    - Must Wivo provide a deletion tool before launch?

    **Open: see "Still open for the lawyer" at the top.**
31. **Read-only access for a former client.**
    - Is it the client's right (art. 15) or a contractual promise?
    - May the clinic switch it off?
    - For how long must it last?

    **Proposed answer:** A contractual promise, not a right: art. 15 gives a copy, not a portal. The clinic may switch it off, provided it gives the client a copy on request (Connection Terms 8). It lasts as long as the clinic keeps the data (Connection Terms 6).
32. **"Download my orders".**
    - Does it meet an access or portability request (art. 15 and 20)?
    - What notice must a clinic give its clients before it stops using Wivo
      Network?

    **Proposed answer:** Yes for art. 15 (a copy). For art. 20, add a CSV or JSON next to the PDF (machine-readable). Give 30 days' notice before a clinic stops using Wivo Network.
33. **The order summary in Wivo Network** (Wivo as controller).
    - What is the legal basis on the account's side, and on the clinic's?
    - Is a confirmed price a trade secret that needs the clinic's explicit
      opt-in?
    - Is the summary free of personal data about patients?
    - What happens to it when a clinic leaves the Network?

    **Proposed answer:** Wivo's side: contract with the user (the history is part of the service). Clinic's side: its own choice (off by default) and the Connection Terms. The confirmed price is the clinic's business information, so sending it to Wivo needs the clinic's explicit opt-in, which is off by default. The summary holds no patient data by design. When a clinic leaves, the summary stays as the user's history until the account is deleted.
34. **The wording "Wivo never stores or sees order content".**
    - Is it right while Wivo ships the code that runs in the browser and has
      administrator access during setup?
    - Does serving the code make Wivo a processor for the orders?

    **Proposed answer:** Yes, with the new wording: "Wivo's servers never receive or store the content of your orders, messages, files or file names. They travel from your browser straight to the clinic's own database. Wivo's software runs on your device and in the clinic's own systems, and Wivo has access to a clinic's database only during its setup and during support the clinic asks for." Dropped: "Wivo cannot read them". Serving the code does not make Wivo a processor for the orders. Done in all four texts.
35. **Order references in e-mail subjects.** May a reference the clinic
    generated (orderer's initials, the clinic's, a date) appear in a notice
    e-mail? A reference the client typed would no longer be used there.

    **Proposed answer:** Yes: a reference the clinic generated is not patient data. A reference the client typed is no longer used there.
36. **Security incidents between the parties.**
    - How many hours for the notice between clinic and client?
    - Does each party need a named contact?

    **Proposed answer:** 48 hours. A named contact is needed: add a field in the clinic's settings and in the Network profile (art. 33 logic).

## Moved from the live pages (2026-12-02): notes and waiting text for network-terms.md and network-privacy.md

The app shows network-terms.md and network-privacy.md to users at
/network/terms and /network/privacy (src/renderer/src/lib/legal.ts). Those
pages now carry only what is true of the code today, under the Draft banner.

This section holds:
- the lawyer's notes that were marked **[LAWYER]** in those two files;
- the text for features that are proposed but not built yet. Each piece goes
  back into its page in the same change that builds the feature. A new
  TERMS_VERSION goes with it once the lawyer has approved it.

The design behind each item is in docs/AUDIT-NETWORK-DATA.md.

### Notes for the lawyer (were inline)

| Page and section | Note | Question |
|---|---|---|
| Terms 1, Privacy 1 | Is "Wivo's systems never receive or store order content, messages, files or file names, and Wivo cannot read them" worded rightly, while Wivo ships the app's code and has administrator access during a clinic's setup? | 34 |
| Terms 1 "Who stores what", Privacy 1 | Is the clinic responsible for what it receives, with the sender as a separate controller? Or are they joint controllers, or is the lab the sender's processor? | 3, 28 |
| Privacy 1 | Does serving the app's code make Wivo a processor for the orders, even though it never receives them? | 1, 34 |
| Terms 5, Privacy 5 | Do de-identified DICOM files conflict with MDR record-keeping? | 5, 29 |
| Terms 6a, Privacy 3 | What is the legal basis for the order summary: contract, legitimate interest or consent? Must the user be able to switch it off? Is a confirmed price the clinic's trade secret? | 33 |
| Privacy 8 | What happens to the order summary when a clinic leaves Wivo Network: is it kept as the user's history, or deleted? | 33 |

### Waiting text: network-terms.md

**Decided by Kevin (2026-12-02):**
- Stored file names are renamed too.
- Read-only history stays when a clinic stops taking orders through Wivo
  Network.

- **Section 1, "What Wivo Network holds":** add "a business summary of your
  orders with no patient data (section 6a)."
- **Section 1, "Who stores what":** add "Order summary: in Wivo Network.
  Date, clinic, work type, quantity, confirmed price, status, 1–5 scores; no
  patient reference, teeth, notes, messages or files. Responsible: Wivo."
- **Section 3:**
  - **The Connection Terms:** "When you connect, you and the clinic both
    accept the Wivo Network Connection Terms. They set out how the two of you
    handle patient data, how long orders are kept, and what happens when the
    connection ends. Wivo is not a party to them." Comes back when the
    acceptance is recorded in the app.
  - **Keeping:** "The clinic keeps the orders, files and messages you already
    sent, as its own records, for as long as the law requires (Connection
    Terms 6)." Needs the retention answer (question 30).
  - **Reading your past orders:** "After a connection ends, you keep read-only
    access to your own past orders, files, messages and invoices at that
    clinic, also when the clinic no longer takes orders through Wivo Network,
    unless the clinic turns this access off."
  - **Download my orders:** "You can download a copy of your orders at a
    clinic at any time (a PDF and your files). It goes straight from the
    clinic to your device. You are offered it before a connection ends."
- **Section 5:**
  - **X-ray (DICOM) files:** "the patient's name, ID and birth date, and the
    names of the institution and doctors, are removed from X-ray (DICOM)
    files before upload." Replaces "or the information inside X-ray (DICOM)
    files".
  - **File names:** "A file is named after the order reference when it is
    uploaded (for example "TF-DE-261127-001 1.stl"), and its original name
    does not leave your device. Files you sent earlier have been renamed the
    same way." Replaces "a file keeps the name it had on your device".
- **Section 6:** "The 1–5 scores alone, never the comments, are also part of
  the order summary (section 6a)."
- **New section 6a, "Your order history in Wivo Network":**
  - **Why:** so that you keep a record of your work after a partnership ends.
  - **What it holds:** a short business summary of each order you send
    through a clinic that has turned summaries on: the date (day only), the
    clinic, the work type, the quantity, the confirmed price, the status and
    the 1–5 scores given each way.
  - **What it never holds:** a patient reference, the order reference, teeth,
    notes, messages, comments, files or file names.
  - **Who sends it:** the clinic's Wivo, signed, when the order changes
    state.
  - **Who is responsible:** Wivo.
  - **Who sees it:** only you. The clinic sees only what it sent itself.
    Nothing is shown to anyone else without a new version of these terms.
  - **Withdrawal and deletion:** the clinic can withdraw a record it sent by
    mistake. The summary is deleted with your account.
- **Section 10:** "Your order summary in Wivo Network is deleted with the
  account. Download your orders first (section 3)."

### Waiting text: network-privacy.md

- **Section 1, Wivo is the controller of:** add "the business summary of your
  orders, with its 1–5 scores (section 2)." Add: "You and each clinic you
  connect to also accept the Wivo Network Connection Terms. They cover
  patient data, keeping and deleting orders, and access after a connection
  ends."
- **Section 1, "Who stores what":** add "Order summary: Wivo Network. Date
  (day only), clinic, work type, quantity, confirmed price, status, 1–5
  scores. Controller: Wivo. Never a patient reference, order reference,
  teeth, notes, messages, comments, files or file names."
- **Section 2, "Your connections":** "It lets you keep reading your past
  orders at that clinic, read only, and download them (section 4)."
- **Section 2, a new part "Your order summary":** the same content as Terms
  6a (what it holds and never holds, why, only you see it, the clinic can see
  and withdraw only what it sent).
- **Section 2, closing line:** "Prices and scores appear in Wivo Network only
  as part of the order summary above."
- **Section 3:** "The order summary: contract (the history is part of Wivo
  Network) for your side, and the clinic's agreement in the Connection Terms
  for its side." Needs question 33.
- **Section 4:**
  - **When the connection ends:** the clinic keeps your orders as its records
    for as long as the law requires (Connection Terms 6).
  - **Reading after the end:** you keep read-only access to your own past
    orders, files, messages and invoices there, also when the clinic no
    longer takes orders through Wivo Network, unless the clinic turns this
    access off.
  - **Download my orders:** you can download them at any time, as a PDF and
    your files. The copy goes straight from the clinic to your device, not
    through Wivo.
- **Section 5:**
  - **X-ray (DICOM) files:** removing the patient, institution and doctor
    fields before upload.
  - **File names:** files are named after the order reference, the original
    name never leaves the device, and files sent earlier have been renamed
    too.
- **Section 8:** "Your order summary: while you have an account; deleted with
  it. A record a clinic withdraws is deleted at once."
- **Section 9:** ""Download my orders" gives you a copy of your own orders at
  a clinic at any time."
