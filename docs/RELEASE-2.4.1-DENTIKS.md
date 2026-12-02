# 2.4.1 for Dentiks: Settings → Devices (database) and choosing teeth (app)

For Kevin. 2.4.1 is a hotfix release from the branch `hotfix-2.4.1`, cut from
`testing` at 425abc2 (Kevin, 2026-12-02). It carries two things:

1. **Settings → Devices** (step 1 of docs/PLAN-SELF-SERVE-ONBOARDING.md §13),
   with migration 169.
2. **Choosing teeth on the mouth map** (app only, no database): a click adds
   a tooth instead of replacing the selection. A clinic owner did not know
   Ctrl-click, and picking a second tooth dropped the first.

package.json is 2.4.1.

Dentiks runs 2.4.0 with schema `168_dentiks_schema_align.sql`. This release
adds **one migration, 169**, and no Edge Function. Everything goes on the test
copy first (docs/RELEASE.md §5).

## Migration

Run the file on its own in the SQL Editor. Then `notify pgrst, 'reload schema';`
as a separate query, then the read-only check (every row ok = true). At the end,
`sql/checks/schema_check.sql` and `sql/checks/trigger_check.sql`.

| # | File | What | Read-only check |
|---|---|---|---|
| 169 | `sql/169_app_devices.sql` | Settings → Devices: `app_device_seen`, `report_device_seen`, `set_device_name`, `remove_device`; `report_device_seen` added to `app_version_exempt()` | `sql/maintenance/check-app-devices.sql` (new) |

**What 169 does, in short:**
- One row per installation of the clinic (a random id made by the app, desktop
  or phone, version, build, update source for a desktop, platform, an optional
  name the owner gives it, first and last seen). **No personal data:** no user,
  no IP address, no host name, no browser string.
- Only the owner and admins read it, with the second factor. Nobody writes the
  table directly; the app reports through `report_device_seen`, which writes at
  most once an hour per device unless something it reports changed.
- Rows not seen for 365 days go when a device of the same clinic reports; at
  most 500 devices per clinic.
- **An old build still reports:** `report_device_seen` joins
  `save_push_subscription` in `app_version_exempt()` (sql/104), so a machine
  below the minimum version shows on the list instead of being refused. This
  replaces 104's `app_version_exempt()`; nothing else of 104 changes.
- Naming and removing a device leave an entry in the clinic's audit log
  (`edit` / `delete` on `device:<id>`), without the name.
- It stays in Dentiks's own project. Wivo cannot read it.

**Order with the app:** 169 can go before or after the desktops update. A
desktop with 2.4.1 on a database without 169 reports nothing and shows
Settings → Devices as "not available yet"; a database with 169 and older
desktops simply lists nobody until they update.

## Choosing teeth (app only)

No migration and no Edge Function: the desktop installer and the phone app
(through `riga`, below) carry it. The same on the desktop's Add Job, the
phone's new job and the Network order form (app.wivodent.com and Dentiks's
/network), because all three use one case editor.

- **A plain click or tap adds a tooth** to the selection, or takes it off when
  it is already selected. Clicking another tooth never drops the selection.
  Ctrl / Cmd-click does the same; Shift-click and dragging still add a range.
- **A selection bar above the map:** "Selected: 16, 14 · Clear" (teeth in chart
  order, runs as "13–11"). It always takes the same room, so the map does not
  move when the first tooth is picked. The toolbar's own Clear is gone (the
  bar has it).
- **Made from the selection, it empties:** the panel's buttons, the tooth
  menu, quick jobs, Copy from…, Missing.
- **The tooth menu** (right-click, long press) adds *Add to selection* (a tooth
  not selected yet), *Select from here to…* (the next click adds every tooth
  between, along the jaw, across the midline; the start tooth pulses until
  then; the bar says what it waits for, with Cancel) and *Select whole arch*
  (the jaw's teeth the chart shows, added). First on a tooth without an item;
  on a tooth in an item, after that item's own actions.
- **A bridge from its end teeth:** 14 and 16 selected, Bridge: 14–16 with 15
  the pontic. A tooth inside a bridge that was not selected is now a pontic
  (before: only a tooth marked Missing was). 15 marked Missing works as before.
  An implant bridge is unchanged.
- The help under the map, the start card's tips and the Network form's help
  say so (en, et, ru; lv for the Network form).

**What to check on the test copy:** Add Job: click 14, then 16: both stay
selected and the bar says "Selected: 16, 14". Choose Bridge: one bridge 16–14
with 15 the pontic, the bar empty again. Right-click 13 → *Select from here
to…*, click 23: 13–23 selected. The same on app.wivodent.com's New order.

## Edge Functions

None changed.

## The phone

As in 2.4.0: Dentiks's phone app (Cloudflare `wivo-dentiks`) builds the
`riga` branch. It gets 2.4.1 when `riga` is moved to the commit the 2.4.1
installer is built from (`npm run release -- --clinic dentiks` prints the
command). Phones report themselves from then on.

## What Gary sees

- **Choosing teeth:** in Add Job and in a Network order a click adds a tooth
  (a second click takes it off); no Ctrl. The bar above the map shows what is
  chosen, with Clear. Right-click a tooth for *Select from here to…* and
  *Select whole arch*. Choose 14 and 16 and Bridge: 15 is the pontic.
- **Settings → Devices**, on the Settings home page under *App & data*, and in
  the phone app's Settings. Gary (owner) and Dentiks's admins only; technicians
  and other staff see nothing.
- The list fills as people sign in: each computer after its next sign-in (and
  every 6 hours while it runs), each phone when it is opened. "This device"
  marks the one he is using.
- A summary line: how many computers and phones, and how many are not on the
  newest version (in amber). Each computer shows where it takes its updates
  from (today `github.com/Wivodent/wivo-dentiks-releases`).
- He can name a computer ("Reception PC") and remove one he no longer uses
  (it comes back if Wivo runs on it again).
- **Why it is there (for Gary, in one line):** when Dentiks moves to Wivo's
  shared update channel, this list shows which machines have moved and which
  are still on the old one. Ask him to read it out to you at each step (plan
  §5.6, M2–M5).

## Then

- `npm run release -- --clinic dentiks` should report schema
  `169_app_devices.sql` and the new migration 169.
- `release:sign` asks to confirm it is applied.
- What's new: `release-notes/2.4.1/` (en, et, ru): Devices and choosing teeth.
