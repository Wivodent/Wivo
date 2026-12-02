/**
 * Settings -> Devices (sql/169, docs/PLAN-SELF-SERVE-ONBOARDING.md 5.6): every
 * Wivo installation of the clinic says it is running, and the owner and
 * admins see the list. In the clinic's own database only; Wivo reads none of
 * it.
 *
 * What an installation says: a random id (the desktop's from userData, the
 * phone's from this browser's storage), desktop or phone, the version, the
 * build, where a desktop takes its updates from, and the platform. Nothing
 * about the person or the computer.
 *
 * When: at sign-in, then every 6 hours on a desktop and when a phone app comes
 * back to the front; never more than once an hour from one app (the database
 * also writes at most once an hour unless something changed). A database
 * without sql/169 is asked once and then left alone: nothing shows, nothing
 * retries.
 */
import { useEffect } from 'react'
import { useAuth } from '../context/AuthContext'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from './supabase'
import { APP_VERSION, appClient } from './appVersion'
import { jobStagesUnavailable } from './jobStages'

export type DeviceKind = 'desktop' | 'phone'
export type DevicePlatform = 'win32' | 'darwin' | 'linux' | 'ios' | 'android' | 'web'

export interface DeviceReport {
  device: string
  kind: DeviceKind
  version: string
  build: string
  updateSource: string | null
  platform: DevicePlatform
}

export interface DeviceRow {
  id: string
  kind: DeviceKind
  version: string
  build: string
  update_source: string | null
  platform: DevicePlatform
  name: string | null
  first_seen_at: string
  last_seen_at: string
}

/** One hour: the least time between two reports from one app. */
export const REPORT_EVERY_MS = 60 * 60 * 1000
/** A desktop left running says so again after this long. */
export const DESKTOP_REPEAT_MS = 6 * 60 * 60 * 1000

const PHONE_ID_KEY = 'wivo.installation-id'
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/

/** The build an app reports: its id when packaged ('dentiks', 'wivo'; a phone: 'web'), 'dev' or 'test' otherwise. */
export function reportedBuild(mode: string, packagedBuild: string | null | undefined, kind: DeviceKind): string {
  if (mode === 'test') return 'test'
  if (mode !== 'production') return 'dev'
  if (kind === 'phone') return 'web'
  const b = (packagedBuild ?? '').trim().toLowerCase()
  return /^[a-z0-9][a-z0-9-]{0,39}$/.test(b) ? b : 'main'
}

/** The platform a phone app is on, from the browser. Only the platform is reported, never the browser's string. */
export function phonePlatform(userAgent: string): DevicePlatform {
  if (/iPhone|iPad|iPod/i.test(userAgent)) return 'ios'
  if (/Android/i.test(userAgent)) return 'android'
  return 'web'
}

/** A desktop's platform from the main process; anything else is reported as the web. */
export function desktopPlatform(p: string | null | undefined): DevicePlatform {
  return p === 'win32' || p === 'darwin' || p === 'linux' ? p : 'web'
}

/** A phone app's id: made once and kept in this browser. Null when the browser keeps nothing. */
export function phoneInstallationId(storage: Pick<Storage, 'getItem' | 'setItem'> | null): string | null {
  if (!storage) return null
  try {
    const kept = storage.getItem(PHONE_ID_KEY)
    if (kept && UUID.test(kept)) return kept
    const id = crypto.randomUUID()
    storage.setItem(PHONE_ID_KEY, id)
    return storage.getItem(PHONE_ID_KEY) === id ? id : null
  } catch {
    return null
  }
}

/** What this app says about itself, or null when it has no id (nothing is reported then). */
export async function thisDevice(): Promise<DeviceReport | null> {
  const mode = import.meta.env.MODE
  if (appClient() === 'desktop') {
    const bridge = window.wivo
    const inst = await bridge?.installation?.().catch(() => null)
    if (!inst?.id) return null
    const info = await bridge?.updateInfo?.().catch(() => null)
    return {
      device: inst.id, kind: 'desktop', version: APP_VERSION,
      build: reportedBuild(mode, info?.build, 'desktop'),
      updateSource: info?.source ?? null,
      platform: desktopPlatform(inst.platform),
    }
  }
  const id = phoneInstallationId(typeof localStorage === 'undefined' ? null : localStorage)
  if (!id) return null
  return {
    device: id, kind: 'phone', version: APP_VERSION,
    build: reportedBuild(mode, null, 'phone'), updateSource: null,
    platform: phonePlatform(typeof navigator === 'undefined' ? '' : navigator.userAgent),
  }
}

// -- Reporting --------------------------------------------------------------------

/** This app's own reporting state: when it last reported, and whether the database has no list. */
export interface ReportState { lastAt: number; unavailable: boolean; running: boolean }
const state: ReportState = { lastAt: Number.NEGATIVE_INFINITY, unavailable: false, running: false }

/** Should a report go now? Not within the hour, not twice at once, never again to a database without the list. */
export function reportDue(s: ReportState, now: number): boolean {
  return !s.unavailable && !s.running && now - s.lastAt >= REPORT_EVERY_MS
}

/**
 * Says this installation is running. Silent: a failure is never shown, and
 * a database without sql/169 is not asked again in this session.
 */
export async function reportThisDevice(
  now = Date.now(),
  deps: { device: () => Promise<DeviceReport | null>; rpc: (args: Record<string, unknown>) => Promise<{ error: { code?: string | null } | null }> } = {
    device: thisDevice,
    rpc: async args => await supabase.rpc('report_device_seen', args),
  },
  s: ReportState = state,
): Promise<'sent' | 'skipped' | 'unavailable' | 'failed'> {
  if (!reportDue(s, now)) return s.unavailable ? 'unavailable' : 'skipped'
  s.running = true
  try {
    const d = await deps.device()
    if (!d) return 'skipped'
    const { error } = await deps.rpc({
      p_device: d.device, p_kind: d.kind, p_version: d.version, p_build: d.build,
      p_update_source: d.updateSource, p_platform: d.platform,
    })
    // Whatever the answer, not again within the hour: a refusal is not retried in a loop.
    s.lastAt = now
    if (error && jobStagesUnavailable(error)) { s.unavailable = true; return 'unavailable' }
    return error ? 'failed' : 'sent'
  } catch {
    s.lastAt = now
    return 'failed'
  } finally {
    s.running = false
  }
}

/**
 * Reports while someone is signed in: at once, then every 6 hours on a
 * desktop, and when a phone app comes back to the front.
 */
export function useDeviceReport(signedIn: boolean): void {
  useEffect(() => {
    if (!signedIn) return
    void reportThisDevice()
    const desktop = appClient() === 'desktop'
    const timer = desktop ? setInterval(() => { void reportThisDevice() }, DESKTOP_REPEAT_MS) : null
    const onShow = () => { if (document.visibilityState === 'visible') void reportThisDevice() }
    if (!desktop) document.addEventListener('visibilitychange', onShow)
    return () => {
      if (timer) clearInterval(timer)
      if (!desktop) document.removeEventListener('visibilitychange', onShow)
    }
  }, [signedIn])
}

/** Renders nothing: mounted where the app is signed in with the second factor (AuthGuard, MobileAuthGuard). */
export function DeviceReporter(): null {
  const { user } = useAuth()
  useDeviceReport(!!user)
  return null
}

// -- The list ------------------------------------------------------------------------

export interface DevicesAnswer { rows: DeviceRow[]; unavailable: boolean }

/** The clinic's devices, newest seen first (owner and admins; RLS gives nobody else a row). */
export function useDevices(enabled: boolean) {
  return useQuery<DevicesAnswer>({
    queryKey: ['app-devices'],
    enabled,
    staleTime: 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.from('app_device_seen')
        .select('id, kind, version, build, update_source, platform, name, first_seen_at, last_seen_at')
        .order('last_seen_at', { ascending: false })
      if (error) {
        if (jobStagesUnavailable(error)) return { rows: [], unavailable: true }
        throw error
      }
      return { rows: (data ?? []) as DeviceRow[], unavailable: false }
    },
  })
}

export function useDeviceActions() {
  const qc = useQueryClient()
  const done = () => qc.invalidateQueries({ queryKey: ['app-devices'] })
  return {
    rename: async (id: string, name: string) => {
      const { error } = await supabase.rpc('set_device_name', { p_device: id, p_name: name })
      if (error) throw error
      await done()
    },
    remove: async (id: string) => {
      const { error } = await supabase.rpc('remove_device', { p_device: id })
      if (error) throw error
      await done()
    },
  }
}

/** This app's own id, to mark "This device" on the list. */
export function useThisDeviceId(): string | null {
  const { data = null } = useQuery<string | null>({
    queryKey: ['this-device-id'],
    staleTime: Infinity,
    queryFn: async () => (await thisDevice())?.device ?? null,
  })
  return data
}

// -- The summary line -----------------------------------------------------------------

/** Owner or admin of the clinic (sql/169's readers; sql/070 is_org_admin). */
export function isOrgAdmin(auth: { role?: string | null; profile?: { org_role?: string | null } | null }): boolean {
  return auth.role === 'owner' || auth.profile?.org_role === 'owner' || auth.profile?.org_role === 'admin'
}

/** Is version a older than b? */
export const versionOlder = (a: string, b: string): boolean => cmp(a, b) < 0

/** Compares two versions: below zero when a is older. */
function cmp(a: string, b: string): number {
  const pa = a.split(/[.+-]/).slice(0, 3).map(Number)
  const pb = b.split(/[.+-]/).slice(0, 3).map(Number)
  for (let i = 0; i < 3; i++) if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) - (pb[i] || 0)
  return 0
}

/** How many desktops and phones, the newest version among them, and how many are on an older one. */
export function deviceSummary(rows: readonly Pick<DeviceRow, 'kind' | 'version'>[]): { desktops: number; phones: number; newest: string | null; behind: number } {
  const newest = rows.reduce<string | null>((n, r) => (n === null || cmp(r.version, n) > 0 ? r.version : n), null)
  return {
    desktops: rows.filter(r => r.kind === 'desktop').length,
    phones: rows.filter(r => r.kind === 'phone').length,
    newest,
    behind: newest ? rows.filter(r => cmp(r.version, newest) < 0).length : 0,
  }
}
