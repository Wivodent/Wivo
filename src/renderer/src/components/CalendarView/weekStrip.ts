/**
 * The visits week grid's sideways strip: this week and 13 on each side, each
 * week exactly as wide as the strip's window, Monday first.
 *
 * The strip once stepped by its window's width while each week was about
 * 12 px wider (a 6 px gap counted twice), so 13 weeks in it showed Sunday to
 * Saturday under a header that said Monday to Sunday (Kevin, 2026-12-14).
 * Everything that turns a week into a scroll position, or back, goes through
 * here, and every week is the window's width with no gap.
 */
import { addWeeks, differenceInCalendarDays, startOfWeek } from 'date-fns'

export const WEEKS_RANGE = 13

/** The strip's weeks, each its Monday: 13 before today's week, it, 13 after. */
export function stripWeeks(today: Date): Date[] {
  const base = startOfWeek(today, { weekStartsOn: 1 })
  return Array.from({ length: WEEKS_RANGE * 2 + 1 }, (_, i) => addWeeks(base, i - WEEKS_RANGE))
}

/** Which of the strip's weeks holds `weekStart` (the nearest end when it is outside the strip). */
export function weekIndex(weekStart: Date, base: Date): number {
  const i = Math.round(differenceInCalendarDays(startOfWeek(weekStart, { weekStartsOn: 1 }), base) / 7) + WEEKS_RANGE
  return Math.min(WEEKS_RANGE * 2, Math.max(0, i))
}

/** The week the strip shows when scrolled to `scrollLeft`, each week `pageWidth` wide. */
export function weekAtScroll(scrollLeft: number, pageWidth: number, base: Date): Date {
  const i = Math.min(WEEKS_RANGE * 2, Math.max(0, Math.round(scrollLeft / pageWidth)))
  return addWeeks(base, i - WEEKS_RANGE)
}
