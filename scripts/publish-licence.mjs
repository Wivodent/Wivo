/**
 * `make-license.mjs sign|renew … --publish --clinic <id>`: the licence goes
 * into the clinic's own releases (the `stable` release of clinics/<id>.json
 * releasesRepo) as licence.json, next to updates.json, and every desktop of
 * the clinic takes it at its next update check (docs/RELEASE.md §7).
 *
 * Before anything is uploaded, the token is judged with the app's own rules
 * (shared/license/published judgePublishedLicence, loaded from the
 * TypeScript): signed by a pinned licence key, this clinic's organisation
 * and address, issued later than the licence published now. What the app
 * would refuse is not published.
 *
 * gh does the upload with Kevin's own sign-in, as release:publish does. No
 * secret is read or held here. `--publish-shared` (below) writes the shared
 * channel's licences/<org>.json instead, uploaded to R2 only with its
 * settings in the environment (scripts/r2.mjs). For the tests (scripts/makeLicense.test.ts),
 * and only when WIVO_YKMAN names a stand-in: WIVO_GH (instead of gh),
 * WIVO_RELEASE_FEED_DIR (a folder instead of the network), WIVO_RELEASE_ROOT
 * (instead of releases/<id>/), WIVO_CLINIC_ROOT (a folder with its own clinics/).
 */
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { build } from 'esbuild'
import { PRODUCTION_REF, RELEASE_TAG, isUuid, loadClinic, refOf, releaseSource } from './clinic-config.mjs'
import { objectKeyProblem, r2Config, r2Put } from './r2.mjs'
import { SHARED_BUILD, SHARED_SOURCE } from './shared-build.mjs'

const TESTING = Boolean(process.env.WIVO_YKMAN)
const FEED_DIR = TESTING ? process.env.WIVO_RELEASE_FEED_DIR : undefined
const GH = (TESTING && process.env.WIVO_GH) || 'gh'

const fail = msg => { console.error(`\nNot published: ${msg}\n`); process.exit(1) }

/** shared/license/published.ts with its imports, for plain Node. */
async function loadShared(root) {
  const r = await build({
    entryPoints: [join(root, 'shared/license/published.ts')], bundle: true, write: false,
    format: 'esm', platform: 'neutral', target: 'node20', logLevel: 'silent',
  })
  return import(/* @vite-ignore */ `data:text/javascript;base64,${Buffer.from(r.outputFiles[0].text).toString('base64')}`)
}

/** An address as an origin (scheme://host[:port]), or null. As normaliseOrigin in shared/license/token.ts for the addresses used here. */
function originOf(url) {
  try { return new URL(String(url).trim()).origin.toLowerCase() } catch { return null }
}

/**
 * Why a licence may not be published to this clinic, or null. Pure, so
 * scripts/makeLicense.test.ts runs it as it is.
 *
 * The connection (`conn`, RIGA-GO-LIVE.md part B): every address in it must
 * also be in `api` (an older app reads only `api`), and the first one, the
 * one an app connects to, must be the clinic's database. A delivered licence
 * never moves an installed app (docs/PLAN-SELF-SERVE-ONBOARDING.md §8.3), so
 * a licence that would is not published at all.
 */
export function clinicLicenceProblem(payload, clinic) {
  if (payload.v !== 2) return 'a v1 licence names no organisation, so the app would not take it from the updates. Paste it in Settings → Licence instead.'
  if (String(payload.org ?? '').toLowerCase() !== String(clinic.orgId ?? '').toLowerCase()) return `--org ${payload.org} is not ${clinic.name}'s organisation (${clinic.orgId}, clinics/${clinic.id}.json).`
  const api = (payload.api ?? []).map(originOf)
  if (!api.includes(clinic.supabaseUrl)) return `--api does not name ${clinic.name}'s database, ${clinic.supabaseUrl}: the app would refuse it.`
  if (payload.conn !== undefined) {
    if (!Array.isArray(payload.conn) || payload.conn.length === 0) return 'the licence has an empty connection list: the app would refuse it.'
    for (const c of payload.conn) {
      if (!api.includes(originOf(c?.url))) return `the connection ${c?.url} is not in --api: the app would refuse it.`
    }
    if (originOf(payload.conn[0].url) !== clinic.supabaseUrl) return `the licence connects to ${payload.conn[0].url}, not ${clinic.name}'s database (${clinic.supabaseUrl}): a delivered licence never moves an installed app.`
  }
  return null
}

/**
 * Before the key is asked to sign: the clinic, and that the licence is for it.
 * @returns the clinic (clinics/<id>.json)
 */
export function checkBeforeSigning(root, clinicId, payload) {
  const { clinic, problem } = loadClinic((TESTING && process.env.WIVO_CLINIC_ROOT) || root, clinicId)
  if (problem) fail(problem)
  if (!clinic.orgId) {
    fail(`clinics/${clinic.id}.json has no orgId. Add the clinic's organisation UUID (it is --org; Settings → Licence → Organisation shows it), so the tool and the app can check a licence is ${clinic.name}'s.`)
  }
  const why = clinicLicenceProblem(payload, clinic)
  if (why) fail(why)
  return clinic
}

function gh(argv, quiet = false) {
  const [cmd, pre] = /\.(mjs|cjs|js)$/i.test(GH) ? [process.execPath, [GH]] : [GH, []]
  return spawnSync(cmd, [...pre, ...argv], { stdio: quiet ? 'ignore' : ['ignore', 2, 2] }) // stdout stays the token's
}

async function fetchPublished(clinic, maxBytes) {
  if (FEED_DIR) { const p = join(FEED_DIR, 'licence.json'); return existsSync(p) ? new Uint8Array(readFileSync(p)) : null }
  try {
    const res = await fetch(`${releaseSource(clinic)}/${RELEASE_TAG}/licence.json`, { redirect: 'follow', signal: AbortSignal.timeout(30_000) })
    if (!res.ok) return null
    const bytes = new Uint8Array(await res.arrayBuffer())
    return bytes.length <= maxBytes ? bytes : null
  } catch {
    return null
  }
}

/**
 * After signing: judge the token as the app will, then upload and read back.
 * @param {{ root: string, clinic: object, token: string, verify: (token: string) => object | null }} o
 *   verify: make-license.mjs's own check against the pinned licence keys (C, D)
 */
export async function publishLicence({ root, clinic, token, verify }) {
  const S = await loadShared(root)

  // What is published now: the app compares with the licence it has, and
  // this with the one every desktop will have had from here.
  const before = await fetchPublished(clinic, S.MAX_LICENCE_FILE_BYTES)
  const was = before && S.parseLicenceFile(before)
  const wasPayload = was && was.clinic === clinic.id ? verify(was.token) : null
  const current = wasPayload ? { token: was.token, payload: wasPayload } : null

  const text = S.licenceFileText(clinic.id, token)
  const judged = S.judgePublishedLicence({ file: text, build: clinic.id, org: clinic.orgId, api: clinic.supabaseUrl, current, verify })
  if (!judged.ok && judged.reason === 'same') {
    console.error(`
This licence is already published for ${clinic.name}: nothing to upload.
`)
    return
  }
  if (!judged.ok) {
    const extra = judged.reason === 'not_newer'
      ? ` The published one was issued ${current.payload.iat}; the app takes only a licence issued on a later day. For a fix on the same day, paste the new key in Settings → Licence.`
      : ''
    fail(`${S.REFUSAL_TEXT[judged.reason]} (${judged.reason}).${extra}`)
  }

  const dir = (TESTING && process.env.WIVO_RELEASE_ROOT) ? join(process.env.WIVO_RELEASE_ROOT, 'licence') : join(root, 'releases', clinic.id, 'licence')
  mkdirSync(dir, { recursive: true })
  const file = join(dir, 'licence.json')
  writeFileSync(file, text)

  const repo = clinic.releasesRepo
  if (gh(['--version'], true).status !== 0) fail('gh (GitHub CLI) is missing: winget install --id GitHub.cli -e, then gh auth login')
  if (gh(['release', 'view', RELEASE_TAG, '--repo', repo], true).status !== 0) {
    fail(`${repo} has no release "${RELEASE_TAG}" yet: publish ${clinic.name}'s first release (npm run release:publish -- --clinic ${clinic.id}). The token above still works pasted in Settings → Licence.`)
  }
  console.error(`\nUploading licence.json to ${repo} (release ${RELEASE_TAG})…`)
  if (gh(['release', 'upload', RELEASE_TAG, file, '--repo', repo, '--clobber']).status !== 0) {
    fail('the upload stopped (above says why). Run the same command again: an upload replaces what is there.')
  }

  for (let attempt = 1; attempt <= 3; attempt++) {
    const got = await fetchPublished(clinic, S.MAX_LICENCE_FILE_BYTES)
    if (got && Buffer.compare(Buffer.from(got), Buffer.from(text)) === 0) {
      console.error(`Published, and read back from the public address: ${clinic.name}'s licence until ${judged.payload.exp}.`)
      console.error(`${clinic.name}'s desktops (Wivo 2.0.7 or later) take it within 30 minutes; the owner sees "Licence updated".\n`)
      return
    }
    if (attempt < 3) await new Promise(r => setTimeout(r, FEED_DIR ? 10 : 20_000))
  }
  console.error(`Uploaded, but the public address does not show it yet. GitHub may take a minute: ${releaseSource(clinic)}/${RELEASE_TAG}/licence.json\n`)
  process.exit(2)
}

// ─── The shared channel: licences/<org>.json (docs/UPDATES-CHANNEL.md §6) ────

/**
 * Why a licence may not go onto the shared channel, or null. Pure, so
 * scripts/makeLicense.test.ts runs it as it is. The shared build has no
 * address of its own: it connects to the licence's `conn` and reads its next
 * licence at `licences/<org>.json` (docs/PLAN-SELF-SERVE-ONBOARDING.md §8.5).
 * So the licence must be v2, name its organisation as a UUID, and carry a
 * connection that is in `api` and is not production's (refused by every
 * build, RIGA-GO-LIVE.md B1.6).
 */
export function sharedLicenceProblem(payload) {
  if (payload.v !== 2) return 'a v1 licence names no organisation, so no app would take it from the shared channel.'
  if (!isUuid(payload.org)) return "--org must be the organisation's UUID: the shared channel keeps each licence at licences/<org>.json."
  if (!Array.isArray(payload.conn) || payload.conn.length === 0) return 'the licence has no connection (--publishable): the shared build connects only where its licence says.'
  const api = (payload.api ?? []).map(originOf)
  for (const c of payload.conn) {
    if (!api.includes(originOf(c?.url))) return `the connection ${c?.url} is not in --api: the app would refuse it.`
  }
  if (refOf(originOf(payload.conn[0].url) ?? '') === PRODUCTION_REF) return "the connection is production's (Tallinn's old project): every build refuses it."
  return null
}

/** Before the key is asked to sign: the licence is one the shared channel can carry. */
export function checkBeforeSigningShared(payload) {
  const why = sharedLicenceProblem(payload)
  if (why) fail(why)
}

/** The object's path on the shared channel: licences/<org, lower case>.json. */
export const sharedLicenceKey = org => `licences/${String(org).toLowerCase()}.json`

async function fetchShared(key, maxBytes) {
  if (FEED_DIR) { const p = join(FEED_DIR, key); return existsSync(p) ? new Uint8Array(readFileSync(p)) : null }
  try {
    const res = await fetch(`${SHARED_SOURCE}/${key}`, { redirect: 'follow', cache: 'no-store', signal: AbortSignal.timeout(30_000) })
    if (!res.ok) return null
    const bytes = new Uint8Array(await res.arrayBuffer())
    return bytes.length <= maxBytes ? bytes : null
  } catch {
    return null
  }
}

/**
 * `make-license.mjs sign|renew|terminate … --publish-shared`: the licence as
 * the file the shared build reads, `licences/<org>.json` (the format of a
 * clinic's licence.json, its `clinic` being the shared build `wivo`).
 *
 * Judged first with the app's own rules against the licence published there
 * now. Its readers are all shared builds, which order two licences of one
 * day by `seq` (docs/OPEN-QUESTIONS.md, 2), so a second licence on the same
 * day is published when its `seq` is higher. A licence that would move an
 * installed app to another database is refused, as for a clinic's own feed.
 *
 * Always written to releases/wivo/licences/<org>.json. Uploaded only when the
 * R2 settings are in the environment (scripts/r2.mjs); otherwise the tool
 * says so, and the file waits for an upload.
 * @param {{ root: string, token: string, verify: (token: string) => object | null }} o
 */
export async function publishSharedLicence({ root, token, verify }) {
  const S = await loadShared(root)
  const payload = verify(token)
  if (!payload) fail('the new licence does not verify against the pinned licence keys.')
  const key = sharedLicenceKey(payload.org)
  const keyProblem = objectKeyProblem(key)
  if (keyProblem) fail(keyProblem)

  const before = await fetchShared(key, S.MAX_LICENCE_FILE_BYTES)
  const was = before && S.parseLicenceFile(before)
  const wasPayload = was && was.clinic === SHARED_BUILD ? verify(was.token) : null
  const current = wasPayload ? { token: was.token, payload: wasPayload } : null
  // The address an installed shared build talks to: the published licence's connection, else this one's.
  const api = (current && current.payload.conn?.[0]?.url) || payload.conn[0].url

  const text = S.licenceFileText(SHARED_BUILD, token)
  const judged = S.judgePublishedLicence({ file: text, build: SHARED_BUILD, org: payload.org, api, current, verify, sameDayBySeq: true })
  if (!judged.ok && judged.reason === 'same') {
    console.error(`\nThis licence is already published at ${key}: nothing to upload.\n`)
    return
  }
  if (!judged.ok) {
    const extra = judged.reason === 'not_newer' ? ` The published one was issued ${current.payload.iat} (seq ${current.payload.seq ?? 'none'}).` : ''
    fail(`${S.REFUSAL_TEXT[judged.reason]} (${judged.reason}).${extra}`)
  }

  const dir = (TESTING && process.env.WIVO_RELEASE_ROOT) ? join(process.env.WIVO_RELEASE_ROOT, 'licences') : join(root, 'releases', SHARED_BUILD, 'licences')
  mkdirSync(dir, { recursive: true })
  const file = join(dir, `${String(payload.org).toLowerCase()}.json`)
  writeFileSync(file, text)

  const r2 = r2Config(process.env)
  if (r2.problem) {
    console.error(`\nWritten for upload, NOT published: ${file}`)
    console.error(`  It goes to ${SHARED_SOURCE}/${key}. ${r2.problem}`)
    console.error('  The token above works pasted in Settings → Licence meanwhile.\n')
    return
  }
  console.error(`\nUploading ${key} to updates.wivodent.com…`)
  if (FEED_DIR) { // the tests: the folder plays the bucket and the public address
    mkdirSync(dirname(join(FEED_DIR, key)), { recursive: true })
    writeFileSync(join(FEED_DIR, key), text)
  } else {
    const put = await r2Put({ config: r2.config, key, body: Buffer.from(text), fetch })
    if (!put.ok) fail(`the upload stopped (HTTP ${put.status || put.error}). Run the same command again: an upload replaces what is there.`)
  }
  for (let attempt = 1; attempt <= 3; attempt++) {
    const got = await fetchShared(key, S.MAX_LICENCE_FILE_BYTES)
    if (got && Buffer.compare(Buffer.from(got), Buffer.from(text)) === 0) {
      console.error(`Published, and read back from the public address: ${payload.name}'s licence until ${judged.payload.exp}, at ${SHARED_SOURCE}/${key}.`)
      console.error("The clinic's desktops of the shared build take it within 30 minutes.\n")
      return
    }
    if (attempt < 3) await new Promise(r => setTimeout(r, FEED_DIR ? 10 : 20_000))
  }
  console.error(`Uploaded, but the public address does not show it yet (the cache?): ${SHARED_SOURCE}/${key}\n`)
  process.exit(2)
}
