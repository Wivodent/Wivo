/**
 * Uploads to the shared update channel: Cloudflare R2 behind
 * `updates.wivodent.com` (docs/PLAN-SELF-SERVE-ONBOARDING.md §5.2,
 * docs/UPDATES-CHANNEL.md), through R2's S3-compatible API with AWS
 * Signature Version 4. Used by `npm run release:publish -- --channel …` and
 * `make-license.mjs … --publish-shared`, on Kevin's machine only.
 *
 * NOTHING IS SENT WITHOUT EXPLICIT CONFIGURATION. All four of
 *   WIVO_R2_ACCOUNT_ID         the Cloudflare account id (32 hex characters)
 *   WIVO_R2_BUCKET             the bucket's name (wivo-updates)
 *   WIVO_R2_ACCESS_KEY_ID      the R2 API token's access key id
 *   WIVO_R2_SECRET_ACCESS_KEY  its secret
 * must be set in the environment of the command, or the upload is refused
 * and nothing is sent. The token is an R2 token for this one bucket, Object
 * Read & Write, and lives only on Kevin's machine; it is never written to a
 * file here, never printed, never passed to a child process.
 *
 * Only the paths the channel has may be written (`objectKeyProblem`), each
 * with its cache rule (`cacheControlFor`): the lists, the feed and the
 * licences are re-read at once, a versioned installer or package is kept.
 * Pure except `r2Put`, which takes its `fetch`, so scripts/r2.test.ts runs
 * all of it without the network.
 */
import { createHash, createHmac } from 'node:crypto'

export const R2_ENV = ['WIVO_R2_ACCOUNT_ID', 'WIVO_R2_BUCKET', 'WIVO_R2_ACCESS_KEY_ID', 'WIVO_R2_SECRET_ACCESS_KEY']

/**
 * The upload settings from the environment, or why there are none. Every
 * value is checked for its shape, so a value pasted into the wrong variable
 * is refused before anything is signed with it.
 * @returns {{ config: { accountId: string, bucket: string, accessKeyId: string, secretAccessKey: string } | null, problem: string | null }}
 */
export function r2Config(env) {
  const v = Object.fromEntries(R2_ENV.map(n => [n, String(env[n] ?? '').trim()]))
  const missing = R2_ENV.filter(n => !v[n])
  if (missing.length === R2_ENV.length) {
    return { config: null, problem: `the upload to updates.wivodent.com is not configured: set ${R2_ENV.join(', ')} in this window (docs/UPDATES-CHANNEL.md §4). Nothing was sent.` }
  }
  if (missing.length) return { config: null, problem: `${missing.join(', ')} not set (docs/UPDATES-CHANNEL.md §4). Nothing was sent.` }
  if (!/^[0-9a-f]{32}$/.test(v.WIVO_R2_ACCOUNT_ID)) return { config: null, problem: 'WIVO_R2_ACCOUNT_ID is not a Cloudflare account id (32 hex characters). Nothing was sent.' }
  if (!/^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/.test(v.WIVO_R2_BUCKET)) return { config: null, problem: 'WIVO_R2_BUCKET is not a bucket name. Nothing was sent.' }
  if (!/^[A-Za-z0-9]{16,128}$/.test(v.WIVO_R2_ACCESS_KEY_ID)) return { config: null, problem: 'WIVO_R2_ACCESS_KEY_ID is not an R2 access key id. Nothing was sent.' }
  if (!/^[A-Za-z0-9]{32,128}$/.test(v.WIVO_R2_SECRET_ACCESS_KEY)) return { config: null, problem: 'WIVO_R2_SECRET_ACCESS_KEY is not an R2 secret access key. Nothing was sent.' }
  return {
    config: { accountId: v.WIVO_R2_ACCOUNT_ID, bucket: v.WIVO_R2_BUCKET, accessKeyId: v.WIVO_R2_ACCESS_KEY_ID, secretAccessKey: v.WIVO_R2_SECRET_ACCESS_KEY },
    problem: null,
  }
}

const FILE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,120}$/
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/

/**
 * Null when `key` is a path the shared channel has (§5.1); else why not:
 *   stable/<file>, beta/<file>   a channel's list, feed, installers and packages;
 *   licences/<org-uuid>.json     a clinic's licence (lower-case UUID);
 *   Wivo-Setup.exe               the permanent download link.
 * Nothing else: no other folder, no `..`, no hidden file.
 */
export function objectKeyProblem(key) {
  if (typeof key !== 'string') return 'not a path'
  if (key === 'Wivo-Setup.exe') return null
  const lic = /^licences\/(.+)\.json$/.exec(key)
  if (lic) return UUID.test(lic[1]) ? null : 'a licence is licences/<organisation uuid, lower case>.json'
  const m = /^(stable|beta)\/(.+)$/.exec(key)
  if (!m) return `${key} is not a path of the update channel (stable/…, beta/…, licences/<org>.json, Wivo-Setup.exe)`
  if (!FILE.test(m[2]) || m[2].includes('..')) return `${m[2]} is not a plain file name`
  return null
}

/**
 * How long a file may be cached (Cloudflare's edge and the app's requests).
 * The list, the feed, the licences and the permanent link change in place,
 * so they are revalidated every time; a versioned installer, blockmap or
 * package is never rewritten under the same name.
 */
export function cacheControlFor(key) {
  const name = key.split('/').pop()
  if (name === 'updates.json' || name === 'latest.yml' || key.startsWith('licences/')) return 'no-cache, max-age=0'
  if (key === 'Wivo-Setup.exe') return 'public, max-age=300'
  return 'public, max-age=31536000, immutable'
}

export function contentTypeFor(key) {
  if (key.endsWith('.json')) return 'application/json'
  if (key.endsWith('.yml')) return 'text/yaml; charset=utf-8'
  if (key.endsWith('.exe')) return 'application/vnd.microsoft.portable-executable'
  return 'application/octet-stream'
}

const sha256Hex = bytes => createHash('sha256').update(bytes).digest('hex')
const hmac = (key, text) => createHmac('sha256', key).update(text, 'utf8').digest()

/** RFC 3986 encoding of one path segment, as SigV4 wants it (S3: not encoded twice). */
const encodeSegment = s => encodeURIComponent(s).replace(/[!'()*]/g, c => `%${c.charCodeAt(0).toString(16).toUpperCase()}`)
export const canonicalPath = path => path.split('/').map(encodeSegment).join('/')

/** 20130524T000000Z */
export const amzDate = now => now.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '')

/**
 * AWS Signature Version 4 for one request (the S3 flavour: the payload's
 * sha256 is signed as given, the path not encoded twice). `headers`: lower-case
 * names, including `host`, `x-amz-date` and `x-amz-content-sha256`; all of
 * them are signed. Returns the Authorization header's value.
 */
export function signV4({ method, path, query = '', headers, payloadSha256, accessKeyId, secretAccessKey, region, service, now }) {
  const date = amzDate(now)
  const day = date.slice(0, 8)
  const names = Object.keys(headers).map(n => n.toLowerCase()).sort()
  const lower = Object.fromEntries(Object.entries(headers).map(([k, v]) => [k.toLowerCase(), String(v).trim().replace(/\s+/g, ' ')]))
  const canonical = [
    method,
    canonicalPath(path),
    query,
    names.map(n => `${n}:${lower[n]}\n`).join(''),
    names.join(';'),
    payloadSha256,
  ].join('\n')
  const scope = `${day}/${region}/${service}/aws4_request`
  const toSign = ['AWS4-HMAC-SHA256', date, scope, sha256Hex(Buffer.from(canonical, 'utf8'))].join('\n')
  const key = hmac(hmac(hmac(hmac(`AWS4${secretAccessKey}`, day), region), service), 'aws4_request')
  const signature = createHmac('sha256', key).update(toSign, 'utf8').digest('hex')
  return `AWS4-HMAC-SHA256 Credential=${accessKeyId}/${scope}, SignedHeaders=${names.join(';')}, Signature=${signature}`
}

/**
 * The signed PUT of one object to R2 (`https://<account>.r2.cloudflarestorage.com/<bucket>/<key>`,
 * region `auto`). Throws for a key the channel does not have.
 */
export function r2PutRequest({ config, key, body, now }) {
  const why = objectKeyProblem(key)
  if (why) throw new Error(why)
  const host = `${config.accountId}.r2.cloudflarestorage.com`
  const path = `/${config.bucket}/${key}`
  const payloadSha256 = sha256Hex(body)
  const headers = {
    host,
    'x-amz-date': amzDate(now),
    'x-amz-content-sha256': payloadSha256,
    'content-type': contentTypeFor(key),
    'cache-control': cacheControlFor(key),
  }
  const authorization = signV4({
    method: 'PUT', path, headers, payloadSha256, accessKeyId: config.accessKeyId, secretAccessKey: config.secretAccessKey,
    region: 'auto', service: 's3', now,
  })
  const { host: _host, ...sent } = headers
  return { url: `https://${host}${canonicalPath(path)}`, method: 'PUT', headers: { ...sent, authorization }, body }
}

/**
 * Upload one object. `fetch` is passed in (the real one by the tools, a
 * stand-in by the tests). Resolves to { ok, status }; never throws for an
 * HTTP answer, and never includes the request's headers in what it returns.
 */
export async function r2Put({ config, key, body, fetch, now = new Date() }) {
  const req = r2PutRequest({ config, key, body, now })
  try {
    const res = await fetch(req.url, { method: req.method, headers: req.headers, body: req.body, signal: AbortSignal.timeout(10 * 60_000) })
    return { ok: res.ok, status: res.status }
  } catch (e) {
    return { ok: false, status: 0, error: (e && e.name) || 'error' }
  }
}

/**
 * The order of a release's uploads (§5.5): the version's own files first
 * (installer, blockmap, database package), then the signed list, then
 * latest.yml, so no desktop is pointed at a file the list does not name yet;
 * on stable, the permanent download link last.
 * @returns {{ key: string, path: string }[]}
 */
export function sharedUploadPlan({ channel, installer, blockmap = null, pkg = null, list, feed, permanent = false }) {
  if (channel !== 'stable' && channel !== 'beta') throw new Error('sharedUploadPlan needs the channel, stable or beta')
  const at = path => `${channel}/${path.split(/[\\/]/).pop()}`
  const plan = [{ key: at(installer), path: installer }]
  if (blockmap) plan.push({ key: at(blockmap), path: blockmap })
  if (pkg) plan.push({ key: at(pkg), path: pkg })
  plan.push({ key: `${channel}/updates.json`, path: list }, { key: `${channel}/latest.yml`, path: feed })
  if (permanent && channel === 'stable') plan.push({ key: 'Wivo-Setup.exe', path: installer })
  for (const p of plan) { const why = objectKeyProblem(p.key); if (why) throw new Error(why) }
  return plan
}
