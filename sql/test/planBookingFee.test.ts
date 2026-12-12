/**
 * sql/198 (D2, docs/OPEN-QUESTIONS.md 42, Kevin 2026-12-04): an online
 * booking fee (Montonio) the patient paid for visit 1 of a treatment in the
 * plan is credited against the plan's first payment, once. It counts as part
 * of the deposit already paid; the deposit invoice is the rest, and a visit's
 * invoice takes a deposit the fee paid whole off as the fee.
 */
import { describe, expect, it, beforeAll } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { PGlite } from '@electric-sql/pglite'
import { freshDb, createTenant, createUser, rowsAs, errorAs, grant, type Tenant } from './harness'
import { makeBoard, type Board } from './planBoard'

const check = readFileSync(join(__dirname, '..', 'maintenance', 'check-plan-booking-fee.sql'), 'utf8')

let db: PGlite
let T: Tenant
let other: Tenant
let doctor: string
let anna: string
let peeter: string
let n = 0

/** A booking from the website: paid or not, for a service, confirmed into a visit of this patient. */
async function booking(patient: string, service: string, amount: number, status = 'makstud', clinic = T.clinicId): Promise<string> {
  const { rows: [v] } = await db.query<{ id: string }>(
    `insert into public.visits (clinic_id, patient_id, patsient, algus, kestus_min, staatus)
     values ($1, $2, 'x', now() - interval '20 days', 30, 'toimunud') returning id`, [clinic, patient])
  const { rows: [r] } = await db.query<{ id: string }>(
    `insert into public.visit_requests (clinic_id, idempotency_key, service_id, nimi, telefon, makse_staatus, makse_summa, makstud_at, visit_id, staatus)
     values ($1, $2, $3, 'Anna', '5550000', $4, $5, now() - interval '20 days', $6, 'kinnitatud') returning id`,
    [clinic, `k${++n}`, service, status, amount, v.id])
  return r.id
}
const accept = (b: Board) =>
  rowsAs<{ r: Record<string, unknown> }>(db, { id: doctor }, `select public.accept_treatment_plan($1, $2, 'per_visit', null, true) as r`, [b.plan, b.option])
    .then(rows => rows[0].r)
const rows = async (plan: string) => (await db.query<{ kind: string; amount: string; fee_applied: string; invoice_id: string | null; id: string }>(
  `select id, kind, amount::text, fee_applied::text, invoice_id from public.treatment_plan_payments where plan_id = $1 order by seq`, [plan])).rows

beforeAll(async () => {
  db = await freshDb()
  T = await createTenant(db, 'Riga')
  other = await createTenant(db, 'Elsewhere')
  doctor = await createUser(db, 'Dr Kask')
  await db.query(`update public.profiles set clinic_id = $1, role = 'worker', org_role = 'doctor' where id = $2`, [T.clinicId, doctor])
  await grant(db, T, doctor, ['treatment_plans.read', 'treatment_plans.write', 'visits.read', 'payments.read', 'payments.write'])
  const patient = async (name: string) =>
    (await db.query<{ id: string }>(`insert into public.patients (nimi, clinic_id) values ($1, $2) returning id`, [name, T.clinicId])).rows[0].id
  anna = await patient('Anna Aavik')
  peeter = await patient('Peeter Paju')
}, 120_000)

describe('the booking fee credited against the first payment (sql/198)', () => {
  it('with a deposit: the deposit row carries the fee, its invoice is the rest and says so', async () => {
    await booking(anna, 'implant', 50)
    const b = await makeBoard(db, { id: doctor }, T.clinicId, anna, doctor)
    expect(await rowsAs(db, { id: doctor }, `select public.plan_booking_fee($1, $2) as r`, [b.plan, b.option]))
      .toEqual([{ r: expect.objectContaining({ amount: 50, service_id: 'implant' }) }])
    const r = await accept(b)
    expect(r.booking_fee).toBe(50)
    const sched = await rows(b.plan)
    expect(sched.map(s => [s.kind, Number(s.amount), Number(s.fee_applied)])).toEqual([
      ['deposit', 500, 50], ['visit', 678, 0], ['visit', 0, 0], ['visit', 988, 0], ['visit', 798, 0]])
    const { rows: [inv] } = await db.query<{ gross_total: string; id: string }>(
      `select i.gross_total::text, i.id from public.invoices i join public.treatment_plans p on p.deposit_invoice_id = i.id where p.id = $1`, [b.plan])
    expect(Number(inv.gross_total)).toBe(450)
    const { rows: lines } = await db.query<{ description: string }>(`select description from public.invoice_lines where invoice_id = $1`, [inv.id])
    expect(lines).toHaveLength(1)
    expect(lines[0].description).toMatch(/50\.00 EUR$/)
    const { rows: [a] } = await db.query<{ detail: Record<string, unknown> }>(
      `select detail from public.audit_log where action = 'plan_accept' and object = $1`, [`treatment_plan:${b.plan}`])
    expect(a.detail.booking_fee).toBe(50)
  })

  it('credited once: the next plan of the same patient does not get it again', async () => {
    const b = await makeBoard(db, { id: doctor }, T.clinicId, anna, doctor)
    expect((await rowsAs<{ r: unknown }>(db, { id: doctor }, `select public.plan_booking_fee($1, $2) as r`, [b.plan, b.option]))[0].r).toBeNull()
    const r = await accept(b)
    expect(r.booking_fee).toBe(0)
    expect((await rows(b.plan))[0]).toMatchObject({ kind: 'deposit', fee_applied: '0.00' })
  })

  it('no deposit: the fee is the deposit, paid already, no deposit invoice; the visit invoice takes it off as the fee', async () => {
    await booking(peeter, 'crown', 60)
    const b = await makeBoard(db, { id: doctor }, T.clinicId, peeter, doctor)
    await db.exec('begin')
    await db.query(`select set_config('wivo.plan_fn', 'on', true)`)
    await db.query(`update public.treatment_plans set deposit = 0 where id = $1`, [b.plan])
    await db.exec('commit')
    const r = await accept(b)
    expect(r).toMatchObject({ booking_fee: 60, deposit_invoice: null })
    const sched = await rows(b.plan)
    expect(sched.map(s => [s.kind, Number(s.amount), Number(s.fee_applied)])).toEqual([
      ['deposit', 60, 60], ['visit', 1118, 0], ['visit', 0, 0], ['visit', 988, 0], ['visit', 798, 0]])
    expect(sched[0].invoice_id).toBeNull()
    const [{ r: inv }] = await rowsAs<{ r: string }>(db, { id: doctor }, `select public.invoice_plan_payment($1) as r`, [sched[1].id])
    const { rows: lines } = await db.query<{ description: string; unit_price: string }>(
      `select description, unit_price::text from public.invoice_lines where invoice_id = $1 order by sort_order`, [inv])
    expect(lines).toHaveLength(2)
    expect(lines[1].description).toBe('miinus veebis makstud broneerimistasu 60.00 EUR')
    expect(Number(lines[1].unit_price)).toBeLessThan(0)
  })

  it('not credited: unpaid, another service, another patient, another clinic', async () => {
    const p = (await db.query<{ id: string }>(`insert into public.patients (nimi, clinic_id) values ('Mari Mets', $1) returning id`, [T.clinicId])).rows[0].id
    await booking(p, 'implant', 40, 'ootel')
    await booking(p, 'whitening', 40)
    await booking(anna, 'implant', 40)
    const b = await makeBoard(db, { id: doctor }, T.clinicId, p, doctor)
    expect((await rowsAs<{ r: unknown }>(db, { id: doctor }, `select public.plan_booking_fee($1, $2) as r`, [b.plan, b.option]))[0].r).toBeNull()
    expect(await errorAs(db, { id: other.ownerId }, `select public.plan_booking_fee($1, $2)`, [b.plan, b.option])).toMatch(/No such treatment plan/)
    expect(await errorAs(db, { id: doctor }, `select public.treatment_plan_booking_fee_of($1, $2)`, [b.plan, b.option])).toMatch(/permission denied/)
  })

  it('a new version of a plan whose credit is still on an uninvoiced row takes the credit over', async () => {
    const p = (await db.query<{ id: string }>(`insert into public.patients (nimi, clinic_id) values ('Tiit Tamm', $1) returning id`, [T.clinicId])).rows[0].id
    await booking(p, 'emax', 30)
    const b = await makeBoard(db, { id: doctor }, T.clinicId, p, doctor)
    await db.exec('begin')
    await db.query(`select set_config('wivo.plan_fn', 'on', true)`)
    await db.query(`update public.treatment_plans set deposit = 0 where id = $1`, [b.plan])
    await db.exec('commit')
    expect((await accept(b)).booking_fee).toBe(30)
    const [{ r: next }] = await rowsAs<{ r: string }>(db, { id: doctor }, `select public.new_treatment_plan_version($1) as r`, [b.plan])
    const { rows: [opt] } = await db.query<{ id: string }>(`select id from public.treatment_plan_options where plan_id = $1`, [next])
    expect((await rowsAs<{ r: { amount: number } | null }>(db, { id: doctor }, `select public.plan_booking_fee($1, $2) as r`, [next, opt.id]))[0].r)
      .toMatchObject({ amount: 30 })
  })

  it('the invoice words in each language, from an ASCII-only file', async () => {
    const { rows } = await db.query<{ lang: string; w: string }>(
      `select l as lang, public.treatment_plan_fee_word(l) as w from unnest(array['en', 'et', 'lv', 'ru', 'xx']) l`)
    expect(Object.fromEntries(rows.map(r => [r.lang, r.w]))).toEqual({
      en: 'less the online booking fee paid, %s EUR',
      et: 'miinus veebis makstud broneerimistasu %s EUR',
      lv: 'atskaitot tiešsaistē samaksāto rezervācijas maksu, %s EUR',
      ru: 'за вычетом оплаченного онлайн-сбора за бронирование, %s EUR',
      xx: 'less the online booking fee paid, %s EUR',
    })
  })

  it('the read-only check passes', async () => {
    const res = await db.exec(check)
    const out = res[res.length - 1].rows as { ok: boolean }[]
    expect(out.length).toBeGreaterThan(5)
    expect(out.every(r => r.ok)).toBe(true)
  })
})
