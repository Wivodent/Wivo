# Wivo Network Connection Terms (between a clinic and its Network client)

> **DRAFT – pending legal review.** Not in force. Every point the lawyer must
> decide is marked **[LAWYER]**. Facts behind this draft:
> docs/AUDIT-NETWORK-DATA.md and DATA-MAP.md.
>
> **Some sections depend on features that are not built yet**
> (AUDIT-NETWORK-DATA 6):
> - **Not built yet:** read-only access after the end (§7), "Download my
>   orders" (§8), the order summary (§11), naming files after the order
>   reference (§5), and recording that both sides accepted these terms (§1).
> - **True of the code today:** the rest.
>
> Placeholders in square brackets are filled in before publication.

Version 2026-12-draft. Effective from [EFFECTIVE DATE].

## 1. Who these terms are between

- **The parties.** These terms are between two parties:
  - **the clinic:** a dental clinic or lab that uses Wivo and takes orders
    through Wivo Network;
  - **the client:** the dentist, technician, clinic or lab with a Wivo
    Network account who sends it orders.
- **Wivo is not a party.** Wivo (Treial OÜ) runs Wivo Network and supplies
  the software. It is not a party to these terms or to any order (§10).
- **When they are accepted.**
  - **The client** accepts these terms when it asks to connect.
  - **The clinic** accepts them when it turns on orders through Wivo Network.
    It accepts them again for each connection, when it confirms the request.
- **Proposed record of acceptance:** the version accepted and the time, kept
  in the clinic's database for both parties.
- **[LAWYER]** Is acceptance by a click enough for an agreement between two
  controllers? If they are joint controllers (§3), an arrangement under GDPR
  art. 26 must be in place. Can this text be that arrangement?

## 2. What each party stores, and where

| Data | Stored where | Controller |
|---|---|---|
| The client's Network account (name, kind, role, company, country, sign-in e-mail, e-mail choice, billing e-mail, language) | Wivo Network | **Wivo** |
| The connection (requested, confirmed, ended, when) | Wivo Network, and the clinic's database | **Wivo** for the Network's copy; **the clinic** for its own |
| The client's profile as the clinic received it, and the client's record in the clinic's client list | the clinic's database | **the clinic** |
| Orders: work, teeth, options, shade, due date, notes, the patient reference, prices, the client's price decisions | the clinic's database | **the clinic** for what it receives; **the client** for what it decided to send **[LAWYER]** |
| Messages both ways, fit and delivery answers, reasons | the clinic's database | as for orders |
| Files: scans, photos, X-rays and documents, with their names | the clinic's own storage | as for orders |
| Notices to the client (what happened, on which order) | the clinic's database | **the clinic** |
| Ratings with comments | the clinic's database | **the clinic** |
| Invoices | the clinic's database and mailbox | **the clinic** |
| **Order summary** (proposed, §11): date, clinic, work type, quantity, confirmed price, status, the two 1–5 scores. **No patient data.** | Wivo Network | **Wivo** |

**What Wivo never receives:**

- **Wivo's servers never receive or store** the content of orders, messages,
  files or file names.
- **How they travel:** they go from the sender's browser straight to the
  clinic's own database and storage, which is in the clinic's own Supabase
  account.
- **Wivo's software** runs on the user's device and in the clinic's own
  systems. Wivo has access to a clinic's database only during its setup and
  during support the clinic asks for.

Proposed answer to question 34: the wording above. AUDIT-NETWORK-DATA 7.6 has
the details.

## 3. Roles for patient data

- **The client** decides which patient's work to order and what to send. It
  is the controller of the patient data it sends.
- **The clinic** decides how it uses what it receives to make the work, and
  keeps it as its own records. It is the controller of what it receives and
  stores.
- **Separate controllers.** This draft treats the parties as **separate
  controllers**. Each answers for its own processing and its own legal basis.
- **[LAWYER]:** Separate controllers, joint controllers, or is the clinic
  (as a lab) the client's processor? If a processor, these terms need
  art. 28 terms and the retention in §6 changes.
- **[LAWYER]: MDR.** When the clinic makes a custom-made device, it is the
  manufacturer. It keeps the documentation for at least 10 years, 15 for an
  implantable device (MDR Annex XIII section 4).
  - The device statement identifies the patient "by name, an acronym or a
    numerical code" (Annex XIII section 1).
  - Confirm that a code is enough, so that no patient name is needed in an
    order.
  - Confirm that this duty to keep records is a legal basis for keeping
    orders after the connection ends (art. 6(1)(c), art. 9(2)(h) or (i)).

## 4. Legal basis and informing the patient

- **The client's duty.** The client makes sure that it may send the patient
  data to the clinic. This includes the legal basis for health data (art. 9)
  and informing the patient that a lab or another clinic makes the work.
- **The clinic's duty.** The clinic makes sure that it may receive and keep
  it.
- **[LAWYER]:** Does a cross-border order (for example, Estonia to Latvia)
  need anything more? Does the locked rule "no personal data crosses borders
  between clinics" allow an order at all, when the client itself sends it?
  (QUESTIONS-FOR-LAWYER 7.)

## 5. Sending as little as possible

**Both parties agree to the following.**

- **The patient reference** is a code, never a name, personal code, birth date
  or contact details. The order form offers a reference the clinic generates,
  made from the orderer's initials, the clinic's and a date, never the
  patient's.
- **Notes, messages and ratings** never name the patient.
- **File names.** Files are named after the order reference when they are
  uploaded, for example `TF-DE-261127-001 1.stl`.
  - **Proposed:** the original file name does not leave the sender's device.
  - **Today:** the original name is kept on the order (AUDIT-NETWORK-DATA,
    F1).
- **Hidden data in files.**
  - **Removed before upload:** hidden data in photos (location, camera,
    dates) and names inside 3D scans.
  - **Proposed:** X-ray (DICOM) files lose the patient's name, ID, birth date
    and the names of the institution and doctors before upload (F2).
  - **Today:** DICOM files are sent unchanged.
  - **What the sender still checks:** that nothing visible names the patient
    (a printed name in a PDF, a name burned into an image).
- **Asking for more.** The clinic asks for more patient data only when the
  work needs it, and outside the order only through a channel both parties
  agree is secure.

## 6. Keeping and deleting

- **While connected:** the clinic keeps orders, messages, files and ratings
  as its own records.
- **After the connection ends:** the clinic keeps them for as long as the law
  requires it to keep them, and no longer than these periods:
  - **Device documentation (MDR):** 10 years, and 15 years for implantable
    devices.
  - **Other content (messages, photos):** 3 years after the connection ends.
  - **Invoices:** 7 years in Estonia; in Latvia at least 5 years for source
    documents and 10 years for accounting registers.
  - **[LAWYER]:** confirm the periods, above all the 3 years.
- **Afterwards:** when the period ends, the clinic deletes the data, or
  removes the patient reference from it.
  - **Today:** Wivo deletes nothing automatically, so this is the clinic's
    own action.
  - **[LAWYER]:** must Wivo provide a deletion tool before launch?
- **The client** keeps its own copies (§8) under its own rules.

## 7. Access after the connection ends (read-only)

- **Nothing is deleted when a connection ends.** It is marked ended on both
  sides.
- **What the client keeps:** read-only access to its own past orders, files,
  messages and invoices at that clinic, through Wivo Network. It sees the
  same parts as before the end (status, messages, files, prices, as the clinic
  allowed).
- **What the client can no longer do:** send a new order, a message, a file, a
  rating or a price decision.
- **Today, for comparison:** an ended connection loses all access
  (AUDIT-NETWORK-DATA 6.1).
- **When the clinic stops taking orders:** the access stays when the clinic stops taking orders through Wivo Network (Kevin's decision, 2026-12-02).
- **The clinic's switch:** the clinic may turn this access off. It then
  gives the client its orders another way, for example the export in §8,
  when the client asks.
- **[LAWYER]:**
  - May the clinic turn it off?
  - For how long must access last?
  - Is it a right of the client (art. 15 for personal data in the orders),
    or only a contractual promise?

## 8. "Download my orders"

- **What the client can download:** a copy of its orders at a clinic at any
  time, while connected and after. It is one file: a PDF listing the orders
  and messages, and the order files, named after the order reference.
- **Where the copy comes from:** the clinic's database, straight to the
  client's device. It does not pass through Wivo.
- **Recorded:** the clinic's audit log records that a copy was made, with
  counts only.
- **When it is offered:** before a connection ends, whoever ends it, and
  before a clinic stops taking orders through Wivo Network. Notice is given
  30 days ahead.
- **[LAWYER]:** the period. Is the export enough to meet an access or
  portability request (art. 15 and 20) from the client?

## 9. Requests from patients and others

- **A request about an order:** a patient's request (access, correction,
  deletion, restriction) about an order goes to the party that holds the
  data. The parties tell each other about such a request without undue delay
  when it concerns the other's data, and help each other answer it within the
  legal time limit.
- **A request about the account:** a request about a Network account goes to
  Wivo (network-privacy.md).
- **Deletion and MDR:** neither party deletes an order the other may need to
  keep by law (§6) without telling the other first.
- **[LAWYER]:** who answers the patient when the parties disagree?

## 10. Security incidents

- **Notice between the parties:** each party tells the other without undue
  delay, and within 48 hours of becoming aware, of a personal data breach
  that affects the data of orders between them.
  - **What the notice says:** what happened, which data and which orders, and
    what is being done.
  - **Who notifies the authority and the patients:** each party does, for its
    own data, as the law requires (art. 33 and 34).
- **When it is in Wivo Network:** Wivo tells both parties about a breach in
  Wivo Network that affects their accounts or connections.
- **When it is in Wivo's software:** a breach in the software that runs in
  the clinic's project is covered by the clinic's agreement with Wivo
  (clinic-dpa.md 6).
- **[LAWYER]:** the hours, and whether the parties need a named contact.

## 11. The order summary in Wivo Network (proposed)

- **What it is:** a short business summary of each order is kept in Wivo
  Network, so that the client has a lasting history of its work.
- **What it holds:**
  - **Kept:** the date, the clinic, the work type, the quantity, the
    confirmed price, the status and the two 1–5 scores.
  - **Never:** a patient reference, the order reference, teeth, notes,
    messages, comments, files or file names.
- **Who sends it:** the clinic's Wivo, signed with the clinic's own key, when
  an order changes state.
- **Who controls it:** **Wivo** is the controller of the summary.
- **Who sees it:** only the client and the clinic, each its own.
- **Withdrawing a record:** the clinic can withdraw a summary it sent by
  mistake.
- **The clinic's switch:** it sends summaries only after turning them on in
  its settings.
- **[LAWYER]:**
  - Is the confirmed price the clinic's trade secret, so that sending it
    needs this explicit opt-in?
  - Is the summary free of patient data (AUDIT-NETWORK-DATA 7.3)?
  - What is the legal basis on each side?

## 12. Prices, work, delivery and payment

- **Between the parties only:** an order, its price, quote, invoice,
  delivery, remake and payment are agreed between the clinic and the client.
- **Prices:** a price shown in Wivo Network is the clinic's.
- **The order reference** is a label only.
- **Complaints** about the work are settled between the parties.

## 13. Wivo's role

**What Wivo is not:**

- **Not a party:** Wivo is not a party to any order, price or payment. It
  does not guarantee the work, the delivery or that anyone pays.
- **No access to content:** Wivo does not read or keep the orders' content
  (§2).

**What Wivo does:**

- **The Network:** Wivo runs Wivo Network, and the pass that tells the clinic
  who the client is.
- **The software:** Wivo supplies the software the clinic uses.

**[LAWYER]:** May these terms limit claims against Wivo? Or are those only in
Wivo's own terms with each party (network-terms.md, the clinic's licence
agreement)?

## 14. Ending the connection

- **Who can end it:** either party, at any time, in Wivo.
- **What ending stops:** new orders, messages and files stop at once.
- **What continues:**
  - orders already accepted are finished and invoiced as agreed, unless the
    parties agree otherwise;
  - §6 to §10 continue to apply to what was exchanged.
- **When the clinic stops using Wivo or Wivo Network:** it gives its clients
  the copy in §8, or the chance to make it, 30 days before.
- **When Wivo closes an account or Wivo Network:** the clinic's records stay
  in the clinic's own database.

## 15. Law

- **Governing law:** these terms are governed by the law of [the Republic of
  Estonia].
- **[LAWYER]:** with a Latvian clinic and an Estonian client, which law and
  which court? Can the parties choose?
