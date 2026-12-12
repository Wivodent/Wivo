/**
 * A due date per step (sql/190, Kevin 2026-12-03): the dates proposed
 * BACKWARDS from the job's due date, and what is overdue. Pure.
 *
 * THE PROPOSAL. Each open step (not done, not skipped) is due when the
 * earliest step after it on any of its items' paths has to start; the last
 * step of a path is due at the job's due date. A step starts its expected
 * time before it is due, in the lab's working hours (Settings -> Calendar &
 * mode; calendar hours without them). So parallel branches are planned each
 * on its own, and a step done together for several items (a combined node)
 * is due before the earliest of the steps that follow it on any of them.
 *
 * A step's expected time (planSeconds), the first of:
 *   1. the lab's typical time for the same step, kind and item count
 *      (step_plan_hours, sql/190: the medians the ready-date estimate uses,
 *      lab-wide, never a person's);
 *   2. the clinic's "usually takes" for the step (calendar.stepHours);
 *   3. none known: as long as the job's known steps on its path take on
 *      average, but never more than the known steps leave of the time from
 *      now to the job's due date, shared evenly by the unknown ones (none
 *      left: no time, due together with the step after it). With no step
 *      known at all, the time from now to the due date is SPREAD EVENLY.
 *      Of several paths, the one that gives the least.
 * A proposed date is rounded down to the quarter hour (the job's own due
 * date is never moved). A proposal may fall before now when the due date
 * leaves too little time: it is shown overdue at once, never moved.
 *
 * The browser's time zone is taken as the clinic's, as the due date fields
 * do (lib/dates).
 */
import type { LabHours } from './labHours'
import { nodeStates, type FlowNode } from '../workflow/flow'

const minutesOf = (hhmm: string): number => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5))
const isoDay = (d: Date): number => (d.getDay() === 0 ? 7 : d.getDay())
const dayAt = (d: Date, minutes: number): Date => new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, minutes)

/** The working seconds between two moments (sql/185 lab_seconds); 0 when `to` is not after `from`. */
export function labSecondsBetween(from: Date, to: Date, hours: LabHours | null): number {
  if (to.getTime() <= from.getTime()) return 0
  if (!hours) return (to.getTime() - from.getTime()) / 1000
  const start = minutesOf(hours.start)
  const end = minutesOf(hours.end)
  let sum = 0
  for (let d = dayAt(from, 0); d.getTime() <= to.getTime(); d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1)) {
    if (!hours.days.includes(isoDay(d))) continue
    const ws = dayAt(d, start).getTime()
    const we = dayAt(d, end).getTime()
    sum += Math.max(0, Math.min(to.getTime(), we) - Math.max(from.getTime(), ws)) / 1000
  }
  return sum
}

/**
 * The moment `secs` working seconds before `to` (sql/190 lab_sub_seconds): a
 * moment on the start of a working day is the end of the working day before.
 */
export function labSubSeconds(to: Date, secs: number, hours: LabHours | null): Date {
  let left = Math.max(0, secs)
  if (left === 0) return to
  if (!hours) return new Date(to.getTime() - left * 1000)
  const start = minutesOf(hours.start)
  const end = minutesOf(hours.end)
  let d = dayAt(to, 0)
  for (let i = 0; i <= 3700; i++) {
    if (hours.days.includes(isoDay(d))) {
      const ws = dayAt(d, start).getTime()
      const cur = Math.min(to.getTime(), dayAt(d, end).getTime())
      if (cur > ws) {
        const avail = (cur - ws) / 1000
        if (left < avail) return new Date(cur - left * 1000)
        left -= avail
      }
    }
    d = new Date(d.getFullYear(), d.getMonth(), d.getDate() - 1)
  }
  return new Date(to.getTime() - secs * 1000)
}

// ─── A step's expected time ─────────────────────────────────────────────────

/** One row of step_plan_hours (sql/190): the lab's typical working hours of a step for a kind and item count. */
export interface PlanHoursRow {
  stage_key: string
  kind: string
  item_count: number
  plan_hours: number
  source?: string
}

/** The kind of a node's items as the database names it (sql/185 node_items_kind): their work types, "Crown + Veneer". */
export function nodeKind(items: readonly { too?: string | null }[]): string {
  return [...new Set(items.map(i => (i.too ?? '').trim()).filter(Boolean))].sort().join(' + ')
}

const kindSet = (k: string) => k.split(' + ').map(x => x.trim().toLowerCase()).filter(Boolean).sort().join('\u0001')

export type PlanSource = 'stats' | 'usual' | 'even'

/** A step's expected working seconds: the lab's typical time, else "usually takes", else none. */
export function planSeconds(stageKey: string, kind: string, itemCount: number,
  rows: readonly PlanHoursRow[], usual: Readonly<Record<string, number>>): { secs: number; source: PlanSource } | null {
  const k = kindSet(kind)
  const row = rows.find(r => r.stage_key === stageKey && Number(r.item_count) === itemCount && kindSet(r.kind) === k)
  const h = row ? Number(row.plan_hours) : NaN
  if (Number.isFinite(h) && h >= 0) return { secs: h * 3600, source: 'stats' }
  const u = usual[stageKey]
  if (typeof u === 'number' && Number.isFinite(u) && u > 0) return { secs: u * 3600, source: 'usual' }
  return null
}

// ─── The proposal ───────────────────────────────────────────────────────────

export interface PlanNode {
  id: string
  /** The items it covers; none: every item (a step of a job made before the flow). */
  itemIds: readonly string[]
  position: number
  skipped?: boolean
  done?: boolean
  /** Expected working seconds; null: not known (spread evenly). */
  secs: number | null
}

export interface ProposedDue { at: Date; source: PlanSource }

const QUARTER = 15 * 60 * 1000
const shares = (a: PlanNode, b: PlanNode) =>
  a.itemIds.length === 0 || b.itemIds.length === 0 || a.itemIds.some(id => b.itemIds.includes(id))

/** Each open step's proposed due date (header). */
export function proposeStepDues(nodes: readonly PlanNode[], due: Date, now: Date, hours: LabHours | null): Map<string, ProposedDue> {
  const open = nodes.filter(n => !n.skipped && !n.done).sort((a, b) => a.position - b.position || a.id.localeCompare(b.id))
  // The time of a step whose time is not known (header, 3).
  const items = [...new Set(open.flatMap(n => [...n.itemIds]))]
  const paths = items.length ? items.map(id => open.filter(n => n.itemIds.length === 0 || n.itemIds.includes(id))) : [open]
  const window = labSecondsBetween(now, due, hours)
  let share = Infinity
  for (const path of paths) {
    const unknown = path.filter(n => n.secs === null).length
    if (unknown === 0) continue
    const knownSteps = path.length - unknown
    const known = path.reduce((s, n) => s + (n.secs ?? 0), 0)
    const left = Math.max(0, (window - known) / unknown)
    share = Math.min(share, knownSteps > 0 ? Math.min(known / knownSteps, left) : left)
  }
  if (!Number.isFinite(share)) share = 0

  const starts = new Map<string, number>()
  const out = new Map<string, ProposedDue>()
  for (let i = open.length - 1; i >= 0; i--) {
    const n = open[i]
    let end = due.getTime()
    for (const m of open.slice(i + 1)) if (shares(n, m)) end = Math.min(end, starts.get(m.id)!)
    const at = new Date(end)
    starts.set(n.id, labSubSeconds(at, n.secs ?? share, hours).getTime())
    out.set(n.id, {
      at: end === due.getTime() ? at : new Date(Math.floor(end / QUARTER) * QUARTER),
      source: n.secs === null ? 'even' : 'stats',
    })
  }
  return out
}

/** Everything a proposal for a job's flow needs, besides its nodes. */
export interface StepPlanInputs {
  rows: readonly PlanHoursRow[]
  usual: Readonly<Record<string, number>>
  hours: LabHours | null
}

/**
 * The flow with its proposed dates: every node not done and not set by hand
 * takes the proposal (a skipped one none). Without a job due date nothing is
 * proposed and every node keeps the date it has. `items`: the case's items
 * (their work types make each node's kind).
 */
export function withProposedDues(nodes: readonly FlowNode[], items: readonly { id: string; too?: string | null }[],
  due: Date | null, plan: StepPlanInputs, now: Date): FlowNode[] {
  if (!due) return [...nodes]
  const planNodes: PlanNode[] = nodes.map(n => {
    const covered = n.itemIds.length ? items.filter(i => n.itemIds.includes(i.id)) : items
    const p = planSeconds(n.stageKey, nodeKind(covered), Math.max(1, covered.length), plan.rows, plan.usual)
    return { id: n.id, itemIds: n.itemIds, position: n.position, skipped: n.skipped, done: !!n.doneAt, secs: p ? p.secs : null }
  })
  const proposal = proposeStepDues(planNodes, due, now, plan.hours)
  return nodes.map(n => {
    if (n.doneAt || n.dueManual) return n
    if (n.skipped) return { ...n, dueAt: null, dueManual: false }
    const p = proposal.get(n.id)
    return { ...n, dueAt: p ? p.at.toISOString() : null, dueManual: false }
  })
}

// ─── Overdue ────────────────────────────────────────────────────────────────

/** A step's date as the screens show it: overdue (passed, not done, not skipped), due, or none (no date, done or skipped). */
export function stepDueState(n: Pick<FlowNode, 'dueAt' | 'doneAt' | 'skipped'>, now: Date): 'overdue' | 'due' | null {
  if (!n.dueAt || n.doneAt || n.skipped) return null
  const t = new Date(n.dueAt).getTime()
  if (Number.isNaN(t)) return null
  return t < now.getTime() ? 'overdue' : 'due'
}

/**
 * The board card's step date: of the steps current now, the earliest due
 * date, with its step. None when no current step has one.
 */
export function currentStepDue(nodes: readonly FlowNode[]): { stageKey: string; at: string } | null {
  const states = nodeStates(nodes)
  let best: { stageKey: string; at: string } | null = null
  for (const n of nodes) {
    if (states.get(n.id) !== 'now' || !n.dueAt) continue
    if (!best || new Date(n.dueAt).getTime() < new Date(best.at).getTime()) best = { stageKey: n.stageKey, at: n.dueAt }
  }
  return best
}
