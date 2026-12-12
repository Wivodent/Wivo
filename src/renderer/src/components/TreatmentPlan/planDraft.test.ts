/**
 * The builder's draft (docs/PLAN-TREATMENT-PLAN.md 8.2): an item has exactly
 * what the doctor tapped and chose, no default material or shade; the
 * material brings its price, maker and days; the options keep the doctor's
 * order; the rows round-trip.
 */
import { describe, it, expect } from 'vitest'
import { emptyPublicService, type PublicService } from '@shared/portal/publicService'
import { optionTotals, PLAN_SETTINGS_DEFAULTS } from '@shared/plan'
import {
  addTeeth, copyOption, draftFromRows, itemsWithoutTeeth, newItem, newOption, newPlan, planLayerOf, relabel, rowsOfDraft,
  setRecommended, toggleTooth, withMaterial, type ItemRow, type OptionRow, type PlanRow,
} from './planDraft'

const svc = (id: string, more: Partial<PublicService>): PublicService => ({ ...emptyPublicService(id, 1), nimi: id, ...more })
const EMAX = svc('emax', {
  nimi: 'e.max crown',
  raviplaan: { pakutav: true, kind: 'tooth', marks: 'restoration', restoration: 'crown', workType: 'Kroon', nimed: { lv: 'e.max kronis' }, materjalid: [
    { key: 'emax', nimi: 'e.max layered', nimed: { et: 'e.max kihiline' }, hind: 420, teeb: 'partner', partnerOrg: 'org-dentiks', laboriPaevad: 5, lisaPaevad: 4, toon: true },
    { key: 'zr', nimi: 'Zirconia', hind: 320, teeb: 'in_house', laboriPaevad: 5, lisaPaevad: 0, toon: false },
  ] },
})
const EXTRACTION = svc('extraction', { raviplaan: { pakutav: true, kind: 'tooth', marks: 'extraction', hind: 90, materjalid: [] } })
const DENTURE = svc('denture', { raviplaan: { pakutav: true, kind: 'arch', marks: 'none', hind: 900, materjalid: [] } })
const WHITENING = svc('whitening', { raviplaan: { pakutav: true, kind: 'mouth', marks: 'none', hind: 300, materjalid: [] } })
const S = [EMAX, EXTRACTION, DENTURE, WHITENING]

describe('an item', () => {
  it('starts with the teeth tapped, the list price, and no material and no shade', () => {
    const i = newItem(EMAX, [22, 21], null, 0)
    expect(i).toMatchObject({ teeth: [21, 22], qty: 2, material_key: null, shade: null, shade_later: false, price_override: null })
    expect(i.names).toEqual({ nimi: 'e.max crown', lv: 'e.max kronis' })
    // No material and no plan price: no price is guessed.
    expect(i.unit_price).toBe(0)
  })

  it('a material brings its price, who makes it and its days; another drops the shade it does not ask', () => {
    let i = withMaterial({ ...newItem(EMAX, [21, 22], null, 0), shade: 'A2' }, EMAX, 'emax')
    expect(i).toMatchObject({ unit_price: 420, made_by: 'partner', partner_org: 'org-dentiks', lab_days: 5, extra_days: 4, shade: 'A2' })
    expect(i.material_names).toEqual({ nimi: 'e.max layered', et: 'e.max kihiline' })
    expect(i.case_item).toMatchObject({ restoration: 'crown', too: 'Kroon', hambad: '21,22', materjal: 'e.max layered', shade: { base: 'A2' } })
    i = withMaterial(i, EMAX, 'zr')
    expect(i).toMatchObject({ unit_price: 320, made_by: 'in_house', partner_org: null, extra_days: 0, shade: null })
  })

  it('tapping teeth adds and removes them; a sweep adds; a jaw treatment takes jaws; a mouth one takes nothing', () => {
    let i = newItem(EXTRACTION, [47], null, 0)
    i = toggleTooth(i, EXTRACTION, 46)
    expect([i.teeth, i.qty, i.unit_price]).toEqual([[46, 47], 2, 90])
    i = toggleTooth(i, EXTRACTION, 47)
    expect(i.teeth).toEqual([46])
    expect(addTeeth(i, EXTRACTION, [36, 37]).teeth).toEqual([36, 37, 46])
    let d = newItem(DENTURE, [], 'upper', 0)
    d = toggleTooth(d, DENTURE, 41)
    expect([d.arch, d.qty]).toEqual(['both', 2])
    expect(toggleTooth(newItem(WHITENING, [], null, 0), WHITENING, 11).teeth).toEqual([])
  })
})

describe('options', () => {
  it('a new plan has option A with the clinic\'s starting discount; a copy has new ids and no recommendation', () => {
    const p = newPlan('patient-1', 'doc-1', { ...PLAN_SETTINGS_DEFAULTS, planDiscountPct: 5 })
    expect(p.options.map(o => [o.label, o.discount_pct, o.doctor_recommends])).toEqual([['A', 5, false]])
    const a = { ...p.options[0], doctor_recommends: true, items: [newItem(EMAX, [21], null, 0)] }
    const b = copyOption(a, 'B', 1)
    expect(b.id).not.toBe(a.id)
    expect(b.items[0].id).not.toBe(a.items[0].id)
    expect(b.doctor_recommends).toBe(false)
    expect(newOption('A', { planDiscountPct: 0, planDiscountMaxPct: 10 }, 0).discount_pct).toBeNull()
  })
  it('a new plan is in the patient\'s language when it is a plan language; else the clinic\'s (by the database)', () => {
    expect(newPlan('patient-1', null, PLAN_SETTINGS_DEFAULTS, 'lv').language).toBe('lv')
    expect(newPlan('patient-1', null, PLAN_SETTINGS_DEFAULTS, 'fi').language).toBeNull()
    expect(newPlan('patient-1', null, PLAN_SETTINGS_DEFAULTS, null).language).toBeNull()
    expect(newPlan('patient-1', null, PLAN_SETTINGS_DEFAULTS).language).toBeNull()
  })

  it('keep the doctor\'s order whatever the prices; relabel after a removal; one recommendation', () => {
    const cheap = { ...newOption('A', PLAN_SETTINGS_DEFAULTS, 0), items: [newItem(EXTRACTION, [47], null, 0)] }
    const dear = { ...newOption('B', PLAN_SETTINGS_DEFAULTS, 1), items: [withMaterial(newItem(EMAX, [21, 22], null, 0), EMAX, 'emax')] }
    const mid = { ...newOption('C', PLAN_SETTINGS_DEFAULTS, 2), items: [newItem(WHITENING, [], null, 0)] }
    const opts = [dear, cheap, mid]
    expect(relabel(opts).map(o => [o.label, optionTotals(o).total])).toEqual([['A', 840], ['B', 90], ['C', 300]])
    expect(relabel([dear, mid]).map(o => o.label)).toEqual(['A', 'B'])
    const rec = setRecommended(opts, cheap.id)
    expect(rec.filter(o => o.doctor_recommends).map(o => o.id)).toEqual([cheap.id])
    expect(setRecommended(rec, null).some(o => o.doctor_recommends)).toBe(false)
  })

  it('an item that still needs teeth is listed before saving', () => {
    const p = newPlan('patient-1', null, PLAN_SETTINGS_DEFAULTS)
    p.options[0].items = [newItem(EMAX, [], null, 0), newItem(WHITENING, [], null, 1)]
    expect(itemsWithoutTeeth(p, S).map(x => x.item.service_id)).toEqual(['emax'])
  })
})

describe('the map layer', () => {
  it('planned teeth in their colour, an extraction as a red cross, nothing for a mouth treatment', () => {
    const o = { ...newOption('A', PLAN_SETTINGS_DEFAULTS, 0), items: [
      withMaterial(newItem(EMAX, [21, 22], null, 0), EMAX, 'zr'), newItem(EXTRACTION, [47], null, 1), newItem(WHITENING, [], null, 2),
    ] }
    const layer = planLayerOf(o, S, 'plan')
    expect(layer.marks.get(21)).toMatchObject({ mark: 'restoration' })
    expect(layer.marks.get(47)).toEqual({ mark: 'extraction', color: '#dc2626' })
    expect([...layer.marks.keys()].sort()).toEqual([21, 22, 47])
    expect(layer.kase.items.map(i => i.hambad)).toEqual(['21,22'])
    expect(layer.kase.missing).toEqual([47])
  })
})

describe('the rows', () => {
  it('round-trip: what Save draft writes reads back as the same draft', () => {
    const p = newPlan('patient-1', 'doc-1', PLAN_SETTINGS_DEFAULTS)
    p.title = ' Front '
    p.language = 'lv'
    p.options[0].items = [{ ...withMaterial(newItem(EMAX, [21, 22], null, 0), EMAX, 'emax'), shade_later: true, lab_note: ' light contact ', price_override: 800 }]
    p.options.push({ ...newOption('B', PLAN_SETTINGS_DEFAULTS, 1), items: [newItem(EXTRACTION, [47], null, 0)] })
    const { plan, options, items } = rowsOfDraft(p, 'org-1')
    expect(plan).toMatchObject({ title: 'Front', language: 'lv', org_id: 'org-1' })
    expect(items[0]).toMatchObject({ shade: null, shade_later: true, lab_note: 'light contact', price_override: 800, partner_org: 'org-dentiks' })
    const back = draftFromRows(
      { ...plan, version: 1, previous_id: null, status: 'draft', prices_valid_until: null, chosen_option_id: null, deposit: null, deposit_invoice_id: null, created_at: '', updated_at: '' } as PlanRow,
      options as OptionRow[], items.map(i => ({ ...i, unit_price: String(i.unit_price), qty: String(i.qty) })) as unknown as ItemRow[])
    expect(back.options.map(o => o.label)).toEqual(['A', 'B'])
    expect(back.options.map(o => optionTotals(o).total)).toEqual([800, 90])
    expect(back.options[0].items[0]).toMatchObject({ teeth: [21, 22], material_key: 'emax', lab_note: 'light contact' })
  })
})

describe('C1: a framework (bar) under an item', async () => {
  const { withFramework, barOf, syncBar, toggleTooth: toggle, newItem: make } = await import('./planDraft')
  const { emptyPublicService: empty } = await import('@shared/portal/publicService')
  const { isBarItem, itemTotal } = await import('@shared/plan')
  const bridge = { ...empty('ibridge', 1), nimi: 'Implant bridge',
    raviplaan: { pakutav: true, kind: 'bridge' as const, marks: 'implant' as const, restoration: 'implant_bridge', hind: 500, materjalid: [],
      raamid: [{ key: 'ti', nimi: 'Titanium bar', hind: 900, yhik: 'bar' as const }, { key: 'ti-imp', nimi: 'Bar per implant', hind: 300, yhik: 'implant' as const }] } }
  const parent = make(bridge, [34, 35, 36], null, 0)

  it('the bar is an item of its own after the treatment, priced once per bar, a framework under it', () => {
    const items = withFramework([parent], parent, bridge, 'ti')
    expect(items).toHaveLength(2)
    const bar = barOf(items, parent.id)!
    expect(isBarItem(bar)).toBe(true)
    expect(bar.case_item?.framework?.on).toEqual([parent.id])
    expect(bar.case_item?.id).toBe(bar.id)
    expect(itemTotal(bar)).toBe(900)
    expect(bar.names.nimi).toBe('Titanium bar')
  })

  it('per implant: the implants under it; it follows the teeth; none removes it', () => {
    let items = withFramework([parent], parent, bridge, 'ti-imp')
    expect(itemTotal(barOf(items, parent.id)!)).toBe(900) // three implants (marks: implant)
    const fewer = toggle(parent, bridge, 36)
    items = syncBar(items.map(i => (i.id === parent.id ? fewer : i)), fewer, bridge)
    expect(barOf(items, parent.id)!.teeth).toEqual([34, 35])
    expect(itemTotal(barOf(items, parent.id)!)).toBe(600)
    expect(withFramework(items, fewer, bridge, null)).toHaveLength(1)
  })
})
