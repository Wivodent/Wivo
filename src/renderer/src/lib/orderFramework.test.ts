/**
 * A shared bar in a Network order (version 4, sql/191, docs/PLAN-FRAMEWORK.md
 * §11), the pure side: the client's case becomes a v4 order only with a bar
 * (its items by place), and back; the clinic's catalogue says which types are
 * frameworks; the Accept price prices the bar once by its type; the flow
 * gives the bar its own steps first and then one node with its items. Only
 * job information travels: the bar carries no patient data.
 */
import { describe, expect, it } from 'vitest'
import { EMPTY_CASE, applyRestoration, makeBar, type CaseState } from '@shared/case'
import { orderProblems, type CatalogueItem, type WivoOrderV4 } from '@shared/network/order'
import type { PriceBook } from '@shared/pricing/priceBook'
import { caseEstimate, caseOrder, catalogueAsTypes, downgradeCaseOrder, orderCase } from './orderView'
import { orderPriceFor } from './orderPrice'
import { orderFlow, orderFlowItems } from './orderFlow'
import type { TemplateRow } from './workflowTemplates'

const CAT = [
  { name: 'Zirconia crown', teeth: 'tooth', groups: [], price: 120, unit: 'hammas', order_version: 4 },
  { name: 'Implant bridge', teeth: 'tooth', groups: [], liik: 'bridge', price: 400, unit: 'too', order_version: 4 },
  { name: 'Titanium bar', teeth: 'tooth', groups: [], price: 144, unit: 'hammas', framework: true, framework_option: 'metal-bar', order_version: 4 },
] as CatalogueItem[]
const FIELDS = { shade: null, due: null, patient_ref: 'R-1', notes: null }

function barCase(): CaseState {
  const crowns = applyRestoration(EMPTY_CASE, [12, 11], { restoration: 'crown', too: 'Zirconia crown' }).state
  const both = applyRestoration(crowns, [15, 14, 13], { restoration: 'implant_bridge', too: 'Implant bridge' }).state
  return makeBar(both, 'Titanium bar', both.items.map(i => i.id), { note: 'Passive fit', materjal: 'Titanium Grade 5' }).state
}

describe('the client\'s case as an order', () => {
  it('with a bar: version 4, the bar an item after its items with their places, its teeth their union; no options, shade or implants on it', () => {
    const o = caseOrder(barCase(), FIELDS)
    expect(o.version).toBe(4)
    const bar = (o as WivoOrderV4).items[2]
    expect(bar).toEqual({
      work_type: 'Titanium bar', teeth: '15,14,13,12,11', options: {}, implants: '', abutment: null,
      restoration: 'framework', framework: { on: [0, 1] }, material: 'Titanium Grade 5', note: 'Passive fit',
    })
    expect(orderProblems(o, CAT)).toEqual([])
    // Each item at the catalogue's price, the bar once for its span: 2 x 120 + 400 + 5 x 144.
    expect(caseEstimate(CAT, o)).toEqual({ amount: 240 + 400 + 720, from: false })
  })

  it('without a bar: version 3 as before; a bar on no item is sent as one and refused, never dropped silently', () => {
    const plain = applyRestoration(EMPTY_CASE, [12, 11], { restoration: 'crown', too: 'Zirconia crown' }).state
    expect(caseOrder(plain, FIELDS).version).toBe(3)
    const k = barCase()
    const lonely: CaseState = { ...k, items: k.items.map(i => (i.framework ? { ...i, framework: { on: [] } } : i)) }
    const o = caseOrder(lonely, FIELDS)
    expect(o.version).toBe(4)
    expect(orderProblems(o, CAT)).toContain('framework')
  })

  it('back to a case for showing (both sides): the bar on the items at its places; a stored place that is no other item is left out', () => {
    const o = caseOrder(barCase(), FIELDS) as WivoOrderV4
    const kase = orderCase(o)
    expect(kase.items[2]).toMatchObject({ id: 'i2', restoration: 'framework', framework: { on: ['i0', 'i1'] }, hambad: '15,14,13,12,11' })
    const bad = { ...o, items: o.items.map((it, n) => (n === 2 ? { ...it, framework: { on: [0, 2, 7, 0, 1.5] } } : it)) }
    expect(orderCase(bad).items[2].framework).toEqual({ on: ['i0'] })
    // The flow names them "0", "1" …: the bar's too.
    expect(orderFlowItems({ work_type: 'Implant bridge', payload: o }).at(-1)).toMatchObject({ id: '2', framework: { on: ['0', '1'] } })
  })

  it('a bar is never sent as an older version', () => {
    const one = { format: 'wivo-order', version: 4, items: [{ work_type: 'Titanium bar', teeth: '11', options: {}, implants: '', abutment: null, framework: { on: [] } }], ...FIELDS } as WivoOrderV4
    expect(downgradeCaseOrder(one, 2, { material: 'Material' })).toBeNull()
  })

  it('the catalogue as work types: a framework entry is a framework type standing for its option', () => {
    expect(catalogueAsTypes(CAT)[2]).toMatchObject({ nimi: 'Titanium bar', raam: true, raamValik: 'metal-bar' })
    expect(catalogueAsTypes(CAT)[0]).not.toHaveProperty('raam')
  })
})

describe('the clinic\'s Accept price', () => {
  const BOOK: PriceBook = {
    workTypes: [
      { nimi: 'Zirconia crown', hex: '#000', hind: 120, hinnaTyyp: 'hammas' },
      { nimi: 'Implant bridge', hex: '#000', hind: 400 },
      { nimi: 'Titanium bar', hex: '#000', hind: 144, hinnaTyyp: 'hammas', raam: true, raamValik: 'metal-bar' },
      { nimi: 'PEEK bar', hex: '#000', raam: true },
    ],
    materialPrices: { 'Titanium Grade 5': { small: 999, large: 999 } }, hambaHind: 50, kiirtooKordaja: 1.5, designFee: 0, mudeliHind: 0,
  }
  it('the bar once, by its type (per unit of its span), never by its material or per tooth; each item its own price', () => {
    const o = caseOrder(barCase(), FIELDS)
    expect(orderPriceFor({ work_type: 'Implant bridge', payload: o }, BOOK, null)).toEqual({ amount: 1360, needsQuote: false, items: [240, 400, 720] })
  })
  it('a bar whose type has no price: no price (the clinic types one), never the material\'s or €/tooth', () => {
    const k = barCase()
    const peek: CaseState = { ...k, items: k.items.map(i => (i.framework ? { ...i, too: 'PEEK bar' } : i)) }
    expect(orderPriceFor({ work_type: 'Implant bridge', payload: caseOrder(peek, FIELDS) }, BOOK, null)).toMatchObject({ amount: null, items: null })
  })
})

describe('the flow a v4 order is accepted with', () => {
  const stage = (stageKey: string, position: number) => ({ stageKey, position, optional: false, defaultOn: true, onlyIf: [], orderer: false, payRole: null, people: [] })
  const TEMPLATES: TemplateRow[] = [{ id: 'd', name: 'd', isDefault: true, archived: false, updatedAt: null,
    stages: [stage('disain', 0), stage('freesimine', 1), stage('kihtimine', 2), stage('valmis', 3)] }]
  it('the bar\'s own steps up to its milling, then one node per later step with its items', () => {
    const flow = orderFlow({ work_type: 'Implant bridge', payload: caseOrder(barCase(), FIELDS) }, {
      templates: TEMPLATES, types: [], clinicDefaults: {}, stageOrder: ['disain', 'freesimine', 'kihtimine', 'valmis'], templateId: null,
      isMaking: k => k === 'freesimine',
    })!
    const bars = flow.filter(n => n.items.includes('2')).map(n => [n.stage_key, [...n.items].sort()])
    expect(bars).toEqual([['disain', ['2']], ['freesimine', ['2']], ['kihtimine', ['0', '1', '2']], ['valmis', ['0', '1', '2']]])
  })
})
