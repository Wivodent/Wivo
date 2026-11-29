import { describe, it, expect } from 'vitest'
import {
  EMPTY_CASE, applyRestoration, extendItem, shrinkItem, markMissing, teethOf, ponticsOf, implantsOf,
  resolveSpec, resolveItem, resolveItems, normaliseCatalog, DEFAULT_CATALOG, caseProblems,
  type CaseState,
} from './index'
import type { WorkType } from '../pricing/workTypes'

const TYPES = [
  { nimi: 'Kroon', hex: '#111' }, { nimi: 'Tsirkoonkroon', hex: '#222' }, { nimi: 'Sild', hex: '#333', liik: 'bridge' },
  { nimi: 'Vana kroon', hex: '#444', arhiivis: true },
] as WorkType[]

const made = (s: CaseState, teeth: number[], restoration: Parameters<typeof applyRestoration>[2]['restoration'], extra = {}) =>
  applyRestoration(s, teeth, { restoration, too: 'T', ...extra })

describe('brush painting', () => {
  it('a crown brush adds tooth by tooth to one item, taking a tooth from another', () => {
    let { state: s } = made(EMPTY_CASE, [36], 'veneer')
    const r = made(s, [11], 'crown'); s = r.state
    s = extendItem(s, r.made[0], [21, 36])
    expect(s.items.map(i => [i.restoration, i.hambad])).toEqual([['crown', '11,21,36']])
    s = shrinkItem(s, r.made[0], [21])
    expect(teethOf(s.items[0])).toEqual([11, 36])
    s = shrinkItem(s, r.made[0], [11, 36])
    expect(s.items).toEqual([])
  })

  it('an implant crown brush makes each new tooth an implant with the same system', () => {
    const r = made(EMPTY_CASE, [36], 'implant_crown', { implant: { manufacturer: 'Straumann', line: 'BLX', connection: 'ti_base' } })
    const s = extendItem(r.state, r.made[0], [46])
    expect(implantsOf(s.items[0])).toEqual([46, 36]) // chart order: the lower arch runs 48 → 38
    expect(s.items[0].implantSpecs?.['46']).toMatchObject({ manufacturer: 'Straumann', connection: 'ti_base' })
  })

  it('a bridge brush re-spans from end to end; a missing tooth inside becomes a pontic and stays missing', () => {
    let s = markMissing(EMPTY_CASE, [25])
    const r = made(s, [23, 24], 'bridge'); s = r.state
    s = extendItem(s, r.made[0], [26])
    expect(teethOf(s.items[0])).toEqual([23, 24, 25, 26])
    expect(ponticsOf(s.items[0])).toEqual([25])
    expect(s.missing).toEqual([25])
    expect(caseProblems(s)).toEqual([])
  })

  it('a bridge never loses a middle tooth (that would be two bridges)', () => {
    const r = made(EMPTY_CASE, [13, 12, 11], 'bridge')
    expect(teethOf(shrinkItem(r.state, r.made[0], [12]).items[0])).toEqual([13, 12, 11])
    expect(teethOf(shrinkItem(r.state, r.made[0], [11]).items[0])).toEqual([13, 12])
  })
})

describe('work type and material label', () => {
  const catalog = normaliseCatalog({
    mapping: [{ restoration: 'crown', category: 'zirconia', workType: 'Tsirkoonkroon' }, { restoration: 'crown', workType: 'Vana kroon' }],
  })
  const zirc = DEFAULT_CATALOG.materials.find(m => m.category === 'zirconia')!
  const emax = DEFAULT_CATALOG.materials.find(m => m.category === 'lithium_disilicate')!

  it('the mapping picks by material kind; an archived type is never picked', () => {
    expect(resolveSpec({ restoration: 'crown', materialId: zirc.id }, catalog, TYPES)).toMatchObject({ too: 'Tsirkoonkroon', materjal: expect.stringContaining(zirc.product) })
    // The kind-less row names an archived type: the first active crown type is used instead.
    expect(resolveSpec({ restoration: 'crown', materialId: emax.id }, catalog, TYPES).too).toBe('Kroon')
  })

  it('a work type chosen by hand is kept', () => {
    expect(resolveSpec({ restoration: 'crown', too: 'Sild', materialId: zirc.id }, catalog, TYPES).too).toBe('Sild')
    const item = { id: 'a', too: 'Sild', hambad: '11', restoration: 'crown' as const, materialId: zirc.id }
    expect(resolveItem(item, catalog, TYPES, true).too).toBe('Sild')
    expect(resolveItem(item, catalog, TYPES).too).toBe('Tsirkoonkroon')
  })

  it('items made without a type get one; the others are left alone', () => {
    const s: CaseState = { missing: [], items: [{ id: 'a', too: '', hambad: '11', restoration: 'crown' }, { id: 'b', too: 'Sild', hambad: '21', restoration: 'crown' }] }
    expect(resolveItems(s, ['a', 'b'], catalog, TYPES).items.map(i => i.too)).toEqual(['Kroon', 'Sild'])
  })
})

describe('implant codes for older screens', () => {
  it('kruvid says the system and platform; a hand-typed code on a tooth without a system is kept', async () => {
    const { withImplantCodes } = await import('./editor')
    const item = {
      id: 'a', too: 'T', hambad: '14,15,16', implantaadid: '14,16', kruvid: { '16': 'MIS C1', '15': 'gone' },
      implantSpecs: { '14': { manufacturer: 'Straumann', line: 'BLX', platform: 'RC' }, '16': {} },
    }
    expect(withImplantCodes(item).kruvid).toEqual({ '14': 'Straumann BLX RC', '16': 'MIS C1' })
    const plain = { id: 'b', too: 'T', hambad: '11', kruvid: { '11': 'x' } }
    expect(withImplantCodes(plain)).toBe(plain)
  })
})

describe('the job page keeps marks inside their teeth', () => {
  it('a tooth that leaves an item takes its pontic, implant, design and implant details with it; hambad is untouched', async () => {
    const { tidyItem } = await import('./ops')
    const item = {
      id: 'a', too: 'Implantaadisild', hambad: '14,13', pontics: '13,12', implantaadid: '14,12', disain_hambad: '12',
      implantSpecs: { '14': { line: 'BLX' }, '12': { line: 'BLX' } }, kruvid: { '12': 'MIS' },
    }
    const { disain_hambad: _gone, ...rest } = item
    expect(tidyItem(item)).toEqual({ ...rest, pontics: '13', implantaadid: '14', implantSpecs: { '14': { line: 'BLX' } }, kruvid: {} })
    const clean = { id: 'b', too: 'Kroon', hambad: '12,11', implantaadid: '11' }
    expect(tidyItem(clean)).toBe(clean)
  })
})

describe('the tooth chart: 28 or 32 teeth', async () => {
  const { chartTeeth, quickJobSteps, applyRestoration: apply, EMPTY_CASE: E } = await import('./index')
  it('28 hides the wisdom teeth; 32 shows them', () => {
    const c28 = chartTeeth(28, E)
    expect(c28.layout).toBe(28)
    expect(c28.all).toHaveLength(28)
    expect(c28.all).not.toContain(18)
    expect(chartTeeth(32, E).all).toHaveLength(32)
  })
  it('a case that names a wisdom tooth always shows it, even in 28 (old jobs, Network orders)', () => {
    const c = apply(E, [38], { restoration: 'crown', too: 'T' }).state
    expect(chartTeeth(28, c).layout).toBe(32)
    expect(chartTeeth(28, { items: [], missing: [48] }).all).toContain(48)
  })
  it('"Show wisdom teeth" shows them for this job', () => {
    expect(chartTeeth(28, E, true).all).toHaveLength(32)
  })
  it('a whole-jaw appliance and Upper / Lower follow the visible teeth', () => {
    const rows = chartTeeth(28, E)
    expect(rows.row('upper')).toEqual([17, 16, 15, 14, 13, 12, 11, 21, 22, 23, 24, 25, 26, 27])
    const guard = apply(E, [11], { restoration: 'night_guard', too: 'T' }, { row: rows.row }).state
    expect(guard.items[0].hambad.split(',')).toHaveLength(14)
    expect(quickJobSteps('full_denture', ['lower'], [], [], rows.row)[0].teeth).not.toContain(38)
    // Without the option, as before: all 16.
    expect(apply(E, [11], { restoration: 'night_guard', too: 'T' }).state.items[0].hambad.split(',')).toHaveLength(16)
  })
})
