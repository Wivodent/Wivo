/**
 * The shared build (`wivo`) and the shared update channel
 * (docs/PLAN-SELF-SERVE-ONBOARDING.md §3.2, §5; docs/UPDATES-CHANNEL.md): the
 * pure parts, so scripts/sharedBuild.test.ts can run them. The build itself is
 * scripts/build-shared.mjs; the release tool is scripts/release.mjs
 * `--channel stable|beta`.
 *
 * One installer for every clinic, with NO address, key or organisation
 * inside: it connects to the clinic its licence names (RIGA-GO-LIVE.md part
 * B) and reads its updates from `https://updates.wivodent.com/<channel>/`, the
 * channel its licence names. Nothing here touches the network.
 */
import { JWT_PATTERN, PRODUCTION_REF, SECRETS, TEST_REF, jwtPayload, refOf } from './clinic-config.mjs'

/** shared/release SHARED_BUILD: scripts/sharedBuild.test.ts keeps the two equal. */
export const SHARED_BUILD = 'wivo'
/** shared/release SHARED_SOURCE. */
export const SHARED_SOURCE = 'https://updates.wivodent.com'
/** The shared channel's desktop channels. `test` is never one; the web app has no beta (decision 9). */
export const SHARED_CHANNELS = ['stable', 'beta']
/** Where the build puts the installer. */
export const SHARED_OUT = `dist-${SHARED_BUILD}`
/** The permanent download link, at the channel's root: the newest stable installer (§5.1). */
export const PERMANENT_INSTALLER = 'Wivo-Setup.exe'

/** The installer of one version, as §5.1 names it. */
export const sharedInstallerName = version => `Wivo-Setup-${version}.exe`

/** The folder electron-updater reads `latest.yml` from, for one channel. */
export const sharedFeed = channel => `${SHARED_SOURCE}/${channel}`

/** `--channel`: stable or beta, nothing else. Throws with the reason. */
export function channelOption(value) {
  if (value === undefined || value === null || value === '' || value === 'true') throw new Error('--channel needs a channel: --channel stable or --channel beta')
  if (!SHARED_CHANNELS.includes(value)) throw new Error(`--channel must be stable or beta, not "${value}" (docs/UPDATES-CHANNEL.md)`)
  return value
}

/**
 * Build-time values the shared build never carries: the clinic's address
 * and key, its phone address, its organisation, its releases, its push key,
 * and error reporting (§3.2). Each is set EMPTY in the build's environment:
 * Vite takes the process's environment over the root .env, so an address in
 * the root .env (production's, the test copy's) cannot reach the bundle.
 */
export const BLANKED = [
  'VITE_SUPABASE_URL', 'VITE_SUPABASE_ANON_KEY', 'VITE_PHONE_URL', 'VITE_VAPID_PUBLIC_KEY', 'VITE_SENTRY_DSN',
  'MAIN_VITE_WIVO_RELEASES_REPO', 'MAIN_VITE_WIVO_API', 'MAIN_VITE_WIVO_ORG', 'MAIN_VITE_SENTRY_DSN',
]

/** Wivo-wide public values (§3.2: unchanged): they may come from the root .env as for every build. */
export const WIVO_WIDE = ['VITE_NETWORK_URL', 'VITE_NETWORK_ANON_KEY', 'VITE_WIVO_CONTACT_EMAIL']

/** NAME=value lines of an env file, as a Map (comments, blanks and quotes handled as Vite does for these). */
export function envValues(text) {
  const out = new Map()
  for (const raw of String(text ?? '').split(/\r?\n/)) {
    const line = raw.replace(/^﻿/, '').trim()
    if (!line || line.startsWith('#')) continue
    const m = /^(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/.exec(line)
    if (m) out.set(m[1], m[2].replace(/^(['"])(.*)\1$/, '$2').trim())
  }
  return out
}

/**
 * The shared build's environment, from the process's and the root env files
 * Vite reads (.env, .env.local, .env.production, .env.production.local, in
 * that order). `problems` empty means the build may go ahead.
 *
 * - No secret-looking variable is passed on (GH_TOKEN, R2 keys and the like),
 *   and no VITE_ value from the process: the build is what the files and this
 *   function say.
 * - BLANKED are set empty; MAIN_VITE_WIVO_BUILD is `wivo`.
 * - What the scan may find (`allowed`): the Wivo-wide Network address and its
 *   public key, when an env file gives them; nothing else.
 *
 * @param {Record<string, string | undefined>} processEnv
 * @param {string[]} envFiles  the texts of the env files that exist
 * @returns {{ env: Record<string, string>, allowed: { refs: string[], keys: string[] }, problems: string[] }}
 */
export function sharedBuildEnv(processEnv, envFiles) {
  const problems = []
  const env = {}
  for (const [name, value] of Object.entries(processEnv)) {
    if (value === undefined) continue
    if (/token|secret|password|passwd|credential|api_?key|access_?key/i.test(name)) continue
    if (/^(VITE_|MAIN_VITE_|RENDERER_VITE_|PRELOAD_VITE_)/.test(name)) continue
    env[name] = value
  }
  for (const name of BLANKED) env[name] = ''
  Object.assign(env, {
    MAIN_VITE_WIVO_BUILD: SHARED_BUILD,
    CSC_IDENTITY_AUTO_DISCOVERY: 'false',
    WIN_CSC_LINK: '',
  })

  const files = new Map()
  for (const text of envFiles) for (const [k, v] of envValues(text)) files.set(k, v)
  const refs = []
  const keys = []
  const url = files.get('VITE_NETWORK_URL')
  if (url) {
    const ref = refOf(url)
    if (!ref) problems.push('VITE_NETWORK_URL (root .env) is not a https://<ref>.supabase.co address')
    else if (ref === PRODUCTION_REF || ref === TEST_REF) problems.push("VITE_NETWORK_URL (root .env) is production's or the test copy's project, not the Wivo Network's")
    else refs.push(ref)
  }
  const key = files.get('VITE_NETWORK_ANON_KEY')
  if (key) {
    if (/^sb_publishable_[A-Za-z0-9_-]+$/.test(key)) keys.push(key)
    else if (jwtPayload(key)?.role === 'anon') keys.push(key)
    else problems.push('VITE_NETWORK_ANON_KEY (root .env) is not a public key (sb_publishable_… or the anon JWT)')
  }
  return { env, allowed: { refs, keys }, problems }
}

const PUBLISHABLE = /sb_publishable_[A-Za-z0-9_-]{8,}/g
const SUPABASE_HOST = /([a-z0-9]{20})\.supabase\.co/g

/**
 * What the shared build's bundle (out/, or the packaged resources) may not
 * hold (§3.2, §16): a secret of any known shape; any JWT or publishable key
 * but the Wivo Network's public one; any `<ref>.supabase.co` address but the
 * Network's and the test copy's. The test copy's is there on purpose:
 * lib/testCopy.ts names it so that test mode connects nowhere else and a
 * packaged build refuses it. Production's ref is only ever a bare id there, to
 * refuse it, never an address.
 * @param {string} text  one file's text (latin1 is fine; an asar is scanned the same way)
 * @param {{ refs: string[], keys: string[] }} allowed  from sharedBuildEnv
 * @returns {string[]} what was found, empty when clean
 */
export function sharedBundleProblems(text, allowed) {
  const found = []
  for (const [shape, what] of SECRETS) if (shape.test(text)) found.push(what)
  for (const token of new Set(text.match(JWT_PATTERN) ?? [])) {
    if (allowed.keys.includes(token)) continue
    found.push(`a token (role: ${String(jwtPayload(token)?.role ?? 'none')})`)
  }
  for (const key of new Set(text.match(PUBLISHABLE) ?? [])) {
    if (!allowed.keys.includes(key)) found.push(`a publishable key (${key.slice(0, 18)}…)`)
  }
  for (const m of new Set([...text.matchAll(SUPABASE_HOST)].map(x => x[1]))) {
    if (m === TEST_REF || allowed.refs.includes(m)) continue
    found.push(`a Supabase address (${m}.supabase.co${m === PRODUCTION_REF ? ", production's" : ''})`)
  }
  return found
}

/**
 * The shared installer's app-update.yml: a generic feed at the shared
 * channel's `stable` folder (the app moves it to its licence's channel at run
 * time), never GitHub. Null when it is right.
 */
export function sharedAppUpdateYmlProblem(text) {
  if (!String(text ?? '').trim()) return 'missing: the installer would have no update feed'
  if (/provider:\s*github/.test(text)) return "it points at GitHub's release feed (main's), which must never reach the shared installer"
  if (!/provider:\s*generic/.test(text)) return 'it is not a generic feed'
  const url = /url:\s*['"]?([^'"\s]+)/.exec(text)?.[1]
  if (url !== sharedFeed('stable')) return `it reads ${url ?? 'no address'}, not ${sharedFeed('stable')}`
  return null
}
