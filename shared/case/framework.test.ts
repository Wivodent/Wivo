/**
 * A shared framework (bar) across items, pure (docs/PLAN-FRAMEWORK.md §4.4,
 * §12): make, tick, untick, remove, settle, the problems a stored case can
 * have, the refusals, two bars, a single-item bar, and the two questions.
 */
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import {
  EMPTY_CASE, applyRestoration, resetTeeth, removeItemsAt, removeItem, ownerOf, caseProblems, teethOf, takesFinish,
  makeBar, setBarItems, removeBar, settleFrameworks, frameworkProblems, askExistingBar, sameBarOffer, canBeOnBar,
  barOf, membersOf, spanOf, isFramework, withoutOption, shrinkItem, copyItemSettings, canCopySettings,
  takesNoTooth, UNDER, OVERLAY, CATEGORY_OF,
  restorationOfType, workTypesForKind, workTypeFor, restorationFor,
  type CaseItem, type CaseState,
} from './index'
import { frameworkTypes, frameworkTypeFor, type WorkType } from '../pricing/workTypes'

const item = (id: string, hambad: string, restoration: CaseItem['restoration'] = 'crown', extra: Partial<CaseItem> = {}): CaseItem =>
  ({ id, too: 'T', hambad, restoration, ...extra })

/** Implant bridge 15–13, crowns 12, 11 (the plan's example), crown 24 on the same jaw, crown 36 on the other. */
const BASE: CaseState = {
  items: [
    item('ib', '15,14,13', 'implant_bridge', { implantaadid: '15,13', pontics: '14', bridge: true, valikud: { framework: ['metal-bar'] }, valikuTegijad: { 'metal-bar': 'p1' } }),
    item('cr', '12,11', 'crown', { valikud: { framework: ['metal-bar'], extras: ['gingiva'] } }),
    item('c24', '24'),
    item('c36', '36'),
  ],
  missing: [],
}

const made = (s: CaseState, ids: string[], spec = {}) => {
  const r = makeBar(s, 'Titanium bar', ids, { option: 'metal-bar', ...spec })
  return { s: r.state, bar: r.state.items.find(i => i.id === r.made)! }
}

describe('makeBar', () => {
  it('a bar item after the last of its items, on them, its teeth their union', () => {
    const { s, bar } = made(BASE, ['cr', 'ib'], { materjal: 'Ti Grade 5', method: 'milled' })
    expect(s.items.map(i => i.id)).toEqual(['ib', 'cr', bar.id, 'c24', 'c36'])
    expect(bar).toMatchObject({ too: 'Titanium bar', hambad: '15,14,13,12,11', restoration: 'framework', materjal: 'Ti Grade 5', method: 'milled' })
    // In the case's order, whatever order they were ticked in.
    expect(bar.framework).toEqual({ on: ['ib', 'cr'] })
    expect(isFramework(bar)).toBe(true)
  })

  it('the bar\'s option is taken off its items (every group, and who makes it); nothing else changes', () => {
    const { s } = made(BASE, ['ib', 'cr'])
    const ib = s.items.find(i => i.id === 'ib')!
    const cr = s.items.find(i => i.id === 'cr')!
    expect(ib.valikud).toBeUndefined()
    expect(ib.valikuTegijad).toBeUndefined()
    expect(cr.valikud).toEqual({ extras: ['gingiva'] })
    expect({ ...ib, valikud: undefined, valikuTegijad: undefined }).toEqual({ ...BASE.items[0], valikud: undefined, valikuTegijad: undefined })
    // No option given: the items keep theirs.
    const r = makeBar(BASE, 'Titanium bar', ['ib'])
    expect(r.state.items[0].valikud).toEqual({ framework: ['metal-bar'] })
  })

  it('an item on the other jaw, an overlay, a bar or an item on both jaws is left out', () => {
    let s: CaseState = { ...BASE, items: [...BASE.items, item('ng', '17,16,15,14,13,12,11,21,22,23,24,25,26,27', 'night_guard'), item('both', '16,46')] }
    const r = makeBar(s, 'Bar', ['ib', 'c36', 'ng', 'both'])
    s = r.state
    expect(s.items.find(i => i.id === r.made)!.framework).toEqual({ on: ['ib'] })
    // Nothing can be on it: no bar.
    expect(makeBar(BASE, 'Bar', ['nope']).made).toBeNull()
    expect(makeBar(BASE, 'Bar', []).state).toBe(BASE)
  })

  it('a single-item bar is a bar', () => {
    const { bar } = made(BASE, ['c24'])
    expect(bar.framework).toEqual({ on: ['c24'] })
    expect(bar.hambad).toBe('24')
  })
})

describe('setBarItems (Edit bar: tick, untick)', () => {
  it('tick: the item joins, the teeth widen, the new item loses the option', () => {
    const { s, bar } = made(BASE, ['ib'])
    const next = setBarItems(s, bar.id, ['ib', 'cr'], 'metal-bar')
    const b = next.items.find(i => i.id === bar.id)!
    expect(b.framework).toEqual({ on: ['ib', 'cr'] })
    expect(b.hambad).toBe('15,14,13,12,11')
    expect(next.items.find(i => i.id === 'cr')!.valikud).toEqual({ extras: ['gingiva'] })
  })

  it('one item taken off: the span follows; the item keeps everything else and does not get the option back', () => {
    const { s, bar } = made(BASE, ['ib', 'cr'])
    const next = setBarItems(s, bar.id, ['ib'], 'metal-bar')
    const b = next.items.find(i => i.id === bar.id)!
    expect(b.framework).toEqual({ on: ['ib'] })
    expect(b.hambad).toBe('15,14,13')
    expect(next.items.find(i => i.id === 'cr')).toEqual(s.items.find(i => i.id === 'cr'))
    expect(barOf(next, 'cr')).toBeNull()
  })

  it('the last item taken off: the bar stays on no item with its stored teeth (the editor asks)', () => {
    const { s, bar } = made(BASE, ['ib', 'cr'])
    const next = setBarItems(s, bar.id, [])
    const b = next.items.find(i => i.id === bar.id)!
    expect(b.framework).toEqual({ on: [] })
    expect(b.hambad).toBe('15,14,13,12,11')
    expect(frameworkProblems(next)).toEqual([{ code: 'no_items', barId: bar.id }])
  })

  it('an item moved from another bar leaves it', () => {
    let { s, bar: left } = made(BASE, ['ib'])
    const r = makeBar(s, 'Bar 2', ['cr'])
    s = r.state
    s = setBarItems(s, left.id, ['ib', 'cr'])
    expect(s.items.find(i => i.id === left.id)!.framework).toEqual({ on: ['ib', 'cr'] })
    expect(s.items.find(i => i.id === r.made)!.framework).toEqual({ on: [] })
    expect(frameworkProblems(s).map(p => p.code)).toEqual(['no_items'])
  })

  it('an unknown bar id changes nothing', () => {
    expect(setBarItems(BASE, 'nope', ['ib'])).toBe(BASE)
  })
})

describe('removeBar', () => {
  it('the bar goes; its items stay as they are', () => {
    const { s, bar } = made(BASE, ['ib', 'cr'])
    const next = removeBar(s, bar.id)
    expect(next.items.map(i => i.id)).toEqual(['ib', 'cr', 'c24', 'c36'])
    expect(next.items).toEqual(s.items.filter(i => i.id !== bar.id))
    // Not a bar: nothing.
    expect(removeBar(s, 'ib')).toBe(s)
  })
})

describe('settleFrameworks', () => {
  it('nothing to settle: the same state (no bar, or a bar already right)', () => {
    expect(settleFrameworks(BASE)).toBe(BASE)
    const { s } = made(BASE, ['ib', 'cr'])
    expect(settleFrameworks(s)).toBe(s)
  })

  it('an item deleted: its id leaves `on`, the span follows', () => {
    const { s, bar } = made(BASE, ['ib', 'cr'])
    const next = settleFrameworks(removeItem(s, 'cr'))
    expect(next.items.find(i => i.id === bar.id)).toMatchObject({ framework: { on: ['ib'] }, hambad: '15,14,13' })
  })

  it('an item\'s teeth change: the bar widens and shrinks with it', () => {
    const { s, bar } = made(BASE, ['ib', 'cr'])
    // A crown applied on 21 joins nothing; the crown item is widened by hand.
    const wider = settleFrameworks({ ...s, items: s.items.map(i => (i.id === 'cr' ? { ...i, hambad: '12,11,21' } : i)) })
    expect(wider.items.find(i => i.id === bar.id)!.hambad).toBe('15,14,13,12,11,21')
    const narrower = settleFrameworks(shrinkItem(s, 'cr', [11]))
    expect(narrower.items.find(i => i.id === bar.id)!.hambad).toBe('15,14,13,12')
  })

  it('the last item deleted: the bar is kept with its stored teeth and named', () => {
    const { s, bar } = made(BASE, ['cr'])
    const next = settleFrameworks(removeItem(s, 'cr'))
    expect(next.items.find(i => i.id === bar.id)).toMatchObject({ framework: { on: [] }, hambad: '12,11' })
    expect(frameworkProblems(next)).toEqual([{ code: 'no_items', barId: bar.id }])
  })

  it('an item on two bars stays only on the first; the case\'s order; restoration back to framework', () => {
    const s: CaseState = {
      items: [
        item('a', '13'), item('b', '12'),
        item('bar1', '13,12', 'bar', { framework: { on: ['b', 'a', 'a'] } }),
        item('bar2', '12', 'other', { framework: { on: ['b', 'bar1', 'gone'] } }),
      ],
      missing: [],
    }
    const next = settleFrameworks(s)
    expect(next.items[2]).toMatchObject({ framework: { on: ['a', 'b'] }, hambad: '13,12', restoration: 'framework' })
    expect(next.items[3]).toMatchObject({ framework: { on: [] }, hambad: '12', restoration: 'framework' })
    expect(settleFrameworks(next)).toBe(next)
  })

  it('the same teeth in another order are kept as stored', () => {
    const s: CaseState = { items: [item('a', '11,12'), item('bar', '11,12', 'framework', { framework: { on: ['a'] } })], missing: [] }
    expect(settleFrameworks(s)).toBe(s)
  })

  it('a stored `on` that is not a list is read as none', () => {
    const s: CaseState = { items: [item('a', '11'), item('bar', '11', 'framework', { framework: { on: 'a' as unknown as string[] } })], missing: [] }
    expect(settleFrameworks(s).items[1].framework).toEqual({ on: [] })
    expect(frameworkProblems(s)).toEqual([{ code: 'no_items', barId: 'bar' }])
  })
})

describe('frameworkProblems (a stored case an older build changed, §9.3)', () => {
  it('a right case has none', () => {
    expect(frameworkProblems(made(BASE, ['ib', 'cr']).s)).toEqual([])
    expect(frameworkProblems(BASE)).toEqual([])
  })

  it('a stale span, an id that is no item, an item on two bars, a bar across both jaws', () => {
    const s: CaseState = {
      items: [
        item('a', '13,12'), item('b', '11'), item('c', '36'),
        item('bar1', '13,12', 'framework', { framework: { on: ['a', 'b', 'gone'] } }),
        item('bar2', '11,36', 'framework', { framework: { on: ['b', 'c'] } }),
      ],
      missing: [],
    }
    expect(frameworkProblems(s)).toEqual([
      { code: 'unknown_item', barId: 'bar1', itemId: 'gone' },
      { code: 'span_stale', barId: 'bar1', stored: [13, 12], span: [13, 12, 11] },
      { code: 'item_on_two_bars', barId: 'bar2', itemId: 'b' },
      { code: 'both_jaws', barId: 'bar2' },
    ])
  })
})

describe('canBeOnBar', () => {
  it('the refusals, with their reasons', () => {
    const { s, bar } = made(BASE, ['ib'])
    expect(canBeOnBar(s, s.items.find(i => i.id === 'cr')!, bar)).toBeNull()
    expect(canBeOnBar(s, s.items.find(i => i.id === 'c36')!, bar)).toBe('other_jaw')
    expect(canBeOnBar(s, item('x', '16,46'), bar)).toBe('both_jaws')
    expect(canBeOnBar(s, item('ng', '17,16', 'night_guard'), bar)).toBe('overlay')
    expect(canBeOnBar(s, item('m', '', 'other'))).toBe('no_teeth')
    expect(canBeOnBar(s, bar)).toBe('framework')
    // On another bar.
    const r = makeBar(s, 'Bar 2', ['c24'])
    expect(canBeOnBar(r.state, r.state.items.find(i => i.id === 'c24')!, bar)).toBe('on_other_bar')
    // Without a bar: only the item's own reasons.
    expect(canBeOnBar(s, s.items.find(i => i.id === 'c36')!)).toBeNull()
  })
})

describe('askExistingBar ("Is this on the existing bar (15–11)?")', () => {
  it('a crown 13 added to a case with a bar 15–11 asks; it touches or lies within, one tooth of margin', () => {
    const s0: CaseState = { items: [item('a', '15,14'), item('b', '12,11')], missing: [] }
    const { s, bar } = made(s0, ['a', 'b'])
    const r = applyRestoration(s, [13], { restoration: 'crown', too: 'T' })
    const added = r.state.items.find(i => i.id === r.made[0])!
    expect(askExistingBar(r.state, added)?.id).toBe(bar.id)
    // One tooth away (21 next to 11; 16 next to 15): asked.
    expect(askExistingBar(s, item('n', '21'))?.id).toBe(bar.id)
    expect(askExistingBar(s, item('n', '16'))?.id).toBe(bar.id)
    // Two teeth away: not asked.
    expect(askExistingBar(s, item('n', '22'))).toBeNull()
    // The other jaw, an overlay, an item on the bar already: not asked.
    expect(askExistingBar(s, item('n', '41'))).toBeNull()
    expect(askExistingBar(s, item('n', '13', 'night_guard'))).toBeNull()
    expect(askExistingBar(s, s.items.find(i => i.id === 'a')!)).toBeNull()
    expect(askExistingBar(s0, item('n', '13'))).toBeNull()
  })
})

describe('sameBarOffer ("Same bar as <item>?")', () => {
  it('any bar on the item\'s jaw, whatever its type; never one on the other jaw', () => {
    const { s, bar } = made(BASE, ['ib'])
    expect(sameBarOffer(s, s.items.find(i => i.id === 'c24')!)?.id).toBe(bar.id)
    expect(sameBarOffer(s, s.items.find(i => i.id === 'c36')!)).toBeNull()
    expect(sameBarOffer(BASE, BASE.items[1])).toBeNull()
    // An item on a bar is offered its own: a second bar is never made on it by mistake.
    expect(sameBarOffer(s, s.items.find(i => i.id === 'ib')!)?.id).toBe(bar.id)
  })
})

describe('two bars in one job', () => {
  it('left and right, upper and lower: each its own items and teeth; one item on one bar', () => {
    let s: CaseState = { items: [item('ur', '15,14'), item('ul', '24,25'), item('lo', '36,35')], missing: [] }
    const r1 = makeBar(s, 'Bar', ['ur']); s = r1.state
    const r2 = makeBar(s, 'Bar', ['ul']); s = r2.state
    const r3 = makeBar(s, 'Bar', ['lo']); s = r3.state
    expect([r1.made, r2.made, r3.made].map(id => spanOf(s, s.items.find(i => i.id === id)!))).toEqual([[15, 14], [24, 25], [35, 36]])
    expect(frameworkProblems(s)).toEqual([])
    expect(barOf(s, 'ul')?.id).toBe(r2.made)
    expect(membersOf(s, s.items.find(i => i.id === r3.made)!).map(i => i.id)).toEqual(['lo'])
    // makeBar with an item on another bar moves it there.
    const r4 = makeBar(s, 'Bar', ['ur', 'ul'])
    expect(frameworkProblems(r4.state).map(p => [p.code, p.barId])).toEqual([['no_items', r1.made], ['no_items', r2.made]])
  })
})

describe('the rest of the case leaves a bar alone (ops)', () => {
  const { s, bar } = made(BASE, ['ib', 'cr'])

  it('a bar lies under: never a tooth\'s owner, never "tooth twice"', () => {
    expect(ownerOf(s, 12)?.id).toBe('cr')
    expect(caseProblems(s)).toEqual([])
    expect(takesNoTooth('framework')).toBe(true)
    expect(UNDER.has('framework') && !OVERLAY.has('framework')).toBe(true)
    expect(CATEGORY_OF.framework).toBe('bar')
    expect(takesFinish('framework')).toBe(false)
  })

  it('a crown applied under a bar does not shrink the bar; the item it took from does, and the bar follows on settle', () => {
    const r = applyRestoration(s, [11], { restoration: 'veneer', too: 'V' })
    expect(r.state.items.find(i => i.id === bar.id)!.hambad).toBe('15,14,13,12,11')
    expect(r.state.items.find(i => i.id === 'cr')!.hambad).toBe('12')
    expect(settleFrameworks(r.state).items.find(i => i.id === bar.id)!.hambad).toBe('15,14,13,12')
  })

  it('remove the items on these teeth leaves the bar; reset leaves it for settle', () => {
    const removed = removeItemsAt(s, [12])
    expect(removed.items.map(i => i.id)).toEqual(['ib', bar.id, 'c24', 'c36'])
    const reset = resetTeeth(s, [12, 11])
    expect(reset.items.find(i => i.id === bar.id)!.hambad).toBe('15,14,13,12,11')
    expect(settleFrameworks(reset).items.find(i => i.id === bar.id)).toMatchObject({ hambad: '15,14,13', framework: { on: ['ib'] } })
  })

  it('"Copy from" never crosses between a bar and a crown, and never copies the membership', () => {
    expect(canCopySettings(s.items.find(i => i.id === 'c24')!, bar)).toBe(false)
    const copied = copyItemSettings(s, 'c24', 'cr')
    expect(barOf(copied, 'c24')).toBeNull()
    expect(teethOf(copied.items.find(i => i.id === 'c24')!)).toEqual([24])
  })

  it('withoutOption: the same item when it holds no such option', () => {
    expect(withoutOption(BASE.items[2], 'metal-bar')).toBe(BASE.items[2])
    expect(withoutOption(BASE.items[0], null)).toBe(BASE.items[0])
  })
})

describe('not a medical device', () => {
  it('nothing in framework.ts reads the patient: only the case being entered', () => {
    const src = readFileSync(join(__dirname, 'framework.ts'), 'utf8')
    const imports = [...src.matchAll(/from\s+'([^']+)'/g)].map(m => m[1])
    expect(imports.every(p => p === './ops' || p === './teeth' || p === './types')).toBe(true)
    expect(/patient|history|recorded/i.test(src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, ''))).toBe(false)
  })
})

describe('an empty case', () => {
  it('has no bar and no question', () => {
    expect(settleFrameworks(EMPTY_CASE)).toBe(EMPTY_CASE)
    expect(frameworkProblems(EMPTY_CASE)).toEqual([])
  })
})

describe('framework types (WorkType.raam) in the case', () => {
  const TYPES = [
    { nimi: 'All-on-X', hex: '#1', katalog: 'all-on-4' },
    { nimi: 'Titanium bar', hex: '#2', raam: true, hind: 650 },
    { nimi: 'Old bar', hex: '#3', raam: true, arhiivis: true },
    { nimi: 'Crown', hex: '#4' },
  ] as WorkType[]

  it('a framework type makes bars; it is never offered for an All-on-X bar or anything else', () => {
    expect(restorationOfType(TYPES[1])).toBe('framework')
    expect(workTypesForKind('bar', { mapping: [] }, TYPES)).toEqual(['All-on-X'])
    expect(workTypesForKind('framework', { mapping: [] }, TYPES)).toEqual(['Titanium bar'])
    expect(workTypeFor('bar', {}, { mapping: [] }, TYPES)).toBe('All-on-X')
    expect(frameworkTypes(TYPES).map(t => t.nimi)).toEqual(['Titanium bar'])
  })

  it('frameworkTypeFor: the type that stands for an option, else null', () => {
    const types = [{ nimi: 'A', raam: true, raamValik: 'metal-bar' }, { nimi: 'B', raam: true, raamValik: 'metal-bar' }, { nimi: 'C', raamValik: 'peek-bar' }]
    expect(frameworkTypeFor(types, 'metal-bar')?.nimi).toBe('A')
    expect(frameworkTypeFor(types, 'peek-bar')).toBeNull()
    expect(frameworkTypeFor(types, null)).toBeNull()
  })

  it('an item of a framework type without `framework` reads by its words, never as a bar', () => {
    expect(restorationFor({ too: 'Titanium bar' }, TYPES)).toBe('bar')
  })
})
