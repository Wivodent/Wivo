/**
 * Settings -> Devices (sql/169), the app's side: what an installation says
 * about itself, how often, and that a database without the list is asked
 * once and then left alone.
 */
import { describe, expect, it, vi } from 'vitest'

vi.mock('./supabase', () => ({ supabase: { rpc: vi.fn(), from: vi.fn() } }))
vi.mock('../context/AuthContext', () => ({ useAuth: () => ({ user: null }) }))

const {
  reportedBuild, phonePlatform, desktopPlatform, phoneInstallationId, reportThisDevice, reportDue,
  deviceSummary, isOrgAdmin, versionOlder, REPORT_EVERY_MS,
} = await import('./devices')
type DeviceReport = import('./devices').DeviceReport
type ReportState = import('./devices').ReportState

const DESKTOP: DeviceReport = { device: '6f1c2a9e-5b7d-4e2a-9c1f-0a1b2c3d4e5f', kind: 'desktop', version: '2.4.1', build: 'dentiks', updateSource: 'github.com/Wivodent/wivo-dentiks-releases', platform: 'win32' }
const fresh = (): ReportState => ({ lastAt: Number.NEGATIVE_INFINITY, unavailable: false, running: false })
const memory = (): Pick<Storage, 'getItem' | 'setItem'> => {
  const m = new Map<string, string>()
  return { getItem: k => m.get(k) ?? null, setItem: (k, v) => { m.set(k, v) } }
}

describe('what an installation says', () => {
  it('the build: the packaged id, a phone "web", dev and test by mode', () => {
    expect(reportedBuild('production', 'dentiks', 'desktop')).toBe('dentiks')
    expect(reportedBuild('production', 'wivo', 'desktop')).toBe('wivo')
    expect(reportedBuild('production', null, 'desktop')).toBe('main')
    expect(reportedBuild('production', 'dentiks', 'phone')).toBe('web')
    expect(reportedBuild('development', 'dentiks', 'desktop')).toBe('dev')
    expect(reportedBuild('test', 'dentiks', 'phone')).toBe('test')
  })
  it('the platform only, never the browser string', () => {
    expect(phonePlatform('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)')).toBe('ios')
    expect(phonePlatform('Mozilla/5.0 (Linux; Android 15; Pixel 9)')).toBe('android')
    expect(phonePlatform('Mozilla/5.0 (Windows NT 10.0; Win64; x64)')).toBe('web')
    expect(desktopPlatform('win32')).toBe('win32')
    expect(desktopPlatform('aix')).toBe('web')
  })
  it('a phone app keeps one id in its browser; another browser is another device', () => {
    const a = memory()
    const id = phoneInstallationId(a)
    expect(id).toMatch(/^[0-9a-f-]{36}$/)
    expect(phoneInstallationId(a)).toBe(id)
    expect(phoneInstallationId(memory())).not.toBe(id)
    expect(phoneInstallationId(null)).toBeNull()
  })
})

describe('how often', () => {
  it('two reports within the hour are one call; after the hour, another', async () => {
    const rpc = vi.fn(async () => ({ error: null }))
    const deps = { device: async () => DESKTOP, rpc }
    const s = fresh()
    const t0 = 1_000_000_000
    expect(await reportThisDevice(t0, deps, s)).toBe('sent')
    expect(await reportThisDevice(t0 + 60_000, deps, s)).toBe('skipped')
    expect(rpc).toHaveBeenCalledTimes(1)
    expect(rpc).toHaveBeenCalledWith({
      p_device: DESKTOP.device, p_kind: 'desktop', p_version: '2.4.1', p_build: 'dentiks',
      p_update_source: 'github.com/Wivodent/wivo-dentiks-releases', p_platform: 'win32',
    })
    expect(await reportThisDevice(t0 + REPORT_EVERY_MS, deps, s)).toBe('sent')
    expect(rpc).toHaveBeenCalledTimes(2)
  })
  it('a database without the list is asked once, and nothing is shown', async () => {
    const rpc = vi.fn(async () => ({ error: { code: 'PGRST202' } }))
    const s = fresh()
    expect(await reportThisDevice(0, { device: async () => DESKTOP, rpc }, s)).toBe('unavailable')
    expect(await reportThisDevice(10 * REPORT_EVERY_MS, { device: async () => DESKTOP, rpc }, s)).toBe('unavailable')
    expect(rpc).toHaveBeenCalledTimes(1)
    expect(reportDue(s, 100 * REPORT_EVERY_MS)).toBe(false)
  })
  it('any other refusal waits the hour: no retry storm', async () => {
    const rpc = vi.fn(async () => ({ error: { code: '42501' } }))
    const s = fresh()
    expect(await reportThisDevice(5_000_000, { device: async () => DESKTOP, rpc }, s)).toBe('failed')
    expect(await reportThisDevice(5_001_000, { device: async () => DESKTOP, rpc }, s)).toBe('skipped')
    expect(rpc).toHaveBeenCalledTimes(1)
  })
  it('without an id (an older desktop, a browser that keeps nothing) nothing is sent', async () => {
    const rpc = vi.fn(async () => ({ error: null }))
    expect(await reportThisDevice(9_000_000, { device: async () => null, rpc }, fresh())).toBe('skipped')
    expect(rpc).not.toHaveBeenCalled()
  })
})

describe('the summary', () => {
  it('desktops, phones, the newest version and how many are behind it', () => {
    expect(deviceSummary([
      { kind: 'desktop', version: '2.4.1' }, { kind: 'desktop', version: '2.4.10' }, { kind: 'desktop', version: '2.3.2' },
      { kind: 'phone', version: '2.4.10' },
    ])).toEqual({ desktops: 3, phones: 1, newest: '2.4.10', behind: 2 })
    expect(deviceSummary([])).toEqual({ desktops: 0, phones: 0, newest: null, behind: 0 })
    expect(versionOlder('2.4.9', '2.4.10')).toBe(true)
    expect(versionOlder('2.4.10', '2.4.10')).toBe(false)
  })
  it('the owner and admins read it; a technician does not', () => {
    expect(isOrgAdmin({ role: 'owner', profile: null })).toBe(true)
    expect(isOrgAdmin({ role: 'worker', profile: { org_role: 'admin' } })).toBe(true)
    expect(isOrgAdmin({ role: 'worker', profile: { org_role: 'technician' } })).toBe(false)
  })
})
