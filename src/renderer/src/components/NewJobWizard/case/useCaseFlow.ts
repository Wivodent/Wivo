/**
 * The case flow of a new job (docs/WORK-STEPS-PLAN.md §13.3): each item's
 * steps, kept in the wizard (`state.flowSteps`, saved with the draft), and the
 * nodes built from them.
 *
 * An item's steps start as its workflow worked out for that item: its work
 * type's template (Settings → Case setup), else the job's (chosen in the
 * wizard, else the clinic's default), with the item's
 * own facts (its method decides milling or printing, its implants) and the
 * doers as a new job gets them (the template's people, the orderer, the
 * clinic's defaults, or the people chosen for the step in the form). A step
 * switched off in the form is skipped. The steps
 * follow the case: a new item gets its own, a removed one goes, an item whose
 * work type, method or template changes starts again; every other edit stays.
 */
import { useEffect, useMemo } from 'react'
import { materialiseTemplate, type JobFacts } from '@shared/workflow/workflow'
import { buildFlow, flowPayload, reconcileFlow, type FlowNode, type FlowNodePayload, type FlowSteps, type ItemStep } from '@shared/workflow/flow'
import type { CaseItem } from '@shared/case'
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

export function useCaseFlow(state: NewJobState, patch: (p: Partial<NewJobState>) => void, items: readonly CaseItem[]): {
  nodes: FlowNode[]
  steps: FlowSteps
  setSteps: (steps: FlowSteps) => void
  /** The templates are loaded: the flow can be built. */
  ready: boolean
  /** Who a step added by hand gets: the clinic's default people for it. */
  defaultPeople: (stageKey: string) => string[]
} {
  const { data: templates, isLoading } = useWorkflowTemplates()
  const { data: clinicDefaults = {} } = useStageDefaults()
  const { stages } = usePipeline()
  const { user } = useAuth()
  const { types } = useWorkTypes()
  const list = templates ?? []
  /** An item's template: its work type's own (Settings → Case setup), else the job's. */
  const templateOf = (item: CaseItem) => {
    const own = types.find(w => w.nimi === item.too)?.workflowId
    return (own ? list.find(x => x.id === own && !x.archived) : null) ?? active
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
    return materialiseTemplate({
      stages: tpl.stages,
      facts: itemFacts(state, it),
      orderedBy: user?.id ?? null,
      switches: switchesToSend(tpl.stages, state.switches),
      clinicDefaults,
    }).map(p => ({ key: p.stageKey, people: state.stagePeople[p.stageKey] ?? p.people, ...(state.stageSkipped.includes(p.stageKey) ? { skipped: true } : {}) }))
  }

  const current = state.flowSteps ?? {}
  const keyed = items.map(i => ({ id: i.id, type: madeFrom(i) }))
  const next = ready ? reconcileFlow(current, keyed, defaults) : current

  useEffect(() => {
    if (ready && next !== current) patch({ flowSteps: next })
    // `next` is new only when something changed (reconcileFlow keeps the same object otherwise).
  }, [ready, next, current, patch])

  const nodes = useMemo(() => buildFlow(next, items.map(i => i.id), stageOrder), [next, items, stageOrder])
  return {
    nodes,
    steps: next,
    setSteps: steps => patch({ flowSteps: steps }),
    ready,
    defaultPeople: key => [...(clinicDefaults[key] ?? [])],
  }
}

/**
 * The flow a new job is made with (create_job's third argument): the nodes of
 * the case's items, in order. None when the case has no items, or every node
 * is skipped (the job then gets its template's steps, as before).
 */
export function flowForCreate(state: Pick<NewJobState, 'case' | 'flowSteps'>, stageOrder: readonly string[]): FlowNodePayload[] | undefined {
  const items = state.case?.items ?? []
  if (items.length === 0 || !state.flowSteps) return undefined
  const ids = items.map(i => i.id).filter(id => state.flowSteps![id])
  if (ids.length !== items.length) return undefined
  const nodes = flowPayload(buildFlow(state.flowSteps, ids, stageOrder))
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
