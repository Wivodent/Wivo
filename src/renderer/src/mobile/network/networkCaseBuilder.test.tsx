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

describe('the Network case builder with a shared bar (order v4, sql/191, docs/PLAN-FRAMEWORK.md §11)', async () => {
  const { makeBar } = await import('@shared/case')
  const withBar = [
    ...catalog.map(c => ({ ...c, order_version: 4 })),
    { name: 'Implant bridge', teeth: 'tooth', groups: [], liik: 'bridge', order_version: 4 },
    { name: 'Titanium bar', teeth: 'tooth', groups: [], framework: true, framework_option: 'metal-bar', order_version: 4 },
    { name: 'Hybrid', teeth: 'tooth', groups: [{ key: 'framework', name: 'Framework', multi: false, options: [{ id: 'metal-bar', name: 'Metal bar' }] }], order_version: 4 },
  ] as CatalogueItem[]
  const crowns = applyRestoration(EMPTY_CASE, [12, 11], { restoration: 'crown', too: 'Zirconia crown' }).state
  const both = applyRestoration(crowns, [15, 14, 13], { restoration: 'implant_bridge', too: 'Implant bridge' }).state
  const { state: barred, made } = makeBar(both, 'Titanium bar', both.items.map(i => i.id))

  it('a clinic on version 4: Add bar, the bar\'s row (its span, under its items, Edit bar), "On the bar" on its items', () => {
    const html = renderToStaticMarkup(<NetworkCaseBuilder catalog={withBar} kase={barred} onChange={() => {}} bars />)
    expect(html).toContain('data-add-bar')
    expect(html).toContain(t('framework.addBar'))
    expect(html).toContain(t('framework.editBar'))
    expect(html).toContain(t('framework.onBar', { teeth: '15–11' }))
    expect(html).toContain(t('framework.span', { teeth: '15–11', n: 5 }))
    // The map draws the bar's line under its teeth.
    expect(html).toContain('data-bar-line')
    // A bar's type is a framework entry, and only a bar's is.
    const barCard = html.slice(html.indexOf(t('framework.editBar')))
    expect(barCard).toContain('<option value="Titanium bar"')
    expect(html.slice(0, html.indexOf(t('framework.editBar')))).not.toContain('<option value="Titanium bar">')
    expect(made).toBeTruthy()
  })

  it('an option a framework type stands for says it makes a bar', () => {
    const hybrid = applyRestoration(EMPTY_CASE, [16, 15, 14, 13, 12, 11, 21, 22, 23, 24, 25, 26], { restoration: 'bar', too: 'Hybrid' }).state
    const html = renderToStaticMarkup(<NetworkCaseBuilder catalog={withBar} kase={hybrid} onChange={() => {}} bars />)
    expect(html).toContain(t('framework.optionMakesBar', { option: 'Metal bar' }))
    expect(renderToStaticMarkup(<NetworkCaseBuilder catalog={withBar} kase={hybrid} onChange={() => {}} />)).not.toContain(t('framework.optionMakesBar', { option: 'Metal bar' }))
  })

  it('a clinic on version 3: no Add bar, no Edit bar; a bar already in the case (an order sent again) is said', () => {
    const html = renderToStaticMarkup(<NetworkCaseBuilder catalog={catalog} kase={barred} onChange={() => {}} />)
    expect(html).not.toContain('data-add-bar')
    expect(html).not.toContain(t('framework.editBar'))
    expect(html).toContain(t('networkCase.noBarYet'))
    expect(renderToStaticMarkup(<NetworkCaseBuilder catalog={catalog} kase={both} onChange={() => {}} />)).not.toContain(t('networkCase.noBarYet'))
  })
})
