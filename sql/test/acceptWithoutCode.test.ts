/**
 * sql/197 (test finding T9, Kevin 2026-12-04): accepting a plan needs only
 * treatment_plans.write and the patient's agreement, no authenticator code,
 * unless the clinic turned on "Ask for a code when accepting a plan"
 * (pricing planAcceptCode). The code stays for cancelling a plan with a
 * payment and for deleting a draft.
 */
import { describe, expect, it, beforeAll } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { PGlite } from '@electric-sql/pglite'
import { freshDb, createTenant, createUser, rowsAs, errorAs, grant, type Tenant, type Actor } from './harness'
import { makeBoard, freshAmr } from './planBoard'

const check = readFileSync(join(__dirname, '..', 'maintenance', 'check-accept-without-code.sql'), 'utf8')

let db: PGlite
let T: Tenant
let doctor: string
let reception: string
let anna: string

const fresh = (id: string, ago = 5): Actor => ({ id, claims: { amr: freshAmr(ago) } })
const settings = (pricing: Record<string, unknown>) => db.query(
  `insert into public.clinic_settings (clinic_id, pricing) values ($1, $2::jsonb) on conflict (clinic_id) do update set pricing = excluded.pricing`,
  [T.clinicId, JSON.stringify(pricing)])
const accept = (who: Actor, plan: string, option: string, method: string | null = null) =>
  rowsAs<{ r: Record<string, unknown> }>(db, who, `select public.accept_treatment_plan($1, $2, 'per_visit', $3, true) as r`, [plan, option, method])
    .then(rows => rows[0].r)

beforeAll(async () => {
  db = await freshDb()
  T = await createTenant(db, 'Riga')
  const member = async (name: string, perms: string[]) => {
    const id = await createUser(db, name)
    await db.query(`update public.profiles set clinic_id = $1, role = 'worker', org_role = 'doctor' where id = $2`, [T.clinicId, id])
    await grant(db, T, id, perms)
    return id
  }
  doctor = await member('Dr Kask', ['treatment_plans.read', 'treatment_plans.write', 'visits.read'])
  reception = await member('Reception', ['treatment_plans.read', 'payments.read', 'payments.write'])
  anna = (await db.query<{ id: string }>(`insert into public.patients (nimi, clinic_id) values ('Anna Aavik', $1) returning id`, [T.clinicId])).rows[0].id
  await settings({})
}, 120_000)

describe('accepting without the authenticator code (sql/197)', () => {
  it('a doctor accepts with no code at all; the audit entry says no code was asked', async () => {
    const b = await makeBoard(db, { id: doctor }, T.clinicId, anna, doctor)
    const r = await accept({ id: doctor }, b.plan, b.option)
    expect(r).toMatchObject({ visits_booked: 4 })
    const { rows } = await db.query<{ detail: Record<string, unknown> }>(
      `select detail from public.audit_log where action = 'plan_accept' and object = $1`, [`treatment_plan:${b.plan}`])
    expect(rows[0].detail).toMatchObject({ code: false })
  })

  it('still needs treatment_plans.write, the second factor and the patient\'s agreement', async () => {
    const b = await makeBoard(db, { id: doctor }, T.clinicId, anna, doctor)
    expect(await errorAs(db, { id: reception }, `select public.accept_treatment_plan($1, $2, 'per_visit', null, true)`, [b.plan, b.option])).toMatch(/No such treatment plan/)
    expect(await errorAs(db, { id: doctor, mfa: false }, `select public.accept_treatment_plan($1, $2, 'per_visit', null, true)`, [b.plan, b.option])).toMatch(/second factor/)
    expect(await errorAs(db, { id: doctor }, `select public.accept_treatment_plan($1, $2, 'per_visit', null, false)`, [b.plan, b.option])).toMatch(/agreement/)
  })

  it('"Ask for a code when accepting a plan" on: a fresh code again', async () => {
    await settings({ planAcceptCode: true })
    const b = await makeBoard(db, { id: doctor }, T.clinicId, anna, doctor)
    expect(await errorAs(db, { id: doctor }, `select public.accept_treatment_plan($1, $2, 'per_visit', null, true)`, [b.plan, b.option])).toMatch(/authenticator app/)
    const r = await accept(fresh(doctor), b.plan, b.option)
    expect(r).toMatchObject({ visits_booked: 4 })
    await settings({})
  })
})

describe('cancelling and deleting keep the code (sql/197)', () => {
  it('a plan with no payment is cancelled without a code', async () => {
    const b = await makeBoard(db, { id: doctor }, T.clinicId, anna, doctor)
    await accept({ id: doctor }, b.plan, b.option)
    const r = await rowsAs<{ r: Record<string, unknown> }>(db, { id: doctor }, `select public.cancel_treatment_plan($1, 'Patient moved') as r`, [b.plan])
    expect(r[0].r).toHaveProperty('visits')
  })

  it('once the deposit is paid, cancelling needs a fresh code', async () => {
    const b = await makeBoard(db, { id: doctor }, T.clinicId, anna, doctor)
    await accept({ id: doctor }, b.plan, b.option)
    const { rows: [p] } = await db.query<{ deposit_invoice_id: string }>(`select deposit_invoice_id from public.treatment_plans where id = $1`, [b.plan])
    await db.query(`insert into public.payments (clinic_id, invoice_id, amount, method, paid_at) values ($1, $2, 500, 'kaart', current_date)`,
      [T.clinicId, p.deposit_invoice_id])
    const err = await errorAs(db, { id: doctor }, `select public.cancel_treatment_plan($1, 'Patient moved')`, [b.plan])
    expect(err).toMatch(/authenticator app/)
    expect((await db.query<{ status: string }>(`select status from public.treatment_plans where id = $1`, [b.plan])).rows[0].status).toBe('accepted')
    await rowsAs(db, fresh(doctor), `select public.cancel_treatment_plan($1, 'Patient moved')`, [b.plan])
    expect((await db.query<{ status: string }>(`select status from public.treatment_plans where id = $1`, [b.plan])).rows[0].status).toBe('cancelled')
  })

  it('a draft is deleted only after a fresh code', async () => {
    const b = await makeBoard(db, { id: doctor }, T.clinicId, anna, doctor)
    const none = await rowsAs<{ id: string }>(db, { id: doctor }, `delete from public.treatment_plans where id = $1 returning id`, [b.plan])
    expect(none).toEqual([])
    const done = await rowsAs<{ id: string }>(db, fresh(doctor), `delete from public.treatment_plans where id = $1 returning id`, [b.plan])
    expect(done).toEqual([{ id: b.plan }])
  })

  it('the read-only check passes', async () => {
    const res = await db.exec(check)
    const rows = res[res.length - 1].rows as { ok: boolean }[]
    expect(rows.length).toBeGreaterThan(3)
    expect(rows.every(r => r.ok)).toBe(true)
  })
})
