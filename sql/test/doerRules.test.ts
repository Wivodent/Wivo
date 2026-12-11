/**
 * sql/214 (2.5.0, B4): the move rule and step pay follow the doer. A step's
 * doer, and only they (or the owner), start it and mark it done, and its pay
 * goes to them. Starting a free step of a flow job takes it, for whoever may.
 */
import { describe, it, expect, beforeAll } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { PGlite } from '@electric-sql/pglite'
import { freshDb, createTenant, createUser, rowsAs, errorAs, grant, SQL_DIR, type Tenant } from './harness'

let db: PGlite
let A: Tenant
let doctor: string
let ann: string
let ben: string
let cid: string
let tpl: string

const STAGES = ['disain', 'printimine', 'valmis']
const ITEMS = [{ id: 'a', too: 'Kroon', hambad: '11,21' }]

beforeAll(async () => {
  db = await freshDb()
  A = await createTenant(db, 'Riga')
  await db.query(`insert into public.clinic_settings (clinic_id, pipeline_stages) values ($1, $2)
                  on conflict (clinic_id) do update set pipeline_stages = excluded.pipeline_stages`,
    [A.clinicId, JSON.stringify(STAGES.map(key => ({ key, label: key })))])
  doctor = await createUser(db, 'Dr Ozola')
  ann = await createUser(db, 'Ann')
  ben = await createUser(db, 'Ben')
  cid = await createUser(db, 'Cid')
  for (const p of [doctor, ann, ben, cid]) {
    await db.query(`update public.profiles set clinic_id = $1, role = 'worker' where id = $2`, [A.clinicId, p])
    await grant(db, A, p, ['jobs.read', 'jobs.write'])
  }
  tpl = (await db.query<{ id: string }>(`insert into public.workflow_template (org_id, name) values ($1, 'T') returning id`, [A.clinicId])).rows[0].id
  for (const [i, key] of STAGES.entries()) {
    await db.query(`insert into public.workflow_template_stage (org_id, template_id, stage_key, position) values ($1, $2, $3, $4)`,
      [A.clinicId, tpl, key, i])
  }
  // Both steps pay by step: 10 a tooth.
  for (const key of ['disain', 'printimine']) {
    await db.query(`insert into public.step_rate (org_id, stage_key, unit, amount) values ($1, $2, 'tooth', 10)`, [A.clinicId, key])
  }
}, 120_000)

/** A flow job; `design`: who does design ([] free), its possible people [Ann, Ben]. */
async function newJob(design: string[] = [], print: string[] = []): Promise<string> {
  const flow = [
    { stage_key: 'disain', items: ['a'], people: design, candidates: [ann, ben] },
    { stage_key: 'printimine', items: ['a'], people: print },
    { stage_key: 'valmis', items: ['a'] },
  ]
  const [{ id }] = await rowsAs<{ id: string }>(db, { id: doctor }, `select * from public.create_job($1::jsonb, '{}'::jsonb, $2::jsonb)`,
    [JSON.stringify({ patsient: 'P', template_id: tpl, work_items: ITEMS }), JSON.stringify(flow)])
  return id
}
const step = async (job: string, key: string) =>
  (await db.query<{ id: string }>(`select id from public.job_stage where job_id = $1 and stage_key = $2`, [job, key])).rows[0].id
const doers = async (stage: string) => (await db.query<{ p: string }>(
  `select profile_id as p from public.job_stage_person where job_stage_id = $1 order by profile_id`, [stage])).rows.map(r => r.p)
const pay = async (stage: string) => (await db.query<{ profile_id: string; amount: string }>(
  `select profile_id, amount from public.job_step_pay where job_stage_id = $1 and voided_at is null order by profile_id`, [stage])).rows
  .map(r => [r.profile_id, Number(r.amount)])
const start = (who: string, stage: string) => errorAs(db, { id: who }, `select public.start_job_node($1)`, [stage])
const done = (who: string, stage: string) => errorAs(db, { id: who }, `select public.mark_job_node_done($1)`, [stage])

describe('starting a free step takes it', () => {
  it('on a job where every step is free: the one who starts it is its doer; the next one may not mark it done', async () => {
    const j = await newJob()
    const d = await step(j, 'disain')
    expect(await start(ann, d)).toBeNull()
    expect(await doers(d)).toEqual([ann])
    expect(await done(ben, d)).toMatch(/not yours/)
    expect(await done(ann, d)).toBeNull()
    expect(await pay(d)).toEqual([[ann, 20]])
  })

  it('someone who may not take it does not become its doer', async () => {
    const j = await newJob()
    const d = await step(j, 'disain')
    // Cid is not one of design's possible people; the job has nobody yet, so jobs.write lets him start it.
    expect(await start(cid, d)).toBeNull()
    expect(await doers(d)).toEqual([])
  })

  it('on a job with doers a free step is taken first: only its doer (or the owner) starts it', async () => {
    const j = await newJob([ann])
    const p = await step(j, 'printimine')
    expect(await start(ann, await step(j, 'disain'))).toBeNull()
    expect(await done(ann, await step(j, 'disain'))).toBeNull()
    expect(await start(ben, p)).toMatch(/not yours/)
    expect(await rowsAs(db, { id: ben }, `select public.take_job_step($1) as r`, [p])).toEqual([{ r: 'taken' }])
    expect(await start(ben, p)).toBeNull()
    expect(await doers(p)).toEqual([ben])
  })
})

describe('step pay follows the doer', () => {
  it('marked done by the owner: paid to the doer, not to the owner', async () => {
    const j = await newJob([ann])
    const d = await step(j, 'disain')
    expect(await done(A.ownerId, d)).toBeNull()
    expect(await pay(d)).toEqual([[ann, 20]])
  })

  it('reassigned before it is done: paid to the new doer', async () => {
    const j = await newJob([ann])
    const d = await step(j, 'disain')
    expect(await errorAs(db, { id: A.ownerId }, `select public.set_job_node_people($1, $2::uuid[])`, [d, [ben]])).toBeNull()
    expect(await start(ann, d)).toMatch(/not yours/)
    expect(await start(ben, d)).toBeNull()
    expect(await done(ben, d)).toBeNull()
    expect(await pay(d)).toEqual([[ben, 20]])
  })

  it('taken from the free list: the taker is paid', async () => {
    const j = await newJob([ann])
    await start(ann, await step(j, 'disain'))
    await done(ann, await step(j, 'disain'))
    const p = await step(j, 'printimine')
    await rowsAs(db, { id: cid }, `select public.take_job_step($1)`, [p])
    expect(await start(cid, p)).toBeNull()
    expect(await done(cid, p)).toBeNull()
    expect(await pay(p)).toEqual([[cid, 20]])
  })
})

describe('the read-only check', () => {
  it('is ok on every row', async () => {
    const rows = (await db.query<{ check: string; ok: boolean }>(
      readFileSync(join(SQL_DIR, 'maintenance', 'check-start-takes-step.sql'), 'utf8'))).rows
    expect(rows.filter(r => r.ok === false)).toEqual([])
    expect(rows.length).toBe(2)
  })
})
