/**
 * Pay in plain words (2.3.2): one place that says what a rule or a step rate
 * pays, so the person page, the Pay rates tab and the warnings say it the same
 * way. Dentiks' owner found "Additive", "Paid for" and "Also covers revisions"
 * confusing; every rule is now one sentence ("15.00 € per tooth for work done
 * on all work types · on top of other pay").
 */
import { t } from '@/lib/i18n'
import type { StepUnit } from '@shared/workflow/stepPay'
import type { WorkerRate } from '../../lib/earnings'
import { rateWorkTypes } from '../../lib/earnings'

const money = (n: number): string => Number(n).toFixed(2).replace(/\.00$/, '')

/** "8 €/tooth", "20 €/job" — a table cell. */
export function stepRateWords(amount: number, unit: StepUnit | 'mixed'): string {
  switch (unit) {
    case 'tooth': return t('payWords.cellTooth', { amount: money(amount) })
    case 'implant': return t('payWords.cellImplant', { amount: money(amount) })
    case 'item': return t('payWords.cellItem', { amount: money(amount) })
    default: return t('payWords.cellJob', { amount: money(amount) })
  }
}

/** "per tooth" / "per job" … for a unit picker. */
export const UNIT_WORDS = (): Record<StepUnit, string> => ({
  tooth: t('payWords.perTooth'), job: t('payWords.perJob'), implant: t('payWords.perImplant'), item: t('payWords.perItem'),
})

/** How much and how it is counted: "15.00 € per tooth", "10 % of the job price", "900.00 € a month". */
export function ruleAmountWords(r: Pick<WorkerRate, 'kind' | 'amount'>): string {
  const amount = Number(r.amount).toFixed(2)
  switch (r.kind) {
    case 'hammas': return t('payWords.amountPerTooth', { amount })
    case 'too': return t('payWords.amountPerJob', { amount })
    case 'protsent': return t('payWords.amountPercent', { amount: money(Number(r.amount)) })
    case 'tund': return t('payWords.amountPerHour', { amount })
    case 'kuu': return t('payWords.amountPerMonth', { amount })
  }
}

/** What it pays for: "for work done", "for design", "for remakes", "for models". */
export function ruleScopeWords(scope: string | null | undefined): string {
  switch (scope ?? 'too') {
    case 'disain': return t('payWords.forDesign')
    case 'muudatus': return t('payWords.forRemakes')
    case 'mudel': return t('payWords.forModels')
    default: return t('payWords.forWork')
  }
}

/** "on all work types" / "on Crown, Bridge". */
export function ruleTypesWords(r: Pick<WorkerRate, 'work_type'>): string {
  const types = rateWorkTypes(r)
  return types.length === 0 ? t('payWords.onAllTypes') : t('payWords.onTypes', { types: types.join(', ') })
}

/** The rule's extras, each in a few words. */
export function ruleFlagWords(r: WorkerRate, optionName: (id: string) => string): string[] {
  const out: string[] = []
  if (r.option_key) out.push(t('payWords.onlyWithOption', { name: optionName(r.option_key) }))
  if (r.additive) out.push(t('payWords.onTop'))
  if (r.pay_revisions) out.push(t('payWords.alsoRemakes'))
  if (r.kind === 'tund' && r.auto_hours) out.push(t('payWords.autoHours', { h: Number(r.hours_per_day ?? 0) }))
  return out
}

/** Per tooth / per job / % — the rules that pay for a piece of work. */
export const isJobRule = (r: Pick<WorkerRate, 'kind'>): boolean => r.kind === 'hammas' || r.kind === 'too'
/** Hourly, monthly and % — kept on the person's page, not steps. */
export const isPeriodOrPercentRule = (r: Pick<WorkerRate, 'kind'>): boolean => r.kind === 'tund' || r.kind === 'kuu' || r.kind === 'protsent'
