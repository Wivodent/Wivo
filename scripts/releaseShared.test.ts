/**
 * The release tool on the shared channel (scripts/release.mjs `--channel`,
 * docs/UPDATES-CHANNEL.md), end to end with made-up keys: a stand-in for
 * `ykman` (WIVO_YKMAN) signs with test keys, and a folder plays the R2
 * bucket and updates.wivodent.com (WIVO_RELEASE_FEED_DIR). The R2 settings
 * are made-up values: without them nothing is published, and nothing here
 * touches the network. Everything else is the real code, including the
 * desktop's own check (src/main/releaseCheck.ts verifyDownloadedApp) and
 * wivo-update's package check.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { execFileSync } from 'node:child_process'
import { createHash, generateKeyPairSync, sign as nodeSign } from 'node:crypto'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { SHARED_SOURCE, checkPackage, encode, listAddress, trustFrom, type Fetcher, type RootKey } from '../shared/release/release'
import { verifyDownloadedApp, type ReleaseCheckDeps } from '../src/main/releaseCheck'
// @ts-expect-error plain .mjs without types
import { latestYml } from './release-lib.mjs'

// These tests run the real tool as a child process (node, and git where it
// makes repositories), several times in one test. Alone each test takes well
// under a second, but in the full suite every worker is busy and starting a
// process can take several seconds; the default 5 s then fails a test that is
// correct (seen 2026-12-10: two timeouts, both passing alone). 30 s is the
// realistic bound under load, and a real hang still fails.
vi.setConfig({ testTimeout: 30_000, hookTimeout: 30_000 })

const SCRIPT = 'scripts/release.mjs'
const dir = mkdtempSync(join(tmpdir(), 'wivo-release-shared-'))
const RELEASES = join(dir, 'releases')
const FEED = join(dir, 'feed')
const SEEN = join(dir, 'seen.json')
const TRUST = join(dir, 'trust.json')
const V1 = '2.5.0'
const V2 = '2.5.1'
const file = (v: string) => `Wivo-Setup-${v}.exe`
const pkgName = (v: string) => `wivo-update-${v}.json`
const R2 = { WIVO_R2_ACCOUNT_ID: 'a'.repeat(32), WIVO_R2_BUCKET: 'wivo-updates', WIVO_R2_ACCESS_KEY_ID: 'A'.repeat(20), WIVO_R2_SECRET_ACCESS_KEY: 'b'.repeat(40) }
afterAll(() => { rmSync(dir, { recursive: true, force: true }) })

function pair() {
  const { privateKey, publicKey } = generateKeyPairSync('ed25519')
  const der = publicKey.export({ type: 'spki', format: 'der' })
  return {
    pem: privateKey.export({ type: 'pkcs8', format: 'pem' }) as string,
    pub: Buffer.from(der.subarray(der.length - 32)).toString('base64url'),
    sign: async (b: Uint8Array) => new Uint8Array(nodeSign(null, Buffer.from(b), privateKey)),
  }
}
const root = pair(), update = pair(), appKey = pair()
let roots: RootKey[]

const FAKE_YKMAN = join(dir, 'fake-ykman.mjs')
writeFileSync(FAKE_YKMAN, `
import { readFileSync, writeFileSync, appendFileSync } from 'node:fs'
import { createPrivateKey, sign } from 'node:crypto'
const [, , , , py, step, serial, inFile, outFile] = process.argv
const job = JSON.parse(readFileSync(inFile, 'utf8'))
appendFileSync(process.env.FAKE_SEEN, JSON.stringify({ step, serial, job }) + '\\n')
const keyOf = slot => slot === '9c' ? process.env.FAKE_UPDATE : process.env.FAKE_APP
const signed = job.statements.map(s => ({ id: s.id, signature_hex: sign(null, Buffer.from(s.hex, 'hex'), createPrivateKey(keyOf(s.slot))).toString('hex') }))
writeFileSync(outFile, JSON.stringify({ signed }))
`)

const env = (extra: Record<string, string> = {}) => {
  const e: Record<string, string | undefined> = {
    ...process.env, WIVO_YKMAN: FAKE_YKMAN, WIVO_RELEASE_ROOT: RELEASES, WIVO_RELEASE_FEED_DIR: FEED, WIVO_RELEASE_TEST_TRUST: TRUST,
    FAKE_SEEN: SEEN, FAKE_UPDATE: update.pem, FAKE_APP: appKey.pem, ...extra,
  }
  for (const k of Object.keys(R2)) if (!(k in extra)) delete e[k]
  return e
}
const run = (args: string[], extra: Record<string, string> = {}): string =>
  execFileSync(process.execPath, [SCRIPT, ...args], { encoding: 'utf8', env: env(extra), stdio: ['ignore', 'pipe', 'pipe'] })
function refusal(args: string[], extra: Record<string, string> = {}): string {
  try { run(args, extra) } catch (e) {
    const err = e as { status?: number; stdout?: string; stderr?: string }
    expect(err.status).not.toBe(0)
    return String(err.stdout ?? '') + String(err.stderr ?? '')
  }
  throw new Error('the tool did not refuse')
}
const seenAll = () => (existsSync(SEEN) ? readFileSync(SEEN, 'utf8').trim().split('\n').filter(Boolean).map(l => JSON.parse(l)) : [])
const payload = (token: string) => JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString('utf8'))
const listIn = (p: string) => JSON.parse(readFileSync(p, 'utf8'))
const b64 = (s: string) => Buffer.from(s, 'utf8').toString('base64')
const MIGRATIONS = { 'migrations/171_project_secrets.sql': 'select 1;', 'migrations/172_beta_channel.sql': 'select 2;' }

/** A shared build of `v`, as `npm run release -- --channel beta` leaves it in releases/wivo/<v>/. */
function makeShared(v: string) {
  const d = join(RELEASES, v)
  rmSync(d, { recursive: true, force: true })
  mkdirSync(d, { recursive: true })
  const bytes = Buffer.from(`pretend this is the shared installer, ${v}`)
  writeFileSync(join(d, file(v)), bytes)
  const sha512 = createHash('sha512').update(bytes).digest('base64')
  writeFileSync(join(d, 'latest.yml'), latestYml({ version: v, file: file(v), sha512, size: bytes.length, releaseDate: '2026-12-02T06:00:00Z' }))
  writeFileSync(join(d, 'release.json'), JSON.stringify({
    build: 'wivo', built_on: 'beta', version: v, file: file(v), blockmap: null, size: bytes.length, sha512,
    sha256: createHash('sha256').update(bytes).digest('hex'), commit: 'c'.repeat(40), branch: 'main', schema: '172_beta_channel.sql',
    new_migrations: [], first: true, previous: null, built_at: '2026-12-02T06:00:00Z',
  }))
  writeFileSync(join(d, 'database.json'), JSON.stringify({
    version: v, brings: Object.keys(MIGRATIONS), migrations: Object.keys(MIGRATIONS),
    files: { ...Object.fromEntries(Object.entries(MIGRATIONS).map(([p, t]) => [p, b64(t)])), 'checks/schema_check.sql': b64('select 1 where false;') },
  }))
}

/** The desktop's own check, as a shared-build desktop on `channel` runs it against the folder that plays updates.wivodent.com. */
const desktop = (v: string, over: Partial<ReleaseCheckDeps> = {}) => verifyDownloadedApp(join(RELEASES, v, file(v)), v, {
  pinned: roots, sources: [SHARED_SOURCE], floorPath: join(dir, `floor-${over.channel ?? 'beta'}.json`), now: () => new Date(),
  channel: 'beta', build: 'wivo', running: '2.4.9',
  fetch: (async (url, max) => {
    for (const c of ['stable', 'beta'] as const) {
      if (url === listAddress(SHARED_SOURCE, c)) {
        const p = join(FEED, c, 'updates.json')
        return existsSync(p) && readFileSync(p).length <= max ? new Uint8Array(readFileSync(p)) : null
      }
    }
    return null
  }) as Fetcher,
  ...over,
})

beforeAll(async () => {
  roots = [{ id: 'root-test', publicKey: root.pub }]
  const day = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString()
  const cert = (id: string, k: { pub: string }, purpose: 'update' | 'app') => encode('certificate', {
    v: 1, key_id: id, public_key: k.pub, purpose, not_before: day(-1), not_after: day(365), root_id: 'root-test',
  }, root.sign)
  writeFileSync(TRUST, JSON.stringify({ roots, certificates: [await cert('update-C-test', update, 'update'), await cert('app-C-test', appKey, 'app')] }))
  mkdirSync(FEED, { recursive: true })
})

describe('the shared channel: options', () => {
  it('--channel is stable or beta, and never with --clinic', () => {
    expect(refusal(['sign', '--channel', 'nightly'])).toMatch(/--channel must be stable or beta/)
    expect(refusal(['sign', '--channel', 'beta', '--clinic', 'dentiks'])).toMatch(/--clinic or --channel, not both/)
  })
})

describe('the first release, onto beta (M0)', () => {
  it('stable before beta: refused, nothing signed', () => {
    makeShared(V1)
    expect(refusal(['sign', '--channel', 'stable', '--release-version', V1, '--first'])).toMatch(/never signed onto beta/)
    expect(seenAll()).toEqual([])
  })

  it('nothing published on beta yet: --first is asked for', () => {
    expect(refusal(['sign', '--channel', 'beta', '--release-version', V1])).toMatch(/nothing is published at https:\/\/updates\.wivodent\.com\/beta\/.*--first/)
  })

  it('signed onto beta: the package (a first release always carries one), then the list and the statement for build wivo', async () => {
    run(['sign', '--channel', 'beta', '--release-version', V1, '--first'])
    const [m, l] = seenAll().slice(-2)
    expect(m.job.statements.map((x: { id: string }) => x.id)).toEqual(['manifest'])
    expect(l.job.statements.map((x: { id: string }) => x.id)).toEqual(['index', 'app'])
    const out = join(RELEASES, V1, 'beta')
    const list = listIn(join(out, 'updates.json'))
    expect(payload(list.index)).toMatchObject({ channel: 'beta', serial: 1, app: { version: V1, file: file(V1) } })
    expect(payload(list.app)).toMatchObject({ build: 'wivo', version: V1, schema: '172_beta_channel.sql' })
    const bytes = readFileSync(join(out, pkgName(V1)))
    const trust = await trustFrom(roots, [])
    expect(await checkPackage(JSON.parse(bytes.toString('utf8')), trust, new Date(), 'beta', bytes.length)).toMatchObject({ ok: true, manifest: { channel: 'beta' } })
    expect(await checkPackage(JSON.parse(bytes.toString('utf8')), trust, new Date(), 'stable', bytes.length)).toEqual({ ok: false, reason: 'wrong_channel' })
    // Nothing for the clinic flow: no phone branch, no gh.
    expect(existsSync(join(RELEASES, V1, 'updates.json'))).toBe(false)
  })

  it('publish without the R2 settings: refused, nothing uploaded', () => {
    expect(refusal(['publish', '--channel', 'beta', '--release-version', V1])).toMatch(/not configured: set WIVO_R2_ACCOUNT_ID/)
    expect(existsSync(join(FEED, 'beta'))).toBe(false)
  })

  it('publish with them: the version first, then the list, then latest.yml; read back; no permanent link from beta', () => {
    const out = run(['publish', '--channel', 'beta', '--release-version', V1], R2)
    const order = [...out.matchAll(/^upload (.+)$/gm)].map(m => m[1])
    expect(order).toEqual([`beta/${file(V1)}`, `beta/${pkgName(V1)}`, 'beta/updates.json', 'beta/latest.yml'])
    expect(out).toMatch(/Published: Wivo 2\.5\.0 on beta/)
    expect(out).not.toMatch(/git push/)
    expect(existsSync(join(FEED, 'Wivo-Setup.exe'))).toBe(false)
  })

  it("a beta desktop of the shared build takes it; a stable one, Dentiks's build and main's do not", async () => {
    expect(await desktop(V1)).toEqual({ ok: true, checked: true, schema: '172_beta_channel.sql' })
    expect(await desktop(V1, { channel: 'stable' })).toMatchObject({ ok: false })
    expect(await desktop(V1, { build: 'dentiks' })).toEqual({ ok: false, reason: 'wrong_build' })
    expect(await desktop(V1, { build: 'main' })).toEqual({ ok: false, reason: 'wrong_build' })
  })
})

describe('the same release onto stable (M3), after beta', () => {
  it('signed onto stable from the same files: its own list, its own package (stable\'s first)', async () => {
    run(['sign', '--channel', 'stable', '--release-version', V1, '--first'])
    const out = join(RELEASES, V1, 'stable')
    expect(payload(listIn(join(out, 'updates.json')).index)).toMatchObject({ channel: 'stable', serial: 1 })
    const bytes = readFileSync(join(out, pkgName(V1)))
    expect(await checkPackage(JSON.parse(bytes.toString('utf8')), await trustFrom(roots, []), new Date(), 'stable', bytes.length)).toMatchObject({ ok: true })
  })

  it('published: stable/ and the permanent Wivo-Setup.exe, last; a stable desktop takes it', async () => {
    const out = run(['publish', '--channel', 'stable', '--release-version', V1], R2)
    const order = [...out.matchAll(/^upload (.+)$/gm)].map(m => m[1])
    expect(order.at(-1)).toBe('Wivo-Setup.exe')
    expect(order.slice(-3, -1)).toEqual(['stable/updates.json', 'stable/latest.yml'])
    expect(readFileSync(join(FEED, 'Wivo-Setup.exe'))).toEqual(readFileSync(join(RELEASES, V1, file(V1))))
    expect(out).toContain('Download link: https://updates.wivodent.com/Wivo-Setup.exe')
    expect(await desktop(V1, { channel: 'stable' })).toMatchObject({ ok: true, checked: true })
  })
})

describe('the next release, with no new migration', () => {
  it('beta: no database package goes out, and the list keeps the earlier one', () => {
    makeShared(V2)
    run(['sign', '--channel', 'beta', '--release-version', V2])
    const out = join(RELEASES, V2, 'beta')
    expect(readdirSync(out).sort()).toEqual(['updates.json'])
    const index = payload(listIn(join(out, 'updates.json')).index)
    expect(index).toMatchObject({ channel: 'beta', serial: 2, app: { version: V2 } })
    expect(index.versions.map((e: { version: string }) => e.version)).toEqual([V1])
  })

  it('stable is refused until beta has published it', () => {
    expect(refusal(['sign', '--channel', 'stable', '--release-version', V2])).toMatch(/beta has 2\.5\.0, not 2\.5\.1/)
    run(['publish', '--channel', 'beta', '--release-version', V2], R2)
    run(['sign', '--channel', 'stable', '--release-version', V2])
    expect(payload(listIn(join(RELEASES, V2, 'stable', 'updates.json')).index)).toMatchObject({ channel: 'stable', serial: 2 })
  })

  it('a refreshed list per channel (--refresh): its own folder, its own serial', () => {
    run(['sign', '--channel', 'beta', '--refresh', '--days', '7'])
    run(['publish', '--channel', 'beta', '--refresh'], R2)
    expect(payload(listIn(join(FEED, 'beta', 'updates.json')).index)).toMatchObject({ channel: 'beta', serial: 3 })
    expect(existsSync(join(RELEASES, 'refresh-beta', 'updates.json'))).toBe(true)
    expect(existsSync(join(RELEASES, 'refresh'))).toBe(false)
  })
})
