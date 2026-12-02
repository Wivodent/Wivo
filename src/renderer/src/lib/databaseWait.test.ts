import { describe, it, expect, vi } from 'vitest'

vi.mock('./supabase', () => ({ supabase: { rpc: vi.fn() } }))

import { readinessFrom } from './databaseWait'

describe('whether a waiting desktop update may install', () => {
  it('the database has the migration: ready', () => {
    expect(readinessFrom({ data: true, error: null })).toBe('ready')
  })

  it('set up for database updates, migration not installed: it waits', () => {
    expect(readinessFrom({ data: false, error: null })).toBe('waiting')
  })

  it('not set up for database updates, or a database before sql/170: nothing waits, as before', () => {
    expect(readinessFrom({ data: null, error: null })).toBe('ready')
    expect(readinessFrom({ data: null, error: { code: 'PGRST202' } })).toBe('ready')
  })

  it('no answer (offline, the second factor missing): ask again later, never install on a guess', () => {
    expect(readinessFrom({ data: null, error: { code: 'PGRST301' } })).toBe('unknown')
    expect(readinessFrom({ data: null, error: {} })).toBe('unknown')
    expect(readinessFrom({ data: 'yes', error: null })).toBe('unknown')
  })
})
