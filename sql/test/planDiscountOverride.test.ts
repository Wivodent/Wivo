/**
 * sql/199 (test finding T1, Kevin 2026-12-04): the package discount is at
 * most the clinic's "Most a doctor may give" (pricing planDiscountMaxPct, 10
 * when not set). The owner and an admin may go above it after giving a short
 * reason, and that is audited; everyone else stays capped.
 */
import { describe, expect, it, beforeAll } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { PGlite } from '@electric-sql/pglite'
import { freshDb, createTenant, createUser, rowsAs, errorAs, grant, type Tenant } from './harness'

const check = readFileSync(join(__dirname, '..', 'maintenance', 'check-plan-discount-override.sql'), 'utf8')

let db: PGlite
let T: Tenant
let doctor: string
let admin: string
let plan: string
let anna: string

const settings = (pricing: Record<string, unknown>) => db.query(
  `insert into public.clinic_settings (clinic_id, pricing) values ($1, $2::jsonb) on conflict (clinic_id) do update set pricing = excluded.pricing`,
  [T.clinicId, JSON.stringify(pricing)])
const newPlan = async (who: string) => (await rowsAs<{ id: string }>(db, { id: who },
  `insert into public.treatment_plans (org_id, patient_id, doctor_id, title) values ($1, $2, $3, 'Front') returning id`, [T.clinicId, anna, doctor]))[0].id
const option = (who: string, pct: number, reason: string | null = null, label = 'A', p = plan) => rowsAs<{ id: string }>(db, { id: who },
  `insert into public.treatment_plan_options (org_id, plan_id, label, discount_pct, discount_reason) values ($1, $2, $3, $4, $5) returning id`,
  [T.clinicId, p, label, pct, reason])
const overs = async () => (await db.query<{ detail: Record<string, unknown>; actor: string }>(
  `select detail, user_id::text as actor from public.audit_log where action = 'plan_discount_over' order by at`)).rows

beforeAll(async () => {
  db = await freshDb()
  T = await createTenant(db, 'Riga')
  const member = async (name: string, orgRole: string) => {
    const id = await createUser(db, name)
    await db.query(`update public.profiles set clinic_id = $1, role = 'worker', org_role = $2 where id = $3`, [T.clinicId, orgRole, id])
    await grant(db, T, id, ['treatment_plans.read', 'treatment_plans.write'])
    return id
  }
  doctor = await member('Dr Kask', 'doctor')
  admin = await member('Admin Aas', 'admin')
  anna = (await db.query<{ id: string }>(`insert into public.patients (nimi, clinic_id) values ('Anna Aavik', $1) returning id`, [T.clinicId])).rows[0].id
  await settings({})
  plan = await newPlan(doctor)
}, 120_000)

describe('the package discount cap (sql/199)', () => {
  it('a doctor gives up to the cap (10 % when not set), not above, with a reason or without', async () => {
    const [a] = await option(doctor, 10)
    expect(a.id).toBeTruthy()
    expect(await errorAs(db, { id: doctor }, `update public.treatment_plan_options set discount_pct = 12 where id = $1`, [a.id])).toMatch(/at most 10 %/)
    expect(await errorAs(db, { id: doctor }, `update public.treatment_plan_options set discount_pct = 12, discount_reason = 'Old friend' where id = $1`, [a.id])).toMatch(/at most 10 %/)
    await settings({ planDiscountMaxPct: 15 })
    await rowsAs(db, { id: doctor }, `update public.treatment_plan_options set discount_pct = 15 where id = $1`, [a.id])
    await settings({})
    expect(await overs()).toEqual([])
  })

  it('an admin or the owner goes above it with a short reason, audited with who, the option and the reason', async () => {
    expect(await errorAs(db, { id: admin }, `insert into public.treatment_plan_options (org_id, plan_id, label, discount_pct) values ($1, $2, 'B', 20)`, [T.clinicId, plan]))
      .toMatch(/short reason/)
    expect(await errorAs(db, { id: admin }, `insert into public.treatment_plan_options (org_id, plan_id, label, discount_pct, discount_reason) values ($1, $2, 'B', 20, ' x ')`, [T.clinicId, plan]))
      .toMatch(/discount_reason_len|check constraint/)
    const [b] = await option(admin, 20, 'Staff member', 'B')
    await grant(db, T, T.ownerId, ['treatment_plans.read', 'treatment_plans.write'])
    await option(T.ownerId, 25, 'Long treatment, loyal patient', 'C')
    const rows = await overs()
    expect(rows.map(r => [r.actor, r.detail.label, Number(r.detail.pct), Number(r.detail.max), r.detail.reason])).toEqual([
      [admin, 'B', 20, 10, 'Staff member'], [T.ownerId, 'C', 25, 10, 'Long treatment, loyal patient']])
    expect(rows[0].detail.option).toBe(b.id)
  })

  it('saving the same option again (a title, the same discount) is not checked or audited again', async () => {
    const { rows: [b] } = await db.query<{ id: string }>(`select id from public.treatment_plan_options where plan_id = $1 and label = 'B'`, [plan])
    await rowsAs(db, { id: doctor }, `update public.treatment_plan_options set title = 'Staff' where id = $1`, [b.id])
    await rowsAs(db, { id: doctor },
      `insert into public.treatment_plan_options (id, org_id, plan_id, label, discount_pct, discount_reason) values ($1, $2, $3, 'B', 20, 'Staff member')
       on conflict (id) do update set discount_pct = excluded.discount_pct, discount_reason = excluded.discount_reason, title = 'Staff again'`, [b.id, T.clinicId, plan])
    expect(await overs()).toHaveLength(2)
    expect(await errorAs(db, { id: doctor }, `update public.treatment_plan_options set discount_pct = 22 where id = $1`, [b.id])).toMatch(/at most 10 %/)
  })

  it('a new version copies an option above the cap (a plan function)', async () => {
    const { rows: [b] } = await db.query<{ id: string }>(`select id from public.treatment_plan_options where plan_id = $1 and label = 'B'`, [plan])
    await db.exec('begin')
    await db.query(`select set_config('wivo.plan_fn', 'on', true)`)
    await db.query(`insert into public.treatment_plan_options (org_id, plan_id, label, discount_pct) values ($1, $2, 'D', 30)`, [T.clinicId, plan])
    await db.exec('commit')
    expect(b.id).toBeTruthy()
    expect(await overs()).toHaveLength(2)
  })

  it('the read-only check passes', async () => {
    const res = await db.exec(check)
    const out = res[res.length - 1].rows as { ok: boolean }[]
    expect(out.length).toBeGreaterThan(5)
    expect(out.every(r => r.ok)).toBe(true)
  })
})
