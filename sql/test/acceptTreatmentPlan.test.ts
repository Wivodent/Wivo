/**
 * sql/178: accepting a treatment plan (docs/PLAN-TREATMENT-PLAN.md 9.2), a
 * new version (9.3), cancelling, invoicing a visit, and the totals twin.
 *
 * - The twin gives the boards' numbers from the rows: fixture 1 (3 120 / -156
 *   / 2 964), fixture 3 (500, then 678 / 0 / 988 / 798; 2 875.08 all at once;
 *   12 x 205.33 with the cents on the last), fixture 4 (a 1 500 deposit
 *   carried to visit 3), as shared/plan/plan.test.ts does in TypeScript.
 * - Accepting needs a code from the authenticator app entered in the last two
 *   minutes; with one it books N visits, makes one deposit invoice, records
 *   its payment only for payments.write with a method, freezes the schedule,
 *   hashes the snapshot and audits without a price or a tooth.
 * - Expired prices, a visit with no time, no agreement: refused.
 * - v2 keeps v1 (replaced on accepting v2), moves the deposit, lists v1's
 *   booked visits it does not keep and cancels none.
 */
import { describe, expect, it, beforeAll } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { PGlite } from '@electric-sql/pglite'
import { freshDb, createTenant, createUser, rowsAs, errorAs, grant, SQL_DIR, type Tenant, type Actor } from './harness'
import { makeBoard, freshAmr, type Board } from './planBoard'

let db: PGlite
let T: Tenant
let other: Tenant
let doctor: string
let reception: string
let anna: string

async function member(t: Tenant, name: string, orgRole: string, perms: string[]): Promise<string> {
  const id = await createUser(db, name)
  await db.query(`update public.profiles set clinic_id = $1, role = 'worker', org_role = $2 where id = $3`, [t.clinicId, orgRole, id])
  if (perms.length) await grant(db, t, id, perms)
  return id
}
const patient = async (t: Tenant, name: string): Promise<string> =>
  (await db.query<{ id: string }>(`insert into public.patients (nimi, clinic_id) values ($1, $2) returning id`, [name, t.clinicId])).rows[0].id
/** Signed in with the second factor and a code entered `ago` seconds ago. */
const fresh = (id: string, ago = 5): Actor => ({ id, claims: { amr: freshAmr(ago) } })
const settings = (pricing: Record<string, unknown>) => db.query(
  `insert into public.clinic_settings (clinic_id, pricing) values ($1, $2::jsonb) on conflict (clinic_id) do update set pricing = excluded.pricing`,
  [T.clinicId, JSON.stringify(pricing)])

type Row = { seq: number; kind: string; amount: string; deposit_applied: string; due: string | null }
const schedule = async (option: string, mode: string, deposit: number, payAll = 0, months: number | null = null): Promise<Row[]> =>
  (await db.query<Row>(`select seq, kind, amount::text, deposit_applied::text, to_char(due, 'YYYY-MM-DD') as due
                          from public.treatment_plan_schedule($1, $2, $3, $4, $5)`, [option, mode, deposit, payAll, months])).rows
const nums = (rows: Row[]) => rows.map(r => Number(r.amount))
const accept = (who: Actor, b: Board, mode = 'per_visit', method: string | null = 'kaart', agreed = true) =>
  rowsAs<{ r: Record<string, unknown> }>(db, who, `select public.accept_treatment_plan($1, $2, $3, $4, $5) as r`, [b.plan, b.option, mode, method, agreed])
    .then(rows => rows[0].r)

beforeAll(async () => {
  db = await freshDb()
  T = await createTenant(db, 'Riga')
  other = await createTenant(db, 'Elsewhere')
  // A doctor who may not touch money; reception with money but no plan writing.
  doctor = await member(T, 'Dr Kask', 'doctor', ['treatment_plans.read', 'treatment_plans.write', 'visits.read'])
  reception = await member(T, 'Reception', 'assistant', ['treatment_plans.read', 'payments.read', 'payments.write'])
  anna = await patient(T, 'Anna Aavik')
  await db.query(`update public.clinics set country = 'LV' where id = $1`, [T.clinicId])
  await settings({ planPayAllDiscountPct: 3, kmVaba: true, kmVabaViide: 'PVN likuma 52. pants', makseTahtaegPaevades: 10 })
}, 120_000)

describe('the totals twin equals shared/plan (fixtures 1, 3, 4)', () => {
  it('fixture 1: 3 120 / -156 / 2 964', async () => {
    const b = await makeBoard(db, { id: doctor }, T.clinicId, anna, doctor)
    const { rows: [t] } = await db.query<{ treatment: string; discount: string; total: string }>(
      `select treatment::text, discount::text, total::text from public.treatment_plan_option_totals($1)`, [b.option])
    expect([t.treatment, t.discount, t.total].map(Number)).toEqual([3120, 156, 2964])
    // A fixed discount instead; never below zero.
    await db.query(`update public.treatment_plan_options set discount_amount = 120 where id = $1`, [b.option])
    const { rows: [f] } = await db.query<{ total: string }>(`select total::text from public.treatment_plan_option_totals($1)`, [b.option])
    expect(Number(f.total)).toBe(3000)
    await db.query(`update public.treatment_plan_options set discount_amount = 9999 where id = $1`, [b.option])
    const { rows: [z] } = await db.query<{ total: string }>(`select total::text from public.treatment_plan_option_totals($1)`, [b.option])
    expect(Number(z.total)).toBe(0)
  })

  it('fixture 3: per visit 500, then 678 / 0 / 988 / 798; all at once 2 875.08; 12 x 205.33', async () => {
    const b = await makeBoard(db, { id: doctor }, T.clinicId, anna, doctor)
    const per = await schedule(b.option, 'per_visit', 500)
    expect(per.map(r => r.kind)).toEqual(['deposit', 'visit', 'visit', 'visit', 'visit'])
    expect(nums(per)).toEqual([500, 678, 0, 988, 798])
    expect(per[0].due).toBeNull()
    expect(per[1].due).toBe('2026-12-14')
    expect(Number(per[1].deposit_applied)).toBe(500)
    expect(nums(per).reduce((a, n) => a + n, 0)).toBe(2964)

    const all = await schedule(b.option, 'all_at_once', 500, 3)
    expect(all.map(r => [r.kind, Number(r.amount), r.due])).toEqual([['deposit', 500, null], ['all', 2375.08, '2026-12-14']])

    const inst = await schedule(b.option, 'instalments', 500, 0, 12)
    const parts = inst.filter(r => r.kind === 'instalment')
    expect(parts).toHaveLength(12)
    expect(Number(parts[0].amount)).toBe(205.33)
    expect(Number(parts[11].amount)).toBe(205.37)
    expect(parts.slice(0, 3).map(p => p.due)).toEqual(['2026-12-14', '2027-01-14', '2027-02-14'])
    expect(Math.round(nums(inst).reduce((a, n) => a + n, 0) * 100) / 100).toBe(2964)
  })

  it('fixture 4: a 1 500 deposit pays visit 1 and the rest comes off visit 3; none is no row', async () => {
    const b = await makeBoard(db, { id: doctor }, T.clinicId, anna, doctor)
    expect(nums(await schedule(b.option, 'per_visit', 1500))).toEqual([1500, 0, 0, 666, 798])
    expect((await schedule(b.option, 'per_visit', 0))[0].kind).toBe('visit')
    expect(nums(await schedule(b.option, 'per_visit', 5000))[0]).toBe(2964)
  })
})

describe('accepting (accept_treatment_plan, sql/178)', () => {
  it('without a fresh code it is refused, and nothing happens', async () => {
    const b = await makeBoard(db, { id: doctor }, T.clinicId, anna, doctor)
    expect(await errorAs(db, { id: doctor }, `select public.accept_treatment_plan($1, $2, 'per_visit', null, true)`, [b.plan, b.option]))
      .toMatch(/authenticator app/)
    expect(await errorAs(db, fresh(doctor, 600), `select public.accept_treatment_plan($1, $2, 'per_visit', null, true)`, [b.plan, b.option]))
      .toMatch(/authenticator app/)
    const { rows: [p] } = await db.query<{ status: string }>(`select status from public.treatment_plans where id = $1`, [b.plan])
    expect(p.status).toBe('draft')
    expect((await db.query(`select 1 from public.visits where patient_id = $1`, [anna])).rows).toEqual([])
  })

  it('refuses another clinic, read only, a password-only session, anon, no agreement, a visit with no time, expired prices', async () => {
    const b = await makeBoard(db, { id: doctor }, T.clinicId, anna, doctor)
    expect(await errorAs(db, fresh(other.ownerId), `select public.accept_treatment_plan($1, $2, 'per_visit', null, true)`, [b.plan, b.option])).toMatch(/No such treatment plan/)
    expect(await errorAs(db, fresh(reception), `select public.accept_treatment_plan($1, $2, 'per_visit', null, true)`, [b.plan, b.option])).toMatch(/No such treatment plan/)
    expect(await errorAs(db, { id: doctor, mfa: false, claims: { amr: freshAmr() } }, `select public.accept_treatment_plan($1, $2, 'per_visit', null, true)`, [b.plan, b.option])).not.toBeNull()
    expect(await errorAs(db, 'anon', `select public.accept_treatment_plan($1, $2, 'per_visit', null, true)`, [b.plan, b.option])).toMatch(/permission denied/)
    expect(await errorAs(db, fresh(doctor), `select public.accept_treatment_plan($1, $2, 'per_visit', null, false)`, [b.plan, b.option])).toMatch(/agreement/)
    expect(await errorAs(db, fresh(doctor), `select public.accept_treatment_plan($1, $2, 'instalments', null, true)`, [b.plan, b.option])).toMatch(/instalments are off/)

    const untimed = await makeBoard(db, { id: doctor }, T.clinicId, anna, doctor, false)
    expect(await errorAs(db, fresh(doctor), `select public.accept_treatment_plan($1, $2, 'per_visit', null, true)`, [untimed.plan, untimed.option])).toMatch(/day and a time/)

    // A step left at no visit.
    await db.query(`update public.treatment_plan_steps set plan_visit_id = null where id = $1`, [b.steps['c17:1']])
    expect(await errorAs(db, fresh(doctor), `select public.accept_treatment_plan($1, $2, 'per_visit', null, true)`, [b.plan, b.option])).toMatch(/goes to a visit/)
    await db.query(`update public.treatment_plan_steps set plan_visit_id = $2 where id = $1`, [b.steps['c17:1'], b.visits[2]])
    // A treatment added after the split, with no step yet.
    const [{ id: late }] = await rowsAs<{ id: string }>(db, { id: doctor },
      `insert into public.treatment_plan_items (org_id, plan_id, option_id, service_id, unit_price) values ($1, $2, $3, 'filling', 85) returning id`, [T.clinicId, b.plan, b.option])
    expect(await errorAs(db, fresh(doctor), `select public.accept_treatment_plan($1, $2, 'per_visit', null, true)`, [b.plan, b.option])).toMatch(/goes to a visit/)
    await rowsAs(db, { id: doctor }, `delete from public.treatment_plan_items where id = $1`, [late])

    // Presented with prices valid until yesterday.
    await rowsAs(db, { id: doctor }, `select public.present_treatment_plan($1)`, [b.plan])
    await db.exec('begin')
    await db.query(`select set_config('wivo.plan_fn', 'on', true)`)
    await db.query(`update public.treatment_plans set prices_valid_until = current_date - 1 where id = $1`, [b.plan])
    await db.exec('commit')
    expect(await errorAs(db, fresh(doctor), `select public.accept_treatment_plan($1, $2, 'per_visit', null, true)`, [b.plan, b.option])).toMatch(/no longer valid/)
  })

  it('a doctor without payments.write: four visits booked, the deposit invoiced and left open, the schedule frozen, hashed, audited', async () => {
    const b = await makeBoard(db, { id: doctor }, T.clinicId, anna, doctor)
    await rowsAs(db, { id: doctor }, `select public.present_treatment_plan($1)`, [b.plan])
    const r = await accept(fresh(doctor), b, 'per_visit', 'kaart')
    expect(r).toMatchObject({ visits_booked: 4, deposit_paid: false, deposit_moved: false, old_visits: [] })

    // The visits, in the calendar.
    const { rows: visits } = await db.query<{ staatus: string; kestus_min: number; markus: string; patient_id: string; when: string }>(
      `select x.staatus, x.kestus_min, x.markus, x.patient_id, to_char(x.algus at time zone 'Europe/Tallinn', 'YYYY-MM-DD HH24:MI') as when
         from public.treatment_plan_visits pv join public.visits x on x.id = pv.visit_id where pv.plan_id = $1 order by pv.day`, [b.plan])
    expect(visits).toHaveLength(4)
    expect(visits.every(v => v.staatus === 'planeeritud' && v.patient_id === anna)).toBe(true)
    expect(visits.map(v => v.kestus_min)).toEqual([90, 20, 45, 45])
    expect(visits[0].when).toBe('2026-12-14 10:00')
    // The note in the clinic's language (et by default), with the doctor's item names and teeth.
    expect(visits[0].markus).toMatch(/^Raviplaan v1, visiit 1\/4: /)
    expect(visits[0].markus).toContain('extraction 47')
    expect(visits[0].markus).toContain('implant 36')

    // One deposit invoice, issued, in Latvian (the clinic's country), VAT exempt, one line; no payment.
    const { rows: inv } = await db.query<{ id: string; status: string; number: string; language: string; gross_total: string; vat_exempt_note: string | null }>(
      `select i.id, i.status, i.number, i.language, i.gross_total::text, i.vat_exempt_note from public.invoices i
        join public.treatment_plans p on p.deposit_invoice_id = i.id where p.id = $1`, [b.plan])
    expect(inv).toHaveLength(1)
    expect(inv[0]).toMatchObject({ status: 'saadetud', language: 'lv', vat_exempt_note: 'PVN likuma 52. pants' })
    expect(Number(inv[0].gross_total)).toBe(500)
    expect(inv[0].number).toMatch(/^\d{4}-\d{4}$/)
    const { rows: lines } = await db.query<{ description: string }>(`select description from public.invoice_lines where invoice_id = $1`, [inv[0].id])
    expect(lines.map(l => l.description)).toEqual(['Depozīts (avansa maksājums), ārstēšanas plāns v1'])
    expect((await db.query(`select 1 from public.payments where invoice_id = $1`, [inv[0].id])).rows).toEqual([])
    expect(r.deposit_number).toBe(inv[0].number)

    // The frozen schedule, the deposit row on its invoice.
    const { rows: sched } = await db.query<{ kind: string; amount: string; invoice_id: string | null }>(
      `select kind, amount::text, invoice_id from public.treatment_plan_payments where plan_id = $1 order by seq`, [b.plan])
    expect(sched.map(s => [s.kind, Number(s.amount)])).toEqual([['deposit', 500], ['visit', 678], ['visit', 0], ['visit', 988], ['visit', 798]])
    expect(sched[0].invoice_id).toBe(inv[0].id)

    // The plan, the snapshot and its hash.
    const { rows: [plan] } = await db.query<{ status: string; accepted_hash: string; chosen_option_id: string; pay_mode: string; patient_agreed: boolean; accepted_by: string }>(
      `select status, accepted_hash, chosen_option_id, pay_mode, patient_agreed, accepted_by from public.treatment_plans where id = $1`, [b.plan])
    expect(plan).toMatchObject({ status: 'accepted', chosen_option_id: b.option, pay_mode: 'per_visit', patient_agreed: true, accepted_by: doctor })
    const { rows: [snap] } = await db.query<{ sha256: string; ok: boolean; text: string }>(
      `select sha256, sha256 = encode(extensions.digest(convert_to(data::text, 'UTF8'), 'sha256'), 'hex') as ok, data::text as text
         from public.treatment_plan_snapshots where plan_id = $1 and kind = 'accepted'`, [b.plan])
    expect(snap.ok).toBe(true)
    expect(snap.sha256).toBe(plan.accepted_hash)
    expect(snap.sha256).toBe(r.sha256)
    expect(snap.text).toContain('2964')
    expect(snap.text).not.toContain('contact light')
    expect(snap.text).not.toContain('lab_days')

    // The audit entry: the hash, the option's letter, the pay mode, the visits; never a price or a tooth.
    const { rows: audit } = await db.query<{ detail: Record<string, unknown>; text: string }>(
      `select detail, detail::text as text from public.audit_log where object = $1 and action = 'plan_accept'`, [`treatment_plan:${b.plan}`])
    expect(audit).toHaveLength(1)
    expect(audit[0].detail).toMatchObject({ sha256: r.sha256, option: 'A', pay_mode: 'per_visit', visits: 4, deposit_paid: false })
    expect(audit[0].text.replace(String(r.sha256), '')).not.toMatch(/500|678|2964|47|36|Anna|extraction/)

    // Accepted: edits are refused, the plan included; a second accept too.
    expect(await errorAs(db, { id: doctor }, `update public.treatment_plan_items set unit_price = 1 where id = $1`, [b.items.x47])).toMatch(/can no longer be changed/)
    expect(await errorAs(db, { id: doctor }, `update public.treatment_plan_visits set chair_min = 1 where id = $1`, [b.visits[0]])).toMatch(/can no longer be changed/)
    expect(await errorAs(db, { id: doctor }, `update public.treatment_plans set title = 'x' where id = $1`, [b.plan])).toMatch(/can no longer be changed/)
    expect(await errorAs(db, fresh(doctor), `select public.accept_treatment_plan($1, $2, 'per_visit', null, true)`, [b.plan, b.option])).toMatch(/can no longer be changed/)
  })

  it('a caller with payments.write and a method: the deposit\'s payment is recorded and the invoice paid', async () => {
    const owner = T.ownerId
    const b = await makeBoard(db, { id: owner }, T.clinicId, anna, doctor)
    const r = await accept(fresh(owner), b, 'per_visit', 'kaart')
    expect(r.deposit_paid).toBe(true)
    const { rows: pay } = await db.query<{ amount: string; method: string; status: string }>(
      `select p.amount::text, p.method, i.status from public.payments p join public.invoices i on i.id = p.invoice_id where i.id = $1`, [r.deposit_invoice])
    expect(pay).toEqual([{ amount: '500.00', method: 'kaart', status: 'makstud' }])
    // With payments.write but no method: invoiced only.
    const c = await makeBoard(db, { id: owner }, T.clinicId, anna, doctor)
    const r2 = await accept(fresh(owner), c, 'per_visit', null)
    expect(r2.deposit_paid).toBe(false)
    expect((await db.query(`select 1 from public.payments where invoice_id = $1`, [r2.deposit_invoice])).rows).toEqual([])
  })

  it('the clinic\'s own instalments: the payment plan and its twelve invoices, as the app makes them', async () => {
    await settings({ planPayAllDiscountPct: 3, planInstalments: 12, kmVaba: true, kmVabaViide: 'PVN likuma 52. pants', makseTahtaegPaevades: 10 })
    const b = await makeBoard(db, { id: doctor }, T.clinicId, anna, doctor)
    const r = await accept(fresh(doctor), b, 'instalments', null)
    const { rows: [pp] } = await db.query<{ kogusumma: string; osamakseid: number; esimene_arve: string; maksetahtaeg_paevi: number }>(
      `select kogusumma::text, osamakseid, to_char(esimene_arve, 'YYYY-MM-DD') as esimene_arve, maksetahtaeg_paevi from public.payment_plans where id = $1`, [r.payment_plan])
    expect(pp).toEqual({ kogusumma: '2464.00', osamakseid: 12, esimene_arve: '2026-12-14', maksetahtaeg_paevi: 10 })
    const { rows: invs } = await db.query<{ instalment_no: number; gross_total: string; number: string; due: string }>(
      `select instalment_no, gross_total::text, number, to_char(due_date, 'YYYY-MM-DD') as due from public.invoices where payment_plan_id = $1 order by instalment_no`, [r.payment_plan])
    expect(invs).toHaveLength(12)
    expect(Number(invs[0].gross_total)).toBe(205.33)
    expect(Number(invs[11].gross_total)).toBe(205.37)
    expect(invs[0].due).toBe('2026-12-24')
    expect(invs.every(i => !i.number.startsWith('draft:'))).toBe(true)
    const { rows: linked } = await db.query<{ n: number }>(
      `select count(*)::int as n from public.treatment_plan_payments where plan_id = $1 and kind = 'instalment' and invoice_id is not null`, [b.plan])
    expect(linked[0].n).toBe(12)
    await settings({ planPayAllDiscountPct: 3, kmVaba: true, kmVabaViide: 'PVN likuma 52. pants', makseTahtaegPaevades: 10 })
  })

  it('with VAT on top: the invoice still comes to the deposit', async () => {
    await settings({ kmMaar: 21, makseTahtaegPaevades: 10 })
    const b = await makeBoard(db, { id: doctor }, T.clinicId, anna, doctor)
    const r = await accept(fresh(doctor), b, 'per_visit', null)
    const { rows: [i] } = await db.query<{ gross_total: string; vat_rate: string }>(
      `select gross_total::text, vat_rate::text from public.invoices where id = $1`, [r.deposit_invoice])
    expect(Number(i.vat_rate)).toBe(21)
    expect(Number(i.gross_total)).toBe(500)
    await settings({ planPayAllDiscountPct: 3, kmVaba: true, kmVabaViide: 'PVN likuma 52. pants', makseTahtaegPaevades: 10 })
  })
})

describe('a new version, cancelling, invoicing a visit (sql/178)', () => {
  it('v2 keeps v1, moves the deposit, lists v1\'s booked visits it does not keep, cancels none', async () => {
    const b = await makeBoard(db, { id: doctor }, T.clinicId, anna, doctor)
    const r1 = await accept(fresh(doctor), b, 'per_visit', null)
    const [{ id: v2 }] = await rowsAs<{ id: string }>(db, { id: doctor }, `select public.new_treatment_plan_version($1) as id`, [b.plan])
    // Asking again gives the same open version.
    const [{ id: again }] = await rowsAs<{ id: string }>(db, { id: doctor }, `select public.new_treatment_plan_version($1) as id`, [b.plan])
    expect(again).toBe(v2)
    const { rows: [p2] } = await db.query<{ version: number; status: string; previous_id: string; deposit_invoice_id: string; chosen_option_id: string }>(
      `select version, status, previous_id, deposit_invoice_id, chosen_option_id from public.treatment_plans where id = $1`, [v2])
    expect(p2).toMatchObject({ version: 2, status: 'draft', previous_id: b.plan, deposit_invoice_id: r1.deposit_invoice })
    const { rows: [opt] } = await db.query<{ id: string }>(`select id from public.treatment_plan_options where plan_id = $1`, [v2])
    expect(p2.chosen_option_id).toBe(opt.id)
    expect((await db.query(`select 1 from public.treatment_plan_items where plan_id = $1`, [v2])).rows).toHaveLength(5)
    expect((await db.query(`select 1 from public.treatment_plan_steps where plan_id = $1`, [v2])).rows).toHaveLength(9)

    // The doctor edits v2: visit 4 moves to another time; visit 3 is removed and its fits go to visit 4.
    const { rows: v2visits } = await db.query<{ id: string; seq: number }>(`select id, seq from public.treatment_plan_visits where plan_id = $1 order by seq`, [v2])
    await rowsAs(db, { id: doctor }, `update public.treatment_plan_visits set start = start + interval '1 day' where id = $1`, [v2visits[3].id])
    await rowsAs(db, { id: doctor }, `update public.treatment_plan_steps set plan_visit_id = $2 where plan_visit_id = $1`, [v2visits[2].id, v2visits[3].id])
    await rowsAs(db, { id: doctor }, `delete from public.treatment_plan_visits where id = $1`, [v2visits[2].id])
    await rowsAs(db, { id: doctor }, `update public.treatment_plan_items set price_override = 300 where plan_id = $1 and service_id = 'crown'`, [v2])

    const r2 = await rowsAs<{ r: Record<string, unknown> }>(db, fresh(doctor),
      `select public.accept_treatment_plan($1, $2, 'per_visit', 'kaart', true) as r`, [v2, opt.id]).then(x => x[0].r)
    // Two of v1's visits kept; one rebooked (moved), so v1's visit 3 and visit 4 are listed, none cancelled.
    expect(r2.visits_booked).toBe(1)
    expect(r2.deposit_moved).toBe(true)
    expect(r2.deposit_invoice).toBe(r1.deposit_invoice)
    expect(r2.deposit_paid).toBe(false)
    expect((r2.old_visits as unknown[]).length).toBe(2)
    const { rows: still } = await db.query<{ n: number }>(
      `select count(*)::int as n from public.treatment_plan_visits pv join public.visits x on x.id = pv.visit_id where pv.plan_id = $1 and x.staatus = 'planeeritud'`, [b.plan])
    expect(still[0].n).toBe(4)
    // One deposit invoice in all; v1 replaced and unchanged; the schedule of v2 from its own rows.
    expect((await db.query(`select 1 from public.invoices where patient_id = $1 and id = $2`, [anna, r1.deposit_invoice])).rows).toHaveLength(1)
    const { rows: [p1] } = await db.query<{ status: string; accepted_hash: string }>(`select status, accepted_hash from public.treatment_plans where id = $1`, [b.plan])
    expect(p1).toEqual({ status: 'replaced', accepted_hash: r1.sha256 })
    const { rows: sched } = await db.query<{ amount: string }>(`select amount::text from public.treatment_plan_payments where plan_id = $1 order by seq`, [v2])
    // 3 100 less 5 % = 2 945: 500 deposit, 678, 0, then visit 3's fits and the e.max together (1 767).
    expect(sched.map(s => Number(s.amount))).toEqual([500, 678, 0, 1767])
    const { rows: audit } = await db.query<{ action: string }>(`select action from public.audit_log where object = $1`, [`treatment_plan:${v2}`])
    expect(audit.map(a => a.action)).toEqual(expect.arrayContaining(['plan_version', 'plan_accept']))
    // A replaced plan gets no new version and is not cancelled.
    expect(await errorAs(db, { id: doctor }, `select public.new_treatment_plan_version($1)`, [b.plan])).toMatch(/accepted plan/)
  })

  it('cancelling: a reason, the booked visits listed and left, the plan frozen as cancelled', async () => {
    const b = await makeBoard(db, { id: doctor }, T.clinicId, anna, doctor)
    expect(await errorAs(db, { id: doctor }, `select public.cancel_treatment_plan($1, 'x')`, [b.plan])).toMatch(/Only an accepted plan/)
    await accept(fresh(doctor), b, 'per_visit', null)
    expect(await errorAs(db, { id: doctor }, `select public.cancel_treatment_plan($1, ' ')`, [b.plan])).toMatch(/reason/)
    expect(await errorAs(db, { id: reception }, `select public.cancel_treatment_plan($1, 'Moved away')`, [b.plan])).toMatch(/No such treatment plan/)
    const [{ r }] = await rowsAs<{ r: { visits: unknown[]; deposit_invoice: string } }>(db, { id: doctor },
      `select public.cancel_treatment_plan($1, 'Moved away') as r`, [b.plan])
    expect(r.visits).toHaveLength(4)
    expect(r.deposit_invoice).toBeTruthy()
    const { rows: [p] } = await db.query<{ status: string; closed_reason: string }>(`select status, closed_reason from public.treatment_plans where id = $1`, [b.plan])
    expect(p).toEqual({ status: 'cancelled', closed_reason: 'Moved away' })
    const { rows: booked } = await db.query<{ n: number }>(
      `select count(*)::int as n from public.treatment_plan_visits pv join public.visits x on x.id = pv.visit_id where pv.plan_id = $1 and x.staatus = 'planeeritud'`, [b.plan])
    expect(booked[0].n).toBe(4)
    // The reason is the plan's; the audit holds no text.
    const { rows: audit } = await db.query<{ text: string }>(`select detail::text as text from public.audit_log where object = $1 and action = 'plan_cancel'`, [`treatment_plan:${b.plan}`])
    expect(audit[0].text).not.toContain('Moved')
    expect(await errorAs(db, { id: doctor }, `update public.treatment_plans set closed_reason = 'x' where id = $1`, [b.plan])).not.toBeNull()
  })

  it('"Invoice this visit": the plan\'s amount and "Less deposit (invoice no. N)" on the first; payments.write only; once', async () => {
    const b = await makeBoard(db, { id: doctor }, T.clinicId, anna, doctor)
    const r = await accept(fresh(doctor), b, 'per_visit', null)
    const { rows: pays } = await db.query<{ id: string; kind: string }>(`select id, kind from public.treatment_plan_payments where plan_id = $1 order by seq`, [b.plan])
    expect(await errorAs(db, { id: doctor }, `select public.invoice_plan_payment($1)`, [pays[1].id])).toMatch(/Edit payments/)
    expect(await errorAs(db, { id: reception }, `select public.invoice_plan_payment($1)`, [pays[0].id])).toMatch(/visit's payment/)
    expect(await errorAs(db, { id: reception }, `select public.invoice_plan_payment($1)`, [pays[2].id])).toMatch(/Nothing is due/)
    const [{ id }] = await rowsAs<{ id: string }>(db, { id: reception }, `select public.invoice_plan_payment($1) as id`, [pays[1].id])
    const { rows: lines } = await db.query<{ description: string; unit_price: string }>(
      `select description, unit_price::text from public.invoice_lines where invoice_id = $1 order by sort_order`, [id])
    expect(lines.map(l => [l.description, Number(l.unit_price)])).toEqual([
      ['Ārstēšanas plāns v1, vizīte 1/4', 1178],
      [`Atskaitīts depozīts (rēķins nr. ${r.deposit_number})`, -500],
    ])
    const { rows: [inv] } = await db.query<{ gross_total: string; status: string }>(`select gross_total::text, status from public.invoices where id = $1`, [id])
    expect(inv).toEqual({ gross_total: '678.00', status: 'mustand' })
    expect(await errorAs(db, { id: reception }, `select public.invoice_plan_payment($1)`, [pays[1].id])).toMatch(/already invoiced/)
    // Visit 3: no deposit left, one line.
    const [{ id: third }] = await rowsAs<{ id: string }>(db, { id: reception }, `select public.invoice_plan_payment($1) as id`, [pays[3].id])
    const { rows: one } = await db.query(`select 1 from public.invoice_lines where invoice_id = $1`, [third])
    expect(one).toHaveLength(1)
  })
})

describe('the read-only check (sql/maintenance/check-accept-treatment-plan.sql)', () => {
  it('passes on a migrated database', async () => {
    const rows = (await db.query<{ check: string; ok: boolean }>(readFileSync(join(SQL_DIR, 'maintenance', 'check-accept-treatment-plan.sql'), 'utf8'))).rows
    expect(rows.filter(r => !r.ok)).toEqual([])
    expect(rows.length).toBe(7)
  })
})
