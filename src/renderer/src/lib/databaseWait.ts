/**
 * A desktop update that needs a newer database waits for it
 * (main/databaseWait.ts, docs/DB-UPDATES-PLAN.md 2.4). The main process can't
 * ask the database; this can, with the signed-in session: `ledger_has` (sql/170)
 * for the migration the staged release names. Read only, so it works on any
 * app version (docs/MIN-VERSION.md).
 */
import { supabase } from './supabase'

/**
 * What the database's answer means for the staged update:
 *   ready    it has the migration, or it is not set up for database updates
 *            (null: migrations are applied by hand there, nothing waits), or
 *            it is older than sql/170 (the function is missing): as before;
 *   waiting  set up for database updates, and the migration is not installed;
 *   unknown  no answer (offline, signed out): ask again later.
 */
export type DatabaseReadiness = 'ready' | 'waiting' | 'unknown'

export function readinessFrom(r: { data: unknown; error: { code?: string } | null }): DatabaseReadiness {
  if (r.error) return r.error.code === 'PGRST202' || r.error.code === '42883' ? 'ready' : 'unknown'
  if (r.data === true || r.data === null) return 'ready'
  return r.data === false ? 'waiting' : 'unknown'
}

export async function databaseReadiness(schema: string): Promise<DatabaseReadiness> {
  try {
    const { data, error } = await supabase.rpc('ledger_has', { p_file: schema })
    return readinessFrom({ data, error })
  } catch {
    return 'unknown'
  }
}
