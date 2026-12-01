/**
 * sql/166: "Link old jobs" links exactly the ticked jobs that are this
 * clinic's, unlinked and written with this patient's name; nothing by name on
 * its own; one audit entry with the job ids and never a name.
 */
import { describe, it, expect, beforeAll } from 'vitest'
import type { PGlite } from '@electric-sql/pglite'
import { freshDb, createTenant, createUser, rowsAs, errorAs, grant, type Tenant } from './harness'

let db: PGlite
let A: Tenant
let B: Tenant
let anna: string
let other: string

async function job(t: Tenant, patsient: string, patient_id: string | null = null): Promise<string> {
  const { rows } = await db.query<{ id: string }>(
    `insert into public.jobs (clinic_id, patsient, patient_id, kuupaev, status) values ($1, $2, $3, current_date, 'disain') returning id`, [t.clinicId, patsient, patient_id])
  return rows[0].id
}
async function patient(t: Tenant, nimi: string): Promise<string> {
  const { rows } = await db.query<{ id: string }>(`insert into public.patients (clinic_id, nimi) values ($1, $2) returning id`, [t.clinicId, nimi])
  return rows[0].id
}

beforeAll(async () => {
  db = await freshDb()
  A = await createTenant(db, 'Tallinn')
  B = await createTenant(db, 'Riga')
  anna = await patient(A, 'Anna Aavik')
  other = await patient(A, 'Mari Tamm')
}, 120_000)

describe('sql/166: link_patient_jobs', () => {
  it('links the ticked jobs that are unlinked, of this clinic and in her name; nothing else', async () => {
    const mine1 = await job(A, 'Anna Aavik')
    const mine2 = await job(A, '  anna aavik ')
    const untouched = await job(A, 'Anna Aavik')
    const otherName = await job(A, 'Mari Tamm')
    const linkedElsewhere = await job(A, 'Anna Aavik', other)
    const otherClinic = await job(B, 'Anna Aavik')
    const [{ n }] = await rowsAs<{ n: number }>(db, { id: A.ownerId }, `select public.link_patient_jobs($1, $2) as n`,
      [anna, [mine1, mine2, otherName, linkedElsewhere, otherClinic]])
    expect(n).toBe(2)
    const { rows } = await db.query<{ id: string; patient_id: string | null }>(`select id, patient_id from public.jobs where id = any($1)`,
      [[mine1, mine2, untouched, otherName, linkedElsewhere, otherClinic]])
    const by = Object.fromEntries(rows.map(r => [r.id, r.patient_id]))
    expect(by[mine1]).toBe(anna)
    expect(by[mine2]).toBe(anna)
    expect(by[untouched]).toBeNull()
    expect(by[otherName]).toBeNull()
    expect(by[linkedElsewhere]).toBe(other)
    expect(by[otherClinic]).toBeNull()
  })

  it('one audit entry on the patient: how many and which jobs, never a name', async () => {
    const { rows } = await db.query<{ action: string; object: string; detail: Record<string, unknown> }>(
      `select action, object, detail from public.audit_log where org_id = $1 and action = 'link_jobs'`, [A.clinicId])
    expect(rows).toHaveLength(1)
    expect(rows[0].object).toBe(`patient:${anna}`)
    expect(rows[0].detail.jobs).toBe(2)
    expect(JSON.stringify(rows[0].detail)).not.toMatch(/Anna|Aavik/i)
  })

  it('needs patients.write and jobs.write, and a patient of the caller\'s clinic', async () => {
    const j = await job(A, 'Anna Aavik')
    const w = await createUser(db, 'Reader')
    await db.query(`update public.profiles set clinic_id = $1, role = 'worker' where id = $2`, [A.clinicId, w])
    await grant(db, A, w, ['patients.read', 'jobs.read'])
    expect(await errorAs(db, { id: w }, `select public.link_patient_jobs($1, $2)`, [anna, [j]])).toMatch(/Not allowed/)
    expect(await errorAs(db, { id: B.ownerId }, `select public.link_patient_jobs($1, $2)`, [anna, [j]])).toMatch(/Patient not found/)
  })
})
