/**
 * The lab's working hours and the "usually takes" per step (docs/PLAN-STATS.md,
 * Settings -> Calendar & mode), as clinic_settings.calendar keeps them:
 *   labHours  { days: [1..7] (ISO weekdays, 1 = Monday), start: "HH:MM", end: "HH:MM" }
 *   stepHours { <stage key>: working hours }
 * The database reads the same keys (sql/185 lab_hours_valid, sql/186
 * ready_expected); these mirror their rules. Pure.
 */

export interface LabHours {
  days: number[]
  start: string
  end: string
}

/** Monday to Friday, 08:00 to 17:00: what the screen offers first. */
export const DEFAULT_LAB_HOURS: LabHours = { days: [1, 2, 3, 4, 5], start: '08:00', end: '17:00' }

const START = /^([01][0-9]|2[0-3]):[0-5][0-9]$/
const END = /^(([01][0-9]|2[0-3]):[0-5][0-9]|24:00)$/

const minutes = (hhmm: string): number => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5))

/** The setting when it is usable (as sql/185 lab_hours_valid), else null: calendar hours. */
export function normaliseLabHours(v: unknown): LabHours | null {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return null
  const o = v as Record<string, unknown>
  if (!Array.isArray(o.days) || o.days.length < 1 || o.days.length > 7) return null
  if (!o.days.every(d => Number.isInteger(d) && (d as number) >= 1 && (d as number) <= 7)) return null
  if (typeof o.start !== 'string' || typeof o.end !== 'string' || !START.test(o.start) || !END.test(o.end)) return null
  if (minutes(o.start) >= minutes(o.end)) return null
  return { days: [...new Set(o.days as number[])].sort((a, b) => a - b), start: o.start, end: o.end }
}

/** Hours of one working day (24 without working hours). */
export function labDayHours(h: LabHours | null): number {
  return h ? (minutes(h.end) - minutes(h.start)) / 60 : 24
}

/** Only the steps with a usable number of hours (more than 0, at most 1000), as sql/186 reads them. */
export function normaliseStepHours(v: unknown): Record<string, number> {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return {}
  const out: Record<string, number> = {}
  for (const [k, n] of Object.entries(v as Record<string, unknown>)) {
    if (typeof n === 'number' && Number.isFinite(n) && n > 0 && n <= 1000) out[k] = n
  }
  return out
}

/** One step's "usually takes" set (hours) or cleared (null, 0 or not a number). */
export function withStepHours(all: Record<string, number>, key: string, hours: number | null): Record<string, number> {
  const next = { ...all }
  if (hours === null || !Number.isFinite(hours) || hours <= 0) delete next[key]
  else next[key] = Math.min(1000, Math.round(hours * 100) / 100)
  return next
}
