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
 *   my_step_pay_lines): "paid".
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

export type JobPayStatus = 'paid' | 'expected'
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
}

export interface JobPayPerson {
  /** null: a step nobody is on yet, at the clinic's rate. */
  profileId: string | null
  lines: JobPayLine[]
  total: number
  paid: number
  expected: number
}

export interface JobPayBreakdown {
  people: JobPayPerson[]
  total: number
  bothPay: boolean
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
      add(profileId, l, {
        key: l.key,
        source: step ? 'step' : 'rule',
        // A remake's line exists only once it is paid: finished, or its step redone.
        status: step || done || l.revision_id ? 'paid' : 'expected',
        kind: step ? stageKind(step.stage_key) : ruleKind(l.key, rates),
        description: l.description,
        amount: l.amount,
        bothPay: false,
        stageKey: step?.stage_key ?? null,
        revisionId: l.revision_id,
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
      total: sum(() => true), paid: sum(l => l.status === 'paid'), expected: sum(l => l.status === 'expected'),
    })
  }
  return {
    people,
    total: round2(people.reduce((t, p) => t + p.total, 0)),
    bothPay: people.some(p => p.lines.some(l => l.bothPay)),
  }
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
