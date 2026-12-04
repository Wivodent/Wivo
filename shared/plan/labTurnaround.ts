/**
 * The usual lab wait, from this clinic's own data (treatment plan test
 * feedback E2, 2026-12-04). Shown next to a visit that waits for the lab, as
 * a hint the doctor may follow; never applied by itself.
 *
 * - Made here: the median, over this clinic's jobs of that work type, of the
 *   job's lead time (Reports -> Step times, sql/185 step_durations: each
 *   step's "became now -> done", in the lab's working hours), summed per job.
 * - Made by a partner: the median, over this clinic's jobs shared with that
 *   partner, of "shared -> received" (job_share.created_at, jobs.received_at).
 *
 * Nothing leaves the clinic's database. Healing waits never get one
 * (E4): only a wait for the lab has a hint. Later, a partner could publish its
 * usual turnaround in its Network profile (noted in docs/OPEN-QUESTIONS.md).
 */

/** Fewer jobs than this: no hint (a median of two says little). */
export const MIN_JOBS = 3
/** A working day of the lab's hours, when step times count working hours. */
export const LAB_DAY_HOURS = 8

export interface LabHint { days: number; jobs: number; source: 'steps' | 'partner' }

export function median(values: readonly number[]): number | null {
  const v = values.filter(n => Number.isFinite(n)).sort((a, b) => a - b)
  if (!v.length) return null
  const mid = Math.floor(v.length / 2)
  return v.length % 2 ? v[mid] : (v[mid - 1] + v[mid]) / 2
}

export interface StepTimeRow {
  job_id: string | null
  kind: string | null
  lead_hours: number | string | null
  lead_outlier?: boolean | null
  calendar_hours?: boolean | null
}

/** The usual working days for a work type made here, or null with too few jobs. */
export function inHouseLabDays(rows: readonly StepTimeRow[], workType: string | null | undefined): LabHint | null {
  const want = workType?.trim().toLowerCase()
  if (!want) return null
  const perJob = new Map<string, number>()
  let calendar = false
  for (const r of rows) {
    if (!r.job_id || (r.kind ?? '').trim().toLowerCase() !== want || r.lead_outlier) continue
    const h = Number(r.lead_hours)
    if (!Number.isFinite(h) || h < 0) continue
    if (r.calendar_hours) calendar = true
    perJob.set(r.job_id, (perJob.get(r.job_id) ?? 0) + h)
  }
  if (perJob.size < MIN_JOBS) return null
  const m = median([...perJob.values()])
  if (m === null) return null
  return { days: Math.max(1, Math.ceil(m / (calendar ? 24 : LAB_DAY_HOURS))), jobs: perJob.size, source: 'steps' }
}

export interface PartnerJobRow { shared_at: string | null; received_at: string | null }

/** The usual working days for work this clinic sent to a partner, or null with too few jobs. */
export function partnerLabDays(rows: readonly PartnerJobRow[]): LabHint | null {
  const days = rows.flatMap(r => {
    if (!r.shared_at || !r.received_at) return []
    const d = (Date.parse(r.received_at) - Date.parse(r.shared_at)) / 86_400_000
    return Number.isFinite(d) && d >= 0 ? [d] : []
  })
  if (days.length < MIN_JOBS) return null
  const m = median(days)
  if (m === null) return null
  // Calendar days to working days (five in seven), whole days up.
  return { days: Math.max(1, Math.ceil(m * 5 / 7)), jobs: days.length, source: 'partner' }
}
