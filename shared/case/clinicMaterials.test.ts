/**
 * One material list in the case editor (2.4.2): Add Job offered Wivo's
 * built-in catalogue (Ivoclar, Kuraray ...) and never the clinic's own
 * Settings -> Materials, which the job page, the prices and stock read. So a
 * material chosen in Add Job was never one of the job's materials.
 */
import { describe, expect, it } from 'vitest'
import { DEFAULT_CATALOG, guessCategory, materialLabel, normaliseCatalog, withClinicMaterials } from './catalog'
import { resolveItem } from './editor'
import type { CaseItem } from './types'

const catalog = normaliseCatalog(undefined)

describe('the clinic\'s materials in the editor', () => {
  it('the clinic\'s own list comes first, as written; the catalogue follows, without what the clinic has', () => {
    const c = withClinicMaterials(catalog, ['Zirkoon', 'Ivoclar IPS e.max CAD', ' zirkoon '])
    expect(c.materials.slice(0, 2).map(m => [materialLabel(m), m.source])).toEqual([['Zirkoon', 'clinic'], ['Ivoclar IPS e.max CAD', 'clinic']])
    expect(c.materials.slice(2).every(m => m.source === 'catalogue')).toBe(true)
    expect(c.materials.filter(m => materialLabel(m) === 'Ivoclar IPS e.max CAD')).toHaveLength(1)
    expect(c.materials.length).toBe(2 + DEFAULT_CATALOG.materials.length - 1)
  })

  it('a clinic name that is a catalogue entry keeps its id, kind and method; any other gets clinic:<name> and a guessed kind', () => {
    const c = withClinicMaterials(catalog, ['Ivoclar IPS e.max CAD', 'Zirkoon HT'])
    expect(c.materials[0]).toMatchObject({ id: 'ivoclar-emax-cad', category: 'lithium_disilicate', methods: ['milled'] })
    expect(c.materials[1]).toMatchObject({ id: 'clinic:Zirkoon HT', category: 'zirconia', methods: [] })
  })

  it('choosing a clinic material puts the clinic\'s own name on the item: the one the job page lists and prices', () => {
    const c = withClinicMaterials(catalog, ['Zirkoon'])
    const item: CaseItem = { id: 'a', too: 'Kroon', hambad: '11', restoration: 'crown', materialId: 'clinic:Zirkoon' }
    expect(resolveItem(item, c, [], true).materjal).toBe('Zirkoon')
  })

  it('an empty clinic list leaves the catalogue as it was', () => {
    expect(withClinicMaterials(catalog, []).materials.map(m => m.id)).toEqual(catalog.materials.map(m => m.id))
  })

  it('guesses the kind from the name, for the work type mapping', () => {
    expect(guessCategory('E.max')).toBe('lithium_disilicate')
    expect(guessCategory('IPS e.max ZirCAD')).toBe('zirconia')
    expect(guessCategory('Zirkoon')).toBe('zirconia')
    expect(guessCategory('PMMA ajutine')).toBe('pmma')
    expect(guessCategory('CoCr')).toBe('metal')
    expect(guessCategory('Titaan')).toBe('metal')
    expect(guessCategory('Ceramic Crown resin')).toBe('resin')
    expect(guessCategory('Something new')).toBe('other')
  })
})
