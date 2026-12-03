/**
 * Settings → Prices: a framework type (docs/PLAN-FRAMEWORK.md §6.1). The
 * toggle, the option it stands for (one type per option), the required
 * price, and the pre-fill from the option's library values. Server rendered.
 */
import '../../lib/_domStub'
import { describe, it, expect } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import type { WorkType } from '@shared/pricing/workTypes'
import type { WorkOption } from '@shared/pricing/workOptions'
import { t } from '@/lib/i18n'
import { FrameworkTypeBlock, frameworkRefusal, standForOption } from './FrameworkTypeBlock'
import { workTypeList } from '../../stores/useSettings'

const library: WorkOption[] = [
  { id: 'metal-bar', nimi: 'Metal bar', lisahind: 144, kulu: 40, yhik: 'hammas' },
  { id: 'peek-bar', nimi: 'PEEK bar', lisahind: 300 },
]
const bar: WorkType = { nimi: 'Titanium bar', hex: '#000', raam: true, hind: 650, raamValik: 'metal-bar' }
const other: WorkType = { nimi: 'PEEK framework', hex: '#000', raam: true, hind: 300, raamValik: 'peek-bar' }
const render = (type: WorkType) =>
  renderToStaticMarkup(<FrameworkTypeBlock type={type} types={[type, other]} library={library} onPatch={() => {}} />).replace(/<!-- -->/g, '')

describe('a framework type in Settings → Prices', () => {
  it('on: the option it stands for, the note; an option another type stands for is taken', () => {
    const html = render(bar)
    expect(html).toContain('data-framework-type="on"')
    expect(html).toContain(t('framework.standsFor'))
    expect(html).toContain(t('framework.standsForNote', { option: 'Metal bar' }))
    expect(html).toMatch(new RegExp(`<option value="peek-bar" disabled="">${t('framework.optionUsedBy', { option: 'PEEK bar', type: 'PEEK framework' }).replace(/[()]/g, '\\$&')}`))
    expect(html).not.toContain(t('framework.needsPrice'))
  })

  it('off: only the toggle', () => {
    const html = render({ nimi: 'Crown', hex: '#000', hind: 100 })
    expect(html).toContain('data-framework-type="off"')
    expect(html).not.toContain(t('framework.standsFor'))
  })

  it('a framework needs a price: said while it has none; it cannot be turned on without one', () => {
    expect(render({ ...bar, hind: undefined })).toContain(t('framework.needsPrice'))
    expect(frameworkRefusal({ hind: undefined })).toBe(t('framework.needsPrice'))
    expect(frameworkRefusal({ hind: 0 })).toBe(t('framework.needsPrice'))
    expect(frameworkRefusal({ hind: 650 })).toBeNull()
  })

  it('standing for an option takes its price, unit and cost when the type has no price; never over a price set', () => {
    expect(standForOption({ nimi: 'Bar', hex: '#0' }, library[0])).toEqual({
      raamValik: 'metal-bar', hind: 144, hinnaTyyp: 'hammas', kulud: [{ nimi: 'Metal bar', summa: 40, tyyp: 'hammas' }],
    })
    expect(standForOption(bar, library[1])).toEqual({ raamValik: 'peek-bar' })
    expect(standForOption(bar, null)).toEqual({ raamValik: undefined })
  })
})

describe('the work types as loaded keep a framework type\'s keys (an older build keeps them too: it spreads)', () => {
  it('raam and raamValik survive a load; junk is dropped', () => {
    const [a, b] = workTypeList([
      { nimi: 'Titanium bar', hex: '#111', raam: true, raamValik: ' metal-bar ', hind: 650, unknownKey: 'kept' },
      { nimi: 'Crown', hex: '#222', raam: 'yes', raamValik: 7 },
    ], [], false)
    expect(a).toMatchObject({ raam: true, raamValik: 'metal-bar', hind: 650, unknownKey: 'kept' })
    expect(b.raam).toBeUndefined()
    expect(b.raamValik).toBeUndefined()
  })
})
