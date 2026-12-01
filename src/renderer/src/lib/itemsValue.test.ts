/** Production details on a job of several items (test copy 2026-12-01: Material "—" while the items had one). */
import { describe, it, expect } from 'vitest'
import { itemsValue, mixedTitle } from './itemsValue'

const crown = { too: 'Kroon', hambad: '13', materjal: 'Ivoclar IPS e.max ZirCAD', masina: '' }
const bridge = { too: 'Implantaadisild', hambad: '12,11,21', materjal: 'Ivoclar IPS e.max ZirCAD', masina: 'Ceramill Motion 2' }
const label = (i: { too: string; hambad: string }) => `${i.too} ${i.hambad}`

describe('itemsValue', () => {
  it('the items agree: their value, whatever the job-level field says (empty here)', () => {
    expect(itemsValue([crown, bridge], i => i.materjal, label, null)).toEqual({ kind: 'one', value: 'Ivoclar IPS e.max ZirCAD' })
    // An item without one does not make it mixed.
    expect(itemsValue([crown, bridge], i => i.masina, label, '')).toEqual({ kind: 'one', value: 'Ceramill Motion 2' })
  })

  it('they differ: mixed, with each item\'s value for the title', () => {
    const v = itemsValue([crown, { ...bridge, materjal: 'PMMA' }], i => i.materjal, label)
    expect(v.kind).toBe('mixed')
    expect(mixedTitle(v)).toBe('Kroon 13: Ivoclar IPS e.max ZirCAD · Implantaadisild 12,11,21: PMMA')
  })

  it('no item has one: the job\'s own value, or none', () => {
    expect(itemsValue([crown, bridge], () => null, label, 'A2')).toEqual({ kind: 'one', value: 'A2' })
    expect(itemsValue([crown, bridge], () => '  ', label, '')).toEqual({ kind: 'none' })
    expect(mixedTitle({ kind: 'none' })).toBe('')
  })
})
