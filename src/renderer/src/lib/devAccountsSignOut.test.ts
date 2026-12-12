/**
 * Dev accounts and signing out (Kevin, 12 Dec): Supabase's sign-out, even
 * "this device only", ends the session on the server, and the saved one with
 * it, so the next click asked for the password. In a development build Sign
 * out saves the session and drops it here only; a click on the account goes
 * straight back in. "Forget on this computer" ends it on the server and
 * removes it. A packaged build (no bridge) signs out as before.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const URL = 'https://test.supabase.co'
const h = vi.hoisted(() => ({
  current: null as null | { user: { email: string }; access_token: string; refresh_token: string },
  auth: {} as Record<string, ReturnType<typeof vi.fn>>,
  probe: { setSession: vi.fn(), signOut: vi.fn() },
}))
vi.mock('./supabase', () => ({
  apiUrl: 'https://test.supabase.co',
  anonKey: () => 'anon',
  supabase: { auth: new Proxy({}, { get: (_t, k: string) => h.auth[k] }) },
}))
vi.mock('./supabaseOptions', () => ({ supabaseOptions: () => ({}) }))
vi.mock('@supabase/supabase-js', () => ({ createClient: () => ({ auth: h.probe }) }))

const { devSignOut, switchDevAccount, forgetDevAccount } = await import('./devAccounts')

/** The main process's encrypted file, in memory. */
function fakeBridge() {
  const saved = new Map<string, { access_token: string; refresh_token: string } | null>()
  return {
    saved,
    api: {
      list: vi.fn(async () => []),
      session: vi.fn(async (email: string) => saved.get(email) ?? null),
      save: vi.fn(async (a: { email: string; session?: { access_token: string; refresh_token: string } | null }) => {
        if (a.session !== undefined) saved.set(a.email, a.session)
      }),
      forget: vi.fn(async (email: string) => { saved.delete(email) }),
    },
  }
}

let bridge: ReturnType<typeof fakeBridge>
beforeEach(() => {
  bridge = fakeBridge()
  vi.stubGlobal('window', { wivo: { devAccounts: bridge.api } })
  h.current = { user: { email: 'kevin@lab.ee' }, access_token: 'a1', refresh_token: 'r1' }
  h.auth = {
    getSession: vi.fn(async () => ({ data: { session: h.current } })),
    setSession: vi.fn(async (s: { access_token: string }) => {
      h.current = { user: { email: s.access_token.startsWith('mari') ? 'mari@lab.ee' : 'kevin@lab.ee' }, access_token: s.access_token, refresh_token: 'x' }
      return { error: null }
    }),
    signOut: vi.fn(async () => ({ error: null })),
    _removeSession: vi.fn(async () => { h.current = null }),
  }
  h.probe.setSession.mockReset().mockResolvedValue({ error: null })
  h.probe.signOut.mockReset().mockResolvedValue({ error: null })
})
afterEach(() => vi.unstubAllGlobals())

describe('Sign out in a development build', () => {
  it('saves the session and drops it here only: the server is never told', async () => {
    expect(await devSignOut()).toBe(true)
    expect(bridge.saved.get('kevin@lab.ee')).toEqual({ access_token: 'a1', refresh_token: 'r1' })
    expect(h.auth._removeSession).toHaveBeenCalledOnce()
    expect(h.auth.signOut).not.toHaveBeenCalled()
    expect(h.probe.signOut).not.toHaveBeenCalled()
  })

  it('then a click on the account goes straight in with the saved session: no password', async () => {
    await devSignOut()
    expect(await switchDevAccount({ email: 'kevin@lab.ee', projectUrl: URL })).toBe('switched')
    expect(h.auth.setSession).toHaveBeenCalledWith({ access_token: 'a1', refresh_token: 'r1' })
  })

  it('nothing could be saved (no encryption): the usual sign-out', async () => {
    bridge.api.save.mockRejectedValueOnce(new Error('no encryption'))
    expect(await devSignOut()).toBe(false)
    expect(h.auth._removeSession).not.toHaveBeenCalled()
  })

  it('a packaged build (no bridge): the usual sign-out, nothing kept', async () => {
    vi.stubGlobal('window', {})
    expect(await devSignOut()).toBe(false)
    expect(h.auth._removeSession).not.toHaveBeenCalled()
  })
})

describe('switching to a dev account', () => {
  it('saves the current session and sets the other one, never signing out', async () => {
    bridge.saved.set('mari@lab.ee', { access_token: 'mari-a', refresh_token: 'mari-r' })
    expect(await switchDevAccount({ email: 'mari@lab.ee', projectUrl: URL })).toBe('switched')
    expect(bridge.saved.get('kevin@lab.ee')).toEqual({ access_token: 'a1', refresh_token: 'r1' })
    expect(h.auth.signOut).not.toHaveBeenCalled()
  })

  it('a session the server says is gone: the password (then the code, as always), and the dead one dropped', async () => {
    bridge.saved.set('mari@lab.ee', { access_token: 'mari-a', refresh_token: 'mari-r' })
    h.auth.setSession.mockResolvedValueOnce({ error: { status: 400, message: 'Invalid Refresh Token' } })
    expect(await switchDevAccount({ email: 'mari@lab.ee', projectUrl: URL })).toBe('needsPassword')
    expect(bridge.saved.get('mari@lab.ee')).toBeNull()
  })

  it('a network failure keeps the saved session for the next try', async () => {
    bridge.saved.set('mari@lab.ee', { access_token: 'mari-a', refresh_token: 'mari-r' })
    h.auth.setSession.mockResolvedValueOnce({ error: { status: 0, message: 'Failed to fetch' } })
    expect(await switchDevAccount({ email: 'mari@lab.ee', projectUrl: URL })).toBe('needsPassword')
    expect(bridge.saved.get('mari@lab.ee')).toEqual({ access_token: 'mari-a', refresh_token: 'mari-r' })
  })
})

describe('"Forget on this computer"', () => {
  it('another account: its saved session ended on the server by a client of its own, then removed; mine untouched', async () => {
    bridge.saved.set('mari@lab.ee', { access_token: 'mari-a', refresh_token: 'mari-r' })
    await forgetDevAccount({ email: 'mari@lab.ee', projectUrl: URL })
    expect(h.probe.setSession).toHaveBeenCalledWith({ access_token: 'mari-a', refresh_token: 'mari-r' })
    expect(h.probe.signOut).toHaveBeenCalledWith({ scope: 'local' })
    expect(bridge.saved.has('mari@lab.ee')).toBe(false)
    expect(h.auth.signOut).not.toHaveBeenCalled()
  })

  it('the account signed in now: removed, and signed out for real', async () => {
    bridge.saved.set('kevin@lab.ee', { access_token: 'a1', refresh_token: 'r1' })
    await forgetDevAccount({ email: 'kevin@lab.ee', projectUrl: URL })
    expect(bridge.saved.has('kevin@lab.ee')).toBe(false)
    expect(h.auth.signOut).toHaveBeenCalledWith({ scope: 'local' })
  })

  it('another project\'s account: only removed (this build never talks to it)', async () => {
    bridge.saved.set('kevin@lab.ee', { access_token: 'a1', refresh_token: 'r1' })
    await forgetDevAccount({ email: 'kevin@lab.ee', projectUrl: 'https://other.supabase.co' })
    expect(h.probe.setSession).not.toHaveBeenCalled()
    expect(bridge.api.forget).toHaveBeenCalledWith('kevin@lab.ee', 'https://other.supabase.co')
  })
})
