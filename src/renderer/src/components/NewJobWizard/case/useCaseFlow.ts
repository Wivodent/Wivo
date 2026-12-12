/**
 * The case flow of a new job (docs/WORK-STEPS-PLAN.md §13.3): each item's
 * steps, kept in the wizard (`state.flowSteps`, saved with the draft), and the
 * nodes built from them.
 *
 * An item's steps start as its workflow worked out for that item: its work
 * type's template (Settings → Case setup), else the job's (chosen in the
 * wizard, else the clinic's default), with the item's own facts (its method
 * decides milling or printing, its implants) and the doers as a new job gets
 * them (the template's people, the orderer, the clinic's defaults, or the
 * people chosen for the step in the form). A step switched off in the form is
 * skipped. The steps follow the case: a new item gets its own, a removed one
 * goes.
 *
 * When what an item's steps were made from changes (the template, a switch,
 * an answer on step 3, its work type or method), they are made again and
 * every edit made by hand is carried over where its step still is. An edit
 * whose step the new workflow does not have is never dropped without asking:
 * the item keeps its steps, and the flow asks Keep my edits / Rebuild.
 *
 * Each step's due date (sql/190) is proposed backwards from the job's due
 * date (step 3's date and time) as soon as there is one (useFlowDues); a date
 * set by hand is kept on the item's step (ItemStep.due) and never replaced.
 *
 * A shared framework (docs/PLAN-FRAMEWORK.md §7): a bar's own steps are its
 * type's template without the final step, or the job's up to its first
 * making step (barOwnSteps); from the step after them it shares one node per
 * step with its items (barSteps, applied after reconcileFlow).
 */
import { itemTemplateId } from './itemTemplate'
import { useEffect, useMemo } from 'react'
import { materialiseTemplate, type JobFacts } from '@shared/workflow/workflow'
import { withProposedDues, type StepPlanInputs } from '@shared/schedule/stepDue'
import { wizardDue } from '@/lib/stepDues'
import { useFlowDues } from '@/components/flow/useFlowDues'
import {
  applyRebuild, buildFlow, flowDoers, flowPayload, reconcileFlow,
  type FlowNode, type FlowNodePayload, type FlowSteps, type ItemStep, type LostEdit,
} from '@shared/workflow/flow'
import { isFramework, membersOf, type CaseItem } from '@shared/case'
import { barOwnSteps, barSteps, type BarOf } from '@shared/workflow/frameworkFlow'
import type { NewJobState } from '@shared/wizard'
import type { WorkItem } from '@/types/job'
import { useWorkflowTemplates, useStageDefaults } from '@/hooks/useWorkflowTemplates'
import { usePipeline } from '@/context/PipelineContext'
import { useWorkTypes } from '@/stores/useSettings'
import { useAuth } from '@/context/AuthContext'
import { jobFactsOf, switchesToSend } from '../state/workflowFields'
import { stageIconOf } from '@/components/icons/WivoIcon'
import type { PlanStep } from './usePlanSteps'

/** The facts an item's steps are worked out with: the job's, with the item's own method and implants. */
export function itemFacts(state: Parameters<typeof jobFactsOf>[0], item: CaseItem): JobFacts {
  const facts = jobFactsOf(state, [item as unknown as WorkItem])
  const method = item.method === 'milled' ? 'mill' : item.method === 'printed' ? 'print' : facts.productionMethod
  return { ...facts, productionMethod: method }
}

/** Each bar of the case and its items (frameworkFlow barSteps). */
export const barsOfItems = (items: readonly CaseItem[]): BarOf[] =>
  items.filter(isFramework).map(b => ({ barId: b.id, memberIds: membersOf({ items: [...items], missing: [] }, b).map(i => i.id) }))

/** Does a step make the work (milling or printing)? A bar's own steps end at the first (barOwnSteps). */
export const makingStage = (stages: readonly { key: string; label: string; icon?: string | null }[]) => (key: string): boolean => {
  const st = stages.find(x => x.key === key)
  const icon = stageIconOf({ key, label: st?.label ?? key, icon: st?.icon })
  return icon === 'milling' || icon === 'printing'
}

/** "Keep my edits" or "Rebuild", asked when a rebuild of the flow would drop edits made by hand. */
export interface FlowRebuildOffer {
  lost: LostEdit[]
  keep: () => void
  rebuild: () => void
}

export function useCaseFlow(state: NewJobState, patch: (p: Partial<NewJobState>) => void, items: readonly CaseItem[]): {
  nodes: FlowNode[]
  /** What the proposal gives each step (sql/190), for "Use the proposed date"; empty without a due date. */
  proposed: ReadonlyMap<string, string | null>
  /** The job's due date the steps' dates are proposed from. */
  due: Date | null
  steps: FlowSteps
  setSteps: (steps: FlowSteps) => void
  /** The templates are loaded: the flow can be built. */
  ready: boolean
  /** Who a step added by hand gets: the clinic's default people for it. */
  defaultPeople: (stageKey: string) => string[]
  /** A rebuild that would drop edits made by hand: what would go, and the two answers. */
  rebuild: FlowRebuildOffer | null
  /** The clinic's workflows (archived ones too), for each item's choice in step 2 (case/ItemTemplates). */
  templates: readonly { id: string; name: string; isDefault: boolean; archived: boolean }[]
} {
  const { data: templates, isLoading } = useWorkflowTemplates()
  const { data: clinicDefaults = {} } = useStageDefaults()
  const { stages } = usePipeline()
  const { user } = useAuth()
  const { types } = useWorkTypes()
  const list = templates ?? []
  /** An item's template: chosen for it in step 2, else its work type's own, else the job's (case/itemTemplate). */
  const templateOf = (item: CaseItem) => {
    const id = itemTemplateId(item, { chosen: state.itemTemplates, types, templates: list, jobTemplateId: active?.id ?? null })
    return list.find(x => x.id === id) ?? active
  }
  const active = list.find(x => x.id === state.templateId) ?? list.find(x => x.isDefault) ?? list[0] ?? null
  const ready = !isLoading && templates !== undefined
  const stageOrder = useMemo(() => stages.map(s => s.key), [stages])

  // What an item's steps were made from: when it changes, they are made again.
  const madeFrom = (item: CaseItem) => [
    item.too, item.method ?? '', templateOf(item)?.id ?? '', state.impressionType ?? '', state.productionMethod ?? '',
    JSON.stringify(state.switches ?? {}), [...state.stageSkipped].sort().join(','), JSON.stringify(state.stagePeople ?? {}),
  ].join('|')

  const defaults = (item: { id: string }): ItemStep[] => {
    const it = items.find(i => i.id === item.id)
    const tpl = it ? templateOf(it) : null
    if (!tpl || !it) return []
    const steps = materialiseTemplate({
      stages: tpl.stages,
      facts: itemFacts(state, it),
      orderedBy: user?.id ?? null,
      switches: switchesToSend(tpl.stages, state.switches),
      clinicDefaults,
    }).map(p => ({ key: p.stageKey, people: state.stagePeople[p.stageKey] ?? p.people, candidates: p.candidates, ...(state.stageSkipped.includes(p.stageKey) ? { skipped: true } : {}) }))
    if (!isFramework(it)) return steps
    // A bar: only its own steps; the later ones it shares with its items (barSteps).
    const ownId = state.itemTemplates?.[it.id] ?? types.find(w => w.nimi === it.too)?.workflowId
    const ownTemplate = !!ownId && list.some(x => x.id === ownId && !x.archived)
    return barOwnSteps(steps, ownTemplate, stageOrder[stageOrder.length - 1], makingStage(stages))
  }

  const current = state.flowSteps ?? {}
  const keyed = items.map(i => ({ id: i.id, type: madeFrom(i) }))
  const r = ready ? reconcileFlow(current, keyed, defaults) : { steps: current, lost: [], pending: {} }
  // Each bar shares its later steps with its items (the same object when nothing changes).
  const next = ready ? barSteps(r.steps, barsOfItems(items), stageOrder) : r.steps

  useEffect(() => {
    if (!ready || next === current) return
    // An item whose rebuild would drop an edit keeps its steps; the edits that
    // would go are offered (Keep my edits / Rebuild), with any offer still open
    // for other items.
    const ids = Object.keys(r.pending)
    const open = state.flowRebuild
    const offer = ids.length === 0 ? open : {
      lost: [...(open?.lost ?? []).filter(l => !ids.includes(l.itemId)), ...r.lost],
      pending: { ...(open?.pending ?? {}), ...r.pending },
    }
    // An offer about items no longer in the case goes with them.
    const live = offer && Object.keys(offer.pending).filter(id => next[id])
    patch({
      flowSteps: next,
      flowRebuild: offer && live && live.length > 0
        ? { lost: offer.lost.filter(l => live.includes(l.itemId)), pending: Object.fromEntries(live.map(id => [id, offer.pending[id]])) }
        : undefined,
    })
    // `next` is new only when something changed (reconcileFlow keeps the same object otherwise).
  }, [ready, next, current, patch, r.lost, r.pending, state.flowRebuild])

  const built = useMemo(() => buildFlow(next, items.map(i => i.id), stageOrder), [next, items, stageOrder])
  const due = wizardDue(state.deadline, state.time)
  const { nodes, proposed } = useFlowDues(built, items, due)
  const offer = state.flowRebuild && state.flowRebuild.lost.length > 0 ? state.flowRebuild : null
  return {
    nodes,
    proposed,
    due,
    steps: next,
    setSteps: steps => patch({ flowSteps: steps }),
    ready,
    defaultPeople: key => [...(clinicDefaults[key] ?? [])],
    templates: list,
    rebuild: offer ? {
      lost: offer.lost,
      keep: () => patch({ flowRebuild: undefined }),
      rebuild: () => patch({ flowSteps: applyRebuild(next, offer.pending), flowRebuild: undefined }),
    } : null,
  }
}

/**
 * The flow a new job is made with (create_job's third argument): the nodes of
 * the case's items, in order. None when the case has no items, or every node
 * is skipped (the job then gets its template's steps, as before). With `plan`
 * and a due date, each step carries its due date (sql/190): the proposal, or
 * the one set by hand.
 */
export function flowForCreate(state: Pick<NewJobState, 'case' | 'flowSteps'> & Partial<Pick<NewJobState, 'deadline' | 'time'>>,
  stageOrder: readonly string[], plan?: StepPlanInputs): FlowNodePayload[] | undefined {
  const items = state.case?.items ?? []
  if (items.length === 0 || !state.flowSteps) return undefined
  const ids = items.map(i => i.id).filter(id => state.flowSteps![id])
  if (ids.length !== items.length) return undefined
  // A bar's shared steps as the flow shows them (barSteps is the same object when they are already set).
  const built = buildFlow(barSteps(state.flowSteps, barsOfItems(items), stageOrder), ids, stageOrder)
  const due = wizardDue(state.deadline, state.time)
  const nodes = flowPayload(plan && due ? withProposedDues(built, items, due, plan, new Date()) : built)
  return nodes.some(n => !n.skipped) ? nodes : undefined
}

/** An item's own steps, for its row in Case details (the machine on a milling or printing step: the item's). */
export function itemPlanSteps(
  nodes: readonly FlowNode[], items: readonly CaseItem[],
  stageMap: Record<string, { label: string; hex: string; icon?: string | null }>, itemId: string,
): PlanStep[] {
  const item = items.find(i => i.id === itemId)
  return nodes.filter(n => n.itemIds.includes(itemId) && !n.skipped).map(n => {
    const st = stageMap[n.stageKey]
    const label = st?.label ?? n.stageKey
    const icon = stageIconOf({ key: n.stageKey, label, icon: st?.icon })
    const makes = icon === 'milling' || icon === 'printing'
    return { key: n.id, label, hex: st?.hex ?? '#94A3B8', icon, machine: makes && item?.masina?.trim() ? item.masina.trim() : null }
  })
}

/** Is this step a design step (its icon, as Settings → Job stages gives it or its name says)? */
export const designStage = (stages: readonly { key: string; label: string; icon?: string | null }[]) => (key: string): boolean => {
  const s = stages.find(x => x.key === key)
  return stageIconOf({ key, label: s?.label ?? key, icon: s?.icon }) === 'design'
}

/**
 * A new job's technician and designer from its flow (Kevin, 2026-11-30: the
 * step 3 pickers are gone for a case): the doer of the design steps and of
 * the others (flowDoers; the final step counts for nobody). Null fields keep
 * what the form had.
 */
export function doersForCreate(
  state: Pick<NewJobState, 'case' | 'flowSteps'>,
  stages: readonly { key: string; label: string; icon?: string | null }[],
): { assigned_to?: string; designed_by?: string } {
  const items = state.case?.items ?? []
  if (items.length === 0 || !state.flowSteps) return {}
  const d = flowDoers(buildFlow(state.flowSteps, items.map(i => i.id).filter(id => state.flowSteps![id]), stages.map(s => s.key)), designStage(stages), stages[stages.length - 1]?.key)
  return { ...(d.technician ? { assigned_to: d.technician } : {}), ...(d.designer ? { designed_by: d.designer } : {}) }
}
