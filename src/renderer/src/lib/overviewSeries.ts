/**
 * Overview v2's small pictures, from real data only (Kevin, 2026-12-15:
 * "never invent numbers"). Each series says what it counts; nothing here is
 * smoothed, scaled to look busier or filled in where there is no data.
 *
 *   weeklyJobs         jobs that came in (job.kuupaev), per week     → Jobs total's bars
 *   weeklyOutstanding  what is still owed, by the week its job came in → Outstanding's line
 *   productionPipeline the open board's cards per step, overdue steps → the Production card
 *   planSeries         due dates and visits per hour (a day) or per
 *                      day (a week, a month)                          → Today's plan's curve
 */
import {
  addDays, addWeeks, endOfMonth, endOfWeek, getDaysInMonth, isSameDay, isValid,
  parseISO, startOfDay, startOfMonth, startOfWeek,
} from 'date-fns'
import type { Job } from '../types/job'
import type { Visit } from '../types/visit'
import type { Payment, InvoiceFull } from '../types/invoice'
import { jobPaymentState } from './jobPayments'
import { jobDeadlines, isOverdue, type Deadline } from './deadlines'

const WEEK = { weekStartsOn: 1 as const }

/** The `weeks` weeks up to and including this one (Monday first), oldest first. */
function lastWeeks(now: Date, weeks: number): Date[] {
  const thisWeek = startOfWeek(now, WEEK)
  return Array.from({ length: weeks }, (_, i) => addWeeks(thisWeek, i - (weeks - 1)))
}

/** Which of `starts` a date falls in (-1: none). */
function weekIndex(starts: Date[], d: Date): number {
  const s = startOfWeek(d, WEEK).getTime()
  return starts.findIndex(w => w.getTime() === s)
}

const dateOf = (iso: string | null | undefined): Date | null => {
  if (!iso) return null
  const d = parseISO(iso)
  return isValid(d) ? d : null
}

export interface WeekPoint { start: Date; value: number }

/** Jobs that came in each week (by job.kuupaev, the date the tiles' week-on-week change counts by). */
export function weeklyJobs(jobs: Job[], now: Date, weeks = 12): WeekPoint[] {
  const starts = lastWeeks(now, weeks)
  const counts = starts.map(() => 0)
  for (const j of jobs) {
    const d = dateOf(j.kuupaev)
    if (!d) continue
    const i = weekIndex(starts, d)
    if (i >= 0) counts[i]++
  }
  return starts.map((start, i) => ({ start, value: counts[i] }))
}

/**
 * What clients still owe today, by the week the job came in. The same
 * per-job figure as the tile's total (lib/jobPayments), so the line is that
 * total spread over the weeks shown; jobs older than the window are not in it.
 */
export function weeklyOutstanding(
  jobs: Job[], payments: Payment[], invoices: InvoiceFull[], now: Date, weeks = 12,
): WeekPoint[] {
  const starts = lastWeeks(now, weeks)
  const sums = starts.map(() => 0)
  for (const j of jobs) {
    const d = dateOf(j.kuupaev)
    if (!d) continue
    const i = weekIndex(starts, d)
    if (i < 0) continue
    sums[i] += jobPaymentState(j, payments, invoices).outstanding
  }
  return starts.map((start, i) => ({ start, value: Math.round(sums[i] * 100) / 100 }))
}

/** A series worth drawing: at least two points and something other than zero. */
export const hasSignal = (points: { value: number }[]): boolean =>
  points.length >= 2 && points.some(p => p.value !== 0)

// ─── Production ───────────────────────────────────────────────────────────

export interface PipelineStep {
  key: string
  label: string
  hex: string
  /** Open cards in this step, as the board counts them (a remake on the bench is its own card). */
  count: number
  /** Of them, past their due date. */
  overdue: number
}

export interface Pipeline {
  steps: PipelineStep[]
  /** Jobs in the done step. */
  done: number
  /** The step holding the most (none while every step is empty). */
  busiest: string | null
}

/**
 * The open steps in the clinic's order, each with the board's count of open
 * cards, the overdue among them, and the done jobs as one number. The board's
 * rule (Board.tsx): a job with a remake still open is shown by the remake's
 * card in the remake's step, not by its own; otherwise the job's own card in
 * its step. The stage list is the clinic's one ordered list: work types with
 * fewer steps simply leave the others empty, so they merge by step in the
 * clinic's usual order.
 */
export function productionPipeline(
  jobs: Job[], stages: { key: string; label: string; hex: string }[], doneKey: string, now: Date,
): Pipeline {
  const open = stages.filter(s => s.key !== doneKey)
  const counts = new Map(open.map(s => [s.key, 0]))
  const firstKey = stages[0]?.key ?? doneKey
  let done = 0
  for (const job of jobs) {
    if (job.status === doneKey) done++
    const revs = job.revisions ?? []
    let openRev = false
    for (const r of revs) {
      const st = r.status ?? firstKey
      if (st === doneKey) continue
      openRev = true
      if (counts.has(st)) counts.set(st, (counts.get(st) ?? 0) + 1)
    }
    if (openRev || job.status === doneKey) continue
    if (counts.has(job.status)) counts.set(job.status, (counts.get(job.status) ?? 0) + 1)
  }
  // Overdue by the deadline's own step (a remake's, or the job's): lib/deadlines.
  const late = new Map<string, number>()
  for (const d of jobDeadlines(jobs)) {
    if (isOverdue(d, now, doneKey)) late.set(d.status, (late.get(d.status) ?? 0) + 1)
  }
  const steps = open.map(s => ({ key: s.key, label: s.label, hex: s.hex, count: counts.get(s.key) ?? 0, overdue: late.get(s.key) ?? 0 }))
  const max = Math.max(0, ...steps.map(s => s.count))
  const busiest = max > 0 ? steps.find(s => s.count === max)!.key : null
  return { steps, done, busiest }
}

// ─── Today's plan ─────────────────────────────────────────────────────────

export type PlanScale = 'day' | 'week' | 'month'

export interface PlanBucket {
  /** The bucket's start: an hour (day) or a day (week, month). */
  at: Date
  jobs: number
  visits: number
}

/** A visit that is still a visit (a cancelled one takes no time): the plan's curve, dots and counts. */
export const plannedVisit = (v: Visit): boolean => v.staatus !== 'tuhistatud'

/** The days a week or a month plan covers (Monday first). */
export function planDays(scale: Exclude<PlanScale, 'day'>, anchor: Date): Date[] {
  if (scale === 'week') {
    const from = startOfWeek(anchor, WEEK)
    return Array.from({ length: 7 }, (_, i) => addDays(from, i))
  }
  const from = startOfMonth(anchor)
  return Array.from({ length: getDaysInMonth(anchor) }, (_, i) => addDays(from, i))
}

/** The plan's first and last day. */
export function planRange(scale: PlanScale, anchor: Date): { from: Date; to: Date } {
  if (scale === 'day') return { from: startOfDay(anchor), to: startOfDay(anchor) }
  if (scale === 'week') return { from: startOfWeek(anchor, WEEK), to: startOfDay(endOfWeek(anchor, WEEK)) }
  return { from: startOfMonth(anchor), to: startOfDay(endOfMonth(anchor)) }
}

/**
 * Due dates (jobs and remakes, done or not: the plan as it was) and visits,
 * per hour of the day's rail (a time before the rail's first hour counts in
 * it, one after its last in the last) or per day of the week or month.
 */
export function planSeries(
  jobs: Job[], visits: Visit[], scale: PlanScale, anchor: Date, startHour: number, endHour: number,
): PlanBucket[] {
  const deadlines: Deadline[] = jobDeadlines(jobs)
  if (scale === 'day') {
    const day = startOfDay(anchor)
    const hours = Math.max(1, endHour - startHour)
    const buckets: PlanBucket[] = Array.from({ length: hours }, (_, i) => {
      const at = new Date(day)
      at.setHours(startHour + i)
      return { at, jobs: 0, visits: 0 }
    })
    const slot = (d: Date) => Math.min(hours - 1, Math.max(0, d.getHours() - startHour))
    for (const d of deadlines) {
      const at = dateOf(d.at)
      if (at && isSameDay(at, day)) buckets[slot(at)].jobs++
    }
    for (const v of visits) {
      const at = dateOf(v.algus)
      if (at && plannedVisit(v) && isSameDay(at, day)) buckets[slot(at)].visits++
    }
    return buckets
  }
  const days = planDays(scale, anchor)
  const buckets: PlanBucket[] = days.map(at => ({ at, jobs: 0, visits: 0 }))
  const index = (d: Date) => days.findIndex(x => isSameDay(x, d))
  for (const d of deadlines) {
    const at = dateOf(d.at)
    const i = at ? index(at) : -1
    if (i >= 0) buckets[i].jobs++
  }
  for (const v of visits) {
    const at = dateOf(v.algus)
    const i = at && plannedVisit(v) ? index(at) : -1
    if (i >= 0) buckets[i].visits++
  }
  return buckets
}

/** The hour of the day plan an item at these minutes past midnight falls in (as planSeries counts it). */
export const planHour = (minutes: number, startHour: number, endHour: number): number =>
  Math.min(Math.max(1, endHour - startHour) - 1, Math.max(0, Math.floor(minutes / 60) - startHour))

/**
 * Which bumps get a label above them: left to right, each label where it does
 * not touch the one before (4 px apart) and stays inside the chart. `x` is the
 * bump's middle and `w` its label's width, in pixels.
 */
export function placeLabels(bumps: { x: number; w: number }[], width: number): boolean[] {
  let right = -Infinity
  return bumps.map(({ x, w }) => {
    const left = x - w / 2
    if (w <= 0 || left < 0 || x + w / 2 > width || left < right + 4) return false
    right = x + w / 2
    return true
  })
}
