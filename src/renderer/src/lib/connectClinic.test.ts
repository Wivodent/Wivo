/**
 * "Connect Wivo to your clinic" (lib/connectClinic, lib/licensedApi):
 * when the screen shows, what the main process's answers mean, and what
 * installing a licence does to the connection the app has.
 */
import { describe, expect, it } from 'vitest'
import type { LicencePayload } from '@shared/license/token'
import type { ConnectRefusal } from '@shared/license/connect'
import { afterConnect, licenceInstallOutcome, licenceInstallPlan, payloadFromBridge, previewFromBridge, refusalText, showConnectScreen } from './connectClinic'
import { bootFromBridge, licensedBoot, setWebLicence } from './licensedApi'

const API = 'https://fwsrnsdrlrlmjfkkkhvp.supabase.co'
const p = (over: Partial<LicencePayload> = {}): LicencePayload => ({
  v: 2, name: 'Dentiks', plan: 'labor', seats: 10, iat: '2026-12-02', exp: '2027-01-09',
  org: '0641ae3d-5bdb-4e67-b147-6cc45ba59bb4', api: [API], modules: ['jobs'], ...over,
})

describe('showConnectScreen', () => {
  it('the shared build with no licence: yes; with a licence naming production: yes, to give another', () => {
    expect(showConnectScreen('no-licence', false)).toBe(true)
    expect(showConnectScreen('production-refused', false)).toBe(true)
  })
  it("a build with its own address (Dentiks's installer) never: it connects as it always has", () => {
    expect(showConnectScreen(null, true)).toBe(false)
    expect(showConnectScreen('production-refused', true)).toBe(false)
    expect(showConnectScreen('licence-api', true)).toBe(false)
    expect(showConnectScreen('licence-conn', true)).toBe(false)
  })
  it('connected, or in test mode: no', () => {
    expect(showConnectScreen(null, false)).toBe(false)
    expect(showConnectScreen('missing', false)).toBe(false)
  })
})

describe('previewFromBridge', () => {
  it('a good answer as it is; anything odd is "not a licence"', () => {
    expect(previewFromBridge({ ok: true, name: 'Dentiks', org: null, url: API, exp: '2027-01-09' }))
      .toEqual({ ok: true, name: 'Dentiks', org: null, url: API, exp: '2027-01-09' })
    expect(previewFromBridge({ ok: false, reason: 'no_connection' })).toEqual({ ok: false, reason: 'no_connection' })
    expect(previewFromBridge({ ok: false, reason: 'whatever' })).toEqual({ ok: false, reason: 'malformed' })
    expect(previewFromBridge(null)).toEqual({ ok: false, reason: 'malformed' })
    expect(previewFromBridge({ ok: true, name: 3 })).toEqual({ ok: false, reason: 'malformed' })
  })
  it('every refusal has words of its own', () => {
    const all: ConnectRefusal[] = ['malformed', 'bad_signature', 'not_enforced', 'no_connection', 'production', 'slug', 'web', 'unsupported']
    const texts = all.map(refusalText)
    for (const text of texts) expect(text.trim().length).toBeGreaterThan(10)
    expect(new Set(texts).size).toBe(all.length)
  })
  it('after connecting: the sign-in, or, for a licence that names its organisation, a question about its owner first (§6.5)', () => {
    expect(afterConnect()).toBe('sign-in')
    const marked: (string | null)[] = []
    const mark = (org: string | null) => { marked.push(org); return org !== null }
    expect(afterConnect('7a1c2a4e-5b6d-4e7f-8a9b-0c1d2e3f4a5b', mark)).toBe('check-owner')
    expect(afterConnect(null, mark)).toBe('sign-in')
    expect(marked).toEqual(['7a1c2a4e-5b6d-4e7f-8a9b-0c1d2e3f4a5b', null])
  })
})

describe('licenceInstallOutcome (Settings -> Licence)', () => {
  const conn = (url: string) => ({ conn: [{ url, key: 'k' }] })
  it('no connection, or the same one: installed, nothing moves', () => {
    expect(licenceInstallOutcome(p(), API, true)).toBe('installed')
    expect(licenceInstallOutcome(p(conn(API)), `${API}/`, false)).toBe('installed')
  })
  it('a build with its own address and a licence connecting elsewhere: "for another server", as before', () => {
    expect(licenceInstallOutcome(p({ api: [API, 'https://own.example'], ...conn('https://own.example') }), API, true)).toBe('other-server')
    expect(licenceInstallOutcome(p({ api: ['https://own.example'] }), API, true)).toBe('other-server')
  })
  it('the shared build and a licence connecting elsewhere: reload and connect there', () => {
    expect(licenceInstallOutcome(p({ api: ['https://own.example'], ...conn('https://own.example') }), 'http://127.0.0.1:9', false)).toBe('reconnect')
  })
})

describe('licenceInstallPlan: decided before anything is written (SECURITY-REVIEW-2026-12 M4)', () => {
  const conn = (url: string) => ({ conn: [{ url, key: 'k' }] })
  const OTHER_ORG = '9b2f7c1e-1111-4222-8333-444455556666'
  it('not a licence signed by Wivo: invalid', () => {
    expect(licenceInstallPlan(null, p(), API, true)).toEqual({ step: 'invalid' })
  })
  it('the same clinic again (a renewal), or the first licence: installed without asking', () => {
    expect(licenceInstallPlan(p({ exp: '2028-01-09' }), p(), API, true)).toEqual({ step: 'install' })
    expect(licenceInstallPlan(p({ org: p().org!.toUpperCase() }), p(), API, true)).toEqual({ step: 'install' })
    expect(licenceInstallPlan(p(), null, API, true)).toEqual({ step: 'install' })
    expect(licenceInstallPlan(p(conn(API)), p(), `${API}/`, false)).toEqual({ step: 'install' })
  })
  it('a build with its own address and a licence it cannot use: other-server, never written', () => {
    expect(licenceInstallPlan(p({ api: ['https://own.example'] }), p(), API, true)).toEqual({ step: 'other-server' })
    expect(licenceInstallPlan(p({ org: OTHER_ORG, api: ['https://x.supabase.co'], ...conn('https://x.supabase.co') }), p(), API, true))
      .toEqual({ step: 'other-server' })
  })
  it("another clinic's licence on the same server: asks, with its name and address", () => {
    expect(licenceInstallPlan(p({ org: OTHER_ORG, name: 'Other clinic' }), p(), API, true))
      .toEqual({ step: 'ask', why: 'other-clinic', name: 'Other clinic', address: API, reconnect: false })
  })
  it('a licence without an organisation replacing one with: asks', () => {
    expect(licenceInstallPlan(p({ v: 1, org: undefined }), p(), API, true))
      .toMatchObject({ step: 'ask', why: 'other-clinic' })
  })
  it('the shared build and a licence connecting elsewhere: asks, naming where it connects, before the reload', () => {
    const elsewhere = p({ org: OTHER_ORG, name: 'Other clinic', api: ['https://x.supabase.co'], ...conn('https://x.supabase.co') })
    expect(licenceInstallPlan(elsewhere, p(), 'http://127.0.0.1:9', false))
      .toEqual({ step: 'ask', why: 'reconnect', name: 'Other clinic', address: 'https://x.supabase.co', reconnect: true })
    expect(licenceInstallPlan(p({ api: ['https://x.supabase.co'], ...conn('https://x.supabase.co') }), null, 'http://127.0.0.1:9', false))
      .toMatchObject({ step: 'ask', why: 'reconnect', reconnect: true })
  })
  it("reads the main process's payload only when it is one", () => {
    expect(payloadFromBridge(p())).toEqual(p())
    expect(payloadFromBridge(null)).toBeNull()
    expect(payloadFromBridge({ v: 3, name: 'x', exp: 'y' })).toBeNull()
    expect(payloadFromBridge({ v: 2, name: 1, exp: 'y' })).toBeNull()
  })
})

describe('licensedBoot (lib/licensedApi)', () => {
  it("reads the main process's answer field by field", () => {
    expect(bootFromBridge({ api: [API, 3], conn: { url: `${API}/`, key: ' k ' }, web: 'https://wivo.dentiks.lv', name: 'Dentiks', org: 'o', channel: 'beta' }))
      .toEqual({ api: [API], conn: { url: API, key: 'k' }, web: 'https://wivo.dentiks.lv', name: 'Dentiks', org: 'o', channel: 'beta' })
    expect(bootFromBridge({ api: [], conn: { url: 'nonsense', key: 'k' } })?.conn).toBeNull()
    expect(bootFromBridge(null)).toBeNull()
  })
  it('no bridge (a plain browser tab, the tests): no restriction and no connection; the web app sets its own', () => {
    expect(licensedBoot()).toEqual({ api: [], conn: null, web: null, name: null, org: null, channel: 'stable' })
    const web = { api: [API], conn: { url: API, key: 'k' }, web: null, name: 'Dentiks', org: null, channel: 'stable' as const }
    setWebLicence(web)
    try { expect(licensedBoot()).toBe(web) } finally { setWebLicence(null) }
  })
})
