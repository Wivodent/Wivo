/**
 * The case editor's questions about a shared framework (docs/PLAN-FRAMEWORK.md
 * §5, §12), pure: which question each change asks, and what each answer does.
 */
import { describe, it, expect } from 'vitest'
import { applyRestoration, barIds, barOf, EMPTY_CASE, removeItem, makeBar, setBarItems, type CaseItem, type CaseState } from '@shared/case'
import type { WorkType } from '@shared/pricing/workTypes'
import {
  askForAddBar, askForOption, applyExisting, applySame, applyWhich, defaultBarType, editBarAsk, existingAsk, lastItemAsk, type BarAsk,
} from './frameworkAsk'

const TYPES = [
  { nimi: 'Kroon', hex: '#1' },
  { nimi: 'Titanium bar', hex: '#2', raam: true, raamValik: 'metal-bar', hind: 650 },
  { nimi: 'PEEK bar', hex: '#3', raam: true, hind: 300 },
] as WorkType[]

const item = (id: string, hambad: string, extra: Partial<CaseItem> = {}): CaseItem => ({ id, too: 'Kroon', hambad, restoration: 'crown', ...extra })
/** Implant bridge 15–13, crowns 12, 11, crown 24 (upper), crown 36 (lower). */
const BASE: CaseState = {
  items: [
    item('ib', '15,14,13', { restoration: 'implant_bridge', implantaadid: '15,13', pontics: '14', bridge: true }),
    item('cr', '12,11', { valikud: { framework: ['metal-bar'] } }),
    item('c24', '24'),
    item('c36', '36'),
  ],
  missing: [],
}
const withBar = (ids: string[], s = BASE) => {
  const r = makeBar(s, 'Titanium bar', ids, { option: 'metal-bar' })
  return { s: r.state, barId: r.made! }
}

describe('an item picks an option (§5.1)', () => {
  it('an option no framework type stands for: no question, stored as today', () => {
    expect(askForOption(BASE, BASE.items[2], 'gingiva', TYPES)).toBeNull()
  })

  it('no bar yet: "Which items are on this bar?" with the item ticked and the option\'s type', () => {
    expect(askForOption(BASE, BASE.items[2], 'metal-bar', TYPES)).toEqual({ kind: 'which', barId: null, typeName: 'Titanium bar', ticked: ['c24'] })
  })

  it('a bar on its jaw: "Same bar as …?" (whatever the bar\'s type); never on the other jaw', () => {
    const { s, barId } = withBar(['ib'])
    expect(askForOption(s, s.items.find(i => i.id === 'c24')!, 'metal-bar', TYPES)).toEqual({ kind: 'same', itemIds: ['c24'], barId, typeName: 'Titanium bar' })
    expect(askForOption(s, s.items.find(i => i.id === 'c36')!, 'metal-bar', TYPES)).toMatchObject({ kind: 'which', barId: null, ticked: ['c36'] })
  })

  it('an item already on a bar: Edit bar of that bar (never a second bar on it)', () => {
    const { s, barId } = withBar(['ib', 'cr'])
    expect(askForOption(s, s.items.find(i => i.id === 'cr')!, 'metal-bar', TYPES)).toEqual({ kind: 'which', barId, typeName: 'Titanium bar', ticked: ['ib', 'cr'] })
  })
})

describe('Add bar', () => {
  it('the items on the selected teeth ticked, the clinic\'s first framework type', () => {
    expect(askForAddBar(BASE, ['ib', 'cr'], TYPES)).toEqual({ kind: 'which', barId: null, typeName: 'Titanium bar', ticked: ['ib', 'cr'] })
    expect(askForAddBar(BASE, [], TYPES)).toEqual({ kind: 'which', barId: null, typeName: 'Titanium bar', ticked: [] })
    expect(askForAddBar(BASE, [], [])).toMatchObject({ typeName: null })
    expect(defaultBarType(TYPES, 'nothing')).toBe('Titanium bar')
  })

  it('a bar on their jaw: "Same bar as …?" first', () => {
    const { s, barId } = withBar(['ib'])
    expect(askForAddBar(s, ['c24'], TYPES)).toEqual({ kind: 'same', itemIds: ['c24'], barId, typeName: 'Titanium bar' })
  })
})

describe('the answers', () => {
  it('Save on a new bar: one bar item after its items; its type\'s option taken off them', () => {
    const ask: Extract<BarAsk, { kind: 'which' }> = { kind: 'which', barId: null, typeName: 'Titanium bar', ticked: [] }
    const r = applyWhich(BASE, ask, { typeName: 'Titanium bar', ids: ['ib', 'cr'] }, TYPES)
    const bar = r.state.items.find(i => i.id === r.barId)!
    expect(r.state.items.map(i => i.id)).toEqual(['ib', 'cr', r.barId, 'c24', 'c36'])
    expect(bar).toMatchObject({ too: 'Titanium bar', hambad: '15,14,13,12,11', framework: { on: ['ib', 'cr'] } })
    expect(r.state.items.find(i => i.id === 'cr')!.valikud).toBeUndefined()
  })

  it('Edit bar: tick and untick, its type changed; Remove bar removes it and keeps its items', () => {
    const { s, barId } = withBar(['ib'])
    const ask = editBarAsk(s, barId) as Extract<BarAsk, { kind: 'which' }>
    expect(ask).toEqual({ kind: 'which', barId, typeName: 'Titanium bar', ticked: ['ib'] })
    const r = applyWhich(s, ask, { typeName: 'PEEK bar', ids: ['cr'] }, TYPES)
    expect(r.state.items.find(i => i.id === barId)).toMatchObject({ too: 'PEEK bar', hambad: '12,11', framework: { on: ['cr'] } })
    const removed = applyWhich(s, ask, 'remove', TYPES)
    expect(removed.barId).toBeNull()
    expect(removed.state.items.map(i => i.id)).toEqual(['ib', 'cr', 'c24', 'c36'])
  })

  it('"Same bar": the items join it; "A new bar": the dialog with them ticked', () => {
    const { s, barId } = withBar(['ib'])
    const ask: Extract<BarAsk, { kind: 'same' }> = { kind: 'same', itemIds: ['cr'], barId, typeName: 'Titanium bar' }
    const same = applySame(s, ask, 'same', TYPES)
    expect('state' in same && barIds(same.state.items.find(i => i.id === barId)!)).toEqual(['ib', 'cr'])
    expect(applySame(s, ask, 'new', TYPES)).toEqual({ ask: { kind: 'which', barId: null, typeName: 'Titanium bar', ticked: ['cr'] } })
  })

  it('"Is this on the existing bar?": yes joins it; no changes nothing', () => {
    const { s, barId } = withBar(['ib'])
    const ask: Extract<BarAsk, { kind: 'existing' }> = { kind: 'existing', itemIds: ['cr'], barId }
    expect(barOf(applyExisting(s, ask, true, TYPES), 'cr')?.id).toBe(barId)
    expect(applyExisting(s, ask, false, TYPES)).toBe(s)
  })
})

describe('the questions a change asks', () => {
  it('a crown 13 added to a case with a bar 15–11 asks "Is this on the existing bar?"', () => {
    const start: CaseState = { items: [item('a', '15,14'), item('b', '12,11')], missing: [] }
    const { s, barId } = withBar(['a', 'b'], start)
    const r = applyRestoration(s, [13], { restoration: 'crown', too: 'Kroon' })
    expect(existingAsk(r.state, r.made)).toEqual({ kind: 'existing', itemIds: r.made, barId })
    // Far from it (two teeth and more), on the other jaw, or a bar just made: not asked.
    expect(existingAsk(s, applyRestoration(s, [23], { restoration: 'crown', too: 'Kroon' }).made)).toBeNull()
    const far = applyRestoration(s, [23], { restoration: 'crown', too: 'Kroon' })
    expect(existingAsk(far.state, far.made)).toBeNull()
    const lower = applyRestoration(s, [43], { restoration: 'crown', too: 'Kroon' })
    expect(existingAsk(lower.state, lower.made)).toBeNull()
    expect(existingAsk(s, [barId])).toBeNull()
    expect(existingAsk(EMPTY_CASE, [])).toBeNull()
  })

  it('the last item unticked asks "Remove the bar too?"; one of two does not', () => {
    const { s, barId } = withBar(['ib', 'cr'])
    expect(lastItemAsk(s, setBarItems(s, barId, ['ib']))).toBeNull()
    expect(lastItemAsk(s, setBarItems(s, barId, []))).toEqual({ kind: 'lastItem', barId })
  })

  it('the last item deleted asks too; a bar already on no item does not ask again', () => {
    const { s, barId } = withBar(['cr'])
    const gone = removeItem(s, 'cr')
    expect(lastItemAsk(s, gone)).toEqual({ kind: 'lastItem', barId })
    expect(lastItemAsk(gone, removeItem(gone, 'c24'))).toBeNull()
  })
})
