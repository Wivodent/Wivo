/**
 * A job's flow as the job page reads it (docs/WORK-STEPS-PLAN.md §13–14):
 * its nodes (one per step row; a job made before the flow runs in a line by
 * its status), its items with their colours, the names of steps and people,
 * and each node's state. One hook for the flow, the Conversation and the step
 * threads, so they always agree.
 */
import { useMemo } from 'react'
import { caseOfJob, type CaseItem } from '@shared/case'
import { isFlowJob, nodeStates, type FlowNode, type NodeState } from '@shared/workflow/flow'
import type { Job } from '@/types/job'
import { useWorkTypes } from '@/stores/useSettings'
import { useJobStages } from '@/lib/jobStages'
import { flowRowsOf, jobNodes } from '@/lib/jobFlow'
import { useFlowLabels, flowItemsOf } from '../flow/useFlowLabels'
import { itemsLine, type FlowItemInfo, type FlowLabels } from '../flow/FlowGraph'

export interface JobNodesView {
  nodes: FlowNode[]
  items: FlowItemInfo[]
  caseItems: CaseItem[]
  labels: FlowLabels
  people: { id: string; name: string }[]
  stageKeys: string[]
  states: Map<string, NodeState>
  flow: boolean
  /** "Disain · Veneer 13–11": a node in words. */
  nodeName: (n: FlowNode) => string
}

export function useJobNodes(job: Pick<Job, 'id' | 'status' | 'work_items' | 'too' | 'hambad'> & { case_meta?: Job['case_meta'] }): JobNodesView {
  const { types } = useWorkTypes()
  const { data: stages = [] } = useJobStages(job.id)
  const { labels, people, stageKeys } = useFlowLabels()
  const caseItems: CaseItem[] = useMemo(() => caseOfJob(job, types).items, [job, types])
  return useMemo(() => {
    const order = caseItems.map(i => i.id)
    const items = flowItemsOf(caseItems)
    const flow = isFlowJob(flowRowsOf(stages))
    const nodes = jobNodes(stages, order, job.status, flow)
    return {
      nodes, items, caseItems, labels, people, stageKeys, flow,
      states: nodeStates(nodes),
      nodeName: n => {
        const what = itemsLine(n, items)
        return what ? `${labels.stage(n.stageKey).label} · ${what}` : labels.stage(n.stageKey).label
      },
    }
  }, [stages, caseItems, job.status, labels, people, stageKeys])
}

/** The nodes just before and just after one, on its items' paths: who hears of a step's messages besides its own people. */
export function neighbourNodes(nodes: readonly FlowNode[], node: FlowNode): { before: FlowNode[]; after: FlowNode[] } {
  const ordered = [...nodes].sort((a, b) => a.position - b.position)
  const before = new Set<FlowNode>()
  const after = new Set<FlowNode>()
  for (const id of node.itemIds) {
    const path = ordered.filter(n => n.itemIds.includes(id))
    const i = path.findIndex(n => n.id === node.id)
    const prev = path.slice(0, i).reverse().find(n => !n.skipped)
    const next = path.slice(i + 1).find(n => !n.skipped)
    if (prev) before.add(prev)
    if (next) after.add(next)
  }
  return { before: [...before], after: [...after] }
}
