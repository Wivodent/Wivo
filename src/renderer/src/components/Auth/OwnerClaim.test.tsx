/**
 * "Create the owner account" (OwnerClaim.tsx, docs/PLAN-SELF-SERVE-ONBOARDING.md
 * 6.5), rendered: the form with its four fields; locked and expired say so
 * at once; the sign-in for everyone else, with the way back to the claim
 * only while the clinic has not answered.
 */
import { describe, it, expect, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { t } from '@/lib/i18n'

vi.mock('../../lib/supabase', () => ({
  supabase: { functions: { invoke: vi.fn() } },
  signIn: vi.fn(),
  sendPasswordReset: vi.fn(),
  rememberedClinicCode: () => null,
}))
vi.mock('../../lib/licensedApi', () => ({ licensedBoot: () => ({ name: 'Hammaslabor Uus OY' }) }))
const { OwnerClaim, SignInOrClaim } = await import('./OwnerClaim')
const { LoginPage } = await import('./LoginPage')

const ORG = '7a1c2a4e-5b6d-4e7f-8a9b-0c1d2e3f4a5b'
const noop = () => {}
const ask = async () => ({ data: null, error: null })
const inputs = (html: string) => html.match(/<input\b/g)?.length ?? 0

describe('Create the owner account', () => {
  it('asks for the e-mail, the password twice and the claim code, and names the clinic', () => {
    const html = renderToStaticMarkup(<OwnerClaim org={ORG} status={{ state: 'open' }} ask={ask} onSignIn={noop} />)
    expect(html).toContain(t('claim.title'))
    expect(html).toContain('Hammaslabor Uus OY')
    expect(inputs(html)).toBe(4)
    expect(html.match(/type="password"/g)).toHaveLength(2)
    expect(html).toContain(t('claim.code'))
    expect(html).toContain(t('claim.create'))
    expect(html).toContain(t('claim.afterHelp'))
    expect(html).toContain(t('claim.haveAccount'))
    expect(html).not.toContain('role="alert"')
  })

  it('a clinic locked after wrong codes, or with an expired code, says so at once', () => {
    const locked = renderToStaticMarkup(<OwnerClaim org={ORG} status={{ state: 'locked', until: '2026-12-02T15:05:00Z' }} ask={ask} onSignIn={noop} />)
    expect(locked).toContain('role="alert"')
    expect(locked).toMatch(/\d\d:\d\d/)
    const expired = renderToStaticMarkup(<OwnerClaim org={ORG} status={{ state: 'expired' }} ask={ask} onSignIn={noop} />)
    expect(expired).toContain(t('claim.expired').replace(/'/g, '&#x27;'))
  })
})

describe('which screen', () => {
  it('nothing marked: the sign-in, as before, with no claim in sight', () => {
    const html = renderToStaticMarkup(<SignInOrClaim org={null} ask={ask} />)
    expect(html).toContain(t('auth.signIn'))
    expect(html).not.toContain(t('claim.createOwnerLink'))
    expect(html).not.toContain(t('claim.title'))
  })

  it('just connected: a moment while the clinic is asked, before either screen', () => {
    const html = renderToStaticMarkup(<SignInOrClaim org={ORG} ask={ask} />)
    expect(html).toContain('animate-spin')
    expect(html).not.toContain(t('auth.signIn'))
    expect(html).not.toContain(t('claim.create'))
  })

  it('the sign-in after a claim: the address carried over and the note that the account is ready', () => {
    const html = renderToStaticMarkup(<LoginPage initialEmail="mari@kliinik.ee" notice={t('claim.readySignIn')} />)
    expect(html).toContain('value="mari@kliinik.ee"')
    expect(html).toContain(t('claim.readySignIn'))
    expect(renderToStaticMarkup(<LoginPage onCreateOwner={noop} />)).toContain(t('claim.createOwnerLink'))
  })
})
