/**
 * sql/185: step durations (docs/PLAN-STATS.md part 1) and the lab's working
 * hours.
 *
 * Realistic step rows written with their own times (as the flow writes them:
 * started_at, done_at, done_by, the audit entries of Undo done and Start):
 * durations within working hours across a weekend, calendar hours without the
 * setting, an undone attempt dropped (the redo from its own Start), a
 * combined node counted once with its item count, the bulk marks of sql/162
 * left out (and the wait after them unknown), outlier marking (10 working
 * days, and the 95th percentile of a group of 20 or more), who may read it
 * (stats.read, owners and admins; who did a step only for owners and admins;
 * no second factor, no permission, a patient login refused), another clinic
 * sees nothing, the steps waiting now, an older build's `calendar` write keeps
 * the setting, and the read-only check.
 */
import { describe, it, expect, beforeAll } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { PGlite } from '@electric-sql/pglite'
import { freshDb, createTenant, createUser, rowsAs, errorAs, grant, SQL_DIR, type Tenant } from './harness'
import { stepJob, stepAudit, setLabHours, type Item, type NodeSpec } from './stepRows'

const job = (T: Tenant, made: string, items: Item[], nodes: NodeSpec[]) => stepJob(db, T, made, items, nodes)
const audit = (T: Tenant, jobId: string, action: string, detail: Record<string, unknown>, at: string) => stepAudit(db, T, jobId, action, detail, at)
const setHours = (T: Tenant, hours: unknown, stepHours?: Record<string, number>) => setLabHours(db, T, hours, stepHours)

let db: PGlite
let A: Tenant
let B: Tenant
let mari: string
let jaan: string
let viewer: string
let admin: string
let plain: string

const HOURS = { days: [1, 2, 3, 4, 5], start: '08:00', end: '16:00' }
const CROWN = 'Crown'
const VENEER = 'Veneer'

interface Row {
  node_id: string; job_id: string | null; job_code: string | null; stage_key: string; kind: string; item_count: number; teeth: number
  person: string | null; started: boolean; redone: boolean
  work_hours: string | null; wait_hours: string | null; lead_hours: string | null
  work_outlier: boolean; wait_outlier: boolean; lead_outlier: boolean; calendar_hours: boolean
}
const durations = (actor: string, from = '2026-11-01', to = '2026-11-30') =>
  rowsAs<Row>(db, { id: actor }, `select * from public.step_durations($1::date, $2::date)`, [from, to])
const num = (v: string | null) => (v === null ? null : Number(v))

const ITEM = [{ id: 'a', too: CROWN, hambad: '11' }]
let weekend: { id: string; nodes: string[] }
let undone: { id: string; nodes: string[] }
let combined: { id: string; nodes: string[] }
let bulk: { id: string; nodes: string[] }

beforeAll(async () => {
  db = await freshDb()
  A = await createTenant(db, 'Riga lab')
  B = await createTenant(db, 'Other lab')
  mari = A.workerId
  jaan = await createUser(db, 'Jaan')
  viewer = await createUser(db, 'Viewer')
  admin = await createUser(db, 'Admin')
  plain = await createUser(db, 'Plain')
  for (const [id, orgRole] of [[jaan, 'technician'], [viewer, 'technician'], [admin, 'admin'], [plain, 'technician']] as const) {
    await db.query(`update public.profiles set clinic_id = $1, role = 'worker', org_role = $3 where id = $2`, [A.clinicId, id, orgRole])
  }
  await grant(db, A, viewer, ['stats.read'])
  await grant(db, A, plain, ['jobs.read'])
  await setHours(A, HOURS)

  // Made Friday 20 Nov 14:00; Design started Fri 15:00, done Monday 23 Nov 10:00.
  // Milling: done Mon 12:00, undone Mon 13:00, Start again Tue 09:00, done Tue 10:00.
  weekend = await job(A, '2026-11-20 14:00+02', ITEM, [
    { key: 'disain', pos: 0, items: ['a'], started: '2026-11-20 15:00+02', done: '2026-11-23 10:00+02', by: mari, people: [mari] },
    { key: 'freesimine', pos: 1, items: ['a'], started: '2026-11-23 11:00+02', done: '2026-11-24 10:00+02', by: jaan, people: [jaan] },
    { key: 'valmis', pos: 2, items: ['a'] },
  ])
  undone = weekend
  await audit(A, weekend.id, 'stage_start', { stage: 'freesimine', node: weekend.nodes[1], first: true }, '2026-11-23 11:00+02')
  await audit(A, weekend.id, 'stage_done', { stage: 'freesimine', node: weekend.nodes[1] }, '2026-11-23 12:00+02')
  await audit(A, weekend.id, 'stage_edit', { stage: 'freesimine', node: weekend.nodes[1], change: 'undone' }, '2026-11-23 13:00+02')
  await audit(A, weekend.id, 'stage_start', { stage: 'freesimine', node: weekend.nodes[1], first: false }, '2026-11-24 09:00+02')

  // Two crowns designed together (one node for both items), then each milled on its own.
  combined = await job(A, '2026-11-24 08:00+02', [{ id: 'a', too: CROWN, hambad: '11' }, { id: 'b', too: CROWN, hambad: '21,22' }], [
    { key: 'disain', pos: 0, items: ['a', 'b'], started: '2026-11-24 09:00+02', done: '2026-11-24 13:00+02', by: mari, people: [mari] },
    { key: 'freesimine', pos: 1, items: ['a'], done: '2026-11-24 15:00+02', by: jaan, people: [jaan] },
    { key: 'freesimine', pos: 2, items: ['b'], skipped: '2026-11-24 13:30+02' },
  ])

  // A job turned into a flow job: its first step marked done in bulk (sql/162, no done_by).
  bulk = await job(A, '2026-11-02 09:00+02', [{ id: 'a', too: VENEER, hambad: '12' }], [
    { key: 'disain', pos: 0, items: ['a'], done: '2026-11-10 09:00+02', by: null },
    { key: 'kihtimine', pos: 1, items: ['a'], started: '2026-11-10 10:00+02', done: '2026-11-10 12:00+02', by: jaan },
  ])
}, 120_000)

describe('working hours', () => {
  it('counts only the working days and hours, in the clinic\'s time', async () => {
    const h = JSON.stringify(HOURS)
    const { rows } = await db.query<{ fri_mon: string; inside: string; weekend: string; cal: string; day: string }>(
      `select public.lab_seconds('2026-11-20 15:00+02', '2026-11-23 10:00+02', $1::jsonb, 'Europe/Tallinn') as fri_mon,
              public.lab_seconds('2026-11-23 09:00+02', '2026-11-23 09:30+02', $1::jsonb, 'Europe/Tallinn') as inside,
              public.lab_seconds('2026-11-21 09:00+02', '2026-11-22 18:00+02', $1::jsonb, 'Europe/Tallinn') as weekend,
              public.lab_seconds('2026-11-20 15:00+02', '2026-11-23 10:00+02', null, 'Europe/Tallinn') as cal,
              public.lab_day_seconds($1::jsonb) as day`, [h])
    expect(Number(rows[0].fri_mon)).toBe(3 * 3600)
    expect(Number(rows[0].inside)).toBe(1800)
    expect(Number(rows[0].weekend)).toBe(0)
    expect(Number(rows[0].cal)).toBe(67 * 3600)
    expect(Number(rows[0].day)).toBe(8 * 3600)
  })

  it('adds working seconds over a weekend; calendar seconds without the setting', async () => {
    const h = JSON.stringify(HOURS)
    const { rows } = await db.query<{ a: Date; b: Date; c: Date; zero: Date }>(
      `select public.lab_add_seconds('2026-11-20 15:00+02', 3 * 3600, $1::jsonb, 'Europe/Tallinn') as a,
              public.lab_add_seconds('2026-11-21 12:00+02', 3600, $1::jsonb, 'Europe/Tallinn') as b,
              public.lab_add_seconds('2026-11-20 15:00+02', 3 * 3600, null, 'Europe/Tallinn') as c,
              public.lab_add_seconds('2026-11-21 12:00+02', 0, $1::jsonb, 'Europe/Tallinn') as zero`, [h])
    expect(rows[0].a.toISOString()).toBe('2026-11-23T08:00:00.000Z')  // Monday 10:00 Tallinn
    expect(rows[0].b.toISOString()).toBe('2026-11-23T07:00:00.000Z')  // Monday 09:00
    expect(rows[0].c.toISOString()).toBe('2026-11-20T16:00:00.000Z')
    expect(rows[0].zero.toISOString()).toBe('2026-11-21T10:00:00.000Z')
  })

  it('a setting that is not usable means calendar hours', async () => {
    const { rows } = await db.query<{ v: boolean }[]>(
      `select public.lab_hours_valid(x::jsonb) as v from unnest(array[
         '{"days":[1,2,3,4,5],"start":"08:00","end":"16:00"}', '{"days":[1],"start":"00:00","end":"24:00"}',
         '{"days":[],"start":"08:00","end":"16:00"}', '{"days":[8],"start":"08:00","end":"16:00"}',
         '{"days":[1],"start":"16:00","end":"08:00"}', '{"days":[1],"start":"8","end":"16:00"}', 'null', '"x"']) x`)
    expect(rows.map(r => (r as unknown as { v: boolean }).v)).toEqual([true, true, false, false, false, false, false, false])
  })
})

describe('step_durations', () => {
  it('Design across a weekend: 3 working hours of work, 1 of wait, 4 of lead', async () => {
    const rows = await durations(A.ownerId)
    const d = rows.find(r => r.node_id === weekend.nodes[0])!
    expect(d).toMatchObject({ stage_key: 'disain', kind: CROWN, item_count: 1, teeth: 1, person: mari, started: true, redone: false, calendar_hours: false })
    expect([num(d.work_hours), num(d.wait_hours), num(d.lead_hours)]).toEqual([3, 1, 4])
  })

  it('an undone attempt is dropped: the redo counts from its own Start, waiting from the undo', async () => {
    const rows = await durations(A.ownerId)
    const m = rows.find(r => r.node_id === undone.nodes[1])!
    expect(m).toMatchObject({ stage_key: 'freesimine', person: jaan, started: true, redone: true })
    // Undone Mon 13:00 -> Start Tue 09:00: Mon 13-16 + Tue 08-09 = 4 h; work Tue 09-10 = 1 h.
    expect([num(m.work_hours), num(m.wait_hours), num(m.lead_hours)]).toEqual([1, 4, 5])
    // The open Valmis step is not a done row.
    expect(rows.some(r => r.node_id === undone.nodes[2])).toBe(false)
  })

  it('a combined node is one row, with its item count and teeth; a skipped node is no row', async () => {
    const rows = await durations(A.ownerId)
    const mine = rows.filter(r => r.job_id === combined.id)
    expect(mine.map(r => [r.stage_key, r.kind, r.item_count, r.teeth])).toEqual([['disain', CROWN, 2, 3], ['freesimine', CROWN, 1, 1]])
    expect(num(mine[0].work_hours)).toBe(4)
    // Milling of crown a: never started, so no work time; it became now when the design was done.
    expect([num(mine[1].work_hours), num(mine[1].wait_hours), num(mine[1].lead_hours)]).toEqual([null, 2, 2])
    expect(mine[1].started).toBe(false)
  })

  it('the bulk marks of sql/162 are left out, and the wait after them is unknown', async () => {
    const rows = await durations(A.ownerId)
    const mine = rows.filter(r => r.job_id === bulk.id)
    expect(mine.map(r => r.stage_key)).toEqual(['kihtimine'])
    expect([num(mine[0].work_hours), mine[0].wait_hours, mine[0].lead_hours]).toEqual([2, null, null])
    expect(mine[0].kind).toBe(VENEER)
  })

  it('the period is the clinic\'s days, both ends included', async () => {
    const one = await durations(A.ownerId, '2026-11-23', '2026-11-23')
    expect(one.map(r => r.node_id)).toEqual([weekend.nodes[0]])
    expect(await durations(A.ownerId, '2026-12-01', '2026-12-31')).toEqual([])
  })

  it('without working hours: calendar hours, and it says so', async () => {
    await setHours(A, null)
    const rows = await durations(A.ownerId)
    const d = rows.find(r => r.node_id === weekend.nodes[0])!
    expect(d.calendar_hours).toBe(true)
    expect(num(d.work_hours)).toBe(67)
    await setHours(A, HOURS)
  })
})

describe('outliers', () => {
  it('longer than 10 working days is an outlier, kept in the rows', async () => {
    const long = await job(A, '2026-11-02 08:00+02', [{ id: 'a', too: 'Denture', hambad: '' }], [
      // 12 working days of 8 h: Mon 2 Nov 08:00 -> Wed 18 Nov 08:00.
      { key: 'kihtimine', pos: 0, items: ['a'], started: '2026-11-02 08:00+02', done: '2026-11-18 08:00+02', by: jaan },
    ])
    const r = (await durations(A.ownerId)).find(x => x.node_id === long.nodes[0])!
    expect(num(r.work_hours)).toBe(96)
    expect(r).toMatchObject({ work_outlier: true, lead_outlier: true, wait_outlier: false })
  })

  it('in a group of 20 or more, above its 95th percentile; a smaller group only by the 10 days', async () => {
    const made: string[] = []
    for (let i = 0; i < 24; i++) {
      const day = 2 + (i % 4)  // Mon 2 .. Thu 5 Nov
      const j = await job(A, `2026-11-0${day} 08:00+02`, [{ id: 'a', too: 'Inlay', hambad: '36' }], [
        { key: 'glasuur', pos: 0, items: ['a'], started: `2026-11-0${day} 09:00+02`, done: `2026-11-0${day} ${i === 23 ? '13' : '10'}:00+02`, by: mari },
      ])
      made.push(j.nodes[0])
    }
    const rows = (await durations(A.ownerId)).filter(r => made.includes(r.node_id))
    expect(rows).toHaveLength(24)
    expect(rows.filter(r => r.work_outlier).map(r => num(r.work_hours))).toEqual([4])
    // The small Design groups keep their longest value unmarked.
    expect((await durations(A.ownerId)).filter(r => r.stage_key === 'disain').some(r => r.work_outlier)).toBe(false)
  })
})

describe('who sees what', () => {
  it('stats.read without being an admin: the lab\'s numbers, never who or which job', async () => {
    const rows = await durations(viewer)
    expect(rows.length).toBeGreaterThan(5)
    expect(rows.every(r => r.person === null && r.job_id === null && r.job_code === null)).toBe(true)
    const d = rows.find(r => r.node_id === weekend.nodes[0])!
    expect(num(d.work_hours)).toBe(3)
  })

  it('an admin without the grant sees everything; the owner too', async () => {
    const rows = await durations(admin)
    expect(rows.find(r => r.node_id === weekend.nodes[0])).toMatchObject({ person: mari, job_id: weekend.id })
    expect((await durations(A.ownerId)).find(r => r.node_id === weekend.nodes[0])?.job_code).toMatch(/^T-/)
  })

  it('refused: a member without stats.read (even for their own steps), a password-only session, a patient login', async () => {
    expect(await errorAs(db, { id: mari }, `select * from public.step_durations()`)).toMatch(/No permission/)
    expect(await errorAs(db, { id: plain }, `select * from public.step_durations()`)).toMatch(/No permission/)
    expect(await errorAs(db, { id: A.ownerId, mfa: false }, `select * from public.step_durations()`)).toMatch(/second factor/)
    const patient = await createUser(db, 'Patient')
    await db.query(`update public.profiles set clinic_id = $1, role = 'patient' where id = $2`, [A.clinicId, patient])
    expect(await errorAs(db, { id: patient }, `select * from public.step_durations()`)).toMatch(/No permission/)
    expect(await errorAs(db, 'anon', `select * from public.step_durations()`)).not.toBeNull()
  })

  it('another clinic sees nothing of it: its owner gets its own (none)', async () => {
    expect(await durations(B.ownerId)).toEqual([])
    expect(await rowsAs(db, { id: B.ownerId }, `select * from public.waiting_steps()`)).toEqual([])
  })

  it('the internal functions are no one\'s to call', async () => {
    for (const sql of [
      `select * from public.step_duration_rows('${A.clinicId}', now() - interval '1 year', now())`,
      `select * from public.step_duration_marked('${A.clinicId}', now() - interval '1 year', now())`,
      `select public.lab_hours_of('${A.clinicId}')`,
      `select * from public.job_open_nodes('${weekend.id}')`,
    ]) expect(await errorAs(db, { id: A.ownerId }, sql)).toMatch(/permission denied/)
  })
})

describe('waiting_steps', () => {
  it('the current steps, the longest waiting first; people only for owners and admins', async () => {
    const owner = await rowsAs<{ node_id: string; stage_key: string; people: string[] | null; job_id: string | null; started: boolean; waiting_hours: string }>(
      db, { id: A.ownerId }, `select * from public.waiting_steps()`)
    const valmis = owner.find(r => r.node_id === weekend.nodes[2])!
    expect(valmis).toMatchObject({ stage_key: 'valmis', people: [], job_id: weekend.id, started: false })
    expect(Number(valmis.waiting_hours)).toBeGreaterThan(0)
    // Milling of crown b was skipped, Milling of a done: that job has nothing waiting.
    expect(owner.some(r => r.job_id === combined.id)).toBe(false)
    const asViewer = await rowsAs<{ people: string[] | null; job_id: string | null }>(db, { id: viewer }, `select * from public.waiting_steps()`)
    expect(asViewer.length).toBe(owner.length)
    expect(asViewer.every(r => r.people === null && r.job_id === null)).toBe(true)
  })
})

describe('a finished job made before the flow', () => {
  it('at its last step it waits for nothing', async () => {
    const id = (await db.query<{ id: string }>(
      `insert into public.jobs (clinic_id, patsient, status, work_items) values ($1, 'P', 'valmis', $2::jsonb) returning id`,
      [A.clinicId, JSON.stringify(ITEM)])).rows[0].id
    await db.query(`delete from public.job_stage where job_id = $1`, [id])
    for (const [i, key] of ['disain', 'valmis'].entries()) {
      await db.query(`insert into public.job_stage (org_id, job_id, stage_key, position) values ($1, $2, $3, $4)`, [A.clinicId, id, key, i])
    }
    const rows = await rowsAs<{ job_id: string | null }>(db, { id: A.ownerId }, `select * from public.waiting_steps()`)
    expect(rows.some(r => r.job_id === id)).toBe(false)
    await db.query(`update public.jobs set status = 'disain' where id = $1`, [id])
    const again = await rowsAs<{ job_id: string | null; stage_key: string }>(db, { id: A.ownerId }, `select * from public.waiting_steps()`)
    expect(again.filter(r => r.job_id === id).map(r => r.stage_key)).toEqual(['disain'])
  })
})

describe('the setting', () => {
  it('an older build writing `calendar` without the keys keeps them; a key sent is taken', async () => {
    await setHours(A, HOURS, { disain: 2 })
    await db.query(`update public.clinic_settings set calendar = '{"ajajoonAlgus": 8}'::jsonb where clinic_id = $1`, [A.clinicId])
    let cal = (await db.query<{ calendar: Record<string, unknown> }>(`select calendar from public.clinic_settings where clinic_id = $1`, [A.clinicId])).rows[0].calendar
    expect(cal).toEqual({ ajajoonAlgus: 8, labHours: HOURS, stepHours: { disain: 2 } })
    await db.query(`update public.clinic_settings set calendar = '{"ajajoonAlgus": 8, "labHours": null}'::jsonb where clinic_id = $1`, [A.clinicId])
    cal = (await db.query<{ calendar: Record<string, unknown> }>(`select calendar from public.clinic_settings where clinic_id = $1`, [A.clinicId])).rows[0].calendar
    expect(cal).toEqual({ ajajoonAlgus: 8, labHours: null, stepHours: { disain: 2 } })
    await setHours(A, HOURS)
  })
})

describe('the CSV export', () => {
  it('is an audited export kind', async () => {
    const rows = await rowsAs<{ id: number }>(db, { id: A.ownerId }, `select public.audit_export('step_durations', 3, '{"from": "2026-11-01"}'::jsonb) as id`)
    expect(rows[0].id).toBeTruthy()
  })
})

describe('the read-only check', () => {
  it('runs and every check is ok', async () => {
    const sql = readFileSync(join(SQL_DIR, 'maintenance', 'check-step-durations.sql'), 'utf8')
    const res = await db.query<{ check: string; ok: boolean }>(sql)
    expect(res.rows.length).toBeGreaterThan(3)
    for (const r of res.rows) expect(r, r.check).toMatchObject({ ok: true })
  })
})
