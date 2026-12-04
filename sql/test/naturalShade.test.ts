/**
 * sql/201 (smile preview v1, Kevin 2026-12-04): the natural shade on the
 * patient's mouth record. A VITA code, read and written as the rest of the
 * patient (patients.read / patients.write), never another clinic's, recorded
 * in the audit log by its value. No skin tone or face is stored on a patient.
 */
import { describe, expect, it, beforeAll } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { PGlite } from '@electric-sql/pglite'
import { freshDb, createTenant, createUser, rowsAs, errorAs, grant, type Tenant } from './harness'

const check = readFileSync(join(__dirname, '..', 'maintenance', 'check-natural-shade.sql'), 'utf8')

let db: PGlite
let A: Tenant
let B: Tenant
let doctor: string
let reader: string
let patient: string

beforeAll(async () => {
  db = await freshDb()
  A = await createTenant(db, 'Riga')
  B = await createTenant(db, 'Elsewhere')
  const member = async (name: string, perms: string[]) => {
    const id = await createUser(db, name)
    await db.query(`update public.profiles set clinic_id = $1, role = 'worker', org_role = 'doctor' where id = $2`, [A.clinicId, id])
    await grant(db, A, id, perms)
    return id
  }
  doctor = await member('Dr Kask', ['patients.read', 'patients.write'])
  reader = await member('Reader', ['patients.read'])
  patient = (await rowsAs<{ id: string }>(db, { id: doctor },
    `insert into public.patients (clinic_id, nimi) values ($1, 'Mari Maasikas') returning id`, [A.clinicId]))[0].id
}, 120_000)

describe('the natural shade (sql/201)', () => {
  it('patients.write records it, patients.read reads it; not recorded is null', async () => {
    expect((await rowsAs<{ natural_shade: string | null }>(db, { id: reader }, `select natural_shade from public.patients where id = $1`, [patient]))[0].natural_shade).toBeNull()
    await rowsAs(db, { id: doctor }, `update public.patients set natural_shade = 'A3.5' where id = $1`, [patient])
    expect((await rowsAs<{ natural_shade: string }>(db, { id: reader }, `select natural_shade from public.patients where id = $1`, [patient]))[0].natural_shade).toBe('A3.5')
    expect(await rowsAs(db, { id: reader }, `update public.patients set natural_shade = 'A1' where id = $1 returning 1`, [patient])).toEqual([])
  })

  it('only a VITA code: no free text, no D1, no A2.5', async () => {
    for (const ok of ['A1', 'A4', 'B2', 'C4', 'D2', 'D4', 'BL1', 'BL4']) {
      await rowsAs(db, { id: doctor }, `update public.patients set natural_shade = $2 where id = $1`, [patient, ok])
    }
    for (const bad of ['D1', 'A2.5', 'A3,5', 'a2', 'A2 ', 'BL5', 'quite white']) {
      expect(await errorAs(db, { id: doctor }, `update public.patients set natural_shade = $2 where id = $1`, [patient, bad]), bad).toMatch(/patients_natural_shade_valid/)
    }
  })

  it('another clinic neither reads nor writes it', async () => {
    expect(await rowsAs(db, { id: B.ownerId }, `select natural_shade from public.patients where id = $1`, [patient])).toEqual([])
    expect(await rowsAs(db, { id: B.ownerId }, `update public.patients set natural_shade = 'A1' where id = $1 returning 1`, [patient])).toEqual([])
  })

  it('a change is in the audit log with its value', async () => {
    await rowsAs(db, { id: doctor }, `update public.patients set natural_shade = 'B1' where id = $1`, [patient])
    const rows = (await db.query<{ detail: unknown }>(
      `select detail from public.audit_log where object = 'patient:' || $1 order by at desc limit 5`, [patient])).rows
    expect(JSON.stringify(rows.map(r => r.detail))).toContain('B1')
  })

  it('the read-only check passes', async () => {
    const res = await db.exec(check)
    const out = res[res.length - 1].rows as { ok: boolean }[]
    expect(out.length).toBeGreaterThan(5)
    expect(out.every(r => r.ok)).toBe(true)
  })
})
