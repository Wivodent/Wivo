/**
 * The page's guard for dev accounts (lib/devAccounts): a development build
 * only (`npm run dev`, `npm run dev:test`), never a production one; the main
 * process has its own (main/devAccounts.test.ts). And the accounts signed in
 * on this device, for every build: e-mail and name only, at most 5.
 */
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { devAccountsEnabled } from './devAccounts'
import { forgetAccount, rememberAccount, rememberedAccounts, REMEMBERED_KEY } from './rememberedAccounts'

describe('dev accounts: the page\'s guard', () => {
  it('a production (packaged) build: never, whatever its mode', () => {
    expect(devAccountsEnabled({ PROD: true, DEV: false, MODE: 'production' })).toBe(false)
    expect(devAccountsEnabled({ PROD: true, DEV: false, MODE: 'test' })).toBe(false)
    expect(devAccountsEnabled({ PROD: false, DEV: false, MODE: 'production' })).toBe(false)
  })

  it('npm run dev and npm run dev:test: yes', () => {
    expect(devAccountsEnabled({ PROD: false, DEV: true, MODE: 'development' })).toBe(true)
    expect(devAccountsEnabled({ PROD: false, DEV: true, MODE: 'test' })).toBe(true)
  })

  it('every way in asks the guard; switching and Sign out never tell the server (only "Forget on this computer" does)', () => {
    const lib = readFileSync(join(__dirname, 'devAccounts.ts'), 'utf8').replace(/\r\n/g, '\n')
    expect(lib).toContain("devAccountsEnabled(import.meta.env) && typeof window !== 'undefined' ? window.wivo?.devAccounts ?? null : null")
    const body = (name: string) => lib.slice(lib.indexOf(`export async function ${name}`), lib.indexOf('\n}\n', lib.indexOf(`export async function ${name}`)))
    expect(body('switchDevAccount')).not.toMatch(/signOut\(/)
    expect(body('devSignOut')).not.toMatch(/signOut\(/)
    expect(lib.match(/signOut\(/g)).toHaveLength(2)
    expect(body('forgetDevAccount')).toContain("supabase.auth.signOut({ scope: 'local' })")
    // The app's Sign out: the development build's first, the usual one otherwise.
    const auth = readFileSync(join(__dirname, '..', 'context', 'AuthContext.tsx'), 'utf8')
    expect(auth).toContain('if (!(await devSignOut())) await doSignOut()')
    const lists = readFileSync(join(__dirname, '..', 'components', 'Auth', 'AccountLists.tsx'), 'utf8')
    expect(lists.match(/devAccountsOn\(\)/g)?.length).toBeGreaterThanOrEqual(2)
  })
})

describe('accounts signed in on this device (every build)', () => {
  const mem = () => {
    const m = new Map<string, string>()
    return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v) }, raw: () => m.get(REMEMBERED_KEY) ?? '' }
  }

  it('newest first, at most 5, one entry per e-mail', () => {
    const s = mem()
    for (const n of ['a', 'b', 'c', 'd', 'e', 'f']) rememberAccount({ email: `${n}@lab.ee`, name: n.toUpperCase() }, s)
    rememberAccount({ email: 'D@LAB.EE', name: 'Dee' }, s)
    expect(rememberedAccounts(s)).toEqual([
      { email: 'D@LAB.EE', name: 'Dee' }, { email: 'f@lab.ee', name: 'F' }, { email: 'e@lab.ee', name: 'E' },
      { email: 'c@lab.ee', name: 'C' }, { email: 'b@lab.ee', name: 'B' },
    ])
  })

  it('only the e-mail and the name: nothing secret is kept', () => {
    const s = mem()
    rememberAccount({ email: 'a@lab.ee', name: 'A', password: 'hunter2', access_token: 'tok' } as never, s)
    expect(s.raw()).toBe('[{"email":"a@lab.ee","name":"A"}]')
  })

  it('"x" forgets one', () => {
    const s = mem()
    rememberAccount({ email: 'a@lab.ee', name: 'A' }, s)
    rememberAccount({ email: 'b@lab.ee', name: null }, s)
    forgetAccount('A@lab.ee', s)
    expect(rememberedAccounts(s)).toEqual([{ email: 'b@lab.ee', name: null }])
  })
})
