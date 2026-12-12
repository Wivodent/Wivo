/**
 * The job's pay, person by person, by step and by the old rules (test copy,
 * FUL-26-0140: a crown and a bridge, steps split between Testkasutaja and
 * Tehnik; the job page showed nobody's pay).
 */
import './_domStub'
import { describe, it, expect } from 'vitest'
import type { Job } from '../types/job'
import type { WorkType } from '../config/workTypes'
import type { WorkerRate } from './earnings'
import type { JobStage } from './jobStages'
import type { StepPayLine, StepRate, StageKind } from '@shared/workflow/stepPay'
import {
  jobPayBreakdown, payCostLines, expectedStepKey, stepLinesBehind, withTotals, completionDateState, type JobPayInput,
} from './jobPayBreakdown'
import { jobCosts, jobTotalCosts } from './jobCosts'

const TYPES: WorkType[] = [{ nimi: 'Kroon', hex: '#3B82F6' }, { nimi: 'Sild', hex: '#10B981' }]
const TECH = 'tehnik'
const TESTER = 'testkasutaja'

const rule = (over: Partial<WorkerRate>): WorkerRate => ({
  id: 'r1', clinic_id: 'c', profile_id: TECH, applies_to: 'too', work_type: null, priority: 0,
  kind: 'hammas', amount: 15, label: null, pay_revisions: false, auto_hours: false, hours_per_day: null,
  work_days: '12345', active_from: null, active_to: null, note: null,
  created_at: '2026-01-01', updated_at: '2026-01-01', ...over,
} as WorkerRate)

const job = (over: Partial<Job> = {}): Job => ({
  id: 'job-1', job_code: 'FUL-26-0140', status: 'disain', kuupaev: '2026-12-01', patsient: 'X', patient_id: null,
  customer_id: null, customer_ref: null, too: 'Kroon', materjal: null, masina: null, print_id: null, disain_id: null,
  extra_costs: [], varv: null, hambad: '11,21,13,14,15', kirjeldus: null, valmis_aeg: null, valmis_kuupaev: null,
  kiirtoo: false, delivery_status: 'labor', delivered_at: null,
  work_items: [{ id: 'a', too: 'Kroon', hambad: '11,21' }, { id: 'b', too: 'Sild', hambad: '13,14,15' }],
  revisions: [], markused: [], extras: [], hind: null, disain_hind: null, makstud: false, makse_kuupaev: null,
  assigned_to: TECH, designed_by: TECH, created_at: '2026-12-01', updated_at: '2026-12-01', ...over,
} as Job)

const stage = (id: string, stageKey: string, over: Partial<JobStage> = {}): JobStage => ({
  id, stageKey, position: 0, task: null, skipped: false, startedAt: null, startedBy: null,
  doneAt: null, doneBy: null, people: [], itemIds: null, stepPay: true, ...over,
})

const R = (stageKey: string, amount: number, o: Partial<StepRate> = {}): StepRate =>
  ({ stageKey, workType: null, profileId: null, unit: 'tooth', amount, ...o })

const line = (o: Partial<StepPayLine>): StepPayLine => ({
  id: 'l1', job_id: 'job-1', job_stage_id: 's-design', stage_key: 'disain', profile_id: TECH, round: 1,
  unit: 'tooth', qty: 2, rate: 8, amount: 16, rush: 1, detail: { items: [{ too: 'Kroon', teeth: 2 }], people: 1 },
  earned_on: '2026-12-05', source: 'auto', reason: null, voided_at: null, void_reason: null, reassigned_from: null,
  created_at: '2026-12-05', job_code: 'FUL-26-0140', job_cancelled: false, frozen: false, ...o,
})

const kinds: Record<string, StageKind> = { disain: 'design', printimine: 'work', poleerimine: 'work', glasuur: 'work', valmis: 'work' }

// Tehnik's old rules: 15 EUR/tooth on all work, 10 EUR/tooth design.
const RULES = [rule({}), rule({ id: 'r2', applies_to: 'disain', amount: 10 })]
// Only design on a crown is a clinic price; the rest are own rates.
const STEP_RATES = [
  R('disain', 8, { workType: 'Kroon' }),
  R('printimine', 5, { profileId: TESTER }),
  R('poleerimine', 2, { profileId: TESTER }),
  R('glasuur', 3, { profileId: TECH }),
]
const STAGES = [
  stage('s-design', 'disain', { people: [TECH], itemIds: ['a', 'b'] }),
  stage('s-print', 'printimine', { people: [TESTER] }),
  stage('s-polish', 'poleerimine', { people: [TESTER] }),
  stage('s-glaze', 'glasuur', { people: [TECH] }),
  stage('s-done', 'valmis', { stepPay: false }),
]

const input = (o: Partial<JobPayInput> = {}): JobPayInput => ({
  job: job(), rates: RULES, types: TYPES, doneStageKey: 'valmis', today: '2026-12-11',
  workers: [{ id: TECH }, { id: TESTER }], stages: STAGES, stepRates: STEP_RATES, stepLines: [],
  stageKind: k => kinds[k] ?? 'work', ...o,
})

const summary = (b: ReturnType<typeof jobPayBreakdown>) => Object.fromEntries(b.people.map(p => [
  p.profileId ?? '-', p.lines.map(l => [l.source, l.stageKey ?? l.key.split(':')[0], l.status, l.amount, l.bothPay]),
]))

describe('jobPayBreakdown: FUL-26-0140', () => {
  it('nothing done yet: every person, every step and old rule, expected by today\'s rates', () => {
    const b = jobPayBreakdown(input())
    expect(summary(b)).toEqual({
      // Tehnik: 15 x 5 teeth and 10 x 5 by the rules; the design step's clinic
      // 8 x 2 (crown only) and their own glazing 3 x 5 by step. Rule and step
      // both pay them for the same work: said on each.
      [TECH]: [
        ['rule', 'job', 'expected', 75, true],
        ['rule', 'design', 'expected', 50, true],
        ['step', 'disain', 'expected', 16, true],
        ['step', 'glasuur', 'expected', 15, true],
      ],
      // Testkasutaja: own rates on steps with no clinic price, 5 x 5 and 2 x 5.
      [TESTER]: [
        ['step', 'printimine', 'expected', 25, false],
        ['step', 'poleerimine', 'expected', 10, false],
      ],
    })
    expect(b.people.map(p => [p.profileId, p.total, p.earned, p.expected])).toEqual([
      [TECH, 156, 0, 156], [TESTER, 35, 0, 35],
    ])
    expect(b.total).toBe(191)
    expect(b.bothPay).toBe(true)
  })

  it('a done step shows its line as earned (the database\'s amount), and is not expected again; a voided line is not there', () => {
    const b = jobPayBreakdown(input({
      stages: STAGES.map(s => (s.id === 's-design' ? { ...s, doneAt: '2026-12-05T10:00:00Z', doneBy: TECH } : s)),
      stepLines: [line({}), line({ id: 'l0', amount: 99, voided_at: '2026-12-05T11:00:00Z' }), line({ id: 'x', job_id: 'other' })],
    }))
    const tech = b.people.find(p => p.profileId === TECH)!
    expect(tech.lines.filter(l => l.stageKey === 'disain').map(l => [l.key, l.status, l.amount])).toEqual([['step:l1', 'earned', 16]])
    expect([tech.earned, tech.expected, tech.total]).toEqual([16, 140, 156])
  })

  it('a done job: its rule lines are earned', () => {
    const b = jobPayBreakdown(input({ job: job({ status: 'valmis', valmis_kuupaev: '2026-12-09' }) }))
    const tech = b.people.find(p => p.profileId === TECH)!
    expect(tech.lines.filter(l => l.source === 'rule').map(l => l.status)).toEqual(['earned', 'earned'])
  })

  it('a step nobody is on yet: the clinic\'s rate, for nobody in particular; who started it is paid', () => {
    const b = jobPayBreakdown(input({
      stages: [stage('s-design', 'disain'), stage('s-glaze', 'glasuur', { startedBy: TECH })],
      rates: [],
    }))
    expect(summary(b)).toEqual({
      '-': [['step', 'disain', 'expected', 16, false]],
      [TECH]: [['step', 'glasuur', 'expected', 15, false]],
    })
    expect(b.people.find(p => p.profileId === null)!.lines[0].key).toBe(expectedStepKey('s-design', null))
  })

  it('a step that does not pay by step, a skipped one, the done stage: nothing expected', () => {
    const b = jobPayBreakdown(input({
      rates: [],
      stages: [
        stage('s-print', 'printimine', { people: [TESTER], stepPay: false }),
        stage('s-polish', 'poleerimine', { people: [TESTER], skipped: true }),
        stage('s-done', 'valmis', { people: [TECH] }),
      ],
      stepRates: [...STEP_RATES, R('valmis', 9)],
    }))
    expect(b.people).toEqual([])
    expect(b.total).toBe(0)
  })

  it('rush and a split, as make_step_pay: in whole cents, the leftover cent to the first id', () => {
    const b = jobPayBreakdown(input({
      job: job({ kiirtoo: true }), rates: [],
      workers: [{ id: TECH, kiirtoo_kordaja: 1.5 }, { id: TESTER }],
      stages: [stage('s-glaze', 'glasuur', { people: [TECH] }), stage('s-print', 'printimine', { people: [TESTER, 'a-third', TECH] })],
      stepRates: [R('glasuur', 3, { profileId: TECH }), R('printimine', 10, { unit: 'job' })],
    }))
    expect(summary(b)).toEqual({
      [TECH]: [['step', 'glasuur', 'expected', 22.5, false], ['step', 'printimine', 'expected', 5, false]],
      'a-third': [['step', 'printimine', 'expected', 3.34, false]],
      [TESTER]: [['step', 'printimine', 'expected', 3.33, false]],
    })
  })

  it('both pay only where both really pay', () => {
    // Their own 0 on glazing: the step pays them nothing, so no line and no "both pay".
    // A design rule and a work step: different work.
    const b = jobPayBreakdown(input({
      rates: [rule({ id: 'r2', applies_to: 'disain', amount: 10 })],
      stages: [stage('s-glaze', 'glasuur', { people: [TECH] }), stage('s-print', 'printimine', { people: [TECH] })],
      stepRates: [R('glasuur', 0, { profileId: TECH }), R('glasuur', 6), R('printimine', 5)],
    }))
    expect(summary(b)).toEqual({
      [TECH]: [['rule', 'design', 'expected', 50, false], ['step', 'printimine', 'expected', 25, false]],
    })
    expect(b.bothPay).toBe(false)
  })
})

describe('the cost price reads the same lines', () => {
  const costInput = {
    job: job(), rates: RULES, workTypes: TYPES, materialCosts: {}, materialPrices: {},
    workers: [{ id: TECH, full_name: 'Tehnik' }, { id: TESTER, full_name: 'Testkasutaja' }], on: '2026-12-11',
  }

  it('technician and designer buckets are the pay card\'s lines, and the total includes them', () => {
    const b = jobPayBreakdown(input())
    const pay = payCostLines(b, id => (id === TECH ? 'Tehnik' : id === TESTER ? 'Testkasutaja' : '-'))
    const c = jobCosts({ ...costInput, pay })
    const cat = (k: string) => c.categories.find(x => x.key === k)!
    // Design: the rule's 50 and the design step's 16. Everything else: 75 + 15 + 25 + 10.
    expect(cat('disainija').amount).toBe(66)
    expect(cat('tehnik').amount).toBe(125)
    expect(cat('tehnik').amount + cat('disainija').amount).toBe(b.total)
    expect(cat('tehnik').lines.map(l => l.label)).toContain('printimine · Kroon + Sild (Testkasutaja)')
    expect(c.total).toBe(191)
  })

  it('without the pay lines: the rules re-derived, as before (no step pay)', () => {
    const c = jobCosts(costInput)
    expect(c.categories.find(x => x.key === 'tehnik')!.amount).toBe(75)
    expect(c.categories.find(x => x.key === 'disainija')!.amount).toBe(50)
  })
})

describe('a remake\'s pay on the job (2.5.0, sql/211)', () => {
  const REV = { id: 'rv1', ts: '2026-12-10T10:00:00Z', note: 'chipped', status: 'poleerimine', redo_steps: ['printimine', 'poleerimine'] }
  const redo = line({
    id: 'l-redo', job_stage_id: 's-print', stage_key: 'printimine', profile_id: TESTER, amount: 10, round: 2,
    detail: { items: [{ too: 'Kroon', teeth: 1 }], people: 1, revision: 'rv1', redo: true }, earned_on: '2026-12-11',
  })
  const costInput = {
    rates: RULES, workTypes: TYPES, materialCosts: {}, materialPrices: {},
    workers: [{ id: TECH, full_name: 'Tehnik' }, { id: TESTER, full_name: 'Testkasutaja' }], on: '2026-12-11',
  }

  it('a redone step\'s line is on the card, paid, named with the remake; the job\'s own step is still its own', () => {
    const b = jobPayBreakdown(input({ job: job({ revisions: [REV] as Job['revisions'] }), stepLines: [redo] }))
    const tester = b.people.find(p => p.profileId === TESTER)!
    const l = tester.lines.find(x => x.key === 'step:l-redo')!
    expect(l).toMatchObject({ source: 'step', status: 'earned', revisionId: 'rv1', amount: 10, stageKey: 'printimine', bothPay: false })
    expect(l.description).toMatch(/#1$/)
    expect(tester.lines.some(x => x.stageKey === 'printimine' && x.status === 'expected' && x.revisionId === null)).toBe(true)
  })

  it('the cost price counts it as the remake\'s labour, never as the job\'s own work', () => {
    const j = job({ revisions: [REV] as Job['revisions'] })
    const b = jobPayBreakdown(input({ job: j, stepLines: [redo] }))
    const pay = payCostLines(b, () => 'x')
    expect(pay.revisions).toEqual({ rv1: 10 })
    expect(pay.work.some(w => w.label.includes('#1'))).toBe(false)
    const total = jobTotalCosts({ ...costInput, job: j, doneStageKey: 'valmis', pay })
    expect(total.revisions[0].labour).toBe(10)
  })
})

describe('test copy, 12 Dec, FUL-26-0140: a done step keeps its line on the card', () => {
  // Disain to Poleerimine done by Testkasutaja, 40 EUR each; Varvimine done and
  // pays nothing (another person's own rate only); Glazing open for Tehnik.
  const done = (id: string, key: string, o: Partial<JobStage> = {}) =>
    stage(id, key, { people: [TESTER], doneAt: '2026-12-12T09:00:00Z', doneBy: TESTER, ...o })
  const STAGES_0140 = [
    done('s1', 'disain'), done('s2', 'printimine'), done('s3', 'puhastus'), done('s4', 'poleerimine'),
    done('s5', 'varvimine', { stepPay: false }),
    stage('s6', 'glasuur', { people: [TECH] }),
    stage('s7', 'valmis', { stepPay: false }),
  ]
  const RATES_0140 = [R('glasuur', 8, { profileId: TECH }), R('varvimine', 10, { profileId: TECH })]
  const earned = (id: string, stageId: string, key: string) =>
    line({ id, job_stage_id: stageId, stage_key: key, profile_id: TESTER, unit: 'job', qty: 1, rate: 40, amount: 40, earned_on: '2026-12-12' })
  const LINES = [earned('a', 's1', 'disain'), earned('b', 's2', 'printimine'), earned('c', 's3', 'puhastus'), earned('d', 's4', 'poleerimine')]

  it('the lines read before Mark done lack the done steps\' lines: the list is behind, so it is read again', () => {
    // Today's card had no way to know: it showed only Tehnik's glazing.
    expect(stepLinesBehind(STAGES_0140, [], 'valmis')).toBe(
      ['s1', 's2', 's3', 's4'].map(id => `${id}@2026-12-12T09:00:00Z`).join(','))
    // Up to date: nothing to wait for. Varvimine pays no step and is not waited for.
    expect(stepLinesBehind(STAGES_0140, LINES, 'valmis')).toBe('')
    // A line the payroll manager removed is still the step's line.
    expect(stepLinesBehind(STAGES_0140, LINES.map(l => ({ ...l, voided_at: '2026-12-12T10:00:00Z' })), 'valmis')).toBe('')
    // Someone who reads only their own lines waits only for their own steps.
    expect(stepLinesBehind(STAGES_0140, [], 'valmis', TECH)).toBe('')
    // Done again after Undo done: a new key, read again.
    const again = STAGES_0140.map(s => (s.id === 's1' ? { ...s, doneAt: '2026-12-12T11:00:00Z' } : s))
    expect(stepLinesBehind(again, LINES.slice(1), 'valmis')).toBe('s1@2026-12-12T11:00:00Z')
  })

  it('with the lines read: every done step earned on its day, glazing expected, the footer sums both', () => {
    const b = jobPayBreakdown(input({ job: job({ status: 'glasuur' }), rates: [], stages: STAGES_0140, stepRates: RATES_0140, stepLines: LINES }))
    const tester = b.people.find(p => p.profileId === TESTER)!
    expect(tester.lines.map(l => [l.stageKey, l.status, l.earnedOn, l.amount])).toEqual([
      ['disain', 'earned', '2026-12-12', 40], ['printimine', 'earned', '2026-12-12', 40],
      ['puhastus', 'earned', '2026-12-12', 40], ['poleerimine', 'earned', '2026-12-12', 40],
    ])
    const tech = b.people.find(p => p.profileId === TECH)!
    expect(tech.lines.map(l => [l.stageKey, l.status, l.teeth, l.amount])).toEqual([['glasuur', 'expected', 5, 40]])
    expect([b.earned, b.expected, b.total]).toEqual([160, 40, 200])
    expect(tester.total).toBe(160)
  })

  it('a line a confirmed payout holds: "in payout" with its period, still counted as earned', () => {
    const b = jobPayBreakdown(input({
      job: job({ status: 'glasuur' }), rates: [], stages: STAGES_0140, stepRates: RATES_0140, stepLines: LINES,
      payouts: [{ profile_id: TESTER, period_start: '2026-12-01', period_end: '2026-12-31', lines: [{ line_key: 'step:a' }, { line_key: null }] }],
    }))
    const tester = b.people.find(p => p.profileId === TESTER)!
    expect(tester.lines.map(l => [l.stageKey, l.status, l.payoutPeriod?.start ?? null])).toEqual([
      ['disain', 'payout', '2026-12-01'], ['printimine', 'earned', null], ['puhastus', 'earned', null], ['poleerimine', 'earned', null],
    ])
    expect(b.earned).toBe(160)
    // Someone else's payout does not hold this person's line.
    const other = jobPayBreakdown(input({
      job: job({ status: 'glasuur' }), rates: [], stages: STAGES_0140, stepRates: RATES_0140, stepLines: LINES,
      payouts: [{ profile_id: TECH, period_start: '2026-12-01', period_end: '2026-12-31', lines: [{ line_key: 'step:a' }] }],
    }))
    expect(other.people.find(p => p.profileId === TESTER)!.lines[0].status).toBe('earned')
  })

  it('Undo done: the removed line goes, the step is expected again', () => {
    const undone = STAGES_0140.map(s => (s.id === 's4' ? { ...s, doneAt: null, doneBy: null } : s))
    const lines = LINES.map(l => (l.id === 'd' ? { ...l, voided_at: '2026-12-12T12:00:00Z', void_reason: 'Undo done' } : l))
    const b = jobPayBreakdown(input({
      job: job({ status: 'poleerimine' }), rates: [], stages: undone, stepRates: [...RATES_0140, R('poleerimine', 40, { unit: 'job', profileId: TESTER })], stepLines: lines,
    }))
    const tester = b.people.find(p => p.profileId === TESTER)!
    expect(tester.lines.filter(l => l.stageKey === 'poleerimine').map(l => [l.status, l.amount])).toEqual([['expected', 40]])
  })

  it('only the viewer: their totals', () => {
    const b = jobPayBreakdown(input({ job: job({ status: 'glasuur' }), rates: [], stages: STAGES_0140, stepRates: RATES_0140, stepLines: LINES }))
    const mine = withTotals(b.people.filter(p => p.profileId === TECH))
    expect([mine.earned, mine.expected, mine.total]).toEqual([0, 40, 40])
  })
})

describe('completion date on the job page', () => {
  it('"missing, pay went by the due date" only for a done job', () => {
    expect(completionDateState({ status: 'glasuur', valmis_kuupaev: null }, 'valmis')).toBe('none')
    expect(completionDateState({ status: 'valmis', valmis_kuupaev: null }, 'valmis')).toBe('missing')
    expect(completionDateState({ status: 'valmis', valmis_kuupaev: '2026-12-12' }, 'valmis')).toBe('date')
  })
})
