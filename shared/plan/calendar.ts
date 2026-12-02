/**
 * Calendar arithmetic for plans (docs/PLAN-TREATMENT-PLAN.md 6.2): days as
 * 'YYYY-MM-DD', working days Monday to Friday less the clinic's closed days
 * (broneering.puhkused). Dates only, never a time: the plan proposes days.
 */

const MS_PER_DAY = 86_400_000

/** 'YYYY-MM-DD' to midnight UTC, in milliseconds. */
const toMs = (day: string): number => Date.UTC(Number(day.slice(0, 4)), Number(day.slice(5, 7)) - 1, Number(day.slice(8, 10)))
const fromMs = (ms: number): string => new Date(ms).toISOString().slice(0, 10)

export const isDay = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && fromMs(toMs(v)) === v

export function addDays(day: string, n: number): string {
  return fromMs(toMs(day) + Math.round(n) * MS_PER_DAY)
}

export function daysBetween(from: string, to: string): number {
  return Math.round((toMs(to) - toMs(from)) / MS_PER_DAY)
}

/** Monday to Friday, and not a day the clinic is closed. */
export function isWorkingDay(day: string, closed: ReadonlySet<string>): boolean {
  const weekday = new Date(toMs(day)).getUTCDay()
  return weekday !== 0 && weekday !== 6 && !closed.has(day)
}

/** This day if it is a working day, else the first working day after it. */
export function workingDayFrom(day: string, closed: ReadonlySet<string>): string {
  let d = day
  // A clinic closed for a year is a typo, not a plan: stop looking after one.
  for (let i = 0; i < 366 && !isWorkingDay(d, closed); i++) d = addDays(d, 1)
  return d
}

/** The day `n` working days after `day` (0: the day itself, moved to a working day). */
export function addWorkingDays(day: string, n: number, closed: ReadonlySet<string>): string {
  let d = day
  let left = Math.max(0, Math.round(n))
  if (left === 0) return workingDayFrom(d, closed)
  while (left > 0) {
    d = addDays(d, 1)
    if (isWorkingDay(d, closed)) left--
  }
  return d
}

/** Today's date in this computer's own calendar, as the day the plan starts from. */
export function localDay(now: Date): string {
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, '0')
  const d = String(now.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

/** The working day before `day` (a job due the day before its fit visit). */
export function workingDayBefore(day: string, closed: ReadonlySet<string>): string {
  let d = addDays(day, -1)
  for (let i = 0; i < 366 && !isWorkingDay(d, closed); i++) d = addDays(d, -1)
  return d
}
