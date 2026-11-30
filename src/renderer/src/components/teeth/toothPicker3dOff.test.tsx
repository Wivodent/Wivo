/**
 * The 3D tooth chart is off (config/features SHOW_3D_TEETH, 2026-11-30): even on
 * a machine that can draw it, for someone whose stored choice is 3D, no 2D/3D
 * switch is drawn and the chart is the 2D one. The flag is the one switch.
 */
import { describe, it, expect, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { SHOW_3D_TEETH } from '@/config/features'

vi.mock('./odontogram3dCore', () => ({ webglAvailable: () => true }))
vi.mock('../../stores/useUiPrefs', () => ({ useOdontogramView: () => '3d', setOdontogramView: () => {} }))
vi.mock('../JobDetail/MultiOdontogramPicker', () => ({ MultiOdontogramPicker: () => <span>FLAT-CHART</span> }))

const { ToothPicker } = await import('./ToothPicker')

describe('3D teeth: off', () => {
  it('the flag is off', () => {
    expect(SHOW_3D_TEETH).toBe(false)
  })

  it('no 2D/3D switch and the 2D chart, though the machine can draw 3D and 3D was chosen', () => {
    const html = renderToStaticMarkup(<ToothPicker items={[]} activeItemId={null} colorMap={{}} onToggleTooth={() => {}} />)
    expect(html).toContain('FLAT-CHART')
    expect(html).not.toMatch(/>\s*3D\s*</)
    expect(html).not.toMatch(/>\s*2D\s*</)
  })
})
