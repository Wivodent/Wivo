/**
 * sql/203: the lab's cost of a plan item as the doctor set it for this plan
 * (Kevin, 2026-12-04; T7). The column takes a cost of 0 or more; a new version
 * of an accepted plan carries it; the snapshot the patient is shown never
 * holds it.
 */
import { describe, expect, it, beforeAll } from 'vitest'
import type { PGlite } from '@electric-sql/pglite'
import { freshDb, createTenant, createUser, rowsAs, errorAs, grant, type Tenant, type Actor } from './harness'
import { makeBoard, freshAmr } from './planBoard'

let db: PGlite
let T: Tenant
let doctor: string
let anna: string
const fresh = (id: string, ago = 5): Actor => ({ id, claims: { amr: freshAmr(ago) } })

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

describe('the lab cost for this plan', () => {
  it('the doctor sets it on an item; a negative cost is refused; empty is the usual figure', async () => {
    const b = await makeBoard(db, { id: doctor }, T.clinicId, anna, doctor)
    const [{ id }] = await rowsAs<{ id: string }>(db, { id: doctor }, `select id from public.treatment_plan_items where plan_id = $1 order by sort limit 1`, [b.plan])
    await rowsAs(db, { id: doctor }, `update public.treatment_plan_items set lab_cost = 312.5 where id = $1 returning id`, [id])
    expect(await errorAs(db, { id: doctor }, `update public.treatment_plan_items set lab_cost = -1 where id = $1`, [id])).toMatch(/check/)
    await rowsAs(db, { id: doctor }, `update public.treatment_plan_items set lab_cost = null where id = $1 returning id`, [id])
  })

  it('a new version carries it; the patient\'s snapshot never holds it', async () => {
    const b = await makeBoard(db, { id: doctor }, T.clinicId, anna, doctor)
    await rowsAs(db, { id: doctor }, `update public.treatment_plan_items set lab_cost = 444.4 where plan_id = $1 returning id`, [b.plan])
    await rowsAs(db, { id: doctor }, `select public.present_treatment_plan($1)`, [b.plan])
    const { rows: snaps } = await db.query<{ data: unknown }>(`select data from public.treatment_plan_snapshots where plan_id = $1`, [b.plan])
    expect(snaps.length).toBeGreaterThan(0)
    for (const s of snaps) expect(JSON.stringify(s.data)).not.toMatch(/lab_cost|444\.4/)
    await rowsAs(db, fresh(doctor), `select public.accept_treatment_plan($1, $2, 'per_visit', null, true)`, [b.plan, b.option])
    const [{ v2 }] = await rowsAs<{ v2: string }>(db, fresh(doctor), `select public.new_treatment_plan_version($1) as v2`, [b.plan])
    const { rows } = await db.query<{ lab_cost: string | null }>(`select lab_cost::text from public.treatment_plan_items where plan_id = $1`, [v2])
    expect(rows.length).toBeGreaterThan(0)
    expect(rows.every(r => r.lab_cost === '444.40')).toBe(true)
  })
})

describe('sql/204: the incisal and cervical shades', () => {
  it('kept on the item (at most 12 characters); a new version carries them with the lab cost', async () => {
    const b = await makeBoard(db, { id: doctor }, T.clinicId, anna, doctor)
    await rowsAs(db, { id: doctor }, `update public.treatment_plan_items set shade_incisal = 'A1', shade_cervical = 'A3.5', lab_cost = 10 where plan_id = $1 returning id`, [b.plan])
    expect(await errorAs(db, { id: doctor }, `update public.treatment_plan_items set shade_incisal = repeat('x', 13) where plan_id = $1`, [b.plan])).toMatch(/check/)
    await rowsAs(db, { id: doctor }, `select public.present_treatment_plan($1)`, [b.plan])
    const { rows: snaps } = await db.query<{ data: unknown }>(`select data from public.treatment_plan_snapshots where plan_id = $1`, [b.plan])
    for (const s of snaps) expect(JSON.stringify(s.data)).not.toMatch(/shade_incisal|shade_cervical/)
    await rowsAs(db, fresh(doctor), `select public.accept_treatment_plan($1, $2, 'per_visit', null, true)`, [b.plan, b.option])
    const [{ v2 }] = await rowsAs<{ v2: string }>(db, fresh(doctor), `select public.new_treatment_plan_version($1) as v2`, [b.plan])
    const { rows } = await db.query<{ i: string; c: string; l: string }>(
      `select shade_incisal as i, shade_cervical as c, lab_cost::text as l from public.treatment_plan_items where plan_id = $1`, [v2])
    expect(rows.length).toBeGreaterThan(0)
    expect(rows.every(r => r.i === 'A1' && r.c === 'A3.5' && r.l === '10.00')).toBe(true)
  })
})
