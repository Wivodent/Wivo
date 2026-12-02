/**
 * Reports -> Step times (docs/PLAN-STATS.md part 1): the rows of
 * step_durations (sql/185), one per done step, grouped and summed up here.
 *
 * Medians and 80th percentiles, never averages (one forgotten Start ruins an
 * average). An outlier (marked by the database) is kept but left out of the
 * typical values and listed on its own. A group of fewer than 5 says only
 * its count ("too few to say"). These are the lab's own durations: nothing
 * about a patient or a treatment. Pure.
 */

/** One row of step_durations (sql/185). person / job_id / job_code: owners and admins only. */
export interface StepDurationRow {
  node_id: string
  job_id: string | null
  job_code: string | null
  stage_key: string
  kind: string
  item_count: number
  teeth: number
  person: string | null
  done_at: string
  started: boolean
  redone: boolean
  work_hours: number | null
  wait_hours: number | null
  lead_hours: number | null
  work_outlier: boolean
  wait_outlier: boolean
  lead_outlier: boolean
  calendar_hours: boolean
}

/** One row of waiting_steps (sql/185). */
export interface WaitingStepRow {
  node_id: string
  job_id: string | null
  job_code: string | null
  stage_key: string
  kind: string
  item_count: number
  people: string[] | null
  became_now: string
  waiting_hours: number | null
  started: boolean
  due_at: string | null
  calendar_hours: boolean
}

/** Fewer than this many steps in a group: its count and "too few to say". */
export const TOO_FEW = 5

export type GroupBy = 'step' | 'kind' | 'person'

/** PostgreSQL's percentile_cont: linear between the two nearest values. Null for no values. */
export function percentile(values: readonly number[], p: number): number | null {
  if (values.length === 0) return null
  const v = [...values].sort((a, b) => a - b)
  const pos = (v.length - 1) * p
  const lo = Math.floor(pos)
  const hi = Math.ceil(pos)
  return v[lo] + (v[hi] - v[lo]) * (pos - lo)
}

export const median = (values: readonly number[]): number | null => percentile(values, 0.5)

/** A measure's typical values: the outliers left out. */
export interface Typical { n: number; median: number | null; p80: number | null }

function typical(rows: readonly StepDurationRow[], value: (r: StepDurationRow) => number | null, outlier: (r: StepDurationRow) => boolean): Typical {
  const vals = rows.filter(r => !outlier(r)).map(value).filter((x): x is number => x !== null && Number.isFinite(x))
  return { n: vals.length, median: median(vals), p80: percentile(vals, 0.8) }
}

/** The kind of work a row belongs to: its work types, and how many items when more than one ("Crown x2"). */
export function kindKey(r: Pick<StepDurationRow, 'kind' | 'item_count'>): string {
  return `${r.kind}\u0000${r.item_count}`
}

export interface StepGroup {
  /** stage key, kindKey, or person id. */
  key: string
  /** For a kind: the work types and the item count. */
  kind?: string
  itemCount?: number
  count: number
  /** How many had a Start (a work time). */
  started: number
  tooFew: boolean
  work: Typical
  wait: Typical
  lead: Typical
  outliers: number
}

const keyOf = (r: StepDurationRow, by: GroupBy): string | null =>
  by === 'step' ? r.stage_key : by === 'kind' ? kindKey(r) : r.person

/**
 * The rows by step, by kind of work or by person (rows without a person, as
 * everyone but owners and admins gets them, are left out of "person"). Most
 * steps first.
 */
export function groupSteps(rows: readonly StepDurationRow[], by: GroupBy): StepGroup[] {
  const groups = new Map<string, StepDurationRow[]>()
  for (const r of rows) {
    const k = keyOf(r, by)
    if (k === null) continue
    const list = groups.get(k)
    if (list) list.push(r)
    else groups.set(k, [r])
  }
  return [...groups.entries()].map(([key, list]) => ({
    key,
    ...(by === 'kind' ? { kind: list[0].kind, itemCount: list[0].item_count } : {}),
    count: list.length,
    started: list.filter(r => r.started).length,
    tooFew: list.length < TOO_FEW,
    work: typical(list, r => r.work_hours, r => r.work_outlier),
    wait: typical(list, r => r.wait_hours, r => r.wait_outlier),
    lead: typical(list, r => r.lead_hours, r => r.lead_outlier),
    outliers: list.filter(isOutlier).length,
  })).sort((a, b) => b.count - a.count || (a.key < b.key ? -1 : a.key > b.key ? 1 : 0))
}

export const isOutlier = (r: StepDurationRow): boolean => r.work_outlier || r.wait_outlier || r.lead_outlier

/** The steps that took much longer than usual, the longest first. */
export function outlierRows(rows: readonly StepDurationRow[]): StepDurationRow[] {
  return rows.filter(isOutlier).sort((a, b) => (b.lead_hours ?? b.work_hours ?? 0) - (a.lead_hours ?? a.work_hours ?? 0))
}

/** 'yyyy-MM' of a moment, in local time. */
const monthOf = (iso: string): string => {
  const d = new Date(iso)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

/** The month `by` months before 'yyyy-MM'. */
export function monthBefore(month: string, by: number): string {
  const [y, m] = month.split('-').map(Number)
  const d = new Date(y, m - 1 - by, 1)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

export interface Trend {
  /** Median lead time this month, and over the three months before it. */
  thisMonth: number | null
  before: number | null
  /** Each side's number of steps (no outliers). */
  nThis: number
  nBefore: number
  /** 'faster' | 'slower' | 'same' when both sides have at least TOO_FEW; else null. */
  direction: 'faster' | 'slower' | 'same' | null
}

/**
 * The small trend: this month against the three before it, by the median lead
 * time (work time where there is no lead time), per step. "Same" within 10 %.
 */
export function trendsByStep(rows: readonly StepDurationRow[], thisMonth: string): Map<string, Trend> {
  const earlier = new Set([1, 2, 3].map(i => monthBefore(thisMonth, i)))
  const byStep = new Map<string, { now: number[]; before: number[] }>()
  for (const r of rows) {
    const v = r.lead_outlier ? null : r.lead_hours ?? (r.work_outlier ? null : r.work_hours)
    if (v === null) continue
    const m = monthOf(r.done_at)
    const side = m === thisMonth ? 'now' : earlier.has(m) ? 'before' : null
    if (!side) continue
    const s = byStep.get(r.stage_key) ?? { now: [], before: [] }
    s[side].push(v)
    byStep.set(r.stage_key, s)
  }
  const out = new Map<string, Trend>()
  for (const [k, s] of byStep) {
    const a = median(s.now)
    const b = median(s.before)
    const enough = s.now.length >= TOO_FEW && s.before.length >= TOO_FEW && a !== null && b !== null
    const direction = !enough ? null : Math.abs(a - b) <= 0.1 * b ? 'same' : a < b ? 'faster' : 'slower'
    out.set(k, { thisMonth: a, before: b, nThis: s.now.length, nBefore: s.before.length, direction })
  }
  return out
}

/** Hours as people read them: minutes under an hour, one decimal under a day's worth, whole hours above. */
export function hoursParts(h: number | null): { value: number; unit: 'min' | 'h' } | null {
  if (h === null || !Number.isFinite(h)) return null
  if (h < 1) return { value: Math.max(0, Math.round(h * 60)), unit: 'min' }
  return { value: h < 24 ? Math.round(h * 10) / 10 : Math.round(h), unit: 'h' }
}
