/**
 * The three steps (docs/ADD-JOB-PLAN.md §2): their titles, and how the user is
 * allowed to move between them.
 *
 *   1. Patient & who ordered: first, because who ordered sets the client's
 *      price list, which every price on step 2 is shown from.
 *   2. Teeth & work: the case (chart, brushes, item editor, Case details).
 *   3. Review: due date, people, workflow, price, then Create.
 *
 * Until 2.3.2 there were six (type, teeth, material, production, order,
 * review). Nothing is skipped any more: an appliance is chosen on the chart
 * like anything else. `isStepSkipped` stays so the shell's navigation reads
 * the same.
 *
 * These titles are the ONLY source of step text anywhere in the wizard. The
 * shell renders them; no step component writes its own heading.
 */
import type { WorkType } from '../pricing/workTypes'
import type { NewJobState, StepId } from './types'
import { canContinue } from './validation'
import type { JobRules } from './workTypeRules'
import { t } from '../i18n'

export interface StepMeta {
  id: StepId
  /** Stable slug, used for keys and draft diffing. */
  key: 'tellimus' | 'juhtum' | 'kontroll'
  /** Label in the horizontal tracker. */
  short: string
  /** <h2> rendered by the shell. */
  title: string
  /** Sub-line under the <h2>, rendered by the shell. */
  subtitle: string
}

export const WIZARD_STEPS: readonly StepMeta[] = [
  { id: 1, key: 'tellimus', short: t('wizardRules.stepPatientShort'), title: t('wizardRules.stepPatientTitle'), subtitle: t('wizardRules.stepPatientSub') },
  { id: 2, key: 'juhtum', short: t('wizardRules.stepCaseShort'), title: t('wizardRules.stepCaseTitle'), subtitle: t('wizardRules.stepCaseSub') },
  { id: 3, key: 'kontroll', short: t('wizardRules.stepReviewShort'), title: t('wizardRules.stepReviewTitle'), subtitle: t('wizardRules.stepReviewSub') },
] as const

export const LAST_STEP: StepId = 3
const ALL_STEPS: readonly StepId[] = [1, 2, 3]

const clamp = (n: number): StepId => (n < 1 ? 1 : n > LAST_STEP ? LAST_STEP : n) as StepId

/** No step is skipped since 2.3.2; kept so navigation code reads the same. */
export function isStepSkipped(_step: StepId, _rules: JobRules): boolean {
  return false
}

export function nextStep(current: StepId, _rules?: JobRules): StepId {
  return clamp(current + 1)
}

export function prevStep(current: StepId, _rules?: JobRules): StepId {
  return clamp(current - 1)
}

/**
 * Highest step the user may jump to: the first step that still has a blocking
 * error, or the last when everything validates. Going BACK is always allowed.
 */
export function maxReachableStep(state: NewJobState, types: readonly WorkType[]): StepId {
  for (const step of ALL_STEPS) {
    if (!canContinue(step, state, types)) return step
  }
  return LAST_STEP
}

/** 'done' | 'current' | 'skipped' | 'todo' — what the tracker paints. */
export type StepStatus = 'done' | 'current' | 'skipped' | 'todo'

export function stepStatus(step: StepId, state: NewJobState, types: readonly WorkType[]): StepStatus {
  if (step === state.currentStep) return 'current'
  // 'done' means visited AND valid, not merely valid.
  if (step < state.currentStep) return canContinue(step, state, types) ? 'done' : 'todo'
  return 'todo'
}
