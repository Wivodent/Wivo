/**
 * Dev accounts (main/devAccounts.ts): a development build only, encrypted at
 * rest, no token handed to the page except one account's on a switch. A
 * packaged build must never reach them (Kevin, 12 Dec: shared lab computers).
 */
import { describe, expect, it, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { devAccountsAllowed, devAccountsStore, registerDevAccounts, DEV_ACCOUNT_CHANNELS, type DevAccountsDeps } from './devAccounts'

// A stand-in for safeStorage: reversible, and never the plain text.
const fakeCrypto = (available = true) => ({
  available: () => available,
  encrypt: (plain: string) => Buffer.from(Buffer.from(plain, 'utf8').toString('base64').split('').reverse().join(''), 'utf8'),
  decrypt: (data: Buffer) => Buffer.from(data.toString('utf8').split('').reverse().join(''), 'base64').toString('utf8'),
})

const deps = (o: Partial<DevAccountsDeps> = {}) => {
  let disk: Buffer | null = null
  const d: DevAccountsDeps = {
    isPackaged: false,
    crypto: fakeCrypto(),
    file: { read: () => disk, write: b => { disk = b } },
    now: () => '2026-12-12T10:00:00Z',
    ...o,
  }
  return { d, disk: () => disk }
}

const TOKENS = { access_token: 'eyJ-access-secret', refresh_token: 'refresh-secret' }

describe('a packaged Wivo never reaches dev accounts', () => {
  it('registers no handler at all', () => {
    const handle = vi.fn()
    expect(registerDevAccounts({ handle }, deps({ isPackaged: true }).d)).toBe(false)
    expect(handle).not.toHaveBeenCalled()
    expect(devAccountsAllowed(true)).toBe(false)
  })

  it('and every call refuses on its own, should one ever be registered', () => {
    const s = devAccountsStore(deps({ isPackaged: true }).d)
    expect(() => s.list()).toThrow(/development builds only/)
    expect(() => s.session('a@b.c', 'https://x.supabase.co')).toThrow(/development builds only/)
    expect(() => s.save({ email: 'a@b.c', projectUrl: 'https://x.supabase.co', session: TOKENS })).toThrow(/development builds only/)
    expect(() => s.forget('a@b.c', 'https://x.supabase.co')).toThrow(/development builds only/)
  })

  it('the main process passes whether the app is packaged, and writes nowhere but userData', () => {
    const main = readFileSync(join(__dirname, 'index.ts'), 'utf8')
    expect(main).toMatch(/registerDevAccounts\(ipcMain, \{\s*isPackaged: app\.isPackaged,/)
    expect(main).toContain("join(app.getPath('userData'), 'dev-accounts.bin')")
    expect(main).toContain('safeStorage.encryptString(plain)')
  })
})

describe('a development build', () => {
  it('registers its four channels', () => {
    const handle = vi.fn()
    expect(registerDevAccounts({ handle }, deps().d)).toBe(true)
    expect(handle.mock.calls.map(c => c[0])).toEqual([...DEV_ACCOUNT_CHANNELS])
  })

  it('saves, lists without tokens, gives one account\'s session, forgets', () => {
    const { d } = deps()
    const s = devAccountsStore(d)
    s.save({ email: 'tehnik@lab.ee', projectUrl: 'https://test.supabase.co', name: 'Tehnik', clinic: 'Labor', session: TOKENS })
    s.save({ email: 'owner@lab.ee', projectUrl: 'https://test.supabase.co', session: TOKENS })
    const list = s.list()
    expect(list).toEqual([
      { email: 'tehnik@lab.ee', name: 'Tehnik', clinic: 'Labor', projectUrl: 'https://test.supabase.co', hasSession: true, savedAt: '2026-12-12T10:00:00Z' },
      { email: 'owner@lab.ee', name: null, clinic: null, projectUrl: 'https://test.supabase.co', hasSession: true, savedAt: '2026-12-12T10:00:00Z' },
    ])
    expect(JSON.stringify(list)).not.toContain('secret')
    expect(s.session('TEHNIK@lab.ee', 'https://test.supabase.co')).toEqual(TOKENS)
    expect(s.session('tehnik@lab.ee', 'https://other.supabase.co')).toBeNull()
    // A new token keeps the name and clinic; a session cleared (no longer works) keeps the account.
    s.save({ email: 'tehnik@lab.ee', projectUrl: 'https://test.supabase.co', session: { access_token: 'a2', refresh_token: 'r2' } })
    expect(s.list()[1]).toMatchObject({ email: 'tehnik@lab.ee', name: 'Tehnik', clinic: 'Labor' })
    s.save({ email: 'tehnik@lab.ee', projectUrl: 'https://test.supabase.co', session: null })
    expect(s.session('tehnik@lab.ee', 'https://test.supabase.co')).toBeNull()
    s.forget('owner@lab.ee', 'https://test.supabase.co')
    expect(s.list().map(a => a.email)).toEqual(['tehnik@lab.ee'])
  })

  it('the file is encrypted: neither the e-mail nor a token is in it', () => {
    const { d, disk } = deps()
    devAccountsStore(d).save({ email: 'tehnik@lab.ee', projectUrl: 'https://test.supabase.co', session: TOKENS })
    const raw = disk()!.toString('utf8')
    expect(raw).not.toContain('tehnik@lab.ee')
    expect(raw).not.toContain('secret')
  })

  it('without encryption on the computer nothing is written', () => {
    const { d, disk } = deps({ crypto: fakeCrypto(false) })
    expect(() => devAccountsStore(d).save({ email: 'a@b.c', projectUrl: 'https://x.supabase.co', session: TOKENS })).toThrow(/Encryption/)
    expect(disk()).toBeNull()
  })

  it('a file it cannot read (another key) is an empty list, not an error', () => {
    const s = devAccountsStore({ ...deps().d, file: { read: () => Buffer.from('not ours'), write: () => undefined } })
    expect(s.list()).toEqual([])
  })
})
