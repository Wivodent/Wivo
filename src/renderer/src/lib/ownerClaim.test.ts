/**
 * "Create the owner account" (lib/ownerClaim, docs/PLAN-SELF-SERVE-ONBOARDING.md
 * 6.5): when it is asked, what the clinic's answers mean, the form's own
 * checks, and every refusal in words of its own.
 */
import { describe, it, expect } from 'vitest'
import { t } from '@/lib/i18n'
import {
  claimFormProblem, claimOwner, claimReasonText, claimScreenFor, claimSettled, claimStatus, claimStatusNotice, clearClaimPending,
  markClaimPending, pendingClaimOrg, type Ask,
} from './ownerClaim'

const ORG = '7a1c2a4e-5b6d-4e7f-8a9b-0c1d2e3f4a5b'
const FORM = { email: ' Mari@Kliinik.ee ', password: 'a long enough password', password2: 'a long enough password', code: 'k7qm 3vxa p9dt hw2c' }

function memoryStore() {
  const m = new Map<string, string>()
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v) }, removeItem: (k: string) => { m.delete(k) } }
}

describe('when the owner is asked about', () => {
  it('only after connecting with a licence that names its organisation; cleared once settled', () => {
    const s = memoryStore()
    expect(markClaimPending(null, s)).toBe(false)
    expect(markClaimPending('not-a-uuid', s)).toBe(false)
    expect(pendingClaimOrg(s)).toBeNull()
    expect(markClaimPending(ORG, s)).toBe(true)
    expect(pendingClaimOrg(s)).toBe(ORG)
    clearClaimPending(s)
    expect(pendingClaimOrg(s)).toBeNull()
    // No storage (a private window): nothing is marked, and the sign-in shows as before.
    expect(markClaimPending(ORG, null)).toBe(false)
    expect(pendingClaimOrg(null)).toBeNull()
  })

  it('the claim for a clinic that can still be claimed; the sign-in otherwise', async () => {
    const answer = (data: Record<string, unknown> | null): Ask => async () => ({ data, error: null })
    expect(await claimStatus(answer({ ok: true, state: 'open', expires: 'x' }), ORG)).toEqual({ state: 'open' })
    expect(await claimStatus(answer({ ok: true, state: 'locked', until: '2026-12-02T15:00:00Z' }), ORG)).toEqual({ state: 'locked', until: '2026-12-02T15:00:00Z' })
    expect(await claimStatus(answer({ ok: false, error: 'failed' }), ORG)).toEqual({ state: 'unreachable' })
    expect(await claimStatus(async () => { throw new Error('offline') }, ORG)).toEqual({ state: 'unreachable' })
    for (const s of ['open', 'locked', 'expired'] as const) expect(claimScreenFor({ state: s })).toBe('claim')
    for (const s of ['owned', 'none', 'unreachable'] as const) expect(claimScreenFor({ state: s })).toBe('sign-in')
    expect(claimSettled({ state: 'owned' })).toBe(true)
    expect(claimSettled({ state: 'none' })).toBe(true)
    expect(claimSettled({ state: 'unreachable' })).toBe(false)
  })
})

describe('the form', () => {
  it('checks the address, the password twice and the code before sending anything', () => {
    expect(claimFormProblem(FORM)).toBeNull()
    expect(claimFormProblem({ ...FORM, email: 'mari' })).toBe('claim.badEmail')
    expect(claimFormProblem({ ...FORM, password: 'short', password2: 'short' })).toBe('claim.weakPassword')
    expect(claimFormProblem({ ...FORM, password2: 'another long password' })).toBe('claim.passwordsDiffer')
    expect(claimFormProblem({ ...FORM, code: 'K7QM-3VXA' })).toBe('claim.badCode')
  })

  it('sends the code as the code it means, and reads the clinic\'s answer', async () => {
    const sent: Record<string, unknown>[] = []
    const ok: Ask = async body => { sent.push(body); return { data: { ok: true }, error: null } }
    expect(await claimOwner(ok, ORG, FORM)).toEqual({ ok: true })
    expect(sent[0]).toEqual({ action: 'claim', org: ORG, email: 'Mari@Kliinik.ee', password: FORM.password, code: 'K7QM3VXAP9DTHW2C' })
    const wrong: Ask = async () => ({ data: { ok: false, error: 'wrong_code', tries_left: 1 }, error: null })
    expect(await claimOwner(wrong, ORG, FORM)).toEqual({ ok: false, reason: 'wrong_code', triesLeft: 1 })
    const locked: Ask = async () => ({ data: { ok: false, error: 'locked', until: '2026-12-02T15:00:00Z' }, error: null })
    expect(await claimOwner(locked, ORG, FORM)).toEqual({ ok: false, reason: 'locked', until: '2026-12-02T15:00:00Z' })
    expect(await claimOwner(async () => ({ data: null, error: 'no_answer' }), ORG, FORM)).toEqual({ ok: false, reason: 'no_answer' })
    expect(await claimOwner(async () => { throw new Error('x') }, ORG, FORM)).toEqual({ ok: false, reason: 'no_answer' })
  })
})

describe('every refusal in plain words', () => {
  it('wrong, locked, expired, owned, address taken, no answer: each its own sentence, never a code', () => {
    const texts = [
      claimReasonText({ reason: 'wrong_code', triesLeft: 2 }),
      claimReasonText({ reason: 'locked', until: '2026-12-02T15:05:00Z' }),
      claimReasonText({ reason: 'expired' }),
      claimReasonText({ reason: 'already_owned' }),
      claimReasonText({ reason: 'email_taken' }),
      claimReasonText({ reason: 'no_answer' }),
      claimReasonText({ reason: 'failed' }),
    ]
    expect(new Set(texts).size).toBe(texts.length)
    expect(texts[0]).toContain('2')
    expect(texts[1]).toMatch(/\d\d:\d\d/)
    expect(texts[3]).toBe(t('claim.owned'))
    expect(claimReasonText({ reason: 'nothing_to_claim' })).toBe(t('claim.owned'))
    expect(claimReasonText({ reason: 'something new' })).toBe(t('claim.failed'))
  })

  it('a clinic already locked or expired says so when the screen opens', () => {
    expect(claimStatusNotice({ state: 'open' })).toBeNull()
    expect(claimStatusNotice({ state: 'expired' })).toBe(t('claim.expired'))
    expect(claimStatusNotice({ state: 'locked', until: '2026-12-02T15:05:00Z' })).toContain(':')
  })
})
