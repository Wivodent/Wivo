/**
 * Booking a plan's visit (Kevin, 2026-12-04; S5): is the time free, and the
 * clinic's week around it. Wall clock only, as shared/portal/slots: a day is
 * 'YYYY-MM-DD', a time minutes from midnight; the caller converts.
 *
 * What is checked, from what the clinic records:
 *   - the clinic's opening hours, breaks and closed days (its booking
 *     settings, sql/205): a closed day, or a visit not inside the hours;
 *   - its chairs (how many visits can run at once): the visits already in the
 *     calendar at that time. The calendar records no treating doctor or chair
 *     per visit, so the visits are counted against the chairs;
 *   - the plan's own other visits at the same time.
 *
 * Only warnings: the doctor decides. The calendar's visits come with their
 * type and length only, never who the patient is (the patient may be looking
 * at the screen): nothing here takes a name.
 */
import { openWindows, toClock, toMinutes, type BookingRules } from '../portal/slots'

/** The opening hours as clinic_opening_hours() gives them (null: not set, or not readable). */
export type OpeningHours = Partial<Pick<BookingRules, 'tooajad' | 'pausid' | 'puhkused' | 'kohti' | 'samm'>>

/** A visit already in the calendar: its day, start and end in minutes, its type. Never the patient. */
export interface BusyBlock { day: string; start: number; end: number; type: string | null; minutes: number }

/** Another visit of this plan (not yet booked, or booked: then it is left out of the calendar's). */
export interface PlanSlot { seq: number; day: string; start: number; minutes: number }

export type SlotProblem =
  | { kind: 'closed' }
  | { kind: 'outside'; open: string }
  | { kind: 'full'; taken: number; chairs: number }
  | { kind: 'ownPlan'; seq: number }

/** Shown when the clinic has set no hours. */
export const DEFAULT_SHOWN_HOURS = { from: 8 * 60, to: 18 * 60 }
const DEFAULT_STEP = 15

const overlaps = (a: { start: number; end: number }, b: { start: number; end: number }): boolean => a.start < b.end && b.start < a.end

/** ISO weekday of a 'YYYY-MM-DD', 1 = Monday ... 7 = Sunday. */
export function isoWeekday(day: string): number {
  const d = new Date(day + 'T12:00:00Z').getUTCDay()
  return d === 0 ? 7 : d
}

/** 'YYYY-MM-DD' plus n days. */
export function plusDays(day: string, n: number): string {
  const d = new Date(day + 'T12:00:00Z')
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}

/** The week (Monday to Sunday) a day is in. */
export function weekOf(day: string): string[] {
  const monday = plusDays(day, 1 - isoWeekday(day))
  return Array.from({ length: 7 }, (_, i) => plusDays(monday, i))
}

export const chairsOf = (h: OpeningHours | null): number => (h?.kohti && h.kohti > 0 ? Math.floor(h.kohti) : 1)
export const stepOf = (h: OpeningHours | null): number => (h?.samm && h.samm >= 5 ? h.samm : DEFAULT_STEP)

/** A day's open windows; null when the clinic has set no hours (nothing is checked against them). */
export function windowsOn(h: OpeningHours | null, day: string): { start: number; end: number }[] | null {
  if (!h?.tooajad || Object.keys(h.tooajad).length === 0) return null
  if ((h.puhkused ?? []).includes(day)) return []
  return openWindows(h as BookingRules, isoWeekday(day)).map(w => ({ start: w.algus, end: w.lopp }))
}

/** The most of the calendar's visits running at once during this time (two that follow each other take one chair). */
export function takenDuring(busy: readonly BusyBlock[], day: string, start: number, minutes: number): number {
  const me = { start, end: start + Math.max(1, minutes) }
  const during = busy.filter(b => b.day === day && overlaps(me, b))
  // At the start of each, how many run then: the peak is at one of those moments.
  let most = 0
  for (const at of [me.start, ...during.map(b => b.start).filter(t => t > me.start)]) {
    most = Math.max(most, during.filter(b => b.start <= at && at < b.end).length)
  }
  return most
}

/** What is wrong with this time, if anything; empty when it is free. */
export function slotProblems(a: {
  day: string; time: string | null; minutes: number
  busy: readonly BusyBlock[]; hours: OpeningHours | null
  /** The plan's other visits. */
  plan?: readonly PlanSlot[]
}): SlotProblem[] {
  const start = a.time ? toMinutes(a.time) : -1
  if (start < 0 || !a.day) return []
  const end = start + Math.max(1, a.minutes)
  const out: SlotProblem[] = []
  const windows = windowsOn(a.hours, a.day)
  if (windows && windows.length === 0) out.push({ kind: 'closed' })
  else if (windows && !windows.some(w => w.start <= start && end <= w.end)) {
    out.push({ kind: 'outside', open: windows.map(w => `${toClock(w.start)}–${toClock(w.end)}`).join(', ') })
  }
  const taken = takenDuring(a.busy, a.day, start, a.minutes)
  const chairs = chairsOf(a.hours)
  if (taken >= chairs) out.push({ kind: 'full', taken, chairs })
  for (const p of a.plan ?? []) {
    if (p.day === a.day && overlaps({ start, end }, { start: p.start, end: p.start + Math.max(1, p.minutes) })) out.push({ kind: 'ownPlan', seq: p.seq })
  }
  return out
}

export interface WeekDay {
  day: string
  /** No hours that day (closed, or a closed date). */
  closed: boolean
  /** Open windows (or the default shown hours when the clinic has set none). */
  windows: { start: number; end: number }[]
  busy: BusyBlock[]
  /** The start times (minutes) a visit of this length can take: inside the hours, a chair free. */
  free: number[]
}

/** The clinic's week for picking a time: each day's hours, its visits and where this visit fits. */
export function weekGrid(a: { day: string; minutes: number; busy: readonly BusyBlock[]; hours: OpeningHours | null; plan?: readonly PlanSlot[] }): {
  days: WeekDay[]; from: number; to: number; step: number
} {
  const step = stepOf(a.hours)
  const chairs = chairsOf(a.hours)
  const len = Math.max(step, a.minutes)
  const days = weekOf(a.day).map(day => {
    const set = windowsOn(a.hours, day)
    const windows = set ?? [{ start: DEFAULT_SHOWN_HOURS.from, end: DEFAULT_SHOWN_HOURS.to }]
    const busy = a.busy.filter(b => b.day === day).sort((x, y) => x.start - y.start)
    const mine = (a.plan ?? []).filter(p => p.day === day)
    const free: number[] = []
    for (const w of windows) {
      for (let t = Math.ceil(w.start / step) * step; t + len <= w.end; t += step) {
        const slot = { start: t, end: t + len }
        if (takenDuring(busy, day, slot.start, len) >= chairs) continue
        if (mine.some(p => overlaps(slot, { start: p.start, end: p.start + Math.max(1, p.minutes) }))) continue
        free.push(t)
      }
    }
    return { day, closed: set !== null && set.length === 0, windows, busy, free }
  })
  const starts = days.flatMap(d => [...d.windows.map(w => w.start), ...d.busy.map(b => b.start)])
  const ends = days.flatMap(d => [...d.windows.map(w => w.end), ...d.busy.map(b => b.end)])
  const from = Math.floor(Math.min(DEFAULT_SHOWN_HOURS.from, ...starts) / 60) * 60
  const to = Math.min(24 * 60, Math.ceil(Math.max(DEFAULT_SHOWN_HOURS.to, ...ends) / 60) * 60)
  return { days, from, to, step }
}

/** 'HH:MM' of minutes from midnight, and back (-1: not a time): the portal's, for the plan's screens. */
export const clockOf = (minutes: number): string => toClock(minutes)
export const minutesOf = (hhmm: string | null | undefined): number => toMinutes(hhmm ?? '')
