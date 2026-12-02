/**
 * The web app's connection (lib/webConnection; docs/PLAN-SELF-SERVE-
 * ONBOARDING.md §4.4, RIGA-GO-LIVE.md B1.7), with a signing key of the
 * test's own and Node's WebCrypto standing in for the browser's.
 */
import { describe, expect, it } from 'vitest'
import { createPrivateKey, generateKeyPairSync, sign as nodeSign, webcrypto } from 'node:crypto'
import { encodePayload, signingInput, type LicencePayload } from '@shared/license/token'
import { licenceFileText } from '@shared/license/published'
import { checkWebLicence, fetchConnectionText, resolveWebConnection, type WebBootDeps } from './webConnection'

const { privateKey, publicKey } = generateKeyPairSync('ed25519')
const der = publicKey.export({ type: 'spki', format: 'der' })
const PUB = Buffer.from(der.subarray(der.length - 32)).toString('hex')
const API = 'https://fwsrnsdrlrlmjfkkkhvp.supabase.co'

const licence = (over: Partial<LicencePayload> = {}): string => {
  const b64 = encodePayload({
    v: 2, name: 'Dentiks', plan: 'labor', seats: 10, iat: '2026-12-02', exp: '2027-01-09',
    org: '0641ae3d-5bdb-4e67-b147-6cc45ba59bb4', api: [API], modules: ['jobs'],
    conn: [{ url: API, key: 'sb_publishable_x' }], slug: 'dentiks', web: 'https://wivo.dentiks.lv', ...over,
  })
  const sig = nodeSign(null, Buffer.from(signingInput(b64, 2)), createPrivateKey(privateKey.export({ type: 'pkcs8', format: 'pem' })))
  return `WIVO1.${b64}.${Buffer.from(sig).toString('base64url')}`
}

const subtle = webcrypto.subtle as unknown as SubtleCrypto

function deps(over: Partial<WebBootDeps> & { kept?: string | null } = {}) {
  const store: string[] = []
  const d: WebBootDeps = {
    baked: false, origin: 'https://dentiks.wivodent.com', subtle, keys: [PUB],
    fetchConnection: async () => null,
    stored: () => over.kept ?? null,
    store: t => { store.push(t) },
    ...over,
  }
  return { d, store }
}

describe('checkWebLicence: a pasted, opened or served licence', () => {
  it('signed, with a connection, for this address: the clinic, its address and the boot values', async () => {
    const r = await checkWebLicence(licence(), { origin: 'https://dentiks.wivodent.com', subtle, keys: [PUB] })
    expect(r).toMatchObject({ ok: true, name: 'Dentiks', url: API, boot: { conn: { url: API, key: 'sb_publishable_x' }, api: [API] } })
  })
  it('refuses junk, a foreign signature, the wrong slug or web address, no connection, and a browser without Ed25519', async () => {
    const at = (origin: string, text = licence(), keys = [PUB], s: SubtleCrypto | null = subtle) => checkWebLicence(text, { origin, subtle: s ?? undefined, keys })
    expect(await at('https://dentiks.wivodent.com', 'hello')).toEqual({ ok: false, reason: 'malformed' })
    expect(await at('https://dentiks.wivodent.com', licence(), ['00'.repeat(32)])).toEqual({ ok: false, reason: 'bad_signature' })
    expect(await at('https://other.wivodent.com')).toEqual({ ok: false, reason: 'slug' })
    expect(await at('https://wivo.other.example')).toEqual({ ok: false, reason: 'web' })
    expect(await at('https://dentiks.wivodent.com', licence({ conn: undefined }))).toEqual({ ok: false, reason: 'no_connection' })
    expect(await at('https://dentiks.wivodent.com', licence(), [PUB], null)).toEqual({ ok: false, reason: 'unsupported' })
    expect(await at('https://dentiks.wivodent.com', licence(), [])).toEqual({ ok: false, reason: 'not_enforced' })
  })
  it("on the clinic's own domain (wivo.dentiks.lv), the licence's web address decides", async () => {
    expect((await checkWebLicence(licence(), { origin: 'https://wivo.dentiks.lv', subtle, keys: [PUB] })).ok).toBe(true)
  })
})

describe('resolveWebConnection: before the app loads', () => {
  it('a build with its own address (Dentiks at wivo.dentiks.lv today): nothing is fetched, nothing changes', async () => {
    let fetched = false
    const { d } = deps({ baked: true, fetchConnection: async () => { fetched = true; return licence() } })
    expect(await resolveWebConnection(d)).toEqual({ kind: 'baked' })
    expect(fetched).toBe(false)
  })
  it("/connection's licence: connected, and kept in this browser", async () => {
    const token = licence()
    const { d, store } = deps({ fetchConnection: async () => licenceFileText('dentiks', token) })
    const r = await resolveWebConnection(d)
    expect(r).toMatchObject({ kind: 'connected', from: 'connection', boot: { conn: { url: API } } })
    expect(store).toEqual([token])
  })
  it('offline: the licence kept in this browser, checked again', async () => {
    const { d, store } = deps({ fetchConnection: async () => { throw new Error('offline') }, kept: licence() })
    expect(await resolveWebConnection(d)).toMatchObject({ kind: 'connected', from: 'stored' })
    expect(store).toEqual([])
  })
  it("a served licence for another slug is refused (§16); a kept one that is not this address's is not used either", async () => {
    const other = licence({ slug: 'other' })
    expect(await resolveWebConnection(deps({ fetchConnection: async () => other }).d)).toEqual({ kind: 'none', reason: 'slug' })
    expect(await resolveWebConnection(deps({ kept: other }).d)).toEqual({ kind: 'none', reason: null })
  })
  it('nothing anywhere: none, and the app shows "Connect Wivo to your clinic"', async () => {
    expect(await resolveWebConnection(deps().d)).toEqual({ kind: 'none', reason: null })
  })
})

describe('fetchConnectionText', () => {
  const res = (body: string, type: string, status = 200) => new Response(body, { status, headers: { 'content-type': type } })
  it("the licence's text; not the page's own HTML (the single-page fallback), not an error, not something huge", async () => {
    expect(await fetchConnectionText(async () => res('{"token":"WIVO1.a.b"}', 'application/json'))).toBe('{"token":"WIVO1.a.b"}')
    expect(await fetchConnectionText(async () => res('<!doctype html>', 'text/html; charset=utf-8'))).toBeNull()
    expect(await fetchConnectionText(async () => res('', 'text/plain', 404))).toBeNull()
    expect(await fetchConnectionText(async () => res('x'.repeat(20_000), 'text/plain'))).toBeNull()
  })
  it('asks for /connection on this origin, never from a cache', async () => {
    let asked: [unknown, RequestInit | undefined] | null = null
    await fetchConnectionText(async (input, init) => { asked = [input, init]; return res('', 'text/plain', 404) })
    expect(asked![0]).toBe('/connection')
    expect(asked![1]?.cache).toBe('no-store')
  })
})
