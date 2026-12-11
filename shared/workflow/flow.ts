/**
 * The case flow (docs/WORK-STEPS-PLAN.md §13): a job's steps as nodes, each
 * covering some of the job's items. Pure: Add Job builds it from the items,
 * the job page reads it from the job's step rows (`job_stage`, one row per
 * node, `work_item_ids` = the items it covers), and both edit it the same way.
 *
 * Nothing stores the lines between nodes. An item's path is the nodes that
 * cover it, in position order: where two items share a node they run
 * together, where they part the flow branches, where they meet it merges.
 *
 * Editing works on each item's own list of steps (`FlowSteps`), so a change to
 * the items (one added, one removed, a new work type) rebuilds the flow and
 * keeps every edit that still applies.
 */

/** One step of one item: who does it, whether it is skipped, and an optional group set by hand. */
export interface ItemStep {
  key: string
  /** Its doer: one person at most (sql/212). */
  people: string[]
  /** Who may do it (the template's people): the doer is one of them, or nobody yet. */
  candidates?: string[]
  skipped?: boolean
  /**
   * Items with the same step and the same group form one node ("Do
   * together", a saved node). Without a group, every item has its own node
   * for the step: the flow is split by item until steps are put together.
   */
  group?: string | null
  /**
   * The step's due date (sql/190), ISO. Absent: none known (the job page
   * keeps what is saved). Edit flow carries the saved one; Add Job only one
   * set by hand.
   */
  due?: string | null
  /** The due date was set by hand: a proposal never replaces it, and it stays when the job's due date moves. */
  dueManual?: boolean
}

/** One item's steps, with what they were made from. */
export interface ItemFlow {
  /** What the steps were made from (work type, method, template, the job's answers): a change rebuilds them. */
  type: string
  steps: ItemStep[]
  /**
   * The defaults the steps were made from: whatever differs from them is an
   * edit made by hand, carried into a rebuild where it still applies. Absent
   * (a draft from before): every step counts as a default.
   */
  base?: ItemStep[]
}

/** Every item's steps, by item id. */
export type FlowSteps = Record<string, ItemFlow>

/** A node: one step for some items. On the job page it is one `job_stage` row. */
export interface FlowNode {
  /** Stable while the flow is edited: the row id when it has one, else made from the step and its items. */
  id: string
  stageKey: string
  /** The items it covers, in the case's order. */
  itemIds: string[]
  people: string[]
  /** Who may do it (sql/212), when known: Add Job, from the template. */
  candidates?: string[]
  skipped: boolean
  position: number
  /** The `job_stage` row it is (the job page), or none yet (Add Job). */
  rowId?: string | null
  doneAt?: string | null
  doneBy?: string | null
  startedAt?: string | null
  startedBy?: string | null
  /** Set by hand: kept on a rebuild. */
  group?: string | null
  /** The step's due date (sql/190), ISO; null: none; absent: not known here. */
  dueAt?: string | null
  /** Set by hand (not proposed from the job's due date). */
  dueManual?: boolean
}

export type NodeState = 'done' | 'now' | 'waiting' | 'skipped'

const sameSet = (a: readonly string[], b: readonly string[]) =>
  a.length === b.length && [...a].sort().join('\u0001') === [...b].sort().join('\u0001')

// ─── Order ──────────────────────────────────────────────────────────────────

/**
 * One order for every step key: each item's own order is kept, and the
 * clinic's step order breaks ties (a key it does not know goes after, in the
 * order first seen). Two items that disagree (A before B on one, B before A
 * on the other) are settled by the clinic's order.
 */
export function orderKeys(lists: readonly (readonly string[])[], stageOrder: readonly string[]): string[] {
  const seen: string[] = []
  for (const l of lists) for (const k of l) if (!seen.includes(k)) seen.push(k)
  const rank = (k: string) => {
    const i = stageOrder.indexOf(k)
    return i >= 0 ? i : stageOrder.length + seen.indexOf(k)
  }
  const after = new Map<string, Set<string>>()
  const before = new Map<string, number>()
  for (const k of seen) { after.set(k, new Set()); before.set(k, 0) }
  for (const l of lists) {
    for (let i = 1; i < l.length; i++) {
      const a = l[i - 1], b = l[i]
      if (a === b || after.get(a)!.has(b)) continue
      after.get(a)!.add(b)
      before.set(b, before.get(b)! + 1)
    }
  }
  const out: string[] = []
  const left = new Set(seen)
  while (left.size) {
    const ready = [...left].filter(k => before.get(k) === 0)
    // A disagreement between items is a cycle: the clinic's order decides.
    const pick = (ready.length ? ready : [...left]).sort((a, b) => rank(a) - rank(b))[0]
    out.push(pick)
    left.delete(pick)
    for (const b of after.get(pick)!) if (left.has(b)) before.set(b, before.get(b)! - 1)
  }
  return out
}

// ─── Building ───────────────────────────────────────────────────────────────

/** Which node an item's step is in: its group's, else its own (split by item by default). A skip keeps it in its own lane. */
const groupOf = (s: ItemStep, itemId: string) => (s.group ? `g:${s.group}` : `i:${itemId}`) + (s.skipped ? '|skip' : '')

/**
 * The nodes of a flow, from each item's steps: by default one node per item
 * for every step (each item its own lane); items whose step has the same
 * group share a node. `itemOrder`: the case's items in order (colours and
 * lanes follow it).
 */
export function buildFlow(steps: FlowSteps, itemOrder: readonly string[], stageOrder: readonly string[]): FlowNode[] {
  const ids = itemOrder.filter(id => steps[id])
  const keys = orderKeys(ids.map(id => steps[id].steps.map(s => s.key)), stageOrder)
  const nodes: FlowNode[] = []
  for (const key of keys) {
    const groups = new Map<string, { itemIds: string[]; step: ItemStep; candidates: Set<string> }>()
    for (const id of ids) {
      const s = steps[id].steps.find(x => x.key === key)
      if (!s) continue
      const g = groupOf(s, id)
      const at = groups.get(g)
      if (at) { at.itemIds.push(id); for (const c of s.candidates ?? []) at.candidates.add(c) }
      else groups.set(g, { itemIds: [id], step: s, candidates: new Set(s.candidates ?? []) })
    }
    for (const { itemIds, step, candidates } of groups.values()) {
      // A saved node keeps its row's id; a new one is named by its step and items.
      const rowId = step.group && !step.group.startsWith('~') ? step.group : null
      nodes.push({
        id: rowId ?? `${key}@${itemIds.join('+')}`,
        stageKey: key, itemIds, people: [...step.people], skipped: !!step.skipped,
        ...(candidates.size ? { candidates: [...candidates] } : {}),
        position: nodes.length, rowId, group: step.group ?? null,
        ...('due' in step ? { dueAt: step.due ?? null } : {}),
        ...(step.dueManual ? { dueManual: true } : {}),
      })
    }
  }
  return nodes
}

/** An edit made by hand that a rebuild cannot keep: its step is not in the new workflow. */
export interface LostEdit {
  itemId: string
  key: string
  change: 'people' | 'skipped' | 'unskipped' | 'together'
  people?: string[]
}

/**
 * One item's steps made again from new defaults, with every edit made by hand
 * (against the old defaults, `base`) carried over where its step still is:
 * the people, a skip, a group, a step added by hand (it goes after the step it
 * followed). An edit to a step the new defaults do not have is `lost`.
 */
export function rebaseItem(itemId: string, old: ItemFlow, type: string, defaults: readonly ItemStep[]): { rebuilt: ItemFlow; lost: LostEdit[] } {
  const base = new Map((old.base ?? old.steps).map(b => [b.key, b]))
  const steps: ItemStep[] = defaults.map(d => ({ ...d, people: [...d.people] }))
  const lost: LostEdit[] = []
  old.steps.forEach((s, i) => {
    const b = base.get(s.key)
    const at = steps.find(x => x.key === s.key)
    if (!b) {
      // Added by hand: kept, after the step it followed (or merged into the new one of the same step).
      if (at) { at.people = [...s.people]; if (s.skipped) at.skipped = true; if (s.group) at.group = s.group; return }
      const before = old.steps.slice(0, i).reverse().find(p => steps.some(x => x.key === p.key))
      const pos = before ? steps.findIndex(x => x.key === before.key) + 1 : 0
      steps.splice(pos, 0, { ...s, people: [...s.people] })
      return
    }
    // A due date set by hand stays with its step (sql/190); it is never an edit a rebuild could lose.
    if (s.dueManual && at) { at.due = s.due ?? null; at.dueManual = true }
    const people = !sameSet(s.people, b.people)
    const skip = !!s.skipped !== !!b.skipped
    const group = (s.group ?? null) !== (b.group ?? null) && !!s.group
    if (!people && !skip && !group) return
    if (!at) {
      if (people) lost.push({ itemId, key: s.key, change: 'people', people: [...s.people] })
      if (skip) lost.push({ itemId, key: s.key, change: s.skipped ? 'skipped' : 'unskipped' })
      if (group) lost.push({ itemId, key: s.key, change: 'together' })
      return
    }
    if (people) at.people = [...s.people]
    if (skip) { if (s.skipped) at.skipped = true; else delete at.skipped }
    if (group) at.group = s.group
  })
  return { rebuilt: { type, steps, base: defaults.map(d => ({ ...d, people: [...d.people] })) }, lost }
}

export interface Reconciled {
  /** What the wizard keeps now: nothing made by hand is dropped. */
  steps: FlowSteps
  /** Edits a rebuild would drop (their items keep their steps in `steps` until it is asked). */
  lost: LostEdit[]
  /** The new defaults of each item whose rebuild would drop something: what "Rebuild" applies. */
  pending: Record<string, ItemStep[]>
}

/**
 * Every item's steps kept in step with the case. A new item gets
 * `defaults(item)`; an item no longer in the case goes; an item whose steps
 * were made from something else (its work type, method, template, the job's
 * answers) is made again from its new defaults with its edits carried over
 * (rebaseItem). Where that would drop an edit, the item keeps its steps as
 * they are and the edits are named in `lost`, for the person to choose
 * (Keep my edits / Rebuild: applyRebuild). `steps` is the same object when
 * nothing changed.
 */
export function reconcileFlow(
  steps: FlowSteps,
  items: readonly { id: string; type: string }[],
  defaults: (item: { id: string; type: string }) => ItemStep[],
): Reconciled {
  let changed = Object.keys(steps).some(id => !items.some(i => i.id === id))
  const out: FlowSteps = {}
  const lost: LostEdit[] = []
  const pending: Record<string, ItemStep[]> = {}
  for (const item of items) {
    const had = steps[item.id]
    if (had && had.type === item.type) { out[item.id] = had; continue }
    changed = true
    const fresh = defaults(item)
    if (!had) { out[item.id] = { type: item.type, steps: fresh, base: fresh }; continue }
    const r = rebaseItem(item.id, had, item.type, fresh)
    if (r.lost.length === 0) { out[item.id] = r.rebuilt; continue }
    // Kept as it is, against its old defaults, until the person chooses.
    out[item.id] = { ...had, type: item.type }
    lost.push(...r.lost)
    pending[item.id] = fresh
  }
  return { steps: changed ? out : steps, lost, pending }
}

/** "Rebuild": each pending item made again from its new defaults, its edits kept where they still apply. */
export function applyRebuild(steps: FlowSteps, pending: Readonly<Record<string, readonly ItemStep[]>>): FlowSteps {
  const out: FlowSteps = { ...steps }
  for (const [id, fresh] of Object.entries(pending)) {
    const had = out[id]
    if (had) out[id] = rebaseItem(id, had, had.type, fresh).rebuilt
  }
  return out
}

// ─── Edits (all on a node of the built flow) ────────────────────────────────

function onItems(steps: FlowSteps, node: Pick<FlowNode, 'stageKey' | 'itemIds'>, fn: (s: ItemStep, itemId: string) => ItemStep): FlowSteps {
  const out: FlowSteps = { ...steps }
  for (const id of node.itemIds) {
    const f = out[id]
    if (!f) continue
    out[id] = { ...f, steps: f.steps.map(s => (s.key === node.stageKey ? fn(s, id) : s)) }
  }
  return out
}

/**
 * Who does this node: one person at most (sql/212), the last one given; none
 * leaves it open. Nodes are put together only by hand (mergeNodes): the same
 * people alone do not join them.
 */
export const setNodePeople = (steps: FlowSteps, node: FlowNode, people: readonly string[]): FlowSteps =>
  onItems(steps, node, s => ({ ...s, people: people.length ? [people[people.length - 1]] : [] }))

export const setNodeSkipped = (steps: FlowSteps, node: FlowNode, skipped: boolean): FlowSteps =>
  onItems(steps, node, s => ({ ...s, skipped }))

/**
 * A node's due date set by hand (`manual`), or given back to the proposal
 * (`manual` false: the date is the proposal's until the next proposal).
 */
export const setNodeDue = (steps: FlowSteps, node: FlowNode, due: string | null, manual: boolean): FlowSteps =>
  onItems(steps, node, s => ({ ...s, due, dueManual: manual && !!due }))

/** A step after this node, on each of its items that does not have it yet: these people may do it, its doer only when there is one (sql/212). */
export function addStepAfter(steps: FlowSteps, node: FlowNode, key: string, people: readonly string[]): FlowSteps {
  const possible = [...new Set(people)]
  const doer = possible.length === 1 ? possible : []
  const out: FlowSteps = { ...steps }
  for (const id of node.itemIds) {
    const f = out[id]
    if (!f || f.steps.some(s => s.key === key)) continue
    const at = f.steps.findIndex(s => s.key === node.stageKey)
    const list = [...f.steps]
    list.splice(at + 1, 0, { key, people: [...doer], ...(possible.length > 1 ? { candidates: [...possible] } : {}) })
    out[id] = { ...f, steps: list }
  }
  return out
}

let groups = 0
/** A group made here (not a saved row's id): starts with "~". */
const newGroup = () => `~${Date.now().toString(36)}${(++groups).toString(36)}`

/** "Do together with…": another node of the same step joins this one, with this node's people. */
export function mergeNodes(steps: FlowSteps, node: FlowNode, other: FlowNode): FlowSteps {
  if (node.stageKey !== other.stageKey || node.id === other.id) return steps
  const g = node.rowId ?? newGroup()
  const both = { stageKey: node.stageKey, itemIds: [...node.itemIds, ...other.itemIds] }
  return onItems(steps, both, s => ({
    ...s, group: g, people: [...node.people], skipped: node.skipped,
    ...('dueAt' in node ? { due: node.dueAt ?? null, dueManual: !!node.dueManual } : {}),
  }))
}

/** "Split": one node per item, as a step is by default. The first item keeps a saved node's row. */
export function splitNode(steps: FlowSteps, node: FlowNode): FlowSteps {
  return onItems(steps, node, (s, itemId) => ({
    ...s, group: node.rowId && itemId === node.itemIds[0] ? node.rowId : `~${itemId}`,
  }))
}

/**
 * Two nodes the flow offers to put together with one click ("Do together"):
 * the same step, neither done, the same people (somebody), side by side in
 * one column. Pure.
 */
export const offerTogether = (a: FlowNode, b: FlowNode): boolean =>
  a.stageKey === b.stageKey && !a.doneAt && !b.doneAt && !a.skipped && !b.skipped
  && a.people.length > 0 && sameSet(a.people, b.people)

/** The other nodes of this node's step it could be done together with. */
export const mergeCandidates = (nodes: readonly FlowNode[], node: FlowNode): FlowNode[] =>
  nodes.filter(n => n.id !== node.id && n.stageKey === node.stageKey && !n.doneAt)

// ─── The job's rows ─────────────────────────────────────────────────────────

/** A `job_stage` row as the flow reads it. `itemIds` null: every item (a job made before the flow). */
export interface FlowRow {
  id: string
  stageKey: string
  position: number
  itemIds: string[] | null
  people: string[]
  skipped: boolean
  doneAt: string | null
  doneBy?: string | null
  startedAt?: string | null
  startedBy?: string | null
  /** sql/190; absent on a database without it. */
  dueAt?: string | null
  dueManual?: boolean
}

/** Does any row say which items it covers? Then the job runs as a flow (sql/159). */
export const isFlowJob = (rows: readonly FlowRow[]): boolean => rows.some(r => r.itemIds !== null)

/** Rows → nodes, in position order. A row with no items covers them all. */
export function nodesFromRows(rows: readonly FlowRow[], itemOrder: readonly string[]): FlowNode[] {
  return [...rows].sort((a, b) => a.position - b.position).map((r, i) => ({
    id: r.id, rowId: r.id, stageKey: r.stageKey, position: i,
    itemIds: r.itemIds ? itemOrder.filter(id => r.itemIds!.includes(id)).concat(r.itemIds.filter(id => !itemOrder.includes(id))) : [...itemOrder],
    people: [...r.people], skipped: r.skipped, doneAt: r.doneAt, doneBy: r.doneBy ?? null,
    startedAt: r.startedAt ?? null, startedBy: r.startedBy ?? null, group: r.id,
    ...(r.dueAt !== undefined ? { dueAt: r.dueAt } : {}),
    ...(r.dueManual ? { dueManual: true } : {}),
  }))
}

/**
 * The rows as each item's steps, for Edit flow: every node becomes a group
 * named by its row, so saving keeps each row unless it is split or merged.
 */
export function stepsFromNodes(nodes: readonly FlowNode[], items: readonly { id: string; type: string }[]): FlowSteps {
  const out: FlowSteps = {}
  for (const item of items) out[item.id] = { type: item.type, steps: [] }
  for (const n of [...nodes].sort((a, b) => a.position - b.position)) {
    for (const id of n.itemIds) {
      const f = out[id]
      if (!f || f.steps.some(s => s.key === n.stageKey)) continue
      f.steps.push({
        key: n.stageKey, people: [...n.people], skipped: n.skipped, group: n.rowId ?? n.group ?? null,
        ...(n.dueAt !== undefined ? { due: n.dueAt } : {}),
        ...(n.dueManual ? { dueManual: true } : {}),
      })
    }
  }
  return out
}

/** After an edit: the rebuilt nodes carry their done marks again (a done node is never edited). */
export function withProgress(built: readonly FlowNode[], saved: readonly FlowNode[]): FlowNode[] {
  const byRow = new Map(saved.filter(n => n.rowId).map(n => [n.rowId!, n]))
  const used = new Set<string>()
  return built.map(n => {
    const s = n.rowId && !used.has(n.rowId) ? byRow.get(n.rowId) : undefined
    if (!s) return { ...n, rowId: null, id: n.rowId && used.has(n.rowId) ? `${n.stageKey}@${n.itemIds.join('+')}` : n.id }
    used.add(s.rowId!)
    return { ...n, doneAt: s.doneAt, doneBy: s.doneBy, startedAt: s.startedAt, startedBy: s.startedBy }
  })
}

/**
 * What `create_job` (third argument) and `save_job_flow` take: the nodes in
 * order. `due_at` / `due_manual` (sql/190) only for a node whose date is
 * known here: a node sent without them keeps its saved date (a database
 * before sql/190 reads neither).
 */
export interface FlowNodePayload {
  id?: string
  stage_key: string
  items: string[]
  people: string[]
  /** Who may do it (sql/212): kept as the step's possible people. */
  candidates?: string[]
  skipped: boolean
  due_at?: string | null
  due_manual?: boolean
}

export const flowPayload = (nodes: readonly FlowNode[]): FlowNodePayload[] =>
  [...nodes].sort((a, b) => a.position - b.position).map(n => ({
    ...(n.rowId ? { id: n.rowId } : {}),
    stage_key: n.stageKey, items: [...n.itemIds], people: [...n.people], skipped: n.skipped,
    ...(n.candidates?.length ? { candidates: [...n.candidates] } : {}),
    ...(n.dueAt !== undefined ? { due_at: n.dueAt, due_manual: !!n.dueManual && !!n.dueAt } : {}),
  }))

// ─── Progress ───────────────────────────────────────────────────────────────

const shares = (a: FlowNode, b: FlowNode) => a.itemIds.some(id => b.itemIds.includes(id))
const finished = (n: FlowNode) => !!n.doneAt || n.skipped

/**
 * Each node's state. Now: not done or skipped, and every earlier node on any
 * of its items' paths is done or skipped (several can be now at once).
 */
export function nodeStates(nodes: readonly FlowNode[]): Map<string, NodeState> {
  const ordered = [...nodes].sort((a, b) => a.position - b.position)
  const out = new Map<string, NodeState>()
  ordered.forEach((n, i) => {
    if (n.doneAt) out.set(n.id, 'done')
    else if (n.skipped) out.set(n.id, 'skipped')
    else out.set(n.id, ordered.slice(0, i).every(p => !shares(p, n) || finished(p)) ? 'now' : 'waiting')
  })
  return out
}

export interface FlowProgress {
  done: number
  /** Nodes not skipped. */
  total: number
  now: FlowNode[]
  /** The nodes that become now as soon as the current ones are done. */
  next: FlowNode[]
}

export function flowProgress(nodes: readonly FlowNode[]): FlowProgress {
  const ordered = [...nodes].sort((a, b) => a.position - b.position)
  const states = nodeStates(ordered)
  const now = ordered.filter(n => states.get(n.id) === 'now')
  const next = ordered.filter((n, i) => states.get(n.id) === 'waiting'
    && ordered.slice(0, i).every(p => !shares(p, n) || finished(p) || states.get(p.id) === 'now'))
  return {
    done: ordered.filter(n => n.doneAt).length,
    total: ordered.filter(n => !n.skipped).length,
    now, next,
  }
}

/**
 * Is the work finished, so it may go out ("Mark as sent")? Every step on every
 * item's path is done or skipped, the final one (Valmis) too: one done step,
 * or one done branch, is not enough (test copy 2026-12-01). A flow job only;
 * a job without steps is not finished. Pure.
 */
export function flowFinished(rows: readonly Pick<FlowRow, 'skipped' | 'doneAt'>[]): boolean {
  const open = rows.filter(r => !r.skipped)
  return open.length > 0 && open.every(r => !!r.doneAt)
}

/**
 * Is the work ready to go out ("Mark as sent")? A flow job: flowFinished. A
 * job made before the flow (no row says its items): it is at the last stage.
 */
export function readyToSend(status: string | null, doneStageKey: string, rows: readonly FlowRow[]): boolean {
  return isFlowJob(rows) ? flowFinished(rows) : status === doneStageKey
}

/** The step a job with this flow is at: its earliest unfinished node (the last one not skipped when all are). Mirrors sql/159 sync_flow_status. */
export function flowStatus(nodes: readonly FlowNode[]): string | null {
  const ordered = [...nodes].sort((a, b) => a.position - b.position)
  const open = ordered.filter(n => !n.skipped)
  return (ordered.find(n => !finished(n)) ?? open[open.length - 1] ?? ordered[ordered.length - 1])?.stageKey ?? null
}

// ─── Layout ─────────────────────────────────────────────────────────────────

export interface FlowEdge {
  from: string
  to: string
  /** The items running along it, in the case's order. */
  itemIds: string[]
}

export interface FlowLayout {
  /** Column and row of each node: the row is its lane (between two lanes for a node of two items). */
  at: Map<string, { col: number; row: number }>
  columns: number
  /** How many rows the drawing needs. */
  rows: number
  edges: FlowEdge[]
}

/**
 * Each node's column: one after the furthest node before it on any of its
 * items' paths. Each item has its own lane (its row, in the case's order); a
 * node for several items sits between their lanes. Nodes of one column never
 * overlap: one that would is moved down to the next free row.
 */
export function layoutFlow(nodes: readonly FlowNode[], itemOrder: readonly string[]): FlowLayout {
  const ordered = [...nodes].sort((a, b) => a.position - b.position)
  const col = new Map<string, number>()
  const last = new Map<string, FlowNode>() // per item: the node its path reached
  const edges = new Map<string, FlowEdge>()
  for (const n of ordered) {
    let c = 0
    for (const id of n.itemIds) {
      const p = last.get(id)
      if (!p) continue
      c = Math.max(c, col.get(p.id)! + 1)
      const k = `${p.id}\u0001${n.id}`
      const e = edges.get(k) ?? { from: p.id, to: n.id, itemIds: [] }
      e.itemIds.push(id)
      edges.set(k, e)
    }
    col.set(n.id, c)
    for (const id of n.itemIds) last.set(id, n)
  }
  const lanes = [...itemOrder]
  for (const n of ordered) for (const id of n.itemIds) if (!lanes.includes(id)) lanes.push(id)
  const laneOf = (n: FlowNode) => n.itemIds.length ? n.itemIds.reduce((s, id) => s + lanes.indexOf(id), 0) / n.itemIds.length : 0
  const at = new Map<string, { col: number; row: number }>()
  const byCol = new Map<number, FlowNode[]>()
  for (const n of ordered) { const c = col.get(n.id)!; byCol.set(c, [...(byCol.get(c) ?? []), n]) }
  let rows = 0
  for (const [c, list] of byCol) {
    let prev = -Infinity
    for (const n of [...list].sort((a, b) => laneOf(a) - laneOf(b))) {
      const row = Math.max(laneOf(n), prev + 1)
      at.set(n.id, { col: c, row })
      prev = row
      rows = Math.max(rows, row + 1)
    }
  }
  const rank = (id: string) => itemOrder.indexOf(id)
  return {
    at,
    columns: byCol.size ? Math.max(...byCol.keys()) + 1 : 0,
    rows,
    edges: [...edges.values()].map(e => ({ ...e, itemIds: e.itemIds.sort((a, b) => rank(a) - rank(b)) })),
  }
}

/** Are two flows the same (the nodes, their items, people and skips, in order)? */
export function sameFlow(a: readonly FlowNode[], b: readonly FlowNode[]): boolean {
  if (a.length !== b.length) return false
  return a.every((n, i) => n.stageKey === b[i].stageKey && sameSet(n.itemIds, b[i].itemIds)
    && sameSet(n.people, b[i].people) && n.skipped === b[i].skipped)
}

// ─── The job's technician and designer, from the flow ───────────────────────

/**
 * The job's own technician and designer (`jobs.assigned_to`, `designed_by`:
 * pay rules, Production details and older screens read them), worked out
 * from the flow (Kevin, 2026-11-30): the designer is the doer of the design
 * steps, the technician the doer of the other steps. With several, the one
 * on a current node, else the first by position. Skipped nodes count for
 * nobody. `designers` / `makers`: everyone, in order, for Production details.
 * The final step (`finalKey`, the clinic's last step: "Valmis" / Done) counts
 * for nobody either (Kevin, 2026-11-30): whoever checks the work out is not
 * its technician.
 */
export function flowDoers(nodes: readonly FlowNode[], isDesign: (stageKey: string) => boolean, finalKey?: string | null): {
  designer: string | null; technician: string | null; designers: string[]; makers: string[]
} {
  const ordered = [...nodes].sort((a, b) => a.position - b.position).filter(n => !n.skipped && n.stageKey !== finalKey)
  const states = nodeStates(ordered)
  const pick = (list: FlowNode[]) => {
    const withPeople = list.filter(n => n.people.length > 0)
    return (withPeople.find(n => states.get(n.id) === 'now') ?? withPeople[0])?.people[0] ?? null
  }
  const design = ordered.filter(n => isDesign(n.stageKey))
  const other = ordered.filter(n => !isDesign(n.stageKey))
  const everyone = (list: FlowNode[]) => [...new Set(list.flatMap(n => n.people))]
  return { designer: pick(design), technician: pick(other), designers: everyone(design), makers: everyone(other) }
}
