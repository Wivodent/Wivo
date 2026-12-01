/**
 * sql/165: a patient-role login (none exists today) sees no visit of its
 * clinic and has no permission; owners and visit readers are as before.
 */
import { describe, it, expect, beforeAll } from 'vitest'
import type { PGlite } from '@electric-sql/pglite'
import { freshDb, createTenant, createUser, makeRow, rowsAs, grant, type Tenant } from './harness'

let db: PGlite
let A: Tenant
let visit: Record<string, unknown>

beforeAll(async () => {
  db = await freshDb()
  A = await createTenant(db, 'Tallinn')
  visit = await makeRow(db, 'visits', A)
}, 120_000)

async function member(role: 'worker' | 'patient', perms: string[] = []): Promise<string> {
  const id = await createUser(db, `Member ${role}`)
  await db.query(`update public.profiles set clinic_id = $1, role = $2 where id = $3`, [A.clinicId, role, id])
  if (perms.length) await grant(db, A, id, perms)
  return id
}

describe('sql/165: a patient-role login', () => {
  it('reads no visit of its clinic, and has no permission at all', async () => {
    const p = await member('patient')
    expect(await rowsAs(db, { id: p }, `select id from public.visits`)).toEqual([])
    expect(await rowsAs(db, { id: p }, `select public.has_perm('visits.read') as v`)).toEqual([{ v: false }])
    expect(await rowsAs(db, { id: p }, `update public.visits set markus = 'x' where id = $1 returning 1`, [visit.id])).toEqual([])
    expect(await rowsAs(db, { id: p }, `delete from public.visits where id = $1 returning 1`, [visit.id])).toEqual([])
  })

  it('even with visits.read granted by mistake', async () => {
    const p = await member('patient', ['visits.read', 'visits.write'])
    expect(await rowsAs(db, { id: p }, `select id from public.visits`)).toEqual([])
  })

  it('the owner and a worker with visits.read still read them', async () => {
    expect(await rowsAs(db, { id: A.ownerId }, `select id from public.visits where id = $1`, [visit.id])).toHaveLength(1)
    const w = await member('worker', ['visits.read'])
    expect(await rowsAs(db, { id: w }, `select id from public.visits where id = $1`, [visit.id])).toHaveLength(1)
    const none = await member('worker')
    expect(await rowsAs(db, { id: none }, `select id from public.visits`)).toEqual([])
  })
})
