/**
 * sql/211: a remake pays its redone steps by each step's "pay again on redo"
 * (2.5.0). A redone step pays its doer once per remake when the remake moves
 * past it, only where the job's step pays by step and the setting is on; not
 * for a remake marked not paid, nor on a job on the old rules (sql/209).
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
  // The clinic pays printing and polishing by the tooth; only printing pays again on a redo.
  for (const [stage, amount] of [['printimine', 10], ['poleerimine', 5]] as const) {
    await db.query(`insert into public.step_rate (org_id, stage_key, work_type, profile_id, unit, amount) values ($1, $2, null, null, 'tooth', $3)`,
      [A.clinicId, stage, amount])
  }
  await db.query(`insert into public.step_pay_setting (org_id, stage_key, pay_on_redo) values ($1, 'printimine', true), ($1, 'poleerimine', false)`, [A.clinicId])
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
const doneOn = (j: string, date: string) =>
  db.query(`update public.jobs set status = 'valmis', valmis_kuupaev = $2 where id = $1`, [j, date])

type Rev = Record<string, unknown>
const remake = (over: Rev = {}): Rev => ({
  id: 'rv1', ts: '2026-12-11T10:00:00Z', note: 'chipped', reasons: ['Purunemine'],
  status: 'printimine', from_step: 'printimine', redo_steps: ['printimine', 'poleerimine'],
  work_items: [{ id: 'x', too: 'Kroon', hambad: '11' }], ...over,
})
const setRevisions = (j: string, revs: Rev[]) =>
  db.query(`update public.jobs set revisions = $2::jsonb where id = $1`, [j, JSON.stringify(revs)])
const lines = async (j: string) => (await db.query<{ stage_key: string; profile_id: string; amount: string; round: number; revision: string | null; redo: boolean | null }>(
  `select stage_key, profile_id, amount::text, round, detail->>'revision' as revision, (detail->>'redo')::boolean as redo
     from public.job_step_pay where job_id = $1 and voided_at is null order by created_at, stage_key`, [j])).rows

describe('a remake pays its redone steps by "pay again on redo"', () => {
  it('moving past a redone step pays its doer for the remake\'s own items, once; a step whose setting is off pays nothing', async () => {
    const j = await job()
    expect((await db.query<{ n: number }>(`select count(*)::int as n from public.job_stage where job_id = $1 and step_pay`, [j])).rows[0].n).toBe(2)
    await doneOn(j, '2026-12-10')
    // Made at its start step: nothing done yet.
    await setRevisions(j, [remake()])
    expect(await lines(j)).toEqual([])
    // Printing redone (1 tooth at 10): paid again, as its setting says.
    await setRevisions(j, [remake({ status: 'poleerimine' })])
    expect(await lines(j)).toEqual([{ stage_key: 'printimine', profile_id: tester, amount: '10.00', round: 1, revision: 'rv1', redo: true }])
    // Polishing redone: its "pay again on redo" is off.
    await setRevisions(j, [remake({ status: 'valmis' })])
    expect(await lines(j)).toHaveLength(1)
    // Back and forward again: a step pays once per remake.
    await setRevisions(j, [remake({ status: 'printimine' })])
    await setRevisions(j, [remake({ status: 'valmis' })])
    expect(await lines(j)).toHaveLength(1)
    // With the setting on, the next move pays polishing too, in the next round of its step.
    await db.query(`update public.step_pay_setting set pay_on_redo = true where org_id = $1 and stage_key = 'poleerimine'`, [A.clinicId])
    await setRevisions(j, [remake({ status: 'printimine' }), remake({ id: 'rv2', status: 'printimine' })])
    await setRevisions(j, [remake({ status: 'valmis' }), remake({ id: 'rv2', status: 'valmis' })])
    const after = await lines(j)
    expect(after.filter(l => l.revision === 'rv1').map(l => l.stage_key).sort()).toEqual(['poleerimine', 'printimine'])
    expect(after.filter(l => l.revision === 'rv2').map(l => [l.stage_key, l.amount, l.round])).toEqual([['poleerimine', '5.00', 2], ['printimine', '10.00', 2]])
    await db.query(`update public.step_pay_setting set pay_on_redo = false where org_id = $1 and stage_key = 'poleerimine'`, [A.clinicId])
  })

  it('a remake from before 2.5.0 (no steps to redo) or marked not paid pays nothing', async () => {
    const j = await job()
    await doneOn(j, '2026-12-10')
    await setRevisions(j, [remake({ redo_steps: undefined, status: 'disain' }), remake({ id: 'rv2', taspidev: false })])
    await setRevisions(j, [remake({ redo_steps: undefined, status: 'valmis' }), remake({ id: 'rv2', taspidev: false, status: 'valmis' })])
    expect(await lines(j)).toEqual([])
  })

  it('a job on the old rules (done before step pay started) pays nothing for its remakes', async () => {
    const j = await job()
    await doneOn(j, '2026-11-20')
    await setRevisions(j, [remake()])
    await setRevisions(j, [remake({ status: 'valmis' })])
    expect(await lines(j)).toEqual([])
  })

  it('without items of its own, its teeth as the job\'s work type', async () => {
    const j = await job()
    await doneOn(j, '2026-12-10')
    await setRevisions(j, [remake({ work_items: undefined, hambad: '11,12,13' })])
    await setRevisions(j, [remake({ work_items: undefined, hambad: '11,12,13', status: 'poleerimine' })])
    expect((await lines(j)).map(l => l.amount)).toEqual(['30.00'])
  })

  it('nobody runs it by hand', async () => {
    expect(await errorAs(db, { id: doctor }, `select public.make_revision_step_pay(gen_random_uuid(), '{}'::jsonb, 'a', 'b')`)).toMatch(/permission denied/)
  })

  it('the read-only check is ok on every row', async () => {
    const rows = (await db.query<{ check: string; ok: boolean }>(
      readFileSync(join(SQL_DIR, 'maintenance', 'check-revision-step-pay.sql'), 'utf8'))).rows
    expect(rows.filter(r => r.ok === false)).toEqual([])
    expect(rows.length).toBe(6)
  })
})
