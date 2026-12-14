/**
 * A job card's foot (the 2026 look, docs/design/2026-look/01-Jobs.png): who
 * has it now, and how many of its steps are done ("3 of 7"). Pure: the board
 * already reads the flows and the switched-off stages for every card.
 *
 * - A step-by-step (flow) job (sql/159): its step rows, the skipped ones left
 *   out; done is how many are marked done; the person is whoever holds the
 *   steps running now.
 * - Any other job: the clinic's stages, those switched off on the job left
 *   out; done is how many come before its stage (all of them in the last
 *   one, the done stage); the person is whoever it is assigned to.
 */
import { nodesFromRows, nodeStates, type FlowRow } from '@shared/workflow/flow'

export interface CardProgress {
  done: number
  total: number
  /** Profile ids, the first one drawn as the avatar. */
  people: string[]
}

export function cardProgress(
  stages: readonly { key: string }[],
  job: { status: string; assigned_to?: string | null },
  skipped?: ReadonlySet<string>,
  flow?: readonly FlowRow[],
): CardProgress {
  if (flow && flow.length > 0) {
    const nodes = nodesFromRows(flow, []).filter(n => !n.skipped)
    const states = nodeStates(nodes)
    const now = nodes.filter(n => states.get(n.id) === 'now')
    const people = [...new Set(now.flatMap(n => n.people))]
    return { done: nodes.filter(n => n.doneAt).length, total: nodes.length, people: people.length ? people : own(job) }
  }
  const open = stages.filter(s => !skipped?.has(s.key))
  const at = open.findIndex(s => s.key === job.status)
  const total = open.length
  const done = at < 0 ? 0 : at === total - 1 ? total : at
  return { done, total, people: own(job) }
}

const own = (job: { assigned_to?: string | null }): string[] => (job.assigned_to ? [job.assigned_to] : [])

/** "MK" from "Martin Kask"; one name: its first two letters. */
export function initialsOf(name: string | null | undefined): string {
  const words = (name ?? '').trim().split(/\s+/).filter(Boolean)
  if (words.length === 0) return '?'
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase()
  return (words[0][0] + words[1][0]).toUpperCase()
}
