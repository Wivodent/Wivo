/**
 * A bar priced per implant (docs/OPEN-QUESTIONS.md Q34, sql/195), the pure
 * side: the clinic chooses per bar (the default), per unit of the span, or
 * per implant that carries it; the quote counts the distinct implants of the
 * bar's items, in a job, Add Job and a Network order alike; the phone's
 * estimate agrees with the clinic's; a bar with no implant is unpriced.
 */
import '@/lib/_domStub'
import { describe, expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import type { CatalogueItem, WivoOrderV4 } from '@shared/network/order'
import type { PriceBook } from '@shared/pricing/priceBook'
import { barImplantCount, quoteItemOf, quoteJob } from '@shared/pricing/quote'
import { frameworkUnitOf, frameworkUnitPatch, type WorkType } from '@shared/pricing/workTypes'
import { t } from '@/lib/i18n'
import { FrameworkTypeBlock } from '@/components/Settings/FrameworkTypeBlock'
import { caseEstimate, cataloguePriceText } from './orderView'
import { orderPriceFor } from './orderPrice'

const TYPES = [
  { nimi: 'Implant bridge', hex: '#000', hind: 400 },
  { nimi: 'Zirconia crown', hex: '#000', hind: 120, hinnaTyyp: 'hammas' },
  { nimi: 'Implant bar', hex: '#000', hind: 300, hinnaTyyp: 'hammas', raam: true, raamYhik: 'implant', astmed: [{ alates: 4, hind: 250 }] },
  { nimi: 'Titanium bar', hex: '#000', hind: 144, hinnaTyyp: 'hammas', raam: true },
] as WorkType[]
const BOOK: PriceBook = { workTypes: TYPES, materialPrices: {}, hambaHind: 0, kiirtooKordaja: 2, designFee: 0, mudeliHind: 0, options: [] }

const bridge = { id: 'b', too: 'Implant bridge', hambad: '15,14,13', implantaadid: '15,13' }
const crowns = { id: 'c', too: 'Zirconia crown', hambad: '12,11', implantaadid: '' }
const bar = (on: string[], too = 'Implant bar') => ({ id: 'x', too, hambad: '15,14,13,12,11', framework: { on } })

describe('the pricing unit of a framework type', () => {
  it('per bar by default; per unit of the span; per implant', () => {
    expect(frameworkUnitOf({})).toBe('bar')
    expect(frameworkUnitOf({ hinnaTyyp: 'too', raamYhik: 'implant' })).toBe('bar')
    expect(frameworkUnitOf({ hinnaTyyp: 'hammas' })).toBe('span')
    expect(frameworkUnitOf({ hinnaTyyp: 'hammas', raamYhik: 'implant' })).toBe('implant')
    // Per implant is stored per unit, so a build before it prices the span: never free.
    expect(frameworkUnitPatch('implant')).toEqual({ hinnaTyyp: 'hammas', raamYhik: 'implant' })
    expect(frameworkUnitPatch('bar')).toEqual({ hinnaTyyp: 'too', raamYhik: undefined })
  })

  it('Settings shows the choice on a framework type, with a note for per implant', () => {
    const html = renderToStaticMarkup(<FrameworkTypeBlock type={TYPES[2]} types={TYPES} library={[]} onPatch={() => {}} />)
    expect(html).toContain('data-framework-unit="implant"')
    expect(html).toContain(t('framework.unitImplant'))
    expect(html).toContain(t('framework.unitImplantNote'))
    expect(renderToStaticMarkup(<FrameworkTypeBlock type={TYPES[0]} types={TYPES} library={[]} onPatch={() => {}} />)).not.toContain('data-framework-unit')
  })
})

describe('the quote of a bar priced per implant', () => {
  it('counts the distinct implants of the items on the bar, not its span', () => {
    const items = [bridge, crowns, bar(['b', 'c'])]
    expect(barImplantCount(bar(['b', 'c']), items)).toBe(2)
    const q = quoteJob({ items: items.map(i => quoteItemOf(i, items)) }, BOOK)
    expect(q.unpriced).toEqual([])
    expect(q.production).toBe(400 + 240 + 2 * 300)
  })

  it('the tier counts implants too: four implants at the price from 4', () => {
    const other = { id: 'd', too: 'Implant bridge', hambad: '22,23,24,25', implantaadid: '22,25' }
    const items = [bridge, { ...bridge, id: 'e', implantaadid: '15,12' }, other, bar(['b', 'e', 'd'])]
    // 15 is on two items: counted once. 15, 13, 12, 22, 25: five implants at 250.
    const q = quoteJob({ items: items.map(i => quoteItemOf(i, items)) }, BOOK)
    expect(q.production).toBe(3 * 400 + 5 * 250)
  })

  it('no implant under the bar, or no list of items: unpriced, and the reason says why', () => {
    const items = [crowns, bar(['c'])]
    const q = quoteJob({ items: items.map(i => quoteItemOf(i, items)) }, BOOK)
    expect(q.unpriced).toEqual([t('pricing.frameworkNoImplants', { label: 'Implant bar' })])
    expect(quoteJob({ items: [quoteItemOf(bar(['b']))] }, BOOK).unpriced).toHaveLength(1)
  })

  it('a bar per unit of its span is priced as before', () => {
    const items = [bridge, crowns, bar(['b', 'c'], 'Titanium bar')]
    expect(quoteJob({ items: items.map(i => quoteItemOf(i, items)) }, BOOK).production).toBe(400 + 240 + 5 * 144)
  })
})

describe('a Network order with a bar priced per implant', () => {
  const order: WivoOrderV4 = {
    format: 'wivo-order', version: 4, shade: null, due: null, patient_ref: 'R-1', notes: null,
    items: [
      { work_type: 'Implant bridge', teeth: '15,14,13', options: {}, implants: '15,13', abutment: null, restoration: 'implant_bridge', pontics: '14' },
      { work_type: 'Zirconia crown', teeth: '12,11', options: {}, implants: '', abutment: null, restoration: 'crown' },
      { work_type: 'Implant bar', teeth: '15,14,13,12,11', options: {}, implants: '', abutment: null, restoration: 'framework', framework: { on: [0, 1] } },
    ],
  }
  const CAT = [
    { name: 'Implant bridge', teeth: 'tooth', groups: [], price: 400, unit: 'too', order_version: 4 },
    { name: 'Zirconia crown', teeth: 'tooth', groups: [], price: 120, unit: 'hammas', order_version: 4 },
    { name: 'Implant bar', teeth: 'tooth', groups: [], price: 300, unit: 'hammas', framework: true, framework_unit: 'implant', order_version: 4 },
  ] as CatalogueItem[]

  it('the phone estimates as the clinic does (sql/195): 2 implants x 300', () => {
    expect(caseEstimate(CAT, order)).toEqual({ amount: 400 + 240 + 600, from: false })
    // A clinic before 195 says no framework_unit: the span, as it estimates itself.
    const older = CAT.map(c => ({ ...c, framework_unit: undefined }))
    expect(caseEstimate(older, order)).toEqual({ amount: 400 + 240 + 5 * 300, from: false })
  })

  it('the phone says "/ implant" for such a type', () => {
    const words = { perTooth: 'tooth', perImplant: 'implant', from: (p: string) => `from ${p}`, onRequest: 'on request' }
    expect(cataloguePriceText(CAT[2], words)).toBe('300 € / implant')
    expect(cataloguePriceText(CAT[1], words)).toBe('120 € / tooth')
  })

  it('the clinic\'s Accept price counts the implants by the bar\'s places', () => {
    const p = orderPriceFor({ work_type: 'Implant bridge', payload: order }, BOOK, null)
    expect(p.amount).toBe(400 + 240 + 600)
    expect(p.items).toEqual([400, 240, 600])
  })
})
