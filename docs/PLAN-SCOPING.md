# Per-person lists, scoped on the server (plan only)

Kevin's decision 6, 2026-12-01. No code yet.

## Where we are

The 2026-12-01 audit looked at every list shown for one patient, client,
employee or Network account. The privacy export bug and the name matches
are fixed: commits b5f218b and c164254, and sql/166.

| Scoped on the server today | How |
|---|---|
| Network client, Network account | session or `auth.uid()`, in SECURITY DEFINER functions |
| Payroll, pay lines, pay settings | `profile_id = auth.uid() or can_manage_payroll()` |
| One file, one thread, one partner job | `can_read_own_job`, `may_read_job_files`, `partner_sees` |
| The patient's access copy (export) | `.eq('patient_id', …)` per query, then filtered again by id |

| Fetched for the whole clinic, then filtered by id on screen | Hook |
|---|---|
| Patient card: jobs, mouth map, history, notes, files | `useJobs` (all jobs) → `jobsForPatient` |
| Patient card: visits | `useVisits` (all visits) |
| Patient card: invoices, payments, money | `useInvoices`, `usePayments` (whole tables) |
| Patient card: hand-marked teeth | `usePatientTeeth` (whole table) |
| Client page: jobs, invoices, statements | the same, by `customer_id` |
| Network orders (clinic side): one client's orders | `client_order` (all, limit 500), by `client_id` |

For the second table, RLS keeps every row to the clinic and to the
permission (`jobs.read`, `visits.read`, `payments.read`). It does not keep
it to the person: anyone who may read jobs reads all of the clinic's jobs.
That is the access model today. A per-person screen showing the wrong rows
is a screen bug, not a database leak, and the id-only rules (and their
tests) now guard that.

## What to build, in order

1. **Patient RPCs for the card and the copy.** These are read-only and
   `stable`. Each one checks `clinic_id = my_org_id()` and the permission,
   and filters by the patient's id inside the function:
   - `patient_jobs(p_patient)`, with the same columns as the jobs the card
     shows;
   - `patient_visits(p_patient)`;
   - `patient_money(p_patient)`: that patient's invoices with their lines
     and payments, and the payments on their jobs; `payments.read` only;
   - `patient_teeth_of(p_patient)`.

   The card and "Export for the patient" use these instead of the whole
   tables. The copy then no longer depends on a screen filter at all. Each
   gets a PGlite test with two patients of the same name and a second
   clinic.
2. **Client RPCs, the same way:** `client_jobs(p_customer)` and
   `client_money(p_customer)`, for the client page, statements and invoice
   candidates.
3. **Clinic-side Network orders:** `client_orders_of(p_client)` for one
   client's page, instead of the 500 latest orders.
4. **Keep the whole-table hooks where a screen really shows the whole
   clinic:** the board, the calendar, the dashboard, payroll for a payroll
   manager. They stay as they are.
5. **Only if Kevin wants it, a model change:** row-level limits per
   person, for example a technician who sees only the jobs they are on.
   That is new RLS on `jobs`, `visits` and so on, not a refactor. It needs
   its own plan and a test matrix per role.

## Rules each step keeps

- Every new function ends with `select public.lock_anon_functions();`, is
  `stable` if it only reads, and allows the `x-wivo-version` header path
  as today.
- Ids only, never names. The tests fail on a same-named second patient or
  client.
- One migration per step, applied by Kevin on the test copy first, with a
  read-only check in `sql/maintenance/`.
- The old whole-table path stays until the RPC is on every clinic's
  database, behind the same "not installed yet" fallback the app uses for
  other new functions.
