/**
 * Dev accounts (2.5.0, Kevin, 12 Dec), the page's side: a list on the login
 * screen (and in the top bar) of the accounts used for testing on this
 * developer's machine; one click switches account. Stored by the main
 * process, encrypted (src/main/devAccounts.ts).
 *
 * Two guards, never one: this file offers nothing unless the build is a
 * development one (devAccountsEnabled: not a production build, and `npm run
 * dev` or `npm run dev:test`), and the main process registers no handler in
 * a packaged app. A packaged Wivo stores no password and no token.
 *
 * Switching saves the current session and sets the other one; it never signs
 * out, which would revoke the stored token on the server. A session that no
 * longer works (expired, revoked): the e-mail is filled and the password asked
 * once (then the authenticator code, as always); the sign-in that follows is
 * saved again. Every new token (a refresh) is saved too: an old refresh token
 * used again would end the session.
 *
 * Sign out (Kevin, 12 Dec): Supabase's sign-out, even "this device only",
 * tells the server, which ends the session, and the saved one with it; the
 * next click on the account asked for the password. In a development build
 * Sign out saves the session and drops it on this computer only
 * (devSignOut); "Forget on this computer" is what ends it on the server and
 * removes the account (forgetDevAccount).
 */
import { createClient, type AuthChangeEvent, type Session } from '@supabase/supabase-js'
import { supabase, apiUrl, anonKey } from './supabase'
import { supabaseOptions } from './supabaseOptions'

export interface DevAccountInfo {
  email: string
  name: string | null
  clinic: string | null
  projectUrl: string
  hasSession: boolean
  savedAt: string
}

export interface DevAccountSave {
  email: string
  projectUrl: string
  name?: string | null
  clinic?: string | null
  session?: { access_token: string; refresh_token: string } | null
}

/** A development build: never a production (packaged) one, whatever its mode. */
export function devAccountsEnabled(env: { DEV?: boolean; PROD?: boolean; MODE?: string }): boolean {
  return env.PROD !== true && (env.DEV === true || env.MODE === 'test')
}

const bridge = () =>
  (devAccountsEnabled(import.meta.env) && typeof window !== 'undefined' ? window.wivo?.devAccounts ?? null : null)

/** Dev accounts are on here: a development build with the bridge. */
export const devAccountsOn = (): boolean => bridge() !== null

export async function listDevAccounts(): Promise<DevAccountInfo[]> {
  const b = bridge()
  if (!b) return []
  try { return await b.list() } catch { return [] }
}

/** Save this session for its account (with its name and clinic when known). Whether it was saved. */
export async function saveDevSession(session: Session | null, extra: { name?: string | null; clinic?: string | null } = {}): Promise<boolean> {
  const b = bridge()
  const email = session?.user?.email
  if (!b || !session || !email) return false
  try {
    await b.save({
      email, projectUrl: apiUrl, ...extra,
      session: { access_token: session.access_token, refresh_token: session.refresh_token },
    })
    return true
  } catch { return false /* no encryption on this computer: nothing is kept */ }
}

const sameEmail = (a: string | null | undefined, b: string): boolean => !!a && a.toLowerCase() === b.toLowerCase()

/**
 * Sign out in a development build: the session saved for its account, then
 * dropped on this computer only, the server not told, so the account's next
 * click goes straight in. False outside a development build, or when the
 * session could not be saved: then sign out as usual.
 */
export async function devSignOut(): Promise<boolean> {
  if (!bridge()) return false
  const { data: { session } } = await supabase.auth.getSession()
  if (!session) return false
  // supabase-js has no public "forget here only": its own local removal, the one its sign-out ends with.
  const auth = supabase.auth as unknown as { _removeSession?: () => Promise<void> }
  if (typeof auth._removeSession !== 'function') return false
  if (!(await saveDevSession(session))) return false
  await auth._removeSession()
  return true
}

/** A saved session ended on the server by a client of its own (in memory only); the app's session untouched. */
async function endOnServer(stored: { access_token: string; refresh_token: string }): Promise<void> {
  const probe = createClient(apiUrl, anonKey(), {
    ...supabaseOptions(import.meta.env.MODE === 'test'),
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, storageKey: 'wivo.devForget' },
  })
  const { error } = await probe.auth.setSession(stored)
  if (!error) await probe.auth.signOut({ scope: 'local' })
}

/**
 * "Forget on this computer": the account's saved session ended on the server
 * and the account removed. The account signed in now: it is signed out too.
 */
export async function forgetDevAccount(a: Pick<DevAccountInfo, 'email' | 'projectUrl'>): Promise<void> {
  const b = bridge()
  if (!b) return
  const here = a.projectUrl === apiUrl
  const { data: { session: current } } = await supabase.auth.getSession()
  if (here && sameEmail(current?.user?.email, a.email)) {
    await b.forget(a.email, a.projectUrl).catch(() => undefined)
    await supabase.auth.signOut({ scope: 'local' }).catch(() => undefined)
    return
  }
  // Another project's session: this build may not talk to it (lib/testCopy); it is only removed.
  const stored = here ? await b.session(a.email, a.projectUrl).catch(() => null) : null
  if (stored) await endOnServer(stored).catch(() => undefined)
  await b.forget(a.email, a.projectUrl).catch(() => undefined)
}

/** The server's "this session is gone" (expired, revoked, signed out), not a network failure. */
const sessionGone = (e: unknown): boolean => [400, 401, 403, 404].includes((e as { status?: number } | null)?.status ?? 0)

export type SwitchResult = 'switched' | 'needsPassword' | 'otherProject'

/**
 * Switch to this account: the current session saved, the other one set.
 * Never signs out. 'needsPassword': its session is gone; 'otherProject':
 * this build talks to another Supabase project.
 */
export async function switchDevAccount(a: Pick<DevAccountInfo, 'email' | 'projectUrl'>): Promise<SwitchResult> {
  const b = bridge()
  if (!b) return 'needsPassword'
  if (a.projectUrl !== apiUrl) return 'otherProject'
  const { data: { session: current } } = await supabase.auth.getSession()
  if (sameEmail(current?.user?.email, a.email)) return 'switched'
  if (current) await saveDevSession(current)
  const stored = await b.session(a.email, a.projectUrl).catch(() => null)
  if (!stored) return 'needsPassword'
  const { error } = await supabase.auth.setSession(stored)
  if (error) {
    // Only a session the server says is gone is dropped; a network failure keeps it for the next try.
    if (sessionGone(error)) await b.save({ email: a.email, projectUrl: a.projectUrl, session: null }).catch(() => undefined)
    return 'needsPassword'
  }
  return 'switched'
}

const KEEP: readonly AuthChangeEvent[] = ['SIGNED_IN', 'TOKEN_REFRESHED', 'USER_UPDATED', 'MFA_CHALLENGE_VERIFIED']

/** Every new session of this build saved for its account. Once, at start; nothing outside a development build. */
export function keepDevSessions(): () => void {
  if (!bridge()) return () => undefined
  const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
    if (KEEP.includes(event)) void saveDevSession(session)
  })
  return () => subscription.unsubscribe()
}
