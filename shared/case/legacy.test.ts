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
import { caseOfJob, caseItemOf, restorationFor, caseMetaOf, caseForEdit } from './legacy'
import { ownWhereDifferent } from './ops'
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

  it('a stored bar (docs/PLAN-FRAMEWORK.md §4.2) comes back key for key; only its restoration is set from `framework`', () => {
    const bar: CaseItem = {
      id: 'bar', too: 'Titanium bar', hambad: '15,14,13,12,11', framework: { on: ['a', 'b'] },
      materjal: 'Ti Grade 5', materialId: 'ti-grade-5', method: 'milled', masina: 'DWX-52', designed_by: null, note: 'passive fit',
    }
    const read = caseItemOf(bar, TYPES)
    expect(read).toEqual({ ...bar, restoration: 'framework' })
    // An older build that rewrote its restoration from the type's words ("bar"): the new build reads a bar again.
    expect(caseItemOf({ ...bar, restoration: 'bar' }, TYPES)).toEqual({ ...bar, restoration: 'framework' })
    expect(caseItemOf(read, TYPES)).toEqual(read)
    // An older build's view of it: an item of its work type, `framework` kept (a JSON round trip, as the database).
    expect(JSON.parse(JSON.stringify(read))).toEqual(read)
    const job = caseOfJob({ work_items: [OLD_ITEMS[0], bar] }, TYPES)
    expect(job.items[1].framework).toEqual({ on: ['a', 'b'] })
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

describe('a job opened in Edit job (caseForEdit, 2026-12-02)', () => {
  it("every stored field is kept; an item without a material, machine or shade shows the job's", () => {
    const c = caseForEdit({ work_items: OLD_ITEMS, materjal: 'Zirconia', masina: 'Pro2', varv: 'A3' }, TYPES)
    OLD_ITEMS.forEach((stored, n) => {
      for (const [k, v] of Object.entries(stored)) expect(c.items[n][k as keyof CaseItem], `${stored.id}.${k}`).toEqual(v)
    })
    // Its own material stays its own; the others show the job's.
    expect(c.items.map(i => i.materjal)).toEqual(['Zirconia', 'Crown HT A2', 'Zirconia', 'Zirconia', 'Zirconia', 'Zirconia', 'Zirconia', 'Zirconia', 'Zirconia'])
    expect(c.items[1].masina).toBe('Ceramill')
    // The job's shade on every item that takes one (takesFinish): not on the bar or the night guard.
    expect(c.items.map(i => i.shade?.base ?? null)).toEqual(['A3', 'A3', 'A3', 'A3', null, null, 'A3', 'A3', 'A3'])
  })

  it("a shade an item already has wins: the job's is not spread over the others", () => {
    const c = caseForEdit({ work_items: [{ id: 'a', too: 'Kroon', hambad: '11', shade: { base: 'B1' } }, { id: 'b', too: 'Kroon', hambad: '21' }], varv: 'A3' }, TYPES)
    expect(c.items.map(i => i.shade?.base ?? null)).toEqual(['B1', null])
  })

  it('a job with only the old columns: one item, with its material and shade', () => {
    const c = caseForEdit({ too: 'Sild', hambad: '24,25,26', materjal: 'Zirconia', varv: 'A2' }, TYPES)
    expect(c.items).toEqual([{ id: 'legacy', too: 'Sild', hambad: '24,25,26', restoration: 'bridge', materjal: 'Zirconia', shade: { base: 'A2' } }])
  })

  it('items that disagree keep their own value; items that agree keep sharing', () => {
    const c = ownWhereDifferent({ missing: [], items: [
      { id: 'a', too: 'Kroon', hambad: '11', restoration: 'crown', materjal: 'e.max', shade: { base: 'A2' } },
      { id: 'b', too: 'Kroon', hambad: '21', restoration: 'crown', materjal: 'Zirconia', shade: { base: 'A2' } },
      { id: 'c', too: 'Öökaitse', hambad: '16', restoration: 'night_guard', materjal: 'PETG' },
    ] })
    expect(c.items.map(i => i.own)).toEqual([['material'], ['material'], undefined])
    const same = { missing: [], items: [
      { id: 'a', too: 'Kroon', hambad: '11', restoration: 'crown' as const, materjal: 'e.max', masina: '' },
      { id: 'b', too: 'Kroon', hambad: '21', restoration: 'crown' as const, materjal: 'e.max' },
    ] }
    expect(ownWhereDifferent(same)).toBe(same)
  })
})
