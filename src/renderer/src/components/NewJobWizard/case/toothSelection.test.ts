/**
 * Selecting teeth (2.4.1, Kevin 2026-12-02): a clinic owner did not know
 * Ctrl-click, and picking a second tooth dropped the first. Now a click adds a
 * tooth (or takes it off again), the menu selects too, and once something is
 * made of the selection it is empty again.
 *
 * Two parts: the rules (toothSelection.ts, pure), then the case editor itself
 * (useCaseEditor) driven click by click. The tests run without a browser, so
 * the editor runs on a small stand-in for React's hooks (below): state that
 * survives a render, callbacks re-made each render, a render after every
 * action, as React does after an event.
 */
import { describe, it, expect, vi } from 'vitest'
import { EMPTY_CASE, ponticsOf, teethOf, normaliseCatalog, type CaseState } from '@shared/case'
import { createEmptyNewJobState, type NewJobState } from '@shared/wizard'
import type { WorkType } from '@shared/pricing/workTypes'
import { clickTooth, addTooth, startRange, addArch, NO_SELECTION, type ToothSelection } from './toothSelection'

// ─── A stand-in for React's hooks, enough for useCaseEditor ────────────────
const hooks = vi.hoisted(() => {
  const h = { slots: [] as unknown[], i: 0, mounted: false, effects: [] as (() => void)[] }
  const slot = <T>(init: () => T): { get: () => T; set: (v: T) => void } => {
    const k = h.i++
    if (!(k in h.slots)) h.slots[k] = init()
    return { get: () => h.slots[k] as T, set: v => { h.slots[k] = v } }
  }
  return {
    h,
    useState: <T>(init: T | (() => T)) => {
      const s = slot(() => (typeof init === 'function' ? (init as () => T)() : init))
      return [s.get(), (v: T | ((prev: T) => T)) => s.set(typeof v === 'function' ? (v as (prev: T) => T)(s.get()) : v)] as const
    },
    useRef: <T>(v: T) => slot(() => ({ current: v })).get(),
    useMemo: <T>(f: () => T) => { h.i++; return f() },
    useCallback: <T>(f: T) => { h.i++; return f },
    useEffect: (f: () => void) => { h.i++; if (!h.mounted) h.effects.push(f) },
  }
})
vi.mock('react', () => ({
  useState: hooks.useState, useRef: hooks.useRef, useMemo: hooks.useMemo, useCallback: hooks.useCallback, useEffect: hooks.useEffect,
}))
const { useCaseEditor } = await import('./useCaseEditor')

const TYPES = [
  { nimi: 'Kroon', hex: '#111', hind: 300 }, { nimi: 'Sild', hex: '#222', liik: 'bridge', hind: 250 },
] as WorkType[]
const catalog = normaliseCatalog(undefined)

/** The editor on a wizard state, re-rendered after every action; `ed()` is the latest render. */
function editorOn(kase: CaseState = EMPTY_CASE) {
  hooks.h.slots = []
  hooks.h.mounted = false
  hooks.h.effects = []
  let state: NewJobState = { ...createEmptyNewJobState({ date: '2026-12-02' }), case: kase }
  const patch = (p: Partial<NewJobState>) => { state = { ...state, ...p } }
  let current: ReturnType<typeof useCaseEditor>
  const render = () => {
    hooks.h.i = 0
    current = useCaseEditor({ state, patch, catalog, types: TYPES, toothChart: 28 })
    for (const f of hooks.h.effects.splice(0)) f()
    hooks.h.mounted = true
  }
  render()
  const ed = () => current
  /** One action, then the render React would do after it. */
  const act = (f: (e: ReturnType<typeof useCaseEditor>) => unknown) => { f(current); render() }
  return { ed, act, kase: () => state.case ?? EMPTY_CASE }
}

const clicks = (teeth: number[], from: ToothSelection = NO_SELECTION) => teeth.reduce((s, t) => clickTooth(s, t), from)

// ─── The rules ──────────────────────────────────────────────────────────────
describe('a click on a tooth', () => {
  it('adds it; a click on another tooth never drops the first (the bug: picking 16 dropped 14)', () => {
    expect(clicks([14]).selection).toEqual([14])
    expect(clicks([14, 16]).selection).toEqual([16, 14])
    expect(clicks([14, 16, 36, 21]).selection).toEqual([16, 14, 21, 36])
  })

  it('on a selected tooth takes it off again, the others kept', () => {
    expect(clicks([14, 16, 14]).selection).toEqual([16])
    expect(clicks([14, 14]).selection).toEqual([])
  })

  it('Ctrl / Cmd-click does the same as a plain click (kept as a shortcut)', () => {
    let s = clickTooth(clicks([14]), 16, { ctrl: true })
    expect(s.selection).toEqual([16, 14])
    s = clickTooth(s, 14, { ctrl: true })
    expect(s.selection).toEqual([16])
  })

  it('Shift-click adds every tooth from the last one clicked, along the jaw and across the midline', () => {
    expect(clickTooth(clicks([13]), 23, { shift: true }).selection).toEqual([13, 12, 11, 21, 22, 23])
    // Teeth chosen before stay.
    expect(clickTooth(clicks([36, 13]), 11, { shift: true }).selection).toEqual([13, 12, 11, 36])
    // On the other jaw there is no range: that tooth alone, added.
    expect(clickTooth(clicks([13]), 43, { shift: true }).selection).toEqual([13, 43])
  })
})

describe('the tooth menu', () => {
  it('"Add to selection": the tooth added, never taken off', () => {
    expect(addTooth(clicks([14]), 16).selection).toEqual([16, 14])
    expect(addTooth(clicks([14]), 14).selection).toEqual([14])
  })

  it('"Select from here to…": this tooth now, the next click adds every tooth between, across the midline', () => {
    const waiting = startRange(clicks([36]), 13)
    expect(waiting).toEqual({ selection: [13, 36], anchor: 13, rangeFrom: 13 })
    const done = clickTooth(waiting, 23)
    expect(done).toEqual({ selection: [13, 12, 11, 21, 22, 23, 36], anchor: 23, rangeFrom: null })
    // Backwards is the same range.
    expect(clickTooth(startRange(NO_SELECTION, 23), 13).selection).toEqual([13, 12, 11, 21, 22, 23])
    // Its last tooth already selected: still added, not taken off.
    expect(clickTooth(startRange(clicks([15]), 13), 15).selection).toEqual([15, 14, 13])
    // Ended on the other jaw: that tooth alone, and the range is over.
    expect(clickTooth(startRange(NO_SELECTION, 13), 43)).toEqual({ selection: [13, 43], anchor: 43, rangeFrom: null })
  })

  it('"Select whole arch": every tooth of that jaw the chart shows, added to what was chosen', () => {
    const upper28 = [17, 16, 15, 14, 13, 12, 11, 21, 22, 23, 24, 25, 26, 27]
    expect(addArch(clicks([36]), upper28).selection).toEqual([...upper28, 36])
  })
})

// ─── The case editor, click by click ────────────────────────────────────────
describe('the case editor (Add Job, the phone, the Network order form)', () => {
  it('plain clicks build the selection; a second click on a tooth takes it off', () => {
    const { ed, act } = editorOn()
    act(e => e.paintTooth(14))
    act(e => e.paintTooth(16))
    expect(ed().selection).toEqual([16, 14])
    act(e => e.paintTooth(14))
    expect(ed().selection).toEqual([16])
  })

  it('made from the selection: the selection is empty again (the panel, the menu, Bridge)', () => {
    const { ed, act, kase } = editorOn()
    act(e => e.paintTooth(14))
    act(e => e.paintTooth(16))
    act(e => e.applyTo(e.selection, 'bridge'))
    expect(ed().selection).toEqual([])
    expect(ed().anchor).toBeNull()
    expect(kase().items).toHaveLength(1)
    // The next click starts a new selection, the bridge's teeth not in it.
    act(e => e.paintTooth(36))
    expect(ed().selection).toEqual([36])
  })

  it('a quick job made from the selection empties it too', () => {
    const { ed, act } = editorOn()
    act(e => e.paintTooth(14))
    act(e => e.applyMany([{ teeth: [14], spec: { restoration: 'crown' } }]))
    expect(ed().selection).toEqual([])
  })

  it('the bridge: 14 and 16 clicked (15 not), Bridge: 14–16 with 15 the pontic', () => {
    const { act, kase } = editorOn()
    act(e => e.paintTooth(14))
    act(e => e.paintTooth(16))
    act(e => e.applyTo(e.selection, 'bridge'))
    const bridge = kase().items[0]
    expect(teethOf(bridge)).toEqual([16, 15, 14])
    expect(ponticsOf(bridge)).toEqual([15])
  })

  it('the bridge: 15 marked missing, "Select from here to…" 14 → 16, Bridge: 15 the pontic, still missing', async () => {
    const { markMissing } = await import('@shared/case')
    const { act, kase } = editorOn(markMissing(EMPTY_CASE, [15]))
    act(e => e.selectFrom(14))
    act(e => e.paintTooth(16))
    act(e => e.applyTo(e.selection, 'bridge'))
    expect(teethOf(kase().items[0])).toEqual([16, 15, 14])
    expect(ponticsOf(kase().items[0])).toEqual([15])
    expect(kase().missing).toEqual([15])
  })

  it('the menu: "Select from here to…" shows as waiting, the next click ends it (with a brush on too, it selects, not paints)', () => {
    const { ed, act, kase } = editorOn()
    act(e => e.setBrush('single'))
    act(e => e.selectFrom(13))
    expect(ed().rangeFrom).toBe(13)
    act(e => e.paintTooth(23))
    expect(ed().rangeFrom).toBeNull()
    expect(ed().selection).toEqual([13, 12, 11, 21, 22, 23])
    expect(kase().items).toEqual([])
  })

  it('Cancel stops a waiting range and keeps the teeth; Clear empties all', () => {
    const { ed, act } = editorOn()
    act(e => e.paintTooth(36))
    act(e => e.selectFrom(13))
    act(e => e.cancelRange())
    expect(ed()).toMatchObject({ selection: [13, 36], rangeFrom: null })
    // The next click is a plain one again: 23 alone.
    act(e => e.paintTooth(23))
    expect(ed().selection).toEqual([13, 23, 36])
    act(e => e.selectFrom(11))
    act(e => e.clearSelection())
    expect(ed()).toMatchObject({ selection: [], rangeFrom: null, anchor: null })
  })

  it('the menu: "Add to selection" and "Select whole arch" (the chart\'s 28 teeth: no 18 / 28)', () => {
    const { ed, act } = editorOn()
    act(e => e.paintTooth(36))
    act(e => e.addToSelection(14))
    expect(ed().selection).toEqual([14, 36])
    act(e => e.selectArch(14))
    expect(ed().selection).toEqual([17, 16, 15, 14, 13, 12, 11, 21, 22, 23, 24, 25, 26, 27, 36])
  })

  it('a click on a tooth of an item opens that item; two items selected: neither (what to make of them)', async () => {
    const { applyRestoration } = await import('@shared/case')
    let c = applyRestoration(EMPTY_CASE, [11], { restoration: 'crown', too: 'Kroon' }).state
    c = applyRestoration(c, [21], { restoration: 'crown', too: 'Kroon' }).state
    const { ed, act } = editorOn(c)
    act(e => e.paintTooth(11))
    expect(ed().activeId).toBe(c.items[0].id)
    act(e => e.paintTooth(21))
    expect(ed().selection).toEqual([11, 21])
    expect(ed().activeId).toBeNull()
  })

  it('Kevin 2026-12-02: nothing selected, a click on an item’s tooth opens that item (as before); something selected, it is added', async () => {
    const { applyRestoration } = await import('@shared/case')
    let c = applyRestoration(EMPTY_CASE, [11], { restoration: 'crown', too: 'Kroon' }).state
    c = applyRestoration(c, [24, 26], { restoration: 'bridge', too: 'Sild' }).state
    const [crown, bridge] = c.items
    // Empty: the click opens the crown (its tooth selected, as before 2.4.1).
    let { ed, act } = editorOn(c)
    act(e => e.paintTooth(11))
    expect(ed()).toMatchObject({ selection: [11], activeId: crown.id })
    // Cleared, then a bridge tooth: the bridge opens.
    act(e => e.clearSelection())
    act(e => e.paintTooth(25))
    expect(ed()).toMatchObject({ selection: [25], activeId: bridge.id })
    // Something selected (36, no item): a click on the crown's tooth adds it, the crown does not open.
    ;({ ed, act } = editorOn(c))
    act(e => e.paintTooth(36))
    act(e => e.paintTooth(11))
    expect(ed()).toMatchObject({ selection: [11, 36], activeId: null })
    // An item open by its tooth (11 selected): a click on another item's tooth is added too.
    ;({ ed, act } = editorOn(c))
    act(e => e.paintTooth(11))
    act(e => e.paintTooth(24))
    expect(ed()).toMatchObject({ selection: [11, 24], activeId: null })
    // The item open from the legend or Case details with nothing selected: a click on another item's tooth opens that one.
    ;({ ed, act } = editorOn(c))
    act(e => e.setActiveId(crown.id))
    act(e => e.paintTooth(26))
    expect(ed()).toMatchObject({ selection: [26], activeId: bridge.id })
  })

  it('a pontic made by the bridge rule (15 not selected) goes back to an abutment from the tooth menu, and to a pontic again', async () => {
    const { togglePontic, caseProblems } = await import('@shared/case')
    const { ed, act, kase } = editorOn()
    act(e => e.paintTooth(14))
    act(e => e.paintTooth(16))
    act(e => e.applyTo(e.selection, 'bridge'))
    expect(ponticsOf(kase().items[0])).toEqual([15])
    // The menu's Pontic toggle, as StepCase, the phone and the Network form wire it: togglePontic, one Undo step.
    act(e => e.commit(togglePontic(e.kase, 15)))
    expect(ponticsOf(kase().items[0])).toEqual([])
    expect(teethOf(kase().items[0])).toEqual([16, 15, 14])
    expect(caseProblems(kase())).toEqual([])
    act(e => e.commit(togglePontic(e.kase, 15)))
    expect(ponticsOf(kase().items[0])).toEqual([15])
    act(e => e.undo())
    expect(ponticsOf(kase().items[0])).toEqual([])
    expect(ed().canUndo).toBe(true)
  })

  it('a drag still adds a range; a drag starting on a selected tooth takes the range off', () => {
    const { ed, act } = editorOn()
    act(e => e.paintTooth(36))
    act(e => e.paintSweep([13, 12, 11], 13))
    expect(ed().selection).toEqual([13, 12, 11, 36])
    act(e => e.paintSweep([12, 11], 12))
    expect(ed().selection).toEqual([13, 36])
  })
})
