# Wivo Network v2: what it has today, and what the boards show

References: `docs/design/2026-look/network-v2/` (01 My orders, 02 New order, 03 Labs and clinics,
04 the phone in six screens, 05 desktop look, 06 phone look).

Part 1 (2026-12-16) is the new look: every existing screen in Wivo Glass, and the board features
that need no database or server change. Nothing here changes SQL, an Edge Function or the order
format.

## 1. What the app had before part 1

One app (`src/renderer/src/mobile/network/`), served at app.wivodent.com and at `/network` in the
clinic's phone app. A computer got the same phone screens, wider; only the open order had a desktop
layout (the conversation beside it, from 1024 px).

| Screen | Actions | Phone | Desktop |
| --- | --- | --- | --- |
| Sign in / sign up | e-mail and password, accept the terms, language | one column | the same column |
| Second factor | enrol with a QR code, enter the code, sign out | one column | the same |
| Profile form | person or company, role, name, company, country, city, e-mail notices, invoice address | one column | the same |
| Terms gate, Terms, Privacy | accept, read, language | one column | the same |
| My orders | search, Open / Done, open an order, New order, notices bell | list, bottom tabs, round "+" | the same list and bottom tabs |
| Clinics | connected and waiting clinics with their open-order count, Find a clinic | list | the same |
| Find a clinic | search the directory, ask to connect | own screen | the same |
| Invite link | see the clinic, ask to connect | own screen | the same |
| A clinic | New order, its orders, waiting / ended states, End connection (in "⋯", asked first) | own screen | the same |
| Choose a clinic | only with several connected clinics | own screen | the same |
| New order | 1: reference and date; 2: teeth and work (case chart, or catalogue tiles and the tooth picker), custom request; 3: files, shade, notes, summary, Send. Discard asked first | three steps, Back / Next pinned | the same three steps in a narrow column |
| Order | status bar (5 steps, 6 when wide), items and tooth chart, notes, price with Approve / Decline, Received or Problem with delivery, Fitted or Needs adjustment, rating, files, Order again | one column, Messages as a button | two columns: order, conversation |
| Conversation | messages, files, Approve / Request changes on a review, the order's events | full screen | beside the order |
| Messages tab | one row per order that has messages or unread notices | list | the same list |
| Notices | bell: list, open one, mark all read | sheet under the bell | the same |
| Profile tab | edit the profile, install the app, sign out, Terms and Privacy | list | the same |

## 2. The boards, feature by feature

- **exists**: the app already did it; part 1 restyles it.
- **UI only**: no database or server change; built in part 1.
- **needs SQL**: needs a column, a table, an RPC or a change to what a clinic answers; left out.

### Frame

| Board feature | Status | Note |
| --- | --- | --- |
| Desktop sidebar with groups Orders / Network / Account | UI only | built |
| Language switch and the account at the bottom of the sidebar | UI only | built; the switch existed in the top bar |
| Count of open orders on "My orders", count on "Drafts" | UI only | built |
| Search in the top bar (order, your reference, lab) | UI only | built; the search itself existed |
| "+ New order" and the bell in the top bar | exists | |
| Phone: frosted tab bar, Orders / Labs / + / Messages / Profile | UI only | built |
| Unread count on Messages | exists | |
| Glass light (slow device) and Reduce transparency | UI only | built, as in the clinic app |

### 01, 05 My orders

| Board feature | Status | Note |
| --- | --- | --- |
| Orders from every lab in one list, search | exists | |
| Open / Done with counts | exists | |
| All | UI only | built (desktop) |
| Drafts as a list and a tab | UI only | built, **kept on this device only** (localStorage, without the chosen files) |
| Drafts that follow you to another device | needs SQL | |
| Order numbers ("ORD-1187") | needs SQL | a clinic's order has no number a client may see; the client's own reference is the title |
| Each order's own status line | UI only | built from what the list already says: status, price state, the date asked for |
| "Arrives tomorrow", "Ready from 19 Dec" | needs SQL | the lab keeps no promised or shipping date for the client; the line says "Due 19 Dec" (the date the client asked for) |
| List, order and conversation side by side | UI only | built, from 1024 px; status and messages in a third column from 1280 px |
| "To Dentiks · your reference P-0142 · no patient name sent" | UI only | built |
| Items with work, teeth, shade, material, price | exists | prices only where the clinic shows them |
| "Your price, −10 %" (the client's discount) and "+ VAT" | needs SQL | the clinic does not tell the client its discount or its VAT |
| Total | exists | the order's price and its state |
| Tooth chart of the order | exists | the real chart (CaseChart), read only; orders of version 1 and 2 have no chart, as before |
| Files, open a file | exists | |
| Add file from the order | UI only | built: the files go as a message, as they already did from the conversation |
| Order again | exists | |
| PDF of the order | UI only | built with the browser's own Print (Save as PDF) |
| Status timeline, vertical, with dates | UI only | built from the dates the app already has |
| "You see the order's progress, not the lab's internal steps or people" | UI only | built |
| A line under a step ("Milling", "Glazing tomorrow") | needs SQL | and it would show the lab's internal steps, which the client never sees today |
| Messages beside the order | exists | |

### 02 New order

| Board feature | Status | Note |
| --- | --- | --- |
| Three steps with a stepper: Lab, Teeth and work, Files and send | UI only | built; the steps existed |
| "Your order" panel: lab with Change, reference, items, price, what is still missing | UI only | built |
| Privacy line where the order is sent | UI only | built: in the panel, on the send step, on the order and on Order again |
| Save draft | UI only | built, on this device only; files are chosen again |
| Work type tiles with prices | exists | |
| Material and option chips | exists | from the clinic's catalogue |
| Shade chips (0M1 … D4) | UI only | built, with a field for any other shade |
| Tooth chart | exists | our own chart, with our tooth numbers |
| Phone: Upper / Lower toggle over the chart | UI only | built for the case chart |
| Marking missing teeth that are stored with the order | needs SQL | the order format carries no missing teeth |
| Choosing the lab's promised date from its lead time | needs SQL | a clinic publishes no lead times |
| Files with upload progress before sending | UI only | files upload after the order exists, as before; progress is not shown (not built: it needs no SQL, but changes `clinicApi`) |

### 03 Labs and clinics

| Board feature | Status | Note |
| --- | --- | --- |
| Connected and waiting labs | exists | |
| Find a lab in the directory, ask to connect | exists | now on the same screen as the connected ones |
| Grid with a profile panel beside it | UI only | built |
| Filter: country, Connected only | UI only | built |
| Filter: work type, "Ready in 5 days" | needs SQL | the directory has name, country and city only |
| Work tags on a lab that is not connected yet | needs SQL | its catalogue opens only to connected clients |
| "Prices for you" on the profile panel | UI only | built for connected labs, from the catalogue the clinic already answers with |
| Ratings, average days, on-time %, "on Wivo since" | needs SQL | |
| Send an order from the profile | exists | |
| Message a lab without an order | needs SQL | every conversation belongs to an order |
| Saved cases | needs SQL | a sidebar entry on the boards; left out until there is somewhere to keep them |

### Account

| Board feature | Status | Note |
| --- | --- | --- |
| Profile, edit profile, install the app, sign out | exists | |
| Invoices | needs SQL | a clinic's invoices are not served to Network clients; the sidebar entry is left out |

### 04, 06 the phone

| Board feature | Status | Note |
| --- | --- | --- |
| 1 Orders: search, pills Open / Done / Drafts, cards with a status line | UI only | built |
| 2 An order: timeline, items, files, Order again and Messages | exists | restyled, timeline vertical |
| 3 New order: lab chip, Upper / Lower, chips, total and Next | UI only | built |
| 4 Messages with one lab about one order | exists | restyled |
| 5 Labs | exists | restyled |
| 6 The receiving clinic's side of the order | exists, in the clinic's app | it is the clinic's phone app (Orders), which got Wivo Glass in the phone's own 2.6.1 work; not part of the Network app and not changed here. Parts of the board that the clinic's screen does not have (a promised date to answer with) need SQL |

## 3. Left out because it needs SQL (or a server change)

1. Saved cases.
2. Invoices for the client.
3. Order numbers a client can see.
4. A promised or expected date from the lab ("Ready from", "Arrives tomorrow"), and lead times.
5. A line under a status step from the lab's work.
6. The client's discount and VAT on an order.
7. A lab's rating, average days, on-time share and "on Wivo since".
8. Work types and lead-time filters in the directory, and work tags on labs not yet connected.
9. Messaging a lab without an order.
10. Missing teeth stored with an order.
11. Drafts that follow the account to another device.
