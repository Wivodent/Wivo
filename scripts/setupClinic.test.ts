/**
 * scripts/setup-clinic.mjs (Step 0's organisation row and owner claim code,
 * docs/PLAN-SELF-SERVE-ONBOARDING.md 6.3 step 6, 6.5): no network here, a
 * made-up fetch only.
 *
 * - Only a new clinic's own project: production, the test copy and every
 *   clinic's project are refused before anything is sent.
 * - Only the code's hash is sent, with the setup secret; the code is
 *   returned once, and only when this call made the clinic.
 * - Its code rules are shared/onboarding/claimCode.ts's.
 */
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
// @ts-expect-error: a plain .mjs script, no types
import * as tool from './setup-clinic.mjs'
// @ts-expect-error: a plain .mjs script, no types
import { PRODUCTION_REF, TEST_COPY_REF } from './fake-project.mjs'
import * as shared from '../shared/onboarding/claimCode'

const URL_ = 'https://abcdefghijklmnopqrst.supabase.co'
const SECRET = 'x'.repeat(40)
const ORG = '7a1c2a4e-5b6d-4e7f-8a9b-0c1d2e3f4a5b'
const args = (...more: string[]) => ['--url', URL_, '--name', 'Hammaslabor OY', '--country', 'ee', '--language', 'et', ...more]
const bytes = (n: number) => new Uint8Array(n).map((_, i) => i * 7)

function fakeFetch(answer: unknown, status = 200) {
  const calls: { url: string; init: { headers: Record<string, string>; body: string } }[] = []
  const fetch = async (url: string, init: { headers: Record<string, string>; body: string }) => {
    calls.push({ url, init })
    return { ok: status < 300, status, json: async () => answer }
  }
  return { fetch, calls }
}

describe('the options', () => {
  it('a new project, a name, a country, a language; the secret only from the environment', () => {
    const o = tool.setupOptions(args('--prefix', 'HLB', '--org', ORG), { WIVO_SETUP_SECRET: SECRET })
    expect(o).toMatchObject({ url: URL_, name: 'Hammaslabor OY', country: 'EE', language: 'et', prefix: 'HLB', org: ORG, secret: SECRET, dryRun: false })
    expect(tool.setupOptions(args(), {}).secret).toBeNull()
  })

  it('refuses production, the test copy and a clinic\'s own project, before anything is sent', () => {
    for (const ref of [PRODUCTION_REF, TEST_COPY_REF, 'fwsrnsdrlrlmjfkkkhvp']) {
      const o = tool.setupOptions(['--url', `https://${ref}.supabase.co`, ...args().slice(2)], {})
      expect(o.problem, ref).toMatch(/^Refused/)
    }
  })

  it('refuses what is not well formed', () => {
    expect(tool.setupOptions(['--name', 'x'], {}).problem).toMatch(/--url/)
    expect(tool.setupOptions(args('--prefix', 'hl'), {}).problem).toMatch(/--prefix/)
    expect(tool.setupOptions(args('--org', 'nope'), {}).problem).toMatch(/--org/)
    expect(tool.setupOptions(['--url', URL_, '--name', 'X', '--country', 'EST', '--language', 'et'], {}).problem).toMatch(/--country/)
    expect(tool.setupOptions(['--url', URL_, '--name', 'X', '--country', 'EE', '--language', 'fi'], {}).problem).toMatch(/--language/)
  })
})

describe('setting up the clinic', () => {
  it('sends only the hash, with the setup secret, and returns the code once', async () => {
    const { fetch, calls } = fakeFetch({ ok: true, result: 'created' })
    const o = tool.setupOptions(args('--org', ORG), { WIVO_SETUP_SECRET: SECRET })
    const r = await tool.setupClinic(o, { fetch, random: bytes, now: () => new Date('2026-12-02T10:00:00Z') })
    const code = tool.makeClaimCode(bytes)
    expect(r).toEqual({ org: ORG, code: tool.formatClaimCode(code), expires: '2026-12-16' })
    expect(calls).toHaveLength(1)
    expect(calls[0].url).toBe(`${URL_}/functions/v1/wivo-update`)
    expect(calls[0].init.headers.Authorization).toBe(`Bearer ${SECRET}`)
    const body = JSON.parse(calls[0].init.body)
    expect(body).toEqual({
      action: 'setup_clinic', org: ORG, name: 'Hammaslabor OY', code_prefix: null, country: 'EE', language: 'et',
      claim_sha256: await shared.claimCodeSha256(code),
    })
    expect(calls[0].init.body).not.toContain(code)
  })

  it('a retry: nothing changed, no new code', async () => {
    const { fetch } = fakeFetch({ ok: true, result: 'already' })
    expect(await tool.setupClinic(tool.setupOptions(args('--org', ORG), { WIVO_SETUP_SECRET: SECRET }), { fetch }))
      .toEqual({ org: ORG, code: null, already: true })
  })

  it('a refusal is an error naming the function\'s answer; no secret, nothing is sent; a dry run sends nothing', async () => {
    const refused = fakeFetch({ ok: false, error: 'not_setup' }, 401)
    await expect(tool.setupClinic(tool.setupOptions(args(), { WIVO_SETUP_SECRET: SECRET }), { fetch: refused.fetch })).rejects.toThrow(/401.*not_setup/)
    const none = fakeFetch({ ok: true, result: 'created' })
    await expect(tool.setupClinic(tool.setupOptions(args(), {}), { fetch: none.fetch })).rejects.toThrow(/setup secret/)
    const dry = await tool.setupClinic(tool.setupOptions(args('--dry-run'), {}), { fetch: none.fetch, newOrg: () => ORG })
    expect(dry).toMatchObject({ dryRun: true, body: { org: ORG, action: 'setup_clinic' } })
    expect(none.calls).toEqual([])
  })
})

describe('the same code rules as the app and wivo-update (shared/onboarding/claimCode.ts)', () => {
  it('alphabet, length, days, generation, format and hash', async () => {
    expect(tool.CLAIM_ALPHABET).toBe(shared.CLAIM_ALPHABET)
    expect(tool.CLAIM_CODE_LENGTH).toBe(shared.CLAIM_CODE_LENGTH)
    expect(tool.CLAIM_DAYS).toBe(shared.CLAIM_DAYS)
    expect(tool.makeClaimCode(bytes)).toBe(shared.makeClaimCode(bytes))
    const code = tool.makeClaimCode()
    expect(shared.normaliseClaimCode(tool.formatClaimCode(code))).toBe(code)
    expect(tool.claimCodeSha256(code)).toBe(await shared.claimCodeSha256(code))
  })

  it('the tool makes its code with the crypto random source', () => {
    const src = readFileSync(join(__dirname, 'setup-clinic.mjs'), 'utf8')
    expect(src).toContain("random = n => randomBytes(n)")
    expect(src).not.toMatch(/Math\.random/)
  })
})
