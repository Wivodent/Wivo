/**
 * The last jobs opened on this phone, for the menu's Recent. Only their ids
 * are kept here, per person: the patient and the code are read from the
 * database when the menu is drawn, so no patient name is left in the browser,
 * and a job the person may no longer see simply is not listed.
 */
export const RECENT_MAX = 4

const keyOf = (userId: string) => `wivo.phone.recentJobs:${userId}`

export function recentJobIds(userId: string): string[] {
  if (!userId) return []
  try {
    const v: unknown = JSON.parse(localStorage.getItem(keyOf(userId)) ?? '[]')
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string').slice(0, RECENT_MAX) : []
  } catch {
    return []
  }
}

/** The list with this job first. Pure. */
export function withRecent(ids: readonly string[], jobId: string): string[] {
  return [jobId, ...ids.filter(id => id !== jobId)].slice(0, RECENT_MAX)
}

export function rememberJob(userId: string, jobId: string): void {
  if (!userId) return
  try { localStorage.setItem(keyOf(userId), JSON.stringify(withRecent(recentJobIds(userId), jobId))) } catch { /* private window */ }
}
