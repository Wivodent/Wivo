/**
 * The licence as the clinic's connection (RIGA-GO-LIVE.md part B,
 * docs/PLAN-SELF-SERVE-ONBOARDING.md §4.1, §4.4, §16): the new optional
 * fields, what an older app makes of them, the connect rules and the
 * browser's signature check.
 */
import { describe, expect, it } from 'vitest'
import { createPrivateKey, generateKeyPairSync, sign as nodeSign, verify as nodeVerify, createPublicKey, webcrypto } from 'node:crypto'
import {
  b64urlDecode, encodePayload, extractLicenceToken, licenceApiOrigins, licenceChannel, licenceConnection,
  licenceShapeProblem, licenceWeb, licensedBootOf, parseToken, signingInput, utf8Decode,
  type LicencePayload,
} from './token'
import { REFUSED_PROJECT_REFS, isRefusedProject, licencePreviewOf, webHostProblem } from './connect'
import { verifyLicenceInBrowser, webCryptoHasEd25519 } from './webVerify'
import { LICENCE_PUBLIC_KEYS } from './keys'
import { issuedLater, judgePublishedLicence, licenceFileText } from './published'
import { PRODUCTION_REF } from '../../src/renderer/src/lib/testCopy'

const ORG = '0641ae3d-5bdb-4e67-b147-6cc45ba59bb4'
const API = 'https://fwsrnsdrlrlmjfkkkhvp.supabase.co'
const KEY = 'sb_publishable_abc123'

/** Dentiks's licence after M1 (§5.6): today's fields, plus the new ones. */
const m1 = (over: Partial<LicencePayload> = {}): LicencePayload => ({
  v: 2, name: 'Dentiks', plan: 'labor', seats: 10, iat: '2026-12-02', exp: '2027-01-09',
  org: ORG, api: [API], modules: ['jobs', 'payroll', 'stock'],
  conn: [{ url: API, key: KEY }], slug: 'dentiks', web: 'https://wivo.dentiks.lv', channel: 'stable', seq: 1764681600,
  ...over,
})

// A signing key of the test's own: the app's verifiers are run with it.
const { privateKey, publicKey } = generateKeyPairSync('ed25519')
const der = publicKey.export({ type: 'spki', format: 'der' })
const PUB_HEX = Buffer.from(der.subarray(der.length - 32)).toString('hex')

/** A token signed as make-license.mjs signs it, without the shape rules (so a bad one can be made). */
function signed(p: object): string {
  const b64 = encodePayload(p as LicencePayload)
  const sig = nodeSign(null, Buffer.from(signingInput(b64, 2)), createPrivateKey(privateKey.export({ type: 'pkcs8', format: 'pem' })))
  return `WIVO1.${b64}.${Buffer.from(sig).toString('base64url')}`
}

/** src/main/license.ts verifiedPayload, as it is, with the test key. */
function verifyLikeTheDesktop(token: string): LicencePayload | null {
  const parsed = parseToken(token)
  if (!parsed) return null
  const key = createPublicKey({ key: Buffer.concat([Buffer.from('302a300506032b6570032100', 'hex'), Buffer.from(PUB_HEX, 'hex')]), format: 'der', type: 'spki' })
  return nodeVerify(null, Buffer.from(signingInput(parsed.payloadB64, parsed.payload.v)), key, Buffer.from(parsed.signature)) ? parsed.payload : null
}

/**
 * parseToken as Wivo 2.4.0 has it (Dentiks's installed build, commit
 * 4b32bf4), copied here unchanged so this file keeps testing what is out
 * there even after token.ts moves on.
 */
function parseToken240(token: string): { payloadB64: string; payload: LicencePayload; signature: Uint8Array } | null {
  const parts = token.trim().split('.')
  if (parts.length !== 3 || parts[0] !== 'WIVO1') return null
  const [, payloadB64, sigB64] = parts
  try {
    const payload = JSON.parse(utf8Decode(b64urlDecode(payloadB64))) as LicencePayload
    if (payload?.v !== 1 && payload?.v !== 2) return null
    if (!payload.exp || !payload.plan) return null
    if (payload.v === 2
        && (typeof payload.org !== 'string' || !payload.org || !Array.isArray(payload.modules))) {
      return null
    }
    if (payload.api !== undefined && !Array.isArray(payload.api)) return null
    return { payloadB64, payload, signature: b64urlDecode(sigB64) }
  } catch {
    return null
  }
}

describe('an older app (2.4.0) and a licence with the new fields (§4.1, §16)', () => {
  const token = signed(m1())

  it('accepts it: it parses, and its signature verifies over the same bytes', () => {
    const parsed = parseToken240(token)
    expect(parsed).not.toBeNull()
    const key = createPublicKey({ key: Buffer.concat([Buffer.from('302a300506032b6570032100', 'hex'), Buffer.from(PUB_HEX, 'hex')]), format: 'der', type: 'spki' })
    expect(nodeVerify(null, Buffer.from(signingInput(parsed!.payloadB64, 2)), key, Buffer.from(parsed!.signature))).toBe(true)
  })

  it('reads only api, and keeps its restriction: the conn address is in it', () => {
    const parsed = parseToken240(token)!
    expect(licenceApiOrigins(parsed.payload)).toEqual([API])
  })

  it("takes it from the clinic's feed by the rules it has (the day rule, no seq)", () => {
    const old = m1({ iat: '2026-11-20', conn: undefined, slug: undefined, web: undefined, channel: undefined, seq: undefined })
    const judged = judgePublishedLicence({
      file: licenceFileText('dentiks', token), build: 'dentiks', org: ORG, api: API,
      current: { token: signed(old), payload: old }, verify: verifyLikeTheDesktop,
    })
    expect(judged.ok).toBe(true)
  })
})

describe('the new fields in this app (shared/license/token.ts)', () => {
  it('a licence with all of them parses, and gives the connection, the web app and the channel', () => {
    const p = parseToken(signed(m1()))!.payload
    expect(licenceConnection(p)).toEqual({ url: API, key: KEY })
    expect(licenceWeb(p)).toBe('https://wivo.dentiks.lv')
    expect(licenceChannel(p)).toBe('stable')
    expect(licensedBootOf(p)).toEqual({
      api: [API], conn: { url: API, key: KEY }, web: 'https://wivo.dentiks.lv', name: 'Dentiks', org: ORG, channel: 'stable',
    })
  })

  it("Dentiks's licence of today (api and org, no conn) still parses, and names no connection", () => {
    const today = m1({ conn: undefined, slug: undefined, web: undefined, channel: undefined, seq: undefined })
    const p = parseToken(signed(today))!.payload
    expect(licenceConnection(p)).toBeNull()
    expect(licensedBootOf(p).api).toEqual([API])
  })

  it('a conn address that is not in api is refused whole, by this app (and by both signing paths, makeLicense.test.ts)', () => {
    const bad = m1({ conn: [{ url: 'https://elsewhere.supabase.co', key: KEY }] })
    expect(licenceShapeProblem(bad)).toMatch(/not in api/)
    expect(parseToken(signed(bad))).toBeNull()
    // An older app would read it and keep its api restriction; this one refuses it.
    expect(parseToken240(signed(bad))).not.toBeNull()
  })

  it('refuses a secret key, an empty connection list, and wrong optional fields', () => {
    for (const over of [
      { conn: [{ url: API, key: 'sb_secret_abcdefgh' }] },
      { conn: [] },
      { conn: [{ url: API, key: '' }] },
      { conn: [{ url: 'not an address', key: KEY }] },
      { slug: 'Dentiks' }, { slug: '1abc' },
      { web: 'http://wivo.dentiks.lv' }, { web: 'https://wivo.dentiks.lv/app' },
      { channel: 'nightly' as never },
      { seq: 0 }, { seq: 1.5 },
      { locations: 0 },
    ] as Partial<LicencePayload>[]) {
      expect(parseToken(signed(m1(over))), JSON.stringify(over)).toBeNull()
    }
  })

  it('beta is beta; anything else, or nothing, is stable', () => {
    expect(licenceChannel(m1({ channel: 'beta' }))).toBe('beta')
    expect(licenceChannel(m1({ channel: undefined }))).toBe('stable')
    expect(licenceChannel(null)).toBe('stable')
  })

  it('the first connection is the one used; several are fine while a clinic moves', () => {
    const own = 'https://own.example'
    const p = m1({ api: [API, own], conn: [{ url: `${own}/`, key: 'k2' }, { url: API, key: KEY }] })
    expect(parseToken(signed(p))).not.toBeNull()
    expect(licenceConnection(p)).toEqual({ url: own, key: 'k2' })
  })
})

describe('the token inside an opened or pasted licence', () => {
  const token = signed(m1())
  it('a bare token, a .wivolicence file, a published licence.json, with whitespace around', () => {
    expect(extractLicenceToken(token)).toBe(token)
    expect(extractLicenceToken(`\n  ${token}\r\n`)).toBe(token)
    expect(extractLicenceToken(licenceFileText('dentiks', token))).toBe(token)
  })
  it('nothing when there is no token', () => {
    expect(extractLicenceToken('hello')).toBeNull()
    expect(extractLicenceToken('')).toBeNull()
  })
})

describe('what a licence must be to connect with (shared/license/connect.ts)', () => {
  it('a valid licence with a connection: its name, organisation, address and end', () => {
    expect(licencePreviewOf({ parsed: true, enforced: true, payload: m1() }))
      .toEqual({ ok: true, name: 'Dentiks', org: ORG, url: API, exp: '2027-01-09' })
  })
  it('refuses, in this order: not a token, an unchecked build, a bad signature, no connection, production', () => {
    expect(licencePreviewOf({ parsed: false, enforced: true, payload: null })).toEqual({ ok: false, reason: 'malformed' })
    expect(licencePreviewOf({ parsed: true, enforced: false, payload: m1() })).toEqual({ ok: false, reason: 'not_enforced' })
    expect(licencePreviewOf({ parsed: true, enforced: true, payload: null })).toEqual({ ok: false, reason: 'bad_signature' })
    expect(licencePreviewOf({ parsed: true, enforced: true, payload: m1({ conn: undefined }) })).toEqual({ ok: false, reason: 'no_connection' })
    const prod = `https://${PRODUCTION_REF}.supabase.co`
    expect(licencePreviewOf({ parsed: true, enforced: true, payload: m1({ api: [prod], conn: [{ url: prod, key: KEY }] }) }))
      .toEqual({ ok: false, reason: 'production' })
  })
  it("refuses the same production project as the app's own check (lib/testCopy PRODUCTION_REF)", () => {
    expect(REFUSED_PROJECT_REFS).toEqual([PRODUCTION_REF])
    expect(isRefusedProject(`https://${PRODUCTION_REF}.supabase.co`)).toBe(true)
    expect(isRefusedProject(API)).toBe(false)
  })
})

describe("the web app: the licence must be this address's (§4.4, §16)", () => {
  it('at <slug>.wivodent.com, the slug is the licence\'s', () => {
    expect(webHostProblem(m1(), 'https://dentiks.wivodent.com')).toBeNull()
    expect(webHostProblem(m1(), 'https://other.wivodent.com')).toBe('slug')
    expect(webHostProblem(m1({ slug: undefined }), 'https://dentiks.wivodent.com')).toBe('slug')
    expect(webHostProblem(m1(), 'https://a.dentiks.wivodent.com')).toBe('slug')
  })
  it("on a clinic's own domain, the licence's web is exactly this origin", () => {
    expect(webHostProblem(m1(), 'https://wivo.dentiks.lv')).toBeNull()
    expect(webHostProblem(m1({ web: 'https://wivo.dentiks.lv/' }), 'https://wivo.dentiks.lv')).toBeNull()
    expect(webHostProblem(m1(), 'https://wivo.dentiks.lv.evil.example')).toBe('web')
    expect(webHostProblem(m1({ web: undefined }), 'https://wivo.dentiks.lv')).toBe('web')
    expect(webHostProblem(m1(), 'http://localhost:5174')).toBe('web')
  })
})

describe("the browser's signature check (WebCrypto Ed25519)", () => {
  const subtle = webcrypto.subtle as unknown as SubtleCrypto
  const token = signed(m1())

  it('verifies a token signed by a key it pins, as the desktop does', async () => {
    expect(await verifyLicenceInBrowser(token, subtle, [PUB_HEX])).toEqual(verifyLikeTheDesktop(token))
  })
  it('refuses another key, an edited payload, and a browser without WebCrypto', async () => {
    expect(await verifyLicenceInBrowser(token, subtle, LICENCE_PUBLIC_KEYS)).toBeNull()
    const [, , sig] = token.split('.')
    const edited = `WIVO1.${encodePayload(m1({ seats: 99 }))}.${sig}`
    expect(await verifyLicenceInBrowser(edited, subtle, [PUB_HEX])).toBeNull()
    expect(await verifyLicenceInBrowser(token, undefined, [PUB_HEX])).toBeNull()
    expect(await verifyLicenceInBrowser(token, subtle, [])).toBeNull()
  })
  it('knows whether Ed25519 is there at all', async () => {
    expect(await webCryptoHasEd25519(subtle)).toBe(true)
    expect(await webCryptoHasEd25519(undefined)).toBe(false)
  })
  it('pins the same keys as the desktop (shared/license/keys.ts): YubiKey C and D', () => {
    expect(LICENCE_PUBLIC_KEYS).toHaveLength(2)
    for (const k of LICENCE_PUBLIC_KEYS) expect(k).toMatch(/^[0-9a-f]{64}$/)
  })
})

describe('a delivered licence (shared/license/published.ts)', () => {
  const current = m1({ iat: '2026-12-02', seq: 1764660000 })
  const offer = (p: LicencePayload, sameDayBySeq?: boolean) => judgePublishedLicence({
    file: licenceFileText('dentiks', signed(p)), build: 'dentiks', org: ORG, api: API,
    current: { token: signed(current), payload: current }, verify: verifyLikeTheDesktop, sameDayBySeq,
  })

  it('never moves an installed app: a licence connecting elsewhere is refused (§8.3)', () => {
    const own = 'https://own.example'
    const r = offer(m1({ iat: '2026-12-03', api: [API, own], conn: [{ url: own, key: KEY }] }), true)
    expect(r).toEqual({ ok: false, reason: 'other_conn' })
  })

  it('the same day with a higher seq: newer for this app, not for a feed older desktops read', () => {
    const later = m1({ iat: '2026-12-02', seq: 1764670000 })
    expect(offer(later, true).ok).toBe(true)
    expect(offer(later, false)).toEqual({ ok: false, reason: 'not_newer' })
    expect(offer(later)).toEqual({ ok: false, reason: 'not_newer' })
    expect(offer(m1({ iat: '2026-12-02', seq: 1764600000 }), true)).toEqual({ ok: false, reason: 'not_newer' })
  })

  it('without seq on either side, the day decides, as before', () => {
    const a = m1({ seq: undefined }), b = m1({ seq: undefined })
    expect(issuedLater(a, b, true)).toBe(false)
    expect(issuedLater(m1({ iat: '2026-12-03', seq: undefined }), b, true)).toBe(true)
  })
})
