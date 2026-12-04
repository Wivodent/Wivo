/**
 * The kiosk and idle-accept PIN's answers as the app reads them (sql/192,
 * sql/196): whose PIN it was, two colleagues with one PIN, and the refusals.
 */
import { describe, it, expect, vi } from 'vitest'

vi.mock('./supabase', () => ({ supabase: {}, apiUrl: 'http://x', anonKey: () => 'k' }))
vi.mock('./supabaseOptions', () => ({ supabaseOptions: () => ({}) }))
const { parseClinicPinCheck, parsePinCheck } = await import('./kioskPin')

describe('the PIN answers', () => {
  it('a colleague\'s PIN: whose it was', () => {
    expect(parseClinicPinCheck({ ok: true, person: 'u2', name: 'Mari' })).toEqual({ ok: true, person: 'u2', name: 'Mari' })
  })
  it('two colleagues with one PIN: only ids and names, nothing malformed', () => {
    expect(parseClinicPinCheck({ ok: false, reason: 'choose', people: [{ id: 'a', name: 'Mari' }, { name: 'x' }, null] }))
      .toEqual({ ok: false, reason: 'choose', people: [{ id: 'a', name: 'Mari' }] })
  })
  it('wrong, locked and unknown answers as sql/192 gives them', () => {
    expect(parseClinicPinCheck({ ok: false, reason: 'wrong', left: 3 })).toEqual({ ok: false, reason: 'wrong', left: 3 })
    expect(parseClinicPinCheck({ ok: false, reason: 'locked', until: 'T' })).toEqual({ ok: false, reason: 'locked', until: 'T' })
    expect(parseClinicPinCheck({ ok: false, reason: '??' })).toEqual({ ok: false, reason: 'failed' })
    expect(parsePinCheck({ ok: true })).toEqual({ ok: true })
  })
})
