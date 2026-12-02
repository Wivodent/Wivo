/** The Network order form's case (sql/158): it renders on the clinic's catalogue, each item with its work and options. */
import { describe, it, expect } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { EMPTY_CASE, applyRestoration } from '@shared/case'
import type { CatalogueItem } from '@shared/network/order'
import { t } from '@/lib/i18n'
import { en } from '@shared/i18n/en'
import { NetworkCaseBuilder } from './NetworkCaseBuilder'

const catalog = [
  { name: 'Zirconia crown', teeth: 'tooth', groups: [{ key: 'finish', name: 'Finish', multi: false, options: [{ id: 'glazed', name: 'Glazed' }] }] },
  { name: 'Bridge', teeth: 'tooth', groups: [], liik: 'bridge' },
] as CatalogueItem[]

describe('the Network case builder', () => {
  it('empty: the chart (the clinic 28 teeth), the brushes with Quick jobs at their foot, and what to do', () => {
    const html = renderToStaticMarkup(<NetworkCaseBuilder catalog={catalog} kase={EMPTY_CASE} onChange={() => {}} />)
    expect((html.match(/data-case-fdi=/g) ?? []).length).toBe(28)
    expect(html).toContain(t('networkCase.noItems'))
    // Quick jobs open from the rail (a sheet on the phone): the button, not the tiles.
    expect(html).toContain(`aria-haspopup="dialog" aria-expanded="false" title="${t('quickJob.title')}"`)
    expect(html).not.toContain('All-on-4')
  })

  it('the selection bar above the chart and the help (2.4.1): a tap adds a tooth, a second tap takes it off', () => {
    const html = renderToStaticMarkup(<NetworkCaseBuilder catalog={catalog} kase={EMPTY_CASE} onChange={() => {}} />)
    expect(html).toContain('data-selection-bar')
    expect(html).toContain(t('caseChart.noneSelected'))
    expect(html.indexOf('data-selection-bar')).toBeLessThan(html.indexOf('data-case-fdi='))
    expect(html).toContain(t('networkCase.help'))
    expect(html).toContain(t('networkCase.holdHint'))
    expect(en['networkCase.holdHint']).toMatch(/tap a selected tooth to take it off/)
  })

  it('the receiving clinic tooth chart: 32 when it chose 32; a case with a wisdom tooth always shows all 32', () => {
    const with32 = catalog.map(c => ({ ...c, tooth_chart: 32 as const }))
    expect((renderToStaticMarkup(<NetworkCaseBuilder catalog={with32} kase={EMPTY_CASE} onChange={() => {}} />).match(/data-case-fdi=/g) ?? []).length).toBe(32)
    const wisdom = applyRestoration(EMPTY_CASE, [48], { restoration: 'crown', too: 'Zirconia crown' }).state
    expect(renderToStaticMarkup(<NetworkCaseBuilder catalog={catalog} kase={wisdom} onChange={() => {}} />)).toContain('data-case-fdi="48"')
  })

  it('with an item: its work from the catalogue, the work\'s options, shade and material', () => {
    const kase = applyRestoration(EMPTY_CASE, [11, 21], { restoration: 'crown', too: 'Zirconia crown' }).state
    const html = renderToStaticMarkup(<NetworkCaseBuilder catalog={catalog} kase={kase} onChange={() => {}} />)
    expect(html).toContain('Glazed')
    expect(html).toContain(t('network.shade'))
    expect(html).toContain('<option value="Bridge">Bridge</option>')
  })
})
