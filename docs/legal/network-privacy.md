# Wivo Network Privacy Notice

> **DRAFT – pending legal review.** Not in force. Placeholders in square brackets are filled in before publication. Points the lawyer must decide are marked [LAWYER]. Changes on 2026-12-02 (docs/AUDIT-NETWORK-DATA.md): Wivo is controller of accounts, connections, the directory and the order summary, and never stores or sees order content, files or messages; "Who stores what". Items marked "(proposed)" are not built yet. This note is one line because the app's /network/privacy page drops this line only (lib/legal.ts DRAFT_LINE).

Version 2026-11-draft. Effective from [EFFECTIVE DATE].

This notice explains what personal data Wivo Network uses, why, and what rights you have. It is for people who use Wivo Network: dental technicians, doctors, clinics and labs, and the people who work for them.

## 1. Who is responsible

There are two kinds of data in Wivo Network, with different people responsible for them.

- **Your account, connections, the directory and your order summary.** Treial OÜ, registry code 16401540, Laada tn 8-1, 44310 Rakvere, Estonia, [CONTACT EMAIL] ("Wivo", "we") is the controller of:
  - your Wivo Network account;
  - your connections;
  - the clinic directory;
  - (proposed) the business summary of your orders, with its 1–5 scores (section 2). None of these hold patient data.
- **Your orders.**
  - Orders, files, file names, messages, prices, ratings with their comments, notices and invoices go from your browser straight to the clinic you send them to. They are stored in that clinic's own database.
  - **Wivo's systems never receive or store them, and Wivo cannot read them.**
  - **That clinic is the controller** of what it receives. You are the controller of the data you decide to send, including any patient data in it. [LAWYER] Separate or joint controllers (Connection Terms 3).
  - You and each clinic you connect to also accept the Wivo Network Connection Terms. They cover patient data, keeping and deleting orders, and access after a connection ends.
- **Wivo as the clinic's processor.** Where a clinic uses Wivo's software and services, Wivo may act as that clinic's processor under a data processing agreement. Wivo then follows only the clinic's instructions. [LAWYER] Does serving the app's code make Wivo a processor for the orders, even though it never receives them?

### Who stores what

- **Account, profile, sign-in data, accepted terms, connections, directory:** Wivo Network. Controller: Wivo.
- **(proposed) Order summary:** Wivo Network. Date (day only), clinic, work type, quantity, confirmed price, status, 1–5 scores. Controller: Wivo. **Never a patient reference, order reference, teeth, notes, messages, comments, files or file names.**
- **Orders, patient references, teeth, notes, prices, messages, notices, ratings with comments, invoices:** the clinic's database. Controller: the clinic.
- **Files and file names:** the clinic's own storage. Controller: the clinic.
- **E-mails about your orders:** sent by the clinic, through its own e-mail providers. Controller: the clinic.
- **Security logs of Wivo Network (sign-ins, IP address):** Wivo's hosting provider. Controller: Wivo.

## 2. What we hold about you, and why

**Your account**

- Sign-in e-mail, password (stored only as a hash) and your second-factor setup. To let you sign in securely.
- Name, kind of account (person or company), role, company name, country and city. To show the clinics you connect to who you are.
- Whether clinics may e-mail you about your orders, and your billing e-mail if you give one. So clinics can send notices and invoices to the right address.
- The language you chose for Wivo Network. So the app, and the clinics' e-mails to you, are in that language.
- The version of these terms you accepted and when. To show that you accepted them.
- Technical data kept by our hosting provider: sign-in times, sessions, IP address and browser. To keep the service secure and find misuse.

**Your connections**

- Which clinics you asked to connect to, whether the connection is waiting, confirmed or ended, and when. To let you order from those clinics.
- **An ended connection is kept, marked ended, not deleted.** (proposed) It lets you keep reading your past orders at that clinic, read only, and download them (section 4).

**Your order summary (proposed)**

- **What it holds:** for each order you send through a clinic that has turned summaries on, the clinic's Wivo sends Wivo Network a short signed summary: the date (day only), the clinic, the work type, the quantity, the confirmed price, the status, and the 1–5 scores you and the clinic gave each other.
- **What it never holds:** a patient reference, the order reference, teeth, notes, messages, rating comments, files or file names.
- **Why:** so that you have a lasting record of your work, also after a partnership ends.
- **Who sees it:** only you. The clinic can see and withdraw only what it sent.

**The directory**

- The name, country and city of clinics that take orders, and their address in Wivo. This is clinic data; it may include a person's name if the clinic is a sole trader.

We do not hold orders, files, file names, messages, rating comments or patient data in Wivo Network. (proposed) Prices and scores appear in Wivo Network only as part of the order summary above.

## 3. Legal bases

- **Contract** (GDPR art. 6(1)(b)): your account, connections and passing your profile to the clinics you choose, so that we can provide Wivo Network as agreed in the Terms of Use.
- **Legitimate interest** (art. 6(1)(f)): security logs and preventing misuse.
- **Legal obligation** (art. 6(1)(c)): where the law requires us to keep or hand over data.
- **Consent** (art. 6(1)(a)): e-mail notices from clinics, which you can switch off in your profile at any time.
- (proposed) **The order summary:** contract (the history is part of Wivo Network) for your side, and the clinic's agreement in the Connection Terms for its side. [LAWYER] Contract, legitimate interest or consent? Must you be able to switch it off? Is a confirmed price the clinic's trade secret?

## 4. What a clinic receives when you connect

When you open a clinic in Wivo Network, your browser gets a signed pass from us that lasts 5 minutes and works only for that clinic. It carries your name, kind of account, role, company, country, sign-in e-mail, your e-mail choice, your billing e-mail if you gave one, and your language. Not your city.

The clinic keeps this in its own database, adds you to its client list when it accepts you, and keeps your orders, files, messages, notices and ratings there. From then on **the clinic is responsible for that data**, under its own privacy notice. Ask the clinic about it directly.

- **When the connection ends:** the clinic keeps your orders as its records, for as long as the law requires (Connection Terms 6).
- (proposed) **Reading after the end:** you keep read-only access to your own past orders, files, messages and invoices there, unless the clinic turns this off.
- (proposed) **Download my orders:** you can download them at any time, as a PDF and your files. The copy goes straight from the clinic to your device, not through Wivo.

## 5. Patient data in orders

- An order has a field for your own patient reference only, never a name, personal code, birth date or contact details.
- Scans, photos, X-rays and other files may be health data (GDPR art. 9). They go from your browser straight to the clinic's database. Wivo Network does not store them.
- Before upload, Wivo removes hidden information from photos (location, camera, dates) and names written inside 3D scan files.
- **X-ray (DICOM) files:**
  - **Today:** they are not changed, and they can contain the patient's name.
  - (proposed) The patient's name, ID and birth date, and the names of the institution and doctors, are removed from them before upload. [LAWYER] MDR record-keeping.
- **File names:**
  - **Today:** a file keeps the name it had on your device.
  - (proposed) It is named after the order reference, and its original name never leaves your device.
- You and the clinic are each responsible for having a lawful basis for patient data, and for informing the patient.

## 6. Who else processes the data

- **Supabase** (database, sign-in and server functions for Wivo Network), hosted in the EU (Frankfurt, Germany).
- **Cloudflare** (delivers the Wivo Network web pages). It sees the requests your browser makes for the pages, including your IP address.
- **Supabase's e-mail service**, which sends the e-mail that confirms your address.
- **Each clinic you connect to**, which receives your profile (section 4).

E-mail notices and invoices about your orders are sent by the clinic, with its own e-mail providers.

## 7. Transfers outside the EU

We keep Wivo Network's data in the EU. Some of our providers are companies based in the United States. Where a provider may access data from outside the EU, the transfer is protected by the EU–US Data Privacy Framework where the provider is certified under it, and otherwise the European Commission's Standard Contractual Clauses.

## 8. How long we keep it

- Your account, profile and connections: while you have an account. When your account is deleted, they are deleted with it. An ended connection stays, marked ended, until then.
- (proposed) Your order summary: while you have an account; deleted with it. A record a clinic withdraws is deleted at once. [LAWYER] What happens to the summary when a clinic leaves Wivo Network: keep it as your history, or delete it?
- Your accepted terms version: while you have an account, then 3 years for evidence.
- Security and sign-in logs at our hosting provider: as long as the provider's plan keeps them, currently 7 days.
- What a clinic received from you stays with that clinic under its own rules, also after your account or the connection ends.

## 9. Your rights

You can ask us to:

- tell you what data we hold about you and give you a copy;
- correct it (most of it you can change yourself in your profile);
- delete your account and its data;
- restrict or object to processing based on legitimate interest;
- give you your data in a machine-readable form.

You can withdraw consent for e-mail notices at any time in your profile.

Write to [CONTACT EMAIL]. We answer within one month. For orders, files and messages, ask the clinic you sent them to: it is the controller of that data. Wivo cannot answer for them, because Wivo does not hold them. (proposed) "Download my orders" gives you a copy of your own orders at a clinic at any time.

You may also complain to the Estonian Data Protection Inspectorate (Andmekaitse Inspektsioon, www.aki.ee) or to the data protection authority of your own country, for example the Latvian Data State Inspectorate (Datu valsts inspekcija, www.dvi.gov.lv).

## 10. Security

Every sign-in needs a second factor. A user sees only their own account. A clinic's pass lasts 5 minutes. A file link lasts 60 seconds. The clinic's session for you ends after the time the clinic set (8 hours unless the clinic changed it) or when the tab is closed. Clinics store your sessions only as a one-way hash.

## 11. Changes

We may update this notice. We tell you about important changes in Wivo Network before they take effect.

## 12. Contact

Treial OÜ, Laada tn 8-1, 44310 Rakvere, Estonia, [CONTACT EMAIL].
