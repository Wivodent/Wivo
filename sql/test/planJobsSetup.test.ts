/**
 * sql/200 (test finding T5, Kevin 2026-12-04): a job linked to an accepted
 * plan tells the clinic's owners and admins once ("New job from plan"), and
 * plan_jobs() lists the jobs made from plans for the board's "needs setup".
 */
import { describe, expect, it, beforeAll } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { PGlite } from '@electric-sql/pglite'
import { freshDb, createTenant, createUser, rowsAs, errorAs, grant, type Tenant } from './harness'
import { makeBoard, type Board } from './planBoard'

const check = readFileSync(join(__dirname, '..', 'maintenance', 'check-plan-jobs-setup.sql'), 'utf8')

let db: PGlite
let T: Tenant
let other: Tenant
let doctor: string
let admin: string
let tech: string
let anna: string
let board: Board

const job = async (patient: string, work = 'Kroon') => (await db.query<{ id: string }>(
  `insert into public.jobs (clinic_id, patsient, patient_id, kuupaev, status, too, hambad, valmis_aeg)
   values ($1, 'Anna Aavik', $2, current_date, 'disain', $3, '21,22', timestamptz '2027-03-25 17:00:00+02') returning id`,
  [T.clinicId, patient, work])).rows[0].id
const notices = async (jobId: string) => (await db.query<{ user_id: string; detail: Record<string, unknown> }>(
  `select user_id::text, detail from public.notification where kind = 'plan_job' and job_id = $1 order by user_id`, [jobId])).rows

beforeAll(async () => {
  db = await freshDb()
  T = await createTenant(db, 'Riga')
  other = await createTenant(db, 'Elsewhere')
  const member = async (name: string, orgRole: string, perms: string[]) => {
    const id = await createUser(db, name)
    await db.query(`update public.profiles set clinic_id = $1, role = 'worker', org_role = $2 where id = $3`, [T.clinicId, orgRole, id])
    await grant(db, T, id, perms)
    return id
  }
  doctor = await member('Dr Kask', 'doctor', ['treatment_plans.read', 'treatment_plans.write', 'visits.read', 'jobs.read'])
  admin = await member('Admin Aas', 'admin', ['jobs.read'])
  tech = await member('Tech Tamm', 'technician', [])
  anna = (await db.query<{ id: string }>(`insert into public.patients (nimi, clinic_id) values ('Anna Aavik', $1) returning id`, [T.clinicId])).rows[0].id
  board = await makeBoard(db, { id: doctor }, T.clinicId, anna, doctor)
  await rowsAs(db, { id: doctor }, `select public.accept_treatment_plan($1, $2, 'per_visit', null, true)`, [board.plan, board.option])
}, 120_000)

describe('a plan job tells the assigners (sql/200)', () => {
  it('the owner and the admins hear it once, with the patient, the work and the due date; not the doctor who linked it, not a technician', async () => {
    const j = await job(anna)
    await rowsAs(db, { id: doctor }, `select public.link_plan_job($1, $2)`, [[board.steps['e21:0']], j])
    await rowsAs(db, { id: doctor }, `select public.link_plan_job($1, $2)`, [[board.steps['e21:1']], j])
    const rows = await notices(j)
    expect(rows.map(r => r.user_id).sort()).toEqual([T.ownerId, admin].sort())
    expect(rows[0].detail).toMatchObject({ patient: 'Anna Aavik', work: 'Kroon', plan: board.plan, version: 1 })
    expect(rows[0].detail.due).toBeTruthy()
    expect(rows.some(r => r.user_id === doctor || r.user_id === tech)).toBe(false)
  })

  it('plan_jobs(): the jobs made from plans, for anyone who may read jobs, only the own clinic\'s', async () => {
    const rows = await rowsAs<{ job_id: string; plan_id: string; version: number }>(db, { id: admin }, `select * from public.plan_jobs()`)
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({ plan_id: board.plan, version: 1 })
    expect(await rowsAs(db, { id: tech }, `select * from public.plan_jobs()`)).toEqual([])
    expect(await rowsAs(db, { id: other.ownerId }, `select * from public.plan_jobs()`)).toEqual([])
    expect(await errorAs(db, { id: other.ownerId }, `select public.link_plan_job($1, $2)`, [[board.steps['b35:0']], rows[0].job_id])).toMatch(/No such treatment plan/)
  })

  it('the read-only check passes', async () => {
    const res = await db.exec(check)
    const out = res[res.length - 1].rows as { ok: boolean }[]
    expect(out.length).toBeGreaterThan(4)
    expect(out.every(r => r.ok)).toBe(true)
  })
})
