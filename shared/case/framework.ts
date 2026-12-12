/**
 * A shared framework (a bar) across items (docs/PLAN-FRAMEWORK.md §4).
 *
 * A bar is a work item of its own with a `framework` key: `{ on: [item ids] }`.
 * Its teeth are the union of its items' teeth; it lies under them (UNDER), so
 * it never takes a tooth away and is never a tooth's owner. The link lives only
 * on the bar: the items on it carry nothing back.
 *
 * Every function here is pure and reads only the case being entered: which
 * items there are and on which teeth. Nothing reads the patient's data, and
 * nothing proposes a bar: every question the editor asks from these functions
 * is about the order the person is entering (Wivo is not a medical device).
 */
import { newItemId, teethOf } from './ops'
import { archOf, chartOrder, csv, rowOf, type Arch } from './teeth'
import { OVERLAY, type CaseItem, type CaseState } from './types'

/** Is this item a bar under other items? */
export const isFramework = (item: Pick<CaseItem, 'framework'>): boolean => !!item.framework

/** The bars of a case, in its order. */
export const barsOf = (state: CaseState): CaseItem[] => state.items.filter(isFramework)

/** The ids a bar names (its `on`, read defensively: a stored value is never trusted to be an array of strings). */
export const barIds = (bar: Pick<CaseItem, 'framework'>): string[] =>
  Array.isArray(bar.framework?.on) ? bar.framework!.on.filter((x): x is string => typeof x === 'string') : []

/** The bar an item is on (the first, if a stored case names it on two), or null. */
export function barOf(state: CaseState, itemId: string): CaseItem | null {
  return state.items.find(b => isFramework(b) && b.id !== itemId && barIds(b).includes(itemId)) ?? null
}

/** A bar's items that exist (and are not bars), in the case's order. */
export function membersOf(state: CaseState, bar: CaseItem): CaseItem[] {
  const on = new Set(barIds(bar))
  return state.items.filter(i => i.id !== bar.id && on.has(i.id) && !isFramework(i))
}

/** The union of a bar's items' teeth, in chart order. */
export function spanOf(state: CaseState, bar: CaseItem): number[] {
  return chartOrder(membersOf(state, bar).flatMap(teethOf))
}

/** The jaw a set of teeth is on: null for none, 'both' across the two. */
function jawOf(teeth: readonly number[]): Arch | 'both' | null {
  if (teeth.length === 0) return null
  const a = archOf(teeth[0])
  return teeth.every(t => archOf(t) === a) ? a : 'both'
}

/** A bar's jaw: its items' teeth, else its stored teeth (a bar kept on no item). */
export function barJaw(state: CaseState, bar: CaseItem): Arch | 'both' | null {
  const s = spanOf(state, bar)
  return jawOf(s.length > 0 ? s : teethOf(bar))
}

/** Why an item cannot be on a bar, in the words of FrameworkDialog. */
export type BarRefusal = 'framework' | 'overlay' | 'no_teeth' | 'both_jaws' | 'other_jaw' | 'on_other_bar'

/**
 * Can this item be on a bar (on `bar`, when one is given)? Null when it can,
 * else why not: a bar is not on a bar; an appliance over the teeth is not;
 * an item with no teeth or with teeth on both jaws is not; with a bar given,
 * an item on the other jaw, or already on another bar, is not.
 */
export function canBeOnBar(state: CaseState, item: CaseItem, bar?: CaseItem | null): BarRefusal | null {
  if (isFramework(item)) return 'framework'
  if (OVERLAY.has(item.restoration ?? 'other')) return 'overlay'
  const jaw = jawOf(teethOf(item))
  if (jaw === null) return 'no_teeth'
  if (jaw === 'both') return 'both_jaws'
  if (bar) {
    const bj = barJaw(state, bar)
    if (bj !== null && bj !== 'both' && bj !== jaw) return 'other_jaw'
    const on = barOf(state, item.id)
    if (on && on.id !== bar.id) return 'on_other_bar'
  }
  return null
}

/** What a bar item is made of when it is made (material, method, machine, note, designer). */
export type BarSpec = Partial<Pick<CaseItem, 'materjal' | 'materialId' | 'method' | 'methodOther' | 'masina' | 'note' | 'designed_by'>>

/** An item without one option (every group it was in, and who made it). The same item when it had none. */
export function withoutOption(item: CaseItem, option: string | null | undefined): CaseItem {
  if (!option) return item
  const groups = item.valikud ?? {}
  const holds = Object.values(groups).some(ids => Array.isArray(ids) && ids.includes(option))
  const doer = !!item.valikuTegijad && option in item.valikuTegijad
  if (!holds && !doer) return item
  const out: CaseItem = { ...item }
  if (holds) {
    const next: Record<string, string[]> = {}
    for (const [g, ids] of Object.entries(groups)) {
      const left = Array.isArray(ids) ? ids.filter(x => x !== option) : ids
      if (!Array.isArray(left) || left.length > 0) next[g] = left
    }
    if (Object.keys(next).length > 0) out.valikud = next
    else delete out.valikud
  }
  if (doer) {
    const { [option]: _gone, ...rest } = item.valikuTegijad!
    if (Object.keys(rest).length > 0) out.valikuTegijad = rest
    else delete out.valikuTegijad
  }
  return out
}

/**
 * The ids that may go on a bar, in the case's order: items that can be on one,
 * on one jaw (the bar's, else the first item's). An item on another bar may be
 * moved (it leaves that bar).
 */
function validIds(state: CaseState, ids: readonly string[], bar?: CaseItem): string[] {
  const want = new Set(ids)
  let jaw: Arch | null = null
  if (bar) { const bj = barJaw(state, bar); if (bj === 'upper' || bj === 'lower') jaw = bj }
  const out: string[] = []
  for (const item of state.items) {
    if (!want.has(item.id) || (bar && item.id === bar.id)) continue
    const no = canBeOnBar(state, item)
    if (no) continue
    const j = jawOf(teethOf(item)) as Arch
    if (jaw === null) jaw = j
    if (j !== jaw) continue
    out.push(item.id)
  }
  return out
}

/** These items leave every bar but `keepId`. */
function leaveOtherBars(items: CaseItem[], ids: readonly string[], keepId: string): CaseItem[] {
  const moving = new Set(ids)
  return items.map(b => {
    if (!isFramework(b) || b.id === keepId) return b
    const on = barIds(b)
    if (!on.some(id => moving.has(id))) return b
    return { ...b, framework: { ...b.framework, on: on.filter(id => !moving.has(id)) } }
  })
}

/**
 * A new bar (Add bar, or an item's framework option): a bar item of the type
 * `typeName` after the last of its items, on those items, its teeth their
 * union. `option`: the option the bar's type stands for (WorkType.raamValik),
 * taken off its items so nothing is charged twice. Items that cannot be on a
 * bar, or on another jaw than the first, are left out. Returns the state and
 * the bar's id (null when no item could be on it).
 */
export function makeBar(
  state: CaseState, typeName: string, itemIds: readonly string[],
  spec: BarSpec & { option?: string | null } = {},
): { state: CaseState; made: string | null } {
  const ids = validIds(state, itemIds)
  if (ids.length === 0) return { state, made: null }
  const { option, ...fields } = spec
  const id = newItemId()
  const set = new Set(ids)
  let items = leaveOtherBars(state.items.map(i => (set.has(i.id) ? withoutOption(i, option) : i)), ids, id)
  const teeth = chartOrder(items.filter(i => set.has(i.id)).flatMap(teethOf))
  const bar: CaseItem = { id, too: typeName, hambad: csv(teeth), restoration: 'framework', framework: { on: ids }, ...fields }
  const last = Math.max(...ids.map(x => items.findIndex(i => i.id === x)))
  items = [...items.slice(0, last + 1), bar, ...items.slice(last + 1)]
  return { state: { ...state, items }, made: id }
}

/**
 * "Edit bar": the bar is on exactly these items now. Its teeth follow; an
 * item now on it loses the bar's option and leaves any other bar. An empty
 * list leaves the bar on no item (its stored teeth kept): the editor then asks
 * "Remove the bar too?" (§12).
 */
export function setBarItems(state: CaseState, barId: string, itemIds: readonly string[], option?: string | null): CaseState {
  const bar = state.items.find(i => i.id === barId && isFramework(i))
  if (!bar) return state
  // The jaw is the new items', not the old span's: unticking every item and ticking one on the other jaw moves it.
  const ids = validIds(state, itemIds)
  const before = new Set(barIds(bar))
  const set = new Set(ids)
  let items = leaveOtherBars(state.items.map(i => (set.has(i.id) && !before.has(i.id) ? withoutOption(i, option) : i)), ids, barId)
  const teeth = chartOrder(items.filter(i => set.has(i.id)).flatMap(teethOf))
  items = items.map(i => (i.id === barId
    ? { ...i, framework: { ...i.framework, on: ids }, hambad: ids.length > 0 ? csv(teeth) : i.hambad, restoration: 'framework' as const }
    : i))
  return { ...state, items }
}

/** "Remove bar": the bar item goes; its items stay as they are. */
export function removeBar(state: CaseState, barId: string): CaseState {
  if (!state.items.some(i => i.id === barId && isFramework(i))) return state
  return { ...state, items: state.items.filter(i => i.id !== barId) }
}

const sameSet = (a: readonly number[], b: readonly number[]): boolean =>
  a.length === b.length && a.every(t => b.includes(t))
const sameList = (a: readonly string[], b: readonly string[]): boolean =>
  a.length === b.length && a.every((x, i) => x === b[i])

/**
 * After any change in the editor (§5.6): every bar's `on` holds only items
 * that exist and are not bars, in the case's order, each item on one bar only
 * (the first that names it); its teeth are its items' (kept as stored when
 * they are the same teeth); its restoration is 'framework'. A bar left on no
 * item keeps its stored teeth (frameworkProblems names it; the editor asks).
 * The same state back when nothing changed. Never run on the case a job opens
 * with (§9.3).
 */
export function settleFrameworks(state: CaseState): CaseState {
  if (!state.items.some(isFramework)) return state
  const order = new Map(state.items.map((i, n) => [i.id, n]))
  const claimed = new Set<string>()
  let changed = false
  const items = state.items.map(item => {
    if (!isFramework(item)) return item
    const on = [...new Set(barIds(item))]
      .filter(id => id !== item.id && order.has(id) && !isFramework(state.items[order.get(id)!]) && !claimed.has(id))
      .sort((a, b) => order.get(a)! - order.get(b)!)
    on.forEach(id => claimed.add(id))
    const teeth = chartOrder(on.flatMap(id => teethOf(state.items[order.get(id)!])))
    const keepTeeth = on.length === 0 || sameSet(teeth, teethOf(item))
    const sameOn = Array.isArray(item.framework?.on) && sameList(on, item.framework!.on)
    if (sameOn && keepTeeth && item.restoration === 'framework') return item
    changed = true
    return {
      ...item,
      framework: { ...item.framework, on },
      hambad: keepTeeth ? item.hambad : csv(teeth),
      restoration: 'framework' as const,
    }
  })
  return changed ? { ...state, items } : state
}

/** What a stored case says about its bars that this build would not have written (§9.3). */
export type FrameworkProblem =
  | { code: 'span_stale'; barId: string; stored: number[]; span: number[] }
  | { code: 'unknown_item'; barId: string; itemId: string }
  | { code: 'item_on_two_bars'; barId: string; itemId: string }
  | { code: 'no_items'; barId: string }
  | { code: 'both_jaws'; barId: string }

/**
 * A stored case's bar problems: what an older build can leave behind (a tooth
 * taken out from under a bar, an item on it deleted, its teeth changed) and
 * what no build writes. Edit job shows them with [Fix the bar]
 * (settleFrameworks as an edit).
 */
export function frameworkProblems(state: CaseState): FrameworkProblem[] {
  const out: FrameworkProblem[] = []
  const seen = new Map<string, string>()
  for (const bar of barsOf(state)) {
    const on = barIds(bar)
    for (const id of on) {
      const item = state.items.find(i => i.id === id)
      if (!item || id === bar.id || isFramework(item)) { out.push({ code: 'unknown_item', barId: bar.id, itemId: id }); continue }
      if (seen.has(id) && seen.get(id) !== bar.id) out.push({ code: 'item_on_two_bars', barId: bar.id, itemId: id })
      else seen.set(id, bar.id)
    }
    const members = membersOf(state, bar)
    if (members.length === 0) { out.push({ code: 'no_items', barId: bar.id }); continue }
    const s = spanOf(state, bar)
    if (!sameSet(s, teethOf(bar))) out.push({ code: 'span_stale', barId: bar.id, stored: teethOf(bar), span: s })
    if (jawOf(s) === 'both') out.push({ code: 'both_jaws', barId: bar.id })
  }
  return out
}

/** Where a tooth sits along its jaw (0 = the patient's right end). */
const placeOf = (t: number): number => rowOf(archOf(t)).indexOf(t)

/**
 * "Is this on the existing bar (15–11)?" (§5.4): the bar to ask about when an
 * item is added. A bar on the item's jaw whose teeth the item's teeth touch
 * or lie within, one tooth of margin; null when there is none, or the item
 * cannot be on it, or is on a bar already.
 */
export function askExistingBar(state: CaseState, newItem: CaseItem): CaseItem | null {
  if (barOf(state, newItem.id)) return null
  for (const bar of barsOf(state)) {
    if (bar.id === newItem.id || canBeOnBar(state, newItem, bar)) continue
    const s = spanOf(state, bar)
    const teeth = s.length > 0 ? s : teethOf(bar)
    if (teeth.length === 0) continue
    const places = teeth.map(placeOf)
    const lo = Math.min(...places) - 1
    const hi = Math.max(...places) + 1
    if (teethOf(newItem).some(t => placeOf(t) >= lo && placeOf(t) <= hi)) return bar
  }
  return null
}

/**
 * "Same bar as <item>?" (§5.3): a bar on the item's jaw, whatever its type,
 * so a second bar is always a choice, never an accident. Null when there is
 * none, or the item cannot be on one. An item already on a bar is offered
 * that bar.
 */
export function sameBarOffer(state: CaseState, item: CaseItem): CaseItem | null {
  const own = barOf(state, item.id)
  if (own) return own
  return barsOf(state).find(bar => bar.id !== item.id && !canBeOnBar(state, item, bar)) ?? null
}
