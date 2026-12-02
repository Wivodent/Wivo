/**
 * The pure parts of the clinics' release tool (scripts/release.mjs,
 * docs/RELEASE.md), so scripts/releaseTool.test.ts can run them. Nothing here
 * reads a key or the network; the clinic comes from clinics/<id>.json
 * (scripts/clinic-config.mjs).
 */
import { createHash } from 'node:crypto'
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { transform } from 'esbuild'
import { RELEASE_TAG } from './clinic-config.mjs'

/** A clinic's releases: the release tagged `stable` of its own repository (clinics/<id>.json releasesRepo). */
export { RELEASE_TAG }

/** The list expires 30 days after signing, the most it may (ARCHITECTURE-INSTANCES.md §5g; Kevin's decision, November 2026). */
export const LIST_DAYS = 30
export const MAX_LIST_DAYS = 30

/** The signing YubiKeys: C signs, D is the spare (scripts/yubikey/keys.mjs). */
export const SIGNERS = { C: 38272295, D: 38272284 }
/** PIV slots (scripts/yubikey/setup-plan.mjs): the update key and the app key. */
export const SLOTS = { update: '9c', app: '82' }

/** A TypeScript file with no imports, for plain Node (as scripts/yubikey/load-release.mjs). */
export async function loadTs(path) {
  const { code } = await transform(readFileSync(path, 'utf8'), { loader: 'ts', format: 'esm', target: 'node20' })
  return import(/* @vite-ignore */ `data:text/javascript;base64,${Buffer.from(code).toString('base64')}`)
}

/** electron-updater's feed for one installer (what electron-builder writes as latest.yml). */
export function latestYml({ version, file, sha512, size, releaseDate }) {
  return [
    `version: ${version}`,
    'files:',
    `  - url: ${file}`,
    `    sha512: ${sha512}`,
    `    size: ${size}`,
    `path: ${file}`,
    `sha512: ${sha512}`,
    `releaseDate: '${releaseDate}'`,
    '',
  ].join('\n')
}

const MIGRATION = /^(\d{3})_[A-Za-z0-9_]+\.sql$/

/** The numbered migrations in sql/, in the order they run. */
export function migrationFiles(names) {
  return names.filter(n => MIGRATION.test(n)).sort((a, b) => Number(MIGRATION.exec(a)[1]) - Number(MIGRATION.exec(b)[1]) || (a < b ? -1 : 1))
}

/** The migrations after `previous` (the last release's `schema`). Null previous: none known. */
export function migrationsAfter(files, previous) {
  const m = previous ? MIGRATION.exec(previous) : null
  if (!m) return []
  return files.filter(f => Number(MIGRATION.exec(f)[1]) > Number(m[1]))
}

/**
 * The update and app keys of YubiKey `letter`, from the certificates' payloads
 * (root-signed, shared/release/certificates.ts): their ids and public keys.
 */
export function keysFor(letter, certificatePayloads) {
  const find = purpose => certificatePayloads.find(c => c.purpose === purpose && c.key_id.startsWith(`${purpose}-${letter}-`))
  const update = find('update')
  const app = find('app')
  if (!update || !app) return null
  return { update: { id: update.key_id, publicKey: update.public_key }, app: { id: app.key_id, publicKey: app.public_key } }
}

/** A certificate's payload, read without checking it (it is checked where it counts). */
export function certificatePayload(token) {
  return JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString('utf8'))
}

/** A hotfix branch, named after the version it releases: hotfix-2.2.6. */
export const HOTFIX_BRANCH = /^hotfix-(\d+\.\d+\.\d+)$/

/**
 * Null when a clinic's release may be built from this branch and tree; else
 * why not (docs/RELEASE.md §1, "Which branch").
 *
 * `home`: the branch releases are built from: `testing` for a clinic's,
 * `main` for the shared build's (docs/PLAN-SELF-SERVE-ONBOARDING.md §5.4).
 *
 * `home`, as always: a clean tree. A hotfix branch `hotfix-X.Y.Z` too, but
 * only when (1) X.Y.Z is package.json's version, (2) the branch contains the
 * commit the published release was built from, (3) the version is above the
 * published one, (4) the tree is clean. A hotfix exists to change a published
 * release a little, so without a published release (or without knowing its
 * commit) there is nothing for it to build on, and it is refused.
 *
 * `publishedCommit`: from the published version's own release.json
 * (releases/<clinic>/<version>/), as the build step wrote it; the signed
 * statement does not carry a commit. `containsPublished`: `git merge-base
 * --is-ancestor <publishedCommit> HEAD`.
 */
export function releaseBranchProblem({ branch, version, clean, published, publishedCommit, containsPublished, compareVersions, home = 'testing' }) {
  if (!clean) return 'the working tree has changes; commit them first, so the release is a known commit'
  if (branch === home) return null
  const m = HOTFIX_BRANCH.exec(branch ?? '')
  if (!m) {
    return home === 'main'
      ? `the branch is "${branch}"; the shared build's releases are built from main, or from a hotfix branch hotfix-X.Y.Z (docs/UPDATES-CHANNEL.md §5)`
      : `the branch is "${branch}"; a clinic's releases are built from testing, or from a hotfix branch hotfix-X.Y.Z (docs/RELEASE.md §1)`
  }
  if (m[1] !== version) return `the branch is ${branch} but package.json says ${version}; a hotfix branch is named after the version it releases (rename the branch or the version)`
  if (!published) return `a hotfix builds on a published release, and nothing is published yet; build the first release from ${home}`
  if (compareVersions(version, published) <= 0) return `${branch} releases ${version}, but ${published} is already published; a hotfix must be above it`
  if (!publishedCommit) return `cannot tell which commit ${published} was built from (its release.json is missing or names no commit); a hotfix must start from that commit, so it is refused`
  if (!containsPublished) return `${branch} does not contain ${publishedCommit.slice(0, 10)}, the commit ${published} was built from; start the hotfix from that commit (git switch -c ${branch} ${publishedCommit.slice(0, 10)})`
  return null
}

/** x.y.z against x.y.z, numerically: <0, 0, >0. For scripts that do not load shared/release. */
export function compareXyz(a, b) {
  const pa = String(a).split('.').map(Number)
  const pb = String(b).split('.').map(Number)
  for (let i = 0; i < 3; i++) if ((pa[i] ?? 0) !== (pb[i] ?? 0)) return (pa[i] ?? 0) - (pb[i] ?? 0)
  return 0
}

/**
 * The newest release this machine built for a clinic, from its
 * releases/<clinic>/<version>/release.json files: { version, commit } (commit
 * null when that release.json names none), or null when there is none.
 *
 * scripts/build-clinic.mjs (also run alone, `npm run dist:clinic`) reads no
 * published list; for a hotfix branch it checks against this, the release
 * Kevin built and published last. `below`: only versions under it (the version
 * being built, so a rebuild of it does not count its own earlier build).
 * release.mjs checks against the published list itself before it calls build-clinic.
 */
export function latestLocalRelease(dir, { below = null, read = p => readFileSync(p, 'utf8'), list = d => readdirSync(d) } = {}) {
  let names = []
  try { names = list(dir) } catch { return null }
  // Below the version being built: its own earlier, unpublished build is not "the last release".
  const versions = names.filter(n => /^\d+\.\d+\.\d+$/.test(n) && (below === null || compareXyz(n, below) < 0)).sort(compareXyz)
  for (const version of versions.reverse()) {
    try {
      const rel = JSON.parse(read(join(dir, version, 'release.json')))
      if (rel.version !== version) continue
      return { version, commit: /^[0-9a-f]{40}$/.test(rel.commit ?? '') ? rel.commit : null }
    } catch { /* not a release this machine built: the next one */ }
  }
  return null
}

/** Null when `next` may be published after `published` (a version, or nothing yet); else why not. */
export function versionProblem(published, next, compareVersions) {
  if (!published) return null
  if (compareVersions(next, published) <= 0) {
    return `the version must rise: ${published} is published, package.json says ${next}. Raise it (npm version patch --no-git-tag-version), commit, and build again`
  }
  return null
}

export function listDays(value) {
  const days = value === undefined ? LIST_DAYS : Number(value)
  if (!Number.isInteger(days) || days < 1 || days > MAX_LIST_DAYS) throw new Error(`--days must be a whole number from 1 to ${MAX_LIST_DAYS}`)
  return days
}

/**
 * `--min-version` (docs/RELEASE.md §6a): undefined when not given (the
 * published minimum stays), null for `off` (no minimum), else the version.
 */
export function minVersionOption(value, isVersion) {
  if (value === undefined) return undefined
  if (value === 'off' || value === 'none') return null
  if (!isVersion(value)) throw new Error(`--min-version must be x.y.z (such as 2.2.1), or off to remove it; not "${value}"`)
  return value
}

/**
 * The minimum the next list carries: the one asked for, else the published
 * one. Null when there is none. It may not be above the release the list
 * names, or a desktop below it would have nothing to update to.
 */
export function nextMinimum({ asked, previous, appVersion, compareVersions }) {
  const minimum = asked === undefined ? (previous?.min_version ?? null) : asked
  if (minimum && compareVersions(minimum, appVersion) > 0) {
    throw new Error(`the minimum ${minimum} is above the release ${appVersion} this list names: a desktop below it would have nothing to update to`)
  }
  return minimum
}

// ─── Database packages (docs/DB-UPDATES-PLAN.md, docs/RELEASE.md §5) ─────────

/**
 * The read-only checks a database package carries. Each returns NO rows on a
 * healthy database, so `wivo-update` adopts a hand-built database only when
 * all of them find nothing, and an approver reads "0" after an install.
 * Left out of sql/checks/: production_check.sql (Wivo's old production
 * project only), scheduled_jobs.sql (a report: it always has rows) and
 * sign_in_account.sql (a template for one address).
 */
export const PACKAGE_CHECKS = ['schema_check.sql', 'trigger_check.sql', 'orphan_users.sql']

/** How long after signing an automatic install may take a package. Automatic installs are not built: packages are manual_only. */
export const AUTO_AFTER_DAYS = 7

/**
 * Whether this release ships a database package, and which migrations it
 * brings (what the approvers see). Packages are cumulative (every migration
 * is in every package; the clinic's ledger decides what runs), so a package
 * is needed only when there are migrations no listed package has: after the
 * newest listed package's last migration, or, before the first package,
 * after the published release's `schema`. `force` (--database): a package
 * even when nothing is new, as the baseline a hand-built database adopts.
 * Null: no package.
 */
export function databasePlan({ previous, migrations, publishedSchema, force = false }) {
  const latest = [...(previous?.versions ?? [])].sort((a, b) => compareXyz(b.version, a.version))[0]
  const packaged = latest?.migrations?.at(-1)?.replace(/^migrations\//, '') ?? null
  const brings = migrationsAfter(migrations, packaged ?? publishedSchema).map(f => `migrations/${f}`)
  if (!brings.length && !force) return null
  return { brings }
}

/**
 * Every numbered migration in sql/, in order, and PACKAGE_CHECKS, as base64
 * of their exact bytes. Throws, naming them, when a migration fails
 * `transactionSafe` (shared/release): it would end the install's one
 * transaction. Refused, never stripped: a migration is never edited.
 */
export function databaseFiles({ sqlDir, transactionSafe, read = p => readFileSync(p), list = d => readdirSync(d) }) {
  const names = migrationFiles(list(sqlDir))
  const unsafe = names.filter(f => !transactionSafe(Buffer.from(read(join(sqlDir, f))).toString('utf8')))
  if (unsafe.length) {
    throw new Error(`not transaction-safe: ${unsafe.join(', ')}. Every migration of a package runs inside one transaction (no COMMIT, BEGIN, VACUUM, CONCURRENTLY…). Nothing was built or signed`)
  }
  const files = {}
  for (const f of names) files[`migrations/${f}`] = Buffer.from(read(join(sqlDir, f))).toString('base64')
  for (const c of PACKAGE_CHECKS) files[`checks/${c}`] = Buffer.from(read(join(sqlDir, 'checks', c))).toString('base64')
  return { migrations: names.map(f => `migrations/${f}`), files }
}

/** The migrations among a package's files (base64) that `transactionSafe` refuses. */
export function unsafeMigrations(files, transactionSafe) {
  return Object.entries(files)
    .filter(([path, b64]) => path.startsWith('migrations/') && !transactionSafe(Buffer.from(b64, 'base64').toString('utf8')))
    .map(([path]) => path)
}

/**
 * The manifest the update key signs for a package: every file with its
 * sha256 and exact size, in the order given (migrations first, in the order
 * they run). `manual_only`: an approver installs it; automatic installs are
 * not built yet (decided 2026-11-05).
 */
export function manifestPayload({ keyId, version, now, files, fromMin, channel = 'stable' }) {
  return {
    v: 1,
    key_id: keyId,
    channel,
    version,
    from_min: fromMin,
    created_at: now.toISOString(),
    manual_only: true,
    auto_after: new Date(now.getTime() + AUTO_AFTER_DAYS * 86_400_000).toISOString(),
    files: Object.entries(files).map(([path, b64]) => {
      const bytes = Buffer.from(b64, 'base64')
      return { path, sha256: createHash('sha256').update(bytes).digest('hex'), size: bytes.length }
    }),
  }
}

/** The list's entry for a signed package: its exact bytes, and what the approvers read before they press Install. */
export function packageEntry({ manifest, file, bytes, note, brings }) {
  return {
    version: manifest.version,
    package: file,
    sha256: createHash('sha256').update(bytes).digest('hex'),
    size: bytes.length,
    manual_only: manifest.manual_only,
    auto_after: manifest.auto_after,
    ...(note ? { note } : {}),
    migrations: brings,
  }
}

/**
 * The next list. What the previous list carried (database packages,
 * withdrawals, revocations) is kept: a list only grows (§5a). `database`: a
 * new package's entry, added (never replacing one: a version is published
 * once). The minimum desktop version is `minVersion` (from nextMinimum):
 * none when null.
 */
export function indexPayload({ keyId, serial, now, days, app, previous, minVersion = null, database = null, channel = 'stable' }) {
  const versions = previous?.versions ?? []
  if (database && versions.some(e => e.version === database.version)) {
    throw new Error(`the list already names a database package ${database.version}; a version is published once`)
  }
  return {
    v: 1,
    key_id: keyId,
    channel,
    serial,
    generated_at: now.toISOString(),
    expires: new Date(now.getTime() + days * 86_400_000).toISOString(),
    versions: database ? [...versions, database] : versions,
    withdrawn: previous?.withdrawn ?? [],
    revocations: previous?.revocations ?? [],
    app,
    ...(minVersion ? { min_version: minVersion } : {}),
  }
}

/** How the tool says what the minimum does, before the key signs it. */
export function minimumLine(minimum, previous) {
  const was = previous?.min_version ?? null
  if (!minimum) return was ? `Minimum version: none (was ${was}). Every desktop may save again.` : 'Minimum version: none.'
  const change = was === minimum ? ' (unchanged)' : was ? ` (was ${was})` : ' (new)'
  return `Minimum version: ${minimum}${change}. A desktop below it shows "Please update Wivo" and saves nothing until it updates.`
}

/** The release statement the app key signs: this installer, for this clinic's build (its id), or the shared build's (`wivo`). */
export function appPayload({ keyId, version, file, sha512, size, schema, now, build }) {
  if (!build || build === 'main') throw new Error('a clinic release names its clinic')
  return { v: 1, key_id: keyId, version, file, sha512, size, created_at: now.toISOString(), build, ...(schema ? { schema } : {}) }
}

/**
 * The gh commands that publish a release, in order: the installer first, then
 * the signed list, then latest.yml last, so no desktop is ever pointed at an
 * installer the list doesn't name yet.
 */
export function uploadPlan({ installer, blockmap, pkg = null, list, feed, repo }) {
  if (!repo) throw new Error('uploadPlan needs the clinic\'s repository')
  const up = files => ['release', 'upload', RELEASE_TAG, ...files, '--repo', repo, '--clobber']
  // The database package before the list that names it, like the installer.
  return [up(blockmap ? [installer, blockmap] : [installer]), ...(pkg ? [up([pkg])] : []), up([list]), up([feed])]
}

export const releaseUrl = (repo, file) => `https://github.com/${repo}/releases/download/${RELEASE_TAG}/${file}`

// ─── The shared channel (docs/UPDATES-CHANNEL.md) ─────────────────────────────

/**
 * Null when `version` may be signed onto `stable` on the shared channel; else
 * why not (docs/PLAN-SELF-SERVE-ONBOARDING.md §5.3): a release reaches stable
 * only after it was signed onto beta on this machine
 * (releases/wivo/<version>/beta/updates.json) and beta's published release is
 * this version or a later one. So a database package never reaches stable
 * before beta has had it. Beta itself needs nothing before it.
 */
export function promotionProblem({ channel, version, signedOnBeta, betaPublished, compareVersions }) {
  if (channel !== 'stable') return null
  if (!signedOnBeta) return `${version} was never signed onto beta here (releases/wivo/${version}/beta/). A release reaches stable only after beta: npm run release:sign -- --channel beta first`
  if (!betaPublished) return `nothing is published on beta (or it can't be reached), so ${version} cannot be promoted from it`
  if (compareVersions(betaPublished, version) < 0) return `beta has ${betaPublished}, not ${version} yet: publish ${version} on beta first (npm run release:publish -- --channel beta)`
  return null
}
