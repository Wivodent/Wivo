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
 * once; the sign-in that follows is saved again. Every new token (a refresh)
 * is saved too: an old refresh token used again would end the session.
 */
import type { AuthChangeEvent, Session } from '@supabase/supabase-js'
import { supabase, apiUrl } from './supabase'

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

/** Save this session for its account (with its name and clinic when known). */
export async function saveDevSession(session: Session | null, extra: { name?: string | null; clinic?: string | null } = {}): Promise<void> {
  const b = bridge()
  const email = session?.user?.email
  if (!b || !session || !email) return
  try {
    await b.save({
      email, projectUrl: apiUrl, ...extra,
      session: { access_token: session.access_token, refresh_token: session.refresh_token },
    })
  } catch { /* no encryption on this computer: nothing is kept */ }
}

export async function forgetDevAccount(a: Pick<DevAccountInfo, 'email' | 'projectUrl'>): Promise<void> {
  const b = bridge()
  if (b) await b.forget(a.email, a.projectUrl).catch(() => undefined)
}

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
  if (current?.user?.email?.toLowerCase() === a.email.toLowerCase()) return 'switched'
  if (current) await saveDevSession(current)
  const stored = await b.session(a.email, a.projectUrl).catch(() => null)
  if (!stored) return 'needsPassword'
  const { error } = await supabase.auth.setSession(stored)
  if (error) {
    await b.save({ email: a.email, projectUrl: a.projectUrl, session: null }).catch(() => undefined)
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
