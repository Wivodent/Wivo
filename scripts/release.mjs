#!/usr/bin/env node
/**
 * A clinic's signed desktop releases (docs/RELEASE.md), and the shared
 * build's on the shared channel (docs/UPDATES-CHANNEL.md). The clinic is named
 * on every command and everything about it comes from clinics/<id>.json
 * (clinics/README.md): its releases repository, its build id, its phone
 * branch. Run by Kevin on his Windows machine, never in CI. Three steps, each
 * its own command:
 *
 *   npm run release -- --clinic dentiks            build the installer (scripts/build-clinic.mjs)
 *                                                  and releases/<id>/<version>/: the installer,
 *                                                  latest.yml, release.json. Nothing signed.
 *   npm run release:sign -- --clinic dentiks       YubiKey C (PIN once, two touches) signs the list
 *     [--yubikey D] [--days 30]                    and the release statement; both are checked with
 *                                                  the app's own code before updates.json is written.
 *   npm run release:publish -- --clinic dentiks    uploads them to the clinic's repository (gh, Kevin's
 *                                                  sign-in) and reads them back from the public address.
 *
 *   release:sign -- --clinic <id> --refresh        a new list for the published release (one touch)
 *   release:publish -- --clinic <id> --refresh     publishes that list
 *   release:publish -- --clinic <id> --check       only reads back what is published (after a
 *                                                  --refresh, against the refreshed list)
 *   release:publish -- --clinic <id> --refresh --check   only reads back the refreshed list
 *
 * `--min-version x.y.z` on the build, or on sign (also with --refresh): the oldest
 *   desktop that may still save (docs/RELEASE.md §6a); `off` removes it. Not given:
 *   the published minimum stays.
 * `--first` on the build and sign steps: nothing is published yet.
 *
 * DATABASE PACKAGES (docs/RELEASE.md §5, docs/DB-UPDATES-PLAN.md): when the
 * release has migrations no published package has, the build also packs
 * `database.json` (every migration in sql/ and the read-only checks; a
 * migration that would end the install's transaction is refused, never
 * stripped), and sign has the update key sign its manifest first (a third
 * touch, in its own PIN round, because the list names the signed package's
 * exact bytes), then writes `wivo-update-<version>.json` and lists it.
 * `--database` on the build: a package even when nothing is new (the
 * baseline a hand-built database adopts). `--note "…"`: what the approvers
 * read (optional).
 * `--release-version x.y.z` on sign and publish: another version than package.json's.
 *
 * THE SHARED CHANNEL (docs/UPDATES-CHANNEL.md, PLAN-SELF-SERVE-ONBOARDING §5):
 * `--channel stable|beta` instead of `--clinic <id>`. The build id is `wivo`
 * (scripts/build-shared.mjs: no clinic inside), built from `main` or a hotfix
 * branch, kept in releases/wivo/<version>/. Each channel has its own list:
 *   npm run release -- --channel beta             build (always packs the database; the
 *                                                 channel's list decides at sign whether it goes out)
 *   npm run release:sign -- --channel beta        sign onto beta (releases/wivo/<v>/beta/)
 *   npm run release:publish -- --channel beta     upload to R2 (scripts/r2.mjs: only with WIVO_R2_*
 *                                                 set), then read back from updates.wivodent.com
 *   release:sign / release:publish -- --channel stable   the same files onto stable, only after beta
 *                                                 has them (release-lib promotionProblem); stable
 *                                                 also gets the permanent Wivo-Setup.exe
 * `--first` on build and sign when nothing is published on that channel yet.
 * (In PowerShell npm may drop the `--`; the options still arrive, scripts/clinic-config.mjs cliOptions.)
 *
 * It reads no secret and holds none: the private keys stay on the YubiKeys,
 * and gh keeps its own sign-in. For the tests (scripts/releaseTool.test.ts),
 * and only when WIVO_YKMAN names a stand-in: WIVO_RELEASE_TEST_TRUST (made-up
 * roots and certificates), WIVO_RELEASE_FEED_DIR (a folder instead of the
 * network), WIVO_RELEASE_ROOT (instead of releases/<id>/), WIVO_GH (instead of gh).
 */
import { execFileSync, spawnSync } from 'node:child_process'
import { createHash, createPublicKey, verify as nodeVerify } from 'node:crypto'
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { createInterface } from 'node:readline/promises'
import { fileURLToPath } from 'node:url'
import { cliOptions, loadClinic, phoneBranchCommand } from './clinic-config.mjs'
import {
  RELEASE_TAG, SIGNERS, SLOTS, appPayload, certificatePayload, databaseFiles, databasePlan, indexPayload, keysFor, latestYml,
  listDays, loadTs, manifestPayload, migrationFiles, migrationsAfter, minVersionOption, minimumLine, nextMinimum, packageEntry,
  promotionProblem, releaseUrl, uploadPlan, releaseBranchProblem, unsafeMigrations, versionProblem,
} from './release-lib.mjs'
import { SHARED_BUILD, SHARED_OUT, SHARED_SOURCE, channelOption, sharedInstallerName } from './shared-build.mjs'
import { r2Config, r2Put, sharedUploadPlan } from './r2.mjs'
import { loadRelease } from './yubikey/load-release.mjs'
import { signStatements } from './yubikey/sign-statements.mjs'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const TESTING = Boolean(process.env.WIVO_YKMAN) // the test hooks below count only with a stand-in ykman
const FEED_DIR = TESTING ? process.env.WIVO_RELEASE_FEED_DIR : undefined
const GH = (TESTING && process.env.WIVO_GH) || 'gh'

const fail = msg => { console.error(`\nRefused: ${msg}\n`); process.exit(1) }
const args = process.argv.slice(2)
const cmd = args[0]
const { has, flag } = cliOptions(args, process.env)

/**
 * What is released: a clinic's own build (`--clinic <id>`, on its releases
 * repository's `stable` release, from `testing`), or the shared build
 * (`--channel stable|beta`, on updates.wivodent.com, from `main`).
 */
const SHARED = flag('--channel') !== undefined || has('--channel')
if (SHARED && (flag('--clinic') !== undefined || has('--clinic'))) fail("--clinic or --channel, not both: a clinic's own releases, or the shared channel (docs/UPDATES-CHANNEL.md)")
let CHANNEL = 'stable'
if (SHARED) { try { CHANNEL = channelOption(flag('--channel')) } catch (e) { fail(e.message) } }
const { clinic, problem } = SHARED ? { clinic: null, problem: null } : loadClinic(ROOT, flag('--clinic'))
if (problem) fail(problem)
/** The build id the release statement carries: the desktop installs only a release for its own. */
const BUILD = SHARED ? SHARED_BUILD : clinic.id
const REPO = SHARED ? null : clinic.releasesRepo
const NAME = SHARED ? 'Wivo' : clinic.name
const ON = SHARED ? `-- --channel ${CHANNEL}` : `-- --clinic ${clinic.id}` // as the next command names it
const RELEASES = (TESTING && process.env.WIVO_RELEASE_ROOT) || join(ROOT, 'releases', BUILD)
const SHOWN = `releases/${BUILD}` // RELEASES, as the messages show it
/** The branch releases are built from (release-lib releaseBranchProblem). */
const HOME = SHARED ? 'main' : 'testing'
const OUT = SHARED ? SHARED_OUT : `dist-${BUILD}`
const installerName = version => (SHARED ? sharedInstallerName(version) : `Wivo-${BUILD}-Setup-${version}.exe`)
/** Where a channel's signed files are kept: the version's folder (a clinic), or its channel subfolder (shared). */
const signedDir = (dir, channel = CHANNEL) => (SHARED ? join(dir, channel) : dir)

const R = await loadRelease()
const trust = TESTING && process.env.WIVO_RELEASE_TEST_TRUST
  ? JSON.parse(readFileSync(process.env.WIVO_RELEASE_TEST_TRUST, 'utf8'))
  : { roots: R.PINNED_ROOTS, certificates: [...(await loadTs(join(ROOT, 'shared/release/certificates.ts'))).ROOT_A_CERTIFICATES] }
const SOURCE = R.updateSourcesFor(BUILD, SHARED ? null : R.clinicReleaseSource(REPO))[0]
if (!SOURCE) fail(`clinics/${BUILD}.json: releasesRepo "${REPO}" is not a clinic's releases repository`)
if (SHARED && SOURCE !== SHARED_SOURCE) fail(`shared/release and scripts/shared-build.mjs name different shared channels (${SOURCE}, ${SHARED_SOURCE})`)
/** Where a channel's files are, as messages name it. */
const WHERE = (channel = CHANNEL) => `${SOURCE}/${SHARED ? channel : RELEASE_TAG}/`

const pkgVersion = () => JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')).version
const git = (...a) => execFileSync('git', a, { cwd: ROOT, encoding: 'utf8' }).trim()
const sha = (algo, bytes, enc) => createHash(algo).update(bytes).digest(enc)
const fileFacts = path => { const b = readFileSync(path); return { size: b.length, sha512: sha('sha512', b, 'base64'), sha256: sha('sha256', b, 'hex') } }

/**
 * A published file (updates.json, latest.yml), or null when there is none.
 * A clinic's: its `stable` release (RELEASE_TAG). The shared channel's: the
 * channel's folder. In the tests, FEED_DIR plays the public address (the
 * shared channel's files in a subfolder per channel).
 */
async function fetchPublished(name, maxBytes, channel = CHANNEL) {
  if (FEED_DIR) { const p = SHARED ? join(FEED_DIR, channel, name) : join(FEED_DIR, name); return existsSync(p) ? new Uint8Array(readFileSync(p)) : null }
  return R.limitedFetcher(fetch)(`${WHERE(channel)}${name}`, maxBytes)
}

/** What is published now on a channel, each part checked against the pinned roots; null if nothing is. */
async function readPublished(channel = CHANNEL) {
  const bytes = await fetchPublished('updates.json', R.MAX_INDEX_BYTES * 2, channel)
  if (!bytes) return null
  const list = R.parsePublishedList(bytes)
  if (!list) fail(`the published updates.json at ${WHERE(channel)} is not a list. Stop and look at it before releasing.`)
  const t = await R.trustFrom(trust.roots, R.listedRevocations(list.index))
  const index = await R.checkSigned('index', list.index, list.certificates, t, new Date())
  if (!index.ok) fail(`the published list is not validly signed (${index.reason}). Stop: nothing should be published over it before you know why.`)
  let app = null
  if (list.app) {
    const a = await R.checkSigned('app', list.app, list.certificates, t, new Date())
    if (!a.ok) fail(`the published release statement is not validly signed (${a.reason}).`)
    app = a.payload
  }
  return { list, index: index.payload, indexSha: index.signedSha256, app }
}

const floorOf = published => (published ? { [published.index.key_id]: { serial: published.index.serial, sha256: published.indexSha } } : {})

/** The app's own check, on a list and an installer's bytes. */
async function appAccepts(list, version, facts, published) {
  return R.checkAppUpdate({
    list, version, sha512: facts.sha512, size: facts.size, pinned: trust.roots, now: new Date(), channel: CHANNEL,
    floor: floorOf(published), build: BUILD,
  })
}

function rawPublicKey(b64url) {
  return createPublicKey({ key: Buffer.concat([Buffer.from('302a300506032b6570032100', 'hex'), Buffer.from(b64url, 'base64url')]), format: 'der', type: 'spki' })
}

/** Signs on the YubiKey and checks each signature against that key's certified public key. */
function signOnKey(letter, statements) {
  console.log(`\nYubiKey ${letter} (${SIGNERS[letter]}) signs ${statements.length === 1 ? 'one statement' : `${statements.length} statements`}: the PIN once, then touch the key each time it blinks.`)
  const r = signStatements({ serial: SIGNERS[letter], what: SHARED ? `Wivo (shared, ${CHANNEL}), signed by YubiKey ${letter}` : `Wivo for ${NAME}, signed by YubiKey ${letter}`, statements })
  if (!r.ok) fail(`${r.message} Nothing was written.`)
  for (const s of statements) {
    const sig = r.signatures.get(s.id)
    if (sig.length !== 64 || !nodeVerify(null, Buffer.from(s.bytes), rawPublicKey(s.publicKey), sig)) {
      fail(`the ${s.id} signature does not verify against ${s.keyId}'s public key (another key, or another slot?). Nothing was written.`)
    }
  }
  return r.signatures
}

function letterOf() {
  const letter = (flag('--yubikey') ?? 'C').toUpperCase()
  if (!SIGNERS[letter]) fail('--yubikey must be C or D (D is the spare)')
  const keys = keysFor(letter, trust.certificates.map(certificatePayload))
  if (!keys) fail(`no certificates for YubiKey ${letter}'s update and app keys`)
  return { letter, keys }
}

/** `--min-version`: undefined (keep the published one), null (off) or x.y.z. */
function askedMinimum() {
  try { return minVersionOption(flag('--min-version'), R.isVersion) } catch (e) { fail(e.message) }
}

async function confirm(question) {
  if (!process.stdin.isTTY) return false // no one to answer: no
  const rl = createInterface({ input: process.stdin, output: process.stdout })
  try { return (await rl.question(question)).trim().toLowerCase() === 'yes' } finally { rl.close() }
}

const releaseDir = version => join(RELEASES, version)
/** Where `--refresh` keeps its list: one per channel on the shared channel. */
const REFRESH = SHARED ? `refresh-${CHANNEL}` : 'refresh'

/** The commit a release was built from, as its own release.json says (the signed statement carries none). */
function commitOf(version) {
  try {
    const rel = JSON.parse(readFileSync(join(releaseDir(version), 'release.json'), 'utf8'))
    return rel.version === version && /^[0-9a-f]{40}$/.test(rel.commit ?? '') ? rel.commit : null
  } catch { return null }
}

// ─── build ────────────────────────────────────────────────────────────────────

async function build() {
  // --refresh re-signs the published list; it never builds (docs/RELEASE.md §6, §6a).
  if (has('--refresh')) fail(`the build has no --refresh: a new list for the published release is signed and published, not built:\n  npm run release:sign ${ON} --refresh\n  npm run release:publish ${ON} --refresh\n(docs/RELEASE.md §6 and §6a)`)
  const version = pkgVersion()
  if (!R.isVersion(version)) fail(`package.json's version "${version}" is not x.y.z`)
  const branch = git('rev-parse', '--abbrev-ref', 'HEAD')
  const clean = git('status', '--porcelain') === ''
  // The cheap refusals first, before anything is read from the network.
  const early = releaseBranchProblem({ branch, version, clean, published: null, compareVersions: R.compareVersions, home: HOME })
  if (early && !/nothing is published/.test(early)) fail(early)

  const published = await readPublished()
  if (!published && !has('--first')) fail(`nothing is published at ${WHERE()} (or it can't be reached). If this is the first release, run again with --first`)
  if (published && has('--first')) fail('--first, but a release is already published')
  // A hotfix branch: it must contain the commit the published release was built from (docs/RELEASE.md §1).
  const publishedVersion = published?.app?.version ?? null
  const publishedCommit = publishedVersion ? commitOf(publishedVersion) : null
  const containsPublished = !!publishedCommit
    && spawnSync('git', ['merge-base', '--is-ancestor', publishedCommit, 'HEAD'], { cwd: ROOT }).status === 0
  const branchProblem = releaseBranchProblem({
    branch, version, clean, published: publishedVersion, publishedCommit, containsPublished, compareVersions: R.compareVersions, home: HOME,
  })
  if (branchProblem) fail(branchProblem)
  const problem = versionProblem(published?.app?.version ?? null, version, R.compareVersions)
  if (problem) fail(problem)
  const asked = askedMinimum()
  let minimum
  try { minimum = nextMinimum({ asked, previous: published?.index, appVersion: version, compareVersions: R.compareVersions }) } catch (e) { fail(e.message) }

  // The database package, before the installer is built: a refused migration stops it here.
  const migrations = migrationFiles(readdirSync(join(ROOT, 'sql')))
  // The shared build always packs the database: one build goes onto beta and
  // later onto stable, and each channel's list decides at sign what it needs.
  const database = databasePlan({ previous: published?.index, migrations, publishedSchema: published?.app?.schema ?? null, force: SHARED || has('--database') })
  let packed = null
  if (database) {
    try { packed = databaseFiles({ sqlDir: join(ROOT, 'sql'), transactionSafe: R.transactionSafe }) } catch (e) { fail(e.message) }
  }
  const note = flag('--note')
  if (note !== undefined && (!note.trim() || note.length > 2000)) fail('--note must be 1 to 2000 characters')

  console.log(`${NAME} release ${version} · ${SHARED ? WHERE() : REPO} · published now: ${published?.app?.version ?? 'nothing'}\n`)
  const r = SHARED
    ? spawnSync(process.execPath, [join(ROOT, 'scripts/build-shared.mjs')], { cwd: ROOT, stdio: 'inherit' })
    : spawnSync(process.execPath, [join(ROOT, 'scripts/build-clinic.mjs'), '--clinic', BUILD], { cwd: ROOT, stdio: 'inherit' })
  if (r.status !== 0) process.exit(r.status ?? 1)

  const file = installerName(version)
  const exe = join(ROOT, OUT, file)
  if (!existsSync(exe)) fail(`${OUT}/${file} is missing after the build`)
  const facts = fileFacts(exe)
  const schema = migrations[migrations.length - 1]
  const newMigrations = migrationsAfter(migrations, published?.app?.schema ?? null)

  const dir = releaseDir(version)
  rmSync(dir, { recursive: true, force: true })
  mkdirSync(dir, { recursive: true })
  copyFileSync(exe, join(dir, file))
  const blockmap = existsSync(`${exe}.blockmap`) ? `${file}.blockmap` : null
  if (blockmap) copyFileSync(`${exe}.blockmap`, join(dir, blockmap))
  writeFileSync(join(dir, 'latest.yml'), latestYml({ version, file, sha512: facts.sha512, size: facts.size, releaseDate: new Date().toISOString() }))
  if (packed) {
    writeFileSync(join(dir, 'database.json'), JSON.stringify({
      version, brings: database.brings, ...(note ? { note } : {}), migrations: packed.migrations, files: packed.files,
    }) + '\n')
  }
  writeFileSync(join(dir, 'release.json'), JSON.stringify({
    build: BUILD, ...(SHARED ? { built_on: CHANNEL } : {}), version, file, blockmap, ...facts, commit: git('rev-parse', 'HEAD'), branch, schema, new_migrations: newMigrations,
    database: packed ? { package: R.packageFileName(version), brings: database.brings } : null,
    ...(asked !== undefined ? { min_version: asked } : {}),
    first: !published, previous: published ? { version: published.app?.version ?? null, schema: published.app?.schema ?? null, serial: published.index.serial } : null,
    built_at: new Date().toISOString(),
  }, null, 2) + '\n')

  console.log(`\nRelease ${version} is ready to sign: ${SHOWN}/${version}/`)
  console.log(`  Installer: ${file}\n  SHA-256:   ${facts.sha256}`)
  console.log(`  Database:  this version expects ${schema}`)
  if (!published && !SHARED) console.log(`  First release: ${NAME}'s database must already be at that migration (its baseline). Settings → Database shows it.`)
  else if (newMigrations.length) console.log(`  NEW since ${published.app?.version}: ${newMigrations.join(', ')}`)
  else console.log(`  No new migrations since ${published.app?.version}.`)
  if (packed && SHARED) {
    console.log(`  Database: ${packed.migrations.length} migrations (cumulative) packed; each channel's list decides at sign whether a package goes out`)
    console.log(`    (on ${CHANNEL} now it would bring ${database.brings.length ? database.brings.join(', ') : 'nothing new'}). Clinics install it in Settings → Updates; their desktops wait for it.`)
  } else if (packed) {
    console.log(`  Database package ${R.packageFileName(version)}: ${packed.migrations.length} migrations (cumulative) and ${Object.keys(packed.files).length - packed.migrations.length} checks;`)
    console.log(`    it brings ${database.brings.length ? database.brings.join(', ') : 'nothing new (the baseline to adopt)'}.`)
    console.log(`    ${NAME}'s owner installs it in Settings → Updates once its database is set up for database updates;`)
    console.log(`    until then, apply new migrations by hand BEFORE signing (docs/RELEASE.md §5).`)
  } else if (newMigrations.length) console.log(`  Run them in ${NAME}'s database BEFORE signing (docs/RELEASE.md §5).`)
  console.log(`  ${minimumLine(minimum, published?.index)}`)
  console.log(`\nNext: npm run release:sign ${ON}   (YubiKey C)`)
}

// ─── sign ─────────────────────────────────────────────────────────────────────

async function sign() {
  const { letter, keys } = letterOf()
  let days
  try { days = listDays(flag('--days')) } catch (e) { fail(e.message) }
  const now = new Date()
  const published = await readPublished()

  if (has('--refresh')) {
    if (!published?.app || !published.list.app) fail('nothing is published to refresh')
    let minimum
    try { minimum = nextMinimum({ asked: askedMinimum(), previous: published.index, appVersion: published.app.version, compareVersions: R.compareVersions }) } catch (e) { fail(e.message) }
    const index = indexPayload({ keyId: keys.update.id, serial: published.index.serial + 1, now, days, app: published.index.app, previous: published.index, minVersion: minimum, channel: CHANNEL })
    const prep = await R.prepare('index', index)
    console.log(`A new list for the published release ${published.app.version}: serial ${index.serial}, expires ${index.expires}.`)
    console.log(minimumLine(minimum, published.index))
    const sigs = signOnKey(letter, [{ id: 'index', label: `The list, serial ${index.serial}, expires ${index.expires.slice(0, 10)}${minimum ? `, minimum ${minimum}` : ''} (update key)`, slot: SLOTS.update, bytes: prep.statement, publicKey: keys.update.publicKey, keyId: keys.update.id }])
    const list = { index: R.assemble('index', prep.payloadB64, sigs.get('index')), certificates: trust.certificates, app: published.list.app }
    const ok = await appAccepts(list, published.app.version, { sha512: published.app.sha512, size: published.app.size }, published)
    if (!ok.ok) fail(`the new list does not pass the app's check (${ok.reason}). Nothing was written.`)
    const dir = join(RELEASES, REFRESH)
    mkdirSync(dir, { recursive: true })
    writeFileSync(join(dir, 'updates.json'), JSON.stringify(list, null, 2) + '\n')
    console.log(`\nSigned and checked: ${SHOWN}/${REFRESH}/updates.json\nNext: npm run release:publish ${ON} --refresh`)
    return
  }

  const version = flag('--release-version') ?? pkgVersion()
  const dir = releaseDir(version)
  if (!existsSync(join(dir, 'release.json'))) fail(`${SHOWN}/${version}/release.json is missing: run npm run release ${ON} first`)
  const rel = JSON.parse(readFileSync(join(dir, 'release.json'), 'utf8'))
  if (rel.build !== BUILD) fail(`${SHOWN}/${version} was built for "${rel.build}", not ${BUILD}. Build again.`)
  const facts = fileFacts(join(dir, rel.file))
  if (facts.sha512 !== rel.sha512 || facts.size !== rel.size) fail(`${rel.file} has changed since it was built. Build again.`)
  if (SHARED) {
    // One build, two channels: whether this is a channel's first release is asked for on sign, per channel.
    if (!published && !has('--first')) fail(`nothing is published at ${WHERE()} (or it can't be reached). If this is the channel's first release, run again with --first`)
    if (published && has('--first')) fail(`--first, but a release is already published on ${CHANNEL}`)
  } else {
    if (!published && !rel.first) fail(`nothing is published at ${WHERE()} any more (or it can't be reached), but this release was built after one. Check the connection.`)
    if (published && rel.first) fail('built as the first release, but a release is published now. Build again.')
  }
  const problem = versionProblem(published?.app?.version ?? null, version, R.compareVersions)
  if (problem) fail(problem)
  if (SHARED) {
    // Stable only after beta (§5.3): beta's published release is this one or later, and it was signed onto beta here.
    const betaPublished = CHANNEL === 'stable' ? (await readPublished('beta'))?.app?.version ?? null : null
    const promotion = promotionProblem({
      channel: CHANNEL, version, signedOnBeta: existsSync(join(dir, 'beta', 'updates.json')), betaPublished, compareVersions: R.compareVersions,
    })
    if (promotion) fail(`${promotion}. Nothing was signed.`)
  }

  // The database package: checked again on the very bytes about to be signed.
  const dbFile = join(dir, 'database.json')
  let database = existsSync(dbFile) ? JSON.parse(readFileSync(dbFile, 'utf8')) : null
  if (database && SHARED) {
    // The shared build packs every time; this channel's list decides whether a package goes out, and what it brings.
    // A channel's first release always carries one: a new clinic's first install needs it (wivo-update first_install).
    if (!Array.isArray(database.migrations)) fail(`${SHOWN}/${version}/database.json is not this release's. Build again.`)
    const plan = databasePlan({
      previous: published?.index, migrations: database.migrations.map(m => m.replace(/^migrations\//, '')),
      publishedSchema: published?.app?.schema ?? null, force: !published,
    })
    database = plan ? { ...database, brings: plan.brings } : null
  }
  if (database) {
    if (database.version !== version || !database.files || !Array.isArray(database.brings)) fail(`${SHOWN}/${version}/database.json is not this release's. Build again.`)
    const unsafe = unsafeMigrations(database.files, R.transactionSafe)
    if (unsafe.length) fail(`not transaction-safe: ${unsafe.join(', ')}. Every migration of a package runs inside one transaction. Nothing was signed.`)
    if ((published?.index.versions ?? []).some(e => e.version === version)) fail(`the published list already names a database package ${version}. Nothing was signed.`)
  }

  if (SHARED) {
    if (database) console.log(`\nDatabase package ${version} on ${CHANNEL}: brings ${database.brings.join(', ') || 'nothing new (the baseline)'}. Each clinic's owner installs it in Settings → Updates; their desktops wait for it.`)
  } else if (rel.new_migrations.length) {
    console.log(`\nThis release needs these migrations in ${NAME}'s database:\n  ${rel.new_migrations.join('\n  ')}`)
    if (database) {
      console.log(`They come in database package ${version}. Once ${NAME}'s database is set up for database updates`)
      console.log(`(Settings → Updates), its owner installs the package there; its desktops wait for it. Until then, apply them by hand.`)
    }
    if (!has('--migrations-applied') && !(await confirm(`Is ${NAME}'s database ready for them (set up for database updates, or applied by hand after the test copy)? Type yes: `))) {
      fail("apply them first (docs/RELEASE.md §5). Nothing was signed.")
    }
  }

  // The minimum: --min-version here, else the one given to the build, else the published one.
  const asked = askedMinimum()
  let minimum
  try {
    minimum = nextMinimum({ asked: asked !== undefined ? asked : rel.min_version, previous: published?.index, appVersion: version, compareVersions: R.compareVersions })
  } catch (e) { fail(e.message) }

  // First the package's manifest (update key, one touch): the list must name the signed package's exact bytes.
  let pkg = null
  let entry = null
  if (database) {
    const manifest = manifestPayload({ keyId: keys.update.id, version, now, files: database.files, fromMin: R.FROM_ANY, channel: CHANNEL })
    const pm = await R.prepare('manifest', manifest)
    const migrationCount = manifest.files.filter(f => f.path.startsWith('migrations/')).length
    console.log(`\nDatabase package ${version}: ${migrationCount} migrations (cumulative), ${manifest.files.length - migrationCount} checks; new: ${database.brings.join(', ') || 'none'}.`)
    const ms = signOnKey(letter, [{ id: 'manifest', label: `Database package ${version}, ${manifest.files.length} files (update key)`, slot: SLOTS.update, bytes: pm.statement, publicKey: keys.update.publicKey, keyId: keys.update.id }])
    const packaged = { manifest: R.assemble('manifest', pm.payloadB64, ms.get('manifest')), certificates: trust.certificates, files: database.files }
    const bytes = Buffer.from(JSON.stringify(packaged))
    // wivo-update's own check, on these bytes.
    const checked = await R.checkPackage(JSON.parse(bytes.toString('utf8')), await R.trustFrom(trust.roots, []), now, CHANNEL, bytes.length)
    if (!checked.ok) fail(`the signed package does not pass wivo-update's own check (${checked.reason}). Nothing was written.`)
    pkg = { file: R.packageFileName(version), bytes }
    entry = packageEntry({ manifest, file: pkg.file, bytes, note: database.note, brings: database.brings })
  }

  const app = appPayload({ keyId: keys.app.id, version, file: rel.file, sha512: rel.sha512, size: rel.size, schema: rel.schema, now, build: BUILD })
  let index
  try {
    index = indexPayload({
      keyId: keys.update.id, serial: (published?.index.serial ?? 0) + 1, now, days,
      app: { version, file: rel.file, sha512: rel.sha512, size: rel.size }, previous: published?.index, minVersion: minimum, database: entry,
      channel: CHANNEL,
    })
  } catch (e) { fail(`${e.message}. Nothing was written.`) }
  const pi = await R.prepare('index', index)
  const pa = await R.prepare('app', app)
  console.log(`\nWhat is signed:\n  Wivo ${version} for ${BUILD}${SHARED ? ` on ${CHANNEL}` : ''}, commit ${rel.commit.slice(0, 10)}\n  ${rel.file}, ${rel.size} bytes\n  SHA-256 ${rel.sha256}\n  list serial ${index.serial}, expires ${index.expires}\n  ${minimumLine(minimum, published?.index)}`)
  const sigs = signOnKey(letter, [
    { id: 'index', label: `The list, serial ${index.serial}, expires ${index.expires.slice(0, 10)}${minimum ? `, minimum ${minimum}` : ''} (update key)`, slot: SLOTS.update, bytes: pi.statement, publicKey: keys.update.publicKey, keyId: keys.update.id },
    { id: 'app', label: `Wivo ${version} for ${SHARED ? `every clinic (${CHANNEL})` : NAME}, the installer's hash (app key)`, slot: SLOTS.app, bytes: pa.statement, publicKey: keys.app.publicKey, keyId: keys.app.id },
  ])
  const list = {
    index: R.assemble('index', pi.payloadB64, sigs.get('index')),
    certificates: trust.certificates,
    app: R.assemble('app', pa.payloadB64, sigs.get('app')),
  }
  const ok = await appAccepts(list, version, facts, published)
  if (!ok.ok) fail(`the signed release does not pass the app's own check (${ok.reason}). Nothing was written.`)
  const out = signedDir(dir)
  const shownOut = SHARED ? `${SHOWN}/${version}/${CHANNEL}` : `${SHOWN}/${version}`
  mkdirSync(out, { recursive: true })
  // A channel signed again (a new key, a new day) starts clean: no package left from an earlier signing.
  if (SHARED) rmSync(join(out, R.packageFileName(version)), { force: true })
  if (pkg) {
    const listed = R.checkListed(index, version, entry.sha256, pkg.bytes.length)
    if (!listed.ok) fail(`the list does not name the package as signed (${listed.reason}). Nothing was written.`)
    writeFileSync(join(out, pkg.file), pkg.bytes)
  }
  writeFileSync(join(out, 'updates.json'), JSON.stringify(list, null, 2) + '\n')
  console.log(`\nSigned, and checked with the app's own code: ${shownOut}/updates.json${pkg ? ` and ${pkg.file}` : ''}\nNext: npm run release:publish ${ON}`)
}

// ─── publish ──────────────────────────────────────────────────────────────────

function gh(argv, quiet = false) {
  const [cmd, pre] = /\.(mjs|cjs|js)$/i.test(GH) ? [process.execPath, [GH]] : [GH, []]
  return spawnSync(cmd, [...pre, ...argv], { cwd: ROOT, stdio: quiet ? 'ignore' : 'inherit' })
}

/** A list's serial, read from its index token (no trust needed: readBack compares bytes); -1 when unreadable. */
function serialOf(list) {
  try { return JSON.parse(Buffer.from(String(list.index).split('.')[1], 'base64url').toString('utf8')).serial ?? -1 } catch { return -1 }
}

/**
 * The newest list signed here for a release: its own updates.json, or the one
 * `--refresh` signed after it (releases/<id>/refresh/), when that one carries
 * this very release statement and a higher serial. After a refresh the
 * published list is the refreshed one, so that is what --check compares.
 */
function newestListFor(list) {
  const refreshed = join(RELEASES, REFRESH, 'updates.json')
  if (!existsSync(refreshed)) return list
  const own = R.parsePublishedList(new Uint8Array(readFileSync(list)))
  const re = R.parsePublishedList(new Uint8Array(readFileSync(refreshed)))
  if (!own?.app || !re?.app || re.app !== own.app) return list
  return serialOf(re) > serialOf(own) ? refreshed : list
}

async function readBack(files, refresh = false) {
  for (let attempt = 1; attempt <= 3; attempt++) {
    const wrong = []
    for (const [name, path] of files) {
      const got = await fetchPublished(name, Math.max(2 * 1024 * 1024, statSync(path).size + 1))
      if (!got || Buffer.compare(Buffer.from(got), readFileSync(path)) !== 0) wrong.push(name)
    }
    if (!wrong.length) return true
    if (attempt < 3) { console.log(`  not yet the same: ${wrong.join(', ')}; trying again in 20 s`); await new Promise(r => setTimeout(r, FEED_DIR ? 10 : 20_000)) }
    else console.error(`  still not the same: ${wrong.join(', ')}. GitHub may take a minute: npm run release:publish ${ON}${refresh ? ' --refresh' : ''} --check`)
  }
  return false
}

async function publish() {
  const refresh = has('--refresh')
  const version = flag('--release-version') ?? pkgVersion()
  const dir = refresh ? join(RELEASES, REFRESH) : releaseDir(version)
  const out = refresh ? dir : signedDir(dir)
  const list = join(out, 'updates.json')
  if (!existsSync(list)) fail(`${SHOWN}/${refresh ? REFRESH : SHARED ? `${version}/${CHANNEL}` : version}/updates.json is missing: sign first${SHARED ? ` (npm run release:sign ${ON})` : ''}`)
  const signed = R.parsePublishedList(new Uint8Array(readFileSync(list)))
  if (!signed) fail('updates.json is not a list')
  const published = await readPublished()

  // The signed database package, when this release has one: uploaded before the list that names it,
  // and only when that list names exactly these bytes.
  const pkgPath = refresh ? null : join(out, R.packageFileName(version))
  const packageFiles = pkgPath && existsSync(pkgPath) ? [[R.packageFileName(version), pkgPath]] : []
  if (packageFiles.length) {
    const t = await R.trustFrom(trust.roots, R.listedRevocations(signed.index))
    const idx = await R.checkSigned('index', signed.index, signed.certificates, t, new Date())
    const bytes = readFileSync(pkgPath)
    const listed = idx.ok ? R.checkListed(idx.payload, version, sha('sha256', bytes, 'hex'), bytes.length) : { ok: false, reason: idx.reason }
    if (!listed.ok) fail(`${R.packageFileName(version)} is not what updates.json names (${listed.reason}): sign again`)
  }

  let rel = null
  if (!refresh) {
    rel = JSON.parse(readFileSync(join(dir, 'release.json'), 'utf8'))
    const facts = fileFacts(join(dir, rel.file))
    if (facts.sha512 !== rel.sha512) fail(`${rel.file} has changed since it was signed`)
    const already = published && published.list.index === signed.index
    if (has('--check')) {
      // After a --refresh the public list is the refreshed one, not the release's own.
      const current = newestListFor(list)
      if (current !== list) console.log(`updates.json: comparing with ${SHOWN}/${REFRESH}/updates.json (the refreshed list of ${version})`)
      console.log((await readBack([...packageFiles, ['updates.json', current], ['latest.yml', join(dir, 'latest.yml')]])) ? 'Published, and the same as here.' : 'Not the same yet.')
      return
    }
    if (!already) {
      const ok = await appAccepts(signed, version, facts, published)
      if (!ok.ok) fail(`updates.json does not pass the app's own check (${ok.reason}): sign again`)
    }
  } else {
    // --refresh --check: only reads the refreshed list back; nothing is uploaded.
    if (has('--check')) {
      console.log((await readBack([['updates.json', list]], true)) ? 'Published, and the same as here.' : 'Not the same yet.')
      return
    }
    if (!published?.app) fail('nothing is published to refresh')
    const ok = await appAccepts(signed, published.app.version, { sha512: published.app.sha512, size: published.app.size }, published)
    if (!ok.ok && !(published.list.index === signed.index)) fail(`the refreshed list does not pass the app's own check (${ok.reason})`)
  }

  if (SHARED) {
    // R2, and only with its settings in this window (scripts/r2.mjs): without them nothing is sent.
    const r2 = r2Config(process.env)
    if (r2.problem) fail(r2.problem)
    const plan = refresh
      ? [{ key: `${CHANNEL}/updates.json`, path: list }]
      : sharedUploadPlan({
        channel: CHANNEL, installer: join(dir, rel.file), blockmap: rel.blockmap ? join(dir, rel.blockmap) : null,
        pkg: packageFiles[0]?.[1] ?? null, list, feed: join(dir, 'latest.yml'), permanent: true,
      })
    for (const { key, path } of plan) {
      console.log(`upload ${key}`)
      const body = readFileSync(path)
      if (FEED_DIR) { // the tests: the folder plays the bucket and the public address
        mkdirSync(dirname(join(FEED_DIR, key)), { recursive: true })
        writeFileSync(join(FEED_DIR, key), body)
        continue
      }
      const put = await r2Put({ config: r2.config, key, body, fetch })
      if (!put.ok) fail(`the upload of ${key} stopped (HTTP ${put.status || put.error}). Run the same command again: uploads replace what is there.`)
    }
  } else {
    await publishToGitHub({ refresh, dir, list, rel, packageFiles })
  }

  console.log('\nReading it back from the public address…')
  const same = await readBack(refresh ? [['updates.json', list]] : [...packageFiles, ['updates.json', list], ['latest.yml', join(dir, 'latest.yml')]], refresh)
  if (!refresh && SHARED) {
    console.log(`\n${same ? 'Published' : 'Uploaded'}: Wivo ${version} on ${CHANNEL}.`)
    console.log(`  Installer: ${WHERE()}${rel.file}\n  SHA-256:   ${rel.sha256}`)
    if (CHANNEL === 'stable') console.log(`  Download link: ${SOURCE}/Wivo-Setup.exe`)
    console.log(`\nDesktops of the shared build on ${CHANNEL} find it within 30 minutes and install it at their next start.`)
  } else if (!refresh) {
    console.log(`\n${same ? 'Published' : 'Uploaded'}: Wivo ${version} for ${NAME}.`)
    console.log(`  Installer: ${releaseUrl(REPO, rel.file)}\n  SHA-256:   ${rel.sha256}`)
    console.log(`\n${NAME}'s desktops find it within 30 minutes and install it at their next start.`)
    console.log(`${NAME}'s phone app (Cloudflare ${clinic.cloudflareProject}), from the same commit (push ${rel.branch ?? 'testing'} first):\n\n  ${phoneBranchCommand(rel.commit, clinic.phoneBranch)}\n`)
  } else console.log(same ? '\nThe new list is published.' : '\nUploaded; check again in a minute.')
  if (!same) process.exit(2)
}

/** A clinic's release: gh uploads to its repository's `stable` release, with Kevin's own sign-in. */
async function publishToGitHub({ refresh, dir, list, rel, packageFiles }) {
  if (gh(['--version'], true).status !== 0) fail('gh (GitHub CLI) is missing: winget install --id GitHub.cli -e, then gh auth login')
  if (gh(['release', 'view', RELEASE_TAG, '--repo', REPO], true).status !== 0) {
    console.log(`Creating the release "${RELEASE_TAG}" in ${REPO}…`)
    const c = gh(['release', 'create', RELEASE_TAG, '--repo', REPO, '--title', `Wivo for ${NAME}`,
      '--notes', `Signed desktop releases of Wivo for ${NAME}. The app installs them only after checking Wivo's signature.`, '--latest'])
    if (c.status !== 0) fail(`could not create the release. Does https://github.com/${REPO} exist, public, and is gh signed in (gh auth status)? docs/CLINIC-ROLLOUT.md`)
  }

  const plan = refresh
    ? [['release', 'upload', RELEASE_TAG, list, '--repo', REPO, '--clobber']]
    : uploadPlan({ installer: join(dir, rel.file), blockmap: rel.blockmap ? join(dir, rel.blockmap) : null, pkg: packageFiles[0]?.[1] ?? null, list, feed: join(dir, 'latest.yml'), repo: REPO })
  for (const argv of plan) {
    console.log(`gh ${argv.slice(0, 3).join(' ')} ${argv.slice(3, -3).map(p => p.split(/[\\/]/).pop()).join(' ')}`)
    if (gh(argv).status !== 0) fail('the upload stopped (above says why). Run the same command again: uploads replace what is there.')
  }
}

if (cmd === 'build') await build()
else if (cmd === 'sign') await sign()
else if (cmd === 'publish') await publish()
else {
  console.log('Usage: npm run release -- --clinic <id> [--first --min-version x.y.z|off] | release:sign -- --clinic <id> [--yubikey D --days 30 --refresh --min-version x.y.z|off] | release:publish -- --clinic <id> [--refresh] [--check]')
  console.log('   or: the same three with --channel stable|beta instead of --clinic <id> (the shared build, docs/UPDATES-CHANNEL.md)')
  process.exit(1)
}
