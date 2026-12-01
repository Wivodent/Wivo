/**
 * A call the database may answer late or not at all: tried once more when
 * the first try timed out, lost its connection or met a lock. Only for calls
 * that are safe to repeat (Mark done: sql/162 returns a step already done as
 * it is, sql/164 posts no second handover). Any other error is thrown as it
 * is, at once.
 */

/** Postgres: statement timeout, deadlock, serialization, lock not available. */
const TRANSIENT_CODES = new Set(['57014', '40P01', '40001', '55P03'])

export function isTransient(err: unknown): boolean {
  const e = err as { code?: string; message?: string; status?: number; name?: string } | null
  if (!e) return false
  if (e.code && TRANSIENT_CODES.has(e.code)) return true
  if (e.status === 502 || e.status === 503 || e.status === 504) return true
  return /failed to fetch|networkerror|network request failed|load failed|timed? ?out/i.test(e.message ?? '')
}

export async function retryTransient<T>(call: () => Promise<T>, tries = 2): Promise<T> {
  for (let i = 1; ; i++) {
    try {
      return await call()
    } catch (e) {
      if (i >= tries || !isTransient(e)) throw e
    }
  }
}
