/**
 * sql/188: a partner never sees which earlier work an item replaces
 * (CaseItem.replaces, "Replace the existing crown?" in Add Job). The link names
 * another job of the same patient, so it is not job information (the lawyer's
 * locked decision, sql/092): it is stripped from every partner path, the job's
 * work items and a remake's alike. The owner's lab keeps it.
 */
import { describe, it, expect, beforeAll } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { PGlite } from '@electric-sql/pglite'
import { freshDb, createTenant, rowsAs, grant, prepareMigration, type Tenant } from './harness'

let db: PGlite
let A: Tenant  // owns the patient and the jobs
let B: Tenant  // partner
let earlier: string
let shared: string

const check = readFileSync(join(__dirname, '..', 'maintenance', 'check-partner-no-replaced-work.sql'), 'utf8')

const EARLIER_CODE = 'TF-26-0003'

beforeAll(async () => {
  db = await freshDb()
  A = await createTenant(db, 'Owner lab')
  B = await createTenant(db, 'Partner lab')
  await grant(db, A, A.workerId, ['jobs.read', 'jobs.write'])
  await grant(db, B, B.workerId, ['jobs.read', 'jobs.write'])
  await db.query(
    `insert into public.partnership (org_a, org_b, status, roles, dpa_reference)
     values ($1, $2, 'active', array['design', 'surgery'], 'DPA')`, [A.clinicId, B.clinicId])
  const p = await db.query<{ id: string }>(
    `insert into public.patients (clinic_id, nimi) values ($1, 'Quilla Ostrander') returning id`, [A.clinicId])
  const patientId = p.rows[0].id
  const e = await db.query<{ id: string }>(
    `insert into public.jobs (clinic_id, patsient, patient_id, job_code, status, too, hambad, work_items)
     values ($1, 'Quilla Ostrander', $2, $3, 'valmis', 'Kroon', '13', $4) returning id`,
    [A.clinicId, patientId, EARLIER_CODE, JSON.stringify([{ id: 'i1', too: 'Kroon', hambad: '13', restoration: 'crown' }])])
  earlier = e.rows[0].id
  const link = [{ jobId: earlier, itemId: 'i1', teeth: [13], restoration: 'crown', jobCode: EARLIER_CODE }]
  const s = await db.query<{ id: string }>(
    `insert into public.jobs (clinic_id, patsient, patient_id, status, too, hambad, work_items, revisions)
     values ($1, 'Quilla Ostrander', $2, 'disain', 'Kroon', '13', $3, $4) returning id`,
    [A.clinicId, patientId,
     JSON.stringify([{ id: 'w1', too: 'Kroon', hambad: '13', restoration: 'crown', materjal: 'Zirconia', replaces: link }]),
     JSON.stringify([{ id: 'r1', ts: '2026-12-01', status: 'disain',
       work_items: [{ id: 'w2', too: 'Kroon', hambad: '13', restoration: 'crown', replaces: link }] }])])
  shared = s.rows[0].id
  await rowsAs(db, { id: A.ownerId }, `select public.share_job($1, $2, 'lab_work', 'design', array['disain', 'print'], null, true, 80)`,
    [shared, B.clinicId])
}, 120_000)

describe('a partner never sees replaces', () => {
  it('partner_job_view: the item is there, its link to the earlier job is not', async () => {
    const [row] = await rowsAs<{ work_items: Record<string, unknown>[]; revisions: { work_items: Record<string, unknown>[] }[] }>(
      db, { id: B.workerId }, `select work_items, revisions from public.partner_job_view where job_id = $1`, [shared])
    expect(row.work_items).toHaveLength(1)
    expect(row.work_items[0]).toMatchObject({ id: 'w1', too: 'Kroon', hambad: '13', restoration: 'crown', materjal: 'Zirconia' })
    expect(row.work_items[0]).not.toHaveProperty('replaces')
    expect(row.revisions[0].work_items[0]).toMatchObject({ id: 'w2', restoration: 'crown' })
    expect(row.revisions[0].work_items[0]).not.toHaveProperty('replaces')
  })

  it('nothing a partner can read names the earlier job, by id or by code', async () => {
    const reads = [
      await rowsAs(db, { id: B.workerId }, `select * from public.partner_jobs()`),
      await rowsAs(db, { id: B.workerId }, `select * from public.partner_job_view`),
      await rowsAs(db, { id: B.workerId }, `select * from public.open_partner_job($1)`, [shared]),
    ]
    for (const rows of reads) {
      expect(rows).toHaveLength(1)
      const text = JSON.stringify(rows)
      expect(text).not.toContain(earlier)
      expect(text).not.toContain(EARLIER_CODE)
      expect(text).not.toContain('replaces')
    }
  })

  it('the owner keeps the link, as stored', async () => {
    const [row] = await rowsAs<{ work_items: { replaces?: { jobId: string; jobCode: string }[] }[] }>(
      db, { id: A.ownerId }, `select work_items from public.jobs where id = $1`, [shared])
    expect(row.work_items[0].replaces).toEqual([{ jobId: earlier, itemId: 'i1', teeth: [13], restoration: 'crown', jobCode: EARLIER_CODE }])
  })

  it('the note and the designer are still stripped', async () => {
    const { rows } = await db.query<{ out: Record<string, unknown>[] }>(
      `select public.partner_work_items($1::jsonb) as out`,
      [JSON.stringify([{ id: 'w1', note: 'n', designed_by: A.ownerId, replaces: [], too: 'Kroon' }])])
    expect(rows[0].out).toEqual([{ id: 'w1', too: 'Kroon' }])
  })

  it('a shared job may still be saved with a link (it never reaches the partner, so the name guard has nothing to check)', async () => {
    const link = [{ jobId: earlier, itemId: 'i1', teeth: [13], restoration: 'crown', jobCode: 'Quilla crown' }]
    await rowsAs(db, { id: A.ownerId }, `update public.jobs set work_items = $2 where id = $1`,
      [shared, JSON.stringify([{ id: 'w1', too: 'Kroon', hambad: '13', restoration: 'crown', replaces: link }])])
    const [row] = await rowsAs<{ work_items: Record<string, unknown>[] }>(
      db, { id: B.workerId }, `select work_items from public.partner_job_view where job_id = $1`, [shared])
    expect(row.work_items[0]).not.toHaveProperty('replaces')
  })
})

describe('the read-only check (sql/maintenance/check-partner-no-replaced-work.sql)', () => {
  it('is all ok after sql/188 and changes nothing', async () => {
    expect(check).not.toMatch(/\b(insert|update|delete|alter|create|drop|grant|revoke)\b/i)
    const rows = (await db.query<{ check: string; ok: boolean }>(check)).rows
    expect(rows.length).toBe(5)
    expect(rows.filter(r => !r.ok)).toEqual([])
  })

  it('finds a database without sql/188', async () => {
    await db.exec(`create or replace function public.partner_work_items(p_items jsonb) returns jsonb language sql immutable
      set search_path = public as $$
        select coalesce(jsonb_agg(w - 'note' - 'designed_by'), '[]'::jsonb)
          from jsonb_array_elements(case when jsonb_typeof(p_items) = 'array' then p_items else '[]'::jsonb end) w $$`)
    try {
      const rows = (await db.query<{ check: string; ok: boolean }>(check)).rows
      expect(rows.filter(r => !r.ok).map(r => r.check)).toEqual([
        'partner_work_items() strips replaces', 'an item with replaces comes out without it', 'a remake\'s work items too'])
    } finally {
      await db.exec(prepareMigration(readFileSync(join(__dirname, '..', '188_partner_no_replaced_work.sql'), 'utf8')))
    }
  })
})
