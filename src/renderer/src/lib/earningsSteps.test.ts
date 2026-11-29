/**
 * Step pay in the payroll engine (docs/WORK-STEPS-PLAN.md, sql/155).
 *
 *   1. Kevin's 15 €/tooth: with no step lines the engine's output is exactly
 *      what it was — the same lines, to the cent, whether `stepLines` is
 *      absent or empty. earnings.test.ts and earningsStages.test.ts run
 *      unchanged on top of this.
 *   2. Step lines are added on top: the person's own, unvoided, in the period,
 *      not yet paid, keyed `step:<id>`, dated by the step.
 *   3. Lines paying one person twice for the same thing are found (item T).
 *   4. Every job line reads step or rule · work type · job code, never a patient.
 */
import { describe, it, expect } from 'vitest'
import type { Job, WorkItem } from '../types/job'
import type { WorkType } from '../config/workTypes'
import type { StepPayLine } from '@shared/workflow/stepPay'
import {
  calculateEarnings, backlogPeriods, earningsTotal, linesPaidTwice,
  type WorkerRate, type RateKind, type RateScope, type EarningsContext,
} from './earnings'

const DONE = 'valmis'
const TYPES: WorkType[] = [{ nimi: 'Kroon', hex: '#3B82F6' }, { nimi: 'Sild', hex: '#8B5CF6' }]
let seq = 0

function rate(profile_id: string, over: Partial<WorkerRate> & { kind: RateKind; amount: number }): WorkerRate {
  return {
    id: `rate-${++seq}`, clinic_id: 'clinic', profile_id,
    applies_to: 'too' as RateScope, work_type: null, priority: 0, additive: false, label: null,
    pay_revisions: false, auto_hours: false, hours_per_day: null, work_days: '12345',
    active_from: null, active_to: null, note: null, created_at: '2026-01-01', updated_at: '2026-01-01',
    ...over,
  }
}
const item = (too: string, hambad: string): WorkItem => ({ id: `item-${++seq}`, too, hambad })
function job(over: Partial<Job> = {}): Job {
  return {
    id: `job-${++seq}`, status: DONE, kuupaev: '2026-11-01', patsient: 'Mari Maasikas',
    patient_id: null, customer_id: null, customer_ref: null, too: null, materjal: null, masina: null,
    print_id: null, disain_id: null, extra_costs: [], varv: null, hambad: null, kirjeldus: null,
    valmis_aeg: null, valmis_kuupaev: '2026-11-10', kiirtoo: false, delivery_status: 'labor',
    delivered_at: null, work_items: [], revisions: [], markused: [], extras: [], hind: null,
    disain_hind: null, makstud: false, makse_kuupaev: null, assigned_to: null, designed_by: null,
    created_at: '2026-11-01', updated_at: '2026-11-01',
    ...over,
  } as Job
}
function stepLine(over: Partial<StepPayLine> = {}): StepPayLine {
  return {
    id: `line-${++seq}`, job_id: null, job_stage_id: null, stage_key: 'disain', profile_id: 'anna', round: 1,
    unit: 'tooth', qty: 3, rate: 8, amount: 24, rush: 1,
    detail: { items: [{ too: 'Kroon', teeth: 3 }], job_code: 'TF-261127-001', people: 1 },
    earned_on: '2026-11-12', source: 'auto', reason: null, voided_at: null, void_reason: null,
    reassigned_from: null, created_at: '2026-11-12T10:00:00Z', job_code: 'TF-261127-001',
    job_cancelled: false, frozen: false,
    ...over,
  }
}
/** linesPaidTwice with every step line on one step. */
const twice = (lines: Parameters<typeof linesPaidTwice>[0], rules: WorkerRate[], kindOf: () => 'work' | 'design' | 'model', stage = 'design') =>
  linesPaidTwice(lines, { rules, stageOf: () => stage, kindOf })
const ctx = (profileId: string, rates: WorkerRate[], jobs: Job[], over: Partial<EarningsContext> = {}): EarningsContext => ({
  profileId, rates, jobs, hours: [], types: TYPES,
  periodStart: '2026-11-01', periodEnd: '2026-11-30', doneStageKey: DONE, lang: 'en', ...over,
})

describe('no step lines: the engine is unchanged', () => {
  it('Kevin, 15 €/tooth, crown on 14, 15, 16: 45.00 €, the same with stepLines absent or empty', () => {
    const rates = [rate('kevin', { kind: 'hammas', amount: 15 })]
    const jobs = [job({ assigned_to: 'kevin', work_items: [item('Kroon', '14,15,16')] })]
    const without = calculateEarnings(ctx('kevin', rates, jobs))
    const empty = calculateEarnings(ctx('kevin', rates, jobs, { stepLines: [] }))
    const othersOnly = calculateEarnings(ctx('kevin', rates, jobs, { stepLines: [stepLine({ profile_id: 'anna' })] }))
    expect(without).toEqual(empty)
    expect(without).toEqual(othersOnly)
    expect(without).toHaveLength(1)
    expect(without[0]).toMatchObject({ key: `job:${jobs[0].id}`, qty: 3, rate: 15, amount: 45 })
  })

  it('a varied month: identical lines with and without an empty step list', () => {
    const rates = [
      rate('t', { kind: 'hammas', amount: 15 }),
      rate('t', { kind: 'too', amount: 200, work_type: 'Sild', priority: 10 }),
      rate('t', { kind: 'hammas', amount: 4, applies_to: 'disain' }),
      rate('t', { kind: 'kuu', amount: 900 }),
    ]
    const jobs = [
      job({ assigned_to: 't', designed_by: 't', work_items: [item('Kroon', '11,21'), item('Sild', '14,15,16')], hind: 900 }),
      job({ assigned_to: 't', kiirtoo: true, work_items: [item('Kroon', '36')], hind: 120 }),
      job({ assigned_to: 't', status: 'disain', work_items: [item('Kroon', '46')] }),
    ]
    expect(calculateEarnings(ctx('t', rates, jobs, { rushMultiplier: 1.5 })))
      .toEqual(calculateEarnings(ctx('t', rates, jobs, { rushMultiplier: 1.5, stepLines: [] })))
  })
})

describe('step lines are added on top', () => {
  it('the person\'s own line, described by step, work types and job code', () => {
    const l = stepLine()
    const out = calculateEarnings(ctx('anna', [], [], { stepLines: [l], stageLabel: k => (k === 'disain' ? 'Design' : k) }))
    expect(out).toEqual([{
      key: `step:${l.id}`, job_id: null, revision_id: null, work_hours_id: null,
      kind: 'hammas', description: 'Design · Kroon · TF-261127-001',
      qty: 3, rate: 8, amount: 24, earned_on: '2026-11-12',
    }])
  })

  it('left out: someone else\'s, voided, outside the period, already paid', () => {
    const paid = stepLine()
    const out = calculateEarnings(ctx('anna', [], [], {
      stepLines: [
        stepLine({ profile_id: 'janis' }),
        stepLine({ voided_at: '2026-11-13T00:00:00Z', void_reason: 'x' }),
        stepLine({ earned_on: '2026-10-31' }),
        paid,
      ],
      alreadyPaid: new Set([`step:${paid.id}`]),
    }))
    expect(out).toEqual([])
  })

  it('a per-job line is kind "too"; a redo, rush, a split and a manual line say so', () => {
    const out = calculateEarnings(ctx('anna', [], [], {
      stepLines: [
        stepLine({ unit: 'job', qty: 1, rate: 20, amount: 20, round: 2, rush: 1.5, detail: { items: [{ too: 'Splint' }], people: 2 } }),
        stepLine({ source: 'manual', reason: 'Redo paid', unit: 'job', qty: 1, rate: 12, amount: 12, round: 0 }),
      ],
    }))
    expect(out.map(l => [l.kind, l.description])).toEqual([
      ['too', 'disain · Splint · TF-261127-001 · redo 2 · rush ×1.5 · shared by 2'],
      ['too', 'disain · Redo paid · TF-261127-001'],
    ])
  })

  it('the rule line and the step line both pay, and the total is their sum', () => {
    const j = job({ assigned_to: 'anna', work_items: [item('Kroon', '13,12,11')] })
    const out = calculateEarnings(ctx('anna', [rate('anna', { kind: 'hammas', amount: 15 })], [j], {
      stepLines: [stepLine({ job_id: j.id })],
    }))
    expect(earningsTotal(out)).toBe(45 + 24)
    expect([...twice(out, [], () => 'design')].sort()).toEqual([out[0].key, out[1].key].sort())
  })

  it('earlier months owe their step lines too', () => {
    const periods = backlogPeriods(ctx('anna', [], [], { stepLines: [stepLine({ earned_on: '2026-10-20' })] }))
    expect(periods.map(p => [p.month, p.total])).toEqual([['2026-10', 24]])
  })
})

describe('linesPaidTwice: the same thing paid twice, not just two lines on a job', () => {
  const base = { revision_id: null, work_hours_id: null, kind: 'too' as const, description: '', qty: 1, rate: 1, amount: 1, earned_on: '2026-11-01' }
  const L = (key: string, job_id: string, revision_id: string | null = null) => ({ ...base, key, job_id, revision_id })

  it('a model rule and a design step: not twice; a model step: twice', () => {
    const lines = [L('step:1', 'a'), L('mudel:a', 'a')]
    expect([...twice(lines, [], () => 'design')]).toEqual([])
    expect([...twice(lines, [], () => 'model')].sort()).toEqual(['mudel:a', 'step:1'])
  })

  it('a design rule only against a design step; the work rule against any step but a model one', () => {
    expect([...twice([L('step:1', 'a'), L('design:a', 'a')], [], () => 'work')]).toEqual([])
    expect([...twice([L('step:1', 'a'), L('design:a', 'a')], [], () => 'design')]).toHaveLength(2)
    expect([...twice([L('step:1', 'a'), L('job:a', 'a')], [], () => 'work')]).toHaveLength(2)
    expect([...twice([L('step:1', 'a'), L('job:a', 'a')], [], () => 'model')]).toEqual([])
  })

  it('an extra or an option is not a step, unless Convert to step made that option from it', () => {
    const extra = rate('t', { id: 'x', kind: 'too', amount: 9, additive: true })
    const converted = rate('t', { id: 'y', kind: 'too', amount: 9, option_key: 'step-glazing' })
    expect([...twice([L('step:1', 'a'), L('extra:x:a', 'a')], [extra], () => 'work')]).toEqual([])
    expect([...twice([L('step:1', 'a'), L('option:y:a', 'a')], [converted], () => 'work', 'glazing')]).toHaveLength(2)
    expect([...twice([L('step:1', 'a'), L('option:y:a', 'a')], [converted], () => 'work', 'design')]).toEqual([])
  })

  it('remakes and other jobs do not count', () => {
    expect([...twice([L('step:1', 'a'), L('rev:a:r1', 'a', 'r1'), L('job:b', 'b')], [], () => 'work')]).toEqual([])
  })
})

describe('every job line: step or rule · work type · job code, never a patient', () => {
  it('rule lines, the design, the model and an extra', () => {
    const rules = [
      rate('t', { kind: 'hammas', amount: 15 }),
      rate('t', { kind: 'hammas', amount: 4, applies_to: 'disain', label: 'Hamba Disain' }),
      rate('t', { kind: 'too', amount: 10, applies_to: 'mudel' }),
      rate('t', { kind: 'too', amount: 9, additive: true, label: 'Gum design' }),
    ]
    const j = job({ assigned_to: 't', designed_by: 't', mudel: true, job_code: 'FUL-26-0133', work_items: [item('Kroon', '11')] })
    const out = calculateEarnings(ctx('t', rules, [j]))
    expect(out.map(l => l.description).sort()).toEqual([
      'Gum design · Kroon · FUL-26-0133',
      'Hamba Disain · Kroon · FUL-26-0133',
      'Model · Kroon · FUL-26-0133',
      'Work · Kroon · FUL-26-0133',
    ].sort())
    expect(out.some(l => l.description.includes('Mari'))).toBe(false)
  })
})
