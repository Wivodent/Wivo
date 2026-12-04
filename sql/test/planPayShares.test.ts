/**
 * sql/193: a treatment plan's visit types, waits in their own unit and
 * "Paid here" % per visit (treatment plan test feedback B3, D1, E1).
 *
 * - The schedule twin bills each visit its steps' shares, the rest at the
 *   last visit, as shared/plan/schedule.ts does (shared/plan/feedback.test.ts).
 * - Accepting refuses a treatment whose shares do not add up to 100, and
 *   books a visit with its own visit type.
 * - A new version copies the new columns; the freeze covers them.
 */
import { describe, expect, it, beforeAll } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { PGlite } from '@electric-sql/pglite'
import { freshDb, createTenant, createUser, rowsAs, errorAs, grant, SQL_DIR, type Tenant, type Actor } from './harness'
import { makeBoard, freshAmr, type Board } from './planBoard'

let db: PGlite
let T: Tenant
let doctor: string
let anna: string

const fresh = (id: string, ago = 5): Actor => ({ id, claims: { amr: freshAmr(ago) } })
const perVisit = async (option: string, deposit = 0): Promise<number[]> =>
  (await db.query<{ amount: string }>(`select amount::text from public.treatment_plan_schedule($1, 'per_visit', $2, 0, null) where kind = 'visit' order by seq`,
    [option, deposit])).rows.map(r => Number(r.amount))
const setPct = (b: Board, key: string, pct: number | null) =>
  rowsAs(db, { id: doctor }, `update public.treatment_plan_steps set pay_pct = $2 where id = $1 returning id`, [b.steps[key], pct])
const accept = (b: Board) =>
  rowsAs<{ r: Record<string, unknown> }>(db, fresh(doctor), `select public.accept_treatment_plan($1, $2, 'per_visit', null, true) as r`, [b.plan, b.option])
const present = (b: Board) => rowsAs(db, { id: doctor }, `select public.present_treatment_plan($1)`, [b.plan])

beforeAll(async () => {
  db = await freshDb()
  T = await createTenant(db, 'Riga')
  doctor = await createUser(db, 'Dr Kask')
  await db.query(`update public.profiles set clinic_id = $1, role = 'worker', org_role = 'doctor' where id = $2`, [T.clinicId, doctor])
  await grant(db, T, doctor, ['treatment_plans.read', 'treatment_plans.write', 'visits.read'])
  anna = (await db.query<{ id: string }>(`insert into public.patients (nimi, clinic_id) values ('Anna Aavik', $1) returning id`, [T.clinicId])).rows[0].id
  await db.query(`insert into public.clinic_settings (clinic_id, pricing) values ($1, $2::jsonb) on conflict (clinic_id) do update set pricing = excluded.pricing`,
    [T.clinicId, JSON.stringify({ planVisitTypes: { surgery: 'Kirurgia' } })])
}, 120_000)

describe('the schedule twin bills the shares (D1)', () => {
  it('rows saved before 193 bill as before: 1 178 / 0 / 988 / 798', async () => {
    const b = await makeBoard(db, { id: doctor }, T.clinicId, anna, doctor)
    expect(await perVisit(b.option)).toEqual([1178, 0, 988, 798])
  })

  it('the implant half at surgery, half at the scan', async () => {
    const b = await makeBoard(db, { id: doctor }, T.clinicId, anna, doctor)
    await setPct(b, 'i36:0', 50)
    await setPct(b, 'i36:1', 50)
    // (90 + 575) x 0.95, 575 x 0.95, 1 040 x 0.95, the rest.
    expect(await perVisit(b.option)).toEqual([631.75, 546.25, 988, 798])
    expect(Math.round((await perVisit(b.option, 500)).reduce((a, n) => a + n, 0) * 100) / 100).toBe(2464)
  })

  it('shares under 100: the rest at the last visit, and accepting refuses it', async () => {
    const b = await makeBoard(db, { id: doctor }, T.clinicId, anna, doctor)
    await setPct(b, 'i36:0', 50)
    await setPct(b, 'i36:1', 0)
    expect(await perVisit(b.option)).toEqual([631.75, 0, 988, 1344.25])
    await present(b)
    expect(await errorAs(db, fresh(doctor), `select public.accept_treatment_plan($1, $2, 'per_visit', null, true)`, [b.plan, b.option]))
      .toMatch(/add up to 100/)
    await setPct(b, 'i36:1', 50)
    expect((await accept(b))[0].r).toMatchObject({ visits_booked: 4 })
  })

  it('a share out of range is refused', async () => {
    const b = await makeBoard(db, { id: doctor }, T.clinicId, anna, doctor)
    expect(await errorAs(db, { id: doctor }, `update public.treatment_plan_steps set pay_pct = 101 where id = $1`, [b.steps['i36:0']])).toMatch(/check/)
    expect(await errorAs(db, { id: doctor }, `update public.treatment_plan_steps set wait_unit = 'years' where id = $1`, [b.steps['i36:1']])).toMatch(/check/)
  })
})

describe('accepting and a new version (B3, E1)', () => {
  it('a visit is booked with its own visit type, else the old mapping; v2 copies the columns; the freeze covers them', async () => {
    const b = await makeBoard(db, { id: doctor }, T.clinicId, anna, doctor)
    await rowsAs(db, { id: doctor }, `update public.treatment_plan_visits set visit_type = 'Implant surgery' where id = $1 returning id`, [b.visits[0]])
    await rowsAs(db, { id: doctor }, `update public.treatment_plan_steps set wait_unit = 'months', wait_n = 3 where id = $1 returning id`, [b.steps['i36:1']])
    await setPct(b, 'i36:0', 40)
    await setPct(b, 'i36:1', 60)
    await present(b)
    await accept(b)
    const { rows: types } = await db.query<{ tyyp: string | null }>(
      `select x.tyyp from public.treatment_plan_visits pv join public.visits x on x.id = pv.visit_id where pv.plan_id = $1 order by pv.day`, [b.plan])
    expect(types.map(t => t.tyyp)).toEqual(['Implant surgery', null, null, null])

    // Frozen: the new columns cannot change either.
    expect(await errorAs(db, { id: doctor }, `update public.treatment_plan_steps set pay_pct = 10 where id = $1`, [b.steps['i36:0']])).toMatch(/no longer be changed/)
    expect(await errorAs(db, { id: doctor }, `update public.treatment_plan_visits set visit_type = 'X' where id = $1`, [b.visits[1]])).toMatch(/no longer be changed/)

    const [{ v2 }] = await rowsAs<{ v2: string }>(db, fresh(doctor), `select public.new_treatment_plan_version($1) as v2`, [b.plan])
    const { rows: steps } = await db.query<{ pay_pct: string | null; wait_unit: string | null; wait_n: number | null }>(
      `select s.pay_pct::text, s.wait_unit, s.wait_n from public.treatment_plan_steps s join public.treatment_plan_items i on i.id = s.item_id
        where s.plan_id = $1 and i.service_id = 'implant' order by s.step_no`, [v2])
    expect(steps).toEqual([{ pay_pct: '40.00', wait_unit: null, wait_n: null }, { pay_pct: '60.00', wait_unit: 'months', wait_n: 3 }])
    const { rows: visits } = await db.query<{ visit_type: string | null }>(
      `select visit_type from public.treatment_plan_visits where plan_id = $1 order by day, seq`, [v2])
    expect(visits[0].visit_type).toBe('Implant surgery')
  })
})

describe('the read-only check (sql/maintenance/check-plan-pay-shares.sql)', () => {
  it('passes on a migrated database', async () => {
    const rows = (await db.query<{ check: string; ok: boolean }>(readFileSync(join(SQL_DIR, 'maintenance', 'check-plan-pay-shares.sql'), 'utf8'))).rows
    expect(rows.filter(r => !r.ok)).toEqual([])
    expect(rows.length).toBe(7)
  })
})
