/**
 * How a project becomes an instance (wivoUpdate.ts adopt and firstInstall),
 * against the REAL migrations and the real read-only checks in PGlite, with
 * made-up keys signing made-up releases (docs/DB-UPDATES-PLAN.md 2.2;
 * docs/PLAN-SELF-SERVE-ONBOARDING.md 6.3).
 *
 * - Adopt (Dentiks's hand-built database): only the owner with a fresh code,
 *   only while there is no instance, only when the package's checks find
 *   nothing; one ledger row per migration with the signed package's sha256,
 *   nothing run; then the next package installs only what is new.
 * - The first install: only with the setup secret, only on an empty project;
 *   every migration, the ledger, the project's own secrets and jobs; the
 *   checks find nothing; refused once done.
 * - Where the list is read, from the function's secrets.
 */
import { describe, it, expect, beforeAll } from 'vitest'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { PGlite } from '@electric-sql/pglite'
import { emptyDb, freshDb, createTenant, migrationFiles, type Tenant } from '../../../sql/test/harness'
import * as release from './generated/release.ts'
import {
  FIRST_INSTALL_EDITED, FIRST_INSTALL_STAND_IN, channelFromEnv, firstInstallText, functionsUrlFromEnv, handleUpdateRequest,
  isSetupRequest, makePushKeys, publishableKeyFromEnv, sourcesFromEnv, type Db, type RequestDeps, type Updater,
} from './wivoUpdate.ts'

const SOURCE = 'https://updates.test/dentiks'
const SQL = join(__dirname, '..', '..', '..', 'sql')
const enc = new TextEncoder()
const day = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString()
const sha = (s: string) => release.sha256Hex(enc.encode(s))
/** What the release tool packs (scripts/release-lib.mjs PACKAGE_CHECKS). */
const CHECKS = ['schema_check.sql', 'trigger_check.sql', 'orphan_users.sql']

interface Key { id: string; publicKey: string; sign: release.Signer }
async function key(id: string): Promise<Key> {
  const pair = await crypto.subtle.generateKey({ name: 'Ed25519' }, true, ['sign', 'verify']) as CryptoKeyPair
  return {
    id,
    publicKey: release.b64urlEncode(new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey))),
    sign: async b => new Uint8Array(await crypto.subtle.sign({ name: 'Ed25519' }, pair.privateKey, new Uint8Array(b))),
  }
}

let root: Key, signing: Key
let cert: string
const files = new Map<string, Uint8Array>()
let serial = 0

/** Every real migration and the checks, as the release tool packs them. */
function realContents(extra: Record<string, string> = {}): Record<string, string> {
  const out: Record<string, string> = {}
  for (const f of migrationFiles()) out[`migrations/${f}`] = readFileSync(join(SQL, f), 'utf8')
  Object.assign(out, extra)
  for (const c of CHECKS) out[`checks/${c}`] = readFileSync(join(SQL, 'checks', c), 'utf8')
  return out
}

async function publishPackage(version: string, contents: Record<string, string>) {
  const manifestFiles = await Promise.all(Object.entries(contents).map(async ([path, text]) =>
    ({ path, sha256: await sha(text), size: enc.encode(text).length })))
  const manifest = await release.encode('manifest', {
    v: 1, key_id: signing.id, channel: 'stable', version, from_min: release.FROM_ANY, created_at: day(-1),
    manual_only: true, auto_after: day(7), files: manifestFiles,
  }, signing.sign)
  const pkg: release.UpdatePackage = {
    manifest, certificates: [cert],
    files: Object.fromEntries(Object.entries(contents).map(([p, t]) => [p, Buffer.from(t, 'utf8').toString('base64')])),
  }
  const bytes = enc.encode(JSON.stringify(pkg))
  const name = release.packageFileName(version)
  files.set(release.packageAddress(SOURCE, 'stable', name), bytes)
  return { version, package: name, sha256: await release.sha256Hex(bytes), size: bytes.length, manual_only: true, auto_after: day(7) }
}

async function publishList(versions: release.Index['versions']) {
  const index = await release.encode('index', {
    v: 1, key_id: signing.id, channel: 'stable', serial: ++serial, generated_at: day(0), expires: day(30),
    versions, withdrawn: [], revocations: [],
  }, signing.sign)
  files.set(release.listAddress(SOURCE, 'stable'), enc.encode(JSON.stringify({ index, certificates: [cert] })))
}

/** PGlite has no pg_cron or pg_net extension; the shim stands in for them (sql/test/harness.ts). */
const withoutExtensions = (sql: string) => sql.replace(/create extension if not exists (pg_cron|pg_net)\b[^;]*;/gi, '-- $&')

const asDb = (p: { query: PGlite['query']; exec: PGlite['exec'] }, txOf?: PGlite): Db => ({
  query: async (text, params) => ({ rows: (await p.query(text, params)).rows as never[] }),
  exec: async text => { await p.exec(withoutExtensions(text)) },
  transaction: fn => (txOf ?? (p as PGlite)).transaction(tx => fn(asDb(tx as never, undefined))),
})

const updater = (pg: PGlite, over: Partial<Updater> = {}): Updater => ({
  db: asDb(pg),
  fetch: async (url, max) => { const b = files.get(url); return b && b.length <= max ? b : null },
  pinned: [{ id: root.id, publicKey: root.publicKey }],
  sources: [SOURCE],
  channel: 'stable',
  functionsUrl: 'https://abcdefghijklmnopqrst.supabase.co/functions/v1',
  ...over,
})

const rows = async <T = Record<string, unknown>>(pg: PGlite, text: string, params: unknown[] = []) => (await pg.query<T>(text, params)).rows

beforeAll(async () => {
  ;[root, signing] = await Promise.all(['root-a', 'update-c'].map(key))
  cert = await release.encode('certificate', {
    v: 1, key_id: signing.id, public_key: signing.publicKey, purpose: 'update', not_before: day(-1), not_after: day(365), root_id: root.id,
  }, root.sign)
})

describe('adopting a database built by hand (Dentiks)', () => {
  let pg: PGlite
  let A: Tenant
  let pkg: Awaited<ReturnType<typeof publishPackage>>
  const approval = (a: Record<string, unknown> | null) => async () => ({ data: a, error: null })
  const deps = (a: Record<string, unknown> | null, adoptOrg: string | null = A.clinicId): RequestDeps =>
    ({ updater: updater(pg), isService: () => false, asUser: approval(a), adoptOrg })
  const owner = () => ({ user_id: A.ownerId, clinic_id: A.clinicId, owner: true, fresh: true, instance: false })

  beforeAll(async () => {
    // As Dentiks's database: every migration applied by hand, no ledger.
    pg = await freshDb()
    A = await createTenant(pg, 'Dentiks')
    pkg = await publishPackage('2.4.2', realContents())
    await publishList([pkg])
  }, 180_000)

  it('only the owner, with a fresh code, while there is no instance', async () => {
    expect(await handleUpdateRequest('Bearer x', { action: 'adopt' }, deps(null))).toEqual({ status: 401, body: { ok: false, error: 'sign_in' } })
    expect(await handleUpdateRequest('Bearer x', { action: 'adopt' }, deps({ ...owner(), user_id: A.workerId, owner: false })))
      .toEqual({ status: 403, body: { ok: false, error: 'not_owner' } })
    expect(await handleUpdateRequest('Bearer x', { action: 'adopt' }, deps({ ...owner(), fresh: false })))
      .toEqual({ status: 403, body: { ok: false, error: 'not_fresh' } })
    expect(await handleUpdateRequest('Bearer x', { action: 'adopt', version: 'newest' }, deps(owner())))
      .toEqual({ status: 400, body: { ok: false, error: 'bad_request' } })
    expect(await rows(pg, `select 1 from public.wivo_instance`)).toEqual([])
  })

  it('only for the organisation in WIVO_ADOPT_ORG: another clinic\'s owner, or no organisation set, is refused', async () => {
    // Any account without a clinic may make one and own it (sql/014, sql/085): a removed worker, say.
    const other = await createTenant(pg, 'Made by a removed worker')
    const stranger = { ...owner(), user_id: other.ownerId, clinic_id: other.clinicId }
    expect(await handleUpdateRequest('Bearer x', { action: 'adopt' }, deps(stranger)))
      .toEqual({ status: 403, body: { ok: false, error: 'not_this_clinic' } })
    // Nor the real owner, while the deployment names no organisation.
    expect(await handleUpdateRequest('Bearer x', { action: 'adopt' }, deps(owner(), null)))
      .toEqual({ status: 503, body: { ok: false, error: 'not_available' } })
    expect(await handleUpdateRequest('Bearer x', { action: 'adopt' }, deps(owner(), 'not-a-uuid')))
      .toEqual({ status: 503, body: { ok: false, error: 'not_available' } })
    expect(await rows(pg, `select 1 from public.wivo_instance`)).toEqual([])
    expect(await rows(pg, `select 1 from public.wivo_schema_migration`)).toEqual([])
  })

  it('refused, and nothing written, when the checks find the database is not what the package builds', async () => {
    await pg.exec(`create table public.wivo_drift_test (id int primary key)`)
    const r = await handleUpdateRequest('Bearer x', { action: 'adopt' }, deps(owner()))
    expect(r).toMatchObject({ status: 409, body: { ok: false, error: 'checks_found_rows' } })
    expect((r.body.checks as Record<string, number>)['checks/schema_check.sql']).toBeGreaterThan(0)
    expect(await rows(pg, `select 1 from public.wivo_instance`)).toEqual([])
    expect(await rows(pg, `select 1 from public.wivo_schema_migration`)).toEqual([])
    expect((await rows(pg, `select result, reason, mode, to_version from public.wivo_update_install order by id desc limit 1`))[0])
      .toEqual({ result: 'refused', reason: 'checks_found_rows', mode: 'setup', to_version: '2.4.2' })
    await pg.exec(`drop table public.wivo_drift_test`)
  }, 120_000)

  it('the owner adopts it: one ledger row per migration, the signed sha256, mode setup, nothing run', async () => {
    const before = (await rows<{ n: number }>(pg, `select count(*)::int as n from pg_proc`))[0].n
    const r = await handleUpdateRequest('Bearer x', { action: 'adopt' }, deps(owner()))
    const migrations = migrationFiles()
    expect(r).toMatchObject({ status: 200, body: { ok: true, to: '2.4.2', migrations: migrations.length } })
    expect(Object.values(r.body.checks as Record<string, number>)).toEqual([0, 0, 0])
    // Nothing ran: no function was made or dropped.
    expect((await rows<{ n: number }>(pg, `select count(*)::int as n from pg_proc`))[0].n).toBe(before)

    const ledger = await rows<{ file: string; sha256: string; mode: string; package_version: string; package_sha256: string; applied_by: string }>(
      pg, `select file, sha256, mode, package_version, package_sha256, applied_by from public.wivo_schema_migration order by file`)
    expect(ledger.map(l => l.file)).toEqual(migrations.map(f => `migrations/${f}`))
    for (const l of ledger) {
      expect(l.sha256).toBe(await sha(readFileSync(join(SQL, l.file.slice('migrations/'.length)), 'utf8')))
      expect(l).toMatchObject({ mode: 'setup', package_version: '2.4.2', package_sha256: pkg.sha256, applied_by: A.ownerId })
    }
    expect(await rows(pg, `select channel, org_id from public.wivo_instance`)).toEqual([{ channel: 'stable', org_id: A.clinicId }])
    expect((await rows(pg, `select result, mode, by_user, from_version, to_version from public.wivo_update_install order by id desc limit 1`))[0])
      .toEqual({ result: 'installed', mode: 'setup', by_user: A.ownerId, from_version: null, to_version: '2.4.2' })
    expect(await rows(pg, `select kind, key_id from public.wivo_trust`)).toEqual([{ kind: 'certificate', key_id: 'update-c' }])
    // In the clinic's own audit log.
    expect(await rows(pg, `select object from public.audit_log where action = 'update' and org_id = $1 and object = 'update:2.4.2'`, [A.clinicId]))
      .toHaveLength(1)
    // The job secret, made here; the daily check, scheduled.
    expect((await rows<{ s: string }>(pg, `select decrypted_secret as s from vault.decrypted_secrets where name = 'wivo_job_secret'`))[0].s)
      .toMatch(/^[0-9a-f]{64}$/)
    expect(await rows(pg, `select schedule from cron.job where jobname = 'wivo-update-check'`)).toEqual([{ schedule: '23 3 * * *' }])
    // No push keys at adopt: Dentiks's phones keep the key they subscribed with.
    expect(await rows(pg, `select 1 from vault.secrets where name like 'wivo_vapid%'`)).toEqual([])
  }, 120_000)

  it('cannot be done twice', async () => {
    expect(await handleUpdateRequest('Bearer x', { action: 'adopt' }, deps({ ...owner(), instance: true })))
      .toEqual({ status: 409, body: { ok: false, error: 'already_set_up' } })
    expect(await handleUpdateRequest('Bearer x', { action: 'adopt' }, deps(owner())))
      .toEqual({ status: 409, body: { ok: false, error: 'already_set_up' } })
  })

  it('the next package installs only what is new', async () => {
    const next = await publishPackage('2.4.3', realContents({ 'migrations/990_next_test.sql': 'create table public.wivo_next_test (id int);' }))
    await publishList([pkg, next])
    const r = await handleUpdateRequest('Bearer x', { action: 'install', version: '2.4.3' }, {
      updater: updater(pg), isService: () => false,
      asUser: async () => ({ data: { user_id: A.ownerId, approver: true, fresh: true }, error: null }),
    })
    expect(r).toMatchObject({ status: 200, body: { ok: true, from: '2.4.2', to: '2.4.3', applied: ['migrations/990_next_test.sql'] } })
    expect(await rows(pg, `select 1 from pg_tables where schemaname = 'public' and tablename = 'wivo_next_test'`)).toHaveLength(1)
  }, 120_000)

  it('the scheduled check proves itself with the job secret; a wrong one is nobody', async () => {
    const secret = (await rows<{ s: string }>(pg, `select decrypted_secret as s from vault.decrypted_secrets where name = 'wivo_job_secret'`))[0].s
    const job = (auth: string) => handleUpdateRequest(auth, { action: 'check' }, { updater: updater(pg), isService: () => false, asUser: approval(null) })
    expect(await job(`Bearer ${secret}`)).toMatchObject({ status: 200, body: { ok: true } })
    expect(await job(`Bearer ${'0'.repeat(64)}`)).toEqual({ status: 401, body: { ok: false, error: 'sign_in' } })
    expect(await handleUpdateRequest(`Bearer ${secret}`, { action: 'install', version: '2.4.3' },
      { updater: updater(pg), isService: () => false, asUser: approval(null) })).toEqual({ status: 403, body: { ok: false, error: 'not_approver' } })
  }, 60_000)

  it('the desktop reads whether its release\'s migration is installed (ledger_has)', async () => {
    expect(await rows(pg, `select public.ledger_has('990_next_test.sql') as a, public.ledger_has('migrations/171_project_secrets.sql') as b, public.ledger_has('999_none.sql') as c`))
      .toEqual([{ a: true, b: true, c: false }])
  })
})

describe('the first install on an empty project', () => {
  let pg: PGlite
  let pkg: Awaited<ReturnType<typeof publishPackage>>
  const SECRET = 's'.repeat(20) + 'etup-secret-for-the-test-only'
  const deps = (over: Partial<RequestDeps> = {}): RequestDeps => ({
    updater: updater(pg), isService: () => false, asUser: async () => ({ data: null, error: null }),
    setupSecret: SECRET, publishableKey: 'sb_publishable_testkey1234', ...over,
  })

  beforeAll(async () => {
    pg = await emptyDb()
    pkg = await publishPackage('2.4.2', realContents())
    await publishList([pkg])
  }, 120_000)

  it('nothing but the setup secret opens it', async () => {
    expect(await handleUpdateRequest(null, { action: 'first_install' }, deps())).toEqual({ status: 401, body: { ok: false, error: 'not_setup' } })
    expect(await handleUpdateRequest('Bearer wrong', { action: 'first_install' }, deps())).toEqual({ status: 401, body: { ok: false, error: 'not_setup' } })
    expect(await handleUpdateRequest(`Bearer ${SECRET}`, { action: 'first_install' }, deps({ setupSecret: null })))
      .toEqual({ status: 401, body: { ok: false, error: 'not_setup' } })
    expect(await handleUpdateRequest(`Bearer ${SECRET}`, { action: 'first_install' }, deps({ isService: () => true, setupSecret: undefined })))
      .toEqual({ status: 401, body: { ok: false, error: 'not_setup' } })
    // A short secret never counts, even when it matches.
    expect(isSetupRequest('Bearer short', 'short')).toBe(false)
    expect(isSetupRequest(`Bearer ${SECRET}`, SECRET)).toBe(true)
  })

  it('runs every migration, then the ledger, the project\'s own secrets and jobs; the checks find nothing', async () => {
    const r = await handleUpdateRequest(`Bearer ${SECRET}`, { action: 'first_install' }, deps())
    const migrations = migrationFiles()
    expect(r).toMatchObject({ status: 200, body: { ok: true, to: '2.4.2', applied: migrations.length, publishable_key: 'sb_publishable_testkey1234' } })
    expect(r.body.checks).toEqual(Object.fromEntries(CHECKS.map(c => [`checks/${c}`, 0])))

    expect((await rows<{ n: number }>(pg, `select count(*)::int as n from public.wivo_schema_migration where mode = 'setup' and applied_by is null and package_sha256 = $1`, [pkg.sha256]))[0].n)
      .toBe(migrations.length)
    expect(await rows(pg, `select channel, org_id from public.wivo_instance`)).toEqual([{ channel: 'stable', org_id: null }])
    expect((await rows(pg, `select result, mode, to_version from public.wivo_update_install`))).toEqual([{ result: 'installed', mode: 'setup', to_version: '2.4.2' }])

    const vault = Object.fromEntries((await rows<{ name: string; s: string }>(pg, `select name, decrypted_secret as s from vault.decrypted_secrets`)).map(v => [v.name, v.s]))
    expect(Object.keys(vault).sort()).toEqual(['wivo_functions_url', 'wivo_job_secret', 'wivo_vapid_private_key', 'wivo_vapid_public_key'])
    expect(vault.wivo_functions_url).toBe('https://abcdefghijklmnopqrst.supabase.co/functions/v1')
    expect(vault.wivo_job_secret).toMatch(/^[0-9a-f]{64}$/)
    expect(vault.wivo_vapid_public_key).toMatch(/^[A-Za-z0-9_-]{87}$/)
    expect(vault.wivo_vapid_private_key).toMatch(/^[A-Za-z0-9_-]{43}$/)
    // Nothing secret came back.
    expect(JSON.stringify(r.body)).not.toContain(vault.wivo_job_secret)
    expect(JSON.stringify(r.body)).not.toContain(vault.wivo_vapid_private_key)

    const jobs = Object.fromEntries((await rows<{ jobname: string; command: string }>(pg, `select jobname, command from cron.job`)).map(j => [j.jobname, j.command]))
    expect(jobs['wivo-send-invoices']).toBeUndefined() // sql/052's job, which calls Wivo's old production project
    expect(jobs['wivo-send-notifications']).toContain('wivo_job_secret')
    expect(jobs['wivo-send-notifications']).not.toContain('wivo_service_role_key')
    expect(jobs['wivo-update-check']).toContain('/wivo-update')
  }, 300_000)

  it('the apps read the project\'s own public push key', async () => {
    const pub = (await rows<{ s: string }>(pg, `select decrypted_secret as s from vault.decrypted_secrets where name = 'wivo_vapid_public_key'`))[0].s
    expect(await rows(pg, `select public.vapid_public_key() as k`)).toEqual([{ k: pub }])
    expect((await rows<{ k: { public: string } }>(pg, `select public.wivo_push_keys() as k`))[0].k.public).toBe(pub)
  })

  it('refused once done: the project is no longer empty', async () => {
    expect(await handleUpdateRequest(`Bearer ${SECRET}`, { action: 'first_install' }, deps())).toEqual({ status: 409, body: { ok: false, error: 'not_empty' } })
  })

  it('only sql/052 and 056 get the stand-in for a pasted key, and only that literal', () => {
    const dir = readdirSync(SQL).filter(f => /^\d{3}_.*\.sql$/.test(f))
    const placeholders = dir.filter(f => readFileSync(join(SQL, f), 'utf8').includes('<SERVICE_ROLE_KEY>')).map(f => `migrations/${f}`)
    expect(placeholders).toEqual(FIRST_INSTALL_EDITED)
    expect(firstInstallText('migrations/052_invoice_cron.sql', "v_key text := '<SERVICE_ROLE_KEY>';")).toBe(`v_key text := '${FIRST_INSTALL_STAND_IN}';`)
    expect(firstInstallText('migrations/100_other.sql', "'<SERVICE_ROLE_KEY>'")).toBe("'<SERVICE_ROLE_KEY>'")
  })
})

describe('a project that is not empty, and not a new one', () => {
  it('a database built by hand is never "first installed"', async () => {
    const pg = await freshDb()
    const r = await handleUpdateRequest('Bearer ' + 'k'.repeat(40), { action: 'first_install' }, {
      updater: updater(pg), isService: () => false, asUser: async () => ({ data: null, error: null }), setupSecret: 'k'.repeat(40),
    })
    expect(r).toEqual({ status: 409, body: { ok: false, error: 'not_empty' } })
    expect(await rows(pg, `select 1 from public.wivo_instance`)).toEqual([])
  }, 120_000)
})

describe('where wivo-update reads its list (its function secrets)', () => {
  const env = (vars: Record<string, string>) => (name: string) => vars[name]

  it('a clinic build reads its own releases, as its desktop does', () => {
    expect(sourcesFromEnv(env({ WIVO_BUILD: 'dentiks', WIVO_RELEASES_REPO: 'Wivodent/wivo-dentiks-releases' })))
      .toEqual(['https://github.com/Wivodent/wivo-dentiks-releases/releases/download'])
  })

  it('an unknown build, or a clinic build without a repository, or main\'s repository: no source', () => {
    expect(sourcesFromEnv(env({}))).toEqual([])
    expect(sourcesFromEnv(env({ WIVO_BUILD: 'Not A Build', WIVO_RELEASES_REPO: 'Wivodent/wivo-dentiks-releases' }))).toEqual([])
    expect(sourcesFromEnv(env({ WIVO_BUILD: 'dentiks' }))).toEqual([])
    expect(sourcesFromEnv(env({ WIVO_BUILD: 'dentiks', WIVO_RELEASES_REPO: 'Wivodent/Wivo' }))).toEqual([])
    expect(sourcesFromEnv(env({ WIVO_BUILD: 'main', WIVO_RELEASES_REPO: 'Wivodent/wivo-dentiks-releases' }))).toEqual(release.UPDATE_SOURCES)
  })

  it("WIVO_BUILD=wivo: the shared channel, whatever repository is set; Dentiks's secrets read exactly what they read before", () => {
    expect(sourcesFromEnv(env({ WIVO_BUILD: 'wivo' }))).toEqual(['https://updates.wivodent.com'])
    expect(sourcesFromEnv(env({ WIVO_BUILD: 'wivo', WIVO_RELEASES_REPO: 'Wivodent/wivo-dentiks-releases' }))).toEqual(['https://updates.wivodent.com'])
    expect(release.listAddress(sourcesFromEnv(env({ WIVO_BUILD: 'wivo' }))[0], channelFromEnv(env({ WIVO_CHANNEL: 'beta' }))))
      .toBe('https://updates.wivodent.com/beta/updates.json')
    expect(sourcesFromEnv(env({ WIVO_BUILD: 'dentiks', WIVO_RELEASES_REPO: 'Wivodent/wivo-dentiks-releases' })))
      .toEqual(['https://github.com/Wivodent/wivo-dentiks-releases/releases/download'])
  })

  it('the channel, the functions address and the public key, from the platform\'s values', () => {
    expect(channelFromEnv(env({}))).toBe('stable')
    expect(channelFromEnv(env({ WIVO_CHANNEL: 'test' }))).toBe('test')
    // The shared channel's beta (sql/172); anything else stays stable.
    expect(channelFromEnv(env({ WIVO_CHANNEL: 'beta' }))).toBe('beta')
    expect(channelFromEnv(env({ WIVO_CHANNEL: 'nightly' }))).toBe('stable')
    expect(functionsUrlFromEnv(env({ SUPABASE_URL: 'https://abc.supabase.co/' }))).toBe('https://abc.supabase.co/functions/v1')
    expect(functionsUrlFromEnv(env({ SUPABASE_URL: 'http://abc.supabase.co' }))).toBeNull()
    const part = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url')
    const jwt = (role: string) => `${part({ alg: 'HS256' })}.${part({ role })}.sig`
    expect(publishableKeyFromEnv(env({ SUPABASE_ANON_KEY: jwt('anon') }))).toBe(jwt('anon'))
    expect(publishableKeyFromEnv(env({ SUPABASE_ANON_KEY: jwt('service_role') }))).toBeNull()
    expect(publishableKeyFromEnv(env({ SUPABASE_ANON_KEY: 'sb_secret_abcdefghijkl' }))).toBeNull()
    expect(publishableKeyFromEnv(env({ SUPABASE_ANON_KEY: 'sb_publishable_abcdefghijkl' }))).toBe('sb_publishable_abcdefghijkl')
  })

  it('the push pair is a P-256 key, as the phones need it', async () => {
    const k = await makePushKeys()
    expect(k.publicKey).toMatch(/^[A-Za-z0-9_-]{87}$/)
    expect(k.privateKey).toMatch(/^[A-Za-z0-9_-]{43}$/)
  })
})
