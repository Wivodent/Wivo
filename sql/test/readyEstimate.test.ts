/**
 * sql/186: the ready-date estimate (docs/PLAN-STATS.md part 2).
 *
 * The lab's history (five designs by Mari of 2, 2, 2, 3 and 3 hours, five
 * millings by Jaan of 1, 1, 1, 1 and 2 hours, five layerings nobody started
 * that took 4 hours from becoming current), then open jobs: the walk along a
 * job's path, the person's queue (only the current steps that became
 * current earlier), the 80th percentile as "at the latest", a step with no
 * history and no "usually takes" (no date), the Settings fallback, lead time
 * where nobody presses Start (no queue added), a step with nobody on it (the
 * lab's usual wait), working hours, a job made before the flow, who may ask
 * (owners and admins only), another clinic's job, and the read-only check.
 */
import { describe, it, expect, beforeAll } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { PGlite } from '@electric-sql/pglite'
import { freshDb, createTenant, createUser, rowsAs, errorAs, grant, SQL_DIR, type Tenant } from './harness'
import { stepJob, setLabHours, type Item } from './stepRows'

let db: PGlite
let A: Tenant
let B: Tenant
let mari: string
let jaan: string
let viewer: string
let admin: string

const HOURS = { days: [1, 2, 3, 4, 5], start: '08:00', end: '16:00' }
const CROWN: Item[] = [{ id: 'a', too: 'Crown', hambad: '11' }]
const H = 3600

/** A moment in the clinic's time on a day (yyyy-mm-dd) at hh:mm. */
async function at(day: string, time: string): Promise<string> {
  return (await db.query<{ t: string }>(`select ((($1::date + $2::time) at time zone 'Europe/Tallinn'))::text as t`, [day, time])).rows[0].t
}
/** now() moved back by some hours. */
async function ago(hours: number): Promise<string> {
  return (await db.query<{ t: string }>(`select (now() - make_interval(secs => $1::float8))::text as t`, [hours * H])).rows[0].t
}

interface Est {
  job_id: string; open_steps: number; from_work: number; from_lead: number; from_usual: number; unknown_steps: number
  calendar_hours: boolean; due_at: Date | null; has_date: boolean; secs: number | null; latest_secs: number | null
}
/** The estimates, with their distance from now() in the same query (calendar hours). */
const estimates = (actor: string, jobs: string[]) => rowsAs<Est>(db, { id: actor },
  `select e.job_id, e.open_steps, e.from_work, e.from_lead, e.from_usual, e.unknown_steps, e.calendar_hours, e.due_at,
          e.estimate_at is not null as has_date,
          round(extract(epoch from (e.estimate_at - now())))::int as secs,
          round(extract(epoch from (e.latest_at - now())))::int as latest_secs
     from public.ready_estimates($1::uuid[]) e`, [jobs])
/** A job out of the way (deleted), so the next test's queues are as before. */
const drop = (id: string) => db.query(`update public.jobs set deleted_at = now() where id = $1`, [id])
const one = async (actor: string, job: string) => (await estimates(actor, [job]))[0]

let Q: { id: string; nodes: string[] }
let X: { id: string; nodes: string[] }

beforeAll(async () => {
  db = await freshDb()
  A = await createTenant(db, 'Riga lab')
  B = await createTenant(db, 'Other lab')
  mari = A.workerId
  jaan = await createUser(db, 'Jaan')
  viewer = await createUser(db, 'Viewer')
  admin = await createUser(db, 'Admin')
  for (const [id, orgRole] of [[jaan, 'technician'], [viewer, 'technician'], [admin, 'admin']] as const) {
    await db.query(`update public.profiles set clinic_id = $1, role = 'worker', org_role = $3 where id = $2`, [A.clinicId, id, orgRole])
  }
  await grant(db, A, viewer, ['stats.read'])
  await setLabHours(db, A, null)

  // The history: a working week at least two weeks back (Monday to Friday), inside working hours.
  const monday = (await db.query<{ d: string }>(
    `select (date_trunc('week', now() at time zone 'Europe/Tallinn')::date - 14)::text as d`)).rows[0].d
  const days = (await db.query<{ d: string }>(`select (($1::date + i))::text as d from generate_series(0, 4) i`, [monday])).rows.map(r => r.d)
  const designEnd = ['11:00', '11:00', '11:00', '12:00', '12:00']
  const millEnd = ['14:00', '14:00', '14:00', '14:00', '15:00']
  for (const [i, d] of days.entries()) {
    await stepJob(db, A, await at(d, '08:30'), CROWN, [
      { key: 'disain', pos: 0, items: ['a'], started: await at(d, '09:00'), done: await at(d, designEnd[i]), by: mari, people: [mari] },
      { key: 'freesimine', pos: 1, items: ['a'], started: await at(d, '13:00'), done: await at(d, millEnd[i]), by: jaan, people: [jaan] },
    ])
    // Layering nobody started: 4 hours from becoming current to done.
    await stepJob(db, A, await at(d, '09:00'), CROWN, [
      { key: 'kihtimine', pos: 0, items: ['a'], done: await at(d, '13:00'), by: jaan, people: [jaan] },
    ])
  }

  // Q became current two days ago, X an hour ago: both wait for Mari's design.
  const flow = (people: boolean) => [
    { key: 'disain', pos: 0, items: ['a'], people: people ? [mari] : [] },
    { key: 'freesimine', pos: 1, items: ['a'], people: [jaan] },
    { key: 'valmis', pos: 2, items: ['a'] },
  ]
  Q = await stepJob(db, A, await ago(48), CROWN, flow(true), '2030-01-01 12:00+02')
  X = await stepJob(db, A, await ago(1), CROWN, flow(true), await ago(-2))
}, 120_000)

describe('the estimate', () => {
  it('a step with no history and no "usually takes" gives no date, and says so', async () => {
    const e = await one(A.ownerId, Q.id)
    expect(e).toMatchObject({ open_steps: 3, from_work: 2, unknown_steps: 1, has_date: false, calendar_hours: true })
  })

  it('with "usually takes" for Valmis: the walk along the path, the median and the 80th percentile', async () => {
    await setLabHours(db, A, null, { valmis: 0.5 })
    const e = await one(A.ownerId, Q.id)
    // Design 2 h (Mari, median of 2,2,2,3,3) + Milling 1 h (Jaan) + Valmis 0.5 h; at the latest 3 + 1.2 + 0.5.
    expect(e).toMatchObject({ open_steps: 3, from_work: 2, from_usual: 1, unknown_steps: 0, has_date: true })
    expect(e.secs).toBe(3.5 * H)
    expect(e.latest_secs).toBe(4.7 * H)
    expect(new Date(e.due_at!).toISOString()).toBe('2030-01-01T10:00:00.000Z')
  })

  it('the queue: X waits for the design Mari has had longer (Q); Q does not wait for X', async () => {
    const [q, x] = [await one(A.ownerId, Q.id), await one(A.ownerId, X.id)]
    expect(q.secs).toBe(3.5 * H)
    expect(x.secs).toBe(5.5 * H)
    expect(x.latest_secs).toBe(7.7 * H)
    // Both at once, as the board asks: the same answers.
    const both = await estimates(A.ownerId, [Q.id, X.id])
    expect(both.map(r => [r.job_id, r.secs]).sort()).toEqual([[Q.id, 3.5 * H], [X.id, 5.5 * H]].sort())
  })

  it('where nobody presses Start: the lab\'s lead time, less what the step has already waited, no queue added', async () => {
    const L = await stepJob(db, A, await ago(1), CROWN, [{ key: 'kihtimine', pos: 0, items: ['a'], people: [jaan] }])
    const e = await one(A.ownerId, L.id)
    expect(e).toMatchObject({ open_steps: 1, from_lead: 1, from_work: 0, has_date: true })
    expect(e.secs).toBe(3 * H)
    await drop(L.id)
  })

  it('a step with nobody on it: the lab\'s usual wait for the step instead of a queue', async () => {
    const N = await stepJob(db, A, await ago(0.25), CROWN, [{ key: 'disain', pos: 0, items: ['a'] }])
    const e = await one(A.ownerId, N.id)
    // The designs waited 0.5 h from becoming current to Start; this one has waited 0.25 h.
    expect(e.secs).toBe(2.25 * H)
  })

  it('a started step counts only what is left of it', async () => {
    const S = await stepJob(db, A, await ago(3), CROWN, [{ key: 'freesimine', pos: 0, items: ['a'], people: [jaan], started: await ago(0.5) }])
    // Jaan's milling takes 1 h; started half an hour ago. Nothing in front of it on Jaan's list became current earlier than 3 h ago.
    const e = await one(A.ownerId, S.id)
    expect(e.secs).toBe(0.5 * H)
    await drop(S.id)
  })

  it('a job with every step done has no open steps and no date', async () => {
    const D = await stepJob(db, A, await ago(5), CROWN, [{ key: 'disain', pos: 0, items: ['a'], started: await ago(4), done: await ago(3), by: mari }])
    expect(await one(A.ownerId, D.id)).toMatchObject({ open_steps: 0, has_date: false })
  })

  it('a job made before the flow is ready at its last step: the steps before it are the walk', async () => {
    const id = (await db.query<{ id: string }>(
      `insert into public.jobs (clinic_id, patsient, status, work_items, created_at) values ($1, 'P', 'freesimine', $2::jsonb, now() - interval '1 hour') returning id`,
      [A.clinicId, JSON.stringify(CROWN)])).rows[0].id
    await db.query(`delete from public.job_stage where job_id = $1`, [id])
    for (const [i, key] of ['disain', 'freesimine', 'valmis'].entries()) {
      await db.query(`insert into public.job_stage (org_id, job_id, stage_key, position, created_at) values ($1, $2, $3, $4, now() - interval '1 hour')`,
        [A.clinicId, id, key, i])
    }
    // At Milling (nobody on it): Milling by anyone, 1 h; the lab's usual wait for milling (made 08:30, design done 11:00, start 13:00: 2 h) less the hour it has waited.
    const e = await one(A.ownerId, id)
    expect(e).toMatchObject({ open_steps: 1, from_work: 1 })
    expect(e.secs).toBe(2 * H)
  })

  it('in working hours: the same hours turned into a date by the lab\'s days', async () => {
    await setLabHours(db, A, HOURS, { valmis: 0.5 })
    const rows = await rowsAs<{ same: boolean; cal: boolean }>(db, { id: A.ownerId },
      `select e.estimate_at = public.lab_add_seconds(now(), 3.5 * 3600, $2::jsonb, 'Europe/Tallinn') as same, e.calendar_hours as cal
         from public.job_ready_estimate($1) e`, [Q.id, JSON.stringify(HOURS)])
    expect(rows[0]).toEqual({ same: true, cal: false })
    await setLabHours(db, A, null, { valmis: 0.5 })
  })
})

describe('who may ask', () => {
  it('owners and admins; nobody else, stats.read or not', async () => {
    expect((await one(admin, Q.id)).secs).toBe(3.5 * H)
    expect(await errorAs(db, { id: viewer }, `select * from public.ready_estimates($1::uuid[])`, [[Q.id]])).toMatch(/Only owners and admins/)
    expect(await errorAs(db, { id: mari }, `select * from public.job_ready_estimate($1)`, [Q.id])).toMatch(/Only owners and admins/)
    expect(await errorAs(db, { id: A.ownerId, mfa: false }, `select * from public.job_ready_estimate($1)`, [Q.id])).toMatch(/second factor/)
    expect(await errorAs(db, 'anon', `select * from public.job_ready_estimate($1)`, [Q.id])).not.toBeNull()
  })

  it('another clinic\'s owner gets nothing for this clinic\'s jobs', async () => {
    expect(await estimates(B.ownerId, [Q.id, X.id])).toEqual([])
  })

  it('the helpers are nobody\'s to call', async () => {
    expect(await errorAs(db, { id: A.ownerId }, `select * from public.ready_expected('{}'::jsonb, '{}'::jsonb, 'disain', 'Crown', 1, null)`)).toMatch(/permission denied/)
  })

  it('at most 500 jobs at once', async () => {
    const many = Array.from({ length: 501 }, () => Q.id)
    expect(await errorAs(db, { id: A.ownerId }, `select * from public.ready_estimates($1::uuid[])`, [many])).toMatch(/At most 500/)
  })
})

describe('the read-only check', () => {
  it('runs and every check is ok', async () => {
    const sql = readFileSync(join(SQL_DIR, 'maintenance', 'check-ready-estimate.sql'), 'utf8')
    const res = await db.query<{ check: string; ok: boolean }>(sql)
    expect(res.rows.length).toBeGreaterThan(2)
    for (const r of res.rows) expect(r, r.check).toMatchObject({ ok: true })
  })
})
