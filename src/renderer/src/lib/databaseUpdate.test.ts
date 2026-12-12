import { describe, it, expect } from 'vitest'
import { pendingDatabaseUpdate, updateReasonText } from './databaseUpdate'
import type { UpdateStatus } from './updateStatus'

const entry = (version: string) => ({ version, package: `wivo-update-${version}.json`, sha256: 'a'.repeat(64), size: 1, manual_only: false, auto_after: '2026-11-01T00:00:00Z' })
const status = (over: Partial<UpdateStatus> = {}, versions = ['2.2.0', '2.3.0', '2.4.0'], withdrawn: string[] = []): UpdateStatus => ({
  channel: 'stable', installed: { version: '2.2.0', at: '2026-11-01T00:00:00Z' }, stale: false, last_check: null, installs: [], keys: [],
  list: { key_id: 'k', serial: 3, expires: '2026-11-20T00:00:00Z', checked_at: '2026-11-09T00:00:00Z',
    content: { versions: versions.map(entry), withdrawn: withdrawn.map(version => ({ version, reason: 'x' })) } },
  ...over,
})

describe('the database update an approver is offered', () => {
  it('the newest above the installed version', () => {
    expect(pendingDatabaseUpdate(status())?.version).toBe('2.4.0')
  })

  it('not a withdrawn one', () => {
    expect(pendingDatabaseUpdate(status({}, ['2.3.0', '2.4.0'], ['2.4.0']))?.version).toBe('2.3.0')
  })

  it('none when nothing is newer, the list is stale, or nothing is installed yet', () => {
    expect(pendingDatabaseUpdate(status({}, ['2.1.0', '2.2.0']))).toBeNull()
    expect(pendingDatabaseUpdate(status({ stale: true }))).toBeNull()
    expect(pendingDatabaseUpdate(status({ installed: null }))).toBeNull()
    expect(pendingDatabaseUpdate(null)).toBeNull()
  })
})

describe('what wivo-update answered, in words', () => {
  it('a failed migration keeps its code for support; an unknown reason is shown as it is', () => {
    expect(updateReasonText('migrations/905_bad.sql 42P01')).toContain('migrations/905_bad.sql 42P01')
    expect(updateReasonText('something_new')).toContain('something_new')
  })

  it('a known reason is a sentence, not a code', () => {
    for (const r of ['not_fresh', 'not_approver', 'not_newer', 'withdrawn', 'list_bad_signature', 'functions_not_yet']) {
      expect(updateReasonText(r)).not.toContain(r)
    }
  })
})

describe('setting up database updates on a database built before them (adopt)', () => {
  it('offered to the owner only, and only while the project is not set up', async () => {
    const { offersSetup } = await import('./databaseUpdate')
    expect(offersSetup({ owner: true, instance: false }, true)).toBe(true)
    expect(offersSetup({ owner: true, instance: true }, true)).toBe(false)
    expect(offersSetup({ owner: false, instance: false }, true)).toBe(false)
    expect(offersSetup(null, true)).toBe(false)
  })

  it('hidden while the clinic\'s own wivo-update cannot do it (2.5.0 on Dentiks)', async () => {
    const { offersSetup, supportsSetup } = await import('./databaseUpdate')
    expect(offersSetup({ owner: true, instance: false }, false)).toBe(false)
    // An older function answers the capabilities question with bad_request: no answer, no button.
    expect(supportsSetup(null)).toBe(false)
    expect(supportsSetup({ ok: false, error: 'bad_request' })).toBe(false)
    expect(supportsSetup({ ok: true, actions: ['check', 'install'] })).toBe(false)
    expect(supportsSetup({ ok: true, actions: 'adopt' })).toBe(false)
    expect(supportsSetup({ ok: true, actions: ['check', 'install', 'adopt'] })).toBe(true)
  })

  it('its refusals are sentences that name no database command', () => {
    for (const r of ['not_owner', 'already_set_up', 'checks_found_rows']) {
      const text = updateReasonText(r)
      expect(text).not.toContain(r)
      expect(text).not.toMatch(/sql|migration/i)
    }
  })
})
