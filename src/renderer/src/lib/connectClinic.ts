/**
 * "Connect Wivo to your clinic" (RIGA-GO-LIVE.md B1.4, B1.7;
 * docs/PLAN-SELF-SERVE-ONBOARDING.md §3.2, §4.2): when it is shown, and what
 * its answers mean. The rules a licence must meet are shared/license/connect.
 */
import type { ConnectRefusal, LicencePreview } from '@shared/license/connect'
import { licenceAllowsApi, licenceConnection, normaliseOrigin, type LicencePayload } from '@shared/license/token'
import type { TestCopyProblem } from './testCopy'
import { markClaimPending } from './ownerClaim'
import { t } from '@/lib/i18n'

/**
 * Whether the app opens on the connect screen instead of the sign-in: a
 * build without its own address that has no licence to connect with, or
 * whose licence names a project no build may use. A build with its own
 * address (a clinic's installer) never does: it connects as it always has,
 * and a refusal there is the banner's (components/TestCopyBanner).
 */
export function showConnectScreen(problem: TestCopyProblem, buildHasAddress: boolean): boolean {
  if (problem === 'no-licence') return true
  return !buildHasAddress && problem === 'production-refused'
}

const REFUSALS: readonly ConnectRefusal[] = [
  'malformed', 'bad_signature', 'not_enforced', 'no_connection', 'production', 'slug', 'web', 'unsupported',
]

/** A preview from the main process, checked: IPC hands back whatever was sent. */
export function previewFromBridge(v: unknown): LicencePreview {
  if (!v || typeof v !== 'object') return { ok: false, reason: 'malformed' }
  const p = v as Record<string, unknown>
  if (p.ok === true && typeof p.name === 'string' && typeof p.url === 'string' && typeof p.exp === 'string') {
    return { ok: true, name: p.name, org: typeof p.org === 'string' ? p.org : null, url: p.url, exp: p.exp }
  }
  const reason = REFUSALS.find(r => r === p.reason)
  return { ok: false, reason: reason ?? 'malformed' }
}

/** What a refusal says to the person at the screen. Never a command, never a database word. */
export function refusalText(reason: ConnectRefusal): string {
  switch (reason) {
    case 'malformed': return t('connect.refusedMalformed')
    case 'bad_signature': return t('connect.refusedSignature')
    case 'not_enforced': return t('connect.refusedNotEnforced')
    case 'no_connection': return t('connect.refusedNoConnection')
    case 'production': return t('connect.refusedProduction')
    case 'slug': return t('connect.refusedSlug')
    case 'web': return t('connect.refusedWeb')
    case 'unsupported': return t('connect.refusedUnsupported')
  }
}

/** The address a person can recognise: the host only. */
export const hostOf = (url: string): string => {
  try { return new URL(url).host } catch { return url }
}

/**
 * What comes after a licence is installed: the app reloads, connected (the
 * client is built once, when the app loads).
 *
 * The owner claim (docs/PLAN-SELF-SERVE-ONBOARDING.md §6.5): a clinic set up
 * by provisioning has no owner yet, and nobody could sign in. Nothing can
 * ask the clinic before the reload (there is no connection yet), so a licence
 * that names its organisation is marked here ('check-owner'); the next
 * sign-in screen asks the clinic's own `wivo-update` and shows "Create the
 * owner account" instead while the clinic can still be claimed
 * (components/Auth/OwnerClaim SignInOrClaim). A clinic with an owner, or
 * with nothing to claim, opens on the sign-in as before.
 */
export function afterConnect(org: string | null = null, mark: (org: string | null) => boolean = markClaimPending): 'check-owner' | 'sign-in' {
  return mark(org) ? 'check-owner' : 'sign-in'
}

/**
 * What installing a licence in Settings -> Licence means for the connection
 * the app has now (the client is built once, when the app loads):
 *
 *  - 'other-server': it does not allow this address, or (a build with its
 *    own address) it connects elsewhere; saying "installed" would be a lie
 *    that shows up as failing saves ten minutes later;
 *  - 'reconnect': the shared build, and the licence connects elsewhere than
 *    now: the app reloads to connect there (the owner's own decision, as
 *    pasting a licence always was);
 *  - 'installed': nothing about the connection changes.
 */
export function licenceInstallOutcome(
  payload: LicencePayload, apiUrl: string, buildHasAddress: boolean,
): 'other-server' | 'reconnect' | 'installed' {
  const conn = licenceConnection(payload)
  const here = normaliseOrigin(apiUrl)
  if (conn && conn.url !== here) return buildHasAddress ? 'other-server' : 'reconnect'
  if (!licenceAllowsApi(payload, apiUrl)) return 'other-server'
  return 'installed'
}
