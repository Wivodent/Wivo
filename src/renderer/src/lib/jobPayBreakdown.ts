/**
 * Everything one job pays, person by person: by the old worker rules and by
 * step (test copy, FUL-26-0140: the job page showed nobody's pay once step
 * pay was involved).
 *
 * - Rule lines come from the pay engine itself (calculateEarnings), asked
 *   about this job only, as if it were done today when it is not.
 * - A remake's lines (2.5.0): its pay by the old rules once it is finished,
 *   and its redone steps' step lines (sql/211), all "paid" and marked with
 *   the remake (`revisionId`). The cost price counts them as the remake's
 *   (lib/jobCosts jobTotalCosts), never as the job's own work.
 * - Step lines of done steps are the database's own (job_step_pay, read by
 *   my_step_pay_lines): "earned" on the day the step was done, or "in
 *   payout" once a confirmed payout holds the line (its period said).
 * - Steps not done yet that pay by step (job_stage.step_pay, sql/208): what
 *   they would pay by today's rates, the way make_step_pay will (sql/155):
 *   the step's people, else who started it; each priced by their own rate or
 *   the clinic's, the rush, the split in whole cents. "expected". With nobody
 *   on the step yet, the clinic's rate, for nobody in particular.
 *
 * "Both pay" is linesPaidTwice over each person's lines: a rule and a step
 * that pay for the same work, both really paying this person on this job.
 *
 * Pure: the card (components/JobDetail/JobPayCard) and the cost price
 * (lib/jobCosts) read the same numbers from here.
 */
import type { Job } from '../types/job'
import { jobWorkItems } from '../types/job'
import type { WorkType } from '../config/workTypes'
import type { Lang } from '@shared/i18n'
import { translate } from '@shared/i18n'
import {
  stepAmount, partInCents, stepLineKey, type StageKind, type StepItem, type StepPayLine, type StepRate,
} from '@shared/workflow/stepPay'
import { calculateEarnings, linesPaidTwice, type EarningLine, type WorkerRate } from './earnings'
import type { JobStage } from './jobStages'

/**
 * earned: the line exists (a done step's line, a done job's rule line);
 * payout: a confirmed payout holds it; expected: not done yet, by today's rates.
 */
export type JobPayStatus = 'earned' | 'payout' | 'expected'
export type JobPayKind = StageKind

export interface JobPayLine {
  key: string
  source: 'rule' | 'step'
  status: JobPayStatus
  /** What the line pays for: design, model or other work (the cost price's two buckets). */
  kind: JobPayKind
  description: string
  amount: number
  /** A rule and a step pay this person for the same work on this job. */
  bothPay: boolean
  /** The step of a step line. */
  stageKey: string | null
  /** The remake the line pays for; null: the job itself. */
  revisionId: string | null
  /** yyyy-MM-dd the line was earned on; null when expected. */
  earnedOn: string | null
  /** The payout that holds the line. */
  payoutPeriod: { start: string; end: string } | null
  /** Teeth the line pays for, when it pays by tooth. */
  teeth: number | null
}

export interface JobPayPerson {
  /** null: a step nobody is on yet, at the clinic's rate. */
  profileId: string | null
  lines: JobPayLine[]
  total: number
  /** Earned, in a payout or not. */
  earned: number
  expected: number
}

export interface JobPayBreakdown {
  people: JobPayPerson[]
  total: number
  earned: number
  expected: number
  bothPay: boolean
}

/** A confirmed payout, as far as the card needs it (worker_payouts with its lines' keys). */
export interface JobPayPayout {
  profile_id: string
  period_start: string
  period_end: string
  lines: readonly { line_key: string | null }[]
}

export interface JobPayInput {
  job: Job
  /** Worker rules (worker_rates) the viewer may read. */
  rates: WorkerRate[]
  types: WorkType[]
  doneStageKey: string
  /** yyyy-MM-dd. A job not done is priced as if done today. */
  today: string
  /** For each person's rush multiplier. */
  workers: readonly { id: string; kiirtoo_kordaja?: number | null }[]
  stages: readonly JobStage[]
  stepRates: readonly StepRate[]
  /** Step lines the viewer may read (any job: this one's are picked here). */
  stepLines: readonly StepPayLine[]
  stageKind: (stageKey: string) => StageKind
  stageLabel?: (stageKey: string) => string
  lang?: Lang
  /** Payouts the viewer may read: a line one of them holds is "in payout". */
  payouts?: readonly JobPayPayout[]
}

const round2 = (n: number): number => Math.round(n * 100) / 100
const ALL_TIME = { periodStart: '1900-01-01', periodEnd: '2999-12-31' }

/** The key of a step not done yet, for one person (or nobody). Starts with "step:" like a real step line. */
export const expectedStepKey = (stageId: string, profileId: string | null): string =>
  `step:expected:${stageId}:${profileId ?? '-'}`

/** What a rule line pays for, from its key (lib/earnings keys). */
function ruleKind(key: string, rates: readonly WorkerRate[]): JobPayKind {
  const [family, ruleId] = key.split(':')
  if (family === 'design' || family === 'revdesign') return 'design'
  if (family === 'mudel' || family === 'revmudel') return 'model'
  if (family === 'extra' || family === 'option') {
    const scope = rates.find(r => r.id === ruleId)?.applies_to ?? 'too'
    return scope === 'disain' ? 'design' : scope === 'mudel' ? 'model' : 'work'
  }
  return 'work'
}

export function jobPayBreakdown(input: JobPayInput): JobPayBreakdown {
  const {
    job, rates, types, doneStageKey, today, workers, stages, stepRates, stageKind,
    stageLabel = (k: string) => k, lang = 'et',
  } = input
  const done = job.status === doneStageKey
  const asDone: Job = done ? job : { ...job, status: doneStageKey, valmis_kuupaev: today }
  const rushOf = (id: string): number => (job.kiirtoo ? (workers.find(w => w.id === id)?.kiirtoo_kordaja ?? 1) : 1)
  const jobLines = input.stepLines.filter(l => l.job_id === job.id && !l.voided_at)
  const payoutOf = new Map<string, { start: string; end: string }>()
  for (const p of input.payouts ?? []) {
    for (const l of p.lines) if (l.line_key) payoutOf.set(`${p.profile_id}|${l.line_key}`, { start: p.period_start, end: p.period_end })
  }

  // Everyone a rule or a step line of this job may pay.
  const candidates = [...new Set([...rates.map(r => r.profile_id), ...jobLines.map(l => l.profile_id)])]
  const byPerson = new Map<string | null, { line: EarningLine; out: JobPayLine }[]>()
  const add = (who: string | null, line: EarningLine, out: JobPayLine) => {
    const list = byPerson.get(who) ?? []
    list.push({ line, out })
    byPerson.set(who, list)
  }
  const stageOfKey = new Map<string, string>()

  for (const profileId of candidates) {
    const lines = calculateEarnings({
      profileId, rates, jobs: [asDone], hours: [], types, ...ALL_TIME, doneStageKey,
      includeMonthly: false, rushMultiplier: workers.find(w => w.id === profileId)?.kiirtoo_kordaja ?? 1,
      lang, stepLines: jobLines.filter(l => l.profile_id === profileId), stageLabel,
    }).filter(l => l.job_id === job.id && l.amount > 0)
    for (const l of lines) {
      const step = jobLines.find(s => stepLineKey(s) === l.key)
      if (step) stageOfKey.set(l.key, step.stage_key)
      // A remake's line exists only once it is paid: finished, or its step redone.
      const earned = !!step || done || !!l.revision_id
      const payoutPeriod = payoutOf.get(`${profileId}|${l.key}`) ?? null
      add(profileId, l, {
        key: l.key,
        source: step ? 'step' : 'rule',
        status: payoutPeriod ? 'payout' : earned ? 'earned' : 'expected',
        kind: step ? stageKind(step.stage_key) : ruleKind(l.key, rates),
        description: l.description,
        amount: l.amount,
        bothPay: false,
        stageKey: step?.stage_key ?? null,
        revisionId: l.revision_id,
        earnedOn: earned ? l.earned_on : null,
        payoutPeriod,
        teeth: step ? (step.unit === 'tooth' ? Number(step.qty) : null) : l.kind === 'hammas' ? Number(l.qty) : null,
      })
    }
  }

  // Steps not done yet that pay by step: what make_step_pay would write today.
  const items: StepItem[] = jobWorkItems(job).map(i => ({ id: i.id, too: i.too, hambad: i.hambad, implantaadid: i.implantaadid ?? null }))
  const L = (key: Parameters<typeof translate>[1], params?: Parameters<typeof translate>[2]) => translate(lang, key, params)
  for (const s of stages) {
    if (!s.stepPay || s.skipped || s.doneAt || s.stageKey === doneStageKey) continue
    const people = s.people.length > 0 ? [...s.people].sort() : s.startedBy ? [s.startedBy] : []
    const payees: (string | null)[] = people.length > 0 ? people : [null]
    const n = payees.length
    payees.forEach((who, k) => {
      const a = stepAmount(stepRates, s.stageKey, items, s.itemIds ?? null, who)
      if (!a) return
      const rush = who ? rushOf(who) : 1
      const cents = Math.round(a.amount * rush * 100)
      const amount = partInCents(cents, n, k) / 100
      if (amount <= 0) return
      const typesText = [...new Set(a.items.map(i => i.too.trim()).filter(Boolean))].join(' + ')
      const key = expectedStepKey(s.id, who)
      stageOfKey.set(key, s.stageKey)
      const line: EarningLine = {
        key, job_id: job.id, revision_id: null, work_hours_id: null,
        kind: a.unit === 'tooth' ? 'hammas' : 'too',
        description: [stageLabel(s.stageKey), typesText].filter(Boolean).join(' · ')
          + (rush !== 1 ? L('payLine.rush', { x: rush }) : '')
          + (n > 1 ? L('payLine.shared', { n }) : ''),
        qty: a.qty, rate: a.rate, amount, earned_on: today,
      }
      add(who, line, {
        key, source: 'step', status: 'expected', kind: stageKind(s.stageKey),
        description: line.description, amount, bothPay: false, stageKey: s.stageKey, revisionId: null,
        earnedOn: null, payoutPeriod: null, teeth: a.unit === 'tooth' ? a.qty : null,
      })
    })
  }

  const people: JobPayPerson[] = []
  for (const [profileId, list] of byPerson) {
    const twice = profileId
      ? linesPaidTwice(list.map(x => x.line), {
        rules: rates.filter(r => r.profile_id === profileId),
        stageOf: key => stageOfKey.get(key) ?? null,
        kindOf: stageKind,
      })
      : new Set<string>()
    const lines = list.map(x => ({ ...x.out, bothPay: twice.has(x.out.key) }))
    const sum = (f: (l: JobPayLine) => boolean) => round2(lines.filter(f).reduce((t, l) => t + l.amount, 0))
    people.push({
      profileId, lines,
      total: sum(() => true), earned: sum(l => l.status !== 'expected'), expected: sum(l => l.status === 'expected'),
    })
  }
  return withTotals(people)
}

/** The job's totals over these people (all of them, or only the viewer). */
export function withTotals(people: JobPayPerson[]): JobPayBreakdown {
  const sum = (f: (p: JobPayPerson) => number) => round2(people.reduce((t, p) => t + f(p), 0))
  return {
    people,
    total: sum(p => p.total),
    earned: sum(p => p.earned),
    expected: sum(p => p.expected),
    bothPay: people.some(p => p.lines.some(l => l.bothPay)),
  }
}

/**
 * Who a done step pays (stage_pay_people, sql/208): its people, else who
 * started it, else who marked it done.
 */
const payeesOf = (s: JobStage): string[] =>
  s.people.length > 0 ? s.people : s.startedBy ? [s.startedBy] : s.doneBy ? [s.doneBy] : []

/**
 * The done steps of this job that pay by step and whose line the list does
 * not hold yet (test copy, 12 Dec, FUL-26-0140: the step lines were read when
 * the page opened; each Mark done took a step's "expected" line away, and its
 * earned line, made by the database at that moment, was never read again, so
 * the person's pay vanished from the card). A key for the set, empty when the
 * list is up to date: read the lines again whenever it changes.
 *
 * Any line of the step counts, removed or not: a removed line is the payroll
 * manager's decision, not a list behind. `me`: someone who reads only their
 * own lines waits only for steps that pay them.
 */
export function stepLinesBehind(
  stages: readonly JobStage[], stepLines: readonly StepPayLine[], doneStageKey: string, me: string | null = null,
): string {
  const have = new Set(stepLines.map(l => l.job_stage_id))
  return stages
    .filter(s => s.stepPay && !s.skipped && s.doneAt && s.stageKey !== doneStageKey && !have.has(s.id))
    .filter(s => me === null || payeesOf(s).includes(me))
    .map(s => `${s.id}@${s.doneAt}`)
    .sort()
    .join(',')
}

/**
 * The breakdown's lines for the cost price: design and the rest of the job's
 * own work, each line with whose it is; and per remake what its redone steps
 * paid (the cost price counts a remake's lines by the old rules itself).
 */
export function payCostLines(
  pay: JobPayBreakdown, nameOf: (profileId: string | null) => string,
): { work: { label: string; amount: number }[]; design: { label: string; amount: number }[]; revisions: Record<string, number> } {
  const work: { label: string; amount: number }[] = []
  const design: { label: string; amount: number }[] = []
  const revisions: Record<string, number> = {}
  for (const p of pay.people) {
    for (const l of p.lines) {
      if (l.revisionId) {
        if (l.source === 'step') revisions[l.revisionId] = round2((revisions[l.revisionId] ?? 0) + l.amount)
        continue
      }
      const line = { label: `${l.description} (${nameOf(p.profileId)})`, amount: l.amount }
      if (l.kind === 'design') design.push(line)
      else work.push(line)
    }
  }
  return { work, design, revisions }
}

/**
 * What the job page says for the completion date: the date; "missing, pay
 * went by the due (or arrival) date" only for a done job, the one case where
 * a fallback date decided the pay month; nothing for a job not done yet
 * (test copy, 12 Dec: an open job said its pay had gone by the due date).
 */
export function completionDateState(job: Pick<Job, 'status' | 'valmis_kuupaev'>, doneStageKey: string): 'date' | 'missing' | 'none' {
  if (job.valmis_kuupaev) return 'date'
  return job.status === doneStageKey ? 'missing' : 'none'
}
