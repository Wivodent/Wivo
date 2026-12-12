/**
 * "Connect Wivo to your clinic" (RIGA-GO-LIVE.md B1.4, B1.7;
 * docs/PLAN-SELF-SERVE-ONBOARDING.md §3.2, §4.2, §4.4): what a licence must
 * be before an app connects with it. One set of rules for the desktop's
 * first-start screen (checked in the main process with Node's crypto) and
 * for the web app (checked in the browser with WebCrypto, webVerify.ts).
 *
 * Pure: the signature check is done by the caller, which passes in whether
 * the token parsed and the payload it verified (or null).
 */
import { isLicenceSlug, licenceConnection, licenceWeb, normaliseOrigin, type LicencePayload } from './token'

/**
 * Projects no build ever connects to, by their IDs (B1.6): production, which
 * was Tallinn's (wrtucsfmpbwekugzzzxw). It stays here after the project is
 * deleted, so its ref is never used again. Keep in step with PRODUCTION_REF in
 * src/renderer/src/lib/testCopy.ts (connect.test.ts compares them).
 */
export const REFUSED_PROJECT_REFS: readonly string[] = ['wrtucsfmpbwekugzzzxw']

/** Whether an address is one of the refused projects'. */
export const isRefusedProject = (url: string): boolean =>
  REFUSED_PROJECT_REFS.some(ref => (url ?? '').toLowerCase().includes(ref))

export type ConnectRefusal =
  /** Not a licence token at all. */
  | 'malformed'
  /** Not signed by a Wivo licence key, or edited. */
  | 'bad_signature'
  /** This build checks no licence, so it cannot trust one to say where to connect. */
  | 'not_enforced'
  /** A valid licence that names no connection (an older licence: ask Wivo for a new one). */
  | 'no_connection'
  /** It names a project no build connects to (B1.6). */
  | 'production'
  /** Web app: the licence's slug is not this address's (`<slug>.wivodent.com`). */
  | 'slug'
  /** Web app: the licence's web address is not this one. */
  | 'web'
  /** Web app: this browser cannot check an Ed25519 signature. */
  | 'unsupported'

export type LicencePreview =
  | { ok: true; name: string; org: string | null; url: string; exp: string }
  | { ok: false; reason: ConnectRefusal }

/** The verdict on a licence for connecting, from what the caller's signature check found. */
export function licencePreviewOf(o: {
  /** Whether the text is a well-formed token (parseToken). */
  parsed: boolean
  /** Whether this build checks signatures at all. */
  enforced: boolean
  /** The payload when the signature verified, else null. */
  payload: LicencePayload | null
}): LicencePreview {
  if (!o.parsed) return { ok: false, reason: 'malformed' }
  if (!o.enforced) return { ok: false, reason: 'not_enforced' }
  if (!o.payload) return { ok: false, reason: 'bad_signature' }
  const conn = licenceConnection(o.payload)
  if (!conn) return { ok: false, reason: 'no_connection' }
  if (isRefusedProject(conn.url)) return { ok: false, reason: 'production' }
  return { ok: true, name: o.payload.name, org: o.payload.org ?? null, url: conn.url, exp: o.payload.exp }
}

/** Wivo's own domain: each clinic's web app is `<slug>.wivodent.com` (§4.4). */
export const WEB_APP_DOMAIN = 'wivodent.com'

/**
 * Whether a licence belongs to the web address it was read on (§4.4, §16):
 * at `<slug>.wivodent.com` the slug must be the licence's; anywhere else (a
 * clinic's own domain) the licence's `web` must be exactly this origin. So a
 * licence copied to another clinic's address is refused, and so is one
 * without either field.
 */
export function webHostProblem(payload: LicencePayload, origin: string): 'slug' | 'web' | null {
  let host: string
  let here: string | null
  try {
    const u = new URL(origin)
    host = u.hostname.toLowerCase()
    here = normaliseOrigin(u.origin)
  } catch {
    return 'web'
  }
  const suffix = `.${WEB_APP_DOMAIN}`
  if (host.endsWith(suffix)) {
    const label = host.slice(0, -suffix.length)
    // One label only: a.b.wivodent.com is no clinic's address.
    if (label.includes('.') || !isLicenceSlug(payload.slug) || payload.slug !== label) return 'slug'
    return null
  }
  const web = licenceWeb(payload)
  return web && here && normaliseOrigin(web) === here ? null : 'web'
}
