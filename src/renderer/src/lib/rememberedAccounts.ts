/**
 * Accounts signed in on this device (2.5.0, Kevin, 12 Dec), for every build:
 * the login screen lists them; a click fills the e-mail and the password is
 * typed. Only the e-mail and the name, at most 5, newest first: nothing
 * secret, no password and no token (a lab's computers are shared). "x"
 * forgets one.
 *
 * Pure over a storage (localStorage in the app): tested in
 * rememberedAccounts.test.ts.
 */

export interface RememberedAccount { email: string; name: string | null }

type Store = Pick<Storage, 'getItem' | 'setItem'>

export const REMEMBERED_KEY = 'wivo.rememberedAccounts'
export const REMEMBERED_MAX = 5

const store = (): Store | null => { try { return globalThis.localStorage ?? null } catch { return null } }

export function rememberedAccounts(s: Store | null = store()): RememberedAccount[] {
  try {
    const raw = JSON.parse(s?.getItem(REMEMBERED_KEY) ?? '[]') as unknown
    if (!Array.isArray(raw)) return []
    // Only the two fields, whatever else may have been written there.
    return raw.flatMap(x => {
      const email = typeof x?.email === 'string' ? x.email.trim() : ''
      if (!email) return []
      return [{ email, name: typeof x?.name === 'string' && x.name.trim() ? x.name.trim() : null }]
    }).slice(0, REMEMBERED_MAX)
  } catch { return [] }
}

const save = (list: RememberedAccount[], s: Store | null) => {
  try { s?.setItem(REMEMBERED_KEY, JSON.stringify(list.slice(0, REMEMBERED_MAX))) } catch { /* private mode: nothing kept */ }
}

/** Put this account first (signed in just now). */
export function rememberAccount(a: { email?: string | null; name?: string | null }, s: Store | null = store()): void {
  const email = a.email?.trim()
  if (!email) return
  const name = a.name?.trim() ? a.name.trim().slice(0, 120) : null
  save([{ email: email.slice(0, 320), name }, ...rememberedAccounts(s).filter(x => x.email.toLowerCase() !== email.toLowerCase())], s)
}

export function forgetAccount(email: string, s: Store | null = store()): void {
  save(rememberedAccounts(s).filter(x => x.email.toLowerCase() !== email.trim().toLowerCase()), s)
}
