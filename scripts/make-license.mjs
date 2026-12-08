#!/usr/bin/env node
/**
 * Licence key tool. YOU run this; a customer never does.
 *
 *   node scripts/make-license.mjs keygen
 *   node scripts/make-license.mjs keygen --out license-test-private.pem
 *   node scripts/make-license.mjs sign --org <uuid> --name "Riia kliinik" \
 *        --api https://abc.supabase.co --modules jobs,payroll,stock --months 12
 *   node scripts/make-license.mjs sign … --publishable sb_publishable_… \
 *        --slug dentiks --web https://wivo.dentiks.lv [--channel stable|beta] [--locations 2]
 *   node scripts/make-license.mjs renew <old token> --months 12
 *   node scripts/make-license.mjs renew <old token> --until 2027-12-31
 *   node scripts/make-license.mjs terminate <old token> [--until 2026-12-09] --publish --clinic dentiks
 *   node scripts/make-license.mjs verify <token> --public <hex or file>
 *
 * KEYGEN writes `license-private.pem` (gitignored, KEEP IT) and prints the
 * public key to paste into shared/license/keys.ts. Run it ONCE, ever. Losing the
 * private key means every key you have issued becomes unverifiable the moment
 * you ship a build with a new public key; leaking it means anyone can mint
 * licences.
 *
 * SIGN prints a token to paste into the customer's app, or to put on a stick.
 * Its end is `--months N` from today (12 by default) or `--until YYYY-MM-DD`.
 *
 * THE CONNECTION (RIGA-GO-LIVE.md part B, docs/PLAN-SELF-SERVE-ONBOARDING.md
 * §4.1). `--publishable <key>` puts the connection in the licence: the first
 * --api address with the project's publishable key (`conn`), where a build
 * without an address of its own connects. Only the public key: a secret key
 * is refused. `--slug`, `--web`, `--channel` and `--locations` add the other
 * optional fields. Every licence gets `seq`, its issue time in seconds, so two
 * of one day are ordered. Apps of 2.4.0 and older ignore all of these, and
 * every `conn` address is also in `api`, so they keep their restriction.
 * `renew` keeps them, and may add or change them with the same options.
 *
 * TERMINATE ends a contract (docs/RELEASE.md §7a): the same licence as the old
 * token, issued today, ending on `--until` (today + 14 days by default). With
 * `--publish --clinic <id>` the desktops take it like a renewal: a licence
 * issued on a later day replaces the installed one even when it ends sooner.
 * After its end come the 14 days of grace, then the app only reads. A machine
 * that never goes online keeps the licence it has: there is no offline lock.
 *
 * `--publish-shared` (with sign, renew or terminate) puts it on the shared
 * channel instead, as licences/<org>.json, where the shared build (`wivo`)
 * reads it (docs/UPDATES-CHANNEL.md §6, scripts/publish-licence.mjs). Its
 * readers are all new builds, so two licences of one day are ordered by `seq`.
 * It is written to releases/wivo/licences/ always, and uploaded only when the
 * R2 settings are in the environment (scripts/r2.mjs).
 *
 * `--publish --clinic <id>` (with sign or renew) also puts it in the clinic's
 * own releases as licence.json, where its desktops take it at their next
 * update check (scripts/publish-licence.mjs, docs/RELEASE.md §7). Only a
 * YubiKey-signed licence for that clinic's organisation and database is
 * published, and only after the app's own rules accept it.
 *
 * ── WHO SIGNS ───────────────────────────────────────────────────────────────
 * By default YubiKey C (PIV slot 83, `licence-C-217c4193`): the PIN once and a
 * touch, through scripts/yubikey/setup-device.py `sign`, so the private key
 * never exists on a disk. `--yubikey D` uses the spare. The signature is
 * checked here against the key's pinned public key before a token is printed.
 *
 * `--key <pem>` signs with a FILE instead. That is for development and for
 * testing only, never a quiet fallback: it prints a warning, and the app
 * refuses a file-key public key in a packaged build (src/main/license.ts), so
 * such a token cannot be made to work in a release.
 *
 * ── THE TOKEN FORMAT LIVES IN shared/license/token.ts ───────────────────────
 * The few lines below (base64url, the signed bytes) are a deliberate copy of
 * it, because this script runs in plain Node and that file is TypeScript.
 * `scripts/makeLicense.test.ts` signs a token with this script and verifies it
 * with that module, so the copy cannot drift without a test failing.
 */
import { readFileSync, writeFileSync, existsSync, mkdtempSync, rmSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import { resolve, dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { INSTALL_YKMAN, ykmanCommand } from './yubikey/sign-statements.mjs'
import {
  generateKeyPairSync, createPrivateKey, createPublicKey, sign as nodeSign,
  verify as nodeVerify,
} from 'node:crypto'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const here = dirname(fileURLToPath(import.meta.url))

/**
 * The licence keys on the YubiKeys: PIV slot 83. Serials as in
 * scripts/yubikey/keys.mjs; public keys as in shared/license/keys.ts (a test
 * compares the two lists). C signs; D is the spare.
 */
const YUBIKEYS = {
  C: { serial: 38272295, slot: '83', id: 'licence-C-217c4193',
       pub: '2238a030d6895e917a01e56228a2dc65e2e5a3e9b4a12fc16b66784edf48f5ca' },
  D: { serial: 38272284, slot: '83', id: 'licence-D-b61d3095',
       pub: 'a9cf05454e01cbea598901624c7f8ad2770c8cc54c09ec131facf659ec1539f0' },
}

/** Must equal MODULE_KEYS in shared/license/token.ts (the test checks). */
const MODULES = [
  'jobs', 'payroll', 'stock', 'invoices', 'patients', 'stats', 'partners', 'ratings', 'portal', 'treatment_plans',
]

/** Must equal MODULE_REQUIRES there. A rating is given on a job; a treatment plan is made from the patient card. */
const REQUIRES = { ratings: ['jobs'], treatment_plans: ['patients'] }

/** Must equal LICENCE_SIGNING_DOMAIN there. Keeps a licence out of the updater. */
const DOMAIN = 'WIVO-LICENCE-1'

// Same encoding as shared/license/token.ts. Node has Buffer, so this is the
// short version — the round-trip is verified by that file's tests.
const b64url = buf => buf.toString('base64')
  .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')

/** The bytes a signature covers. v2 carries the domain prefix; v1 did not. */
const signedBytes = (payloadB64, v) =>
  Buffer.from(v >= 2 ? `${DOMAIN}\nWIVO1.${payloadB64}` : `WIVO1.${payloadB64}`, 'utf8')

const die = msg => { console.error(msg); process.exit(1) }

function keygen(args) {
  const out = resolve(root, flag(args, '--out') ?? 'license-private.pem')
  if (existsSync(out)) {
    console.error(`REFUSING: ${out} already exists.`)
    console.error('Generating a second keypair invalidates every licence signed with the first.')
    process.exit(1)
  }
  const { privateKey, publicKey } = generateKeyPairSync('ed25519')
  writeFileSync(out, privateKey.export({ type: 'pkcs8', format: 'pem' }), { mode: 0o600 })

  // Raw 32-byte Ed25519 public key, which is what the app verifies against.
  const der = publicKey.export({ type: 'spki', format: 'der' })
  const raw = der.subarray(der.length - 32)

  console.log(`\nPrivate key written to ${out} (mode 600).`)
  console.log('It is gitignored. Back it up somewhere you would back up a bank login.\n')
  console.log('Paste this into shared/license/keys.ts, into LICENCE_PUBLIC_KEYS:\n')
  console.log(`  '${raw.toString('hex')}'\n`)
  console.log('Or, for a TEST key, put the hex alone in a file and start the app with')
  console.log('WIVO_LICENCE_TEST_KEY pointing at it. A packaged build refuses it.\n')
}

function flag(args, name) {
  const i = args.indexOf(name)
  return i >= 0 && args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : undefined
}

/** A UUID, because `org` is matched by machines and a typo must not pass. */
const isUuid = s => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s)

/** The same reduction `normaliseOrigin` does in shared/license/token.ts. */
function origin(url) {
  const m = /^([a-zA-Z][a-zA-Z0-9+.-]*):\/\/([^/?#]+)/.exec((url ?? '').trim())
  if (!m) return null
  const scheme = m[1].toLowerCase()
  const hostPort = m[2].includes('@') ? m[2].slice(m[2].lastIndexOf('@') + 1) : m[2]
  const colon = hostPort.lastIndexOf(':')
  const hasPort = colon > hostPort.lastIndexOf(']')
  const host = (hasPort ? hostPort.slice(0, colon) : hostPort).toLowerCase()
  const port = hasPort ? hostPort.slice(colon + 1) : ''
  if (!host || (port && !/^[0-9]+$/.test(port))) return null
  const isDefault = (scheme === 'https' && port === '443') || (scheme === 'http' && port === '80')
  return port && !isDefault ? `${scheme}://${host}:${port}` : `${scheme}://${host}`
}

function moduleSetProblem(modules) {
  const unknown = modules.filter(m => !MODULES.includes(m))
  if (unknown.length) return `unknown module: ${unknown.join(', ')}`
  for (const [m, needs] of Object.entries(REQUIRES)) {
    if (!modules.includes(m)) continue
    const missing = needs.filter(n => !modules.includes(n))
    if (missing.length) return `${m} needs ${missing.join(', ')}`
  }
  return null
}

/**
 * The project's public key for `conn`: a publishable key, or the anon JWT.
 * Never a secret key: the licence is in every copy of it, and in every phone
 * that reads it. The same rule as clinics/<id>.env (scripts/clinic-config.mjs).
 */
function publicKeyProblem(key) {
  const k = (key ?? '').trim()
  if (!k) return 'the publishable key is missing'
  if (/^sb_publishable_[A-Za-z0-9_-]+$/.test(k)) return null
  if (/^sb_secret_/.test(k)) return 'that is a SECRET key (sb_secret_): only the publishable key goes into a licence'
  const parts = k.split('.')
  if (parts.length === 3 && parts[0].startsWith('eyJ')) {
    let role
    try { role = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'))?.role } catch { role = undefined }
    if (role === 'anon') return null
    return `that key's role is ${String(role ?? 'none')}, not anon: only the public key goes into a licence`
  }
  return 'that is not a publishable key (sb_publishable_…) or the anon key'
}

/**
 * Why a v2 payload's optional fields are not right, or null. The same rules
 * as licenceShapeProblem in shared/license/token.ts (makeLicense.test.ts
 * holds the two together): above all, every `conn` address is in `api`.
 */
function payloadProblem(p) {
  if (p.conn !== undefined) {
    if (!Array.isArray(p.conn) || p.conn.length === 0) return 'conn must be a non-empty list'
    const api = (p.api ?? []).map(origin).filter(Boolean)
    for (const c of p.conn) {
      const o = c && typeof c.url === 'string' ? origin(c.url) : null
      if (!o) return 'a conn address is not an address'
      if (!api.includes(o)) return `the connection ${o} is not in --api (${api.join(', ') || 'none'}): an older app would not go there, so a newer one may not either`
      const keyProblem = publicKeyProblem(c.key)
      if (keyProblem) return keyProblem
    }
  }
  if (p.slug !== undefined && !/^[a-z][a-z0-9-]{0,30}$/.test(p.slug)) return '--slug must be lowercase letters, digits and -, starting with a letter'
  if (p.web !== undefined && !/^https:\/\/[a-z0-9-]+(\.[a-z0-9-]+)+\/?$/.test(p.web)) return '--web must be https:// and a host, no path (https://wivo.dentiks.lv)'
  if (p.web !== undefined && /\.supabase\.co\/?$/.test(p.web)) return "--web is a Supabase address, not the web app's"
  if (p.channel !== undefined && p.channel !== 'stable' && p.channel !== 'beta') return '--channel must be stable or beta'
  if (p.seq !== undefined && !(Number.isInteger(p.seq) && p.seq > 0)) return 'seq must be a positive whole number'
  if (p.locations !== undefined && p.locations !== null && !(Number.isInteger(p.locations) && p.locations > 0)) return '--locations must be a whole number above 0'
  return null
}

/**
 * The optional v2 fields from the command line, over what the old licence
 * had (renew): `--publishable` (with the first --api address), `--slug`,
 * `--web`, `--channel`, `--locations`. Only the fields that have a value.
 */
function optionalFields(args, api, old) {
  const out = {}
  const value = name => {
    const v = flag(args, name)
    if (args.includes(name) && v === undefined) die(`${name} needs a value`)
    return v
  }
  const publishable = value('--publishable')
  if (publishable !== undefined) {
    const problem = publicKeyProblem(publishable)
    if (problem) die(`REFUSING --publishable: ${problem}.`)
    out.conn = [{ url: api[0], key: publishable.trim() }]
  } else if (old?.conn !== undefined) out.conn = old.conn
  for (const [name, field] of [['--slug', 'slug'], ['--web', 'web'], ['--channel', 'channel']]) {
    const v = value(name)
    if (v !== undefined) out[field] = field === 'web' ? v.replace(/\/$/, '') : v
    else if (old?.[field] !== undefined) out[field] = old[field]
  }
  const locations = value('--locations')
  if (locations !== undefined) out.locations = Number(locations)
  else if (old?.locations !== undefined) out.locations = old.locations
  return out
}

/** The issue time in seconds (§8.4): `seq`. */
const nowSeq = () => Math.floor(Date.now() / 1000)

const iso = d => d.toISOString().slice(0, 10)

/** Issue a token from a payload built by sign() or renew(). */
function rawToPublicKey(hex) {
  const der = Buffer.concat([Buffer.from('302a300506032b6570032100', 'hex'), Buffer.from(hex, 'hex')])
  return createPublicKey({ key: der, format: 'der', type: 'spki' })
}

/**
 * Ask a YubiKey for the signature, through Yubico's `ykman script`. The key's
 * own prompts (PIN, "touch the key") go straight to the terminal. `WIVO_YKMAN`
 * names another program for the tests, which have no key to touch.
 */
function signOnYubikey(letter, message) {
  const k = YUBIKEYS[letter]
  const dir = mkdtempSync(join(tmpdir(), 'wivo-licence-sign-'))
  try {
    const inFile = join(dir, 'in.json')
    const outFile = join(dir, 'out.json')
    writeFileSync(inFile, JSON.stringify({
      what: `Licence, signed by YubiKey ${letter} (${k.id})`,
      statements: [{ id: 'licence', label: 'Licence token', slot: k.slot, hex: message.toString('hex') }],
    }))
    writeFileSync(outFile, '{}')
    const [cmd, pre] = ykmanCommand() // WIVO_YKMAN: a stand-in in the tests, run with this Node on Windows too
    const r = spawnSync(cmd,
      [...pre, 'script', '--force', join(here, 'yubikey', 'setup-device.py'), 'sign', String(k.serial), inFile, outFile],
      { stdio: ['inherit', 2, 'inherit'] })  // the key's prompts go to stderr, so stdout is only the token
    if (r.error) die(`Could not run ykman (${r.error.message}). ${INSTALL_YKMAN}`)
    if (r.status !== 0) die(`The YubiKey ${letter} did not sign (above says why). No licence was made.`)
    let out
    try { out = JSON.parse(readFileSync(outFile, 'utf8')) } catch { out = {} }
    const got = (out.signed ?? []).find(s => s.id === 'licence' && s.signature_hex)
    if (!got) die(`The YubiKey ${letter} did not sign (not touched in time?). No licence was made.`)
    const sig = Buffer.from(got.signature_hex, 'hex')
    // The pinned public key decides: a signature from another key, or another
    // slot, is not a licence the app would accept, so it is not printed.
    const pub = process.env.WIVO_YUBIKEY_PUBLIC_FOR_TEST && process.env.WIVO_YKMAN
      ? process.env.WIVO_YUBIKEY_PUBLIC_FOR_TEST : k.pub
    if (!nodeVerify(null, message, rawToPublicKey(pub), sig)) {
      die(`REFUSING: the signature does not verify against ${k.id}'s public key. No licence was made.`)
    }
    return sig
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

/**
 * Whether a token is signed by a pinned licence key (C or D), as the app
 * checks it: its payload, or null. In the tests, with a stand-in ykman, the
 * test key counts instead.
 */
function verifyPinned(token) {
  const parts = token.trim().split('.')
  if (parts.length !== 3 || parts[0] !== 'WIVO1') return null
  let payload
  try { payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8')) } catch { return null }
  const test = process.env.WIVO_YKMAN && process.env.WIVO_YUBIKEY_PUBLIC_FOR_TEST
  const keys = test ? [test] : Object.values(YUBIKEYS).map(k => k.pub)
  const sig = Buffer.from(parts[2], 'base64url')
  const message = signedBytes(parts[1], payload?.v)
  return keys.some(hex => { try { return nodeVerify(null, message, rawToPublicKey(hex), sig) } catch { return false } }) ? payload : null
}

/**
 * --publish --clinic <id>: the clinic; --publish-shared: { shared: true };
 * else undefined. Refused before anything is signed.
 */
function publishTarget(args) {
  if (args.includes('--publish-shared')) {
    if (args.includes('--publish') || args.includes('--clinic')) die("--publish-shared or --publish --clinic <id>, not both: the shared channel, or a clinic's own releases.")
    if (flag(args, '--key') !== undefined) die('--publish-shared needs a YubiKey signature: a FILE key is refused by every installed app.')
    return { shared: true }
  }
  if (!args.includes('--publish')) {
    if (args.includes('--clinic')) die('--clinic goes with --publish: make-license.mjs sign … --publish --clinic <id>')
    return undefined
  }
  const id = flag(args, '--clinic')
  if (!id) die('--publish needs the clinic: --publish --clinic <id> (clinics/<id>.json)')
  if (flag(args, '--key') !== undefined) die('--publish needs a YubiKey signature: a FILE key is refused by every installed app.')
  return id
}

/** Issue the token, and publish it when asked (after the clinic is checked, before the key is touched). */
async function issueAndPublish(payload, args) {
  const problem = payload.v === 2 ? payloadProblem(payload) : null
  if (problem) die(`REFUSING: ${problem}. No licence was made.`)
  const target = publishTarget(args)
  const pub = target ? await import('./publish-licence.mjs') : null
  if (target?.shared) {
    pub.checkBeforeSigningShared(payload)
    const token = issue(payload, signerFrom(args), args.includes('--quiet'))
    await pub.publishSharedLicence({ root, token, verify: verifyPinned })
    return
  }
  const clinic = pub ? pub.checkBeforeSigning(root, target, payload) : null
  const token = issue(payload, signerFrom(args), args.includes('--quiet'))
  if (pub) await pub.publishLicence({ root, clinic, token, verify: verifyPinned })
}

/** Issue a token from a payload built by sign() or renew(). `signer` is { key } or { yubikey }. Returns it. */
function issue(payload, signer, quiet) {
  const payloadB64 = b64url(Buffer.from(JSON.stringify(payload), 'utf8'))
  const message = signedBytes(payloadB64, payload.v)
  let sig
  if (signer.key) {
    if (!existsSync(signer.key)) die(`No ${signer.key}. Run: node scripts/make-license.mjs keygen`)
    // Ed25519 signs the message directly — the algorithm argument must be null.
    sig = nodeSign(null, message, createPrivateKey(readFileSync(signer.key)))
  } else {
    sig = signOnYubikey(signer.yubikey, message)
  }
  const token = `WIVO1.${payloadB64}.${b64url(sig)}`

  if (!quiet) {
    console.log('')
    if (signer.key) {
      console.log('⚠  Signed with a FILE key, not a YubiKey. Fine for development and for')
      console.log('   testing; a real customer licence is signed by YubiKey C (no --key).')
    } else {
      const k = YUBIKEYS[signer.yubikey]
      console.log(`Signed by YubiKey ${signer.yubikey} (${k.id}); the signature verifies against its public key.`)
    }
    console.log('')
    console.log(`${payload.name} · ${payload.plan} · ${payload.seats ?? 'piiramatu'} kasutajat`)
    console.log(`Organisatsioon: ${payload.org ?? '—'}`)
    console.log(`Aadress: ${(payload.api ?? []).join(', ') || 'ükskõik milline'}`)
    console.log(`Moodulid: ${(payload.modules ?? MODULES).join(', ')}`)
    if (payload.conn) console.log(`Ühendus: ${payload.conn[0].url} (avalik võti ${payload.conn[0].key.slice(0, 18)}…)`)
    if (payload.slug || payload.web) console.log(`Veebirakendus: ${payload.web ?? '—'} · slug ${payload.slug ?? '—'}`)
    if (payload.channel) console.log(`Kanal: ${payload.channel}`)
    console.log(`Kehtib kuni ${payload.exp} (+14 päeva armuaega)\n`)
  }
  console.log(token)
  if (!quiet) console.log('')
  return token
}

/** `--key <pem>` is a file key; otherwise a YubiKey: C, or `--yubikey D`. */
function signerFrom(args) {
  const keyArg = flag(args, '--key')
  if (keyArg !== undefined) {
    if (args.includes('--yubikey')) die('--key and --yubikey together: choose one signer.')
    return { key: resolve(root, keyArg) }
  }
  if (args.includes('--key')) die('--key needs a file: --key <pem>')
  const letter = (flag(args, '--yubikey') ?? 'C').toUpperCase()
  if (!YUBIKEYS[letter]) die('--yubikey must be C or D (D is the spare)')
  return { yubikey: letter }
}

/** Today plus `days`, as YYYY-MM-DD (UTC). */
const daysFrom = (today, days) => iso(new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate() + days)))

/** `--until YYYY-MM-DD`: a real calendar date, or the tool stops. */
function untilDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value ?? '')) die(`--until must be a date, YYYY-MM-DD (such as 2026-12-31); got: ${value ?? 'nothing'}`)
  const d = new Date(`${value}T00:00:00Z`)
  if (Number.isNaN(d.getTime()) || iso(d) !== value) die(`--until is not a calendar date: ${value}`)
  return value
}

/** The licence's end: --until, else --months from today (12 by default). Never both, never in the past. */
function expiry(args, today) {
  const until = flag(args, '--until')
  const monthsArg = flag(args, '--months')
  if (args.includes('--until') && until === undefined) die('--until needs a date: --until YYYY-MM-DD')
  if (until !== undefined && monthsArg !== undefined) die('--until and --months together: choose one end.')
  if (until !== undefined) {
    const exp = untilDate(until)
    if (exp < iso(today)) die(`--until ${exp} is in the past: a licence ending before it is issued is no licence.`)
    return exp
  }
  const months = Number(monthsArg ?? '12')
  if (!Number.isInteger(months) || months <= 0) die('--months must be a whole number of months')
  return iso(new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() + months, today.getUTCDate())))
}

/**
 * The old token's payload, from `renew` or `terminate`: only from a token
 * signed by a pinned licence key (C or D, verifyPinned), or, with `--key
 * FILE` (tests and practice; every installed app refuses a FILE key's
 * licence), by that file's own key. Everything in it (organisation,
 * address, modules, v1's "everything") is signed again, so a token as a
 * customer sent it is only a claim: an edited one must never come back
 * signed (docs/SECURITY-REVIEW-2026-12.md H2). Checked before the YubiKey
 * is asked for anything.
 */
function oldPayload(args, cmd) {
  const token = args.find(a => a.startsWith('WIVO1.'))
  if (!token) die(`${cmd} needs the old token: make-license.mjs ${cmd} WIVO1.…`)
  const parts = token.trim().split('.')
  if (parts.length !== 3 || parts[0] !== 'WIVO1') die('That does not look like a Wivo token.')
  let payload
  try {
    payload = JSON.parse(Buffer.from(parts[1].replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8'))
  } catch {
    die('Could not read the old token.')
  }
  if (!verifyPinned(token) && !signedByFileKey(parts, payload, args)) {
    die(`The old token is not signed by a Wivo licence key, so nothing is ${cmd === 'renew' ? 'renewed' : 'ended'} from it: `
      + 'its organisation, address and modules would be signed as they stand. Use the token as Wivo issued it '
      + "(the clinic's releases, licences/<org>.json), not a copy someone sent; or issue a new one with sign.")
  }
  return payload
}

/** With `--key FILE`: whether that file's key signed the token (as `issue` signs it). */
function signedByFileKey(parts, payload, args) {
  const keyArg = flag(args, '--key')
  if (keyArg === undefined) return false
  try {
    const pub = createPublicKey(createPrivateKey(readFileSync(resolve(root, keyArg))))
    return nodeVerify(null, signedBytes(parts[1], payload?.v), pub, Buffer.from(parts[2], 'base64url'))
  } catch {
    return false
  }
}

/**
 * The same licence as `old`, issued today, ending on `exp`. A v1 key stays
 * v1. `extra`: the optional v2 fields (optionalFields), the old ones unless
 * the command line changed them.
 */
function carriedOver(old, base, extra = {}) {
  return old.v === 2
    ? {
        v: 2, name: base.name, plan: base.plan, seats: base.seats,
        iat: base.iat, exp: base.exp,
        org: old.org, api: old.api, modules: old.modules,
        ...extra, seq: nowSeq(),
      }
    // A v1 key renewed stays v1 and keeps meaning "everything": turning it
    // into a v2 key here would have to invent an org and an address.
    : { v: 1, name: base.name, plan: base.plan, seats: base.seats, iat: base.iat, exp: base.exp }
}

function basePayload(args, old) {
  const name = flag(args, '--name') ?? old?.name
  if (!name) die('--name "Riia kliinik" is required')

  const plan = flag(args, '--plan') ?? old?.plan ?? 'labor'
  if (!['labor', 'labor_plus'].includes(plan)) die('--plan must be labor or labor_plus')

  const seatsArg = flag(args, '--seats')
  const seats = seatsArg !== undefined
    ? (seatsArg === 'unlimited' ? null : Number(seatsArg))
    : (old ? old.seats : (plan === 'labor_plus' ? null : 5))
  if (seats !== null && (!Number.isInteger(seats) || seats <= 0)) {
    die('--seats must be a whole number of seats, or unlimited')
  }

  const today = new Date()
  return { name, plan, seats, iat: iso(today), exp: expiry(args, today) }
}

async function sign(args) {
  const base = basePayload(args)
  const org = flag(args, '--org')
  if (!org) {
    die('--org <instance uuid> is required.\n'
      + 'It is the id the updates and the setup tool already use for this clinic:\n'
      + 'the name is for a human, --org is what makes the key useless in another clinic.')
  }
  if (!isUuid(org)) die(`--org must be a UUID, got: ${org}`)

  const apiArg = flag(args, '--api')
  const api = (apiArg ?? '').split(',').map(s => s.trim()).filter(Boolean).map(a => {
    const o = origin(a)
    if (!o) die(`--api is not an address: ${a}`)
    return o
  })
  if (api.length === 0) {
    die('--api <https://…> is required.\n'
      + 'The app checks where it may connect BEFORE it connects, so the licence has\n'
      + 'to name the address. Several, comma separated, while a clinic is moving\n'
      + 'from one server to another (docs/OWN-SERVER.md).')
  }

  const modulesArg = flag(args, '--modules')
  const modules = modulesArg === 'all' || modulesArg === undefined
    ? [...MODULES]
    : modulesArg.split(',').map(s => s.trim()).filter(Boolean)
  if (modulesArg === undefined) {
    console.error('NOTE: no --modules given, so every module is switched on.')
  }
  const problem = moduleSetProblem(modules)
  if (problem) {
    die(`REFUSING: ${problem}.\n`
      + `Modules: ${MODULES.join(', ')} (or "all").\n`
      + 'A key that promises a page which cannot work is worse than a missing module.')
  }

  await issueAndPublish({
    v: 2, name: base.name, plan: base.plan, seats: base.seats,
    iat: base.iat, exp: base.exp, org, api, modules,
    ...optionalFields(args, api), seq: nowSeq(),
  }, args)
}

/**
 * Renew: carry `org`, `api` and `modules` over, move only `exp`.
 *
 * The whole point is that renewing cannot narrow a licence by accident. Typing
 * the module list again every year is how a clinic loses Stock in January.
 */
async function renew(args) {
  const old = oldPayload(args, 'renew')
  if (old.v !== 2) {
    for (const f of ['--publishable', '--slug', '--web', '--channel', '--locations']) {
      if (args.includes(f)) die(`${f} needs a v2 licence: a v1 key names no organisation or address. Use sign.`)
    }
  }
  const api = Array.isArray(old.api) ? old.api : []
  if (args.includes('--publishable') && api.length === 0) die('--publishable needs an address in the old licence (its api): use sign.')
  await issueAndPublish(carriedOver(old, basePayload(args, old), old.v === 2 ? optionalFields(args, api, old) : {}), args)
}

/** Days a licence keeps saving after its end (GRACE_DAYS in shared/license/token.ts; the test checks). */
const GRACE_DAYS = 14

/**
 * Terminate: the end of a contract (docs/RELEASE.md §7a). Everything as in
 * the old token (name, plan, seats, organisation, address, modules); only
 * the dates move: issued today, ending on --until, today + 14 days unless
 * given. Never later than the old end: that would be a renewal.
 */
async function terminate(args) {
  const old = oldPayload(args, 'terminate')
  if (args.includes('--months')) die('terminate ends on a date: --until YYYY-MM-DD (today + 14 days if not given). For a longer licence, use renew.')
  for (const f of ['--name', '--plan', '--seats', '--modules', '--org', '--api', '--publishable', '--slug', '--web', '--channel', '--locations']) {
    if (args.includes(f)) die(`terminate keeps the licence as it is: ${f} is not changed here. Use renew or sign for that.`)
  }
  const today = new Date()
  if (old.exp && old.exp < iso(today)) die(`The old licence already ended on ${old.exp}: there is nothing to end.`)
  // By default 14 days from today, or the licence's own end if that comes sooner.
  const fortnight = daysFrom(today, 14)
  const exp = args.includes('--until') ? expiry(args, today) : (old.exp && old.exp < fortnight ? old.exp : fortnight)
  if (old.exp && exp > old.exp) die(`--until ${exp} is after the licence's own end, ${old.exp}: that is a renewal, not an end. Use renew.`)
  const iat = iso(today)
  if (old.iat && !(iat > old.iat)) {
    console.error(`NOTE: the old licence was issued ${old.iat}, not before today. Desktops take a delivered licence only when it was issued on a later day,`)
    console.error('so with --publish this one is refused; paste it in Settings → Licence on each machine, or terminate tomorrow.')
  }
  const keep = {}
  for (const f of ['conn', 'slug', 'web', 'channel', 'locations']) if (old[f] !== undefined) keep[f] = old[f]
  const payload = carriedOver(old, { name: old.name, plan: old.plan ?? 'labor', seats: old.seats ?? null, iat, exp }, keep)
  if (!payload.name) die('The old token names no clinic.')
  const readOnly = daysFrom(new Date(`${exp}T00:00:00Z`), GRACE_DAYS + 1)
  console.error(`\nLepingu lõpetamine: ${payload.name}`)
  console.error(`  Praegune litsents: välja antud ${old.iat ?? '—'}, kehtib kuni ${old.exp ?? '—'}`)
  console.error(`  Uus litsents:      välja antud ${iat}, kehtib kuni ${exp}`)
  console.error(`  Pärast ${exp} on 14 päeva armuaega; alates ${readOnly} saab Wivo ainult lugeda.`)
  console.error('  Võrguühenduseta masin hoiab oma praegust litsentsi (võrguühenduseta lukustust pole).\n')
  await issueAndPublish(payload, args)
}

/** Check a token against a public key, the way the app does. */
function verify(args) {
  const token = args.find(a => a.startsWith('WIVO1.'))
  if (!token) die('verify needs a token')
  const pub = flag(args, '--public')
  if (!pub) die('--public <64 hex chars, or a file containing them>')
  const hex = (existsSync(resolve(root, pub)) ? readFileSync(resolve(root, pub), 'utf8') : pub)
    .trim().replace(/^0x/i, '')
  if (!/^[0-9a-fA-F]{64}$/.test(hex)) die('--public must be 32 bytes of hex')

  const [, payloadB64, sigB64] = token.trim().split('.')
  const payload = JSON.parse(Buffer.from(payloadB64.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8'))
  const der = Buffer.concat([Buffer.from('302a300506032b6570032100', 'hex'), Buffer.from(hex, 'hex')])
  const ok = nodeVerify(
    null,
    signedBytes(payloadB64, payload.v),
    createPublicKey({ key: der, format: 'der', type: 'spki' }),
    Buffer.from(sigB64.replace(/-/g, '+').replace(/_/g, '/'), 'base64'),
  )
  console.log(ok ? `OK · v${payload.v} · ${payload.name} · kuni ${payload.exp}` : 'NOT VALID')
  if (!ok) process.exit(1)
}

const [cmd, ...rest] = process.argv.slice(2)
if (cmd === 'keygen') keygen(rest)
else if (cmd === 'sign') await sign(rest)
else if (cmd === 'renew') await renew(rest)
else if (cmd === 'terminate') await terminate(rest)
else if (cmd === 'verify') verify(rest)
else {
  console.log('Usage:')
  console.log('  node scripts/make-license.mjs keygen [--out license-test-private.pem]')
  console.log('  node scripts/make-license.mjs sign --org <uuid> --name "Lab OÜ" --api https://…')
  console.log('        [--modules jobs,payroll,stock|all] [--plan labor|labor_plus]')
  console.log('        [--months 12 | --until YYYY-MM-DD] [--seats 5|unlimited] [--quiet]')
  console.log('        [--publishable sb_publishable_…] [--slug <name>] [--web https://…] [--channel stable|beta] [--locations N]')
  console.log('        the connection (first --api address and its publishable key) and the web app (§4.1)')
  console.log('        signed by YubiKey C (PIN, touch); [--yubikey D] for the spare,')
  console.log('        or [--key <pem>] for a FILE key (development and testing only)')
  console.log('        [--publish --clinic <id>]: also into the clinic releases (licence.json),')
  console.log('        where its desktops take it within 30 minutes')
  console.log('        or [--publish-shared]: onto the shared channel, licences/<org>.json (the shared build wivo;')
  console.log('        uploaded only with WIVO_R2_* set, docs/UPDATES-CHANNEL.md)')
  console.log('  node scripts/make-license.mjs renew WIVO1.… [--months 12 | --until YYYY-MM-DD] [--yubikey D|--key <pem>] [--publish --clinic <id>]')
  console.log('  node scripts/make-license.mjs terminate WIVO1.… [--until YYYY-MM-DD, today + 14 days if not given] --publish --clinic <id>')
  console.log('        the end of a contract: the same licence, issued today, ending then (docs/RELEASE.md §7a)')
  console.log('  node scripts/make-license.mjs verify WIVO1.… --public <hex|file>')
  console.log('')
  console.log(`  modules: ${MODULES.join(', ')}`)
  process.exit(1)
}
