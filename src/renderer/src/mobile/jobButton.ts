/**
 * The job page's sticky button on the phone: what it offers this person now.
 * Pure (jobButton.test.ts). The database still decides; this only avoids
 * offering what it would refuse (sql/159 start_job_node, sql/162
 * mark_job_node_done, sql/213 take_job_step).
 *
 *  1. A step of mine that is now and started: Mark <step> done.
 *  2. Else a step of mine that is now: Start <step>.
 *  3. Else a free step I may take: Take this step (ready ones first).
 *  4. Else nothing.
 *
 * With several items at the same step, `nodes` (or `steps`) holds them all and
 * the page asks which.
 */
import type { FlowNode, NodeState } from '@shared/workflow/flow'
import type { FreeStep } from '../lib/freeSteps'

export type JobButton =
  | { kind: 'start' | 'done'; stageKey: string; nodes: FlowNode[] }
  | { kind: 'take'; steps: FreeStep[] }

export interface JobButtonInput {
  nodes: readonly FlowNode[]
  states: ReadonlyMap<string, NodeState>
  me: string
  /** A case-flow job (sql/159). A job made before it is worked only at the step its status names. */
  flow: boolean
  status: string
  /** The person may edit jobs: on a job with nobody on any step, its steps are theirs to work. */
  mayEditJobs: boolean
  /** This job's free steps (free_job_steps), requests included. */
  free: readonly FreeStep[]
  doneStageKey: string
  /** The item the switch at the top is on; null: all. */
  itemId?: string | null
  /** Steps whose Start is waiting out its Undo window: they count as started. */
  starting?: ReadonlySet<string>
}

export function jobButton(o: JobButtonInput): JobButton | null {
  const anyPeople = o.nodes.some(n => n.people.length > 0)
  const covers = (ids: readonly string[] | null) => !o.itemId || !ids || ids.includes(o.itemId)
  const freeIds = new Set(o.free.map(s => s.stageId))
  const mine = o.nodes
    .filter(n => o.states.get(n.id) === 'now' && covers(n.itemIds))
    .filter(n => o.flow || n.stageKey === o.status)
    .filter(n => (anyPeople ? n.people.includes(o.me) : o.mayEditJobs && !freeIds.has(n.rowId ?? n.id)))
    .sort((a, b) => a.position - b.position)
  const started = mine.filter(n => !!n.startedAt || !!o.starting?.has(n.id))
  if (started.length) return { kind: 'done', stageKey: started[0].stageKey, nodes: started.filter(n => n.stageKey === started[0].stageKey) }
  if (mine.length) return { kind: 'start', stageKey: mine[0].stageKey, nodes: mine.filter(n => n.stageKey === mine[0].stageKey) }

  const takeable = o.free
    .filter(s => !s.toAnswer && !s.requestedBy && s.stageKey !== o.doneStageKey && covers(s.itemIds))
    .sort((a, b) => a.position - b.position)
  const ready = takeable.filter(s => s.ready)
  const steps = ready.length ? ready : takeable
  return steps.length ? { kind: 'take', steps } : null
}

/** How many choices the button stands for: two items at one step is "(2)". */
export const buttonCount = (b: JobButton): number => (b.kind === 'take' ? b.steps.length : b.nodes.length)
