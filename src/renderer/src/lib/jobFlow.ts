/**
 * A job's case flow on the job page (docs/WORK-STEPS-PLAN.md §13, sql/159):
 * its step rows as nodes, and the database functions that change one node by
 * its row id. Every change is the database's to allow; a database without
 * sql/159 has none of these, and the page keeps the step bar.
 */
import { useQuery } from '@tanstack/react-query'
import { supabase } from './supabase'
import { nodesFromRows, nodeStates, type FlowNode, type FlowNodePayload, type FlowRow } from '@shared/workflow/flow'
import { jobStagesUnavailable, type JobStage } from './jobStages'
import { useRealtimeInvalidate } from '../hooks/useRealtimeInvalidate'

export const flowRowsOf = (stages: readonly JobStage[]): FlowRow[] => stages.map(s => ({
  id: s.id, stageKey: s.stageKey, position: s.position, itemIds: s.itemIds ?? null, people: s.people,
  skipped: s.skipped, doneAt: s.doneAt, doneBy: s.doneBy, startedAt: s.startedAt, startedBy: s.startedBy,
  ...(s.dueAt !== undefined ? { dueAt: s.dueAt, dueManual: !!s.dueManual } : {}),
}))

/**
 * The job's nodes. A job made before the flow runs in a line by `jobs.status`
 * (lib/jobStages stageLines): its steps before the current one count as done
 * even without a mark, as its step bar shows them.
 */
export function jobNodes(stages: readonly JobStage[], itemOrder: readonly string[], status: string, flow: boolean): FlowNode[] {
  const nodes = nodesFromRows(flowRowsOf(stages), itemOrder)
  if (flow) return nodes
  const at = nodes.find(n => n.stageKey === status)
  return nodes.map(n => (at && n.position < at.position && !n.skipped && !n.doneAt ? { ...n, doneAt: 'before' } : n))
}

const rpc = async (fn: string, args: Record<string, unknown>) => {
  const { error } = await supabase.rpc(fn, args)
  if (error) throw error
}

export const markJobNodeDone = (stageId: string) => rpc('mark_job_node_done', { p_stage: stageId })
export const startJobNode = (stageId: string) => rpc('start_job_node', { p_stage: stageId })
/** Undo done (sql/162): the node back to not done, the job back to it; its pay not yet paid out removed. */
export const undoJobNodeDone = (stageId: string) => rpc('undo_job_node_done', { p_stage: stageId })
export const setJobNodePeople = (stageId: string, people: readonly string[]) => rpc('set_job_node_people', { p_stage: stageId, p_people: people })
export const setJobNodeSkipped = (stageId: string, skipped: boolean) => rpc('set_job_node_skipped', { p_stage: stageId, p_skipped: skipped })
export const saveJobFlow = (jobId: string, nodes: readonly FlowNodePayload[]) => rpc('save_job_flow', { p_job: jobId, p_nodes: nodes })
/** Some steps' due dates (sql/190): [{ id, due_at, due_manual }]. */
export const setJobStepDues = (jobId: string, dues: readonly { id: string; due_at: string | null; due_manual: boolean }[]) =>
  rpc('set_job_step_dues', { p_job: jobId, p_dues: dues })

// ─── The board ──────────────────────────────────────────────────────────────

/** A flow job's step on its card: a step that is current, and how many of its nodes are done ("Milling 1/2"). */
export interface CardStep { stageKey: string; done: number; total: number }

/**
 * The steps a flow job's card names: each step with a current node, with
 * done / total over that step's nodes (skipped ones left out). Pure.
 */
export function flowCardSteps(rows: readonly FlowRow[]): CardStep[] {
  const nodes = nodesFromRows(rows, [])
  const states = nodeStates(nodes)
  const out: CardStep[] = []
  for (const n of nodes) {
    if (states.get(n.id) !== 'now' || out.some(s => s.stageKey === n.stageKey)) continue
    const same = nodes.filter(m => m.stageKey === n.stageKey && !m.skipped)
    out.push({ stageKey: n.stageKey, done: same.filter(m => m.doneAt).length, total: same.length })
  }
  return out
}

/**
 * The work type chips, one per kind with a count: "Laminaat ×2 · Kroon".
 * A bridge is its own kind ("Sild (bridge)"). Pure.
 */
export function groupedChips(items: readonly { too: string; bridge?: boolean }[], bridgeLabel: string): { label: string; too: string; n: number }[] {
  const out: { label: string; too: string; n: number }[] = []
  for (const i of items) {
    const label = `${i.too}${i.bridge ? bridgeLabel : ''}`
    const at = out.find(o => o.label === label)
    if (at) at.n += 1
    else out.push({ label, too: i.too, n: 1 })
  }
  return out
}

interface RawFlowRow {
  id: string; job_id: string; stage_key: string; position: number; work_item_ids: string[] | null
  skipped_at: string | null; done_at: string | null; due_at?: string | null
}

const FLOW_COLUMNS = 'id, job_id, stage_key, position, work_item_ids, skipped_at, done_at'

/** The flow jobs among these, with their step rows (only jobs whose rows say their items). */
export async function fetchFlowRows(jobIds: readonly string[]): Promise<Map<string, FlowRow[]>> {
  const out = new Map<string, FlowRow[]>()
  for (let i = 0; i < jobIds.length; i += 80) {
    const ids = jobIds.slice(i, i + 80)
    // With each step's due date (sql/190); a database without it is read without.
    let { data, error }: { data: unknown; error: { code?: string } | null } = await supabase.from('job_stage')
      .select(`${FLOW_COLUMNS}, due_at`).in('job_id', ids).not('work_item_ids', 'is', null)
    if (error?.code === '42703' || error?.code === 'PGRST204') {
      ;({ data, error } = await supabase.from('job_stage').select(FLOW_COLUMNS).in('job_id', ids).not('work_item_ids', 'is', null))
    }
    if (error) {
      if (jobStagesUnavailable(error) || error.code === '42703') return new Map()
      throw error
    }
    for (const r of data as RawFlowRow[]) {
      const list = out.get(r.job_id) ?? []
      list.push({ id: r.id, stageKey: r.stage_key, position: r.position, itemIds: r.work_item_ids, people: [],
        skipped: r.skipped_at !== null, doneAt: r.done_at, ...(r.due_at !== undefined ? { dueAt: r.due_at } : {}) })
      out.set(r.job_id, list)
    }
  }
  // A job is a flow job when any row says its items; its other rows (none, normally) are read as covering all.
  return out
}

/** The board's flow jobs, live (a node marked done anywhere reloads it). */
export function useFlowRows(jobIds: readonly string[]) {
  useRealtimeInvalidate('job_stage', [['job_stages']], jobIds.length > 0)
  const ids = [...jobIds].sort()
  return useQuery<Map<string, FlowRow[]>>({
    queryKey: ['job_stages', 'flow', ids.join(',')],
    enabled: ids.length > 0,
    staleTime: 30_000,
    placeholderData: previous => previous,
    queryFn: () => fetchFlowRows(ids),
  })
}

/** The board's flow jobs, with the jobs they were read for. */
export interface BoardFlows {
  rows: ReadonlyMap<string, FlowRow[]>
  /** Every job the rows were read for: a job here and not in `rows` is not a flow job. */
  asked: ReadonlySet<string>
}

/**
 * The board's flow jobs, live, knowing which cards they cover: a card shown
 * before its job's rows have come (the first paint, a job just added) is not
 * yet known not to be a flow job.
 */
export function useBoardFlows(jobIds: readonly string[]) {
  useRealtimeInvalidate('job_stage', [['job_stages']], jobIds.length > 0)
  const ids = [...jobIds].sort()
  return useQuery<BoardFlows>({
    queryKey: ['job_stages', 'flow-board', ids.join(',')],
    enabled: ids.length > 0,
    staleTime: 30_000,
    placeholderData: previous => previous,
    queryFn: async () => ({ rows: await fetchFlowRows(ids), asked: new Set(ids) }),
  })
}

/**
 * May this card be moved by hand on the board (its arrows, a drag, a drop)?
 * Never a step-by-step (flow) job: its steps are marked done on its page, and
 * the database refuses the move (sql/159). Nor a card whose job is not known
 * yet, so the arrows never show for a moment on a flow job (Dentiks 2.4.2).
 * When the rows could not be read at all, the move is offered: the database
 * still refuses a flow job, and the board says why (lib/stageMoveError). Pure.
 */
export function movableOnBoard(jobId: string, flows: BoardFlows | undefined, failed: boolean): boolean {
  if (flows?.rows.has(jobId)) return false
  if (flows?.asked.has(jobId)) return true
  return failed
}
