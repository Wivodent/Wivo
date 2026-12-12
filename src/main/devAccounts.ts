/**
 * Dev accounts (2.5.0, Kevin, 12 Dec): on a developer's machine, the
 * accounts used for testing, each with its sign-in, so one click on the
 * login screen switches account. NEVER in an installed Wivo: a lab's
 * computers are shared, and a stored sign-in there is anyone's.
 *
 * - Only when the app is not packaged (`npm run dev`, `npm run dev:test`):
 *   registerDevAccounts registers nothing in a packaged build, and every
 *   handler refuses again on its own (devAccountsAllowed), in case one is
 *   ever registered by mistake. The renderer has its own guard
 *   (lib/devAccounts devAccountsEnabled).
 * - The file (userData, dev-accounts.bin; test mode has its own userData)
 *   is encrypted as a whole with Electron's safeStorage (the operating
 *   system's key store). Without encryption nothing is written.
 * - Each account: e-mail, name, clinic, the Supabase project's URL and its
 *   session (access and refresh token). The list given to the page carries
 *   no token; a session is given only for one account, when switching to it.
 *
 * Pure apart from what is passed in (deps): tested in devAccounts.test.ts.
 */

export interface DevSession { access_token: string; refresh_token: string }

export interface DevAccount {
  email: string
  name: string | null
  clinic: string | null
  projectUrl: string
  session: DevSession | null
  savedAt: string
}

/** What the page sees of an account: never its tokens. */
export interface DevAccountInfo {
  email: string
  name: string | null
  clinic: string | null
  projectUrl: string
  hasSession: boolean
  savedAt: string
}

export interface DevAccountsDeps {
  isPackaged: boolean
  crypto: {
    available: () => boolean
    encrypt: (plain: string) => Buffer
    decrypt: (data: Buffer) => string
  }
  file: {
    read: () => Buffer | null
    write: (data: Buffer) => void
  }
  now?: () => string
}

/** Dev accounts exist only where the app is not packaged. */
export const devAccountsAllowed = (isPackaged: boolean): boolean => isPackaged === false

const NOT_ALLOWED = 'Dev accounts are for development builds only'

const str = (v: unknown, max: number): string | null =>
  typeof v === 'string' && v.trim() !== '' && v.length <= max ? v.trim() : null
const sameAccount = (a: { email: string; projectUrl: string }, email: string, projectUrl: string): boolean =>
  a.email.toLowerCase() === email.toLowerCase() && a.projectUrl === projectUrl

export function devAccountsStore(deps: DevAccountsDeps) {
  const guard = () => { if (!devAccountsAllowed(deps.isPackaged)) throw new Error(NOT_ALLOWED) }
  const load = (): DevAccount[] => {
    const data = deps.file.read()
    if (!data || data.length === 0 || !deps.crypto.available()) return []
    try {
      const parsed = JSON.parse(deps.crypto.decrypt(data)) as unknown
      return Array.isArray(parsed) ? (parsed as DevAccount[]) : []
    } catch {
      // Another machine's or user's key: start again rather than fail.
      return []
    }
  }
  const store = (list: DevAccount[]) => {
    if (!deps.crypto.available()) throw new Error('Encryption is not available on this computer: nothing is stored')
    deps.file.write(deps.crypto.encrypt(JSON.stringify(list)))
  }
  return {
    list(): DevAccountInfo[] {
      guard()
      return load().map(a => ({
        email: a.email, name: a.name, clinic: a.clinic, projectUrl: a.projectUrl, hasSession: !!a.session, savedAt: a.savedAt,
      }))
    },
    session(email: unknown, projectUrl: unknown): DevSession | null {
      guard()
      const e = str(email, 320), u = str(projectUrl, 500)
      if (!e || !u) return null
      return load().find(a => sameAccount(a, e, u))?.session ?? null
    },
    /** Add or update one account. A name or clinic not given keeps the one stored; a session not given keeps the one stored. */
    save(input: unknown): void {
      guard()
      const i = (input ?? {}) as Record<string, unknown>
      const email = str(i.email, 320), projectUrl = str(i.projectUrl, 500)
      if (!email || !projectUrl) throw new Error('An account needs an e-mail and a project')
      const s = i.session as Record<string, unknown> | null | undefined
      const session = s && str(s.access_token, 20_000) && str(s.refresh_token, 2_000)
        ? { access_token: String(s.access_token), refresh_token: String(s.refresh_token) } : undefined
      const list = load()
      const old = list.find(a => sameAccount(a, email, projectUrl))
      const next: DevAccount = {
        email,
        projectUrl,
        name: str(i.name, 200) ?? old?.name ?? null,
        clinic: str(i.clinic, 200) ?? old?.clinic ?? null,
        session: session ?? (i.session === null ? null : old?.session ?? null),
        savedAt: (deps.now ?? (() => new Date().toISOString()))(),
      }
      store([...list.filter(a => a !== old), next])
    },
    forget(email: unknown, projectUrl: unknown): void {
      guard()
      const e = str(email, 320), u = str(projectUrl, 500)
      if (!e || !u) return
      store(load().filter(a => !sameAccount(a, e, u)))
    },
  }
}

/** The IPC channels. */
export const DEV_ACCOUNT_CHANNELS = ['wivo:dev-accounts-list', 'wivo:dev-accounts-session', 'wivo:dev-accounts-save', 'wivo:dev-accounts-forget'] as const

/**
 * Registers the handlers, only where dev accounts are allowed. Returns
 * whether it did: false in a packaged build, where the page asking gets "no
 * handler" from Electron.
 */
export function registerDevAccounts(
  ipc: { handle: (channel: string, fn: (e: unknown, ...args: unknown[]) => unknown) => void },
  deps: DevAccountsDeps,
): boolean {
  if (!devAccountsAllowed(deps.isPackaged)) return false
  const s = devAccountsStore(deps)
  ipc.handle('wivo:dev-accounts-list', () => s.list())
  ipc.handle('wivo:dev-accounts-session', (_e, email, url) => s.session(email, url))
  ipc.handle('wivo:dev-accounts-save', (_e, account) => s.save(account))
  ipc.handle('wivo:dev-accounts-forget', (_e, email, url) => s.forget(email, url))
  return true
}
