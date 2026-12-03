/**
 * sql/190: a due date per step (Kevin, 2026-12-03).
 *
 * The columns (read with the job, written only by the functions), Add Job's
 * flow with its dates, Edit flow (save_job_flow) from an older build that
 * sends no dates (kept) and from this build (set, cleared, kept for a node
 * turned into another step), set_job_step_dues (who may, a done step,
 * nonsense refused), the job's due date moving the proposed dates in working
 * hours (a date set by hand stays), working time backwards over a weekend,
 * the lab's plan hours (no person, who may read them), the estimate with a
 * step's due date and an overdue step, the overdue notice (once per step, the
 * step's people and the owner, again only after the date moved into the
 * future and passed again), another clinic and a partner organisation, and
 * the read-only check.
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
let P: Tenant
let doctor: string
let mari: string
let jaan: string
let viewer: string

const STAGES = ['disain', 'freesimine', 'kihtimine', 'valmis']
const ITEMS = [
  { id: 'a', too: 'Veneer', hambad: '11,21' },
  { id: 'b', too: 'Crown', hambad: '13' },
]
const CROWN: Item[] = [{ id: 'a', too: 'Crown', hambad: '11' }]
const H = 3600
const HOURS = { days: [1, 2, 3, 4, 5], start: '08:00', end: '16:00' }

interface Row { id: string; stage_key: string; position: number; due_at: string | null; due_manual: boolean; due_told_at: string | null }

async function member(name: string, perms: string[]): Promise<string> {
  const id = await createUser(db, name)
  await db.query(`update public.profiles set clinic_id = $1, role = 'worker' where id = $2`, [A.clinicId, id])
  await grant(db, A, id, perms)
  return id
}

const rows = async (job: string): Promise<Row[]> => (await db.query<Row>(
  `select id, stage_key, position, due_at::text, due_manual, due_told_at::text from public.job_stage where job_id = $1 order by position`, [job])).rows
const iso = (v: string | null) => (v ? new Date(v.replace(' ', 'T').replace(/\+00$/, 'Z')).toISOString() : null)
/** A moment in the clinic's time on a day (yyyy-mm-dd) at hh:mm. */
async function at(day: string, time: string): Promise<string> {
  return (await db.query<{ t: string }>(`select ((($1::date + $2::time) at time zone 'Europe/Tallinn'))::text as t`, [day, time])).rows[0].t
}
const inHours = async (h: number) => (await db.query<{ t: string }>(`select (now() + make_interval(secs => $1::float8))::text as t`, [h * H])).rows[0].t

async function createFlowJob(flow: Record<string, unknown>[], job: Record<string, unknown> = {}) {
  return (await rowsAs<{ id: string }>(db, { id: doctor },
    `select * from public.create_job($1::jsonb, '{}'::jsonb, $2::jsonb)`,
    [JSON.stringify({ patsient: 'P', work_items: ITEMS, ...job }), JSON.stringify(flow)]))[0].id
}
/** The flow as an older build's Edit flow sends it: no due date anywhere. */
const oldPayload = (rs: Row[], items: Record<string, string[]>) =>
  rs.map(r => ({ id: r.id, stage_key: r.stage_key, items: items[r.id], people: [], skipped: false }))

beforeAll(async () => {
  db = await freshDb()
  A = await createTenant(db, 'Riga')
  B = await createTenant(db, 'Elsewhere')
  P = await createTenant(db, 'Partner lab')
  await db.query(`insert into public.clinic_settings (clinic_id, pipeline_stages) values ($1, $2)
                  on conflict (clinic_id) do update set pipeline_stages = excluded.pipeline_stages`,
    [A.clinicId, JSON.stringify(STAGES.map(key => ({ key, label: key })))])
  doctor = await member('Dr Ozola', ['jobs.read', 'jobs.write'])
  mari = await member('Mari', ['stock.read'])
  jaan = await member('Jaan', ['stock.read'])
  viewer = await member('Viewer', ['jobs.read'])
  await grant(db, P, P.workerId, ['jobs.read', 'jobs.write'])
  await db.query(`insert into public.partnership (org_a, org_b, status, roles, dpa_reference)
                  values ($1, $2, 'active', array['design'], 'DPA')`, [A.clinicId, P.clinicId])
}, 120_000)

describe('the columns', () => {
  it('are read with the job and written only by the functions', async () => {
    const id = await createFlowJob([
      { stage_key: 'disain', items: ['a', 'b'], people: [mari], due_at: '2030-01-07T10:00:00Z' },
      { stage_key: 'valmis', items: ['a', 'b'] },
    ])
    const seen = await rowsAs<{ due_at: string | null }>(db, { id: doctor }, `select due_at from public.job_stage where job_id = $1 order by position`, [id])
    expect(seen.map(r => r.due_at && new Date(r.due_at).toISOString())).toEqual(['2030-01-07T10:00:00.000Z', null])
    // No update policy: an update touches nothing, whoever asks.
    await errorAs(db, { id: A.ownerId }, `update public.job_stage set due_at = now() where job_id = $1`, [id])
    expect((await rows(id)).map(r => iso(r.due_at))).toEqual(['2030-01-07T10:00:00.000Z', null])
    // Another clinic and a partner organisation read nothing of it.
    expect(await rowsAs(db, { id: B.ownerId }, `select due_at from public.job_stage where job_id = $1`, [id])).toEqual([])
    expect(await rowsAs(db, { id: P.workerId }, `select due_at from public.job_stage where job_id = $1`, [id])).toEqual([])
  })

  it('create_job: a date sent by hand is marked so; a date not sent is none; nonsense is refused', async () => {
    const id = await createFlowJob([
      { stage_key: 'disain', items: ['a'], people: [mari], due_at: '2030-01-07T10:00:00Z', due_manual: true },
      { stage_key: 'disain', items: ['b'], people: [jaan], due_at: '2030-01-07T12:00:00Z' },
      { stage_key: 'valmis', items: ['a', 'b'] },
    ])
    expect((await rows(id)).map(r => [iso(r.due_at), r.due_manual])).toEqual([
      ['2030-01-07T10:00:00.000Z', true], ['2030-01-07T12:00:00.000Z', false], [null, false],
    ])
    const err = await errorAs(db, { id: doctor }, `select * from public.create_job($1::jsonb, '{}'::jsonb, $2::jsonb)`,
      [JSON.stringify({ patsient: 'P', work_items: ITEMS }), JSON.stringify([{ stage_key: 'valmis', items: ['a', 'b'], due_at: 'soon' }])])
    expect(err).toMatch(/due date is not valid/)
  })
})

describe('Edit flow keeps, sets and clears the dates', () => {
  let job: string
  let rs: Row[]
  const items = (r: Row[]) => ({ [r[0].id]: ['a'], [r[1].id]: ['b'], [r[2].id]: ['a', 'b'] })

  beforeAll(async () => {
    job = await createFlowJob([
      { stage_key: 'disain', items: ['a'], people: [mari], due_at: '2030-01-07T10:00:00Z', due_manual: true },
      { stage_key: 'disain', items: ['b'], people: [jaan], due_at: '2030-01-07T12:00:00Z' },
      { stage_key: 'valmis', items: ['a', 'b'], due_at: '2030-01-08T14:00:00Z' },
    ], { valmis_aeg: '2030-01-08T14:00:00Z' })
    rs = await rows(job)
  })

  it('an older build sends no date: every date stays as it was', async () => {
    expect(await errorAs(db, { id: doctor }, `select public.save_job_flow($1, $2::jsonb)`, [job, JSON.stringify(oldPayload(rs, items(rs)))])).toBeNull()
    expect((await rows(job)).map(r => [iso(r.due_at), r.due_manual])).toEqual([
      ['2030-01-07T10:00:00.000Z', true], ['2030-01-07T12:00:00.000Z', false], ['2030-01-08T14:00:00.000Z', false],
    ])
  })

  it('an older build turns a node into another step: the new node keeps the old one\'s date', async () => {
    const payload = oldPayload(rs, items(rs))
    payload[1] = { ...payload[1], stage_key: 'freesimine' }
    expect(await errorAs(db, { id: doctor }, `select public.save_job_flow($1, $2::jsonb)`, [job, JSON.stringify(payload)])).toBeNull()
    const now = await rows(job)
    expect(now[1].id).not.toBe(rs[1].id)
    expect([now[1].stage_key, iso(now[1].due_at), now[1].due_manual]).toEqual(['freesimine', '2030-01-07T12:00:00.000Z', false])
    rs = now
  })

  it('this build sends the dates: set, set by hand, cleared', async () => {
    const payload = oldPayload(rs, items(rs)).map((n, i) => ({
      ...n, ...(i === 0 ? { due_at: null } : i === 1 ? { due_at: '2030-01-07T15:00:00Z', due_manual: true } : {}),
    }))
    expect(await errorAs(db, { id: doctor }, `select public.save_job_flow($1, $2::jsonb)`, [job, JSON.stringify(payload)])).toBeNull()
    expect((await rows(job)).map(r => [iso(r.due_at), r.due_manual])).toEqual([
      [null, false], ['2030-01-07T15:00:00.000Z', true], ['2030-01-08T14:00:00.000Z', false],
    ])
  })

  it('a date that is not one is refused before anything is written', async () => {
    const payload = oldPayload(rs, items(rs)).map((n, i) => (i === 2 ? { ...n, due_at: 42 } : { ...n, due_at: '2031-01-01T00:00:00Z' }))
    expect(await errorAs(db, { id: doctor }, `select public.save_job_flow($1, $2::jsonb)`, [job, JSON.stringify(payload)])).toMatch(/due date is not valid/)
    expect(iso((await rows(job))[1].due_at)).toBe('2030-01-07T15:00:00.000Z')
  })
})

describe('set_job_step_dues', () => {
  it('whoever may change the steps; nobody else; another clinic not; a done step stays', async () => {
    const id = await createFlowJob([
      { stage_key: 'disain', items: ['a', 'b'], people: [mari] },
      { stage_key: 'valmis', items: ['a', 'b'] },
    ])
    const [d, v] = await rows(id)
    const dues = JSON.stringify([{ id: d.id, due_at: '2030-02-01T09:00:00Z' }, { id: v.id, due_at: '2030-02-02T09:00:00Z', due_manual: true }])
    expect(await errorAs(db, { id: viewer }, `select public.set_job_step_dues($1, $2::jsonb)`, [id, dues])).toMatch(/Not allowed/)
    expect(await errorAs(db, { id: mari }, `select public.set_job_step_dues($1, $2::jsonb)`, [id, dues])).toMatch(/Not allowed/)
    expect(await errorAs(db, { id: B.ownerId }, `select public.set_job_step_dues($1, $2::jsonb)`, [id, dues])).toMatch(/Not allowed/)
    expect(await errorAs(db, 'anon', `select public.set_job_step_dues($1, $2::jsonb)`, [id, dues])).not.toBeNull()
    expect(await errorAs(db, { id: A.ownerId }, `select public.set_job_step_dues($1, $2::jsonb)`, [id, dues])).toBeNull()
    expect((await rows(id)).map(r => [iso(r.due_at), r.due_manual])).toEqual([['2030-02-01T09:00:00.000Z', false], ['2030-02-02T09:00:00.000Z', true]])
    const audit = await db.query<{ detail: Record<string, unknown> }>(
      `select detail from public.audit_log where object = $1 and action = 'stage_edit' and detail ->> 'change' = 'due'`, ['job:' + id])
    expect(audit.rows.map(r => r.detail)).toEqual([{ change: 'due', nodes: 2 }])
    // A done step keeps its date.
    expect(await errorAs(db, { id: mari }, `select public.mark_job_node_done($1)`, [d.id])).toBeNull()
    await rowsAs(db, { id: A.ownerId }, `select public.set_job_step_dues($1, $2::jsonb)`, [id, JSON.stringify([{ id: d.id, due_at: null }])])
    expect(iso((await rows(id))[0].due_at)).toBe('2030-02-01T09:00:00.000Z')
    // Another job's step, or a date that is not one: refused.
    const other = await createFlowJob([{ stage_key: 'valmis', items: ['a', 'b'] }])
    expect(await errorAs(db, { id: A.ownerId }, `select public.set_job_step_dues($1, $2::jsonb)`,
      [other, JSON.stringify([{ id: v.id, due_at: null }])])).toMatch(/another job/)
    expect(await errorAs(db, { id: A.ownerId }, `select public.set_job_step_dues($1, $2::jsonb)`,
      [id, JSON.stringify([{ id: v.id, due_at: 'tomorrow-ish' }])])).toMatch(/not valid/)
  })
})

describe('the job\'s due date moves: the proposed dates move with it', () => {
  it('in working hours, a date set by hand stays, and none goes when the due date is cleared', async () => {
    await setLabHours(db, A, HOURS)
    // Due Wednesday 2030-01-09 14:00; Design proposed Tuesday 10:00 (12 working hours before), Milling by hand.
    const id = await createFlowJob([
      { stage_key: 'disain', items: ['a', 'b'], people: [mari], due_at: await at('2030-01-08', '10:00') },
      { stage_key: 'freesimine', items: ['a', 'b'], due_at: await at('2030-01-08', '15:00'), due_manual: true },
      { stage_key: 'valmis', items: ['a', 'b'], due_at: await at('2030-01-09', '14:00') },
    ], { valmis_aeg: await at('2030-01-09', '14:00') })
    // One working day later (Thursday 14:00): Design Wednesday 10:00, Valmis Thursday 14:00; Milling stays.
    await db.query(`update public.jobs set valmis_aeg = $2 where id = $1`, [id, await at('2030-01-10', '14:00')])
    const moved = await rows(id)
    expect(moved.map(r => iso(r.due_at))).toEqual([
      iso(await at('2030-01-09', '10:00')), iso(await at('2030-01-08', '15:00')), iso(await at('2030-01-10', '14:00')),
    ])
    // Over the weekend: due Monday 2030-01-14 10:00. Design keeps its 12 working hours before: Friday 08:00 -> Thursday 14:00 ...
    await db.query(`update public.jobs set valmis_aeg = $2 where id = $1`, [id, await at('2030-01-14', '10:00')])
    // 12 working hours before Monday 10:00: Monday 08:00-10:00 (2), Friday (8), Thursday 14:00-16:00 (2) = Thursday 14:00.
    expect(iso((await rows(id))[0].due_at)).toBe(iso(await at('2030-01-10', '14:00')))
    await db.query(`update public.jobs set valmis_aeg = null where id = $1`, [id])
    expect((await rows(id)).map(r => [iso(r.due_at), r.due_manual])).toEqual([
      [null, false], [iso(await at('2030-01-08', '15:00')), true], [null, false],
    ])
    await setLabHours(db, A, null)
  })

  it('working time backwards: the start of a working day is the end of the one before', async () => {
    const r = await db.query<{ a: boolean; b: boolean; c: boolean }>(
      `select public.lab_sub_seconds($1::timestamptz, 7200, $3::jsonb, 'Europe/Tallinn') = $2::timestamptz as a,
              public.lab_sub_seconds($1::timestamptz, 0, $3::jsonb, 'Europe/Tallinn') = $1::timestamptz as b,
              public.lab_sub_seconds($1::timestamptz, 3600, null, 'Europe/Tallinn') = $1::timestamptz - interval '1 hour' as c`,
      [await at('2030-01-07', '10:00'), await at('2030-01-04', '16:00'), JSON.stringify(HOURS)])
    expect(r.rows[0]).toEqual({ a: true, b: true, c: true })
  })
})

describe('the plan hours', () => {
  beforeAll(async () => {
    // Five designs of 2 working hours each, two weeks back, started at once.
    const monday = (await db.query<{ d: string }>(
      `select (date_trunc('week', now() at time zone 'Europe/Tallinn')::date - 14)::text as d`)).rows[0].d
    for (let i = 0; i < 5; i++) {
      const d = (await db.query<{ d: string }>(`select ($1::date + $2::int)::text as d`, [monday, i])).rows[0].d
      await stepJob(db, A, await at(d, '09:00'), CROWN, [
        { key: 'disain', pos: 0, items: ['a'], started: await at(d, '09:00'), done: await at(d, '11:00'), by: mari, people: [mari] },
      ])
    }
  })

  it('the lab\'s median per step, kind and item count, with no person in it', async () => {
    const r = await rowsAs<Record<string, unknown>>(db, { id: doctor }, `select * from public.step_plan_hours()`)
    expect(r.map(x => ({ ...x, plan_hours: Number(x.plan_hours) }))).toEqual([{ stage_key: 'disain', kind: 'Crown', item_count: 1, plan_hours: 2, source: 'work' }])
  })

  it('who may read them: who makes jobs or changes steps; not a member without, another clinic\'s rows never', async () => {
    expect(await rowsAs(db, { id: A.ownerId }, `select * from public.step_plan_hours()`)).toHaveLength(1)
    expect(await errorAs(db, { id: mari }, `select * from public.step_plan_hours()`)).toMatch(/No permission/)
    expect(await errorAs(db, { id: doctor, mfa: false }, `select * from public.step_plan_hours()`)).toMatch(/second factor/)
    expect(await rowsAs(db, { id: B.ownerId }, `select * from public.step_plan_hours()`)).toEqual([])
    expect(await errorAs(db, 'anon', `select * from public.step_plan_hours()`)).not.toBeNull()
  })
})

describe('the estimate', () => {
  interface Est { open_steps: number; unknown_steps: number; from_due: number; overdue_steps: number; secs: number | null }
  const est = async (job: string) => (await rowsAs<Est>(db, { id: A.ownerId },
    `select e.open_steps, e.unknown_steps, e.from_due, e.overdue_steps,
            round(extract(epoch from (e.estimate_at - now())))::int as secs
       from public.job_ready_estimate($1) e`, [job]))[0]

  it('a step with no history but a due date is planned to its date; an overdue one ends now at the earliest and the next keeps its time', async () => {
    // Made 10 hours ago: Layering due 2 hours ago (overdue, not done), Valmis due 3 hours from now.
    const made = await inHours(-10)
    const J = await stepJob(db, A, made, CROWN, [
      { key: 'kihtimine', pos: 0, items: ['a'], people: [jaan] },
      { key: 'valmis', pos: 1, items: ['a'] },
    ], await inHours(3))
    await db.query(`update public.job_stage set due_at = $2 where id = $1`, [J.nodes[0], await inHours(-2)])
    await db.query(`update public.job_stage set due_at = $2 where id = $1`, [J.nodes[1], await inHours(3)])
    const e = await est(J.id)
    // Layering: planned 8 h (made -> due), had 10 h: nothing left, it ends now. Valmis: planned 5 h after Layering's date: now + 5 h,
    // not its own date (3 h from now): the delay moves the job.
    expect(e).toMatchObject({ open_steps: 2, unknown_steps: 0, from_due: 2, overdue_steps: 1 })
    expect(e.secs).toBe(5 * H)
  })

  it('without due dates such a job still has no date', async () => {
    const J = await stepJob(db, A, await inHours(-1), CROWN, [{ key: 'kihtimine', pos: 0, items: ['a'], people: [jaan] }])
    expect(await est(J.id)).toMatchObject({ unknown_steps: 1, from_due: 0, overdue_steps: 0, secs: null })
  })
})

describe('the overdue notice', () => {
  const notices = async (job: string) => (await db.query<{ user_id: string; detail: Record<string, unknown>; org_id: string }>(
    `select user_id, detail, org_id from public.notification where job_id = $1 and kind = 'step_overdue' order by user_id`, [job])).rows
  const run = async () => (await db.query<{ n: number }>(`select public.step_due_reminders() as n`)).rows[0].n
  /** A date in the past that nobody was told of yet (as a date that passed while nobody looked). */
  const passed = async (node: string, hours: number) => {
    await db.query(`update public.job_stage set due_at = $2 where id = $1`, [node, await inHours(-hours)])
    await db.query(`update public.job_stage set due_told_at = null where id = $1`, [node])
  }

  let job: string
  let ns: Row[]
  beforeAll(async () => {
    job = await createFlowJob([
      { stage_key: 'disain', items: ['a'], people: [mari] },
      { stage_key: 'disain', items: ['b'], people: [jaan] },
      { stage_key: 'valmis', items: ['a', 'b'] },
    ])
    ns = await rows(job)
    await db.query(`update public.jobs set job_code = 'TF-DUE-1' where id = $1`, [job])
  })

  it('the step\'s people and the owner, once; nothing about the patient; the other steps nothing', async () => {
    await passed(ns[0].id, 1)
    expect(await run()).toBe(1)
    const n = await notices(job)
    expect(n.map(x => x.user_id).sort()).toEqual([A.ownerId, mari].sort())
    expect(n.every(x => x.org_id === A.clinicId)).toBe(true)
    expect(n[0].detail).toEqual({ stage_key: 'disain', node: ns[0].id, due_at: expect.any(String) })
    expect(JSON.stringify(n)).not.toMatch(/"P"|patsient|Veneer|Crown/)
    // Again: nothing new.
    expect(await run()).toBe(0)
    expect(await notices(job)).toHaveLength(2)
  })

  it('a date set to a moment already past is not told; moved into the future and passed again, it is', async () => {
    await db.query(`update public.job_stage set due_at = $2 where id = $1`, [ns[1].id, await inHours(-1)])
    expect(await run()).toBe(0)
    // Into the future: told may be again. It passes (as time would): told once more.
    await db.query(`update public.job_stage set due_at = $2 where id = $1`, [ns[0].id, await inHours(5)])
    expect((await rows(job))[0].due_told_at).toBeNull()
    await passed(ns[0].id, 0.5)
    expect(await run()).toBe(1)
    expect(await notices(job)).toHaveLength(4)
  })

  it('a done or skipped step, a deleted job: no notice', async () => {
    const id = await createFlowJob([
      { stage_key: 'disain', items: ['a', 'b'], people: [mari] },
      { stage_key: 'freesimine', items: ['a', 'b'], people: [jaan], skipped: true },
      { stage_key: 'valmis', items: ['a', 'b'] },
    ])
    const r = await rows(id)
    expect(await errorAs(db, { id: mari }, `select public.mark_job_node_done($1)`, [r[0].id])).toBeNull()
    await passed(r[0].id, 1)
    await passed(r[1].id, 1)
    expect(await run()).toBe(0)
    await passed(r[2].id, 1)
    await db.query(`update public.jobs set deleted_at = now() where id = $1`, [id])
    expect(await run()).toBe(0)
    expect(await notices(id)).toEqual([])
  })

  it('another clinic and the partner organisation hear nothing', async () => {
    const bJob = await stepJob(db, B, await inHours(-5), CROWN, [{ key: 'disain', pos: 0, items: ['a'] }])
    await passed(bJob.nodes[0], 1)
    expect(await run()).toBe(1)
    const told = await db.query<{ user_id: string }>(`select user_id from public.notification where kind = 'step_overdue' and job_id = $1`, [bJob.id])
    expect(told.rows.map(r => r.user_id)).toEqual([B.ownerId])
    const partner = await db.query(`select 1 from public.notification where kind = 'step_overdue' and (org_id = $1 or user_id = $2)`,
      [P.clinicId, P.workerId])
    expect(partner.rows).toEqual([])
    const aUsers = await db.query(`select 1 from public.notification n where n.kind = 'step_overdue' and n.job_id = $1 and n.org_id <> $2`,
      [job, A.clinicId])
    expect(aUsers.rows).toEqual([])
  })

  it('nobody may run the reminder themselves; pg_cron runs it every 15 minutes', async () => {
    expect(await errorAs(db, { id: A.ownerId }, `select public.step_due_reminders()`)).toMatch(/permission denied/)
    const cron = await db.query<{ schedule: string }>(`select schedule from cron.job where jobname = 'wivo-step-due-reminders'`)
    expect(cron.rows).toEqual([{ schedule: '4,19,34,49 * * * *' }])
  })
})

describe('the read-only check', () => {
  it('runs and every check is ok', async () => {
    const sql = readFileSync(join(SQL_DIR, 'maintenance', 'check-step-due-dates.sql'), 'utf8')
    const res = await db.query<{ check: string; ok: boolean }>(sql)
    expect(res.rows.length).toBeGreaterThan(8)
    for (const r of res.rows) expect(r, r.check).toMatchObject({ ok: true })
  })
})
