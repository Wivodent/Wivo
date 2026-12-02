import { describe, it, expect } from 'vitest'
import {
  EMPTY_CASE, applyRestoration, togglePontic, toggleImplant, markMissing, resetTeeth, removeItemsAt, sameAsTooth, copyItemSettings, canCopySettings,
  sharingItems, setSharedField, setFieldOwn, ownsField, takeSharedFields, withSharedFields,
  caseProblems, ownerOf, teethOf, ponticsOf, implantsOf, hasScrewAccess, updateItem,
  span, spansByArch, teethLabel, isContiguous, chartOrder,
  quickJobSteps, quickJobAsks, quickJobArches, ownFinish, shareFinish, finishOf, hasFinish, takesFinish, workTypeFor, restorationOfType, normaliseCatalog, DEFAULT_CATALOG, materialLabel, newCatalogId,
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

  it('a tooth inside that was not chosen is a pontic too: 14 and 16 chosen, 15 the pontic (2.4.1)', () => {
    const s = apply(EMPTY_CASE, [14, 16], 'bridge')
    expect(teethOf(s.items[0])).toEqual([16, 15, 14])
    expect(ponticsOf(s.items[0])).toEqual([15])
    // Not marked missing by it: a pontic says the tooth is replaced, the chart's Missing stays as it was.
    expect(s.missing).toEqual([])
    expect(caseProblems(s)).toEqual([])
    // Every tooth chosen and none missing: no pontic.
    expect(ponticsOf(apply(EMPTY_CASE, [14, 15, 16], 'bridge').items[0])).toEqual([])
    // Two gaps: both pontics; the ends always carry it.
    expect(ponticsOf(apply(EMPTY_CASE, [13, 16], 'bridge').items[0])).toEqual([15, 14])
    // Across the midline.
    expect(ponticsOf(apply(EMPTY_CASE, [12, 22], 'bridge').items[0])).toEqual([11, 21])
    // An implant bridge is as before: implants at the ends, the rest pontics.
    const ib = apply(EMPTY_CASE, [14, 16], 'implant_bridge').items[0]
    expect(ponticsOf(ib)).toEqual([15])
  })

  it('a pontic marked by hand; never all of them; an end pontic needs "cantilever"', () => {
    let s = apply(EMPTY_CASE, [24, 25, 26], 'bridge')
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

describe('quick job tiles', () => {
  it('a jaw job offers Upper / Lower / Both; a partial denture, a guide and a wax-up go on marked teeth', () => {
    expect(quickJobAsks('all_on_4')).toBe('jaw')
    expect(quickJobAsks('night_guard')).toBe('jaw')
    expect(quickJobAsks('smile_design')).toBe('jaw')
    expect(quickJobAsks('partial_denture')).toBe('teeth')
    expect(quickJobAsks('surgical_guide')).toBe('teeth')
    expect(quickJobAsks('wax_up')).toBe('teeth')
  })

  it('a teeth job goes on the jaws of the selected teeth; a partial denture also on the missing ones', () => {
    expect(quickJobArches('surgical_guide', [], [])).toEqual([])
    expect(quickJobArches('surgical_guide', [], [36])).toEqual([])
    expect(quickJobArches('wax_up', [12, 11, 21], [])).toEqual(['upper'])
    expect(quickJobArches('partial_denture', [], [36, 46])).toEqual(['lower'])
    expect(quickJobArches('partial_denture', [14], [36])).toEqual(['upper', 'lower'])
  })
})

describe('stump shade, glaze and texture of an item', () => {
  const job = { dieShade: 'ND2', glaze: 'Matt', texture: null }
  it('follows the job until it has its own; its own is a copy of the job’s, and given back on Same again', () => {
    let s = apply(EMPTY_CASE, [11], 'crown')
    s = apply(s, [21], 'crown', { too: 'Kroon 2' })
    const id = s.items[0].id
    expect(finishOf(s.items[0], job)).toBe(job)
    const own = ownFinish(s, id, job)
    expect(own.items[0].finish).toEqual({ dieShade: 'ND2', glaze: 'Matt' })
    expect(own.items[1]).toBe(s.items[1])
    expect(finishOf(own.items[0], job)).toEqual({ dieShade: 'ND2', glaze: 'Matt' })
    const back = shareFinish(own, id)
    expect('finish' in back.items[0]).toBe(false)
    expect(shareFinish(back, id).items[0]).toBe(back.items[0])
    expect(hasFinish(own.items[0].finish)).toBe(true)
    expect(hasFinish(ownFinish(s, id, {}).items[0].finish)).toBe(false)
  })

  it('restorations take it; appliances and bars do not', () => {
    expect(takesFinish('crown')).toBe(true)
    expect(takesFinish('veneer')).toBe(true)
    expect(takesFinish('night_guard')).toBe(false)
    expect(takesFinish('bar')).toBe(false)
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

describe('copy from another item', () => {
  const crown21 = {
    restoration: 'crown' as const, too: 'Kroon', materialId: 'ivoclar-zircad-prime', materjal: 'Ivoclar IPS e.max ZirCAD', method: 'milled' as const,
    masina: 'Ceramill Motion', shade: { base: 'A2', incisal: 'I1', cervical: 'C3' }, designMode: 'copy',
    valikud: { Pind: ['Glasuur'] }, note: 'Natural contacts',
  }
  /** The crown's own stump shade, glaze and texture ("Same for all items" off). */
  const crownFinish = { dieShade: 'ND3', glaze: 'Läikiv', texture: 'Loomulik' }
  /** Veneers 13–11, a crown on 21 with everything said, a night guard over the upper jaw. */
  const sample = () => {
    let s = apply(EMPTY_CASE, [13, 12, 11], 'veneer', { too: 'Laminaat', materjal: 'Feldspar', shade: { base: 'B1' }, note: 'Thin' })
    s = applyRestoration(s, [21], crown21).state
    s = updateItem(s, s.items[1].id, { finish: crownFinish })
    return apply(s, [11], 'night_guard', { too: 'Öökaitse' })
  }

  it('the veneer 13–11 takes the crown on 21: every setting, its own teeth, id and place', () => {
    const s = sample()
    const [veneer, crown] = s.items
    const out = copyItemSettings(s, veneer.id, crown.id)
    expect(out.items.map(i => i.id)).toEqual(s.items.map(i => i.id))
    expect(out.items[0]).toEqual({ id: veneer.id, hambad: '13,12,11', ...crown21, finish: crownFinish })
    // The source and everything else unchanged.
    expect(out.items[1]).toBe(crown)
    expect(out.items[2]).toBe(s.items[2])
    expect(out.missing).toEqual(s.missing)
  })

  it('what the source does not say is cleared, not kept', () => {
    let s = apply(EMPTY_CASE, [21], 'crown', { too: 'Kroon' })
    s = apply(s, [11], 'veneer', { too: 'Laminaat', materjal: 'Feldspar', shade: { base: 'B1' }, note: 'Thin', masina: 'X' })
    // The veneer's own stump shade goes too: the crown follows the job ("Same for all items").
    s = updateItem(s, s.items[1].id, { finish: { dieShade: 'ND8' } })
    const out = copyItemSettings(s, s.items[1].id, s.items[0].id)
    expect(out.items[1]).toEqual({ id: s.items[1].id, hambad: '11', restoration: 'crown', too: 'Kroon' })
  })

  it('only from an item of the same shape: a crown never becomes a night guard', () => {
    const s = sample()
    const [veneer, crown, guard] = s.items
    expect(canCopySettings(veneer, crown)).toBe(true)
    expect(canCopySettings(veneer, guard)).toBe(false)
    expect(canCopySettings(veneer, veneer)).toBe(false)
    expect(copyItemSettings(s, veneer.id, guard.id)).toBe(s)
  })

  it('a kind with implants: an implant under each of its own teeth, with the source implant', () => {
    let s = applyRestoration(EMPTY_CASE, [36], { restoration: 'implant_crown', too: 'Implantaadikroon', implant: { manufacturer: 'Straumann', line: 'BLX', platform: 'RC', connection: 'ti_base' } }).state
    s = apply(s, [45, 46], 'crown', { too: 'Kroon' })
    const out = copyItemSettings(s, s.items[1].id, s.items[0].id)
    const item = out.items[1]
    expect(item).toMatchObject({ restoration: 'implant_crown', too: 'Implantaadikroon', hambad: '46,45', implantaadid: '46,45' })
    expect(item.implantSpecs).toEqual({
      45: { manufacturer: 'Straumann', line: 'BLX', platform: 'RC', connection: 'ti_base' },
      46: { manufacturer: 'Straumann', line: 'BLX', platform: 'RC', connection: 'ti_base' },
    })
    // And back to a crown: the implants go.
    const back = copyItemSettings(out, item.id, s.items.find(i => i.restoration === 'crown')?.id ?? '')
    expect(back).toBe(out) // no crown is left to copy from
    const s2 = apply(out, [14], 'crown', { too: 'Kroon' })
    const plain = copyItemSettings(s2, item.id, s2.items[2].id).items[1]
    expect(plain).toEqual({ id: item.id, hambad: '46,45', restoration: 'crown', too: 'Kroon' })
  })

  it('a bridge: its missing teeth are pontics, the bridge settings come along', () => {
    // Crowns on 16 and 14 with 15 missing between them (a case typed before the bridge was chosen).
    let s = apply(EMPTY_CASE, [24, 25, 26], 'bridge', { too: 'Sild', connector: 'intersection' })
    s = markMissing(apply(s, [16, 14], 'crown', { too: 'Kroon' }), [15])
    const target = s.items[1]
    const withGap = updateItem(s, target.id, { hambad: '16,15,14' })
    const out = copyItemSettings(withGap, target.id, s.items[0].id).items[1]
    expect(out).toMatchObject({ restoration: 'bridge', too: 'Sild', hambad: '16,15,14', bridge: true, pontics: '15', connector: 'intersection' })
    expect(caseProblems({ ...withGap, items: [s.items[0], out] })).toEqual([])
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

describe('"Same for all items": shade, material, method, machine', () => {
  const sample = () => {
    let s = apply(EMPTY_CASE, [11, 21], 'crown', { too: 'Kroon', shade: { base: 'A2' } })
    s = apply(s, [24, 25, 26], 'bridge', { too: 'Sild', shade: { base: 'A2' } })
    return apply(s, [16], 'night_guard', { too: 'Öökaitse' })
  }

  it('an edit reaches every item of the same kind sharing it, never a night guard', () => {
    const s = sample()
    const [crown, bridge, guard] = s.items
    expect(sharingItems(s, crown, 'shade').map(i => i.id)).toEqual([bridge.id])
    const r = setSharedField(s, crown.id, 'shade', { shade: { base: 'B1', incisal: 'I1' } })
    expect(r.ids).toEqual([crown.id, bridge.id])
    expect(r.state.items.map(i => i.shade)).toEqual([{ base: 'B1', incisal: 'I1' }, { base: 'B1', incisal: 'I1' }, guard.shade])
    const m = setSharedField(s, bridge.id, 'machine', { masina: 'Ceramill Motion' }).state
    expect(m.items.map(i => i.masina)).toEqual(['Ceramill Motion', 'Ceramill Motion', undefined])
  })

  it('turning it off keeps the item\'s own value; others no longer reach it; on again it takes the shared one', () => {
    let s = sample()
    const [crown, bridge] = s.items
    s = setFieldOwn(s, bridge.id, 'material', true)
    expect(ownsField(s.items[1], 'material')).toBe(true)
    s = setSharedField(s, crown.id, 'material', { materialId: 'katana', materjal: 'KATANA' }).state
    expect(s.items[1].materjal).toBeUndefined()
    // Its own edit stays its own.
    s = setSharedField(s, bridge.id, 'material', { materialId: 'emax', materjal: 'e.max' }).state
    expect([s.items[0].materjal, s.items[1].materjal]).toEqual(['KATANA', 'e.max'])
    s = setFieldOwn(s, bridge.id, 'material', false)
    expect(s.items[1]).toMatchObject({ materialId: 'katana', materjal: 'KATANA' })
    expect(s.items[1].own).toBeUndefined()
  })

  it('a new item takes the shared values it has none of; a value the brush gave it is kept; a night guard takes no shade', () => {
    let s = sample()
    s = setSharedField(s, s.items[0].id, 'machine', { masina: 'Ceramill Motion' }).state
    s = setSharedField(s, s.items[0].id, 'material', { materialId: 'katana', materjal: 'KATANA', method: 'milled' }).state
    const before = s.items.length
    s = apply(s, [36], 'crown', { too: 'Kroon', shade: { base: 'C3' } })
    s = apply(s, [46], 'night_guard', { too: 'Öökaitse' })
    const made = s.items.slice(before).map(i => i.id)
    const r = takeSharedFields(s, made)
    const [crown, guard] = r.state.items.slice(before)
    expect(crown).toMatchObject({ shade: { base: 'C3' }, materialId: 'katana', materjal: 'KATANA', method: 'milled', masina: 'Ceramill Motion' })
    expect(guard.shade).toBeUndefined()
    expect(guard.materialId).toBeUndefined()
    expect(r.retyped).toEqual([crown.id])
  })

  it('an item keeping its own value gives nothing; with no sibling nothing changes', () => {
    let s = sample()
    s = setFieldOwn(s, s.items[0].id, 'machine', true)
    s = updateItem(s, s.items[0].id, { masina: 'Own mill' })
    s = apply(s, [36], 'crown', { too: 'Kroon' })
    const id = s.items[s.items.length - 1].id
    expect(takeSharedFields(s, [id]).state.items.at(-1)!.masina).toBeUndefined()
    const lone = apply(EMPTY_CASE, [11], 'crown', { too: 'Kroon' })
    expect(withSharedFields(lone, [lone.items[0].id], DEFAULT_CATALOG, [])).toBe(lone)
  })
})
