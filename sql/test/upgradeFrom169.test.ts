/**
 * Dentiks's upgrade, rehearsed on every `npm test` (docs/RELEASE-2.5-DENTIKS.md,
 * docs/REHEARSAL-2.5-DENTIKS.md step 1).
 *
 * Dentiks's database is at sql/169 (releases/dentiks/2.4.2/release.json) and
 * holds a clinic's data. A database built in one go from every migration is
 * what the other tests use; this one is built to 169, filled with the fake
 * clinic (sql/demo/fake-clinic.sql) and health notes in the old columns, and
 * only then given 170 to the newest, one file at a time, as Kevin runs them
 * in the SQL Editor. After each file its read-only check (the
 * sql/maintenance/check-*.sql it names) must say ok on every row, and at the
 * end the schema and trigger checks must find nothing: the upgraded database
 * is the one the migrations describe.
 *
 * PGlite is not Supabase (no real pg_cron, Vault or Storage: harness SHIM),
 * so this does not replace the rehearsal on a real project. It catches a
 * migration that fails on data a fresh database does not have.
 */
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { emptyDb, applyMigrations, migrationFiles, prepareMigration, SQL_DIR } from './harness'
import { transactionSafe } from '../../shared/release/release'

const DENTIKS_SCHEMA = 169
const FAKE = readFileSync(join(SQL_DIR, 'demo', 'fake-clinic.sql'), 'utf8').replaceAll('<FAKE_PASSWORD>', 'fake-password-not-a-secret')
const number = (f: string): number => Number(f.slice(0, 3))
const read = (...p: string[]): string => readFileSync(join(SQL_DIR, ...p), 'utf8')
/** Run BEFORE a migration, not after it: listed, not judged by `ok`. */
const BEFORE_ONLY = new Set(['check-patient-health-access.sql'])

type Row = Record<string, unknown>

describe(`Dentiks's database: ${DENTIKS_SCHEMA} with a clinic in it, then every later migration`, () => {
  it('each migration runs on data, its check is ok on every row, and the schema matches', async () => {
    const files = migrationFiles()
    const db = await emptyDb()
    await applyMigrations(db, files.filter(f => number(f) <= DENTIKS_SCHEMA))
    await db.exec(FAKE)
    await db.exec(`update public.patients set allergiad = 'Penicillin (fake)', ravikaart = 'Fake note'
                    where id in (select id from public.patients order by id limit 5)`)

    // Before 179: who keeps the health notes and who loses them. The fake
    // clinic's reception reads patients and is no doctor: it loses them.
    const access = (await db.exec(read('maintenance', 'check-patient-health-access.sql'))).at(-1)!.rows as Row[]
    expect(access.some(r => r.change === 'LOSES')).toBe(true)
    expect(access.filter(r => r.role === 'owner').every(r => r.change === 'keeps')).toBe(true)

    const notOk: string[] = []
    for (const f of files.filter(f => number(f) > DENTIKS_SCHEMA)) {
      await applyMigrations(db, [f])
      for (const check of new Set(read(f).match(/check-[a-z0-9-]+\.sql/g) ?? [])) {
        if (BEFORE_ONLY.has(check)) continue
        for (const result of await db.exec(read('maintenance', check))) {
          for (const row of result.rows as Row[]) {
            if ('ok' in row && row.ok !== true) notOk.push(`${f}, ${check}: ${String(row.check ?? JSON.stringify(row))}`)
          }
        }
      }
    }
    expect(notOk).toEqual([])

    // 179 moved the notes, word for word, and left the moved-text marker behind.
    const { rows: [moved] } = await db.query<{ n: number }>(
      `select count(*)::int as n from public.patient_health where allergiad = 'Penicillin (fake)' and ravikaart = 'Fake note'`)
    expect(moved.n).toBe(5)
    const { rows: [left] } = await db.query<{ n: number }>(
      `select count(*)::int as n from public.patients where allergiad = 'Penicillin (fake)'`)
    expect(left.n).toBe(0)

    expect((await db.exec(read('checks', 'schema_check.sql'))).at(-1)!.rows).toEqual([])
    expect((await db.exec(read('checks', 'trigger_check.sql'))).at(-1)!.rows).toEqual([])
    await db.close()
  }, 900_000)
  /**
   * The other way to run the evening (docs/RELEASE-2.5-DENTIKS.md part 4,
   * "All at once"): every file from 170 on in ONE transaction, as
   * `psql --single-transaction -f 170 ... -f 205` runs them. Nothing between
   * the files: no reset of role or search_path, no commit, so a setting one
   * file leaves (179's `set constraints all immediate`, the lock timeout)
   * reaches the next, as it would there. All or nothing: a failure leaves 169.
   */
  it('170 onwards also run as ONE transaction, and a failure in it leaves 169 untouched', async () => {
    const later = migrationFiles().filter(f => number(f) > DENTIKS_SCHEMA)
    // No file may end, start or escape the transaction itself.
    expect(later.filter(f => !transactionSafe(read(f)))).toEqual([])

    const db = await emptyDb()
    await applyMigrations(db, migrationFiles().filter(f => number(f) <= DENTIKS_SCHEMA))
    await db.exec(FAKE)
    await db.exec(`update public.patients set allergiad = 'Penicillin (fake)', ravikaart = 'Fake note'
                    where id in (select id from public.patients order by id limit 5)`)
    const tables = async () => (await db.query<{ n: number }>(
      `select count(*)::int as n from pg_tables where schemaname = 'public'`)).rows[0].n
    const at169 = await tables()

    // First a run that fails in its last file: nothing of 170 onwards may stay.
    const all = later.map(f => `-- ${f}\n${prepareMigration(read(f))}`).join('\n')
    await expect(db.exec(`begin;\n${all}\nselect 1/0;\ncommit;`)).rejects.toThrow()
    await db.exec('rollback;').catch(() => {})
    expect(await tables()).toBe(at169)
    expect((await db.query(`select 1 from pg_tables where schemaname = 'public' and tablename = 'patient_health'`)).rows).toEqual([])

    // Then the real one.
    await db.exec(`begin;\n${all}\ncommit;`)
    await db.exec(`reset role; set search_path = "$user", public, extensions;`)
    const notOk: string[] = []
    for (const f of later) {
      for (const check of new Set(read(f).match(/check-[a-z0-9-]+\.sql/g) ?? [])) {
        if (BEFORE_ONLY.has(check)) continue
        for (const result of await db.exec(read('maintenance', check))) {
          for (const row of result.rows as Row[]) {
            if ('ok' in row && row.ok !== true) notOk.push(`${f}, ${check}: ${String(row.check ?? JSON.stringify(row))}`)
          }
        }
      }
    }
    expect(notOk).toEqual([])
    const { rows: [moved] } = await db.query<{ n: number }>(
      `select count(*)::int as n from public.patient_health where allergiad = 'Penicillin (fake)' and ravikaart = 'Fake note'`)
    expect(moved.n).toBe(5)
    expect((await db.exec(read('checks', 'schema_check.sql'))).at(-1)!.rows).toEqual([])
    expect((await db.exec(read('checks', 'trigger_check.sql'))).at(-1)!.rows).toEqual([])
    await db.close()
  }, 900_000)
})
