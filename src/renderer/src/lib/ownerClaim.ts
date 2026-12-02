/**
 * "Create the owner account" (docs/PLAN-SELF-SERVE-ONBOARDING.md 6.5): the
 * first owner of a clinic that provisioning set up with no owner.
 *
 * When it is asked: "Connect Wivo to your clinic" marks the licence's
 * organisation (lib/connectClinic afterConnect) before the app reloads. The
 * next sign-in screen asks the clinic's own `wivo-update` whether that
 * organisation can still be claimed; only then is the screen shown instead of
 * the sign-in. Once the answer is that it is owned (or has nothing to claim),
 * the mark goes and the question is never asked again on this computer.
 *
 * Everything here is pure, with the call to `wivo-update` passed in, so the
 * tests need no network (components/Auth/OwnerClaim wires in the client).
 * The rules of a code, an address and a password are
 * shared/onboarding/claimCode.ts's, the same as the function's.
 */
import type { MessageKey } from '@shared/i18n'
import { isUuid, normaliseClaimCode, ownerEmail, ownerPasswordOk } from '@shared/onboarding/claimCode'
import { t } from '@/lib/i18n'

const PENDING_KEY = 'wivo.ownerClaimOrg'

/** Browser storage that may be missing or refuse (a private window, a test). */
type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>
const store = (): Store | null => {
  try { return typeof localStorage === 'undefined' ? null : localStorage } catch { return null }
}

/** After connecting with a licence that names an organisation: ask about its owner at the next sign-in screen. */
export function markClaimPending(org: string | null, s: Store | null = store()): boolean {
  if (!isUuid(org)) return false
  try { s?.setItem(PENDING_KEY, org); return !!s } catch { return false }
}

export function pendingClaimOrg(s: Store | null = store()): string | null {
  try {
    const v = s?.getItem(PENDING_KEY) ?? null
    return isUuid(v) ? v : null
  } catch { return null }
}

export function clearClaimPending(s: Store | null = store()): void {
  try { s?.removeItem(PENDING_KEY) } catch { /* nothing kept */ }
}

/** `wivo-update`, as the app calls it: the function's JSON body, or its error code. */
export type Ask = (body: Record<string, unknown>) => Promise<{ data: Record<string, unknown> | null; error: string | null }>

export type ClaimState = 'none' | 'open' | 'owned' | 'locked' | 'expired' | 'unreachable'
export interface ClaimStatus { state: ClaimState; until?: string }

const STATES: readonly ClaimState[] = ['none', 'open', 'owned', 'locked', 'expired']

/** May this organisation still be claimed? `unreachable` when the function did not answer (an older project has none). */
export async function claimStatus(ask: Ask, org: string): Promise<ClaimStatus> {
  try {
    const { data } = await ask({ action: 'claim_status', org })
    const state = STATES.find(s => s === data?.state)
    if (!state) return { state: 'unreachable' }
    return typeof data?.until === 'string' ? { state, until: data.until } : { state }
  } catch {
    return { state: 'unreachable' }
  }
}

/** Show the claim for these; the sign-in for the rest. */
export const claimScreenFor = (s: ClaimStatus): 'claim' | 'sign-in' =>
  (s.state === 'open' || s.state === 'locked' || s.state === 'expired' ? 'claim' : 'sign-in')

/** These answers settle it: the mark goes. A missing answer keeps it, to ask again at the next start. */
export const claimSettled = (s: ClaimStatus): boolean => s.state === 'owned' || s.state === 'none'

export interface ClaimForm { email: string; password: string; password2: string; code: string }

/** What is wrong with the form before anything is sent, as a message key. */
export function claimFormProblem(f: ClaimForm): MessageKey | null {
  if (!ownerEmail(f.email)) return 'claim.badEmail'
  if (!ownerPasswordOk(f.password)) return 'claim.weakPassword'
  if (f.password !== f.password2) return 'claim.passwordsDiffer'
  if (!normaliseClaimCode(f.code)) return 'claim.badCode'
  return null
}

export type ClaimAnswer =
  | { ok: true }
  | { ok: false; reason: string; until?: string; triesLeft?: number }

export async function claimOwner(ask: Ask, org: string, f: ClaimForm): Promise<ClaimAnswer> {
  try {
    const { data, error } = await ask({
      action: 'claim', org, email: f.email.trim(), password: f.password, code: normaliseClaimCode(f.code) ?? f.code,
    })
    if (data?.ok === true) return { ok: true }
    const reason = typeof data?.error === 'string' ? data.error : error ?? 'no_answer'
    return {
      ok: false, reason,
      ...(typeof data?.until === 'string' ? { until: data.until } : {}),
      ...(typeof data?.tries_left === 'number' ? { triesLeft: data.tries_left } : {}),
    }
  } catch {
    return { ok: false, reason: 'no_answer' }
  }
}

/** "14:05", the hour a lock ends, in the person's own time. */
const clock = (iso: string | undefined): string => {
  const d = iso ? new Date(iso) : null
  return d && !Number.isNaN(d.getTime())
    ? `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
    : '—'
}

/** The function's answer in plain words. Never a code, never a database word. */
export function claimReasonText(a: { reason: string; until?: string; triesLeft?: number }): string {
  switch (a.reason) {
    case 'wrong_code': return t('claim.wrongCode', { n: a.triesLeft ?? 0 })
    case 'locked': return t('claim.locked', { time: clock(a.until) })
    case 'expired': return t('claim.expired')
    case 'already_owned':
    case 'nothing_to_claim': return t('claim.owned')
    case 'email_taken': return t('claim.emailTaken')
    case 'bad_email': return t('claim.badEmail')
    case 'weak_password': return t('claim.weakPassword')
    case 'bad_code': return t('claim.badCode')
    case 'no_answer': return t('claim.noAnswer')
    default: return t('claim.failed')
  }
}

/** The notice a claim screen opens with, when the clinic is already locked or expired. */
export function claimStatusNotice(s: ClaimStatus): string | null {
  if (s.state === 'locked') return claimReasonText({ reason: 'locked', until: s.until })
  if (s.state === 'expired') return claimReasonText({ reason: 'expired' })
  return null
}
