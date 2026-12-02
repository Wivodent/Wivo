# 2.4.0 for Dentiks: database and Edge Functions

For Kevin. Dentiks runs 2.3.2, built from `fb16315` with schema
`156_step_rate_write.sql` (releases/dentiks/2.3.2/release.json). 2.4.0 needs
migrations 157 to 168 on Dentiks's project (`fwsrnsdrlrlmjfkkkhvp`,
clinics/dentiks.json) and two Edge Functions. Everything goes on the test
copy first (docs/RELEASE.md §5).

## Migrations, in order

Run each file on its own in the SQL Editor, in this order. After each one,
run `notify pgrst, 'reload schema';` as a separate query, then its read-only
check if it has one (`sql/maintenance/…`; every row ok = true). At the end,
run `sql/checks/schema_check.sql` and `sql/checks/trigger_check.sql`.

| # | File | What | Read-only check |
|---|---|---|---|
| 157 | `sql/157_case.sql` | the case: `jobs.case_meta`, edit-log rules for case fields | `check-case-conversion.sql` |
| 158 | `sql/158_order_cases.sql` | a Network order as a whole case (order v3) | `check-order-cases.sql` |
| 159 | `sql/159_case_flow.sql` | the case flow: a job's steps per item, several at once | `check-case-flow.sql` |
| 160 | `sql/160_step_threads.sql` | talk per step: step threads, @mentions, handovers | `check-step-threads.sql` |
| 161 | `sql/161_step_files_and_mention_access.sql` | a step's doer adds files; mentions follow who can open the job | `check-mention-access.sql` |
| 162 | `sql/162_undo_step_done.sql` | Undo done; every job's steps on the flow | `check-undo-step-done.sql` |
| 163 | `sql/163_network_case_orders.sql` | Network orders permission (`network.orders`), the flow and prices on Accept, per-item invoice lines | `check-network-case-orders.sql` |
| 164 | `sql/164_mark_done_once.sql` | Mark done counts once (no second handover note) | `check-mark-done-once.sql` (new, this release) |
| 165 | `sql/165_patient_role_no_visits.sql` | a patient-role login sees no clinic visits | `check-patient-role-visits.sql` |
| 166 | `sql/166_link_patient_jobs.sql` | "Link old jobs": `link_patient_jobs`, the audit action `link_jobs` | `check-link-patient-jobs.sql` |
| 167 | `sql/167_partner_no_patient_age.sql` | a partner never gets the patient's age | `check-partner-no-age.sql` |
| 168 | `sql/168_dentiks_schema_align.sql` | what Dentiks missed of 137, 155 and 156 (below) | `check-dentiks-schema-align.sql` (new) |

**168, found by schema_check after 157–167 (2026-12-02).** Three things on
Dentiks differ from the migrations; 168 fixes all three and changes no data:

- **156 was never run.** `in_my_clinic()` is missing and `step_rate_manage`
  is still 155's, which calls `is_clinic_member()`; signed-in users may not
  run that (sql/123), so saving a step rate has failed on Dentiks since
  2.3.2, the owner's too. 168 runs 156 again.
- **155 was pasted as Windows-1252, not UTF-8.** `step_pay_amount` and
  `convert_work_type_to_step` each had one non-ASCII character in a comment
  (`×`, `→`), and it arrived garbled. Proven by checksum: Dentiks's body md5s
  are exactly the 155 text read as Windows-1252. Only comments differ, so no
  pay amount and no conversion changed. 168 restates both with ASCII
  comments; migrations from 168 on are ASCII only.
- **137 was held back, then never run.** The storage read policy
  `job_files_select` is still there (the self-signed link risk, S1). 168
  drops it, as 137 does. **Before 168:** every Dentiks machine is on 2.2.6
  or later (Settings → Updates); an older one would lose its previews.

The test copy: run `sql/checks/schema_check.sql` there first. Whether it has
any of the three depends on how 137, 155 and 156 were run there; 168 fixes
whichever it has and does nothing where all is there.

**Before 163, read its check.** `network.orders` is a permission of its own
now. Owners and admins have it without a grant. 163 grants it to every
member whose grants are exactly the secretary preset (`jobs.read` only).
Anyone else who used to see Network orders through `jobs.read` or
`jobs.write` loses them until granted. `check-network-case-orders.sql`
lists them by name, so Gary can tick them (docs/release-notes/2.4.0.md,
"What you need to do").

## Edge Functions to deploy (after 158, so the order check and the database agree)

Only two changed since 2.3.2. Both bundle a shared module that changed
(`_shared/generated/order.ts` for orders v3, `_shared/notifySender.ts` for
the step thread notices):

```
npx supabase functions deploy network-client --no-verify-jwt --project-ref fwsrnsdrlrlmjfkkkhvp
npx supabase functions deploy send-notifications --no-verify-jwt --project-ref fwsrnsdrlrlmjfkkkhvp
```

`verify_jwt = false` is set for both in `supabase/config.toml`; each checks
its caller itself. No secrets change. Unchanged since 2.3.2:
`account-security`, `file-link`, `network-directory`, `public-booking`,
`send-invoice`, `send-invoices`, `team-account`, `wivo-update`. The central
Wivo Network project (`network/`) is unchanged.

## The phone

Dentiks's phone app (Cloudflare `wivo-dentiks`) builds the `riga` branch.
It gets 2.4.0 when `riga` is moved to the commit the 2.4.0 installer is
built from (`npm run release -- --clinic dentiks` prints the command).

## Then

- `npm run release -- --clinic dentiks` should report schema
  `168_dentiks_schema_align.sql` and new migrations 157–168.
- `release:sign` asks to confirm they are applied.
- What's new: `release-notes/2.4.0/` (en, et, ru). For Gary:
  `docs/release-notes/2.4.0.md`.
