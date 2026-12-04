/**
 * The PIN that leaves kiosk mode ("Hand the tablet to the patient",
 * treatment plan feedback A1, sql/192), and since sql/196 any colleague's who
 * may write plans, and the PIN that reopens an idle Accept screen (T9). Each
 * person sets their own 4-digit PIN
 * in Settings -> Security; only a salted hash is kept, and five wrong PINs
 * lock it for 5 minutes. The fallback is the account password, checked with a
 * throwaway client that keeps nothing: the app's own session (with its second
 * factor) is never replaced.
 */
import { createClient } from '@supabase/supabase-js'
import { supabase, apiUrl, anonKey } from './supabase'
import { supabaseOptions } from './supabaseOptions'

export const PIN_RE = /^[0-9]{4}$/

/** A missing function (the database is older than sql/192). */
function missing(e: { code?: string; message?: string } | null): boolean {
  return !!e && (e.code === 'PGRST202' || e.code === '42883' || /could not find the function/i.test(e.message ?? ''))
}

/** Whether the signed-in person has a PIN; null when this database has no PINs yet. */
export async function myPinSet(): Promise<boolean | null> {
  const { data, error } = await supabase.rpc('my_pin_set')
  if (missing(error)) return null
  if (error) throw error
  return data === true
}

export type PinSetError = 'format' | 'mfa' | 'missing' | 'failed'

/** Sets (or, with null, clears) the signed-in person's PIN. */
export async function setMyPin(pin: string | null): Promise<{ ok: true } | { ok: false; error: PinSetError }> {
  if (pin !== null && !PIN_RE.test(pin)) return { ok: false, error: 'format' }
  const { error } = await supabase.rpc('set_my_pin', { p_pin: pin })
  if (!error) return { ok: true }
  if (missing(error)) return { ok: false, error: 'missing' }
  if (error.hint === 'mfa_required') return { ok: false, error: 'mfa' }
  if (error.hint === 'pin_format') return { ok: false, error: 'format' }
  return { ok: false, error: 'failed' }
}

export type PinCheck =
  | { ok: true }
  | { ok: false; reason: 'wrong'; left: number }
  | { ok: false; reason: 'locked'; until: string }
  | { ok: false; reason: 'no_pin' | 'missing' | 'failed' }

/** Whether this is the signed-in person's PIN (the database counts the tries). */
export async function checkMyPin(pin: string): Promise<PinCheck> {
  const { data, error } = await supabase.rpc('check_my_pin', { p_pin: pin })
  if (missing(error)) return { ok: false, reason: 'missing' }
  if (error || !data || typeof data !== 'object') return { ok: false, reason: 'failed' }
  return parsePinCheck(data as Record<string, unknown>)
}

export function parsePinCheck(d: Record<string, unknown>): PinCheck {
  if (d.ok === true) return { ok: true }
  if (d.reason === 'wrong') return { ok: false, reason: 'wrong', left: Number(d.left ?? 0) }
  if (d.reason === 'locked') return { ok: false, reason: 'locked', until: String(d.until ?? '') }
  if (d.reason === 'no_pin') return { ok: false, reason: 'no_pin' }
  return { ok: false, reason: 'failed' }
}

export type ClinicPinCheck =
  | { ok: true; person: string | null; name: string | null }
  | { ok: false; reason: 'choose'; people: { id: string; name: string }[] }
  | Exclude<PinCheck, { ok: true }>

/** Why a PIN is asked: leaving kiosk mode, or the Accept screen after it was idle (T9). */
export type UnlockWhy = 'kiosk' | 'accept'

/**
 * Whose PIN this is, among the clinic's members who may write plans
 * (sql/196, docs/OPEN-QUESTIONS.md 41): the database audits each unlock with
 * that person's name and counts wrong tries for this session. Two colleagues
 * with the same PIN answer 'choose' with their names; ask again with
 * `person`. On a database before sql/196, only the signed-in person's PIN
 * (sql/192).
 */
export async function checkClinicPin(pin: string, planId: string | null, why: UnlockWhy, person: string | null = null): Promise<ClinicPinCheck> {
  const { data, error } = await supabase.rpc('check_clinic_pin', { p_pin: pin, p_plan: planId, p_why: why, p_person: person })
  if (missing(error)) {
    const own = await checkMyPin(pin)
    return own.ok ? { ok: true, person: null, name: null } : own
  }
  if (error || !data || typeof data !== 'object') return { ok: false, reason: 'failed' }
  return parseClinicPinCheck(data as Record<string, unknown>)
}

export function parseClinicPinCheck(d: Record<string, unknown>): ClinicPinCheck {
  if (d.ok === true) return { ok: true, person: typeof d.person === 'string' ? d.person : null, name: typeof d.name === 'string' ? d.name : null }
  if (d.reason === 'choose' && Array.isArray(d.people)) {
    return {
      ok: false, reason: 'choose',
      people: (d.people as unknown[]).flatMap(x => {
        const r = x as { id?: unknown; name?: unknown }
        return typeof r?.id === 'string' ? [{ id: r.id, name: typeof r.name === 'string' ? r.name : '?' }] : []
      }),
    }
  }
  const own = parsePinCheck(d)
  return own.ok ? { ok: false, reason: 'failed' } : own
}

/** The password fallback's audit entry (sql/196); nothing on an older database. */
export async function logPasswordUnlock(planId: string | null, why: UnlockWhy): Promise<void> {
  await supabase.rpc('log_password_unlock', { p_plan: planId, p_why: why }).then(() => undefined, () => undefined)
}

/**
 * The fallback: whether `password` is the signed-in person's account password.
 * A separate client signs in with it, in memory only, and signs that session
 * out again at once; the app's session is untouched.
 */
export async function checkMyPassword(password: string): Promise<boolean> {
  const { data } = await supabase.auth.getUser()
  const email = data.user?.email
  if (!email || !password) return false
  const base = supabaseOptions(import.meta.env.MODE === 'test')
  const probe = createClient(apiUrl, anonKey(), {
    ...base,
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, storageKey: 'wivo.kioskProbe' },
  })
  const { error } = await probe.auth.signInWithPassword({ email, password })
  if (error) return false
  await probe.auth.signOut({ scope: 'local' }).catch(() => undefined)
  return true
}
