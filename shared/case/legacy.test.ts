/**
 * Every job made before 2.3.2 opens as a case with nothing lost
 * (docs/ADD-JOB-PLAN.md §1): each stored field comes back with the same
 * value, and reading only ADDS the restoration (and an implant bridge's
 * pontics). Saving writes the item back as read, so a round trip is the
 * stored item plus those fields. The views read the same fields as before
 * (work type, teeth, material, implants, options, designer), so they render
 * the same.
 */
import { describe, it, expect } from 'vitest'
import { caseOfJob, caseItemOf, restorationFor, caseMetaOf } from './legacy'
import type { CaseItem } from './types'
import type { WorkType } from '../pricing/workTypes'

const TYPES = [
  { nimi: 'Kroon', hex: '#111' }, { nimi: 'Sild', hex: '#222', liik: 'bridge' }, { nimi: 'Implantaadisild', hex: '#333', liik: 'bridge' },
  { nimi: 'All-on-4', hex: '#444', katalog: 'all-on-4' }, { nimi: 'Öökaitse', hex: '#555' }, { nimi: 'Mudel', hex: '#666' },
  { nimi: 'Laminaat', hex: '#777' },
] as WorkType[]

/** Every shape the app has written, with every optional field it ever had. */
const OLD_ITEMS: CaseItem[] = [
  { id: 'a', too: 'Kroon', hambad: '11,12,13' },
  { id: 'b', too: 'Kroon', hambad: '36', materjal: 'Crown HT A2', masina: 'Ceramill', note: 'distal contact', designed_by: 'p1', disain_hambad: '36' },
  { id: 'c', too: 'Sild', hambad: '24,25,26', bridge: true },
  { id: 'd', too: 'Implantaadisild', hambad: '14,15,16', bridge: true, implantaadid: '14,16', kruvi: 'Straumann RC', kruvid: { '16': 'Straumann NC' } },
  { id: 'e', too: 'All-on-4', hambad: '16,15,14,13,12,11,21,22,23,24,25,26', implantaadid: '12,15,22,25', valikud: { framework: ['metal-bar'] }, valikuTegijad: { 'metal-bar': 'p2' } },
  { id: 'f', too: 'Öökaitse', hambad: '' },
  { id: 'g', too: 'Mudel', hambad: '', designed_by: null },
  { id: 'h', too: 'Laminaat', hambad: '12,11,21,22' },
  { id: 'i', too: 'Something renamed', hambad: '46' },
]

describe('old items, field for field', () => {
  it('every stored field keeps its value; only restoration (and implant-bridge pontics) is added', () => {
    for (const old of OLD_ITEMS) {
      const read = caseItemOf(old, TYPES)
      for (const [k, v] of Object.entries(old)) expect((read as unknown as Record<string, unknown>)[k], `${old.id}.${k}`).toEqual(v)
      const added = Object.keys(read).filter(k => !(k in old))
      expect(added.every(k => k === 'restoration' || k === 'pontics'), `${old.id}: ${added}`).toBe(true)
    }
  })

  it('the restoration each old item reads as', () => {
    expect(OLD_ITEMS.map(i => restorationFor(i, TYPES))).toEqual([
      'crown', 'crown', 'bridge', 'implant_bridge', 'bar', 'night_guard', 'other', 'veneer', 'other',
    ])
  })

  it('an implant bridge\'s pontics are its teeth not on implants, as before 2.3.2', () => {
    expect(caseItemOf(OLD_ITEMS[3], TYPES).pontics).toBe('15')
    expect(caseItemOf(OLD_ITEMS[2], TYPES).pontics).toBeUndefined()
  })

  it('reading twice changes nothing more (idempotent)', () => {
    for (const old of OLD_ITEMS) {
      const once = caseItemOf(old, TYPES)
      expect(caseItemOf(once, TYPES)).toEqual(once)
    }
  })

  it('a stored restoration is never overwritten', () => {
    expect(caseItemOf({ id: 'x', too: 'Kroon', hambad: '11', restoration: 'temporary' }, TYPES).restoration).toBe('temporary')
  })
})

describe('whole jobs', () => {
  it('a job with only the legacy columns is one item, as the app has always read it', () => {
    const c = caseOfJob({ work_items: [], too: 'Kroon', hambad: '11,21' }, TYPES)
    expect(c.items).toEqual([{ id: 'legacy', too: 'Kroon', hambad: '11,21', restoration: 'crown' }])
    expect(c.missing).toEqual([])
  })

  it('a job with nothing is an empty case; work items win over the legacy columns', () => {
    expect(caseOfJob({ work_items: null, too: null, hambad: null }, TYPES).items).toEqual([])
    expect(caseOfJob({ work_items: [OLD_ITEMS[0]], too: 'Sild', hambad: '99' }, TYPES).items.map(i => i.id)).toEqual(['a'])
  })

  it('missing teeth come from case_meta and go back to it; nothing to say is null', () => {
    const c = caseOfJob({ work_items: OLD_ITEMS.slice(0, 1), case_meta: { missing: [25, 'x', 26] } }, TYPES)
    expect(c.missing).toEqual([25, 26])
    expect(caseMetaOf(c)).toEqual({ missing: [25, 26] })
    expect(caseMetaOf({ items: [], missing: [] })).toBeNull()
  })
})
