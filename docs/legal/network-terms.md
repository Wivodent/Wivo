# Wivo Network Terms of Use

> **DRAFT – pending legal review.** Not in force. Placeholders in square brackets are filled in before publication. Points the lawyer must decide are marked [LAWYER]. Changes on 2026-12-02 (docs/AUDIT-NETWORK-DATA.md): Wivo never stores or sees order content; "Who stores what"; the Connection Terms (network-connection-terms.md). Items marked "(proposed)" are not built yet: read-only access after a connection ends, "Download my orders", the order summary, file names made from the order reference, de-identified X-ray files. The version below (TERMS_VERSION in the app) changes only when the lawyer approves and the app changes with it. This whole note is one line because the app's /network/terms page drops this line only (lib/legal.ts DRAFT_LINE); the page shows headings, lists, paragraphs, bold and links, no tables or code.

Version 2026-11-draft. Effective from [EFFECTIVE DATE].

These terms are an agreement between you and Treial OÜ, registry code 16401540, Laada tn 8-1, 44310 Rakvere, Estonia ("Wivo", "we"). They apply when you create a Wivo Network account or use Wivo Network at app.wivodent.com or at a clinic's own Wivo address.

## 1. What Wivo Network is

Wivo Network lets dental technicians, doctors, clinics and labs ("users") find dental clinics and labs that use Wivo ("clinics"), ask to connect to them, and send them orders for dental work.

**What Wivo Network holds:**

- your account;
- the directory of clinics;
- the state of your connections;
- (proposed) a business summary of your orders with no patient data (section 6a).

**What Wivo never holds:**

- **Your orders, files, messages, prices and ratings go directly from your browser to the clinic you send them to.** They are stored in that clinic's own database, which runs in the clinic's own account.
- **Wivo's systems never receive or store order content, messages, files or file names, and Wivo cannot read them.**
- [LAWYER] Is this promise worded rightly? Wivo ships the app's code and has administrator access during a clinic's setup (AUDIT-NETWORK-DATA 7.6).

### Who stores what

- **Your account, profile, sign-in data and accepted terms:** in Wivo Network. Responsible: Wivo.
- **The clinic directory:** in Wivo Network. Responsible: Wivo.
- **Your connections (requested, confirmed, ended):** in Wivo Network, and the clinic keeps its own copy. Responsible: Wivo for the Network's copy, the clinic for its own.
- **(proposed) Order summary:** in Wivo Network. Date, clinic, work type, quantity, confirmed price, status, 1–5 scores; **no patient reference, teeth, notes, messages or files.** Responsible: Wivo.
- **Orders, patient references, teeth, notes, prices, messages, notices, ratings with comments, invoices:** in the clinic's database. Responsible: the clinic, for what it receives [LAWYER].
- **Files (scans, photos, X-rays, documents) and their names:** in the clinic's own storage. Responsible: the clinic, for what it receives [LAWYER].
- **Patient data you decide to send:** you are responsible for the decision to send it; then the clinic for what it keeps.

Wivo Network is a tool for professionals. It is not for patients, and it is not a medical device: it does not recommend or rank any treatment.

## 2. Your account

- You must be at least 18 and use Wivo Network for your professional work. If you register a company, you confirm that you may act for it.
- Give true information in your profile (name, company, role, country) and keep it up to date. Each clinic you connect to sees your name, kind of account, role, company, country, sign-in e-mail, your language and, if you give one, your billing e-mail.
- Signing in needs your password and a second factor (an authenticator app). Keep both to yourself. You are responsible for what is done with your account until you tell us it has been misused.
- One account is for one person or one company. Do not share it.

## 3. Connections and what a clinic lets you see

- You can find a clinic in the directory or through its invite link and ask to connect. The clinic decides whether to accept you.
- The clinic decides what you may see: the status of your orders, messages, files and its prices. It can change this or end the connection at any time.
- **The Connection Terms.** When you connect, you and the clinic both accept the Wivo Network Connection Terms. They set out how the two of you handle patient data, how long orders are kept, and what happens when the connection ends. Wivo is not a party to them.
- **Ending a connection.** You can end a connection at any time.
  - Nothing is deleted. The connection is marked ended.
  - You can no longer send orders, messages or files to that clinic.
  - **The clinic keeps the orders, files and messages you already sent**, as its own records, for as long as the law requires (Connection Terms 6).
- **(proposed) Reading your past orders.** After a connection ends, you keep **read-only** access to your own past orders, files, messages and invoices at that clinic, unless the clinic turns this off. Today an ended connection gives no access.
- **(proposed) Download my orders.** You can download a copy of your orders at a clinic at any time (a PDF and your files). It goes straight from the clinic to your device. You are offered it before a connection ends.

## 4. Orders are between you and the clinic

- An order is an agreement between you and the clinic only. **Wivo is not a party to any order, price, quote, invoice, delivery or payment**, and does not guarantee the work, its quality, the delivery date or that anyone pays.
- Prices, quotes, invoices, delivery, remakes and complaints are settled between you and the clinic. A price shown in Wivo Network is the clinic's.
- The order reference Wivo fills in is only a label for the order.

## 5. Patient data and what you upload

- An order has a field for **your own patient reference only** (a case number or a code). Never put a patient's name, personal code, birth date or contact details in the reference, the notes, the messages or a file name.
- Files you upload (scans, photos, X-rays, documents) may be health data. **You are responsible for having a lawful basis to send them to the clinic, including informing the patient or getting consent where the law requires it.**
- **What Wivo removes before upload:** some hidden information in photos and 3D scans (for example location and camera data).
- **What it does not remove:** what is visible in a file, or text in a PDF.
- **X-ray (DICOM) files:**
  - **Today:** they are sent unchanged, so the patient's name inside them reaches the clinic.
  - **(proposed):** the patient's name, ID and birth date, and the names of the institution and doctors, are removed from them before upload.
  - [LAWYER] MDR record-keeping (Connection Terms 3).
- **Check your files before you send them.**
- **File names:**
  - **(proposed):** a file is named after the order reference when it is uploaded (for example "TF-DE-261127-001 1.stl"), and its original name does not leave your device.
  - **Today:** the original name is kept, so never put a patient's name in a file name.
- You keep your rights to what you upload. You give the clinic you send it to the right to use it for your order.
- You must not upload anything you have no right to share, anything unlawful, or malware.

## 6. Ratings and feedback

- Where a clinic has ratings switched on, you can say whether the work fitted and rate the clinic from 1 to 5 with a short comment, and the clinic can rate your orders.
- **Where ratings are stored:** in that clinic's database, with their comments.
  - **(proposed):** the 1–5 scores alone, never the comments, are also part of the order summary (section 6a).
  - Today they are not shown to anyone outside that clinic.
- Be fair and factual. Do not write anything insulting, untrue or about a patient. A rating is not a place for a complaint that should be settled with the clinic.

## 6a. Your order history in Wivo Network (proposed)

- **Why it exists:** so that you keep a record of your work after a partnership ends.
- **What it holds:** a short business summary of each order you send through a clinic that has turned summaries on: the date (day only), the clinic, the work type, the quantity, the confirmed price, the status and the 1–5 scores given each way.
- **What it never holds:** a patient reference, the order reference, teeth, notes, messages, comments, files or file names.
- **Who sends it:** the clinic's Wivo sends it, signed, when the order changes state.
- **Who is responsible:** **Wivo**.
- **Who sees it:** only you. The clinic sees only what it sent itself. Nothing is shown to anyone else without a new version of these terms.
- **Withdrawal:** the clinic can withdraw a record it sent by mistake.
- **Deletion:** the summary is deleted with your account.
- [LAWYER] Legal basis: contract, or your consent? Must you be able to turn it off?

## 7. Acceptable use

You must not:

- try to reach another user's or clinic's data, test or break the security of the service, or get around its limits;
- send spam, or use Wivo Network to advertise to clinics that did not ask for it;
- copy the directory, or use automated tools to collect data from the service;
- impersonate anyone, or use Wivo Network for anything unlawful.

## 8. Availability

We work to keep Wivo Network running, but we do not promise that it is always available, fast or free of errors. We may change, pause or stop parts of it, for maintenance or for security. A clinic's own database is run by the clinic; if a clinic's service is down, its orders cannot be reached through Wivo Network.

Wivo Network is provided "as is", to the extent the law allows.

## 9. Liability

- To the extent the law allows, Wivo is not liable for indirect or consequential loss, lost profit, or loss of data, nor for anything that results from an order, a price, the work, a delivery or a payment between you and a clinic.
- Wivo's total liability to you for any claim about Wivo Network is limited to 500 euros.
- Nothing in these terms limits liability that cannot be limited by law, such as for intent or gross negligence.

## 10. Suspension and ending

- You may stop using Wivo Network at any time. To delete your account, write to [CONTACT EMAIL].
- We may suspend or close an account that breaks these terms, puts the service or other users at risk, or that the law requires us to stop. Where we can, we tell you first and give the reason.
- When your account is deleted, the clinics you sent orders to keep their own records, as their own business records (Connection Terms 6). (proposed) Your order summary in Wivo Network is deleted with the account. Download your orders first (section 3).

## 11. Changes to these terms

We may change these terms. We tell you before a change takes effect, and you are asked to accept the new version the next time you sign in. If you do not accept it, you can stop using Wivo Network and ask us to delete your account.

## 12. Law and disputes

These terms are governed by the law of the Republic of Estonia. Disputes are settled by the courts of Estonia, Harju County Court (Harju Maakohus), unless the law gives you the right to another court.

## 13. Contact

Treial OÜ, Laada tn 8-1, 44310 Rakvere, Estonia, [CONTACT EMAIL].

How we handle personal data is described in the Wivo Network Privacy Notice.
