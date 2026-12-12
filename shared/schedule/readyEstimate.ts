/**
 * The ready-date estimate as the job page and the board show it
 * (docs/PLAN-STATS.md part 2; the database works it out, sql/186). Next to the
 * due date, never in its place. Dates only, never about a treatment. Pure.
 */

/** One row of ready_estimates / job_ready_estimate (sql/186). */
export interface ReadyEstimate {
  job_id: string
  estimate_at: string | null
  latest_at: string | null
  due_at: string | null
  open_steps: number
  from_work: number
  from_lead: number
  from_usual: number
  unknown_steps: number
  calendar_hours: boolean
  /** sql/190: steps planned from their due date (no history), and open steps past their due date. Absent before it. */
  from_due?: number
  overdue_steps?: number
}

export type EstimateView =
  | { kind: 'none' }
  | { kind: 'unknown'; overdue: number }
  | {
      kind: 'date'
      date: Date
      /** "At the latest", when it is a later day than the estimate. */
      latest: Date | null
      /** Calendar days after the due date's day; 0 when not after it (or no due date). */
      lateDays: number
      /** What it rests on: steps measured from Start, from lead time, from Settings, from their due date (sql/190). */
      basis: { work: number; lead: number; usual: number; due: number }
      calendarHours: boolean
      /** Open steps past their due date (sql/190): the estimate already counts their delay. */
      overdue: number
    }

const dayNumber = (d: Date): number => Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86_400_000)

/** Calendar days from a's day to b's day, in local time (b later: positive). */
export function calendarDaysBetween(a: Date, b: Date): number {
  return dayNumber(b) - dayNumber(a)
}

const parse = (v: string | null | undefined): Date | null => {
  if (!v) return null
  const d = new Date(v)
  return Number.isNaN(d.getTime()) ? null : d
}

/**
 * What to show: nothing (no open steps: the job is ready, or no estimate came),
 * "not enough history" (a step had nothing to go on), or the date with its
 * range and how late it is against the due date.
 */
export function estimateView(e: ReadyEstimate | null | undefined): EstimateView {
  if (!e || e.open_steps <= 0) return { kind: 'none' }
  const date = parse(e.estimate_at)
  const overdue = Number(e.overdue_steps ?? 0)
  if (!date || e.unknown_steps > 0) return { kind: 'unknown', overdue }
  const latestAt = parse(e.latest_at)
  const due = parse(e.due_at)
  return {
    kind: 'date',
    date,
    latest: latestAt && calendarDaysBetween(date, latestAt) > 0 ? latestAt : null,
    lateDays: due ? Math.max(0, calendarDaysBetween(due, date)) : 0,
    basis: { work: e.from_work, lead: e.from_lead, usual: e.from_usual, due: Number(e.from_due ?? 0) },
    calendarHours: e.calendar_hours,
    overdue,
  }
}

/** The board's warning: how many days after the due date it will probably be ready, or 0. */
export function lateDaysOf(e: ReadyEstimate | null | undefined): number {
  const v = estimateView(e)
  return v.kind === 'date' ? v.lateDays : 0
}
