# 2.4.1 for Dentiks: Settings → Devices (database)

For Kevin. **2.4.1 is a working number:** Settings → Devices is step 1 of
docs/PLAN-SELF-SERVE-ONBOARDING.md §13, slotted among block C's 2.4.x steps.
If it ships under another number, rename this file and `release-notes/2.4.1/`
to match (`version` in package.json), and fold the section below into that
release's own RELEASE file. No version bump has been made.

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

## Edge Functions

None changed.

## The phone

As in 2.4.0: Dentiks's phone app (Cloudflare `wivo-dentiks`) builds the
`riga` branch. It gets 2.4.1 when `riga` is moved to the commit the 2.4.1
installer is built from (`npm run release -- --clinic dentiks` prints the
command). Phones report themselves from then on.

## What Gary sees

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
- What's new: `release-notes/2.4.1/` (en, et, ru).
