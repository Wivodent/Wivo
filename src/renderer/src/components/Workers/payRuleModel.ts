/**
 * Payroll → Pay rates → a person → "Add rule" (2.6.0): one form for every kind
 * of pay rule the rules hold (lib/earnings: per tooth, per job, % of the job
 * price, per hour, a month), with the fields each kind has always had. Pure,
 * so the tests can check that a rule is saved exactly as the old "Add a rule
 * for this person" and "Add hourly, monthly or % pay" forms saved it
 * (PayRuleEditor's RuleForm, 2.3.2), and that an edit changes only what was
 * changed (a guarded patch: useSaveWorkerRate).
 *
 * Step rates (per production step) are the other half of "Add rule": they go
 * through AddIndividualRate, as on the clinic's view.
 */
import type { RateKind, RateScope, WorkerRate } from '../../lib/earnings'

/** What "Add rule" offers: a step rate, or one of the rule kinds. */
export type RuleChoice = 'step' | RateKind

/** In the order the form offers them: steps first, then work, then time. */
export const RULE_CHOICES: readonly RuleChoice[] = ['step', 'hammas', 'too', 'protsent', 'tund', 'kuu']

/** What a rule of this kind may pay for (Pays for). */
export const SCOPES: readonly RateScope[] = ['too', 'disain', 'muudatus', 'mudel']

/** Per tooth, per job and %: rules for a piece of work, with Pays for, work types and the extras. */
export const isScoped = (kind: RateKind): boolean => kind === 'hammas' || kind === 'too' || kind === 'protsent'
/** Per hour and a month: working days, hours a day. */
export const isPeriod = (kind: RateKind): boolean => kind === 'tund' || kind === 'kuu'

export interface RuleFormState {
  kind: RateKind
  amount: string
  scope: RateScope
  /** Empty: all work types. */
  types: string[]
  additive: boolean
  label: string
  payRevisions: boolean
  optionKey: string
  autoHours: boolean
  hoursPerDay: string
  workDays: string
}

export const emptyRuleForm = (kind: RateKind): RuleFormState => ({
  kind, amount: '', scope: 'too', types: [], additive: false, label: '', payRevisions: false,
  optionKey: '', autoHours: true, hoursPerDay: '8', workDays: '12345',
})

/** An existing rule in the form, to change it. */
export function ruleFormOf(r: WorkerRate): RuleFormState {
  return {
    kind: r.kind,
    amount: String(Number(r.amount)),
    scope: r.applies_to ?? 'too',
    types: (r.work_type ?? '').split('|').map(s => s.trim()).filter(Boolean),
    additive: !!r.additive,
    label: r.label ?? '',
    payRevisions: !!r.pay_revisions,
    optionKey: r.option_key ?? '',
    autoHours: r.kind === 'tund' ? !!r.auto_hours : true,
    hoursPerDay: r.hours_per_day == null ? '8' : String(Number(r.hours_per_day)),
    workDays: r.work_days || '12345',
  }
}

/** The amount as a number, or null when it is not one above zero (the old form's rule). */
export function ruleAmount(f: Pick<RuleFormState, 'amount'>): number | null {
  const v = parseFloat(f.amount.replace(',', '.'))
  return Number.isFinite(v) && v > 0 ? v : null
}

/** The fields a rule is saved with, from the form: exactly what the old forms saved. */
export interface RuleFields {
  kind: RateKind
  applies_to: RateScope
  amount: number
  work_type: string | null
  priority: number
  additive: boolean
  label: string | null
  option_key?: string
  pay_revisions: boolean
  auto_hours: boolean
  hours_per_day: number | null
  work_days: string
}

export function ruleFields(f: RuleFormState, amount: number, optionName: (id: string) => string | null): RuleFields {
  const scoped = isScoped(f.kind)
  const period = isPeriod(f.kind)
  return {
    kind: f.kind,
    applies_to: scoped ? f.scope : 'too',
    amount,
    work_type: scoped && f.types.length > 0 ? f.types.join('|') : null,
    priority: scoped && f.types.length > 0 ? 10 : 0,
    additive: scoped && f.additive,
    label: f.label.trim() || (f.optionKey ? optionName(f.optionKey) : null),
    // Only when one is chosen: a database without the option column then takes the rule as before.
    ...(scoped && f.optionKey ? { option_key: f.optionKey } : {}),
    pay_revisions: scoped && !f.additive && f.scope !== 'muudatus' && f.payRevisions,
    auto_hours: f.kind === 'tund' ? f.autoHours : false,
    hours_per_day: period ? parseFloat(f.hoursPerDay) || null : null,
    work_days: period ? f.workDays : '12345',
  }
}

/** A new rule for the person, as the old forms inserted it. */
export function newRule(profileId: string, fields: RuleFields) {
  return { profile_id: profileId, ...fields, active_from: null, active_to: null, note: null }
}

/**
 * A change to a rule: only the fields that differ from the rule as it was
 * (useSaveWorkerRate's guarded patch, so two people editing do not overwrite
 * each other). The kind never changes: a different kind is a new rule.
 * A cleared option is saved as none.
 */
/** A change: only the fields that changed; a cleared option is null. */
export type RulePatch = Partial<Omit<RuleFields, 'option_key' | 'kind'>> & { option_key?: string | null }

export function rulePatch(base: WorkerRate, fields: RuleFields): RulePatch {
  const out: Record<string, unknown> = {}
  const next: Record<string, unknown> = { ...fields, option_key: fields.option_key ?? null }
  delete next.kind
  const was = base as unknown as Record<string, unknown>
  for (const [k, v] of Object.entries(next)) {
    // As the rule reads them: a missing flag is off, missing days are Monday to Friday.
    const before = k === 'amount' || k === 'hours_per_day' ? (was[k] == null ? null : Number(was[k]))
      : typeof v === 'boolean' ? !!was[k]
        : k === 'work_days' ? (was[k] || '12345')
          : (was[k] ?? null)
    if ((before ?? null) !== (v ?? null)) out[k] = v
  }
  // A rule with no option before and none now: nothing to send (and nothing an old database lacks).
  if (out.option_key === null && !was.option_key) delete out.option_key
  return out as RulePatch
}
