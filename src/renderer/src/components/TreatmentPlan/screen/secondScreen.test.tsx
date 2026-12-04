/**
 * The second screen by QR code (test finding T2, sql/202) on the screens:
 * the QR code, the doctor's dialog, the patient's page on the device, and the
 * rules in the source (the device has no database client and no address of
 * its own choosing; leaving Present mode ends the code; nothing names the
 * patient).
 */
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { renderToStaticMarkup } from 'react-dom/server'
import { pt } from '@shared/plan'
import { t } from '@/lib/i18n'
import { qrModules, qrPath } from './QrCode'
import { ScreenQrDialog } from './ScreenQrDialog'
import { PlanScreenPage } from '../../../mobile/PlanScreenPage'
import { screenWebApp } from './usePlanScreen'

const src = (f: string) => readFileSync(join(__dirname, f), 'utf8')
const URL_ = `https://wivo.dentiks.lv/screen#${'c0'.repeat(32)}`
const noop = () => {}

describe('the QR code', () => {
  it('a square grid with the three finder patterns; drawn as one path, black on white', () => {
    const m = qrModules(URL_)
    expect(m.length).toBeGreaterThanOrEqual(25)
    expect(m.every(r => r.length === m.length)).toBe(true)
    const n = m.length
    for (const [r0, c0] of [[0, 0], [0, n - 7], [n - 7, 0]]) {
      for (let i = 0; i < 7; i++) {
        expect(m[r0][c0 + i]).toBe(true)
        expect(m[r0 + 6][c0 + i]).toBe(true)
      }
      expect(m[r0 + 1][c0 + 1]).toBe(false)
      expect(m[r0 + 3][c0 + 3]).toBe(true)
    }
    expect(qrPath([[true, false], [false, true]])).toBe('M4 4h1v1h-1zM5 5h1v1h-1z')
  })
})

describe('the doctor\'s dialog', () => {
  const dialog = (more: Partial<Parameters<typeof ScreenQrDialog>[0]>) => renderToStaticMarkup(
    <ScreenQrDialog session={null} opens={0} problem={null} starting={false} onStop={noop} onClose={noop} onRestart={noop} {...more} />)

  it('the code, until when it works, how many opens, Stop showing', () => {
    const html = dialog({ session: { id: 's', url: URL_, expiresAt: '2026-12-04T14:30:00' }, opens: 2 })
    expect(html).toContain('data-qr')
    expect(html).toContain('14:30')
    expect(html).toContain(t('plan.secondScreenOpens', { n: 2 }))
    expect(html).toContain('data-plan-screen-stop')
    expect(html).not.toContain(URL_)
  })
  it('ended: says so and offers a new code; a database without it: the neutral message, no new code', () => {
    const ended = dialog({ problem: 'ended' })
    expect(ended).toContain(t('plan.secondScreenEnded'))
    expect(ended).toContain('data-plan-screen-new')
    const missing = dialog({ problem: 'unavailable' })
    expect(missing).toContain(t('app.notAvailableYet'))
    expect(missing).not.toContain('data-plan-screen-new')
  })
})

describe('the patient\'s device', () => {
  it('without a code or an address: "this code has ended", in the device\'s language, nothing else', () => {
    const html = renderToStaticMarkup(<PlanScreenPage fnUrl={null} token={null} />)
    expect(html).toContain(pt('en', 'screenGone'))
    expect(html).toContain('data-screen-phase="gone"')
    expect(html).not.toContain('data-plan-choose')
  })

  it('no database client, no markup from the state, the maps as pictures; compare and choose only', () => {
    const page = readFileSync(join(__dirname, '..', '..', '..', 'mobile', 'PlanScreenPage.tsx'), 'utf8')
    expect(page).not.toMatch(/lib\/supabase|@supabase|dangerouslySetInnerHTML|innerHTML/)
    expect(page).toContain('parseScreenState(b.state)')
    expect(page).toContain('src={svgPicture(o.map)}')
    // The only things it sends: its code with since/open, or one option.
    expect(page.match(/call\(\{/g)).toHaveLength(2)
    expect(page).toContain('call({ choose: id })')
    expect(page).not.toMatch(/patientName|nimi/)
  })

  it('the clinic\'s address is this web app\'s own (its build or its signed /connection), never the link\'s', () => {
    const main = readFileSync(join(__dirname, '..', '..', '..', 'mobile', 'main.tsx'), 'utf8')
    expect(main).toContain("renderPlanScreen(BAKED ? import.meta.env.VITE_SUPABASE_URL!.trim() : boot.kind === 'connected' ? boot.boot.conn?.url ?? null : null)")
    const page = readFileSync(join(__dirname, '..', '..', '..', 'mobile', 'PlanScreenPage.tsx'), 'utf8')
    expect(page).toContain('const fnUrl = apiUrl ?')
    expect(page).not.toMatch(/location\.hash[^\n]*supabase/)
  })
})

describe('the PC', () => {
  it('the code opens the clinic\'s own web app; in test mode the test site (it talks to the test copy)', () => {
    expect(screenWebApp('test')).toBe('https://wivo-test.pages.dev')
    expect(screenWebApp('production')).toMatch(/^https:\/\//)
    // Test mode can point it at the phone app on this computer (npm run mobile:test); no other build can.
    expect(screenWebApp('test', 'http://192.168.1.20:5174')).toBe('http://192.168.1.20:5174')
    expect(screenWebApp('production', 'http://192.168.1.20:5174')).not.toContain('192.168')
  })
  it('Present mode offers it to someone who may write plans; kiosk mode does not', () => {
    const options = src('../PlanOptions.tsx')
    expect(options).toContain('{!kiosk && p.onSecondScreen && (')
    const builder = src('../PlanBuilder.tsx')
    expect(builder).toContain('onSecondScreen={canWrite ?')
  })
  it('only while Present mode or kiosk is open: leaving it unmounts the screen, which ends the code', () => {
    const builder = src('../PlanBuilder.tsx')
    expect(builder).toContain("{screenAsked && (stage === 'present' || stage === 'kiosk') && (")
    expect(builder).toContain("if (stage !== 'present' && stage !== 'kiosk') { setScreenAsked(false); setScreenDialog(false) }")
    const hook = src('usePlanScreen.ts')
    expect(hook).toMatch(/useEffect\(\(\) => \(\) => \{\s*const s = live\.current\s*if \(s\) void supabase\.rpc\('stop_plan_screen'/)
  })
  it('the patient\'s choice comes at once (realtime on this one code) and is made the plan\'s by the signed-in person', () => {
    const hook = src('usePlanScreen.ts')
    expect(hook).toContain("table: 'plan_screens', filter: `id=eq.${session.id}`")
    expect(hook).toContain('onChosen.current(r.chosen_option_id)')
    expect(src('../PlanBuilder.tsx')).toContain('chooseRef.current = id => { if (id !== chosen) void choose(id) }')
  })
  it('what the device shows is the patient view, the maps, the smiles and the theme: no patient name', () => {
    const builder = src('../PlanBuilder.tsx')
    const input = builder.slice(builder.indexOf('<SecondScreen'), builder.indexOf('/>', builder.indexOf('<SecondScreen')))
    expect(input).toContain('views: optionsProps.views')
    expect(input).toContain('theme: currentTheme()')
    expect(input).not.toMatch(/patient\.|nimi|patientName/)
  })
})
