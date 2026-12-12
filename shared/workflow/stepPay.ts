/**
 * Step pay (docs/WORK-STEPS-PLAN.md §2.2, sql/155): pure, so the Pay rates
 * screen, the payroll engine and the tests agree with the database.
 *
 * The database makes the lines (sql/155 `make_step_pay`). This file holds:
 *   - the same rate lookup and amount (`stepRateFor`, `stepAmount`), for the
 *     Pay rates preview and to test the SQL against;
 *   - a line from the database as a payroll line (`stepEarningLine`);
 *   - the double-pay warnings (Kevin's item T) and the groups of people who
 *     share one rule (item Q, "move to the clinic table").
 *
 * Nothing here reads a patient: a step line carries the job's code only.
 */

export type StepUnit = 'tooth' | 'job' | 'implant' | 'item'
export const STEP_UNITS: readonly StepUnit[] = ['tooth', 'job', 'implant', 'item']

/** One cell of the clinic's table (profileId null) or one person's exception. */
export interface StepRate {
  id?: string
  stageKey: string
  /** null: the step's default, for every work type without its own cell. */
  workType: string | null
  /** null: the clinic's table. Set: that person's exception. */
  profileId: string | null
  unit: StepUnit
  amount: number
}

export type StepRateSource = 'person_type' | 'person' | 'clinic_type' | 'clinic'

const norm = (s: string | null | undefined): string => (s ?? '').trim().toLowerCase()

/**
 * The rate for one step, work type and person, in sql/155's order: the
 * person's exception for the type, their exception for the step, the clinic's
 * rate for the type, the clinic's default for the step. null: not paid.
 */
export function stepRateFor(
  rates: readonly StepRate[], stageKey: string, workType: string | null | undefined, profileId: string | null,
): { unit: StepUnit; amount: number; source: StepRateSource } | null {
  let best: StepRate | null = null
  let bestRank = -1
  for (const r of rates) {
    if (r.stageKey !== stageKey) continue
    if (r.workType !== null && norm(r.workType) !== norm(workType)) continue
    if (r.profileId !== null && r.profileId !== profileId) continue
    const rank = (r.profileId !== null ? 2 : 0) + (r.workType !== null ? 1 : 0)
    if (rank > bestRank) { best = r; bestRank = rank }
  }
  if (!best) return null
  const source: StepRateSource = bestRank === 3 ? 'person_type' : bestRank === 2 ? 'person' : bestRank === 1 ? 'clinic_type' : 'clinic'
  return { unit: best.unit, amount: best.amount, source }
}

/** The number of teeth in a comma list ("13,12,11" → 3). */
export const toothCount = (list: string | null | undefined): number =>
  (list ?? '').split(',').filter(t => t.trim()).length

/** A work item as step pay reads it. */
export interface StepItem {
  id: string
  too: string
  hambad: string
  implantaadid?: string | null
}

export interface StepAmount {
  unit: StepUnit | 'mixed'
  qty: number
  rate: number
  amount: number
  items: { id: string; too: string; unit: StepUnit; rate: number; qty: number; source: StepRateSource }[]
}

const round2 = (n: number): number => Math.round(n * 100) / 100

/**
 * What one step pays one person before the split and rush (sql/155
 * `step_pay_amount`). `covered` null: every item. A per-job rate is paid once
 * for the step, the highest among the covered items.
 */
export function stepAmount(
  rates: readonly StepRate[], stageKey: string, items: readonly StepItem[],
  covered: readonly string[] | null, profileId: string | null,
): StepAmount | null {
  const parts: StepAmount['items'] = []
  const units: StepUnit[] = []
  const unitRates: number[] = []
  let sum = 0
  let qty = 0
  let job: number | null = null
  for (const it of items) {
    if (covered && !covered.includes(it.id)) continue
    const r = stepRateFor(rates, stageKey, it.too, profileId)
    if (!r) continue
    const q = r.unit === 'tooth' ? toothCount(it.hambad)
      : r.unit === 'implant' ? toothCount(it.implantaadid)
      : 1
    parts.push({ id: it.id, too: it.too, unit: r.unit, rate: r.amount, qty: q, source: r.source })
    if (r.unit === 'job') job = Math.max(job ?? 0, r.amount)
    else if (q > 0) { sum += q * r.amount; qty += q; units.push(r.unit); unitRates.push(r.amount) }
  }
  if (job !== null) { units.push('job'); unitRates.push(job); sum += job }
  if (sum <= 0) return null
  const one = new Set(units).size === 1
  if (one) {
    const unit = units[0]
    const q = unit === 'job' ? 1 : qty
    const rate = new Set(unitRates).size === 1 ? unitRates[0] : round2(sum / q)
    return { unit, qty: q, rate, amount: round2(sum), items: parts }
  }
  return { unit: 'mixed', qty: 1, rate: round2(sum), amount: round2(sum), items: parts }
}

/**
 * This person's part of an amount in cents among `n` people, the k-th (0-based)
 * in id order: equal parts, the leftover cents one each to the first (as
 * shared/workflow `splitEqually` and sql/155 do).
 */
export function partInCents(cents: number, n: number, k: number): number {
  const base = Math.floor(cents / n)
  return base + (k < cents - base * n ? 1 : 0)
}

// ─── A line from the database ────────────────────────────────────────────────

/** One row of `my_step_pay_lines()` (sql/155). */
export interface StepPayLine {
  id: string
  job_id: string | null
  job_stage_id: string | null
  stage_key: string
  profile_id: string
  round: number
  unit: StepUnit | 'mixed'
  qty: number
  rate: number
  amount: number
  rush: number
  /** `revision`: the remake whose redone step this pays (sql/211), with `redo: true`. */
  detail: { items?: { too?: string; teeth?: number }[]; job_code?: string; people?: number; revision?: string; redo?: boolean } | null
  earned_on: string
  source: 'auto' | 'manual'
  reason: string | null
  voided_at: string | null
  void_reason: string | null
  reassigned_from: string | null
  created_at: string
  job_code: string | null
  job_cancelled: boolean
  frozen: boolean
  /** Undo done after this line was paid out (sql/162): left as paid, flagged. Absent before sql/162. */
  undone_at?: string | null
}

/** The key a step line is frozen under in a payout (`worker_payout_lines.line_key`). */
export const stepLineKey = (line: Pick<StepPayLine, 'id'>): string => `step:${line.id}`

/** Is this a payroll line key of a step line? */
export const isStepLineKey = (key: string): boolean => key.startsWith('step:')

/** The step line's id back from its key, or null. */
export const stepLineIdOf = (key: string): string | null => (isStepLineKey(key) ? key.slice(5) : null)

/** Work type names on the line, in order, once each. */
export function stepLineTypes(line: Pick<StepPayLine, 'detail'>): string[] {
  const names = (line.detail?.items ?? []).map(i => (i.too ?? '').trim()).filter(Boolean)
  return [...new Set(names)]
}

/** Numbers coming from Postgres `numeric` arrive as strings. */
export function stepPayLineFromRow(row: Record<string, unknown>): StepPayLine {
  const n = (v: unknown): number => (typeof v === 'number' ? v : Number(v ?? 0))
  return {
    ...(row as unknown as StepPayLine),
    qty: n(row.qty), rate: n(row.rate), amount: n(row.amount), rush: n(row.rush) || 1,
    round: n(row.round),
    detail: (row.detail as StepPayLine['detail']) ?? null,
    job_cancelled: row.job_cancelled === true,
    frozen: row.frozen === true,
  }
}

// ─── Double pay (T) and shared rules (Q) ────────────────────────────────────

/** A worker rule as these checks read it (lib/earnings WorkerRate). */
export interface RuleLike {
  id: string
  profile_id: string
  kind: string
  applies_to?: string | null
  amount: number
  work_type: string | null
  additive?: boolean
  option_key?: string | null
  active_to?: string | null
}

/** The work types a rule names; empty = every work type (lib/earnings rateWorkTypes). */
export const ruleWorkTypes = (r: Pick<RuleLike, 'work_type'>): string[] =>
  (r.work_type ?? '').split('|').map(s => s.trim()).filter(Boolean)

// ─── What a step is, and which rules pay for the same thing ─────────────────

export type StageKind = 'work' | 'design' | 'model'

/**
 * What a step pays for: the pay kind a workflow gives it (design, model, work),
 * else its name. "Modelleerimine" / "modelling" is design work, not a model.
 */
export function stageKindOf(key: string, label: string, payRoles: readonly (string | null | undefined)[]): StageKind {
  if (payRoles.includes('mudel')) return 'model'
  if (payRoles.includes('disain')) return 'design'
  if (payRoles.includes('too')) return 'work'
  const name = `${key} ${label}`.toLowerCase()
  if (/disain|design|dizain|дизайн|моделиров|modell?(eer|ing)|\bcad\b/.test(name)) return 'design'
  if (/mudel|\bmodel(s|is|i|a|e)?\b|модел(ь|ей|и(?!р))/.test(name)) return 'model'
  return 'work'
}

/**
 * Do this rule and a step of this kind pay for the same thing? A design rule
 * only for a design step, a model rule only for a model step, a "work done"
 * rule for any step but a model one. A rule for an option pays for the option,
 * and an extra ("on top") is an extra: neither is a step — unless the option is
 * the one Convert to step made from this very step.
 */
export function rulePaysSame(
  rule: Pick<RuleLike, 'applies_to' | 'additive' | 'option_key'>, stageKey: string, kind: StageKind,
): boolean {
  const option = (rule.option_key ?? '').trim()
  if (option) return option === `step-${stageKey}`
  if (rule.additive) return false
  switch (rule.applies_to ?? 'too') {
    case 'disain': return kind === 'design'
    case 'mudel': return kind === 'model'
    case 'too': return kind !== 'model'
    default: return false
  }
}

/** Per tooth, per job or a percentage, for work done, design or a model. Remakes are not steps. */
const isJobRule = (r: RuleLike, today: string): boolean =>
  ['hammas', 'too', 'protsent'].includes(r.kind)
  && ['too', 'disain', 'mudel'].includes(r.applies_to ?? 'too')
  && (!r.active_to || r.active_to >= today)

export interface DoublePay {
  profileId: string
  ruleId: string
  /** The work types both would pay on; ['*'] = every work type. */
  workTypes: string[]
  /** The steps whose rates overlap, in table order. */
  stageKeys: string[]
}

/** A work type no rate names: what a step's default (work type null) pays. */
const OTHER_TYPE = '\u0000other'

/**
 * Item T: every person whose own per-tooth / per-job / % rule covers a work
 * type that a step also pays them for. On a job of that type, if they do one
 * of those steps, both pay. The admin decides which to keep; nothing is
 * suppressed (docs/WORK-STEPS-PLAN.md §1.1).
 *
 * What the step pays them is their own rate where they have one, else the
 * clinic's (stepRateFor): an own rate of 0 means the step pays them nothing,
 * so there is no "both pay"; another person's own rate is not theirs.
 *
 * `people`: who to check (the clinic's members). `stageOrder`: the step keys
 * in the clinic's order, to list steps the way the table shows them.
 */
export function doublePayWarnings(
  rules: readonly RuleLike[], rates: readonly StepRate[], people: readonly string[],
  stageOrder: readonly string[], today: string,
  kindOf: (stageKey: string) => StageKind = k => stageKindOf(k, k, []),
): DoublePay[] {
  const out: DoublePay[] = []
  const order = (k: string) => { const i = stageOrder.indexOf(k); return i < 0 ? 1e6 : i }
  const stageKeys = [...new Set(rates.map(s => s.stageKey))]
  for (const r of rules) {
    if (!people.includes(r.profile_id) || !isJobRule(r, today)) continue
    const pays = (stageKey: string, type: string): boolean =>
      (stepRateFor(rates, stageKey, type, r.profile_id)?.amount ?? 0) > 0
    const ruleTypes = ruleWorkTypes(r)
    const steps = new Set<string>()
    const types = new Set<string>()
    let all = false
    for (const stageKey of stageKeys) {
      if (!rulePaysSame(r, stageKey, kindOf(stageKey))) continue
      if (ruleTypes.length > 0) {
        for (const t of ruleTypes) if (pays(stageKey, t)) { types.add(t); steps.add(stageKey) }
        continue
      }
      // Every work type: each type a rate of this step names (the clinic's or
      // theirs), and every other type through the step's default.
      const named = new Map<string, string>()
      for (const s of rates) {
        if (s.stageKey !== stageKey || s.workType === null) continue
        if (s.profileId !== null && s.profileId !== r.profile_id) continue
        if (!named.has(norm(s.workType))) named.set(norm(s.workType), s.workType)
      }
      for (const t of named.values()) if (pays(stageKey, t)) { types.add(t); steps.add(stageKey) }
      if (pays(stageKey, OTHER_TYPE)) { all = true; steps.add(stageKey) }
    }
    if (steps.size === 0) continue
    out.push({
      profileId: r.profile_id, ruleId: r.id,
      workTypes: all ? ['*'] : [...types],
      stageKeys: [...steps].sort((a, b) => order(a) - order(b)),
    })
  }
  return out
}

export interface SharedRule {
  /** kind|scope|amount|types: what the people have in common. */
  key: string
  kind: 'hammas' | 'too'
  scope: string
  amount: number
  workTypes: string[]
  profileIds: string[]
  ruleIds: string[]
}

/**
 * Item Q: two or more people with the same plain per-tooth or per-job rule
 * (same amount, scope and work types; not additive, no option). Offered as
 * "make it the clinic's rate for step …".
 */
export function sharedRuleGroups(rules: readonly RuleLike[], today: string): SharedRule[] {
  const groups = new Map<string, SharedRule>()
  for (const r of rules) {
    if (r.kind !== 'hammas' && r.kind !== 'too') continue
    if (!isJobRule(r, today) || r.additive || (r.option_key ?? '').trim()) continue
    const types = ruleWorkTypes(r).map(t => t.trim()).sort((a, b) => a.localeCompare(b))
    const scope = r.applies_to ?? 'too'
    const amount = round2(Number(r.amount))
    const key = [r.kind, scope, amount.toFixed(2), types.map(norm).join('|')].join('§')
    const g = groups.get(key) ?? { key, kind: r.kind, scope, amount, workTypes: types, profileIds: [], ruleIds: [] }
    if (!g.profileIds.includes(r.profile_id)) g.profileIds.push(r.profile_id)
    g.ruleIds.push(r.id)
    groups.set(key, g)
  }
  return [...groups.values()].filter(g => g.profileIds.length >= 2)
}

/** A rule's kind as a step unit: per tooth → tooth, per job → job. */
export const unitOfRuleKind = (kind: 'hammas' | 'too'): StepUnit => (kind === 'hammas' ? 'tooth' : 'job')
