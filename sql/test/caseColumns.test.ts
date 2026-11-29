/** sql/157: jobs.case_meta, and the read-only check. */
import { describe, it, expect, beforeAll } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { PGlite } from '@electric-sql/pglite'
import { freshDb, createTenant, rowsAs, errorAs, SQL_DIR, type Tenant } from './harness'

let db: PGlite
let A: Tenant
let B: Tenant

beforeAll(async () => {
  db = await freshDb()
  A = await createTenant(db, 'Riga')
  B = await createTenant(db, 'Elsewhere')
}, 120_000)

describe('jobs.case_meta', () => {
  it('a clinic saves its own job\'s missing teeth; only an object is accepted', async () => {
    const job = (await rowsAs<{ id: string }>(db, { id: A.ownerId },
      `insert into public.jobs (clinic_id, patsient, status, case_meta) values ($1, 'P', 'disain', '{"missing":[25,26]}') returning id`, [A.clinicId]))[0].id
    expect((await db.query(`select case_meta from public.jobs where id = $1`, [job])).rows[0]).toEqual({ case_meta: { missing: [25, 26] } })
    expect(await errorAs(db, { id: A.ownerId }, `update public.jobs set case_meta = '[1]' where id = $1`, [job])).toMatch(/jobs_case_meta_valid/)
    expect(await rowsAs(db, { id: B.ownerId }, `update public.jobs set case_meta = '{}' where id = $1 returning 1`, [job])).toEqual([])
  })
})

describe('the read-only check (sql/maintenance/check-case-conversion.sql)', () => {
  it('runs, changes nothing, and finds the column', async () => {
    const sql = readFileSync(join(SQL_DIR, 'maintenance', 'check-case-conversion.sql'), 'utf8')
    expect(sql.replace(/--.*$/gm, '')).not.toMatch(/\b(insert|update|delete|create|alter|drop|grant|revoke|truncate)\b/i)
    const rows = (await db.exec(sql))[0].rows as { case_meta: boolean; items_without_type: number }[]
    expect(rows.length).toBeGreaterThan(0)
    expect(rows.every(r => r.case_meta)).toBe(true)
  })
})
