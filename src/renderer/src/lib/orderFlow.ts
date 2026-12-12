/**
 * The flow a Network order's job is made with (sql/163, Kevin 2026-11-30):
 * built exactly as Add Job builds a case's flow, item by item. Each item's
 * steps come from its work type's own template (Settings → Case setup), else
 * the template chosen in the Accept dialog, else the clinic's default, with
 * the doers a new job gets (the template's people, else the clinic's
 * defaults; an order has no orderer among the clinic's people). The items are
 * named by their place in the order ("0", "1" …): the database puts the
 * job's item ids in their place (order_flow_nodes).
 *
 * Null when there is nothing to build from (no template): the database then
 * gives the job its template's steps, as before 163. Pure.
 */
import { materialiseTemplate } from '@shared/workflow/workflow'
import { buildFlow, flowPayload, type FlowNodePayload, type FlowSteps } from '@shared/workflow/flow'
import { isCaseOrder, orderItems, type WivoOrder } from '@shared/network/order'
import { barOwnSteps, barSteps } from '@shared/workflow/frameworkFlow'
import { parseTeeth, type CaseItem } from '@shared/case'
import { orderCase } from './orderView'
import type { WorkType } from '@shared/pricing/workTypes'
import type { TemplateRow } from './workflowTemplates'
import { switchesToSend } from '../components/NewJobWizard/state/workflowFields'

export interface OrderFlowContext {
  templates: readonly TemplateRow[]
  types: readonly Pick<WorkType, 'nimi' | 'workflowId'>[]
  clinicDefaults: Readonly<Record<string, readonly string[]>>
  stageOrder: readonly string[]
  /** The template chosen in the Accept dialog; null: the clinic's default. */
  templateId: string | null
  /**
   * Does a step make the work (milling, printing)? A shared bar's own steps
   * end at the first when its type has no template (barOwnSteps). Absent:
   * no step is (the bar's own steps are its first).
   */
  isMaking?: (key: string) => boolean
}

/** The order's items as the job will have them: a v1 / v2 order is one, of the order's work type. */
export function orderJobItems(order: { work_type: string; payload: WivoOrder | null }) {
  const p = order.payload
  if (!p) return [{ work_type: order.work_type, teeth: '', options: {}, implants: '', abutment: null }]
  return isCaseOrder(p) ? orderItems(p) : [{ ...orderItems(p)[0], work_type: order.work_type }]
}

export function orderFlow(order: { work_type: string; payload: WivoOrder | null }, ctx: OrderFlowContext): FlowNodePayload[] | null {
  const built = orderFlowSteps(order, ctx)
  return built ? flowToSend(built.steps, built.ids, ctx.stageOrder) : null
}

/**
 * The flow as each item's steps (what the Accept dialog edits, Kevin
 * 2026-12-01: people, skip, add a step, together, split), with the items'
 * ids ("0", "1" …). Null when there is nothing to build from. Pure.
 */
export function orderFlowSteps(order: { work_type: string; payload: WivoOrder | null }, ctx: OrderFlowContext): { steps: FlowSteps; ids: string[] } | null {
  const live = ctx.templates.filter(x => !x.archived)
  const chosen = live.find(x => x.id === ctx.templateId) ?? live.find(x => x.isDefault) ?? live[0] ?? null
  const items = orderJobItems(order)
  const steps: FlowSteps = {}
  for (const [i, it] of items.entries()) {
    const own = ctx.types.find(w => w.nimi === it.work_type)?.workflowId
    const tpl = (own ? live.find(x => x.id === own) : undefined) ?? chosen
    if (!tpl) return null
    const plan = materialiseTemplate({
      stages: tpl.stages,
      facts: { implantCount: parseTeeth(it.implants ?? '').length },
      orderedBy: null,
      switches: switchesToSend(tpl.stages, {}),
      clinicDefaults: ctx.clinicDefaults,
    })
    const all = plan.map(p => ({ key: p.stageKey, people: p.people, candidates: p.candidates }))
    // A shared bar (order v4, sql/191): only its own steps; the later ones it shares with its items (as Add Job builds it).
    const mine = 'framework' in it && it.framework
      ? barOwnSteps(all, !!own && tpl.id === own, ctx.stageOrder[ctx.stageOrder.length - 1], ctx.isMaking ?? (() => false))
      : all
    steps[String(i)] = { type: it.work_type, steps: mine }
  }
  const ids = items.map((_, i) => String(i))
  if (ids.some(id => steps[id].steps.length === 0)) return null
  // Each bar and its items (by their place) share one node per later step.
  const bars = items.flatMap((it, i) => ('framework' in it && it.framework && Array.isArray(it.framework.on)
    ? [{ barId: String(i), memberIds: it.framework.on.filter(p => Number.isInteger(p) && p >= 0 && p < items.length && p !== i).map(String) }]
    : []))
  return { steps: bars.length ? barSteps(steps, bars, ctx.stageOrder) : steps, ids }
}

/**
 * What Accept and Quote send: exactly these steps as nodes, in order, the
 * edits made in the dialog kept (a step left with nobody stays nobody's).
 * Null when every node is skipped: the database then uses the template. Pure.
 */
export function flowToSend(steps: FlowSteps, ids: readonly string[], stageOrder: readonly string[]): FlowNodePayload[] | null {
  const nodes = flowPayload(buildFlow(steps, ids, stageOrder))
  return nodes.some(n => !n.skipped) ? nodes : null
}

/**
 * The order's items as the flow names them ("Crown 13", in the chart's
 * colours), with the flow's item ids ("0", "1" …). A v1 / v2 order: one item.
 */
export function orderFlowItems(order: { work_type: string; payload: WivoOrder | null }): CaseItem[] {
  const p = order.payload
  // The case's ids are the items' places ("i0", "i1" …), a bar's `on` too: here they are the flow's ("0", "1" …).
  if (isCaseOrder(p)) {
    return orderCase(p).items.map((it, n) => ({
      ...it, id: String(n), ...(it.framework ? { framework: { on: it.framework.on.map(id => id.slice(1)) } } : {}),
    }))
  }
  return orderJobItems(order).map((it, n) => ({ id: String(n), too: it.work_type, hambad: it.teeth ?? '' }))
}
