/** The Network order form's case (sql/158): it renders on the clinic's catalogue, each item with its work and options. */
import { describe, it, expect } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { EMPTY_CASE, applyRestoration } from '@shared/case'
import type { CatalogueItem } from '@shared/network/order'
import { t } from '@/lib/i18n'
import { NetworkCaseBuilder } from './NetworkCaseBuilder'

const catalog = [
  { name: 'Zirconia crown', teeth: 'tooth', groups: [{ key: 'finish', name: 'Finish', multi: false, options: [{ id: 'glazed', name: 'Glazed' }] }] },
  { name: 'Bridge', teeth: 'tooth', groups: [], liik: 'bridge' },
] as CatalogueItem[]

describe('the Network case builder', () => {
  it('empty: the chart (32 teeth), the brushes, quick jobs, and what to do', () => {
    const html = renderToStaticMarkup(<NetworkCaseBuilder catalog={catalog} kase={EMPTY_CASE} onChange={() => {}} />)
    expect((html.match(/data-case-fdi=/g) ?? []).length).toBe(32)
    expect(html).toContain(t('networkCase.noItems'))
    expect(html).toContain('All-on-4')
  })

  it('with an item: its work from the catalogue, the work\'s options, shade and material', () => {
    const kase = applyRestoration(EMPTY_CASE, [11, 21], { restoration: 'crown', too: 'Zirconia crown' }).state
    const html = renderToStaticMarkup(<NetworkCaseBuilder catalog={catalog} kase={kase} onChange={() => {}} />)
    expect(html).toContain('Glazed')
    expect(html).toContain(t('network.shade'))
    expect(html).toContain('<option value="Bridge">Bridge</option>')
  })
})
