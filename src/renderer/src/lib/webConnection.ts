/**
 * The web app's connection (docs/PLAN-SELF-SERVE-ONBOARDING.md §4.4;
 * RIGA-GO-LIVE.md B1.7), resolved BEFORE the app's modules load, because the
 * database client is built when they do (lib/supabase.ts).
 *
 * In this order:
 *  1. **The build's own address** (VITE_SUPABASE_URL and _ANON_KEY): a
 *     clinic's own Cloudflare project, as Dentiks's at wivo.dentiks.lv
 *     today, or the test site. Used as it always was; nothing below runs.
 *  2. **`/connection` on this origin**: the clinic's current licence, public
 *     and signed, served by Wivo at `<slug>.wivodent.com/connection`. Its
 *     signature is checked here with WebCrypto against the licence keys
 *     (shared/license/keys.ts), and it must be this address's: the slug at
 *     `<slug>.wivodent.com`, else its `web` exactly this origin
 *     (shared/license/connect webHostProblem). Then it is kept in this
 *     browser, for the next start without a network.
 *  3. **The licence kept in this browser**, checked again the same way.
 *  4. **None:** the app shows "Connect Wivo to your clinic"
 *     (mobile/WebConnect.tsx), where the licence can be pasted or opened.
 *
 * What a licence reveals is public anyway (the project's address and its
 * publishable key, in every phone's bundle today); RLS and the second factor
 * protect the data. Each origin keeps its own storage, so two clinics in one
 * browser never share a connection.
 */
import {
  MAX_LICENCE_TEXT_BYTES, extractLicenceToken, licensedBootOf, parseToken, type LicensedBoot,
} from '@shared/license/token'
import { licencePreviewOf, webHostProblem, type ConnectRefusal } from '@shared/license/connect'
import { LICENCE_PUBLIC_KEYS } from '@shared/license/keys'
import { verifyLicenceInBrowser, webCryptoHasEd25519 } from '@shared/license/webVerify'

/** Where this browser keeps the licence it connected with. */
export const WEB_LICENCE_STORAGE_KEY = 'wivo.licence'

/** Served by Wivo on each clinic's web address (§4.4). */
export const CONNECTION_PATH = '/connection'

export interface WebCheckDeps {
  /** This page's origin (location.origin). */
  origin: string
  subtle: SubtleCrypto | undefined
  /** The keys a licence must be signed by; the pinned ones unless a test says otherwise. */
  keys?: readonly string[]
}

export type WebLicenceCheck =
  | { ok: true; token: string; boot: LicensedBoot; name: string; url: string; exp: string }
  | { ok: false; reason: ConnectRefusal }

/** A licence (pasted, opened, served or kept), checked for this address. */
export async function checkWebLicence(text: string, d: WebCheckDeps): Promise<WebLicenceCheck> {
  const token = extractLicenceToken(text)
  if (!token || !parseToken(token)) return { ok: false, reason: 'malformed' }
  const keys = d.keys ?? LICENCE_PUBLIC_KEYS
  if (!(await webCryptoHasEd25519(d.subtle))) return { ok: false, reason: 'unsupported' }
  const payload = await verifyLicenceInBrowser(token, d.subtle, keys)
  const preview = licencePreviewOf({ parsed: true, enforced: keys.length > 0, payload })
  if (!preview.ok || !payload) return preview.ok ? { ok: false, reason: 'bad_signature' } : preview
  const host = webHostProblem(payload, d.origin)
  if (host) return { ok: false, reason: host }
  return { ok: true, token, boot: licensedBootOf(payload), name: preview.name, url: preview.url, exp: preview.exp }
}

export type WebBoot =
  /** The build carries its own address: nothing to resolve. */
  | { kind: 'baked' }
  | { kind: 'connected'; boot: LicensedBoot; from: 'connection' | 'stored' }
  /** No usable licence. `reason`: why the served one was refused, if one was. */
  | { kind: 'none'; reason: ConnectRefusal | null }

export interface WebBootDeps extends WebCheckDeps {
  baked: boolean
  /** The text `/connection` served, or null (none, offline, the page's own HTML). */
  fetchConnection: () => Promise<string | null>
  stored: () => string | null
  store: (token: string) => void
}

export async function resolveWebConnection(d: WebBootDeps): Promise<WebBoot> {
  if (d.baked) return { kind: 'baked' }
  let refused: ConnectRefusal | null = null
  let served: string | null = null
  try { served = await d.fetchConnection() } catch { served = null }
  if (served) {
    const r = await checkWebLicence(served, d)
    if (r.ok) {
      try { d.store(r.token) } catch { /* private mode: checked again next time */ }
      return { kind: 'connected', boot: r.boot, from: 'connection' }
    }
    refused = r.reason
  }
  let kept: string | null = null
  try { kept = d.stored() } catch { kept = null }
  if (kept) {
    const r = await checkWebLicence(kept, d)
    if (r.ok) return { kind: 'connected', boot: r.boot, from: 'stored' }
  }
  return { kind: 'none', reason: refused }
}

/** `/connection` in a browser: its text, or null. The single-page fallback (HTML) is not a licence. */
export async function fetchConnectionText(fetchImpl: typeof fetch = fetch): Promise<string | null> {
  const res = await fetchImpl(CONNECTION_PATH, { cache: 'no-store', headers: { accept: 'application/json, text/plain' } })
  if (!res.ok) return null
  if ((res.headers.get('content-type') ?? '').includes('text/html')) return null
  const text = await res.text()
  return text.length <= MAX_LICENCE_TEXT_BYTES ? text : null
}

/** The browser's own pieces, for the phone app's entry (mobile/main.tsx). */
export function browserWebDeps(baked: boolean): WebBootDeps {
  return {
    baked,
    origin: location.origin,
    subtle: globalThis.crypto?.subtle,
    fetchConnection: () => fetchConnectionText(),
    stored: () => localStorage.getItem(WEB_LICENCE_STORAGE_KEY),
    store: token => localStorage.setItem(WEB_LICENCE_STORAGE_KEY, token),
  }
}
