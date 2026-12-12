/**
 * The clinic's case lists (2.4.3): every list its own, Wivo's the catalogue;
 * ONE materials list with Settings -> Materials (the `materials` column older
 * builds read), the same for machines; hidden entries kept for old jobs; the
 * order kept; what an older build changed in a column read against `listed`.
 */
import { describe, expect, it } from 'vitest'
import {
  DEFAULT_CATALOG, materialLabel, normaliseCatalog, systemLabel, type CaseCatalog, type MaterialEntry,
} from './catalog'
import {
  addFromCatalogue, addToList, catalogueGroups, catalogueState, clinicLists, columnOf, editorLists, forStorage,
  mergeColumn, moveEntry, onList, optionLabel, optionValue, settleOptions, MATERIAL_OPS, MACHINE_OPS,
} from './caseLists'
import { materialOf, resolveItem } from './editor'
import type { CaseItem } from './types'
import { t } from '../i18n'

const labels = (l: CaseCatalog) => l.materials.map(m => [materialLabel(m), !!m.archived])
const shownLabels = (l: CaseCatalog) => l.materials.filter(m => !m.archived).map(materialLabel)
/** What 2.4.3 saved, as the next load reads it back (the stored JSON through normaliseCatalog). */
const reload = (l: CaseCatalog): CaseCatalog => {
  const s = forStorage(l)
  return clinicLists(normaliseCatalog(JSON.parse(JSON.stringify(s.caseCatalog))), s.materials, s.machines)
}

describe('nothing saved yet: the lists a clinic starts with', () => {
  const l = clinicLists(undefined, ['Zirkoon', 'Ivoclar IPS e.max CAD', ' zirkoon '], ['Pro2', 'Midas'])

  it('materials are Settings -> Materials, in its order, each once; a catalogue name keeps the catalogue\'s id and kind', () => {
    expect(labels(l)).toEqual([['Zirkoon', false], ['Ivoclar IPS e.max CAD', false]])
    expect(l.materials[0]).toMatchObject({ id: 'clinic:Zirkoon', category: 'zirconia' })
    expect(l.materials[1]).toMatchObject({ id: 'ivoclar-emax-cad', category: 'lithium_disilicate', methods: ['milled'] })
  })

  it('machines are Settings -> Machines; implant systems, parts, connections, methods and design modes are Wivo\'s, all shown', () => {
    expect(l.machines.map(m => m.label)).toEqual(['Pro2', 'Midas'])
    expect(l.implantSystems).toEqual(DEFAULT_CATALOG.implantSystems)
    expect(l.connections.map(o => o.id)).toEqual(['screw_crown', 'abutment_ti', 'abutment_zr', 'ti_base', 'multi_unit'])
    expect(l.methods.map(o => o.id)).toEqual(['milled', 'printed', 'pressed', 'layered', 'cast'])
    expect(l.designModes.map(o => o.id)).toEqual(['individual', 'copy', 'copy_mirror'])
  })

  it('Wivo\'s materials are not on the clinic\'s list: the editor has them hidden, for old jobs only', () => {
    const e = editorLists(l)
    const katana = e.materials.find(m => m.id === 'kuraray-katana-stml')!
    expect(katana).toMatchObject({ archived: true, source: 'catalogue' })
    expect(e.materials.filter(m => !m.archived).map(materialLabel)).toEqual(['Zirkoon', 'Ivoclar IPS e.max CAD'])
    // An old job that chose KATANA in 2.3 still finds it, and keeps its label.
    const item: CaseItem = { id: 'a', too: 'Kroon', hambad: '11', restoration: 'crown', materialId: 'kuraray-katana-stml', materjal: 'Kuraray Noritake KATANA Zirconia STML' }
    expect(materialOf(e, item.materialId)?.id).toBe('kuraray-katana-stml')
    expect(resolveItem(item, e, [], true).materjal).toBe('Kuraray Noritake KATANA Zirconia STML')
  })
})

describe('migrating 2.4.x: Settings -> Materials and a saved Case setup become one list, nothing lost', () => {
  const zircad = DEFAULT_CATALOG.materials.find(m => m.id === 'ivoclar-emax-zircad')!
  const saved: Partial<CaseCatalog> = normaliseCatalog({
    materials: [
      ...DEFAULT_CATALOG.materials.filter(m => m.id !== 'ivoclar-emax-zircad'),
      { ...zircad, stockItemId: 'stock-1' },                                                       // changed: linked to stock
      { id: 'material-2', manufacturer: 'Dentsply', product: 'Celtra Duo', category: 'lithium_disilicate', methods: ['milled'] },  // the clinic's own
      { id: 'material-3', manufacturer: '', product: 'Old wax', category: 'wax', methods: [], archived: true },                  // archived by the clinic
    ],
    implantSystems: [{ id: 'system', manufacturer: 'Bego', line: 'Semados', platforms: ['3.75'] }],
  })
  const l = clinicLists(saved, ['Zirkoon', 'Dentsply Celtra Duo'], [])

  it('Settings -> Materials first, shown; a name that is a saved entry is that entry (its id, kind, stock link)', () => {
    expect(shownLabels(l).slice(0, 2)).toEqual(['Zirkoon', 'Dentsply Celtra Duo'])
    expect(l.materials[1].id).toBe('material-2')
  })

  it('every saved entry survives: the clinic\'s own and the changed ones shown, archived ones hidden, untouched catalogue entries hidden', () => {
    for (const m of saved.materials!) expect(l.materials.some(x => x.id === m.id)).toBe(true)
    expect(l.materials.find(m => m.id === 'ivoclar-emax-zircad')).toMatchObject({ stockItemId: 'stock-1' })
    expect(l.materials.find(m => m.id === 'ivoclar-emax-zircad')!.archived).toBeUndefined()
    expect(l.materials.find(m => m.id === 'material-3')!.archived).toBe(true)
    expect(l.materials.find(m => m.id === 'kuraray-katana-stml')!.archived).toBe(true)
    expect(shownLabels(l)).toEqual(['Zirkoon', 'Dentsply Celtra Duo', 'Ivoclar IPS e.max ZirCAD'])
  })

  it('the saved implant systems are the clinic\'s; the catalogue ids are kept', () => {
    expect(l.implantSystems.map(systemLabel)).toEqual(['Bego Semados'])
    expect(l.materials.filter(m => DEFAULT_CATALOG.materials.some(d => d.id === m.id)).length).toBe(DEFAULT_CATALOG.materials.length)
  })

  it('once saved by 2.4.3 it reads back the same (the shown names are the column)', () => {
    const s = forStorage(l)
    expect(s.materials).toEqual(['Zirkoon', 'Dentsply Celtra Duo', 'Ivoclar IPS e.max ZirCAD'])
    expect(s.caseCatalog.listed).toEqual({ materials: s.materials, machines: [] })
    const brief = (x: CaseCatalog) => x.materials.map(m => [m.id, materialLabel(m), m.category, m.stockItemId ?? null, !!m.archived])
    expect(brief(reload(l))).toEqual(brief(l))
  })
})

describe('an older build changes one side after 2.4.3 saved both', () => {
  const base = reload(clinicLists(undefined, ['Zirkoon', 'Emax', 'PMMA'], ['Pro2']))
  const stored = () => forStorage(base)

  it('Settings -> Materials adds a name: it is on the one list, shown, at the end', () => {
    const s = stored()
    const l = clinicLists(normaliseCatalog(s.caseCatalog), [...s.materials, 'Lava'], s.machines)
    expect(shownLabels(l)).toEqual(['Zirkoon', 'Emax', 'PMMA', 'Lava'])
  })

  it('Settings -> Materials takes a name off: hidden, never deleted (old jobs keep it)', () => {
    const s = stored()
    const l = clinicLists(normaliseCatalog(s.caseCatalog), ['Zirkoon', 'PMMA'], s.machines)
    expect(labels(l)).toEqual([['Zirkoon', false], ['Emax', true], ['PMMA', false]])
  })

  it('Settings -> Materials renames one in place: the same entry, renamed', () => {
    const s = stored()
    const id = base.materials[1].id
    const l = clinicLists(normaliseCatalog(s.caseCatalog), ['Zirkoon', 'E.max Press', 'PMMA'], s.machines)
    expect(l.materials[1]).toMatchObject({ id, product: 'E.max Press' })
    expect(l.materials).toHaveLength(3)
  })

  it('Case setup (2.4.2) adds a material without touching the column: shown; archives one: hidden', () => {
    const s = stored()
    const cat = normaliseCatalog(s.caseCatalog)
    const added: MaterialEntry = { id: 'material', manufacturer: 'VITA', product: 'ENAMIC', category: 'hybrid_ceramic', methods: [] }
    const changed = { ...cat, materials: [...cat.materials.map(m => (materialLabel(m) === 'PMMA' ? { ...m, archived: true } : m)), added] }
    const l = clinicLists(changed, s.materials, s.machines)
    expect(shownLabels(l)).toEqual(['Zirkoon', 'Emax', 'VITA ENAMIC'])
    expect(forStorage(l).materials).toEqual(['Zirkoon', 'Emax', 'VITA ENAMIC'])
  })

  it('machines the same way: one added in Settings -> Machines (2.4.2) shows; one taken off is hidden; one renamed is the same entry', () => {
    const s = stored()
    const cat = normaliseCatalog(s.caseCatalog)
    const state = (l: CaseCatalog) => l.machines.map(m => [m.label, !!m.archived])
    expect(state(clinicLists(cat, s.materials, ['Pro2', 'Midas']))).toEqual([['Pro2', false], ['Midas', false]])
    expect(state(clinicLists(cat, s.materials, []))).toEqual([['Pro2', true]])
    const renamed = clinicLists(cat, s.materials, ['Pro 2'])
    expect(state(renamed)).toEqual([['Pro 2', false]])
    expect(renamed.machines[0].id).toBe(base.machines[0].id)
  })
})

describe('mergeColumn, columnOf', () => {
  it('a column name with no entry always gets one; the column never names a hidden entry twice', () => {
    const out = mergeColumn([{ id: 'a', label: 'A' }], ['A', 'B'], ['A', 'B'], MACHINE_OPS)
    expect(out.map(o => o.label)).toEqual(['A', 'B'])
    expect(columnOf([{ id: 'a', label: 'A' }, { id: 'b', label: 'a', archived: true }, { id: 'c', label: ' a ' }], MACHINE_OPS.label)).toEqual(['A'])
  })

  it('materials: a made entry for a catalogue name whose id is taken gets a clinic id', () => {
    const taken = new Set(['ivoclar-emax-cad'])
    expect(MATERIAL_OPS.make('Ivoclar IPS e.max CAD', taken).id).toBe('clinic:Ivoclar IPS e.max CAD')
  })
})

describe('order, hide, show', () => {
  it('reorder: the new order is saved and read back; the hidden ones keep their places', () => {
    let l = clinicLists(undefined, ['A', 'B', 'C'], [])
    l = { ...l, materials: l.materials.map(m => (m.product === 'B' ? { ...m, archived: true } : m)) }
    const moved = moveEntry(l.materials, l.materials[2].id, -1, m => !m.archived)
    expect(moved.map(m => m.product)).toEqual(['C', 'B', 'A'])
    const back = reload({ ...l, materials: moved })
    expect(back.materials.map(m => [m.product, !!m.archived])).toEqual([['C', false], ['B', true], ['A', false]])
    expect(forStorage({ ...l, materials: moved }).materials).toEqual(['C', 'A'])
  })

  it('the simple lists keep the clinic\'s order and hidden built-ins; a built-in a saved list lacks comes back last', () => {
    const l = clinicLists(normaliseCatalog({ connections: [{ id: 'ti_base' }, { id: 'screw_crown', archived: true }, { id: 'own-1', label: 'Locator' }, { id: 'nonsense' }] }), [], [])
    expect(l.connections.map(o => o.id)).toEqual(['ti_base', 'screw_crown', 'own-1', 'abutment_ti', 'abutment_zr', 'multi_unit'])
    expect(l.connections[1].archived).toBe(true)
    expect(settleOptions('methods', [])).toHaveLength(5)
  })

  it('words and values: a built-in by the app\'s words and its key, the clinic\'s own by its words', () => {
    expect(optionLabel('connections', { id: 'ti_base' })).toBe(t('case.conn.ti_base'))
    expect(optionValue('connections', { id: 'ti_base' })).toBe('ti_base')
    expect(optionLabel('designModes', { id: 'copy' })).toBe(t('caseEditor.designCopy'))
    expect(optionValue('methods', { id: 'own-1', label: 'Sintered' })).toBe('Sintered')
  })
})

describe('"Add to your list?" and "+ New"', () => {
  const l = clinicLists(undefined, ['Zirkoon'], ['Pro2'])

  it('a typed material is added at the end of the one list (Settings -> Materials gets it too)', () => {
    const out = addToList(l, 'materials', '  Zolid  Gen-X ')!
    expect(out.id).toBe('clinic:Zolid Gen-X')
    expect(forStorage(out.lists).materials).toEqual(['Zirkoon', 'Zolid Gen-X'])
    expect(addToList(l, 'materials', '   ')).toBeNull()
  })

  it('a hidden entry of that name is shown again, not doubled', () => {
    const hidden = { ...l, materials: l.materials.map(m => ({ ...m, archived: true })) }
    const out = addToList(hidden, 'materials', 'zirkoon')!
    expect(out.lists.materials).toHaveLength(1)
    expect(out.lists.materials[0].archived).toBeUndefined()
    expect(onList(hidden, 'materials', 'Zirkoon')).toBe(false)
    expect(onList(out.lists, 'materials', 'Zirkoon')).toBe(true)
  })

  it('implant systems, platforms, connections, parts, methods, design modes and machines', () => {
    const sys = addToList(l, 'implantSystems', 'Bego Semados')!
    expect(sys.lists.implantSystems.at(-1)).toMatchObject({ id: sys.id, line: 'Bego Semados', platforms: [] })
    const plat = addToList(sys.lists, 'platforms', '4.1', sys.id)!
    expect(plat.lists.implantSystems.find(s => s.id === sys.id)!.platforms).toEqual(['4.1'])
    expect(onList(plat.lists, 'platforms', '4.1', sys.id)).toBe(true)
    const conn = addToList(l, 'connections', 'Locator')!
    expect(conn.lists.connections.at(-1)).toEqual({ id: conn.id, label: 'Locator' })
    expect(onList(conn.lists, 'connections', 'Locator')).toBe(true)
    expect(onList(l, 'connections', 'ti_base')).toBe(true)
    expect(addToList(l, 'scanBodies', 'My scan body')!.lists.scanBodies.at(-1)).toMatchObject({ name: 'My scan body' })
    expect(addToList(l, 'methods', 'Sintered')!.lists.methods.at(-1)).toMatchObject({ label: 'Sintered' })
    expect(addToList(l, 'designModes', 'Library')!.lists.designModes.at(-1)).toMatchObject({ label: 'Library' })
    const m = addToList(l, 'machines', 'Ceramill Motion 2')!
    expect(forStorage(m.lists).machines).toEqual(['Pro2', 'Ceramill Motion 2'])
  })
})

describe('Wivo\'s catalogue', () => {
  const l = clinicLists(undefined, ['Zirkoon'], [])

  it('grouped: materials by kind, implant systems and parts by maker', () => {
    const groups = catalogueGroups('materials', c => c)
    expect(groups.map(g => g.key)).toContain('zirconia')
    expect(groups.find(g => g.key === 'zirconia')!.entries.length).toBeGreaterThan(1)
    expect(catalogueGroups('implantSystems', c => c).map(g => g.key)).toContain('Straumann')
  })

  it('one click adds an entry with its catalogue id at the end; a hidden one is shown again where it is', () => {
    const one = addFromCatalogue(l, 'materials', 'ivoclar-emax-cad')
    expect(one.materials.map(m => m.id)).toEqual(['clinic:Zirkoon', 'ivoclar-emax-cad'])
    expect(catalogueState(one, 'materials', DEFAULT_CATALOG.materials[0])).toBe('shown')
    const hidden = { ...one, materials: one.materials.map(m => (m.id === 'ivoclar-emax-cad' ? { ...m, archived: true } : m)) }
    expect(catalogueState(hidden, 'materials', DEFAULT_CATALOG.materials[0])).toBe('hidden')
    expect(addFromCatalogue(hidden, 'materials', 'ivoclar-emax-cad').materials.map(m => [m.id, !!m.archived]))
      .toEqual([['clinic:Zirkoon', false], ['ivoclar-emax-cad', false]])
    expect(addFromCatalogue(l, 'materials', 'nope')).toBe(l)
  })
})

describe('old jobs keep their stored values', () => {
  it('a hidden material is still the item\'s, by its id and label', () => {
    let l = clinicLists(undefined, ['Zirkoon', 'Emax'], [])
    l = { ...l, materials: l.materials.map(m => (m.product === 'Emax' ? { ...m, archived: true } : m)) }
    const item: CaseItem = { id: 'a', too: 'Kroon', hambad: '11', restoration: 'crown', materialId: 'clinic:Emax', materjal: 'Emax' }
    const e = editorLists(l)
    expect(materialOf(e, item.materialId)?.archived).toBe(true)
    expect(resolveItem(item, e, [], true).materjal).toBe('Emax')
  })
})
