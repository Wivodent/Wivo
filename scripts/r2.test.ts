/**
 * scripts/r2.mjs: the uploads to updates.wivodent.com (Cloudflare R2, S3 API).
 * Nothing here touches the network: the signature is checked against AWS's
 * published example, and `r2Put` is handed a stand-in fetch.
 */
import { describe, expect, it } from 'vitest'
import { createHash } from 'node:crypto'
import {
  R2_ENV, cacheControlFor, canonicalPath, contentTypeFor, objectKeyProblem, r2Config, r2Put, r2PutRequest, sharedUploadPlan, signV4,
// @ts-expect-error plain .mjs without types
} from './r2.mjs'

const ORG = '3f1c2a9e-5b7d-4e2a-9c1f-0a1b2c3d4e5f'
const GOOD = { WIVO_R2_ACCOUNT_ID: 'a'.repeat(32), WIVO_R2_BUCKET: 'wivo-updates', WIVO_R2_ACCESS_KEY_ID: 'A1'.repeat(10), WIVO_R2_SECRET_ACCESS_KEY: 'b2'.repeat(20) }

describe('nothing is sent without explicit configuration', () => {
  it('none of the four set: not configured, and it says which to set', () => {
    const r = r2Config({})
    expect(r.config).toBeNull()
    expect(r.problem).toMatch(/not configured/)
    for (const n of R2_ENV) expect(r.problem).toContain(n)
  })

  it('some missing, or a value of the wrong shape: refused, naming it', () => {
    expect(r2Config({ ...GOOD, WIVO_R2_SECRET_ACCESS_KEY: '' }).problem).toMatch(/WIVO_R2_SECRET_ACCESS_KEY not set/)
    expect(r2Config({ ...GOOD, WIVO_R2_ACCOUNT_ID: 'my-account' }).problem).toMatch(/WIVO_R2_ACCOUNT_ID/)
    expect(r2Config({ ...GOOD, WIVO_R2_BUCKET: 'Wivo Updates' }).problem).toMatch(/WIVO_R2_BUCKET/)
    expect(r2Config({ ...GOOD, WIVO_R2_SECRET_ACCESS_KEY: 'short' }).problem).toMatch(/WIVO_R2_SECRET_ACCESS_KEY/)
  })

  it('all four: the settings, trimmed', () => {
    expect(r2Config({ ...GOOD, WIVO_R2_BUCKET: ' wivo-updates ' })).toEqual({
      config: { accountId: 'a'.repeat(32), bucket: 'wivo-updates', accessKeyId: GOOD.WIVO_R2_ACCESS_KEY_ID, secretAccessKey: GOOD.WIVO_R2_SECRET_ACCESS_KEY },
      problem: null,
    })
  })
})

describe('only the paths the channel has (PLAN-SELF-SERVE-ONBOARDING §5.1)', () => {
  it('stable/ and beta/ files, licences/<org>.json, the permanent download link', () => {
    for (const ok of ['stable/updates.json', 'beta/latest.yml', 'stable/Wivo-Setup-2.5.0.exe', 'beta/wivo-update-2.5.0.json', `licences/${ORG}.json`, 'Wivo-Setup.exe']) {
      expect(objectKeyProblem(ok), ok).toBeNull()
    }
  })

  it('anything else is refused: another folder, a path, a capital UUID, a hidden file', () => {
    for (const bad of ['test/updates.json', 'stable/../licences/x.json', 'stable/a/b.json', `licences/${ORG.toUpperCase()}.json`, 'licences/dentiks.json',
      'stable/.env', 'index.html', '', 'stable/']) {
      expect(objectKeyProblem(bad), bad).not.toBeNull()
    }
  })

  it('the lists, the feed and the licences are revalidated every time; a versioned file is kept', () => {
    expect(cacheControlFor('stable/updates.json')).toMatch(/no-cache/)
    expect(cacheControlFor('beta/latest.yml')).toMatch(/no-cache/)
    expect(cacheControlFor(`licences/${ORG}.json`)).toMatch(/no-cache/)
    expect(cacheControlFor('stable/Wivo-Setup-2.5.0.exe')).toMatch(/immutable/)
    expect(cacheControlFor('Wivo-Setup.exe')).toBe('public, max-age=300')
    expect(contentTypeFor('stable/latest.yml')).toMatch(/yaml/)
    expect(contentTypeFor('stable/updates.json')).toBe('application/json')
  })
})

describe('AWS Signature Version 4', () => {
  it("matches AWS's published S3 example (GET Object)", () => {
    const empty = createHash('sha256').update('').digest('hex')
    expect(signV4({
      method: 'GET', path: '/test.txt', payloadSha256: empty, region: 'us-east-1', service: 's3', now: new Date('2013-05-24T00:00:00Z'),
      accessKeyId: 'AKIAIOSFODNN7EXAMPLE', secretAccessKey: 'wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY',
      headers: { host: 'examplebucket.s3.amazonaws.com', range: 'bytes=0-9', 'x-amz-content-sha256': empty, 'x-amz-date': '20130524T000000Z' },
    })).toBe('AWS4-HMAC-SHA256 Credential=AKIAIOSFODNN7EXAMPLE/20130524/us-east-1/s3/aws4_request, '
      + 'SignedHeaders=host;range;x-amz-content-sha256;x-amz-date, Signature=f0e8bdb87c964420e857bd35b5d6ed310bd44f0170aba48dd91039c6036bdb41')
  })

  it('a path segment is encoded once, RFC 3986', () => {
    expect(canonicalPath('/wivo-updates/stable/test$file (1).txt')).toBe('/wivo-updates/stable/test%24file%20%281%29.txt')
  })

  it("an R2 PUT: the bucket's address, region auto, the body's sha256 and cache rule signed, the host not sent twice", () => {
    const body = Buffer.from('{"v":1}')
    const req = r2PutRequest({ config: r2Config(GOOD).config, key: 'stable/updates.json', body, now: new Date('2026-12-02T10:00:00Z') })
    expect(req.url).toBe(`https://${'a'.repeat(32)}.r2.cloudflarestorage.com/wivo-updates/stable/updates.json`)
    expect(req.method).toBe('PUT')
    expect(req.headers['x-amz-content-sha256']).toBe(createHash('sha256').update(body).digest('hex'))
    expect(req.headers['cache-control']).toMatch(/no-cache/)
    expect(req.headers.host).toBeUndefined()
    expect(req.headers.authorization).toMatch(/^AWS4-HMAC-SHA256 Credential=A1A1A1A1A1A1A1A1A1A1\/20261202\/auto\/s3\/aws4_request, SignedHeaders=cache-control;content-type;host;x-amz-content-sha256;x-amz-date, Signature=[0-9a-f]{64}$/)
    expect(JSON.stringify(req.headers)).not.toContain(GOOD.WIVO_R2_SECRET_ACCESS_KEY)
    expect(() => r2PutRequest({ config: r2Config(GOOD).config, key: '../x', body, now: new Date() })).toThrow()
  })

  it('r2Put sends one PUT through the fetch it is given, and answers without the headers', async () => {
    const calls: { url: string; init: RequestInit }[] = []
    const fake = async (url: string, init: RequestInit) => { calls.push({ url, init }); return { ok: true, status: 200 } }
    expect(await r2Put({ config: r2Config(GOOD).config, key: `licences/${ORG}.json`, body: Buffer.from('x'), fetch: fake })).toEqual({ ok: true, status: 200 })
    expect(calls).toHaveLength(1)
    expect(calls[0].init.method).toBe('PUT')
    const refused = async () => ({ ok: false, status: 403 })
    expect(await r2Put({ config: r2Config(GOOD).config, key: 'stable/latest.yml', body: Buffer.from('x'), fetch: refused })).toEqual({ ok: false, status: 403 })
    const down = async () => { throw Object.assign(new Error('x'), { name: 'TypeError' }) }
    expect(await r2Put({ config: r2Config(GOOD).config, key: 'stable/latest.yml', body: Buffer.from('x'), fetch: down })).toEqual({ ok: false, status: 0, error: 'TypeError' })
  })
})

describe('the order of a release (§5.5)', () => {
  it("the version's files, then the list, then latest.yml; on stable the permanent link last", () => {
    const plan = sharedUploadPlan({
      channel: 'stable', installer: 'r/2.5.0/Wivo-Setup-2.5.0.exe', blockmap: 'r/2.5.0/Wivo-Setup-2.5.0.exe.blockmap',
      pkg: 'r/2.5.0/stable/wivo-update-2.5.0.json', list: 'r/2.5.0/stable/updates.json', feed: 'r/2.5.0/latest.yml', permanent: true,
    })
    expect(plan.map((p: { key: string }) => p.key)).toEqual([
      'stable/Wivo-Setup-2.5.0.exe', 'stable/Wivo-Setup-2.5.0.exe.blockmap', 'stable/wivo-update-2.5.0.json', 'stable/updates.json', 'stable/latest.yml', 'Wivo-Setup.exe',
    ])
    expect(plan.at(-1).path).toBe('r/2.5.0/Wivo-Setup-2.5.0.exe')
  })

  it('beta never replaces the permanent link; no other channel exists', () => {
    const plan = sharedUploadPlan({ channel: 'beta', installer: 'Wivo-Setup-2.5.0.exe', list: 'updates.json', feed: 'latest.yml', permanent: true })
    expect(plan.map((p: { key: string }) => p.key)).toEqual(['beta/Wivo-Setup-2.5.0.exe', 'beta/updates.json', 'beta/latest.yml'])
    expect(() => sharedUploadPlan({ channel: 'test', installer: 'a.exe', list: 'updates.json', feed: 'latest.yml' })).toThrow()
  })
})
