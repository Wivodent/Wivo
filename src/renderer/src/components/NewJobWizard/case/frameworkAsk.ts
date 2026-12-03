/**
 * The case editor's questions about a shared framework (a bar), as pure
 * functions (docs/PLAN-FRAMEWORK.md §5, §12): which question a change asks,
 * and what each answer does to the case. useCaseEditor keeps the question
 * while it waits; FrameworkDialog draws it.
 *
 * Every question is about the order the person is entering ("Which items are
 * on this bar?", "Same bar as …?", "Is this on the existing bar?"): nothing
 * here proposes a bar or reads the patient's data (not a medical device).
 */
import {
  askExistingBar, barIds, barOf, canBeOnBar, isFramework, makeBar, membersOf, removeBar, sameBarOffer, setBarItems, updateItem,
  type CaseItem, type CaseState,
} from '@shared/case'
import { frameworkTypeFor, frameworkTypes, type WorkType } from '@shared/pricing/workTypes'

/** A question about a bar, waiting for its answer. */
export type BarAsk =
  /** "Which items are on this bar?": a new bar (`barId` null) or "Edit bar". */
  | { kind: 'which'; barId: string | null; typeName: string | null; ticked: string[] }
  /** "Same bar as <item>?" for these items (an item that picked a framework option, or "Add bar"). */
  | { kind: 'same'; itemIds: string[]; barId: string; typeName: string | null }
  /** "Is this on the existing bar (15–11)?" for items just added. */
  | { kind: 'existing'; itemIds: string[]; barId: string }
  /** "The bar is on no item now. Remove the bar too?" */
  | { kind: 'lastItem'; barId: string }

/** The answer to "Which items are on this bar?": its type and its items; or remove it (Edit bar). */
export type WhichAnswer = { typeName: string; ids: string[] } | 'remove'

const typeNamed = (types: readonly WorkType[], name: string | null | undefined): WorkType | null =>
  (name ? types.find(t => t.nimi === name) : undefined) ?? null

/** The option a bar of this type takes off its items: the one its type stands for. */
const optionOf = (types: readonly WorkType[], typeName: string | null | undefined): string | null =>
  typeNamed(types, typeName)?.raamValik ?? null

/** The framework type a new bar starts with: the one standing for `option`, else the clinic's first. */
export function defaultBarType(types: readonly WorkType[], option?: string | null): string | null {
  return frameworkTypeFor(types, option)?.nimi ?? frameworkTypes(types)[0]?.nimi ?? null
}

/**
 * An item picked an option (§5.1). An option a framework type stands for
 * makes a bar instead of being stored: on a bar already, "Edit bar" of it; a
 * bar on its jaw, "Same bar as …?"; else "Which items are on this bar?" with
 * the item ticked. Null: an ordinary option, stored as today.
 */
export function askForOption(kase: CaseState, item: CaseItem, optionId: string, types: readonly WorkType[]): BarAsk | null {
  const type = frameworkTypeFor(types, optionId)
  if (!type || isFramework(item)) return null
  const own = barOf(kase, item.id)
  if (own) return { kind: 'which', barId: own.id, typeName: own.too, ticked: barIds(own) }
  if (canBeOnBar(kase, item)) return { kind: 'which', barId: null, typeName: type.nimi, ticked: [] }
  const offer = sameBarOffer(kase, item)
  if (offer) return { kind: 'same', itemIds: [item.id], barId: offer.id, typeName: type.nimi }
  return { kind: 'which', barId: null, typeName: type.nimi, ticked: [item.id] }
}

/**
 * "Add bar" (§5.1): these items ticked (the items on the selected teeth),
 * or none. A bar already on their jaw asks "Same bar as …?" first.
 */
export function askForAddBar(kase: CaseState, itemIds: readonly string[], types: readonly WorkType[]): BarAsk {
  const items = kase.items.filter(i => itemIds.includes(i.id) && !isFramework(i) && !canBeOnBar(kase, i) && !barOf(kase, i.id))
  const typeName = defaultBarType(types)
  const offer = items.length > 0 ? sameBarOffer(kase, items[0]) : null
  if (offer) return { kind: 'same', itemIds: items.map(i => i.id), barId: offer.id, typeName }
  return { kind: 'which', barId: null, typeName, ticked: items.map(i => i.id) }
}

/** "Edit bar": the dialog on the bar's items as they are. */
export function editBarAsk(kase: CaseState, barId: string): BarAsk | null {
  const bar = kase.items.find(i => i.id === barId && isFramework(i))
  return bar ? { kind: 'which', barId: bar.id, typeName: bar.too, ticked: membersOf(kase, bar).map(i => i.id) } : null
}

/**
 * The answer to "Which items are on this bar?". A new bar is made after its
 * items; an existing one takes the items ticked and the type chosen; Remove
 * bar removes it. Returns the case and the bar's id (null when none is left,
 * or none could be made).
 */
export function applyWhich(kase: CaseState, ask: Extract<BarAsk, { kind: 'which' }>, answer: WhichAnswer, types: readonly WorkType[]): { state: CaseState; barId: string | null } {
  if (answer === 'remove') return { state: ask.barId ? removeBar(kase, ask.barId) : kase, barId: null }
  if (!ask.barId) {
    const r = makeBar(kase, answer.typeName, answer.ids, { option: optionOf(types, answer.typeName) })
    return { state: r.state, barId: r.made }
  }
  let state = setBarItems(kase, ask.barId, answer.ids, optionOf(types, answer.typeName))
  const bar = state.items.find(i => i.id === ask.barId)
  if (bar && bar.too !== answer.typeName) state = updateItem(state, ask.barId, { too: answer.typeName })
  return { state, barId: ask.barId }
}

/** The answer to "Same bar as …?": the items join that bar ('same'), or the dialog for a new bar opens with them ticked ('new'). */
export function applySame(kase: CaseState, ask: Extract<BarAsk, { kind: 'same' }>, choice: 'same' | 'new', types: readonly WorkType[]): { state: CaseState } | { ask: BarAsk } {
  if (choice === 'new') return { ask: { kind: 'which', barId: null, typeName: ask.typeName, ticked: ask.itemIds } }
  const bar = kase.items.find(i => i.id === ask.barId)
  if (!bar) return { state: kase }
  return { state: setBarItems(kase, ask.barId, [...barIds(bar), ...ask.itemIds], optionOf(types, bar.too)) }
}

/** The answer to "Is this on the existing bar?": yes, the items join it. */
export function applyExisting(kase: CaseState, ask: Extract<BarAsk, { kind: 'existing' }>, yes: boolean, types: readonly WorkType[]): CaseState {
  const bar = kase.items.find(i => i.id === ask.barId)
  if (!yes || !bar) return kase
  return setBarItems(kase, ask.barId, [...barIds(bar), ...ask.itemIds], optionOf(types, bar.too))
}

/**
 * After a change: items just made that a bar should be asked about (§5.4):
 * the first bar any of them touches, and every made item that touches it.
 * Null: nothing to ask.
 */
export function existingAsk(kase: CaseState, made: readonly string[]): BarAsk | null {
  let barId: string | null = null
  const itemIds: string[] = []
  for (const id of made) {
    const item = kase.items.find(i => i.id === id)
    if (!item || isFramework(item)) continue
    const bar = askExistingBar(kase, item)
    if (!bar || (barId && bar.id !== barId)) continue
    barId = bar.id
    itemIds.push(id)
  }
  return barId ? { kind: 'existing', itemIds, barId } : null
}

/** After a change: a bar that was on items and is now on none (§12, the last item taken off, deleted or moved). */
export function lastItemAsk(prev: CaseState, next: CaseState): BarAsk | null {
  for (const bar of next.items) {
    if (!isFramework(bar) || membersOf(next, bar).length > 0) continue
    const before = prev.items.find(i => i.id === bar.id)
    if (before && membersOf(prev, before).length > 0) return { kind: 'lastItem', barId: bar.id }
  }
  return null
}
