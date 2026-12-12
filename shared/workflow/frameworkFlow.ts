/**
 * The steps of a shared framework (a bar) and its items
 * (docs/PLAN-FRAMEWORK.md §7): the bar's own steps first, then, from the first
 * step after them, the bar and its items share ONE node per step (the existing
 * multi-item nodes, as "Do together" makes them). Pure.
 *
 *   bar = [Bar design, Milling]; crowns = [Design, Milling, Layering, Glaze,
 *   Done]; implant bridge = [Design, Layering, Glaze, Done]
 *   → Design (crowns), Design (bridge), Bar design (bar), Milling (crowns),
 *     Milling (bar), then Layering, Glaze and Done each one node for
 *     [bar, crowns, bridge].
 *
 * An item's steps before the merge stay its own; a step the bar and an item
 * both have before the merge (both milled) stays two nodes ("Do together"
 * joins them if wanted). The bar's path runs through the shared nodes, so a
 * shared step is "now" only when the bar's own steps are done (nodeStates).
 *
 * Nothing new in the database: a node is a job_stage row with work_item_ids
 * (sql/159); the bar's id is an item id like any other. Step due dates
 * (sql/190, shared/schedule/stepDue) read the same nodes.
 */
import { buildFlow, orderKeys, stepsFromNodes, withProgress, type FlowNode, type FlowSteps, type ItemFlow, type ItemStep } from './flow'

/** The group that joins a bar and its items on a shared step ("~": made here, not a saved row). */
export const barGroup = (barId: string): string => `~bar:${barId}`
const isBarGroup = (g: string | null | undefined): g is string => !!g && g.startsWith('~bar:')

/** A bar and the items on it, in the case's order. */
export interface BarOf {
  barId: string
  memberIds: readonly string[]
}

/**
 * The bar's own steps (§7.1, 1): its work type's own template without the
 * clinic's final step; with none of its own (the job's template), the steps
 * up to and including the first making step (milling or printing), and with
 * none of those the first step only (docs/OPEN-QUESTIONS.md 37).
 */
export function barOwnSteps(
  steps: readonly ItemStep[], hasOwnTemplate: boolean, finalKey: string | null | undefined, isMaking: (key: string) => boolean,
): ItemStep[] {
  const list = steps.filter(s => s.key !== finalKey)
  if (hasOwnTemplate) return list.map(s => ({ ...s, people: [...s.people] }))
  const at = list.findIndex(s => isMaking(s.key))
  return (at >= 0 ? list.slice(0, at + 1) : list.slice(0, 1)).map(s => ({ ...s, people: [...s.people] }))
}

/** The keys after `lastOwn` in one order made of all these lists and the clinic's step order. */
function keysAfter(lastOwn: string | null, lists: readonly (readonly string[])[], stageOrder: readonly string[]): string[] {
  const order = orderKeys(lists, stageOrder)
  const from = lastOwn ? order.indexOf(lastOwn) : -1
  return order.slice(from + 1)
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)

/** A list of steps with this key's group set (or taken away: null). */
const withGroup = (steps: readonly ItemStep[], key: string, group: string | null): ItemStep[] => steps.map(s => {
  if (s.key !== key) return s
  if (group) return { ...s, group }
  const { group: _g, ...rest } = s
  return rest
})

/**
 * Every bar's steps and its items' shared steps, set on the case's steps
 * (§7.1). The bar's own steps are what its flow has (its defaults made with
 * barOwnSteps, and anything changed by hand); its later steps are every step
 * any of its items has after its last own step, the final one included, each
 * one node with its items (`~bar:<id>`). An item that has left a bar leaves
 * its nodes; a step an item has put with another node by hand keeps that.
 * The same object back when nothing changes.
 */
export function barSteps(steps: FlowSteps, bars: readonly BarOf[], stageOrder: readonly string[]): FlowSteps {
  const out: FlowSteps = { ...steps }
  const laterOf = new Map<string, Set<string>>()
  const barOfItem = new Map<string, string>()

  for (const { barId, memberIds } of bars) {
    const flow = out[barId]
    if (!flow) continue
    const members = memberIds.filter(id => out[id])
    members.forEach(id => { if (!barOfItem.has(id)) barOfItem.set(id, barId) })
    // Its own steps: its defaults' keys (`base`), and what it has that no shared step put there.
    const ownList = flow.steps.filter(s => s.group !== barGroup(barId))
    const ownKeys = (flow.base ?? ownList).map(s => s.key)
    const lastOwn = ownKeys.length ? ownKeys[ownKeys.length - 1] : null
    const memberKeys = members.map(id => out[id].steps.map(s => s.key))
    const later = keysAfter(lastOwn, [ownList.map(s => s.key), ...memberKeys], stageOrder)
      .filter(k => !ownKeys.includes(k) && memberKeys.some(l => l.includes(k)))
    laterOf.set(barId, new Set(later))
    const own = ownList.filter(s => !later.includes(s.key) || (s.group && !isBarGroup(s.group)))
    const shared: ItemStep[] = later.filter(k => !own.some(s => s.key === k)).map(k => {
      // A shared step it has already keeps what was set on it (its people, a skip, its due date).
      const had = flow.steps.find(s => s.key === k && s.group === barGroup(barId))
      if (had) return had
      const from = members.map(id => out[id].steps.find(s => s.key === k)).find(Boolean)!
      return { key: k, people: [...from.people], ...(from.skipped ? { skipped: true } : {}), group: barGroup(barId) }
    })
    const next: ItemFlow = { ...flow, steps: [...own, ...shared] }
    if (!same(next, flow)) out[barId] = next
  }

  // Every other item: on its bar's later steps the bar's group, unless it was put elsewhere by hand; off a bar, no bar group.
  for (const [id, flow] of Object.entries(out)) {
    if (laterOf.has(id)) continue
    const barId = barOfItem.get(id) ?? null
    const later = barId ? laterOf.get(barId)! : new Set<string>()
    const fix = (list: readonly ItemStep[]) => {
      let l = [...list]
      for (const s of list) {
        const wanted = barId && later.has(s.key) ? barGroup(barId) : null
        if (wanted && (!s.group || isBarGroup(s.group)) && s.group !== wanted) l = withGroup(l, s.key, wanted)
        else if (!wanted && isBarGroup(s.group)) l = withGroup(l, s.key, null)
      }
      return l
    }
    // The defaults (`base`) carry the same group, so a rebuild does not take it for an edit made by hand.
    const next: ItemFlow = { ...flow, steps: fix(flow.steps), ...(flow.base ? { base: fix(flow.base) } : {}) }
    if (!same(next, flow)) out[id] = next
  }

  return Object.keys(out).every(k => out[k] === steps[k]) ? steps : out
}

/**
 * An existing job's flow after its bar changed (§7.3), for Edit flow: each
 * item's steps as its nodes are (stepsFromNodes), with, on every step after
 * the bar's own ones, the bar and its items in one node again:
 *
 *   - the bar's node of a step that is not done takes its items now (each
 *     item's own node of that step, not done, joins it);
 *   - an item no longer on the bar leaves its nodes (Split: a node of its own);
 *   - a new bar (`own`: its own steps, no node yet) gets its own steps, and
 *     joins its items' first not-done node of each later step;
 *   - a done node is never changed: the step stays as it was, for everyone.
 *
 * buildFlow(result, items, stageOrder) and withProgress(built, nodes) give
 * the nodes Edit flow shows.
 */
export function rejoinBar(
  nodes: readonly FlowNode[], items: readonly { id: string; type: string }[],
  /** `wasOn`: its items as the job was stored (an item taken off is not taken for the bar's own work). */
  bar: BarOf & { wasOn?: readonly string[] }, stageOrder: readonly string[],
  own: readonly ItemStep[] = [],
): FlowSteps {
  const { barId } = bar
  const steps = stepsFromNodes(nodes, items)
  const ordered = [...nodes].sort((a, b) => a.position - b.position)
  const members = bar.memberIds.filter(id => steps[id])
  const flow = steps[barId]
  if (!flow) return steps
  const nodeOf = (id: string, key: string) => ordered.find(n => n.stageKey === key && n.itemIds.includes(id))
  const barNodes = ordered.filter(n => n.itemIds.includes(barId))
  // A new bar: its own steps (its nodes come with Save).
  if (barNodes.length === 0 && own.length > 0) flow.steps = own.map(s => ({ ...s, people: [...s.people] }))
  // Its own steps: on nodes with none of its items (now or as stored); the rest are its later ones.
  const onIt = new Set([...members, ...(bar.wasOn ?? [])])
  const ownKeys = barNodes.length > 0
    ? barNodes.filter(n => !n.itemIds.some(id => onIt.has(id))).map(n => n.stageKey)
    : flow.steps.map(s => s.key)
  const lastOwn = ownKeys.length ? ownKeys[ownKeys.length - 1] : null
  const later = keysAfter(lastOwn, [ownKeys, ...members.map(id => steps[id].steps.map(s => s.key)), ...barNodes.map(n => [n.stageKey])], stageOrder)
    .filter(k => !ownKeys.includes(k))

  for (const key of later) {
    const mine = nodeOf(barId, key)
    if (mine?.doneAt) continue
    const memberNodes = members.map(id => nodeOf(id, key)).filter((n): n is FlowNode => !!n)
    if (!mine && memberNodes.length === 0) continue
    const target = mine ?? memberNodes.filter(n => !n.doneAt).sort((a, b) => a.position - b.position)[0]
    if (!target) continue
    const group = target.rowId ?? target.group ?? barGroup(barId)
    // The bar: on it.
    const have = flow.steps.find(s => s.key === key)
    if (have) have.group = group
    else flow.steps.push({ key, people: [...target.people], ...(target.skipped ? { skipped: true } : {}), group })
    // Its items: their not-done node of this step joins it.
    for (const id of members) {
      const s = steps[id].steps.find(x => x.key === key)
      const n = nodeOf(id, key)
      if (s && !n?.doneAt) s.group = group
    }
    // An item that is not on the bar leaves the bar's node (a node of its own).
    if (mine) for (const id of mine.itemIds) {
      if (id === barId || members.includes(id)) continue
      const s = steps[id]?.steps.find(x => x.key === key)
      if (s) s.group = `~${id}`
    }
  }
  return steps
}

/** The items a bar's nodes say it is on: every item that shares a node with it (its own nodes have none). */
export function barOnInNodes(nodes: readonly FlowNode[], barId: string): string[] {
  const out: string[] = []
  for (const n of [...nodes].sort((a, b) => a.position - b.position)) {
    if (!n.itemIds.includes(barId)) continue
    for (const id of n.itemIds) if (id !== barId && !out.includes(id)) out.push(id)
  }
  return out
}

/**
 * The bars whose steps no longer follow their items (§7.3: "The bar's items
 * changed: update the steps"): a bar with items and no node yet (made in Edit
 * job), or one whose shared nodes not yet done hold other items than it is on
 * now (a done node is never changed, so it never asks). Each comes with
 * `wasOn`, every item its nodes are shared with (the job as its steps were
 * made), for rejoinBar. Nothing for a job without nodes.
 */
export function barsOffTheirSteps(nodes: readonly FlowNode[], bars: readonly BarOf[]): (BarOf & { wasOn: string[] })[] {
  if (nodes.length === 0) return []
  const out: (BarOf & { wasOn: string[] })[] = []
  for (const bar of bars) {
    if (bar.memberIds.length === 0) continue
    const mine = nodes.filter(n => n.itemIds.includes(bar.barId))
    const wasOn = barOnInNodes(nodes, bar.barId)
    const open = mine.filter(n => !n.doneAt && n.itemIds.some(id => id !== bar.barId))
    const onOpen = [...new Set(open.flatMap(n => n.itemIds.filter(id => id !== bar.barId)))]
    const same = onOpen.length === bar.memberIds.length && onOpen.every(id => bar.memberIds.includes(id))
    if (mine.length === 0 || (open.length > 0 && !same)) out.push({ ...bar, wasOn })
  }
  return out
}

/**
 * "Update the steps" on the job page (§7.3): every bar off its steps
 * (barsOffTheirSteps) rejoined with its items, one after the other, for Edit
 * flow. `ownOf`: a bar's own steps when it has no node yet (a new bar:
 * barOwnSteps of its type's template, else the job's). Null when no bar is
 * off its steps.
 */
export function rejoinBars(
  saved: readonly FlowNode[], items: readonly { id: string; type: string }[], bars: readonly BarOf[],
  stageOrder: readonly string[], ownOf: (barId: string) => ItemStep[],
): FlowSteps | null {
  const off = barsOffTheirSteps(saved, bars)
  if (off.length === 0) return null
  const order = items.map(i => i.id)
  let nodes: FlowNode[] = [...saved]
  let steps: FlowSteps | null = null
  for (const bar of off) {
    const own = nodes.some(n => n.itemIds.includes(bar.barId)) ? [] : ownOf(bar.barId)
    steps = rejoinBar(nodes, items, bar, stageOrder, own)
    nodes = withProgress(buildFlow(steps, order, stageOrder), saved)
  }
  return steps
}
