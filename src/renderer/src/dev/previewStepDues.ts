/**
 * DEV ONLY: the job page preview's step dates (sql/190), relative to now so
 * one step is overdue and one is due tomorrow whenever the screenshots are
 * made, and the lab's made-up typical step times (step_plan_hours). Data
 * only: dev/previewFetch reads it before any screen is loaded.
 */

/** Now, moved by some hours and rounded down to the hour. */
export const relHour = (h: number): string => new Date(Math.floor((Date.now() + h * 3_600_000) / 3_600_000) * 3_600_000).toISOString()

/** The flow job's steps' dates: Printing the crown 4 hours overdue, the implant crown's tomorrow (set by hand), Done at the job's. */
export const PREVIEW_STEP_DUES: Record<string, { due_at: string | null; due_manual: boolean }> = {
  'st-1': { due_at: relHour(-30), due_manual: false },
  'st-2': { due_at: relHour(-30), due_manual: false },
  'st-3': { due_at: relHour(-4), due_manual: false },
  'st-4': { due_at: relHour(22), due_manual: true },
  'st-5': { due_at: relHour(46), due_manual: false },
}

/** The lab's typical step times, made up (step_plan_hours). */
export const PREVIEW_PLAN_HOURS = [
  { stage_key: 'disain', kind: 'Kroon', item_count: 1, plan_hours: 2.5, source: 'work' },
  { stage_key: 'disain', kind: 'Implantkroon', item_count: 1, plan_hours: 3, source: 'work' },
  { stage_key: 'printimine', kind: 'Kroon', item_count: 1, plan_hours: 4, source: 'lead' },
  { stage_key: 'printimine', kind: 'Implantkroon', item_count: 1, plan_hours: 5, source: 'lead' },
]

