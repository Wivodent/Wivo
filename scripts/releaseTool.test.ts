/**
 * The clinics' release tool (scripts/release.mjs, docs/RELEASE.md), for
 * Dentiks (clinics/dentiks.json), end to end
 * with made-up keys: a stand-in for `ykman` (WIVO_YKMAN) signs with test keys,
 * a stand-in for `gh` (WIVO_GH) "publishes" into a folder that plays the
 * public address (WIVO_RELEASE_FEED_DIR). Everything else is the real code:
 * the statements the key is asked to sign, the check before anything is
 * written, and the app's own check of what was published
 * (src/main/releaseCheck.ts verifyDownloadedApp).
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { execFileSync } from 'node:child_process'
import { createHash, generateKeyPairSync, sign as nodeSign } from 'node:crypto'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  checkListed, checkPackage, clinicReleaseSource, encode, listAddress, sha256Hex, signedText, statement, transactionSafe, trustFrom,
  type Fetcher, type RootKey,
} from '../shared/release/release'
import { ROOT_A_CERTIFICATES } from '../shared/release/certificates'
import { verifyDownloadedApp, type ReleaseCheckDeps } from '../src/main/releaseCheck'
import { checkReleaseMinimum } from '../src/main/releaseMinimum'
import {
  PACKAGE_CHECKS, appPayload, certificatePayload, databaseFiles, databasePlan, indexPayload, keysFor, latestYml, listDays, migrationFiles, migrationsAfter, minVersionOption, minimumLine,
  nextMinimum, uploadPlan, versionProblem,
// @ts-expect-error plain .mjs without types
} from './release-lib.mjs'
import { compareVersions, isVersion } from '../shared/release/release'

// These tests run the real tool as a child process (node, and git where it
// makes repositories), several times in one test. Alone each test takes well
// under a second, but in the full suite every worker is busy and starting a
// process can take several seconds; the default 5 s then fails a test that is
// correct (seen 2026-12-10: two timeouts, both passing alone). 30 s is the
// realistic bound under load, and a real hang still fails.
vi.setConfig({ testTimeout: 30_000, hookTimeout: 30_000 })

const SCRIPT = 'scripts/release.mjs'
const CLINIC = 'dentiks'
const REPO = 'Wivodent/wivo-dentiks-releases' // clinics/dentiks.json
const SOURCE = clinicReleaseSource(REPO) as string
const dir = mkdtempSync(join(tmpdir(), 'wivo-release-'))
const RELEASES = join(dir, 'releases')
const FEED = join(dir, 'feed')
const SEEN = join(dir, 'seen.json')
const GH_LOG = join(dir, 'gh.log')
const VERSION = '2.0.5'
const FILE = `Wivo-${CLINIC}-Setup-${VERSION}.exe`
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
const root = pair(), update = pair(), appKey = pair(), stranger = pair()
let roots: RootKey[]

// The stand-in ykman: setup-device.py `sign`'s file format, the test key of each slot.
const FAKE_YKMAN = join(dir, 'fake-ykman.mjs')
writeFileSync(FAKE_YKMAN, `
import { readFileSync, writeFileSync, appendFileSync } from 'node:fs'
import { createPrivateKey, sign } from 'node:crypto'
const [, , , , py, step, serial, inFile, outFile] = process.argv
const job = JSON.parse(readFileSync(inFile, 'utf8'))
appendFileSync(process.env.FAKE_SEEN, JSON.stringify({ py, step, serial, job }) + '\\n')
if (process.env.FAKE_MODE === 'refuse') { process.stderr.write('Refused (6982).\\n'); process.exit(2) }
const keyOf = slot => process.env.FAKE_MODE === 'wrongkey' ? process.env.FAKE_STRANGER : slot === '9c' ? process.env.FAKE_UPDATE : process.env.FAKE_APP
const signed = job.statements.map(s => ({ id: s.id, signature_hex: sign(null, Buffer.from(s.hex, 'hex'), createPrivateKey(keyOf(s.slot))).toString('hex') }))
writeFileSync(outFile, JSON.stringify({ signed }))
`)

// The stand-in gh: an upload lands in the folder that plays the public address.
const FAKE_GH = join(dir, 'fake-gh.mjs')
writeFileSync(FAKE_GH, `
import { appendFileSync, copyFileSync, existsSync, writeFileSync } from 'node:fs'
import { basename, join } from 'node:path'
const a = process.argv.slice(2)
appendFileSync(process.env.GH_LOG, JSON.stringify(a) + '\\n')
if (a[0] === '--version') process.exit(0)
const made = join(process.env.WIVO_RELEASE_FEED_DIR, '.release-made')
if (a[0] === 'release' && a[1] === 'view') process.exit(existsSync(made) ? 0 : 1)
if (a[0] === 'release' && a[1] === 'create') { writeFileSync(made, ''); process.exit(0) }
if (a[0] === 'release' && a[1] === 'upload') {
  for (const f of a.slice(3, a.indexOf('--repo'))) copyFileSync(f, join(process.env.WIVO_RELEASE_FEED_DIR, basename(f)))
  process.exit(0)
}
process.exit(3)
`)

const TRUST = join(dir, 'trust.json')
const env = (mode = 'ok') => ({
  ...process.env, WIVO_YKMAN: FAKE_YKMAN, WIVO_GH: FAKE_GH, WIVO_RELEASE_ROOT: RELEASES, WIVO_RELEASE_FEED_DIR: FEED,
  WIVO_RELEASE_TEST_TRUST: TRUST, FAKE_SEEN: SEEN, FAKE_MODE: mode, GH_LOG,
  FAKE_UPDATE: update.pem, FAKE_APP: appKey.pem, FAKE_STRANGER: stranger.pem,
})
function run(args: string[], mode = 'ok', clinic: string[] = ['--clinic', CLINIC]): string {
  return execFileSync(process.execPath, [SCRIPT, ...args, ...clinic], { encoding: 'utf8', env: env(mode), stdio: ['ignore', 'pipe', 'pipe'] })
}
function refusal(args: string[], mode = 'ok', clinic?: string[]): string {
  try { run(args, mode, clinic) } catch (e) {
    const err = e as { status?: number; stdout?: string; stderr?: string }
    expect(err.status).not.toBe(0)
    return String(err.stdout ?? '') + String(err.stderr ?? '')
  }
  throw new Error('the tool did not refuse')
}
const seen = () => readFileSync(SEEN, 'utf8').trim().split('\n').map(l => JSON.parse(l)).pop()

const installer = () => join(RELEASES, VERSION, FILE)
function makeRelease(over: Record<string, unknown> = {}) {
  rmSync(join(RELEASES, VERSION), { recursive: true, force: true })
  mkdirSync(join(RELEASES, VERSION), { recursive: true })
  const bytes = Buffer.from('pretend this is Dentiks\'s installer')
  writeFileSync(installer(), bytes)
  const sha512 = createHash('sha512').update(bytes).digest('base64')
  writeFileSync(join(RELEASES, VERSION, 'latest.yml'), latestYml({ version: VERSION, file: FILE, sha512, size: bytes.length, releaseDate: '2026-11-25T06:00:00Z' }))
  writeFileSync(join(RELEASES, VERSION, 'release.json'), JSON.stringify({
    build: CLINIC, version: VERSION, file: FILE, blockmap: null, size: bytes.length, sha512,
    sha256: createHash('sha256').update(bytes).digest('hex'), commit: 'a'.repeat(40), schema: '125_mail_quota.sql',
    new_migrations: [], first: true, previous: null, built_at: '2026-11-25T06:00:00Z', ...over,
  }))
}

/** The app's own check of what is in the feed folder, as a Dentiks desktop on `running` would run it. */
const appCheck = (over: Partial<ReleaseCheckDeps> = {}, listFile = join(FEED, 'updates.json')) => verifyDownloadedApp(installer(), VERSION, {
  pinned: roots, sources: [SOURCE], floorPath: join(dir, 'floor.json'), now: () => new Date(), channel: 'stable', build: CLINIC, running: '2.0.4',
  fetch: (async (url, max) => {
    if (url !== listAddress(SOURCE, 'stable')) return null
    const p = listFile
    return existsSync(p) && readFileSync(p).length <= max ? new Uint8Array(readFileSync(p)) : null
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

describe('signing a release (npm run release:sign -- --clinic dentiks)', () => {
  it('names the clinic, or refuses: no default clinic', () => {
    expect(refusal(['sign'], 'ok', [])).toMatch(/name the clinic: --clinic <id> \(clinics: .*dentiks/)
    expect(refusal(['sign'], 'ok', ['--clinic', 'riga'])).toMatch(/no clinic "riga"/)
  })

  it('refuses a release built for another clinic', () => {
    makeRelease({ build: 'other-clinic' })
    expect(refusal(['sign', '--release-version', VERSION])).toMatch(/was built for "other-clinic", not dentiks/)
  })

  it('refuses the first release without --first in the build, and a changed installer', () => {
    makeRelease({ first: false })
    expect(refusal(['sign', '--release-version', VERSION])).toMatch(/nothing is published/)
    makeRelease()
    writeFileSync(installer(), 'another file')
    expect(refusal(['sign', '--release-version', VERSION])).toMatch(/has changed since it was built/)
    expect(existsSync(join(RELEASES, VERSION, 'updates.json'))).toBe(false)
  })

  it('writes nothing when the key refuses, or when the signature is from another key', () => {
    makeRelease()
    expect(refusal(['sign', '--release-version', VERSION], 'refuse')).toMatch(/did not sign/)
    expect(refusal(['sign', '--release-version', VERSION], 'wrongkey')).toMatch(/does not verify against update-C-test/)
    expect(existsSync(join(RELEASES, VERSION, 'updates.json'))).toBe(false)
  })

  it('asks before signing a release that needs migrations, and refuses without a yes', () => {
    makeRelease({ new_migrations: ['126_x.sql'] })
    expect(refusal(['sign', '--release-version', VERSION])).toMatch(/apply them first/)
    expect(existsSync(join(RELEASES, VERSION, 'updates.json'))).toBe(false)
  })

  it('YubiKey C signs the list (slot 9c) and the statement (slot 82), and the app accepts the result', async () => {
    makeRelease({ new_migrations: ['126_x.sql'] })
    run(['sign', '--release-version', VERSION, '--migrations-applied'])
    const s = seen()
    expect(s.step).toBe('sign')
    expect(s.py).toMatch(/scripts[\\/]yubikey[\\/]setup-device\.py$/)
    expect(s.serial).toBe('38272295') // C
    expect(s.job.statements.map((x: { id: string; slot: string }) => [x.id, x.slot])).toEqual([['index', '9c'], ['app', '82']])
    expect(await appCheck({}, join(RELEASES, VERSION, 'updates.json'))).toEqual({ ok: true, checked: true, schema: '125_mail_quota.sql' })
  })

  it('the key signed exactly the bytes the app verifies', async () => {
    const list = JSON.parse(readFileSync(join(RELEASES, VERSION, 'updates.json'), 'utf8'))
    const asked = Object.fromEntries(seen().job.statements.map((x: { id: string; hex: string }) => [x.id, x.hex]))
    for (const [kind, token] of [['index', list.index], ['app', list.app]] as const) {
      const payloadB64 = token.split('.')[1]
      const expected = statement(kind, await sha256Hex(signedText(kind, payloadB64)))
      expect(asked[kind], kind).toBe(Buffer.from(expected).toString('hex'))
    }
    const app = JSON.parse(Buffer.from(list.app.split('.')[1], 'base64url').toString('utf8'))
    expect(app).toMatchObject({ build: CLINIC, version: VERSION, file: FILE, key_id: 'app-C-test', schema: '125_mail_quota.sql' })
    const index = JSON.parse(Buffer.from(list.index.split('.')[1], 'base64url').toString('utf8'))
    expect(index).toMatchObject({ channel: 'stable', serial: 1, key_id: 'update-C-test', app: { version: VERSION, file: FILE } })
    // 30 days unless --days says otherwise
    expect(Date.parse(index.expires) - Date.parse(index.generated_at)).toBe(30 * 86_400_000)
  })
})

describe('publishing it (npm run release:publish -- --clinic dentiks)', () => {
  it('uploads to the clinic\'s own repository, the list before latest.yml, and reads it back', () => {
    const out = run(['publish', '--release-version', VERSION])
    expect(out).toMatch(/Published: Wivo 2\.0\.5 for Dentiks/)
    expect(out).toContain(`https://github.com/${REPO}/releases/download/stable/${FILE}`)
    expect(out).toContain(`git push origin ${'a'.repeat(40)}:refs/heads/riga`) // its phoneBranch
    const calls = readFileSync(GH_LOG, 'utf8').trim().split('\n').map(l => JSON.parse(l) as string[])
    const uploads = calls.filter(c => c[1] === 'upload').map(c => c.slice(3, c.indexOf('--repo')).map(p => p.split(/[\\/]/).pop()))
    expect(uploads).toEqual([[FILE], ['updates.json'], ['latest.yml']])
    for (const c of calls.filter(c => c[0] === 'release')) {
      expect(c[c.indexOf('--repo') + 1]).toBe(REPO)
      expect(c).not.toContain('Wivodent/Wivo')
    }
    expect(calls.find(c => c[1] === 'create')).toEqual(expect.arrayContaining(['--title', 'Wivo for Dentiks']))
  })

  it('what is published installs on Dentiks\'s desktop, and on nothing else', async () => {
    expect((await appCheck()).ok).toBe(true)
    expect(await appCheck({ build: 'main' })).toEqual({ ok: false, reason: 'wrong_build' })
    expect(await appCheck({ build: 'another-clinic' })).toEqual({ ok: false, reason: 'wrong_build' })
    expect(await appCheck({ running: VERSION })).toEqual({ ok: false, reason: 'not_newer' })
    expect(await appCheck({ pinned: [{ id: 'root-test', publicKey: stranger.pub }] })).toMatchObject({ ok: false })
  })

  it('refuses a list whose signature was changed', () => {
    const p = join(RELEASES, VERSION, 'updates.json')
    const good = readFileSync(p, 'utf8')
    const list = JSON.parse(good)
    const sig = list.app.split('.')[2]
    list.app = `${list.app.split('.').slice(0, 2).join('.')}.${(sig[0] === 'A' ? 'B' : 'A') + sig.slice(1)}`
    writeFileSync(p, JSON.stringify(list))
    rmSync(join(FEED, 'updates.json'))
    expect(refusal(['publish', '--release-version', VERSION])).toMatch(/does not pass the app's own check \(bad_signature\)/)
    writeFileSync(p, good)
    run(['publish', '--release-version', VERSION])
  })

  it('the same version again is refused: it must rise', () => {
    makeRelease({ first: false })
    expect(refusal(['sign', '--release-version', VERSION])).toMatch(/the version must rise: 2\.0\.5 is published/)
  })
})

describe('a new list for the published release (--refresh)', () => {
  /** The release's own list (serial 1), as published before any refresh. */
  let original: Buffer
  beforeAll(() => { original = readFileSync(join(FEED, 'updates.json')) })

  it('one touch on the update key, the next serial, and the app still accepts it after the old one', async () => {
    rmSync(join(dir, 'floor.json'), { force: true })
    makeRelease() // the same bytes as published: the app checks them against the list
    expect((await appCheck()).ok).toBe(true) // remembers serial 1
    run(['sign', '--refresh', '--days', '7'])
    expect(seen().job.statements.map((x: { slot: string }) => x.slot)).toEqual(['9c'])
    run(['publish', '--refresh'])
    const index = JSON.parse(Buffer.from(JSON.parse(readFileSync(join(FEED, 'updates.json'), 'utf8')).index.split('.')[1], 'base64url').toString('utf8'))
    expect(index.serial).toBe(2)
    expect(Date.parse(index.expires) - Date.parse(index.generated_at)).toBe(7 * 86_400_000)
    expect((await appCheck()).ok).toBe(true)
  })

  it('--check after a refresh compares the published list with the refreshed one, and uploads nothing', () => {
    writeFileSync(join(RELEASES, VERSION, 'updates.json'), original) // the release's own list, still here
    const calls = () => readFileSync(GH_LOG, 'utf8').trim().split('\n').length
    const before = calls()
    const out = run(['publish', '--check', '--release-version', VERSION])
    expect(out).toContain(`releases/${CLINIC}/refresh/updates.json`)
    expect(out).toMatch(/Published, and the same as here\./)
    expect(run(['publish', '--refresh', '--check'])).toMatch(/Published, and the same as here\./)
    expect(calls()).toBe(before) // a check never uploads
    // A public list that is still the release's own is not the refreshed one.
    const refreshed = readFileSync(join(FEED, 'updates.json'))
    writeFileSync(join(FEED, 'updates.json'), original)
    expect(run(['publish', '--refresh', '--check'])).toMatch(/Not the same yet\./)
    writeFileSync(join(FEED, 'updates.json'), refreshed)
  })

  it('refuses a list valid for more than 30 days', () => {
    expect(refusal(['sign', '--refresh', '--days', '31'])).toMatch(/1 to 30/)
  })

  it('the build refuses --refresh and names the sign and publish commands, before it reads anything', () => {
    const out = refusal(['build', '--refresh'])
    expect(out).toMatch(/the build has no --refresh/)
    expect(out).toContain(`npm run release:sign -- --clinic ${CLINIC} --refresh`)
    expect(out).toContain(`npm run release:publish -- --clinic ${CLINIC} --refresh`)
    expect(out).toMatch(/RELEASE\.md §6 and §6a/)
  })
})

describe('the minimum version (--min-version, docs/RELEASE.md §6a)', () => {
  const published = () => JSON.parse(Buffer.from(JSON.parse(readFileSync(join(FEED, 'updates.json'), 'utf8')).index.split('.')[1], 'base64url').toString('utf8'))
  /** What a Dentiks desktop reads from the published list. */
  const desktopReads = (build = CLINIC) => checkReleaseMinimum({
    pinned: roots, sources: [SOURCE], channel: 'stable', build, now: () => new Date(),
    statePath: join(dir, `minimum-${build}.json`), floorPath: join(dir, `minimum-floor-${build}.json`),
    fetch: (async url => (url === listAddress(SOURCE, 'stable') ? new Uint8Array(readFileSync(join(FEED, 'updates.json'))) : null)) as Fetcher,
  })

  it('refuses a minimum above the published release, or one that is not a version: nothing is signed', () => {
    expect(refusal(['sign', '--refresh', '--min-version', '2.0.6'])).toMatch(/the minimum 2\.0\.6 is above the release 2\.0\.5/)
    expect(refusal(['sign', '--refresh', '--min-version', 'latest'])).toMatch(/--min-version must be x\.y\.z/)
  })

  it('a new list with a minimum: one touch, signed in the list, and the desktop takes it', async () => {
    const out = run(['sign', '--refresh', '--min-version', '2.0.5'])
    expect(out).toMatch(/Minimum version: 2\.0\.5 \(new\)/)
    expect(seen().job.statements.map((x: { label: string }) => x.label)).toEqual([expect.stringMatching(/minimum 2\.0\.5/)])
    run(['publish', '--refresh'])
    expect(published()).toMatchObject({ serial: 3, min_version: '2.0.5' })
    expect(await desktopReads()).toEqual({ changed: true, minimum: '2.0.5' })
    expect(await desktopReads('another-clinic')).toEqual({ refused: 'wrong_build' })
    expect((await appCheck()).ok).toBe(true) // the update itself still installs
  })

  it('the next list keeps it unless told otherwise; off takes it away', async () => {
    expect(run(['sign', '--refresh'])).toMatch(/Minimum version: 2\.0\.5 \(unchanged\)/)
    run(['publish', '--refresh'])
    expect(published()).toMatchObject({ serial: 4, min_version: '2.0.5' })
    expect(run(['sign', '--refresh', '--min-version', 'off'])).toMatch(/Minimum version: none \(was 2\.0\.5\)/)
    run(['publish', '--refresh'])
    expect(published().serial).toBe(5)
    expect(published()).not.toHaveProperty('min_version')
    expect(await desktopReads()).toEqual({ changed: true, minimum: null })
  })
})

describe('the parts', () => {
  it('the minimum: given, kept, removed, never above the release', () => {
    expect(minVersionOption(undefined, isVersion)).toBeUndefined()
    expect(minVersionOption('off', isVersion)).toBeNull()
    expect(minVersionOption('2.2.1', isVersion)).toBe('2.2.1')
    expect(() => minVersionOption('2.2', isVersion)).toThrow(/x\.y\.z/)
    const args = { appVersion: '2.2.1', compareVersions }
    expect(nextMinimum({ ...args, asked: undefined, previous: { min_version: '2.2.0' } })).toBe('2.2.0')
    expect(nextMinimum({ ...args, asked: undefined, previous: undefined })).toBeNull()
    expect(nextMinimum({ ...args, asked: null, previous: { min_version: '2.2.0' } })).toBeNull()
    expect(nextMinimum({ ...args, asked: '2.2.1', previous: null })).toBe('2.2.1')
    expect(() => nextMinimum({ ...args, asked: '2.3.0', previous: null })).toThrow(/above the release/)
    const base = { keyId: 'k', serial: 1, now: new Date(0), days: 30, app: { version: '2.2.1' }, previous: null }
    expect(indexPayload({ ...base, minVersion: '2.2.1' }).min_version).toBe('2.2.1')
    expect(indexPayload(base)).not.toHaveProperty('min_version')
    expect(minimumLine('2.2.1', { min_version: '2.2.0' })).toMatch(/2\.2\.1 \(was 2\.2\.0\)/)
  })

  it('YubiKey C and D: their update and app keys, from root A\'s certificates', () => {
    const payloads = ROOT_A_CERTIFICATES.map(certificatePayload)
    expect(keysFor('C', payloads)).toMatchObject({ update: { id: 'update-C-cfbcf4eb' }, app: { id: 'app-C-c17eb189' } })
    expect(keysFor('D', payloads)).toMatchObject({ update: { id: 'update-D-f02808a2' }, app: { id: 'app-D-22a3e357' } })
    expect(keysFor('A', payloads)).toBeNull()
  })

  it('latest.yml is electron-updater\'s feed for this one file', () => {
    expect(latestYml({ version: '2.0.5', file: FILE, sha512: 'abc==', size: 10, releaseDate: '2026-11-25T06:00:00Z' }))
      .toBe(`version: 2.0.5\nfiles:\n  - url: ${FILE}\n    sha512: abc==\n    size: 10\npath: ${FILE}\nsha512: abc==\nreleaseDate: '2026-11-25T06:00:00Z'\n`)
  })

  it('the migrations since the last release, by number', () => {
    const files = migrationFiles(['125_mail_quota.sql', '009_a.sql', 'README.md', '126_b.sql', '124_c.sql'])
    expect(files).toEqual(['009_a.sql', '124_c.sql', '125_mail_quota.sql', '126_b.sql'])
    expect(migrationsAfter(files, '124_c.sql')).toEqual(['125_mail_quota.sql', '126_b.sql'])
    expect(migrationsAfter(files, null)).toEqual([])
  })

  it('the version must rise; the list lives 1 to 30 days', () => {
    expect(versionProblem(null, '2.0.5', compareVersions)).toBeNull()
    expect(versionProblem('2.0.4', '2.0.5', compareVersions)).toBeNull()
    expect(versionProblem('2.0.5', '2.0.5', compareVersions)).toMatch(/must rise/)
    expect(versionProblem('2.0.10', '2.0.9', compareVersions)).toMatch(/must rise/)
    expect(listDays(undefined)).toBe(30)
    expect(listDays('30')).toBe(30)
    expect(() => listDays('31')).toThrow()
    expect(() => listDays('0')).toThrow()
  })

  it('uploads the installer, then the list, then latest.yml, always to the clinic\'s repository', () => {
    const plan = uploadPlan({ installer: 'a.exe', blockmap: 'a.exe.blockmap', list: 'updates.json', feed: 'latest.yml', repo: REPO }) as string[][]
    expect(plan.map(c => c.slice(3, c.indexOf('--repo')))).toEqual([['a.exe', 'a.exe.blockmap'], ['updates.json'], ['latest.yml']])
    for (const c of plan) expect(c.slice(-3)).toEqual(['--repo', REPO, '--clobber'])
    expect(() => uploadPlan({ installer: 'a.exe', blockmap: null, list: 'u', feed: 'l' })).toThrow()
  })

  it('a release statement always names its clinic', () => {
    const base = { keyId: 'app-C-test', version: '2.0.5', file: FILE, sha512: 'x', size: 1, now: new Date(0) }
    expect(appPayload({ ...base, build: CLINIC }).build).toBe(CLINIC)
    expect(() => appPayload(base)).toThrow()
    expect(() => appPayload({ ...base, build: 'main' })).toThrow()
  })
})

describe('a database package (docs/RELEASE.md §5, docs/DB-UPDATES-PLAN.md)', () => {
  const V = '2.0.6'
  const FILE6 = `Wivo-${CLINIC}-Setup-${V}.exe`
  const DIR6 = join(RELEASES, V)
  const PKG = `wivo-update-${V}.json`
  const b64 = (s: string) => Buffer.from(s, 'utf8').toString('base64')
  const seenAll = () => readFileSync(SEEN, 'utf8').trim().split('\n').map(l => JSON.parse(l))

  function makeRelease6(migrations: Record<string, string>) {
    rmSync(DIR6, { recursive: true, force: true })
    mkdirSync(DIR6, { recursive: true })
    const bytes = Buffer.from('pretend this is the installer of Dentiks, 2.0.6')
    writeFileSync(join(DIR6, FILE6), bytes)
    const sha512 = createHash('sha512').update(bytes).digest('base64')
    writeFileSync(join(DIR6, 'latest.yml'), latestYml({ version: V, file: FILE6, sha512, size: bytes.length, releaseDate: '2026-12-02T06:00:00Z' }))
    writeFileSync(join(DIR6, 'release.json'), JSON.stringify({
      build: CLINIC, version: V, file: FILE6, blockmap: null, size: bytes.length, sha512,
      sha256: createHash('sha256').update(bytes).digest('hex'), commit: 'b'.repeat(40), schema: '171_project_secrets.sql',
      new_migrations: [], first: false, previous: null, built_at: '2026-12-02T06:00:00Z',
      database: { package: PKG, brings: ['migrations/171_project_secrets.sql'] },
    }))
    const files = { ...Object.fromEntries(Object.entries(migrations).map(([p, t]) => [p, b64(t)])), 'checks/schema_check.sql': b64('select 1 where false;') }
    writeFileSync(join(DIR6, 'database.json'), JSON.stringify({
      version: V, brings: ['migrations/171_project_secrets.sql'], note: 'Signed database updates.', migrations: Object.keys(migrations), files,
    }))
  }

  it('a migration that would end the transaction is refused before anything is signed', () => {
    makeRelease6({ 'migrations/170_db_packages.sql': 'select 1;', 'migrations/171_project_secrets.sql': 'create table t (x int);\ncommit;' })
    const before = seenAll().length
    expect(refusal(['sign', '--release-version', V])).toMatch(/not transaction-safe: migrations\/171_project_secrets\.sql/)
    expect(seenAll().length).toBe(before) // the key was never asked
    expect(existsSync(join(DIR6, 'updates.json'))).toBe(false)
    expect(existsSync(join(DIR6, PKG))).toBe(false)
  })

  it('the update key signs the manifest first, then the list names the signed package\'s exact bytes', async () => {
    makeRelease6({ 'migrations/170_db_packages.sql': 'select 1;', 'migrations/171_project_secrets.sql': 'create table t (x int);' })
    run(['sign', '--release-version', V])
    const [manifestCall, listCall] = seenAll().slice(-2)
    expect(manifestCall.job.statements.map((x: { id: string; slot: string }) => [x.id, x.slot])).toEqual([['manifest', '9c']])
    expect(listCall.job.statements.map((x: { id: string; slot: string }) => [x.id, x.slot])).toEqual([['index', '9c'], ['app', '82']])

    const bytes = readFileSync(join(DIR6, PKG))
    const pkg = JSON.parse(bytes.toString('utf8'))
    // The bytes the key signed are the bytes wivo-update verifies.
    const payloadB64 = pkg.manifest.split('.')[1]
    expect(manifestCall.job.statements[0].hex).toBe(Buffer.from(statement('manifest', await sha256Hex(signedText('manifest', payloadB64)))).toString('hex'))
    const checked = await checkPackage(pkg, await trustFrom(roots, []), new Date(), 'stable', bytes.length)
    expect(checked.ok).toBe(true)
    if (!checked.ok) return
    expect(checked.manifest).toMatchObject({ version: V, channel: 'stable', key_id: 'update-C-test', from_min: '0.0.0', manual_only: true })
    expect(checked.manifest.files.map(f => f.path)).toEqual(['migrations/170_db_packages.sql', 'migrations/171_project_secrets.sql', 'checks/schema_check.sql'])

    const list = JSON.parse(readFileSync(join(DIR6, 'updates.json'), 'utf8'))
    const index = JSON.parse(Buffer.from(list.index.split('.')[1], 'base64url').toString('utf8'))
    const sha = createHash('sha256').update(bytes).digest('hex')
    expect(index.versions).toEqual([{
      version: V, package: PKG, sha256: sha, size: bytes.length, manual_only: true, auto_after: checked.manifest.auto_after,
      note: 'Signed database updates.', migrations: ['migrations/171_project_secrets.sql'],
    }])
    expect(checkListed(index, V, sha, bytes.length)).toMatchObject({ ok: true })
  })

  it('publishes the package before the list that names it, and reads both back', () => {
    writeFileSync(GH_LOG, '')
    run(['publish', '--release-version', V])
    const uploads = readFileSync(GH_LOG, 'utf8').trim().split('\n').map(l => JSON.parse(l) as string[])
      .filter(c => c[1] === 'upload').map(c => c.slice(3, c.indexOf('--repo')).map(p => p.split(/[\\/]/).pop()))
    expect(uploads).toEqual([[FILE6], [PKG], ['updates.json'], ['latest.yml']])
    expect(readFileSync(join(FEED, PKG)).equals(readFileSync(join(DIR6, PKG)))).toBe(true)
  })

  it('a refreshed list keeps the package, and a second package of the same version is refused', () => {
    run(['sign', '--refresh'])
    run(['publish', '--refresh'])
    const index = JSON.parse(Buffer.from(JSON.parse(readFileSync(join(FEED, 'updates.json'), 'utf8')).index.split('.')[1], 'base64url').toString('utf8'))
    expect(index.versions.map((e: { version: string }) => e.version)).toEqual([V])
    expect(() => indexPayload({ keyId: 'k', serial: 9, now: new Date(), days: 30, app: {}, previous: index, database: { version: V } })).toThrow(/published once/)
  })
})

describe('database packages: the parts', () => {
  it('a package only when a migration is not in any listed package yet, or when asked for', () => {
    const migrations = ['168_a.sql', '169_b.sql', '170_c.sql', '171_d.sql']
    // The first package: what came after the published release's schema.
    expect(databasePlan({ previous: { versions: [] }, migrations, publishedSchema: '169_b.sql' })).toEqual({ brings: ['migrations/170_c.sql', 'migrations/171_d.sql'] })
    expect(databasePlan({ previous: { versions: [] }, migrations, publishedSchema: '171_d.sql' })).toBeNull()
    expect(databasePlan({ previous: { versions: [] }, migrations, publishedSchema: '171_d.sql', force: true })).toEqual({ brings: [] })
    // Later: after the newest listed package's last migration.
    const previous = { versions: [
      { version: '2.4.2', migrations: ['migrations/170_c.sql'] },
      { version: '2.4.10', migrations: ['migrations/171_d.sql'] },
    ] }
    expect(databasePlan({ previous, migrations, publishedSchema: '169_b.sql' })).toBeNull()
    expect(databasePlan({ previous, migrations: [...migrations, '172_e.sql'], publishedSchema: '169_b.sql' })).toEqual({ brings: ['migrations/172_e.sql'] })
    expect(databasePlan({ previous: undefined, migrations, publishedSchema: null })).toBeNull()
  })

  it('every migration in order and the three checks; a transaction-ending one refused, by name', () => {
    const disk: Record<string, string> = {
      'sql/002_b.sql': 'select 2;', 'sql/001_a.sql': 'select 1;', 'sql/README.md': '#',
      'sql/checks/schema_check.sql': 's', 'sql/checks/trigger_check.sql': 't', 'sql/checks/orphan_users.sql': 'o',
    }
    const io = { sqlDir: 'sql', transactionSafe, read: (p: string) => Buffer.from(disk[p.replace(/\\/g, '/')]), list: () => ['002_b.sql', '001_a.sql', 'README.md'] }
    const packed = databaseFiles(io)
    expect(packed.migrations).toEqual(['migrations/001_a.sql', 'migrations/002_b.sql'])
    expect(Object.keys(packed.files)).toEqual(['migrations/001_a.sql', 'migrations/002_b.sql', ...PACKAGE_CHECKS.map((c: string) => `checks/${c}`)])
    disk['sql/002_b.sql'] = 'vacuum;'
    expect(() => databaseFiles(io)).toThrow(/not transaction-safe: 002_b\.sql/)
  })

  it('the checks it carries exist (production_check and the reports are left out)', () => {
    expect(PACKAGE_CHECKS).toEqual(['schema_check.sql', 'trigger_check.sql', 'orphan_users.sql'])
    for (const c of PACKAGE_CHECKS) expect(existsSync(join('sql', 'checks', c)), c).toBe(true)
  })

  it('the package goes up after the installer and before the list', () => {
    const plan = uploadPlan({ installer: 'a.exe', blockmap: null, pkg: 'wivo-update-2.0.6.json', list: 'updates.json', feed: 'latest.yml', repo: REPO }) as string[][]
    expect(plan.map(c => c.slice(3, c.indexOf('--repo')))).toEqual([['a.exe'], ['wivo-update-2.0.6.json'], ['updates.json'], ['latest.yml']])
  })

  it('every migration in sql/ today goes into a package', () => {
    expect(() => databaseFiles({ sqlDir: 'sql', transactionSafe })).not.toThrow()
  })
})
