# Locations: one organisation with many clinics (a 70-clinic chain)

**Status: plan only (Kevin, 2026-12-02). No code, no migration.** The open
questions are in §12.

**The customer:** a chain of 70 clinics that is **one company**, so one
controller of the patient data. A group of separate companies is not this
plan: each company is its own customer, with its own project and licence,
working together through partnerships (docs/PLAN-SELF-SERVE-ONBOARDING.md
§12.2).

**Read with:** docs/PLAN-SELF-SERVE-ONBOARDING.md §12 (the recommendation
this plan builds on: one project, one organisation, one licence per legal
entity), docs/PERMISSIONS.md, docs/ARCHITECTURE-INSTANCES.md §7,
docs/MODULES-AND-RATINGS.md, docs/PLAN-STATS.md.

---

## In short

1. **One Supabase project, one organisation (`clinics` row), many
   locations** inside it. A location is a place where work is done: a
   clinic, a lab, or a head office.
2. **Patients are shared** across the company's locations: one record per
   person, wherever they are treated. Who may see which patients is the
   company's choice, set with location-scoped permissions (§5).
3. **What happens at a place carries its location:**
   - visits and booking requests;
   - jobs (where the patient is, and where the work is made);
   - stock and its movements;
   - invoices and their number series;
   - treatment plans;
   - work hours;
   - devices;
   - chat channels.
4. **Permissions gain a location.** A grant is for one location or for all of
   them. RLS checks the row's location against the caller's locations for
   that permission. "All locations" is the head office's (§5).
5. **Head office reporting:** statistics and finance per location and across
   them, for people with `stats.read` at all locations, through audited
   exports (§7).
6. **One licence, one slug, one subscription** (self-serve §12.3):
   - `seats` counts people across all locations;
   - `locations` counts the locations;
   - adding a location is the owner's in-app action, with a fresh code
     (§8).
7. **Nothing changes for a clinic with one location.**
   - Every organisation gets one default location in the first migration,
     and every row is filled with it.
   - The switcher and the location columns stay hidden while there is only
     one location.
   - Old builds keep working: a row saved without a location gets the
     organisation's default (§9).
8. **Built in nine steps**, the permission change last but one, with its own
   security review (§10).

---

## 1. What exists today

- **The tenant is the organisation:** a `clinics` row (sql/070). Older tables
  carry `clinic_id` (`my_clinic_id()`, sql/016), newer ones `org_id`
  (`my_org_id()`). They are the same value.
- **A person belongs to exactly one organisation** (`profiles.clinic_id`).
- **There is no location inside an organisation.**
  - `stock_item.location_org` (sql/093) is another organisation, for a
    partner's consignment shelf, not a site of the same company.
  - `visits` have no room or chair.
  - `clinic_settings` is one row per organisation.
- **Permissions** are `worker_permissions(profile_id, clinic_id, permission,
  granted)`, unique on `(profile_id, permission)` (sql/017, 163). They are
  checked by `has_perm()` and `has_perm_or_admin()`. Owners and organisation
  admins see everything.
- **Statistics** are per organisation (`stats.read`, docs/PLAN-STATS.md).
- **Invoices** are numbered per organisation (`invoice_counters`,
  `next_invoice_number()`, `take_invoice_number`, sql/149).
- **The licence** has `seats` (advisory) and, planned, `locations` (self-serve
  §4.1).

---

## 2. The rules this plan keeps

- **"Wivo never sees your data":** the chain's project is in the chain's own
  Supabase account, as for any clinic.
- **"No personal data crosses borders between clinics"** (the lawyer,
  2026-11-02; sql/092) is about **separate controllers**. Between the
  locations of one company it is the company's choice, set with
  permissions. **To confirm with the lawyer** before a chain is sold
  (self-serve §17), with:
  - whether any country (Italy first) requires separation between a
    company's sites;
  - whether health data may be seen across sites by default.
- **The partner rules are unchanged:** a partner lab outside the company
  never learns who the patient is.
- **Every new table** gets `org_id`, RLS, the second factor and a leak test.
  Migrations are ASCII and numbered when they are built.
- **Wivo is not a medical device:** reports count work, time and money; they
  never compare treatments or rank doctors by clinical outcome.

---

## 3. Data model

### 3.1 `locations` (L1)

| Column | Type | Meaning |
|---|---|---|
| `id` | uuid pk | |
| `org_id` | uuid → `clinics(id)` on delete cascade | |
| `name` | text | "Milano Centro" |
| `code` | text, unique per org | Short, stable: `MIL1`. On job codes and invoice series if the company wants it |
| `kind` | text | `clinic`, `lab`, `office` |
| `address`, `city`, `country`, `phone`, `email` | text | For documents, the booking page and delivery |
| `timezone` | text | `Europe/Rome`. Visits and deadlines are shown in the location's time |
| `is_default` | bool | Exactly one per org (a partial unique index). The location old builds and one-location clinics use |
| `active` | bool | An inactive location takes no new work; its history stays |
| `created_at`, `updated_at`, `archived_at` | | |

- **Read:** every member of the organisation, so names show everywhere.
- **Write:** owners and organisation admins, through `add_location()` /
  `update_location()`. Adding one needs a fresh code (§8).

### 3.2 Who works where: `profile_locations` (L1)

| Column | Type | Meaning |
|---|---|---|
| `profile_id`, `org_id`, `location_id` | | |
| `is_home` | bool | One home location per person: the default when they open the app |

This is a person's list of places, used for the switcher, the calendar's
columns and work hours. **It grants nothing:** permissions do (§5).

### 3.3 The location on existing tables

A nullable `location_id uuid references locations(id)` column. A trigger
fills it with the organisation's default when it is left empty (§9). An
index on `(org_id, location_id, <the table's usual date>)` comes with each.

| Table | Meaning of its location | Step |
|---|---|---|
| `visits`, `visit_requests` | Where the patient comes | L2 |
| `jobs` | **`location_id`:** where the patient is treated (the ordering clinic). **`production_location_id`:** where the work is made (a central lab of the chain); null = the same, or a partner | L3 |
| `job_stage`, `job_stage_person` | – (they follow the job) | – |
| `stock_item` | Where the item physically is, inside the company (`location_org` stays for partners' consignment) | L4 |
| `stock_movement` | Where it happened; a new kind `transfer` with `to_location_id` | L4 |
| `inventory_count`, `inventory_schedule`, `stock_threshold` | Per location | L4 |
| `invoices` | Which location issued it, and so its number series | L5 |
| `invoice_counters` | Keyed by `(org, location, year)` when the company uses series per location | L5 |
| `payment_plans` | The issuing location | L5 |
| `work_hours` | Where the hours were worked | L6 |
| `worker_permissions` | The location a grant is for; null = all locations (§5) | L6 |
| `treatment_plans` (docs/PLAN-TREATMENT-PLAN.md) | Where the plan was made and the visits booked | with the plan, or L2 |
| `app_device_seen` | Where a device is used (set on the device) | L8 |
| `channels` | A chat channel may belong to a location | L8 |
| `audit_log` | `detail.location` for location-scoped actions (no column) | L6 |

**Not given a location:**
- **`patients`** (shared, §4);
- **`customers`** (a lab's clients are the company's);
- **`partnership` and `job_share`** (the company partners as one);
- **payroll** (`worker_rates`, `worker_payouts`; per person, with the
  location as a cost centre on the lines in reports);
- **`clinic_settings`** (§3.4).

### 3.4 Settings per location: `location_settings` (L9)

One row per location: jsonb **overrides** of the organisation's
`clinic_settings`, only for the keys that differ by place.

| Key | Why per location |
|---|---|
| `broneering` | Opening hours, closed days, chairs (`kohti`), slot length |
| `calendar` | Visit length defaults, the day view's hours |
| `visit_types` | A lab or office has none |
| `public_services` | **Price overrides** only (`id → prices`): a Rome price may differ from Milan's. The list itself stays the organisation's |
| `email` | A sender name per clinic |
| `pricing.planDeposit` and the other plan keys | If the company wants them to differ |

**Reading a setting:** the location's override, else the organisation's
value. This is one function, `settingFor(key, location)`, in the app and in
SQL, with tests.

---

## 4. Shared patients

- **One `patients` row per person** for the whole company. A patient seen in
  Milan and later in Rome is the same record, with all their visits, jobs,
  plans and files.
- **Where a patient is known** is derived, never stored: the locations of
  their visits, jobs and plans. The patient card shows them as chips.
  Optionally there is a "registered at" location (`patients.home_location_id`)
  for reports and default visibility (Q3).
- **Finding duplicates** when a patient is added: the same personal code, or
  the same name and birth date, at any location, shows "This patient is
  already registered at Milano Centro". The record is opened, not copied.
  Who may open it depends on §5.
- **Visibility,** chosen by the company (Q2):
  - **(a) Shared** (recommended default for one company): anyone with
    `patients.read` at a location sees every patient of the company. This is
    what a patient expects when they move between sites.
  - **(b) Scoped:** `patients.read` at Milan sees only patients known at
    Milan (a visit, job or plan there, or registered there). Seeing a patient
    from elsewhere needs "all locations", or the patient's first visit being
    booked at your location (which makes them known there).

    This needs RLS on `patients` through a `patient_locations` view, and it
    costs a join on every patient read (§11).
- **The access copy** (GDPR Art. 15) covers **all locations**, since there is
  one controller. Each record is marked with its location.
- **Deleting a patient** is a company-wide action, for `patients.write` at
  all locations or for an organisation admin.

---

## 5. Permissions per location

### 5.1 The model

- `worker_permissions` gains `location_id uuid null`. **Null = all
  locations.** The unique key becomes `(profile_id, permission,
  coalesce(location_id, '00000000-…'))`.
- **Every existing grant becomes an "all locations" grant** (null), so nobody
  loses or gains anything when L6 runs.
- **New checks:**
  - `has_perm_at(perm, location)`: an owner, or a grant for that location or
    for all locations;
  - `my_locations(perm) returns uuid[]`: the locations where the caller has
    `perm`, or every location of the org for an "all locations" grant.

  Both are `stable`, security definer. The second is called once per
  statement.
- **RLS on located tables:**
  `org_id = my_org_id() and (location_id = any(my_locations('visits.read')) or …)`.
  A row with a null location counts as the default location.
- **`has_perm(perm)` keeps its meaning,** "has it anywhere". This matters for
  menus and for old builds, which don't know locations.

### 5.2 Roles a chain needs

| Role | Grants |
|---|---|
| **Owner** | Everything (as today) |
| **Head office admin** | Organisation admin (`is_org_admin()`): every location, team, settings |
| **Regional manager** | The admin-like grants (`payments.*`, `stats.read`, `visits.*`, `jobs.read`) at a **set** of locations |
| **Location manager** | A new `locations.manage` at **one** location: manages that location's team (adds, removes and grants permissions **only at that location**), its hours, prices and devices. Can't grant "all locations" |
| **Doctor, assistant, secretary, technician** | Today's presets (shared/permissions.ts `ROLE_PRESETS`), granted **at their locations** |
| **Central lab technician** | `jobs.*` where `production_location_id` is their lab (§6.2) |

**Granting:** a location manager can grant only at their location and only
what they hold themselves. A test checks it can't escalate.

### 5.3 What "all locations" unlocks

- seeing and searching every location's calendar, jobs and stock;
- head office reports (§7);
- moving stock between locations;
- patients across locations in model (b).

---

## 6. The app

### 6.1 The location switcher

- **In the top bar:** the current location's name, and a list of the
  person's locations (`profile_locations`) plus **"All my locations"** when
  they have more than one. It is remembered per device, as the language is.
- **New records** (a visit, a job, a stock movement, an invoice) take the
  current location. In "All my locations" the form asks where.
- **Lists and the calendar** filter by the current location. "All my
  locations" shows a location column and a filter.
- **The phone app** does the same, with the switcher in the menu.
- **Hidden** while the organisation has one location: nothing new to learn
  for today's clinics.

### 6.2 A central lab inside the chain

70 clinics often send their lab work to one or two of their own labs.
- **A job is ordered at the clinic** (`location_id`) and **made at the lab**
  (`production_location_id`).
- The lab's board shows the jobs it makes, from every clinic.
- The clinic's list shows the jobs ordered there.
- **This is inside one company,** so there is no partner masking: the lab's
  technicians see the patient's name as a technician does today
  (PERMISSIONS.md, "Patient names on jobs"). Whether they should is the
  company's choice (Q4).
- **Delivery** carries the clinic's address from `locations`.

### 6.3 Booking and the public pages

- **One slug** (`<chain>.wivodent.com`, self-serve §12.3). The booking page
  asks for the location first, or takes it from the path:
  `<chain>.wivodent.com/book/mil1`.
- **Free slots** (`shared/portal/slots.ts`) are computed per location, from
  its `broneering` (§3.4).
- A per-location slug alias (`milano.<chain>…`) only if asked for (self-serve
  §12.3).

### 6.4 Invoices

- **The number series per location** when the company wants it. Italy allows
  separate numbering per site (*sezionali*), each with its own prefix. One
  series for the whole company stays the default.
- **The issuing location's** address and contacts print on the invoice. The
  company's legal details stay the organisation's.
- **A chain in several countries** is usually several legal entities, so
  several customers (self-serve §12.2), each with its country's invoice
  rules.

---

## 7. Head office reporting

- **Statistics** (docs/PLAN-STATS.md) gain a location dimension:
  - every panel can be filtered by location;
  - a **comparison view** shows each location's jobs, visits, revenue, open
    invoices, remakes, stock value and the time from order to fit,
    side by side;
  - for people with `stats.read` at more than one location.
- **Money:** revenue and open invoices per issuing location; payroll cost per
  location from `work_hours` (the cost centre); stock value per location.
- **Exports:** every CSV goes through `auditedCsvExport` with the location
  filter recorded (CLAUDE.md). Personal data only as today's exports allow.
- **No clinical rankings:** reports count work, time and money. They never
  rank doctors or treatments by clinical outcome (MDR, CLAUDE.md). Remake
  counts are shown as today (a process figure). A "per doctor" view is
  subject to the duty to inform staff (ROADMAP-2.5 ST1, P3).
- **Speed at 70 locations:** the reports read aggregate functions that
  group by location in the database, never all rows to the app. They use
  the indexes of §3.3. A year of a chain's data is tested with
  `scripts/seed-fake-clinic.mjs` scaled to 70 locations before release (§11).

---

## 8. Licence and billing (self-serve §12.3)

- **One licence per organisation:**
  - modules for the whole organisation;
  - `seats` counts people across all locations;
  - `locations` counts locations.

  Both are advisory, as `seats` is today. The app shows "71 of 70 locations"
  to the owner, and never blocks work.
- **Adding a location:** Settings → Locations → Add, by the owner or a head
  office admin, with a **fresh authenticator code**.
  - It needs no new project, no Wivo access and no new licence first.
  - The owner raises the locations quantity in Stripe (the app's Licence
    page, then Stripe's customer portal). The next licence carries the new
    count.
- **Billing:** one Stripe customer, one subscription:
  - module items with seat quantities;
  - a locations item;
  - Stripe Tax as for everyone.

  The price per location is Kevin's (Q6).
- **One slug, one connection.** The location is chosen in the app.
- **Provisioning:** as any clinic (self-serve §6). The first owner then adds
  the locations, or imports them from a CSV (name, code, address,
  timezone).

---

## 9. Moving today's clinics, and old builds

- **L1's migration** creates one default location per organisation, named
  after the organisation. It puts every member in it as their home location.
- **Each later migration** that adds `location_id` to a table:
  - fills it with the default location (in batches, for big tables);
  - adds a trigger that fills it on insert when it is left empty.

  So **an old build that knows nothing of locations keeps working,** and its
  rows land in the default location.
- **Old builds and RLS:**
  - until L6, RLS is unchanged;
  - from L6 on, an old build sees what the person's grants allow. Every
    existing grant is "all locations", so nothing changes for anyone until
    an admin narrows a grant.
  - **The minimum version** is raised before an admin can make the first
    location-scoped grant. The Team page refuses a location grant while any
    device in Settings → Devices runs an older build.
- **A one-location clinic** sees no switcher, no location columns and no new
  settings. Its data is the same.

---

## 10. Build order

Each step is its own release on the ladder. The migration numbers are the
next free ones when each is built. Every step has its RLS leak tests and the
read-only check for Kevin.

| # | What | Migr. | Test |
|---|---|---|---|
| L1 | `locations`, `profile_locations`, the default location per org; Settings → Locations (owner, admins; add with a fresh code); the switcher (hidden with one location) | yes | A fake chain of 3 locations; a one-location clinic sees nothing new |
| L2 | Visits, booking requests, the calendar and booking hours per location; free slots per location; treatment plans' location | yes | Book at Milan, see it only in Milan's calendar and in "All my locations" |
| L3 | Jobs: `location_id` and `production_location_id`; the central lab's board; delivery address | yes | A job ordered in Rome, made in the Milan lab |
| L4 | Stock per location; transfers; counts per location | yes | Move 5 implants from Milan to Rome; both counts right |
| L5 | Invoices per issuing location; series per location (optional); payment plans | yes | Two series, no gaps, numbers taken in one transaction |
| L6 | **Permissions per location:** `worker_permissions.location_id`, `has_perm_at`, `my_locations`, RLS on every located table, the location manager, grants that can't escalate, work hours per location. **Its own security review before release.** The minimum version raised first. | yes | A Milan secretary can't see Rome's calendar; a location manager can't grant "all locations"; old builds still work with "all locations" grants |
| L7 | Head office reporting: the location filter, the comparison view, aggregate functions | maybe (functions) | 70 fake locations, a year of data: each report under 2 s |
| L8 | The licence's `locations` shown and checked (advisory); add-location billing hand-off; devices and chat channels per location | no (licence), yes (columns) | "71 of 70" shows; nothing blocks |
| L9 | Settings per location (`location_settings`, `settingFor`); per-location prices; the booking page by location | yes | Rome's crown price differs from Milan's on the booking page and in treatment plans |

**Patients' scoped visibility** (§4, model (b)) is an option within L6, built
only if the first chain asks for it.

---

## 11. Risks

1. **RLS cost at scale.** `my_locations()` is called on every read of a
   located table.
   - It is `stable` and evaluated once per statement, with indexes on
     `(org_id, location_id)`.
   - It is measured with 70 locations, 1 500 people and a year of data
     before L6 is released.
   - The patient visibility of model (b) is the most expensive, which is
     one reason it is optional.
2. **Getting a grant wrong.** Narrowing a grant to a location is new, and a
   mistake shows a person too little, never too much: null stays "all", and
   a grant can only be narrowed on purpose. A location manager can't
   escalate (test).
3. **Old builds after L6.** The Team page blocks location grants while old
   builds run (§9).
4. **Big backfills.** A chain moving in with years of data: the backfill runs
   in batches inside `wivo-update`'s package, with a progress check, never
   one long lock.
5. **Supabase size.** A 70-clinic project needs a larger compute size than a
   single clinic. That is the chain's cost in its own account; the setup
   guide says which size to start with (Q7).

---

## 12. Open questions for Kevin

1. **The lawyer (before a chain is sold):**
   - that the 2 November rule does not apply between locations of one
     company;
   - whether Italy, or any country, requires separation between a company's
     sites;
   - whether health data may be seen across sites by default.
2. **Patient visibility:** shared across all locations by default (model
   (a), recommended), or scoped per location (model (b)) as an option for
   chains that ask?
3. **"Registered at" location** on patients (`home_location_id`): needed for
   reports, or derive everything from visits?
4. **A central lab inside the chain:** do its technicians see the patient's
   name as today, or should the chain be able to hide it (the partner
   masking, applied inside the company)?
5. **Invoice series per location:** offer it from L5, or wait for a chain
   that needs it (Italy's *sezionali*)?
6. **Price per location** in the subscription, and whether a head office
   (kind `office`) counts as a location.
7. **The Supabase size** to recommend for a 70-location chain, after the
   L7 measurement.
8. **Order against the ladder:** this is a 3.x feature (after the
   partnership), or earlier if a chain signs? Locations touch every
   table, so they should not overlap with the 2.6–2.9 partnership ground.
