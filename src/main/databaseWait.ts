/**
 * The desktop waits for its database (docs/DB-UPDATES-PLAN.md 2.4, decision
 * 5: wait, never install ahead and run read-only). A release statement names
 * the newest migration that version needs (`schema`, shared/release
 * AppRelease). An update whose `schema` the clinic's database has not
 * installed yet stays staged, "waiting for the database update", and
 * installs at the first start after the database has it.
 *
 * Only the renderer can ask the database (it holds the signed-in session):
 * it asks `ledger_has(schema)` (sql/170) and tells the main process when the
 * answer allows the install (lib/databaseWait.ts). A database that is not set
 * up for database updates answers "not an instance", and then nothing waits,
 * as before: migrations are applied by hand there before a release is signed.
 *
 * Pure, so it is tested without Electron (databaseWait.test.ts); updater.ts
 * keeps the marker and the state.
 */
import type { UpdateState } from '../types/update'

/** What updater.ts keeps about a staged update (userData/update-state.json). */
export interface StagedUpdate {
  version: string
  stagedAt: string
  attempts: number
  /** The migration the staged release needs; absent: none named, nothing to wait for. */
  schema?: string
  /** The database has `schema` (or is not set up for database updates): it may install. */
  databaseReady?: boolean
}

/** A file name as a release names it (`170_db_packages.sql`), nothing else. */
export const isSchemaName = (v: unknown): v is string => typeof v === 'string' && /^\d{3}_[A-Za-z0-9_]+\.sql$/.test(v)

/** Does this staged update wait for its database? */
export const mustWait = (m: Pick<StagedUpdate, 'schema' | 'databaseReady'>): boolean => !!m.schema && m.databaseReady !== true

/**
 * The marker for a newly staged update. The database's answer carries over
 * only for the very same version and schema (a re-download of what was
 * already confirmed); anything else waits for a new answer.
 */
export function stagedMarker(previous: StagedUpdate | null, version: string, schema: string | undefined, now: Date): StagedUpdate {
  const named = isSchemaName(schema) ? schema : undefined
  const carried = !!previous && previous.version === version && previous.schema === named && previous.databaseReady === true
  return {
    version, stagedAt: now.toISOString(), attempts: 0,
    ...(named ? { schema: named, databaseReady: carried } : {}),
  }
}

/** The state the window shows for a staged update. */
export function stagedState(m: StagedUpdate): UpdateState {
  return mustWait(m) ? { stage: 'waitingDatabase', version: m.version, schema: m.schema! } : { stage: 'ready', version: m.version }
}

/**
 * The renderer says the database now has `schema` (or is not set up for
 * database updates). The new marker, or null when it changes nothing: not
 * the staged update's schema, or already ready.
 */
export function confirmDatabase(m: StagedUpdate | null, schema: unknown): StagedUpdate | null {
  if (!m || !isSchemaName(schema) || m.schema !== schema || m.databaseReady === true) return null
  return { ...m, databaseReady: true }
}
