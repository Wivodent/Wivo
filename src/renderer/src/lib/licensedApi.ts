/**
 * What this machine's licence says, synchronously, because lib/supabase.ts
 * asks while it is building the client, before any request exists to cancel:
 *
 *  - the API addresses the licence allows (empty = no restriction);
 *  - where it connects, the licence's `conn` (RIGA-GO-LIVE.md part B,
 *    docs/PLAN-SELF-SERVE-ONBOARDING.md §3.2), and the web app's address.
 *
 * The desktop asks its main process (main/license.ts licensedBoot), which
 * verified the licence. The web app has no main process: its connection is
 * read and verified before the app is loaded (lib/webConnection.ts) and set
 * here with setWebLicence.
 *
 * No answer (a preload older than the bridge, a renderer opened in a plain
 * browser tab) means no restriction and no connection from a licence: the
 * build's own values decide, as before.
 */
import {
  NO_LICENSED_BOOT, normaliseOrigin, type LicensedBoot, type LicenceConnection,
} from '@shared/license/token'

let webBoot: LicensedBoot | null = null

/** The web app: the connection its verified licence names (lib/webConnection.ts). Before the client is built. */
export function setWebLicence(boot: LicensedBoot | null): void {
  webBoot = boot
}

type Bridge = { licensedApi?: () => string[]; licensedBoot?: () => unknown }
const bridge = (): Bridge | undefined => (window as unknown as { wivo?: Bridge }).wivo

const strings = (v: unknown): string[] =>
  Array.isArray(v) ? v.filter((a): a is string => typeof a === 'string' && a.trim() !== '') : []

/** A boot value from the bridge, checked field by field: IPC hands back whatever was sent. */
export function bootFromBridge(v: unknown): LicensedBoot | null {
  if (!v || typeof v !== 'object') return null
  const b = v as Record<string, unknown>
  const c = b.conn as Partial<LicenceConnection> | null | undefined
  const url = c && typeof c.url === 'string' ? normaliseOrigin(c.url) : null
  const conn = url && c && typeof c.key === 'string' && c.key.trim() ? { url, key: c.key.trim() } : null
  return {
    api: strings(b.api),
    conn,
    web: typeof b.web === 'string' && b.web ? b.web : null,
    name: typeof b.name === 'string' ? b.name : null,
    org: typeof b.org === 'string' ? b.org : null,
    channel: b.channel === 'beta' ? 'beta' : 'stable',
  }
}

export function licensedBoot(): LicensedBoot {
  if (webBoot) return webBoot
  try {
    const w = bridge()
    const boot = bootFromBridge(w?.licensedBoot?.())
    if (boot) return boot
    // An older main process: only the addresses, as before.
    return { ...NO_LICENSED_BOOT, api: strings(w?.licensedApi?.()) }
  } catch {
    return NO_LICENSED_BOOT
  }
}

/**
 * The API addresses this machine's licence allows. Empty means no
 * restriction, and that is the answer in every case where the question
 * cannot be put. A licence must never be the reason a clinic cannot reach
 * its own database by accident, only on purpose, when the address genuinely
 * is not the one it was issued for.
 */
export function licensedApiOrigins(): string[] {
  return licensedBoot().api
}
