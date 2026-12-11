/**
 * sql/209: a job paid by the old rules never switches to step pay (Kevin,
 * 2026-12-11): completed before the clinic's step pay start, or its own pay
 * by the old rules in a payout. Not even its steps never marked done.
 */
import { describe, it, expect, beforeAll } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { PGlite } from '@electric-sql/pglite'
import { freshDb, createTenant, createUser, rowsAs, errorAs, grant, SQL_DIR, type Tenant } from './harness'

let db: PGlite
let A: Tenant
let doctor: string
let tester: string
let tpl: string

const STAGES = ['disain', 'printimine', 'poleerimine', 'valmis']
const ITEMS = [{ id: 'a', too: 'Kroon', hambad: '11,21' }]

const stepPayOf = async (job: string, key: string) =>
  (await db.query<{ step_pay: boolean }>(`select step_pay from public.job_stage where job_id = $1 and stage_key = $2`, [job, key])).rows[0].step_pay
const check = async () => (await db.query<{ check: string; ok: boolean }>(
  readFileSync(join(SQL_DIR, 'maintenance', 'check-step-pay-old-jobs.sql'), 'utf8'))).rows

beforeAll(async () => {
  db = await freshDb()
  A = await createTenant(db, 'Riga')
  await db.query(`insert into public.clinic_settings (clinic_id, pipeline_stages, step_pay_from) values ($1, $2, '2026-12-01')
                  on conflict (clinic_id) do update set pipeline_stages = excluded.pipeline_stages, step_pay_from = excluded.step_pay_from`,
    [A.clinicId, JSON.stringify(STAGES.map(key => ({ key, label: key })))])
  doctor = await createUser(db, 'Dr Ozola')
  await db.query(`update public.profiles set clinic_id = $1, role = 'worker' where id = $2`, [A.clinicId, doctor])
  await grant(db, A, doctor, ['jobs.read', 'jobs.write'])
  tester = await createUser(db, 'Testkasutaja')
  await db.query(`update public.profiles set clinic_id = $1, role = 'worker' where id = $2`, [A.clinicId, tester])
  await grant(db, A, tester, ['jobs.read'])
  tpl = (await db.query<{ id: string }>(`insert into public.workflow_template (org_id, name) values ($1, 'T') returning id`, [A.clinicId])).rows[0].id
  for (const [i, key] of STAGES.entries()) {
    await db.query(`insert into public.workflow_template_stage (org_id, template_id, stage_key, position) values ($1, $2, $3, $4)`,
      [A.clinicId, tpl, key, i])
  }
}, 120_000)

async function job(): Promise<string> {
  const flow = [
    { stage_key: 'disain', items: ['a'], people: [] },
    { stage_key: 'printimine', items: ['a'], people: [tester] },
    { stage_key: 'poleerimine', items: ['a'], people: [tester] },
    { stage_key: 'valmis', items: ['a'] },
  ]
  return (await rowsAs<{ id: string }>(db, { id: doctor }, `select * from public.create_job($1::jsonb, '{}'::jsonb, $2::jsonb)`,
    [JSON.stringify({ patsient: 'P', template_id: tpl, work_items: ITEMS }), JSON.stringify(flow)]))[0].id
}
/** Done on the board (the steps jumped over carry no mark), on this date. */
const doneOn = (j: string, date: string) =>
  db.query(`update public.jobs set status = 'valmis', valmis_kuupaev = $2 where id = $1`, [j, date])
const rate = (stage: string, profile: string | null, amount: number) => db.query(
  `insert into public.step_rate (org_id, stage_key, work_type, profile_id, unit, amount) values ($1, $2, null, $3, 'tooth', $4)`,
  [A.clinicId, stage, profile, amount])

describe('a job completed before the step pay start', () => {
  it('its steps never marked done stay off when a rate comes, its people change, or a step is added', async () => {
    const old = await job()
    const recent = await job()
    await doneOn(old, '2026-11-20')
    await doneOn(recent, '2026-12-03')
    await rate('printimine', tester, 5)
    expect(await stepPayOf(old, 'printimine')).toBe(false)
    expect(await stepPayOf(recent, 'printimine')).toBe(true)
    const node = (await db.query<{ id: string }>(
      `select id from public.job_stage where job_id = $1 and stage_key = 'poleerimine'`, [old])).rows[0].id
    await rate('poleerimine', null, 3)
    expect(await stepPayOf(old, 'poleerimine')).toBe(false)
    await db.query(`delete from public.job_stage_person where job_stage_id = $1`, [node])
    await db.query(`insert into public.job_stage_person (job_stage_id, profile_id, org_id) values ($1, $2, $3)`, [node, tester, A.clinicId])
    expect(await stepPayOf(old, 'poleerimine')).toBe(false)
    // Marked done later: nothing by step.
    await db.query(`update public.job_stage set done_at = now(), done_by = $2 where id = $1`, [node, tester])
    expect((await db.query(`select 1 from public.job_step_pay where job_id = $1`, [old])).rows).toEqual([])
    expect((await check()).filter(r => !r.ok)).toEqual([])
  })

  it('reopened (no longer done), its steps follow sql/208 again', async () => {
    const j = await job()
    await doneOn(j, '2026-11-21')
    expect(await stepPayOf(j, 'printimine')).toBe(false)
    await db.query(`update public.jobs set status = 'poleerimine', valmis_kuupaev = null where id = $1`, [j])
    await db.query(`update public.job_stage set started_by = $2, started_at = now() where job_id = $1 and stage_key = 'printimine'`, [j, tester])
    expect(await stepPayOf(j, 'printimine')).toBe(true)
  })
})

describe('a job whose old-rule pay is in a payout', () => {
  it('the payout turns its steps not done off, and they stay off', async () => {
    const j = await job()
    expect(await stepPayOf(j, 'printimine')).toBe(true)
    const payout = (await db.query<{ id: string }>(
      `insert into public.worker_payouts (clinic_id, profile_id, period_start, period_end) values ($1, $2, '2026-12-01', '2026-12-31') returning id`,
      [A.clinicId, tester])).rows[0].id
    // A line of someone's hours on the job is not the job's own pay.
    await db.query(`insert into public.worker_payout_lines (payout_id, job_id, kind, description, amount, line_key) values ($1, $2, 'tund', 'x', 5, 'hours:h1')`, [payout, j])
    expect(await stepPayOf(j, 'printimine')).toBe(true)
    await db.query(`insert into public.worker_payout_lines (payout_id, job_id, kind, description, amount, line_key) values ($1, $2, 'hammas', 'x', 30, $3)`,
      [payout, j, 'job:' + j])
    expect(await stepPayOf(j, 'printimine')).toBe(false)
    expect(await stepPayOf(j, 'poleerimine')).toBe(false)
    await db.query(`update public.job_stage set started_by = $2 where job_id = $1 and stage_key = 'printimine'`, [j, tester])
    expect(await stepPayOf(j, 'printimine')).toBe(false)
    expect((await check()).filter(r => !r.ok)).toEqual([])
  })
})

describe('the upgrade (208 then 209 in one go)', () => {
  it('turns off what 208 switched on such a job', async () => {
    const j = await job()
    await doneOn(j, '2026-11-10')
    await db.query(`update public.job_stage set step_pay = true where job_id = $1 and stage_key = 'printimine'`, [j])
    expect((await check()).filter(r => !r.ok).map(r => r.check)).toEqual([
      'no step not done of a job on the old rules pays by step',
      'every other step not done agrees with stage_pays_by_step (208)',
    ])
    await db.exec(readFileSync(join(SQL_DIR, '209_step_pay_old_jobs.sql'), 'utf8'))
    expect(await stepPayOf(j, 'printimine')).toBe(false)
    expect((await check()).filter(r => !r.ok)).toEqual([])
    expect(await errorAs(db, { id: tester }, `select public.job_old_rule_pay($1)`, [j])).toMatch(/permission denied/)
  })
})
