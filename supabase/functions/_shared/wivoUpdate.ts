/**
 * wivo-update: each clinic's own updater (docs/ARCHITECTURE-INSTANCES.md 5b,
 * 5g; docs/DB-UPDATES-PLAN.md). Installed in the clinic's project at setup. It
 * checks Wivo's signed list and, on an approver's word with a fresh code,
 * installs a package's migrations in one transaction, then runs the read-only
 * checks.
 *
 * Two ways a project becomes an instance (has a ledger), each allowed once:
 *   - ADOPT (DB-UPDATES-PLAN 2.2): a database built by hand (Dentiks). The
 *     owner, with a fresh code, while no instance exists. The package's
 *     read-only checks run first and must return no rows (the database is
 *     exactly what the package's migrations build); then one ledger row per
 *     migration, with the signed package's sha256, mode `setup`, nothing run.
 *   - FIRST INSTALL (onboarding 6.3): an empty project. Only with the one-time
 *     setup secret (the function secret WIVO_SETUP_SECRET, set for setup and
 *     deleted after it) and only while the project has no table at all: every
 *     migration in order, then the ledger, the project's own secrets (Vault)
 *     and the scheduled jobs, in one transaction; then the read-only checks.
 *
 * Everything that decides is here, with the database connection and the
 * network passed in, so Vitest runs it against the real migrations (PGlite)
 * and made-up signed releases. ../wivo-update/index.ts only wires it up.
 *
 * The caller is trusted for one thing only, who they are, and the database
 * decides that (sql/120 update_approval, sql/170 adopt_approval). The version
 * they ask for is looked up in a list this function fetched and checked
 * itself, and every byte installed is checked against Wivo's signature first.
 *
 * The clinic's organisation row and its first owner (onboarding 6.3 step 6,
 * 6.5) are ./ownerClaim.ts, dispatched from handleUpdateRequest below.
 *
 * Not here yet: Edge Functions in a package (the functions token, 5c, phase
 * 1 slice 3), automatic installs (after Riga is running).
 */
import * as release from './generated/release.ts'
import type { Channel, Fetcher, Index, IndexEntry, Manifest, RootKey, SerialFloor, Trust } from './generated/release.ts'
import { claim, claimStatus, setupClinic, type ClaimAuth } from './ownerClaim.ts'
import { isUuid } from './generated/claimCode.ts'

export type { Fetcher }
export { limitedFetcher } from './generated/release.ts'

/** The project's own database connection (SUPABASE_DB_URL). */
export interface Db {
  query<T = Record<string, unknown>>(text: string, params?: unknown[]): Promise<{ rows: T[] }>
  /** A script of several statements without parameters: a migration. */
  exec(text: string): Promise<void>
  /** Everything inside stands or falls together. */
  transaction<T>(fn: (tx: Db) => Promise<T>): Promise<T>
}

export interface Updater {
  db: Db
  fetch: Fetcher
  /** release.PINNED_ROOTS: in the function's own code, never a table or a secret. */
  pinned: RootKey[]
  /** Where the signed list is published (sourcesFromEnv): tried in order. */
  sources: string[]
  /** The channel a new instance follows (adopt, first install). `stable` unless WIVO_CHANNEL says `test` or `beta`. */
  channel?: Channel
  /** This project's functions address (from SUPABASE_URL), for the scheduled jobs. */
  functionsUrl?: string | null
}

const utf8 = new TextDecoder('utf-8', { fatal: true })

const dbNow = async (db: Db): Promise<Date> =>
  new Date((await db.query<{ now: string | Date }>(`select now() as now`)).rows[0].now)

async function instanceChannel(db: Db): Promise<Channel | null> {
  const { rows } = await db.query<{ channel: Channel }>(`select channel from public.wivo_instance`)
  return rows[0]?.channel ?? null
}

/** The installed version: the highest package version in the ledger. Null before the first install. */
async function installedVersion(db: Db): Promise<string | null> {
  const { rows } = await db.query<{ v: string }>(`select distinct package_version as v from public.wivo_schema_migration`)
  return rows.map(r => r.v).sort(release.compareVersions).at(-1) ?? null
}

async function ledger(db: Db): Promise<release.LedgerRow[]> {
  return (await db.query<release.LedgerRow>(`select file, sha256 from public.wivo_schema_migration`)).rows
}

// ─── Where the list is read (DB-UPDATES-PLAN 2.3, decision 2) ────────────────

export type Env = (name: string) => string | undefined

/**
 * Where this project's `wivo-update` reads Wivo's signed list, from its
 * function secrets, exactly as the desktop of the same build reads it
 * (shared/release updateSourcesFor):
 *   WIVO_BUILD          the clinic's build id (`dentiks`), `wivo` (the shared
 *                       channel, updates.wivodent.com, onboarding 5), or `main`;
 *   WIVO_RELEASES_REPO  a clinic's releases repository (clinics/<id>.json);
 *                       not read for `wivo`.
 * Not a build id, or a clinic's build without a repository: no source, so
 * nothing is fetched and nothing installs. The address is not trusted (the
 * signatures, the channel and the serial floor are), so changing these
 * changes only where lists are fetched, never what is accepted. Which of the
 * shared channel's lists (stable or beta) is the instance's channel
 * (channelFromEnv, set once when the instance is made).
 */
export function sourcesFromEnv(env: Env): string[] {
  const build = env('WIVO_BUILD')?.trim()
  if (!release.isBuildId(build)) return []
  return release.updateSourcesFor(build, release.clinicReleaseSource(env('WIVO_RELEASES_REPO')?.trim()))
}

/**
 * The channel a new instance follows: `test` or `beta` only when WIVO_CHANNEL
 * says so, else `stable`. `beta` is the shared channel's (WIVO_BUILD=wivo,
 * onboarding 5.3) and needs sql/172 in the project; a clinic's own releases
 * publish only `stable`, so a `beta` instance there would find no list and
 * install nothing.
 */
export function channelFromEnv(env: Env): Channel {
  const v = env('WIVO_CHANNEL')?.trim()
  return v === 'test' || v === 'beta' ? v : 'stable'
}

/** `https://<ref>.supabase.co` → its functions address. Null for anything that isn't https. */
export function functionsUrlFromEnv(env: Env): string | null {
  const url = env('SUPABASE_URL')?.trim().replace(/\/+$/, '')
  return url && /^https:\/\/[a-z0-9.-]+(:\d{1,5})?$/.test(url) ? `${url}/functions/v1` : null
}

/** The project's public key, as the first install returns it (onboarding 6.2): a publishable or anon key, never a secret one. */
export function publishableKeyFromEnv(env: Env): string | null {
  const key = env('SUPABASE_ANON_KEY')?.trim()
  if (!key) return null
  if (/^sb_publishable_[A-Za-z0-9_-]{8,}$/.test(key)) return key
  const parts = key.split('.')
  if (parts.length !== 3) return null
  try {
    const payload = JSON.parse(utf8.decode(release.b64urlDecode(parts[1]) ?? new Uint8Array())) as { role?: unknown }
    return payload.role === 'anon' ? key : null
  } catch {
    return null
  }
}

// ─── The list ─────────────────────────────────────────────────────────────────

export type ListCheck =
  | { ok: true; index: Index; signedSha256: string; trust: Trust; source: string; stale: boolean }
  | { ok: false; reason: string; stale: boolean }

/** A list fetched and checked, not yet recorded: what a new instance records once it exists. */
type FetchedList =
  | { ok: true; index: Index; signedSha256: string; trust: Trust; source: string; certificates: string[]; revocations: string[] }
  | { ok: false; reason: string }

/** Refusals worth more than "unreachable" when several sources answered: the one that says the most. */
const tellingFirst = (reasons: string[]): string =>
  reasons.find(r => r !== 'unreachable' && r !== 'malformed') ?? reasons.find(r => r === 'malformed') ?? 'unreachable'

interface Seen { revocations: string[]; certificates: string[]; floor: SerialFloor }

/**
 * Each source in turn: the first list that checks out (5g): signed by a
 * certified key, not revoked, for this channel, unexpired by the database's
 * clock, and not older than one already accepted. `onRevocations` gets every
 * list's revocations before its check, so a revocation is kept even when the
 * list carrying it is refused.
 */
async function fetchList(u: Updater, channel: Channel, now: Date, seen: Seen,
  onRevocations: (tokens: string[]) => Promise<void> = async () => {}): Promise<FetchedList> {
  const reasons: string[] = []
  for (const source of u.sources) {
    const bytes = await u.fetch(release.listAddress(source, channel), release.MAX_INDEX_BYTES * 2)
    const list = bytes && release.parsePublishedList(bytes)
    if (!list) { reasons.push(bytes ? 'malformed' : 'unreachable'); continue }

    const listed = release.listedRevocations(list.index)
    await onRevocations(listed.filter(t => !seen.revocations.includes(t)))
    const trust = await release.trustFrom(u.pinned, [...seen.revocations, ...listed])
    const r = await release.checkIndex(list.index, [...new Set([...seen.certificates, ...list.certificates])], trust, now, channel, seen.floor)
    if (!r.ok) { reasons.push(r.reason); continue }
    return { ok: true, index: r.index, signedSha256: r.signedSha256, trust, source, certificates: list.certificates, revocations: listed }
  }
  return { ok: false, reason: u.sources.length === 0 ? 'no_source' : tellingFirst(reasons) }
}

/**
 * Fetches the list and checks it, then records the check, every new
 * revocation, and every new certificate that checks out. `by`: who asked, or
 * null for the project's own scheduled check.
 */
export async function checkList(u: Updater, by: string | null): Promise<ListCheck> {
  const channel = await instanceChannel(u.db)
  if (!channel) return { ok: false, reason: 'not_instance', stale: true }
  const now = await dbNow(u.db)
  const { rows: trusted } = await u.db.query<{ kind: string; token: string }>(`select kind, token from public.wivo_trust`)
  const seen: Seen = {
    revocations: trusted.filter(t => t.kind === 'revocation').map(t => t.token),
    certificates: trusted.filter(t => t.kind === 'certificate').map(t => t.token),
    floor: (await u.db.query<{ f: SerialFloor }>(`select public.wivo_update_floor() as f`)).rows[0].f,
  }
  const r = await fetchList(u, channel, now, seen, async tokens => {
    for (const token of tokens) await recordRevocation(u.db, u.pinned, token)
  })
  if (!r.ok) return { ok: false, reason: r.reason, stale: await recordCheck(u.db, by, 'refused', r.reason) }
  for (const token of r.certificates.filter(t => !seen.certificates.includes(t))) await recordCertificate(u.db, token, r.trust, now)
  const stale = await recordCheck(u.db, by, 'accepted', null, r.index, r.signedSha256)
  return { ok: true, index: r.index, signedSha256: r.signedSha256, trust: r.trust, source: r.source, stale }
}

/** A list fetched before the instance existed, recorded inside the transaction that creates it. */
async function recordFetchedList(db: Db, pinned: RootKey[], list: Extract<FetchedList, { ok: true }>, now: Date, by: string | null): Promise<void> {
  for (const token of list.revocations) await recordRevocation(db, pinned, token)
  for (const token of list.certificates) await recordCertificate(db, token, list.trust, now)
  await recordCheck(db, by, 'accepted', null, list.index, list.signedSha256)
}

/** A revocation signed by a pinned root (and not by the root it revokes) is kept for good. */
async function recordRevocation(db: Db, pinned: RootKey[], token: string): Promise<void> {
  const [r] = (await release.trustFrom(pinned, [token])).revocations
  if (r) await db.query(`select public.wivo_record_trust('revocation', $1, $2)`, [r.key_id, token])
}

/** A certificate a pinned root signed, valid now, for update or app keys, is kept for good. */
async function recordCertificate(db: Db, token: string, trust: Trust, now: Date): Promise<void> {
  for (const purpose of ['update', 'app'] as const) {
    const c = await release.checkCertificate(token, trust, purpose, now)
    if (c.ok) {
      await db.query(`select public.wivo_record_trust('certificate', $1, $2)`, [c.payload.key_id, token])
      return
    }
  }
}

async function recordCheck(db: Db, by: string | null, result: 'accepted' | 'refused', reason: string | null,
  index?: Index, sha256?: string): Promise<boolean> {
  const list = index ? JSON.stringify({ versions: index.versions, withdrawn: index.withdrawn, app: index.app ?? null }) : null
  const { rows } = await db.query<{ stale: boolean }>(
    `select public.wivo_record_check($1, $2, $3, $4, $5, $6, $7, $8::jsonb) as stale`,
    [by, result, reason?.slice(0, 100) ?? null, index?.key_id ?? null, index?.serial ?? null, sha256 ?? null, index?.expires ?? null, list])
  return rows[0].stale
}

// ─── The package ──────────────────────────────────────────────────────────────

type FetchedPackage =
  | { ok: true; sha: string; manifest: Manifest; texts: Map<string, string> }
  | { ok: false; reason: string; sha: string }

/**
 * The package a checked list names for `entry`: fetched to exactly its
 * listed size, its bytes exactly the listed sha256 (before it is parsed),
 * its manifest signed by a certified update key, every file as the manifest
 * says, no Edge Functions yet (5c), and every migration transaction-safe.
 */
async function fetchPackage(u: Updater, list: { index: Index; trust: Trust; source: string }, entry: IndexEntry, now: Date): Promise<FetchedPackage> {
  const bytes = await u.fetch(release.packageAddress(list.source, list.index.channel, entry.package), entry.size)
  if (!bytes) return { ok: false, reason: 'package_unreachable', sha: entry.sha256 }
  const sha = await release.sha256Hex(bytes)
  const listed = release.checkListed(list.index, entry.version, sha, bytes.length)
  if (!listed.ok) return { ok: false, reason: listed.reason, sha: entry.sha256 }
  let pkg: unknown
  try { pkg = JSON.parse(utf8.decode(bytes)) } catch { return { ok: false, reason: 'malformed', sha } }
  const checked = await release.checkPackage(pkg, list.trust, now, list.index.channel, bytes.length)
  if (!checked.ok) return { ok: false, reason: checked.reason, sha }
  if (checked.manifest.version !== entry.version) return { ok: false, reason: 'not_listed', sha }
  if (checked.manifest.files.some(f => f.path.startsWith('functions/'))) return { ok: false, reason: 'functions_not_yet', sha }
  const texts = new Map<string, string>()
  try {
    for (const [path, b] of checked.files) texts.set(path, utf8.decode(b))
  } catch {
    return { ok: false, reason: 'malformed', sha }
  }
  if ([...texts].some(([path, text]) => path.startsWith('migrations/') && !release.transactionSafe(text))) {
    return { ok: false, reason: 'not_transaction_safe', sha }
  }
  return { ok: true, sha, manifest: checked.manifest, texts }
}

const migrationsOf = (m: Manifest) => m.files.filter(f => f.path.startsWith('migrations/'))
const checksOf = (m: Manifest, texts: Map<string, string>): [string, string][] =>
  m.files.filter(f => f.path.startsWith('checks/')).map(f => [f.path, texts.get(f.path)!])

/** The newest version the list offers, not withdrawn. */
function newestEntry(index: Index): IndexEntry | null {
  const withdrawn = new Set(index.withdrawn.map(w => w.version))
  return [...index.versions].filter(e => !withdrawn.has(e.version)).sort((a, b) => release.compareVersions(b.version, a.version))[0] ?? null
}

/** The migration and the SQLSTATE only: an error's text can quote data. */
function failure(where: string, e: unknown): string {
  const code = (e as { code?: unknown }).code
  return `${where} ${typeof code === 'string' && /^[0-9A-Z]{5}$/.test(code) ? code : 'error'}`.slice(0, 200)
}

// ─── Installing ───────────────────────────────────────────────────────────────

export interface Approval {
  /** Null: the project's own scheduled job (automatic installs, not built yet), or a first install. */
  by: string | null
  mode: 'setup' | 'manual' | 'automatic'
}

export type Installed =
  | { ok: true; from: string | null; to: string; applied: string[]; checks: Record<string, number | string> }
  | { ok: false; reason: string }

class Refused extends Error {
  constructor(readonly reason: string) { super(reason) }
}

/**
 * A migration must run inside the install's one transaction (5b). The check
 * lives in shared/release, so the release tool refuses exactly what this
 * refuses (before signing), and this refuses it again before running.
 */
export const transactionSafe = release.transactionSafe

/**
 * Installs one version, as approved: the list fetched and checked again, the
 * package fetched, checked against the list and Wivo's signature, planned
 * against the ledger, then every migration and its ledger row in one
 * transaction. Then the read-only checks. Every attempt is recorded, with
 * who, from and to, the package hash, and the result.
 */
export async function install(u: Updater, version: string, who: Approval): Promise<Installed> {
  if (!release.isVersion(version)) return { ok: false, reason: 'bad_version' }
  const installed = await installedVersion(u.db)
  const refuse = async (reason: string, sha: string | null = null): Promise<Installed> => {
    await recordInstall(u.db, installed, version, sha, who, 'refused', reason, null)
    return { ok: false, reason }
  }
  if (installed === null) return refuse('not_set_up')

  const list = await checkList(u, who.by)
  if (!list.ok) return refuse(`list_${list.reason}`)
  const entry = list.index.versions.find(e => e.version === version)
  if (!entry) return refuse('not_listed')
  if (list.index.withdrawn.some(w => w.version === version)) return refuse('withdrawn', entry.sha256)
  const now = await dbNow(u.db)
  if (who.mode === 'automatic' && (entry.manual_only || Date.parse(entry.auto_after) > now.getTime())) {
    return refuse('not_automatic', entry.sha256)
  }

  const pkg = await fetchPackage(u, list, entry, now)
  if (!pkg.ok) return refuse(pkg.reason, pkg.sha)
  const { sha, manifest, texts } = pkg

  let current = 'install'
  let applied: string[] = []
  try {
    await u.db.transaction(async tx => {
      // Two approvers at once: the second waits, then plans against what the first installed.
      await tx.query(`select pg_advisory_xact_lock(hashtext('wivo-update'))`)
      const plan = release.planInstall(manifest, await installedVersion(tx), await ledger(tx))
      if (!plan.ok) throw new Refused(plan.reason)
      for (const m of plan.migrations) {
        current = m.path
        await tx.exec(texts.get(m.path)!)
        await tx.query(`select public.wivo_record_migration($1, $2, $3, $4, $5, $6)`, [m.path, m.sha256, version, sha, who.mode, who.by])
      }
      applied = plan.migrations.map(m => m.path)
    })
  } catch (e) {
    if (e instanceof Refused) return refuse(e.reason, sha)
    const reason = failure(current, e)
    await recordInstall(u.db, installed, version, sha, who, 'failed', reason, null)
    return { ok: false, reason }
  }

  // The API reads the new schema now, not at its next restart.
  await u.db.query(`notify pgrst, 'reload schema'`)
  const checks = await runChecks(u.db, checksOf(manifest, texts))
  await recordInstall(u.db, installed, version, sha, who, 'installed', null, checks)
  return { ok: true, from: installed, to: version, applied, checks }
}

/** Each read-only check in a read-only transaction of its own: per check, the rows it returned, or its SQLSTATE. */
async function runChecks(db: Db, checks: [string, string][]): Promise<Record<string, number | string>> {
  const out: Record<string, number | string> = {}
  for (const [path, text] of checks) {
    try {
      out[path] = await db.transaction(async tx => {
        await tx.query(`set transaction read only`)
        return (await tx.query(text)).rows.length
      })
    } catch (e) {
      const code = (e as { code?: unknown }).code
      out[path] = `error ${typeof code === 'string' && /^[0-9A-Z]{5}$/.test(code) ? code : ''}`.trim()
    }
  }
  return out
}

async function recordInstall(db: Db, from: string | null, to: string, sha: string | null, who: Approval,
  result: 'installed' | 'refused' | 'failed', reason: string | null, checks: Record<string, number | string> | null): Promise<void> {
  await db.query(`select public.wivo_record_install($1, $2, $3, $4, $5, $6, $7, $8::jsonb)`,
    [from, to, sha, who.mode, who.by, result, reason, checks ? JSON.stringify(checks) : null])
}

// ─── Adopting a database built by hand (DB-UPDATES-PLAN 2.2) ─────────────────

export type SetUp =
  | { ok: true; to: string; migrations: number; checks: Record<string, number | string> }
  | { ok: false; reason: string; checks?: Record<string, number | string> }

/**
 * Makes a database that was built by hand (Dentiks's) an instance, without
 * running anything: once, by its owner (the caller checked that, with a
 * fresh code), only while there is no instance and the ledger is empty.
 *
 * The version: the one asked for, else the newest the list offers. The
 * package's read-only checks run FIRST, each read-only, and must all return
 * no rows: the database is then exactly what the package's migrations build.
 * Then, in one transaction: the instance on this function's channel, claimed
 * for the owner's clinic; the list and its keys recorded; one ledger row per
 * migration in the package, with the signed manifest's sha256 for it, mode
 * `setup`; the job secret made in the Vault; the daily check scheduled; and
 * the adoption recorded in wivo_update_install (and the clinic's audit log).
 * Every refusal is recorded there too.
 */
export async function adopt(u: Updater, who: { by: string; clinic: string }, version: string | null): Promise<SetUp> {
  const approval: Approval = { by: who.by, mode: 'setup' }
  let to = version
  const refuse = async (reason: string, sha: string | null = null, checks: Record<string, number | string> | null = null): Promise<SetUp> => {
    // A refusal before any version is known has nothing to name; the function's log has it.
    if (to) await recordInstall(u.db, null, to, sha, approval, 'refused', reason, checks)
    return { ok: false, reason, ...(checks ? { checks } : {}) }
  }
  if (await instanceChannel(u.db) || (await ledger(u.db)).length > 0) return refuse('already_set_up')

  const channel = u.channel ?? 'stable'
  const now = await dbNow(u.db)
  // A new instance has seen nothing yet: it trusts the pinned roots only.
  const list = await fetchList(u, channel, now, { revocations: [], certificates: [], floor: {} })
  if (!list.ok) return refuse(`list_${list.reason}`)
  const entry = version ? list.index.versions.find(e => e.version === version) ?? null : newestEntry(list.index)
  if (!entry) return refuse('not_listed')
  to = entry.version
  if (list.index.withdrawn.some(w => w.version === entry.version)) return refuse('withdrawn', entry.sha256)
  const pkg = await fetchPackage(u, list, entry, now)
  if (!pkg.ok) return refuse(pkg.reason, pkg.sha)
  const { sha, manifest, texts } = pkg

  const checkFiles = checksOf(manifest, texts)
  if (checkFiles.length === 0) return refuse('no_checks', sha)
  const checks = await runChecks(u.db, checkFiles)
  if (Object.values(checks).some(n => n !== 0)) return refuse('checks_found_rows', sha, checks)

  const migrations = migrationsOf(manifest)
  try {
    await u.db.transaction(async tx => {
      await tx.query(`select pg_advisory_xact_lock(hashtext('wivo-update'))`)
      if (await instanceChannel(tx) || (await ledger(tx)).length > 0) throw new Refused('already_set_up')
      await tx.query(`select public.wivo_instance_create($1)`, [channel])
      await tx.query(`select public.wivo_instance_claim($1)`, [who.clinic])
      await recordFetchedList(tx, u.pinned, list, now, who.by)
      for (const m of migrations) {
        await tx.query(`select public.wivo_record_migration($1, $2, $3, $4, 'setup', $5)`, [m.path, m.sha256, entry.version, sha, who.by])
      }
      await tx.query(`select public.wivo_make_secrets($1, null, null)`, [u.functionsUrl ?? null])
      await tx.query(`select public.wivo_schedule_update_check()`)
      await recordInstall(tx, null, entry.version, sha, approval, 'installed', null, checks)
    })
  } catch (e) {
    if (e instanceof Refused) return refuse(e.reason, sha)
    const reason = failure('adopt', e)
    await recordInstall(u.db, null, entry.version, sha, approval, 'failed', reason, null)
    return { ok: false, reason }
  }
  return { ok: true, to: entry.version, migrations: migrations.length, checks }
}

// ─── The first install on an empty project (onboarding 6.3) ──────────────────

/**
 * sql/052 and sql/056 refuse to run until a person pastes a service key into
 * them (on purpose: a silent 401 every hour was worse). A first install has
 * no key to paste and must never be given one, so those two exact files get
 * this stand-in, which passes their check (`^eyJ`) and is no key at all.
 * wivo_first_install_finish (sql/171) removes it again, with the invoice job
 * sql/052 points at Wivo's old production project. Only this literal, only in
 * these two files; the ledger keeps the signed files' sha256.
 */
export const FIRST_INSTALL_STAND_IN = 'eyJ.wivo-first-install.no-key'
export const FIRST_INSTALL_EDITED = ['migrations/052_invoice_cron.sql', 'migrations/056_fix_cron_key.sql']

export function firstInstallText(path: string, text: string): string {
  return FIRST_INSTALL_EDITED.includes(path) ? text.replaceAll("'<SERVICE_ROLE_KEY>'", `'${FIRST_INSTALL_STAND_IN}'`) : text
}

/** An empty project: no table in `public` at all. */
async function isEmpty(db: Db): Promise<boolean> {
  const { rows } = await db.query<{ n: number | string }>(`select count(*)::int as n from pg_tables where schemaname = 'public'`)
  return Number(rows[0].n) === 0
}

/** The phone-push key pair, made here (in the clinic's project), never shown: P-256, base64url. */
export async function makePushKeys(): Promise<{ publicKey: string; privateKey: string }> {
  const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']) as CryptoKeyPair
  const raw = new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey))
  const jwk = await crypto.subtle.exportKey('jwk', pair.privateKey)
  if (!jwk.d) throw new Error('no private key')
  return { publicKey: release.b64urlEncode(raw), privateKey: jwk.d }
}

export type FirstInstalled =
  | { ok: true; to: string; applied: number; checks: Record<string, number | string> }
  | { ok: false; reason: string }

/**
 * Every migration of a signed package on an empty project, in order, in one
 * transaction with: the instance (no clinic yet: the owner claim comes
 * later), the list and its keys, one ledger row per migration (mode
 * `setup`), the project's own secrets in its Vault (job secret, push pair,
 * functions address: made here, never returned), and the scheduled jobs.
 * If anything fails, the project stays empty. Then the read-only checks,
 * recorded with the install.
 */
export async function firstInstall(u: Updater, version: string | null,
  pushKeys: () => Promise<{ publicKey: string; privateKey: string }> = makePushKeys): Promise<FirstInstalled> {
  if (!(await isEmpty(u.db))) return { ok: false, reason: 'not_empty' }
  const channel = u.channel ?? 'stable'
  const now = await dbNow(u.db)
  const list = await fetchList(u, channel, now, { revocations: [], certificates: [], floor: {} })
  if (!list.ok) return { ok: false, reason: `list_${list.reason}` }
  const entry = version ? list.index.versions.find(e => e.version === version) ?? null : newestEntry(list.index)
  if (!entry) return { ok: false, reason: 'not_listed' }
  if (list.index.withdrawn.some(w => w.version === entry.version)) return { ok: false, reason: 'withdrawn' }
  const pkg = await fetchPackage(u, list, entry, now)
  if (!pkg.ok) return { ok: false, reason: pkg.reason }
  const { sha, manifest, texts } = pkg
  const migrations = migrationsOf(manifest)
  if (migrations.length === 0) return { ok: false, reason: 'no_migrations' }
  const keys = await pushKeys()

  let current = 'setup'
  try {
    await u.db.transaction(async tx => {
      await tx.query(`select pg_advisory_xact_lock(hashtext('wivo-update'))`)
      if (!(await isEmpty(tx))) throw new Refused('not_empty')
      // Each migration starts as the SQL Editor would: as the owner, on the project's own search path.
      const { rows: [{ path: searchPath }] } = await tx.query<{ path: string }>(`select current_setting('search_path') as path`)
      for (const m of migrations) {
        current = m.path
        await tx.exec(firstInstallText(m.path, texts.get(m.path)!))
        await tx.exec('reset role')
        await tx.query(`select set_config('search_path', $1, false)`, [searchPath])
      }
      current = 'setup'
      await tx.query(`select public.wivo_instance_create($1)`, [channel])
      await recordFetchedList(tx, u.pinned, list, now, null)
      for (const m of migrations) {
        await tx.query(`select public.wivo_record_migration($1, $2, $3, $4, 'setup', null)`, [m.path, m.sha256, entry.version, sha])
      }
      await tx.query(`select public.wivo_make_secrets($1, $2, $3)`, [u.functionsUrl ?? null, keys.publicKey, keys.privateKey])
      await tx.query(`select public.wivo_first_install_finish()`)
    })
  } catch (e) {
    if (e instanceof Refused) return { ok: false, reason: e.reason }
    return { ok: false, reason: failure(current, e) }
  }

  await u.db.query(`notify pgrst, 'reload schema'`)
  const checks = await runChecks(u.db, checksOf(manifest, texts))
  await recordInstall(u.db, null, entry.version, sha, { by: null, mode: 'setup' }, 'installed', null, checks)
  return { ok: true, to: entry.version, applied: migrations.length, checks }
}

// ─── The request ──────────────────────────────────────────────────────────────

export type Rpc = (fn: string) => PromiseLike<{ data: unknown; error: unknown }>

export interface RequestDeps {
  updater: Updater
  /** The project's own service key (serviceAuth.ts). */
  isService: (authorization: string | null) => boolean
  /** As the caller, with their token: update_approval (sql/120), adopt_approval (sql/170). */
  asUser: Rpc
  /** WIVO_SETUP_SECRET: set for a first install only, and deleted after it. */
  setupSecret?: string | null
  /** The project's public key, returned after a first install (publishableKeyFromEnv). */
  publishableKey?: string | null
  /** The push key pair for a first install (makePushKeys). */
  pushKeys?: () => Promise<{ publicKey: string; privateKey: string }>
  /** Auth's admin API with the project's own service key, for the owner claim (ownerClaim.ts). */
  claimAuth?: ClaimAuth
  /**
   * WIVO_ADOPT_ORG: the organisation this project belongs to (clinics/<id>.json
   * orgId), set by Wivo at deploy. `adopt` binds the project's updates to the
   * caller's clinic for good, and any signed-in account without a clinic may
   * create one and own it (sql/014, sql/085), so the caller's clinic alone
   * proves nothing: adopt goes ahead only for this organisation, and not at
   * all without it (docs/SECURITY-REVIEW-2026-12.md H1).
   */
  adoptOrg?: string | null
}

export interface Answer {
  status: number
  body: Record<string, unknown>
}

const no = (status: number, error: string): Answer => ({ status, body: { ok: false, error } })

/** Same length and same characters, without stopping at the first difference. */
function safeEqual(a: string, b: string): boolean {
  let diff = a.length ^ b.length
  for (let i = 0; i < Math.max(a.length, b.length); i++) diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0)
  return diff === 0
}

const bearer = (authorization: string | null): string | null => /^Bearer ([^\s]+)$/.exec(authorization ?? '')?.[1] ?? null

/** The one-time setup secret: at least 32 characters, compared in constant time. None set: never. */
export function isSetupRequest(authorization: string | null, secret: string | null | undefined): boolean {
  const token = bearer(authorization)
  return !!secret && secret.length >= 32 && !!token && safeEqual(secret, token)
}

/** The project's own scheduled job, with the Vault's job secret (sql/171). False wherever there is none. */
export async function isJobRequest(db: Db, authorization: string | null): Promise<boolean> {
  const token = bearer(authorization)
  if (!token || token.length < 32 || token.length > 200) return false
  try {
    return (await db.query<{ ok: boolean }>(`select public.wivo_is_job_secret($1) as ok`, [token])).rows[0]?.ok === true
  } catch {
    return false
  }
}

const statusOf = (reason: string): number => (reason.includes(' ') ? 500 : 409)

/**
 *   { action: 'check' }                    the scheduled job (job secret or service key), or an approver
 *   { action: 'install', version }         an approver with a code under 5 minutes old
 *   { action: 'adopt', version? }          the owner with a code under 5 minutes old, while there is no instance
 *   { action: 'first_install', version? }  the one-time setup secret, on an empty project
 *   { action: 'setup_clinic', ... }        the one-time setup secret: the organisation row and the claim's hash (ownerClaim.ts)
 *   { action: 'claim_status', org }        anyone, before sign-in: may this clinic still be claimed?
 *   { action: 'claim', org, email, password, code }  anyone, before sign-in: the first owner (ownerClaim.ts)
 */
/** Every action this function answers. An older deployment answers `capabilities` with bad_request. */
export const ACTIONS = ['check', 'install', 'adopt', 'first_install', 'setup_clinic', 'claim_status', 'claim', 'capabilities']

export async function handleUpdateRequest(authorization: string | null, body: unknown, deps: RequestDeps): Promise<Answer> {
  const b = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>
  if (!ACTIONS.includes(b.action as string)) return no(400, 'bad_request')

  // What this deployment can do, so the app offers only that (Settings -> Updates hides
  // "Set up database updates" until the clinic's own function answers 'adopt' here).
  // No token: it names actions, nothing about the project.
  // 'adopt' only where it can go ahead: with the organisation it is for (adoptOrg).
  if (b.action === 'capabilities') {
    const actions = ACTIONS.filter(a => a !== 'capabilities' && (a !== 'adopt' || isUuid(deps.adoptOrg)))
    return { status: 200, body: { ok: true, actions } }
  }

  // The first owner (onboarding 6.5). The claim needs no token: the code is the proof, and the database decides.
  if (b.action === 'setup_clinic') {
    if (!isSetupRequest(authorization, deps.setupSecret)) return no(401, 'not_setup')
    return setupClinic(deps.updater.db, b)
  }
  if (b.action === 'claim_status') return claimStatus(deps.updater.db, b)
  if (b.action === 'claim') {
    if (!deps.claimAuth) return no(503, 'not_available')
    return claim(deps.updater.db, deps.claimAuth, b)
  }

  if (b.action === 'install' && !release.isVersion(b.version)) return no(400, 'bad_request')
  if ((b.action === 'adopt' || b.action === 'first_install') && b.version !== undefined && !release.isVersion(b.version)) {
    return no(400, 'bad_request')
  }
  const asked = typeof b.version === 'string' ? b.version : null

  if (b.action === 'first_install') {
    // Nothing else counts here: not a user, not the service key.
    if (!isSetupRequest(authorization, deps.setupSecret)) return no(401, 'not_setup')
    const r = await firstInstall(deps.updater, asked, deps.pushKeys)
    return r.ok
      ? { status: 200, body: { ok: true, to: r.to, applied: r.applied, checks: r.checks, publishable_key: deps.publishableKey ?? null } }
      : no(statusOf(r.reason), r.reason)
  }

  if (deps.isService(authorization) || await isJobRequest(deps.updater.db, authorization)) {
    if (b.action !== 'check') return no(403, 'not_approver')
    const r = await checkList(deps.updater, null)
    return { status: 200, body: { ok: r.ok, stale: r.stale, ...(r.ok ? { serial: r.index.serial } : { reason: r.reason }) } }
  }

  if (b.action === 'adopt') {
    if (!isUuid(deps.adoptOrg)) return no(503, 'not_available')
    let who: { user_id?: unknown; clinic_id?: unknown; owner?: unknown; fresh?: unknown; instance?: unknown } | null = null
    try {
      const { data, error } = await deps.asUser('adopt_approval')
      if (!error && data && typeof data === 'object') who = data as typeof who
    } catch { /* answered below */ }
    if (!who || typeof who.user_id !== 'string') return no(401, 'sign_in')
    if (who.owner !== true || typeof who.clinic_id !== 'string') return no(403, 'not_owner')
    // The owner of another clinic in this project (one they may have just made themselves): not this one.
    if (who.clinic_id.toLowerCase() !== deps.adoptOrg.toLowerCase()) return no(403, 'not_this_clinic')
    if (who.fresh !== true) return no(403, 'not_fresh')
    if (who.instance === true) return no(409, 'already_set_up')
    const r = await adopt(deps.updater, { by: who.user_id, clinic: who.clinic_id }, asked)
    return r.ok
      ? { status: 200, body: { ok: true, to: r.to, migrations: r.migrations, checks: r.checks } }
      : { status: statusOf(r.reason), body: { ok: false, error: r.reason, ...(r.checks ? { checks: r.checks } : {}) } }
  }

  let approval: { user_id?: unknown; approver?: unknown; fresh?: unknown } | null = null
  try {
    const { data, error } = await deps.asUser('update_approval')
    if (!error && data && typeof data === 'object') approval = data as typeof approval
  } catch { /* answered below */ }
  if (!approval || typeof approval.user_id !== 'string') return no(401, 'sign_in')
  const by = approval.user_id

  if (b.action === 'check') {
    if (approval.approver !== true) return no(403, 'not_approver')
    const r = await checkList(deps.updater, by)
    return { status: 200, body: { ok: r.ok, stale: r.stale, ...(r.ok ? { serial: r.index.serial } : { reason: r.reason }) } }
  }

  const version = b.version as string
  if (approval.approver !== true || approval.fresh !== true) {
    const reason = approval.approver !== true ? 'not_approver' : 'not_fresh'
    // Recorded only where there is an instance to record it against.
    if (await instanceChannel(deps.updater.db)) {
      await recordInstall(deps.updater.db, await installedVersion(deps.updater.db), version, null, { by, mode: 'manual' }, 'refused', reason, null)
    }
    return no(403, reason)
  }
  const r = await install(deps.updater, version, { by, mode: 'manual' })
  return r.ok
    ? { status: 200, body: { ok: true, from: r.from, to: r.to, applied: r.applied, checks: r.checks } }
    : no(statusOf(r.reason), r.reason)
}
