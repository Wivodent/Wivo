/**
 * Settings -> Devices (sql/169): the owner and admins see the list; a worker
 * sees nothing; a database without the list shows the neutral "not available
 * yet"; "This device" is marked; an older version stands out.
 */
import { describe, expect, it, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { t } from '@/lib/i18n'
import type { DeviceRow } from '../../lib/devices'

const auth = { role: 'owner' as string, profile: { org_role: 'owner' as string } }
let answer: { data?: { rows: DeviceRow[]; unavailable: boolean }; isLoading: boolean; error: unknown } = { isLoading: false, error: null }

vi.mock('../../context/AuthContext', () => ({ useAuth: () => auth }))
vi.mock('../../lib/devices', async orig => ({
  ...(await orig<typeof import('../../lib/devices')>()),
  useDevices: () => answer,
  useThisDeviceId: () => 'd1',
  useDeviceActions: () => ({ rename: async () => {}, remove: async () => {} }),
}))

const { DevicesSection, deviceLabel } = await import('./DevicesSection')

const row = (id: string, more: Partial<DeviceRow>): DeviceRow => ({
  id, kind: 'desktop', version: '2.4.1', build: 'dentiks', update_source: 'github.com/Wivodent/wivo-dentiks-releases',
  platform: 'win32', name: null, first_seen_at: '2026-11-20T08:00:00Z', last_seen_at: '2026-12-02T09:00:00Z', ...more,
})
const ROWS = [
  row('d1', { name: 'Reception PC' }),
  row('d2', { version: '2.4.0' }),
  row('p1', { kind: 'phone', platform: 'ios', build: 'web', update_source: null }),
]
const text = (html: string) => html.replace(/<!-- -->/g, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')

describe('Settings -> Devices', () => {
  it('the owner: every device, its version, build and update source, "This device", the summary', () => {
    auth.role = 'owner'
    answer = { data: { rows: ROWS, unavailable: false }, isLoading: false, error: null }
    const html = renderToStaticMarkup(<DevicesSection />)
    const s = text(html)
    expect(s).toContain(t('devices.title'))
    expect(s).toContain('Reception PC')
    expect(s).toContain(deviceLabel(ROWS[2]))
    expect(s).toContain('github.com/Wivodent/wivo-dentiks-releases')
    expect(s).toContain(t('devices.thisDevice'))
    expect(s).toContain(t('devices.summary', { desktops: 2, phones: 1 }))
    expect(s).toContain(t('devices.behind', { n: 1, version: '2.4.1' }))
    // The older one stands out, in words too.
    expect(s).toContain(t('devices.olderVersion'))
    // A table on a wide screen, cards on a narrow one.
    expect(html).toContain('<table')
    expect(html).toContain('md:hidden')
  })

  it('an admin sees it; a worker sees nothing at all', () => {
    auth.role = 'worker'
    auth.profile.org_role = 'admin'
    answer = { data: { rows: ROWS, unavailable: false }, isLoading: false, error: null }
    expect(renderToStaticMarkup(<DevicesSection />)).toContain('data-devices')
    auth.profile.org_role = 'technician'
    expect(renderToStaticMarkup(<DevicesSection />)).toBe('')
    auth.role = 'owner'
    auth.profile.org_role = 'owner'
  })

  it('a database without the list: the neutral message, nothing about SQL', () => {
    answer = { data: { rows: [], unavailable: true }, isLoading: false, error: null }
    const s = text(renderToStaticMarkup(<DevicesSection />))
    expect(s).toContain(t('app.notAvailableYet'))
    expect(s).not.toMatch(/sql|migration/i)
  })

  it('no device yet: says how one appears', () => {
    answer = { data: { rows: [], unavailable: false }, isLoading: false, error: null }
    expect(text(renderToStaticMarkup(<DevicesSection />))).toContain(t('devices.none'))
  })

  it('in Settings for the owner and admins only, on the home page\'s App & data, and in the phone app\'s Settings', () => {
    const page = readFileSync(join(__dirname, '../SettingsPage.tsx'), 'utf8')
    expect(page).toContain(`k === 'seadmed' ? isOrgAdmin(auth)`)
    expect(page).toContain(`activeGroup === 'seadmed' && <DevicesSection />`)
    expect(readFileSync(join(__dirname, 'SettingsHome.tsx'), 'utf8')).toMatch(/g\('seadmed'.*section: 'app'/)
    expect(readFileSync(join(__dirname, '../../mobile/MobileSettings.tsx'), 'utf8')).toContain('<DevicesSection />')
  })
})
