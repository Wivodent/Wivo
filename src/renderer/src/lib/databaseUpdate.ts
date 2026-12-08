/**
 * "Database update ready", for approvers (docs/ARCHITECTURE-INSTANCES.md 5b):
 * which version the clinic's own list offers, and asking the clinic's own
 * `wivo-update` to install it, or to check the list now. The function checks
 * everything itself (signature, list, package, ledger); the app only asks.
 */
import { compareVersions, type IndexEntry } from '@shared/release/release'
import { t } from '@/lib/i18n'
import { supabase } from './supabase'
import type { UpdateStatus } from './updateStatus'

/**
 * The newest version the list offers above the installed one, not
 * withdrawn. None while the list is stale: installs wait until a current
 * list arrives (5g), and the stale warning says so instead.
 */
export function pendingDatabaseUpdate(status: UpdateStatus | null): IndexEntry | null {
  if (!status || status.stale || !status.list?.content || !status.installed) return null
  const installed = status.installed.version
  const withdrawn = new Set(status.list.content.withdrawn.map(w => w.version))
  return status.list.content.versions
    .filter(e => compareVersions(e.version, installed) > 0 && !withdrawn.has(e.version))
    .sort((a, b) => compareVersions(b.version, a.version))[0] ?? null
}

/** What `wivo-update` answered, as a person reads it. Unknown codes are shown as they are, for support. */
export function updateReasonText(reason: string): string {
  if (reason.includes(' ')) return t('dbUpdate.reasonFailed', { code: reason })
  if (reason.startsWith('list_')) return t('dbUpdate.reasonList')
  const known: Record<string, Parameters<typeof t>[0]> = {
    not_approver: 'dbUpdate.reasonNotApprover',
    not_fresh: 'dbUpdate.reasonNotFresh',
    sign_in: 'dbUpdate.reasonNotFresh',
    not_newer: 'dbUpdate.reasonNotNewer',
    too_old: 'dbUpdate.reasonTooOld',
    withdrawn: 'dbUpdate.reasonWithdrawn',
    not_listed: 'dbUpdate.reasonNotListed',
    package_unreachable: 'dbUpdate.reasonUnreachable',
    functions_not_yet: 'dbUpdate.reasonFunctionsNotYet',
    ledger_changed: 'dbUpdate.reasonHistory',
    ledger_missing: 'dbUpdate.reasonHistory',
    out_of_order: 'dbUpdate.reasonHistory',
    not_set_up: 'dbUpdate.reasonHistory',
    not_owner: 'dbUpdate.reasonNotOwner',
    // The owner of another clinic in the same project: not this clinic's owner.
    not_this_clinic: 'dbUpdate.reasonNotOwner',
    already_set_up: 'dbUpdate.reasonAlreadySetUp',
    checks_found_rows: 'dbUpdate.reasonDatabaseDiffers',
  }
  return known[reason] ? t(known[reason]) : t('dbUpdate.reasonOther', { code: reason })
}

export type UpdateAnswer = { ok: true; to?: string } | { ok: false; reason: string }

async function call(body: Record<string, unknown>): Promise<UpdateAnswer> {
  const { data, error } = await supabase.functions.invoke('wivo-update', { body, timeout: 300_000 })
  if (error) {
    // A non-2xx answer: the function's own body says why.
    const context = (error as { context?: { json?: () => Promise<unknown> } }).context
    const answer = (await context?.json?.().catch(() => null)) as { error?: string } | null
    return { ok: false, reason: answer?.error ?? 'no_answer' }
  }
  const d = data as { ok?: boolean; to?: string; reason?: string } | null
  return d?.ok ? { ok: true, to: d.to } : { ok: false, reason: d?.reason ?? 'failed' }
}

/** Installs `version`. Call it right after a fresh code (FreshCodeDialog): the function asks for one under 5 minutes old. */
export const installDatabaseUpdate = (version: string) => call({ action: 'install', version })

/** Fetches and checks the list now, instead of at the night's check. */
export const checkDatabaseUpdates = () => call({ action: 'check' })

/**
 * Sets up database updates for a database that was built before them
 * (docs/DB-UPDATES-PLAN.md 2.2): once, by the owner, right after a fresh
 * code. The clinic's own `wivo-update` checks that the database is exactly
 * what Wivo's newest signed package builds, then records it, changing
 * nothing else in it.
 */
export const setUpDatabaseUpdates = () => call({ action: 'adopt' })

/**
 * Whether to offer that: the owner, in a project that isn't set up for
 * database updates yet, whose own `wivo-update` can do it (`supported`,
 * fetchSetupSupported). Hidden in 2.5.0 on Dentiks for that last reason: its
 * deployed function predates the setup and would only fail
 * (docs/RELEASE-2.5-DENTIKS.md part 8). It shows by itself once a
 * `wivo-update` that answers 'adopt' is deployed there.
 */
export function offersSetup(a: { owner?: unknown; instance?: unknown } | null, supported: boolean): boolean {
  return supported === true && !!a && a.owner === true && a.instance === false
}

/** Whether the clinic's own `wivo-update` can set up database updates: it lists 'adopt' among its capabilities. An older one, or none, can't. */
export async function fetchSetupSupported(): Promise<boolean> {
  try {
    const { data, error } = await supabase.functions.invoke('wivo-update', { body: { action: 'capabilities' }, timeout: 15_000 })
    if (error) return false
    return supportsSetup(data)
  } catch {
    return false
  }
}

/** The capabilities answer, read strictly: only an explicit 'adopt' counts. */
export function supportsSetup(answer: unknown): boolean {
  const a = answer as { ok?: unknown; actions?: unknown } | null
  return !!a && a.ok === true && Array.isArray(a.actions) && a.actions.includes('adopt')
}

/** sql/170 adopt_approval, as the person: null in a database before it, and without the second factor. */
export async function fetchSetupApproval(): Promise<{ owner?: unknown; instance?: unknown } | null> {
  const { data, error } = await supabase.rpc('adopt_approval')
  if (error?.code === 'PGRST202') return null
  if (error) throw error
  return (data as { owner?: unknown; instance?: unknown } | null) ?? null
}
