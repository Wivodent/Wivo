/**
 * The settings store keeps ONE materials list (2.4.3): an add in Settings ->
 * Materials is in Add Job's list and in Case setup, an add from Add Job or
 * Case setup is on Settings -> Materials (the `materials` column older builds,
 * the prices and stock read), and what is sent to the clinic writes the
 * catalog and both columns together, with `listed`. A rename takes its price
 * along. An older build's change arriving from the clinic is read into the
 * one list.
 */
import { describe, it, expect, beforeAll } from 'vitest'
import { materialLabel, type CaseCatalog } from '@shared/case'

// The store's host: a localStorage and the one line of the document it touches.
const mem = new Map<string, string>()
;(globalThis as Record<string, unknown>).localStorage = {
  getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => { mem.set(k, v) }, removeItem: (k: string) => { mem.delete(k) },
}
;(globalThis as Record<string, unknown>).document = { documentElement: { dataset: {}, style: { setProperty() {} } } }

type Store = typeof import('./useSettings')
let S: Store
const sent: Record<string, unknown>[] = []
const snap = () => JSON.parse(mem.get('wivo_settings_v2') ?? '{}') as { materjalid: string[]; masinad: string[]; materialPrices: Record<string, unknown>; caseCatalog?: CaseCatalog }
const settingsNow = () => { const s = snap(); return { caseCatalog: s.caseCatalog, materjalid: s.materjalid, masinad: s.masinad } }

beforeAll(async () => {
  S = await import('./useSettings')
  S.setClinicPusher(patch => { sent.push(patch as Record<string, unknown>) })
  // The clinic as an older build left it: Settings -> Materials and Machines only, one price.
  S.applyClinicRow({ materials: ['Zirkoon', 'Emax'], machines: ['Pro2'], material_prices: { Zirkoon: { base: 40 } } as never, pricing: {} as never })
})

describe('one materials list in the store', () => {
  it('Settings -> Materials\' add is in Add Job\'s list and Case setup\'s', () => {
    S.addToCaseList('materials', 'Lava')
    expect(snap().materjalid).toEqual(['Zirkoon', 'Emax', 'Lava'])
    const editor = S.editorCatalogOf(settingsNow() as never)
    expect(editor.materials.filter(m => !m.archived).map(materialLabel)).toEqual(['Zirkoon', 'Emax', 'Lava'])
    expect(S.caseListsOf(settingsNow() as never).materials.map(materialLabel)).toEqual(['Zirkoon', 'Emax', 'Lava'])
  })

  it('an add in Case setup (or "Add to your list?" in Add Job) is on Settings -> Materials; the clinic gets the catalog and both columns together', () => {
    sent.length = 0
    const lists = S.caseListsOf(settingsNow() as never)
    const out = S.addToCaseList('materials', 'Zolid Gen-X')!
    expect(out.id).toBe('clinic:Zolid Gen-X')
    expect(snap().materjalid).toEqual(['Zirkoon', 'Emax', 'Lava', 'Zolid Gen-X'])
    const patch = sent.at(-1)! as { materials: string[]; machines: string[]; pricing: { caseCatalog: CaseCatalog } }
    expect(Object.keys(patch).sort()).toEqual(['machines', 'materials', 'pricing'])
    expect(patch.materials).toEqual(snap().materjalid)
    expect(patch.pricing.caseCatalog.listed).toEqual({ materials: patch.materials, machines: ['Pro2'] })
    expect(patch.pricing.caseCatalog.materials.map(m => m.id)).toEqual([...lists.materials.map(m => m.id), 'clinic:Zolid Gen-X'])
  })

  it('hiding one takes it off Settings -> Materials and Add Job, never out of the list', () => {
    const lists = S.caseListsOf(settingsNow() as never)
    S.saveCaseLists({ ...lists, materials: lists.materials.map(m => (m.product === 'Emax' ? { ...m, archived: true } : m)) })
    expect(snap().materjalid).toEqual(['Zirkoon', 'Lava', 'Zolid Gen-X'])
    expect(S.caseListsOf(settingsNow() as never).materials.find(m => m.product === 'Emax')?.archived).toBe(true)
  })

  it('a rename in Case setup takes the price along (the price rows are by name)', () => {
    sent.length = 0
    const lists = S.caseListsOf(settingsNow() as never)
    S.saveCaseLists({ ...lists, materials: lists.materials.map(m => (m.product === 'Zirkoon' ? { ...m, product: 'Zirkoon HT' } : m)) })
    expect(snap().materjalid[0]).toBe('Zirkoon HT')
    expect(snap().materialPrices['Zirkoon HT']).toEqual({ base: 40 })
    expect(snap().materialPrices.Zirkoon).toBeUndefined()
    expect(Object.keys(sent.at(-1)!)).toContain('material_prices')
  })

  it('an older build adding a name in Settings -> Materials (the column only): in the one list, shown', () => {
    const s = snap()
    S.applyClinicRow({ materials: [...s.materjalid, 'Cercon'], pricing: { caseCatalog: s.caseCatalog } as never })
    expect(S.caseListsOf(settingsNow() as never).materials.filter(m => !m.archived).map(materialLabel))
      .toEqual(['Zirkoon HT', 'Lava', 'Zolid Gen-X', 'Cercon'])
  })
})
