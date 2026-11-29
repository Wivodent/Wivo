import { describe, it, expect } from 'vitest'
import {
  EMPTY_CASE, applyRestoration, togglePontic, toggleImplant, markMissing, resetTeeth, removeItemsAt, sameAsTooth,
  caseProblems, ownerOf, teethOf, ponticsOf, implantsOf, hasScrewAccess, updateItem,
  span, spansByArch, teethLabel, isContiguous, chartOrder,
  quickJobSteps, workTypeFor, restorationOfType, normaliseCatalog, DEFAULT_CATALOG, materialLabel, newCatalogId,
  type CaseState,
} from './index'
import type { WorkType } from '../pricing/workTypes'

const apply = (s: CaseState, teeth: number[], restoration: Parameters<typeof applyRestoration>[2]['restoration'], extra = {}) =>
  applyRestoration(s, teeth, { restoration, too: 'T', ...extra }).state

describe('teeth', () => {
  it('spans along an arch, across the midline, never across arches', () => {
    expect(span(13, 11)).toEqual([13, 12, 11])
    expect(span(12, 22)).toEqual([12, 11, 21, 22])
    expect(span(13, 33)).toEqual([])
    expect(spansByArch([24, 26, 36])).toEqual([[24, 25, 26], [36]])
    expect(isContiguous([13, 12, 11])).toBe(true)
    expect(isContiguous([13, 11])).toBe(false)
    expect(teethLabel([11, 12, 13, 24, 26, 36])).toBe('13–11, 24, 26, 36')
    expect(chartOrder([21, 11, 18, 48, 99])).toEqual([18, 11, 21, 48])
  })
})

describe('one tooth, one restoration', () => {
  it('crowns on three teeth are one item', () => {
    const s = apply(EMPTY_CASE, [11, 12, 13], 'crown')
    expect(s.items).toHaveLength(1)
    expect(teethOf(s.items[0])).toEqual([13, 12, 11])
  })

  it('a tooth applied again leaves the item it was in; an emptied item goes', () => {
    let s = apply(EMPTY_CASE, [11, 12, 13], 'crown')
    s = apply(s, [12], 'veneer')
    expect(s.items.map(i => [i.restoration, i.hambad])).toEqual([['crown', '13,11'], ['veneer', '12']])
    s = apply(s, [13, 11], 'inlay')
    expect(s.items.map(i => i.restoration)).toEqual(['veneer', 'inlay'])
    expect(caseProblems(s).filter(p => p.code === 'tooth_twice')).toEqual([])
  })

  it('an appliance lies over the teeth and takes none away', () => {
    let s = apply(EMPTY_CASE, [11], 'crown')
    s = apply(s, [11], 'night_guard')
    expect(s.items.map(i => i.restoration)).toEqual(['crown', 'night_guard'])
    expect(teethOf(s.items[1])).toHaveLength(16)
    expect(ownerOf(s, 11)?.restoration).toBe('crown')
  })
})

describe('bridges', () => {
  it('from the first tooth to the last; missing teeth inside become pontics', () => {
    let s = markMissing(EMPTY_CASE, [25])
    s = apply(s, [24, 26], 'bridge')
    expect(teethOf(s.items[0])).toEqual([24, 25, 26])
    expect(ponticsOf(s.items[0])).toEqual([25])
    expect(s.missing).toEqual([25])
    expect(caseProblems(s)).toEqual([])
  })

  it('a pontic marked by hand; never all of them; an end pontic needs "cantilever"', () => {
    let s = apply(EMPTY_CASE, [24, 26], 'bridge')
    s = togglePontic(s, 25)
    s = togglePontic(s, 26)
    expect(caseProblems(s).map(p => p.code)).toEqual(['bridge_end_pontic'])
    s = updateItem(s, s.items[0].id, { cantilever: true })
    expect(caseProblems(s)).toEqual([])
    s = togglePontic(s, 24)
    expect(ponticsOf(s.items[0])).toEqual([25, 26])
  })

  it('selections on two jaws make two bridges', () => {
    expect(apply(EMPTY_CASE, [24, 26, 34, 36], 'bridge').items).toHaveLength(2)
  })
})

describe('implants', () => {
  it('implant crowns: every tooth on an implant, with the implant settings on each', () => {
    const s = applyRestoration(EMPTY_CASE, [36], { restoration: 'implant_crown', too: 'T', implant: { systemId: 'straumann-blx', platform: 'RB', connection: 'ti_base', tiBase: 'Medentika' } }).state
    expect(implantsOf(s.items[0])).toEqual([36])
    expect(s.items[0].implantSpecs?.['36']).toMatchObject({ platform: 'RB', tiBase: 'Medentika' })
    expect(hasScrewAccess(s.items[0], 36)).toBe(true)
  })

  it('an implant bridge starts on implants at both ends; a tooth toggled becomes an implant or a pontic', () => {
    let s = apply(EMPTY_CASE, [14, 16], 'implant_bridge')
    expect(implantsOf(s.items[0])).toEqual([16, 14])
    expect(ponticsOf(s.items[0])).toEqual([15])
    s = toggleImplant(s, 15)
    expect(ponticsOf(s.items[0])).toEqual([])
  })

  it('All-on-4: a bar on four implants carrying 16–26', () => {
    const [step] = quickJobSteps('all_on_4', ['upper'])
    const s = applyRestoration(EMPTY_CASE, step.teeth, { ...step.spec, too: 'T' }).state
    expect(s.items[0].restoration).toBe('bar')
    expect(teethOf(s.items[0])).toEqual(span(16, 26))
    expect(implantsOf(s.items[0])).toEqual([15, 12, 22, 25])
    expect(s.items[0].implantSpecs?.['12']?.connection).toBe('multi_unit')
  })
})

describe('missing, reset, remove, same as tooth', () => {
  it('reset takes the teeth out of everything; remove takes whole items', () => {
    let s = apply(EMPTY_CASE, [11, 12], 'crown')
    s = markMissing(s, [21])
    s = resetTeeth(s, [12, 21])
    expect(s.items.map(i => i.hambad)).toEqual(['11'])
    expect(s.missing).toEqual([])
    expect(removeItemsAt(s, [11]).items).toEqual([])
  })

  it('same as tooth copies type, material, shade and implant settings', () => {
    let s = applyRestoration(EMPTY_CASE, [11], { restoration: 'crown', too: 'Crown', materialId: 'ivoclar-emax-cad', materjal: 'Ivoclar IPS e.max CAD', method: 'milled', shade: { base: 'A2' } }).state
    s = sameAsTooth(s, 11, [21, 22]).state
    expect(s.items[1]).toMatchObject({ restoration: 'crown', too: 'Crown', materialId: 'ivoclar-emax-cad', shade: { base: 'A2' }, hambad: '21,22' })
  })
})

describe('work types', () => {
  const types = [
    { nimi: 'Kroon', hex: '#000' }, { nimi: 'Sild', hex: '#000', liik: 'bridge' as const },
    { nimi: 'Implantaadikroon', hex: '#000' }, { nimi: 'Viniir', hex: '#000' },
    { nimi: 'Old crown', hex: '#000', arhiivis: true }, { nimi: 'Zr crown', hex: '#000', katalog: 'crown-zirconia' },
  ] as WorkType[]

  it('classifies by catalogue, then words, then kind', () => {
    expect(restorationOfType(types[0])).toBe('crown')
    expect(restorationOfType(types[1])).toBe('bridge')
    expect(restorationOfType(types[1], true)).toBe('implant_bridge')
    expect(restorationOfType(types[2])).toBe('implant_crown')
    expect(restorationOfType(types[3])).toBe('veneer')
    expect(restorationOfType({ nimi: 'Mudel', hex: '#000' } as WorkType)).toBe('other')
  })

  it('the clinic\'s mapping first, the most specific rule; archived types never', () => {
    const catalog = { mapping: [
      { restoration: 'crown' as const, workType: 'Kroon' },
      { restoration: 'crown' as const, category: 'zirconia' as const, workType: 'Zr crown' },
      { restoration: 'veneer' as const, workType: 'Old crown' },
    ] }
    expect(workTypeFor('crown', { category: 'zirconia' }, catalog, types)).toBe('Zr crown')
    expect(workTypeFor('crown', { category: 'lithium_disilicate' }, catalog, types)).toBe('Kroon')
    expect(workTypeFor('veneer', {}, catalog, types)).toBe('Viniir')
    expect(workTypeFor('bar', {}, { mapping: [] }, types)).toBeNull()
  })
})

describe('catalog', () => {
  it('defaults until saved; a saved empty section stays empty; bad entries dropped', () => {
    expect(normaliseCatalog(null).materials.length).toBe(DEFAULT_CATALOG.materials.length)
    const c = normaliseCatalog({ materials: [], implantSystems: [{ id: 'x', manufacturer: 'M', line: 'L', platforms: ['3.5', 7] }, { id: '' }], mapping: [{ restoration: 'nope', workType: 'X' }] })
    expect(c.materials).toEqual([])
    expect(c.implantSystems).toEqual([{ id: 'x', manufacturer: 'M', line: 'L', platforms: ['3.5'] }])
    expect(c.mapping).toEqual([])
    expect(c.tiBases.length).toBeGreaterThan(0)
  })
  it('labels and ids', () => {
    expect(materialLabel({ manufacturer: 'Ivoclar', product: 'IPS e.max CAD' })).toBe('Ivoclar IPS e.max CAD')
    expect(materialLabel({ manufacturer: 'Generic', product: 'PMMA' })).toBe('PMMA')
    expect(newCatalogId('IPS e.max CAD', ['ips-e-max-cad'])).toBe('ips-e-max-cad-2')
  })
})
