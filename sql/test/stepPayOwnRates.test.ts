/**
 * sql/208: a person's own step rate pays, with or without a clinic price for
 * the step (test copy, job FUL-26-0140).
 *
 * Before 208 a step paid by step only when the clinic's table had a price for
 * it, decided once when the step was made. Now a clinic price OR an own rate
 * above 0 of one of the step's people decides, again while the step is not
 * done: when its people change, when it is started or marked done, when a
 * step rate changes. A done step and one held by a payout keep their value.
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
let tech: string
let other: string
let tpl: string

const STAGES = ['disain', 'printimine', 'poleerimine', 'valmis']
const CROWN = 'Kroon'
const BRIDGE = 'Sild'
const ITEMS = [
  { id: 'a', too: CROWN, hambad: '11,21' },
  { id: 'b', too: BRIDGE, hambad: '13,14,15' },
]

async function member(name: string): Promise<string> {
  const id = await createUser(db, name)
  await db.query(`update public.profiles set clinic_id = $1, role = 'worker' where id = $2`, [A.clinicId, id])
  await grant(db, A, id, ['jobs.read'])
  return id
}

interface Node { id: string; stage_key: string; step_pay: boolean; done: boolean }
const nodes = async (job: string): Promise<Node[]> => (await db.query<Node>(
  `select id, stage_key, step_pay, done_at is not null as done from public.job_stage where job_id = $1 order by position, id`, [job])).rows
const stepPayOf = async (node: string) =>
  (await db.query<{ step_pay: boolean }>(`select step_pay from public.job_stage where id = $1`, [node])).rows[0].step_pay
const done = (actor: string, node: string) => errorAs(db, { id: actor }, `select public.mark_job_node_done($1)`, [node])
const undo = (actor: string, node: string) => errorAs(db, { id: actor }, `select public.undo_job_node_done($1)`, [node])
const lines = async (job: string) => (await db.query<{ id: string; stage_key: string; profile_id: string; amount: string; voided: boolean }>(
  `select id, stage_key, profile_id, amount::text, voided_at is not null as voided
     from public.job_step_pay where job_id = $1 order by created_at, id`, [job])).rows
const rate = async (stage: string, profile: string | null, amount: number, workType: string | null = null) =>
  (await db.query<{ id: string }>(
    `insert into public.step_rate (org_id, stage_key, work_type, profile_id, unit, amount) values ($1, $2, $3, $4, 'tooth', $5) returning id`,
    [A.clinicId, stage, workType, profile, amount])).rows[0].id

beforeAll(async () => {
  db = await freshDb()
  A = await createTenant(db, 'Riga')
  await db.query(`insert into public.clinic_settings (clinic_id, pipeline_stages) values ($1, $2)
                  on conflict (clinic_id) do update set pipeline_stages = excluded.pipeline_stages`,
    [A.clinicId, JSON.stringify(STAGES.map(key => ({ key, label: key })))])
  doctor = await createUser(db, 'Dr Ozola')
  await db.query(`update public.profiles set clinic_id = $1, role = 'worker' where id = $2`, [A.clinicId, doctor])
  await grant(db, A, doctor, ['jobs.read', 'jobs.write'])
  tester = await member('Testkasutaja')
  tech = await member('Tehnik')
  other = await member('Other')
  tpl = (await db.query<{ id: string }>(`insert into public.workflow_template (org_id, name) values ($1, 'T') returning id`, [A.clinicId])).rows[0].id
  for (const [i, key] of STAGES.entries()) {
    await db.query(`insert into public.workflow_template_stage (org_id, template_id, stage_key, position) values ($1, $2, $3, $4)`,
      [A.clinicId, tpl, key, i])
  }
  // The clinic prices only design on a crown (as on FUL-26-0140).
  await rate('disain', null, 8, CROWN)
  // Own rates on steps the clinic does not price.
  await rate('printimine', tester, 5)
  await rate('poleerimine', tech, 3, BRIDGE)
}, 120_000)

async function flowJob(flow: { stage_key: string; items: string[]; people?: string[] }[]) {
  return (await rowsAs<{ id: string }>(db, { id: doctor }, `select * from public.create_job($1::jsonb, '{}'::jsonb, $2::jsonb)`,
    [JSON.stringify({ patsient: 'P', template_id: tpl, work_items: ITEMS }), JSON.stringify(flow)]))[0].id
}

describe('an own rate on a step without a clinic price', () => {
  it('pays by step from the start, and pays when done', async () => {
    const j = await flowJob([
      { stage_key: 'disain', items: ['a', 'b'], people: [tech] },
      { stage_key: 'printimine', items: ['a', 'b'], people: [tester] },
      { stage_key: 'poleerimine', items: ['b'], people: [tech] },
      { stage_key: 'valmis', items: ['a', 'b'] },
    ])
    const [design, print, polish, last] = await nodes(j)
    expect([design.step_pay, print.step_pay, polish.step_pay, last.step_pay]).toEqual([true, true, true, false])
    expect(await done(tech, design.id)).toBeNull()
    expect(await done(tester, print.id)).toBeNull()
    expect(await done(tech, polish.id)).toBeNull()
    // Design: the clinic's 8 on the crown's 2 teeth. Printing: Testkasutaja's
    // own 5 on all 5 teeth. Polishing: Tehnik's own 3 on the bridge's 3.
    expect((await lines(j)).map(l => [l.stage_key, l.profile_id, l.amount])).toEqual([
      ['disain', tech, '16.00'], ['printimine', tester, '25.00'], ['poleerimine', tech, '9.00'],
    ])
  })

  it('an own rate for another work type, or of 0, does not switch the step', async () => {
    await rate('printimine', other, 0)
    const j = await flowJob([
      { stage_key: 'poleerimine', items: ['a'], people: [tech] },
      { stage_key: 'printimine', items: ['a'], people: [other] },
      { stage_key: 'valmis', items: ['a', 'b'] },
    ])
    const [polish, print] = await nodes(j)
    expect(polish.step_pay).toBe(false)
    expect(print.step_pay).toBe(false)
  })
})

describe('decided again while the step is not done', () => {
  it('when its people change', async () => {
    const j = await flowJob([
      { stage_key: 'printimine', items: ['a'], people: [] },
      { stage_key: 'valmis', items: ['a', 'b'] },
    ])
    const [print] = await nodes(j)
    expect(print.step_pay).toBe(false)
    expect(await errorAs(db, { id: doctor }, `select public.set_job_node_people($1, $2::uuid[])`, [print.id, [tester]])).toBeNull()
    expect(await stepPayOf(print.id)).toBe(true)
    expect(await errorAs(db, { id: doctor }, `select public.set_job_node_people($1, $2::uuid[])`, [print.id, [other]])).toBeNull()
    expect(await stepPayOf(print.id)).toBe(false)
  })

  it('when a step rate is added, changed or removed; a done step keeps its value and its line', async () => {
    const j = await flowJob([
      { stage_key: 'printimine', items: ['a'], people: [other] },
      { stage_key: 'printimine', items: ['b'], people: [other] },
      { stage_key: 'valmis', items: ['a', 'b'] },
    ])
    const [first, second] = await nodes(j)
    expect([first.step_pay, second.step_pay]).toEqual([false, false])
    // Other's 0 exception becomes 4: both switch.
    expect(await errorAs(db, { id: A.ownerId },
      `update public.step_rate set amount = 4 where org_id = $1 and stage_key = 'printimine' and profile_id = $2`, [A.clinicId, other])).toBeNull()
    expect([await stepPayOf(first.id), await stepPayOf(second.id)]).toEqual([true, true])
    expect(await done(other, first.id)).toBeNull()
    expect((await lines(j)).map(l => [l.profile_id, l.amount])).toEqual([[other, '8.00']])
    // Back to 0: the step not done stops paying by step; the done one keeps.
    expect(await errorAs(db, { id: A.ownerId },
      `update public.step_rate set amount = 0 where org_id = $1 and stage_key = 'printimine' and profile_id = $2`, [A.clinicId, other])).toBeNull()
    expect([await stepPayOf(first.id), await stepPayOf(second.id)]).toEqual([true, false])
    expect((await lines(j)).map(l => [l.profile_id, l.amount, l.voided])).toEqual([[other, '8.00', false]])
    // A clinic price for printing: the step not done switches again; removed, back.
    const clinic = await rate('printimine', null, 2)
    expect(await stepPayOf(second.id)).toBe(true)
    await db.query(`delete from public.step_rate where id = $1`, [clinic])
    expect(await stepPayOf(second.id)).toBe(false)
  })

  it('when it is marked done by someone with an own rate and no people set', async () => {
    const j = await flowJob([
      { stage_key: 'printimine', items: ['b'], people: [] },
      { stage_key: 'valmis', items: ['a', 'b'] },
    ])
    const [print] = await nodes(j)
    expect(print.step_pay).toBe(false)
    expect(await done(A.ownerId, print.id)).toBeNull()
    // The owner has no own rate: still not by step, no line.
    expect(await stepPayOf(print.id)).toBe(false)
    expect(await lines(j)).toEqual([])
    // Undone, then marked done by Testkasutaja (no people: the one who marks it is paid).
    expect(await undo(A.ownerId, print.id)).toBeNull()
    await db.query(`update public.job_stage set done_at = now(), done_by = $2 where id = $1`, [print.id, tester])
    expect(await stepPayOf(print.id)).toBe(true)
    expect((await lines(j)).map(l => [l.profile_id, l.amount])).toEqual([[tester, '15.00']])
  })

  it('a step held by a payout keeps its value after Undo done', async () => {
    const j = await flowJob([
      { stage_key: 'printimine', items: ['a'], people: [tester] },
      { stage_key: 'valmis', items: ['a', 'b'] },
    ])
    const [print] = await nodes(j)
    expect(await done(tester, print.id)).toBeNull()
    const [line] = await lines(j)
    const payout = (await db.query<{ id: string }>(
      `insert into public.worker_payouts (clinic_id, profile_id, period_start, period_end) values ($1, $2, '2026-12-01', '2026-12-31') returning id`,
      [A.clinicId, tester])).rows[0].id
    await db.query(`insert into public.worker_payout_lines (payout_id, job_id, kind, description, amount, line_key) values ($1, $2, 'too', 'x', 10, $3)`,
      [payout, j, 'step:' + line.id])
    expect(await undo(tester, print.id)).toBeNull()
    expect(await errorAs(db, { id: doctor }, `select public.set_job_node_people($1, $2::uuid[])`, [print.id, [other]])).toBeNull()
    expect(await stepPayOf(print.id)).toBe(true)
  })
})

describe('the read-only check (sql/maintenance/check-step-pay-own-rates.sql)', () => {
  it('every check is ok', async () => {
    const rows = (await db.query<{ check: string; ok: boolean }>(
      readFileSync(join(SQL_DIR, 'maintenance', 'check-step-pay-own-rates.sql'), 'utf8'))).rows
    expect(rows.length).toBe(9)
    expect(rows.filter(r => !r.ok)).toEqual([])
    expect(rows[8].check).toMatch(/^steps not done that pay by step: \d+, of them by an own rate only: [1-9]/)
  })

  it('finds a step not done that pays by step with nothing to pay it', async () => {
    const j = await flowJob([
      { stage_key: 'printimine', items: ['a'], people: [other] },
      { stage_key: 'valmis', items: ['a', 'b'] },
    ])
    const [print] = await nodes(j)
    await db.query(`update public.job_stage set step_pay = true where id = $1`, [print.id])
    const rows = (await db.query<{ check: string; ok: boolean }>(
      readFileSync(join(SQL_DIR, 'maintenance', 'check-step-pay-own-rates.sql'), 'utf8'))).rows
    expect(rows.filter(r => !r.ok).map(r => r.check)).toEqual(['no step not done and not held pays by step without a clinic price or an own rate'])
    await db.query(`update public.job_stage set step_pay = false where id = $1`, [print.id])
  })
})
