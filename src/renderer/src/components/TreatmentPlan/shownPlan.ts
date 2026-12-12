/**
 * "Show plan" on the patient card's Mouth & history (docs/PLAN-TREATMENT-PLAN.md
 * 8.1): the accepted plan's chosen option, else the latest open plan's
 * (chosen, else its first option with work), drawn dashed over the mouth
 * today with the plan layer of release 1. A cancelled, declined or replaced
 * plan is never shown. Reading needs treatment_plans.read (RLS), the module
 * and the clinical side (planAccess); without them nothing is fetched.
 */
import { useMemo } from 'react'
import type { PublicService } from '@shared/portal/publicService'
import type { PlanLayer } from '../NewJobWizard/case/chartModel'
import { usePatientPlans, usePatientPriceList, type PatientPlans } from '../../hooks/useTreatmentPlans'
import { draftFromRows, planLayerOf, type OptionDraft, type PlanRow } from './planDraft'

const CLOSED = new Set(['cancelled', 'declined', 'replaced'])

/** The plan and option to show, or null when the patient has none with work in it. */
export function planToShow(data: PatientPlans | undefined): { plan: PlanRow; option: OptionDraft } | null {
  if (!data) return null
  const open = data.plans.filter(p => !CLOSED.has(p.status))
  const newest = (a: PlanRow, b: PlanRow) => (b.accepted_at ?? b.created_at).localeCompare(a.accepted_at ?? a.created_at)
  const accepted = open.filter(p => p.status === 'accepted').sort(newest)
  const latest = [...open].sort((a, b) => b.created_at.localeCompare(a.created_at))
  for (const plan of [...accepted, ...latest]) {
    const draft = draftFromRows(plan, data.options, data.items)
    const option = draft.options.find(o => o.id === plan.chosen_option_id && o.items.length > 0) ?? draft.options.find(o => o.items.length > 0)
    if (option) return { plan, option }
  }
  return null
}

export interface ShownPlan {
  plan: PlanRow
  option: OptionDraft
  /** The plan layer ("Plan on top": the planned teeth dashed over today). */
  layer: PlanLayer
}

export function shownPlanOf(data: PatientPlans | undefined, services: readonly PublicService[]): ShownPlan | null {
  const hit = planToShow(data)
  return hit ? { ...hit, layer: planLayerOf(hit.option, services, 'plan') } : null
}

/** The plan to show on a patient's mouth map; null without access or without a plan. */
export function useShownPlan(patientId: string, enabled: boolean): ShownPlan | null {
  const plans = usePatientPlans(patientId, enabled)
  const prices = usePatientPriceList(enabled)
  return useMemo(() => (enabled && plans.data ? shownPlanOf(plans.data, prices.data?.services ?? []) : null), [enabled, plans.data, prices.data])
}
