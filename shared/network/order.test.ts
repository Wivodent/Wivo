import { describe, expect, it } from 'vitest'
import { emptyOrder, orderProblems, type CatalogueItem, type WivoOrderV1 } from './order'
import { inviteCodeOf } from '../../src/renderer/src/mobile/network/NetworkApp'
import { isNetworkPath, parseRoute } from '../../src/renderer/src/mobile/route'
import { validApiUrl } from '../../src/renderer/src/lib/network'

const CATALOGUE: CatalogueItem[] = [
  { name: 'Zirconia crown', teeth: 'tooth', groups: [] },
  { name: 'All-on-4', teeth: 'arch', groups: [{ key: 'framework', name: 'Framework', multi: false, options: [{ id: 'metal-bar', name: 'Metal bar' }, { id: 'peek-bar', name: 'PEEK bar' }] }] },
]
const order = (over: Partial<WivoOrderV1> = {}): WivoOrderV1 => ({ ...emptyOrder(), work_type: 'Zirconia crown', teeth: '11,21', patient_ref: 'REF-1', ...over })

describe('Wivo order v1 (docs/WIVO-ORDER-FORMAT.md)', () => {
  it('a good order has no problems', () => {
    expect(orderProblems(order(), CATALOGUE, '2026-11-27')).toEqual([])
    expect(orderProblems(order({ work_type: 'All-on-4', teeth: '', options: { framework: ['metal-bar'] } }), CATALOGUE)).toEqual([])
  })

  it('the patient is a reference only, never a record', () => {
    expect(orderProblems(order({ patient_ref: '' }))).toContain('patient_ref')
    expect(orderProblems(order({ patient_ref: 'x'.repeat(41) }))).toContain('patient_ref')
    expect(orderProblems({ ...order(), patient_name: 'Mari Maasikas' })).toContain('unknown_field')
    expect(orderProblems({ ...order(), birth_date: '1980-01-01' })).toContain('unknown_field')
  })

  it('checks the catalogue: the work type, its options, one where only one is allowed', () => {
    expect(orderProblems(order({ work_type: 'Gold tooth' }), CATALOGUE)).toContain('not_in_catalogue')
    expect(orderProblems(order({ work_type: 'All-on-4', teeth: '', options: { framework: ['titanium'] } }), CATALOGUE)).toContain('option_not_offered')
    expect(orderProblems(order({ work_type: 'All-on-4', teeth: '', options: { framework: ['metal-bar', 'peek-bar'] } }), CATALOGUE)).toContain('one_option_only')
  })

  it('teeth are FDI numbers; a due date is not in the past; the format is named', () => {
    expect(orderProblems(order({ teeth: '11, 21' }))).toContain('teeth')
    expect(orderProblems(order({ teeth: '99' }))).toContain('teeth')
    expect(orderProblems(order({ due: '2026-11-01' }), undefined, '2026-11-27')).toContain('due')
    expect(orderProblems({ ...order(), version: 9 })).toContain('format')
    expect(orderProblems(null)).toEqual(['format'])
  })
})

describe('Wivo order v2: implants and screw / abutment (sql/141)', () => {
  const v2 = (over: Record<string, unknown> = {}) => ({ ...order({ teeth: '14,13,12' }), version: 2, implants: '14,12', abutment: null, ...over })
  it('implants among the teeth; the pontics of a bridge are the rest', () => {
    expect(orderProblems(v2())).toEqual([])
    expect(orderProblems(v2({ implants: '' }))).toEqual([])
    expect(orderProblems(v2({ implants: '15' }))).toContain('implants')
    expect(orderProblems(v2({ implants: '14, 12' }))).toContain('implants')
    expect(orderProblems({ ...v2(), implants: undefined })).toContain('implants')
  })
  it('a screw / abutment for every implant and for the ones that differ, only with implants', () => {
    expect(orderProblems(v2({ abutment: { all: 'MIS C1', teeth: { 12: 'Straumann BL' } } }))).toEqual([])
    expect(orderProblems(v2({ abutment: { all: null, teeth: { 13: 'X' } } }))).toContain('abutment')
    expect(orderProblems(v2({ abutment: { all: 'x'.repeat(61), teeth: {} } }))).toContain('abutment')
    expect(orderProblems(v2({ abutment: { all: 'MIS', teeth: {}, extra: 1 } }))).toContain('abutment')
    expect(orderProblems(v2({ implants: '', abutment: { all: 'MIS', teeth: {} } }))).toContain('abutment')
  })
  it('version 1 has no such fields: an old order stays valid, a v1 order with them is refused', () => {
    expect(orderProblems(order())).toEqual([])
    expect(orderProblems({ ...order(), implants: '11' })).toContain('unknown_field')
  })
})

describe('the Network mode in the phone app', () => {
  it('lives at /network, apart from the clinic\'s own routes', () => {
    expect(isNetworkPath('/network')).toBe(true)
    expect(isNetworkPath('/network/join/abcdef123456')).toBe(true)
    expect(isNetworkPath('/networking')).toBe(false)
    expect(parseRoute('/network')).toEqual({ name: 'home' })
  })

  it('reads an invite code only in its own shape', () => {
    expect(inviteCodeOf('/network/join/abcdef123456abcdef')).toBe('abcdef123456abcdef')
    expect(inviteCodeOf('/network/join/../../x')).toBeNull()
    expect(inviteCodeOf('/network')).toBeNull()
  })

  it('talks only to a Supabase project as a clinic', () => {
    expect(validApiUrl('https://abcdefghijklmnopqrst.supabase.co')).toBe(true)
    expect(validApiUrl('https://evil.example/abcdefghijklmnopqrst.supabase.co')).toBe(false)
    expect(validApiUrl('http://abcdefghijklmnopqrst.supabase.co')).toBe(false)
  })
})

describe('Wivo order v3: a whole case (sql/158)', () => {
  const v3 = (items: unknown[], over: Record<string, unknown> = {}) =>
    ({ format: 'wivo-order', version: 3, items, shade: null, due: null, patient_ref: 'R-1', notes: null, ...over })
  const it3 = (over: Record<string, unknown> = {}) => ({ work_type: 'Crown', teeth: '11', options: {}, implants: '', abutment: null, ...over })

  it('a case of items is an order; each item is checked as a v2 order would be', () => {
    expect(orderProblems(v3([it3(), it3({ teeth: '24,25,26', restoration: 'bridge', pontics: '25' })]))).toEqual([])
    expect(orderProblems(v3([it3({ teeth: '36', implants: '37' })]))).toContain('implants')
    expect(orderProblems(v3([it3({ teeth: '24,26', pontics: '25' })]))).toContain('pontics')
    expect(orderProblems(v3([it3({ restoration: 'spaceship' })]))).toContain('restoration')
  })

  it('1 to 20 items; no patient record anywhere', () => {
    expect(orderProblems(v3([]))).toEqual(['items'])
    expect(orderProblems(v3(Array.from({ length: 21 }, () => it3())))).toEqual(['items'])
    expect(orderProblems(v3([it3({ patient_name: 'Mari' })]))).toContain('unknown_field')
    expect(orderProblems(v3([it3()], { patient: 'Mari' }))).toContain('unknown_field')
  })

  it('every version reads as items', async () => {
    const { orderItems } = await import('./order')
    expect(orderItems(v3([it3()]) as never)).toHaveLength(1)
    expect(orderItems({ ...order(), work_type: 'Crown', teeth: '11' } as never)).toEqual([{ work_type: 'Crown', teeth: '11', options: {}, implants: '', abutment: null }])
  })
})

describe('Wivo order v4: a shared bar (sql/191, docs/PLAN-FRAMEWORK.md §11)', () => {
  const v4 = (items: unknown[], version = 4) =>
    ({ format: 'wivo-order', version, items, shade: null, due: null, patient_ref: 'R-1', notes: null })
  const it4 = (over: Record<string, unknown> = {}) => ({ work_type: 'Crown', teeth: '11', options: {}, implants: '', abutment: null, ...over })
  const bridge = it4({ work_type: 'Implant bridge', teeth: '15,14,13', implants: '15,13', restoration: 'implant_bridge', pontics: '14' })
  const crowns = it4({ teeth: '12,11', restoration: 'crown' })
  const bar = (on: unknown, over: Record<string, unknown> = {}) =>
    it4({ work_type: 'Titanium bar', teeth: '15,14,13,12,11', restoration: 'framework', framework: { on }, ...over })
  const CAT = [
    { name: 'Crown', teeth: 'tooth', groups: [] }, { name: 'Implant bridge', teeth: 'tooth', groups: [] },
    { name: 'Titanium bar', teeth: 'tooth', groups: [], framework: true },
  ] as never

  it('a bar on the order\'s other items, by their place: an order, with the catalogue too', () => {
    expect(orderProblems(v4([bridge, crowns, bar([0, 1])]))).toEqual([])
    expect(orderProblems(v4([bridge, crowns, bar([0, 1])]), CAT)).toEqual([])
    // Teeth as a set: another order of the same teeth is the same bar.
    expect(orderProblems(v4([bridge, crowns, bar([1, 0], { teeth: '11,12,13,14,15' })]))).toEqual([])
  })

  it('refused: on itself, on a bar, an item twice or on two bars, a place the order lacks, teeth not the union, both jaws, not a framework type', () => {
    const bad = (items: unknown[], cat?: never) => orderProblems(v4(items), cat)
    expect(bad([bridge, crowns, bar([2])])).toContain('framework')
    expect(bad([bridge, crowns, bar([0, 1]), bar([2], { teeth: '15,14,13,12,11' })])).toContain('framework')
    expect(bad([bridge, crowns, bar([0, 0, 1])])).toContain('framework')
    expect(bad([bridge, crowns, bar([0], { teeth: '15,14,13' }), bar([0, 1])])).toContain('framework')
    expect(bad([bridge, crowns, bar([0, 5])])).toContain('framework')
    expect(bad([bridge, crowns, bar([0, 1.5])])).toContain('framework')
    expect(bad([bridge, crowns, bar(['0', '1'])])).toContain('framework')
    expect(bad([bridge, crowns, bar([])])).toContain('framework')
    expect(bad([bridge, crowns, bar([0, 1], { teeth: '15,14,13,12' })])).toContain('framework')
    expect(bad([bridge, it4({ teeth: '42,41' }), bar([0, 1], { teeth: '15,14,13,42,41' })])).toContain('framework')
    expect(bad([bridge, crowns, bar([0, 1], { work_type: 'Crown' })], CAT)).toContain('framework')
    expect(bad([bridge, crowns, it4({ work_type: 'Titanium bar', teeth: '15,14,13,12,11', framework: { on: [0, 1] } })])).toContain('framework')
    expect(bad([bridge, crowns, bar({ items: [0, 1] } as never)])).toContain('framework')
    expect(bad([bridge, crowns, it4({ work_type: 'Titanium bar', teeth: '15,14,13,12,11', restoration: 'framework', framework: { on: [0, 1], x: 1 } })])).toContain('framework')
  })

  it('version 3 knows no bar: the key is unknown and the kind refused', () => {
    expect(orderProblems(v4([bridge, crowns, bar([0, 1])], 3))).toEqual(expect.arrayContaining(['unknown_field', 'restoration']))
    expect(orderProblems(v4([it4({ restoration: 'framework' })], 3))).toContain('restoration')
    // Version 4 without a bar is version 3's order.
    expect(orderProblems(v4([bridge, crowns]))).toEqual([])
  })

  it('reads as items, the bar among them; a case order is 3 or 4', async () => {
    const { orderItems, isCaseOrder, ORDER_VERSIONS } = await import('./order')
    expect(orderItems(v4([bridge, crowns, bar([0, 1])]) as never)[2].framework).toEqual({ on: [0, 1] })
    expect([isCaseOrder({ version: 3 }), isCaseOrder({ version: 4 }), isCaseOrder({ version: 2 })]).toEqual([true, true, false])
    expect(ORDER_VERSIONS).toContain(4)
  })
})
