/**
 * A flow with its steps' proposed due dates (sql/190, shared/schedule/stepDue):
 * Add Job's flow and the job page's Edit flow. Every step not done and not
 * set by hand takes the proposal from the job's due date; `proposed` is what
 * the proposal gives each step (a date set by hand aside), for the node
 * editor's "Use the proposed date". Without a due date: the nodes as they are.
 */
import { useMemo } from 'react'
import { withProposedDues } from '@shared/schedule/stepDue'
import type { FlowNode } from '@shared/workflow/flow'
import { useStepPlan } from '@/lib/stepDues'

export function useFlowDues(nodes: readonly FlowNode[], items: readonly { id: string; too?: string | null }[], due: Date | null, enabled = true): {
  nodes: FlowNode[]
  proposed: ReadonlyMap<string, string | null>
} {
  const plan = useStepPlan(enabled && !!due)
  const dueTime = due ? due.getTime() : null
  return useMemo(() => {
    if (!enabled || dueTime === null) return { nodes: [...nodes], proposed: new Map() }
    const at = new Date(dueTime)
    const now = new Date()
    const planned = withProposedDues(nodes, items, at, plan, now)
    const free = withProposedDues(nodes.map(n => ({ ...n, dueManual: false })), items, at, plan, now)
    return { nodes: planned, proposed: new Map(free.map(n => [n.id, n.dueAt ?? null])) }
  }, [nodes, items, dueTime, plan, enabled])
}
