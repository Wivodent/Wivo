/**
 * A desktop update never installs ahead of the database it needs
 * (docs/DB-UPDATES-PLAN.md 2.4, security review item 9), and never blocks
 * working on the version that runs.
 */
import { describe, it, expect } from 'vitest'
import { confirmDatabase, isSchemaName, mustWait, stagedMarker, stagedState } from './databaseWait'

const now = new Date('2026-12-02T10:00:00Z')

describe('a staged update and its database', () => {
  it('a release that names a migration waits until the database has it', () => {
    const m = stagedMarker(null, '2.4.2', '171_project_secrets.sql', now)
    expect(m).toEqual({ version: '2.4.2', stagedAt: now.toISOString(), attempts: 0, schema: '171_project_secrets.sql', databaseReady: false })
    expect(mustWait(m)).toBe(true)
    expect(stagedState(m)).toEqual({ stage: 'waitingDatabase', version: '2.4.2', schema: '171_project_secrets.sql' })
  })

  it('a release that names none installs as before', () => {
    const m = stagedMarker(null, '2.4.2', undefined, now)
    expect(m).toEqual({ version: '2.4.2', stagedAt: now.toISOString(), attempts: 0 })
    expect(mustWait(m)).toBe(false)
    expect(stagedState(m)).toEqual({ stage: 'ready', version: '2.4.2' })
  })

  it('once the database has it, the update is ready; only for that exact migration', () => {
    const m = stagedMarker(null, '2.4.2', '171_project_secrets.sql', now)
    expect(confirmDatabase(m, '170_db_packages.sql')).toBeNull()
    expect(confirmDatabase(m, 'migrations/../x')).toBeNull()
    expect(confirmDatabase(null, '171_project_secrets.sql')).toBeNull()
    const ready = confirmDatabase(m, '171_project_secrets.sql')!
    expect(ready.databaseReady).toBe(true)
    expect(stagedState(ready)).toEqual({ stage: 'ready', version: '2.4.2' })
    expect(confirmDatabase(ready, '171_project_secrets.sql')).toBeNull() // nothing more to change
  })

  it('a re-download keeps the answer for the same version and migration; a newer release asks again', () => {
    const ready = confirmDatabase(stagedMarker(null, '2.4.2', '171_project_secrets.sql', now), '171_project_secrets.sql')!
    expect(stagedMarker(ready, '2.4.2', '171_project_secrets.sql', now).databaseReady).toBe(true)
    expect(stagedMarker(ready, '2.4.3', '171_project_secrets.sql', now).databaseReady).toBe(false)
    expect(stagedMarker(ready, '2.4.2', '172_next.sql', now).databaseReady).toBe(false)
  })

  it('a schema that is not a plain migration name is not trusted to name one', () => {
    expect(isSchemaName('171_project_secrets.sql')).toBe(true)
    for (const bad of ['', 'x.sql', '../171_a.sql', 'migrations/171_a.sql', 171]) expect(isSchemaName(bad)).toBe(false)
    expect(stagedMarker(null, '2.4.2', '../evil.sql', now)).toEqual({ version: '2.4.2', stagedAt: now.toISOString(), attempts: 0 })
  })
})
