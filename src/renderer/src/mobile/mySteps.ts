/**
 * A person's own work on the phone: their steps for Today, their jobs for My
 * jobs, and the Due today / Overdue counts. Pure (mySteps.test.ts); the rows
 * come from useMySteps.
 *
 * A step's state is the job page's (shared/workflow/flow nodeStates, with
 * lib/jobFlow's rule for a job made before the flow), so Today, My jobs and
 * the job itself always agree. Due and overdue are the desktop Overview's
 * (lib/deadlines), so an owner reads the same two numbers on both.
 */
import { isSameDay } from 'date-fns'
import { isFlowJob, nodeStates, type FlowNode } from '@shared/workflow/flow'
import { flowRowsOf, jobNodes } from '../lib/jobFlow'
import { openDeadlines } from '../lib/deadlines'
import type { JobStage } from '../lib/jobStages'
import type { Job } from '../types/job'

export type StagesByJob = ReadonlyMap<string, readonly JobStage[]>

/** progress: mine, now, started. ready: mine, now, not started. next: mine, its turn comes later. */
export type MyStepState = 'progress' | 'ready' | 'next'

export interface MyStep {
  id: string
  job: Job
  node: FlowNode
  state: MyStepState
}

/** The job's item ids for the flow; one stand-in for a job that names none, so its steps still follow each other. */
function itemOrder(job: Job): string[] {
  const ids = (job.work_items ?? []).map(i => i.id).filter(Boolean)
  return ids.length ? ids : ['*']
}

export function nodesOfJob(job: Job, stages: readonly JobStage[]): FlowNode[] {
  return jobNodes(stages, itemOrder(job), job.status, isFlowJob(flowRowsOf(stages)))
}

const dueRank = (job: Job) => job.valmis_aeg ?? '9999'
const STATE_RANK: Record<MyStepState, number> = { progress: 0, ready: 1, next: 2 }

/** My open steps: in progress first, then ready to start, then next; within each the soonest job first. */
export function myOpenSteps(jobs: readonly Job[], stages: StagesByJob, me: string, doneStageKey: string): MyStep[] {
  if (!me) return []
  const out: MyStep[] = []
  for (const job of jobs) {
    if (job.status === doneStageKey) continue
    const nodes = nodesOfJob(job, stages.get(job.id) ?? [])
    const states = nodeStates(nodes)
    for (const node of nodes) {
      if (!node.people.includes(me)) continue
      const s = states.get(node.id)
      if (s !== 'now' && s !== 'waiting') continue
      out.push({ id: node.id, job, node, state: s === 'waiting' ? 'next' : node.startedAt ? 'progress' : 'ready' })
    }
  }
  return out.sort((a, b) => STATE_RANK[a.state] - STATE_RANK[b.state]
    || dueRank(a.job).localeCompare(dueRank(b.job)) || a.node.position - b.node.position)
}

export interface MyJobRow {
  job: Job
  /** My steps the row is about: the ones now, the ones to come, or the ones I did today. */
  nodes: FlowNode[]
}

export interface MyJobGroups {
  now: MyJobRow[]
  next: MyJobRow[]
  doneToday: MyJobRow[]
}

/**
 * My jobs: every job where I have a step, once, in the first group that fits.
 * Now: a step of mine can be worked on. Next: my steps wait for someone's
 * earlier one. Done today: nothing of mine is left, and I finished a step today.
 */
export function myJobGroups(jobs: readonly Job[], stages: StagesByJob, me: string, now: Date, doneStageKey: string): MyJobGroups {
  const out: MyJobGroups = { now: [], next: [], doneToday: [] }
  if (!me) return out
  for (const job of jobs) {
    const nodes = nodesOfJob(job, stages.get(job.id) ?? [])
    const states = nodeStates(nodes)
    const mine = nodes.filter(n => n.people.includes(me) || n.doneBy === me)
    if (job.status !== doneStageKey) {
      const open = mine.filter(n => n.people.includes(me))
      const current = open.filter(n => states.get(n.id) === 'now')
      if (current.length) { out.now.push({ job, nodes: current }); continue }
      const later = open.filter(n => states.get(n.id) === 'waiting')
      if (later.length) { out.next.push({ job, nodes: later }); continue }
    }
    const today = mine.filter(n => {
      if (!n.doneAt) return false
      const at = new Date(n.doneAt)
      return !Number.isNaN(at.getTime()) && isSameDay(at, now)
    })
    if (today.length) out.doneToday.push({ job, nodes: today })
  }
  const bySoonest = (a: MyJobRow, b: MyJobRow) => dueRank(a.job).localeCompare(dueRank(b.job))
  out.now.sort(bySoonest)
  out.next.sort(bySoonest)
  out.doneToday.sort(bySoonest)
  return out
}

/** A person's own job: technician or designer on it or on one of its items, or on one of its steps. */
export function isOwnJob(job: Job, stages: StagesByJob, me: string): boolean {
  if (!me) return false
  return job.assigned_to === me || job.designed_by === me
    || (job.work_items ?? []).some(w => w.designed_by === me)
    || (stages.get(job.id) ?? []).some(s => !s.skipped && (s.people.includes(me) || s.doneBy === me))
}

/** Whose jobs the two tiles count: the whole clinic for an owner or admin, a technician's own. */
export function countsWholeClinic(who: { isOwner: boolean; isOrgAdmin: boolean }): boolean {
  return who.isOwner || who.isOrgAdmin
}

export function scopedJobs(jobs: readonly Job[], o: { all: boolean; me: string; stages: StagesByJob }): Job[] {
  return o.all ? [...jobs] : jobs.filter(j => isOwnJob(j, o.stages, o.me))
}

export interface DueCounts {
  dueToday: number
  overdue: number
  /** The jobs behind each number, soonest first, each once (what a tile opens). */
  dueTodayIds: string[]
  overdueIds: string[]
}

export function dueCounts(jobs: readonly Job[], now: Date, doneStageKey: string): DueCounts {
  const { dueToday, overdue } = openDeadlines([...jobs], now, doneStageKey)
  return {
    dueToday: dueToday.length,
    overdue: overdue.length,
    dueTodayIds: [...new Set(dueToday.map(d => d.job.id))],
    overdueIds: [...new Set(overdue.map(d => d.job.id))],
  }
}

/**
 * The work a step is for, as the phone names it: the items' work types and
 * their teeth ("Crown", ["21"]). A job without items gives its own fields.
 */
export function stepWork(job: Job, itemIds: readonly string[]): { work: string; teeth: string[] } {
  const all = job.work_items ?? []
  const covered = all.filter(i => itemIds.includes(i.id))
  const items = covered.length ? covered : all
  const split = (s: string | null | undefined) => (s ?? '').split(',').map(x => x.trim()).filter(Boolean)
  if (items.length === 0) return { work: job.too ?? '', teeth: split(job.hambad) }
  return {
    work: [...new Set(items.map(i => (i.too ?? '').trim()).filter(Boolean))].join(' + '),
    teeth: [...new Set(items.flatMap(i => split(i.hambad)))],
  }
}
