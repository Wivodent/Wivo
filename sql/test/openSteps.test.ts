/**
 * sql/213: open steps (2.5.0, B3). A step with no doer is open; whoever may
 * do it (its possible people, else everyone with jobs.write) sees it with
 * their own pay, takes it (the first wins), gives it back until started, or
 * asks the owner when the clinic wants an OK. When a step is done, the next
 * open steps tell who may take them that they are free.
 */
import { describe, it, expect, beforeAll } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { PGlite } from '@electric-sql/pglite'
import { freshDb, createTenant, createUser, rowsAs, errorAs, grant, as, SQL_DIR, type Tenant } from './harness'

let db: PGlite
let A: Tenant
let B: Tenant
let doctor: string
let ann: string
let ben: string
let cid: string
let dan: string   // jobs.read only: may not take
let tpl: string

const STAGES = ['disain', 'printimine', 'valmis']
const ITEMS = [{ id: 'a', too: 'Kroon', hambad: '11,21,22,23' }]

interface Free { stage_id: string; job_id: string; job_code: string; stage_key: string; teeth: number; ready: boolean
  pay_unit: string | null; pay_qty: string | null; my_pay: string | null; requested_by: string | null; to_answer: boolean }
const free = (who: string) => rowsAs<Free>(db, { id: who }, `select * from public.free_job_steps()`)
const freeOn = async (who: string, job: string) => (await free(who)).filter(f => f.job_id === job)

beforeAll(async () => {
  db = await freshDb()
  A = await createTenant(db, 'Riga')
  B = await createTenant(db, 'Other')
  await db.query(`insert into public.clinic_settings (clinic_id, pipeline_stages) values ($1, $2)
                  on conflict (clinic_id) do update set pipeline_stages = excluded.pipeline_stages`,
    [A.clinicId, JSON.stringify(STAGES.map(key => ({ key, label: key })))])
  doctor = await createUser(db, 'Dr Ozola')
  ann = await createUser(db, 'Ann')
  ben = await createUser(db, 'Ben')
  cid = await createUser(db, 'Cid')
  dan = await createUser(db, 'Dan')
  for (const p of [doctor, ann, ben, cid, dan]) {
    await db.query(`update public.profiles set clinic_id = $1, role = 'worker' where id = $2`, [A.clinicId, p])
    await grant(db, A, p, p === dan ? ['jobs.read'] : ['jobs.read', 'jobs.write'])
  }
  tpl = (await db.query<{ id: string }>(`insert into public.workflow_template (org_id, name) values ($1, 'T') returning id`, [A.clinicId])).rows[0].id
  for (const [i, key] of STAGES.entries()) {
    await db.query(`insert into public.workflow_template_stage (org_id, template_id, stage_key, position) values ($1, $2, $3, $4)`,
      [A.clinicId, tpl, key, i])
  }
  // Printing pays by step: 10 a tooth for the clinic, Ann's own 12.
  await db.query(`insert into public.step_rate (org_id, stage_key, unit, amount) values ($1, 'printimine', 'tooth', 10)`, [A.clinicId])
  await db.query(`insert into public.step_rate (org_id, stage_key, profile_id, unit, amount) values ($1, 'printimine', $2, 'tooth', 12)`, [A.clinicId, ann])
}, 120_000)

/** A flow job: design (Ann or Ben may do it, or `designer` does), printing (anyone with jobs.write), done. */
async function newJob(designer: string | null = null): Promise<string> {
  const flow = [
    { stage_key: 'disain', items: ['a'], people: designer ? [designer] : [], candidates: [ann, ben] },
    { stage_key: 'printimine', items: ['a'], people: [] },
    { stage_key: 'valmis', items: ['a'] },
  ]
  const [{ id }] = await rowsAs<{ id: string }>(db, { id: doctor }, `select * from public.create_job($1::jsonb, '{}'::jsonb, $2::jsonb)`,
    [JSON.stringify({ patsient: 'Zelinda Quorrington', template_id: tpl, work_items: ITEMS }), JSON.stringify(flow)])
  return id
}
const step = async (job: string, key: string) =>
  (await db.query<{ id: string }>(`select id from public.job_stage where job_id = $1 and stage_key = $2`, [job, key])).rows[0].id
const doers = async (stage: string) => (await db.query<{ p: string }>(
  `select profile_id as p from public.job_stage_person where job_stage_id = $1 order by profile_id`, [stage])).rows.map(r => r.p)
const take = (who: string, stage: string) => rowsAs<{ r: string }>(db, { id: who }, `select public.take_job_step($1) as r`, [stage])
async function failure(who: string, sql: string, params: unknown[]): Promise<{ code: string; message: string } | null> {
  try { await as(db, { id: who }, () => db.query(sql, params)); return null } catch (e) {
    const x = e as { code: string; message: string }
    return { code: x.code, message: x.message }
  }
}
const notes = async (who: string, job: string, kind: string) => (await db.query<{ detail: Record<string, unknown> }>(
  `select detail from public.notification where user_id = $1 and job_id = $2 and kind = $3 order by created_at, id`, [who, job, kind])).rows.map(r => r.detail)

describe('free steps', () => {
  it('who may do a step sees it, with their own pay: own rate, else the clinic\'s, times the teeth', async () => {
    const j = await newJob()
    const annSees = await freeOn(ann, j)
    expect(annSees.map(f => [f.stage_key, f.ready])).toEqual([['disain', true], ['printimine', false]])
    const print = annSees.find(f => f.stage_key === 'printimine')!
    expect(print).toMatchObject({ teeth: 4, pay_unit: 'tooth' })
    expect(Number(print.pay_qty)).toBe(4)
    expect(Number(print.my_pay)).toBe(48)
    expect(annSees.find(f => f.stage_key === 'disain')!.my_pay).toBeNull()   // design does not pay by step here
    expect(Number((await freeOn(ben, j)).find(f => f.stage_key === 'printimine')!.my_pay)).toBe(40)
    // Cid is not one of design's possible people; Dan may not work on jobs; another clinic sees nothing.
    expect((await freeOn(cid, j)).map(f => f.stage_key)).toEqual(['printimine'])
    expect(await freeOn(dan, j)).toEqual([])
    expect(await rowsAs(db, { id: B.ownerId }, `select * from public.free_job_steps()`)).toEqual([])
  })

  it('names the job by its code, never the patient', async () => {
    const j = await newJob()
    expect(JSON.stringify(await freeOn(ann, j))).not.toMatch(/Zelinda|Quorrington/)
  })
})

describe('taking a step', () => {
  it('makes me its only doer; the next one gets "already taken"', async () => {
    const j = await newJob()
    const d = await step(j, 'disain')
    expect(await take(ann, d)).toEqual([{ r: 'taken' }])
    expect(await doers(d)).toEqual([ann])
    expect(await take(ann, d)).toEqual([{ r: 'taken' }])   // again: nothing changes
    expect(await failure(ben, `select public.take_job_step($1)`, [d])).toEqual({ code: 'WV005', message: 'This step is already taken' })
    expect(await doers(d)).toEqual([ann])
    expect((await freeOn(ben, j)).map(f => f.stage_key)).toEqual(['printimine'])
  })

  it('who may not do it cannot take it, nor another clinic', async () => {
    const j = await newJob()
    expect(await errorAs(db, { id: cid }, `select public.take_job_step($1)`, [await step(j, 'disain')])).toMatch(/Not allowed/)
    expect(await errorAs(db, { id: dan }, `select public.take_job_step($1)`, [await step(j, 'printimine')])).toMatch(/Not allowed/)
    expect(await errorAs(db, { id: B.ownerId }, `select public.take_job_step($1)`, [await step(j, 'printimine')])).toMatch(/not found/i)
    expect(await errorAs(db, 'anon', `select public.take_job_step($1)`, [await step(j, 'printimine')])).toBeTruthy()
  })

  it('a step taken is mine to start, and mine to be paid for', async () => {
    const j = await newJob(ann)
    const p = await step(j, 'printimine')
    expect(await take(ben, p)).toEqual([{ r: 'taken' }])
    expect(await errorAs(db, { id: ann }, `select public.start_job_node($1)`, [await step(j, 'disain')])).toBeNull()
    expect(await errorAs(db, { id: ann }, `select public.mark_job_node_done($1)`, [await step(j, 'disain')])).toBeNull()
    expect(await errorAs(db, { id: cid }, `select public.start_job_node($1)`, [p])).toMatch(/not yours/)
    expect(await errorAs(db, { id: ben }, `select public.start_job_node($1)`, [p])).toBeNull()
    expect(await errorAs(db, { id: ben }, `select public.mark_job_node_done($1)`, [p])).toBeNull()
    const pay = (await db.query<{ profile_id: string; amount: string }>(
      `select profile_id, amount from public.job_step_pay where job_stage_id = $1 and voided_at is null`, [p])).rows
    expect(pay.map(r => [r.profile_id, Number(r.amount)])).toEqual([[ben, 40]])
  })
})

describe('giving a step back', () => {
  it('until I have started it; then it is open again', async () => {
    const j = await newJob()
    const d = await step(j, 'disain')
    await take(ann, d)
    expect(await errorAs(db, { id: ben }, `select public.give_back_job_step($1)`, [d])).toMatch(/not yours/)
    expect(await errorAs(db, { id: ann }, `select public.give_back_job_step($1)`, [d])).toBeNull()
    expect(await doers(d)).toEqual([])
    expect(await take(ben, d)).toEqual([{ r: 'taken' }])
    expect(await errorAs(db, { id: ben }, `select public.start_job_node($1)`, [d])).toBeNull()
    expect(await errorAs(db, { id: ben }, `select public.give_back_job_step($1)`, [d])).toMatch(/already started/)
    expect(await doers(d)).toEqual([ben])
  })

  it('the owner can always reassign', async () => {
    const j = await newJob()
    const d = await step(j, 'disain')
    await take(ann, d)
    expect(await errorAs(db, { id: A.ownerId }, `select public.set_job_node_people($1, $2::uuid[])`, [d, [ben]])).toBeNull()
    expect(await doers(d)).toEqual([ben])
  })
})

describe('when taking needs the owner\'s OK', () => {
  beforeAll(async () => {
    expect(await errorAs(db, { id: ann }, `select public.set_step_take_needs_ok(true)`)).toMatch(/Not allowed/)
    expect(await errorAs(db, { id: A.ownerId }, `select public.set_step_take_needs_ok(true)`)).toBeNull()
  })

  it('is read by every member', async () => {
    expect(await rowsAs(db, { id: ann }, `select step_take_needs_ok from public.clinic_settings where clinic_id = $1`, [A.clinicId]))
      .toEqual([{ step_take_needs_ok: true }])
  })

  it('a take is a request: the first wins, the owner is told, and answers yes', async () => {
    const j = await newJob()
    const p = await step(j, 'printimine')
    expect(await take(ben, p)).toEqual([{ r: 'requested' }])
    expect(await doers(p)).toEqual([])
    expect(await notes(A.ownerId, j, 'step_take_request')).toEqual([{ stage_key: 'printimine', stage: p, by: ben }])
    expect(await errorAs(db, { id: cid }, `select public.take_job_step($1)`, [p])).toMatch(/already taken/)
    expect((await freeOn(ben, j)).find(f => f.stage_key === 'printimine')).toMatchObject({ requested_by: ben, to_answer: false })
    expect((await freeOn(cid, j)).map(f => f.stage_key)).toEqual([])
    expect((await freeOn(A.ownerId, j)).find(f => f.stage_key === 'printimine')).toMatchObject({ requested_by: ben, to_answer: true })

    expect(await errorAs(db, { id: cid }, `select public.answer_step_take($1, true)`, [p])).toMatch(/Not allowed/)
    expect(await errorAs(db, { id: A.ownerId }, `select public.answer_step_take($1, true)`, [p])).toBeNull()
    expect(await doers(p)).toEqual([ben])
    expect(await notes(ben, j, 'step_take_answer')).toEqual([{ stage_key: 'printimine', stage: p, ok: true }])
  })

  it('a request declined, or withdrawn, leaves the step open', async () => {
    const j = await newJob()
    const p = await step(j, 'printimine')
    await take(ben, p)
    expect(await errorAs(db, { id: A.ownerId }, `select public.answer_step_take($1, false)`, [p])).toBeNull()
    expect(await doers(p)).toEqual([])
    expect(await notes(ben, j, 'step_take_answer')).toEqual([{ stage_key: 'printimine', stage: p, ok: false }])
    expect(await take(cid, p)).toEqual([{ r: 'requested' }])
    expect(await errorAs(db, { id: cid }, `select public.give_back_job_step($1)`, [p])).toBeNull()
    expect((await db.query(`select 1 from public.job_stage where id = $1 and take_requested_by is null`, [p])).rows).toHaveLength(1)
  })

  it('the owner assigning someone ends a request; the owner takes without asking', async () => {
    const j = await newJob()
    const p = await step(j, 'printimine')
    await take(ben, p)
    expect(await errorAs(db, { id: A.ownerId }, `select public.set_job_node_people($1, $2::uuid[])`, [p, [cid]])).toBeNull()
    expect(await doers(p)).toEqual([cid])
    expect((await db.query(`select 1 from public.job_stage where id = $1 and take_requested_by is null`, [p])).rows).toHaveLength(1)
    const k = await newJob()
    expect(await take(A.ownerId, await step(k, 'printimine'))).toEqual([{ r: 'taken' }])
  })

  it('off again: taking is instant', async () => {
    expect(await errorAs(db, { id: A.ownerId }, `select public.set_step_take_needs_ok(false)`)).toBeNull()
    const j = await newJob()
    expect(await take(ben, await step(j, 'printimine'))).toEqual([{ r: 'taken' }])
  })
})

describe('"this step is free"', () => {
  it('when a step is done, the next open step tells who may take it; not by e-mail or push', async () => {
    const j = await newJob(ann)
    await db.query(`update public.jobs set assigned_to = $2 where id = $1`, [j, dan])
    await db.query(`delete from public.notification`)
    const d = await step(j, 'disain')
    expect(await errorAs(db, { id: ann }, `select public.start_job_node($1)`, [d])).toBeNull()
    expect(await errorAs(db, { id: ann }, `select public.mark_job_node_done($1)`, [d])).toBeNull()
    const p = await step(j, 'printimine')
    for (const who of [ben, cid]) expect(await notes(who, j, 'step_free')).toEqual([{ stage_key: 'printimine', stage: p, from: 'disain' }])
    expect(await notes(ann, j, 'step_free')).toEqual([])   // the one who marked it done
    expect(await notes(dan, j, 'step_free')).toEqual([])   // may not take it
    expect(await notes(dan, j, 'stage_reached')).toEqual([])   // told instead of the job's technician
    const kinds = `('step_free', 'step_take_request', 'step_take_answer')`
    expect((await db.query(`select 1 from public.pending_notification_emails() where kind in ${kinds}`)).rows).toEqual([])
    expect((await db.query(`select 1 from public.pending_pushes() where kind in ${kinds}`)).rows).toEqual([])
  })

  it('a step with possible people tells only them', async () => {
    const flow = [
      { stage_key: 'printimine', items: ['a'], people: [cid] },
      { stage_key: 'disain', items: ['a'], people: [], candidates: [ann, ben] },
      { stage_key: 'valmis', items: ['a'] },
    ]
    const [{ id: j }] = await rowsAs<{ id: string }>(db, { id: doctor }, `select * from public.create_job($1::jsonb, '{}'::jsonb, $2::jsonb)`,
      [JSON.stringify({ patsient: 'P', template_id: tpl, work_items: ITEMS }), JSON.stringify(flow)])
    await db.query(`delete from public.notification`)
    const p = await step(j, 'printimine')
    await rowsAs(db, { id: cid }, `select public.start_job_node($1)`, [p])
    await rowsAs(db, { id: cid }, `select public.mark_job_node_done($1)`, [p])
    const told = (await db.query<{ user_id: string }>(`select user_id from public.notification where job_id = $1 and kind = 'step_free' order by user_id`, [j])).rows
    expect(told.map(r => r.user_id)).toEqual([ann, ben].sort())
  })
})

describe('the read-only check', () => {
  it('is ok on every row', async () => {
    const rows = (await db.query<{ check: string; ok: boolean }>(
      readFileSync(join(SQL_DIR, 'maintenance', 'check-open-steps.sql'), 'utf8'))).rows
    expect(rows.filter(r => r.ok === false)).toEqual([])
    expect(rows.length).toBe(7)
  })
})
