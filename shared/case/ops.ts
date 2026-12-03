/**
 * Changes to a case, as pure functions: every change returns a new CaseState,
 * so the editor can keep a history for Undo / Redo and the phone, the desktop
 * and the Network form behave the same.
 *
 * THE RULE: one tooth belongs to one restoration. Applying a restoration to a
 * tooth takes it out of the item it was in (an appliance lying over the teeth,
 * like a night guard, takes nothing away: OVERLAY; nor does a framework lying
 * under its items: UNDER. Both are `takesNoTooth`).
 */
import {
  CATEGORY_OF, JOINED, OVERLAY, WHOLE_ARCH, SCREW_ACCESS, SHARED_FIELDS, takesNoTooth,
  type CaseItem, type CaseSpec, type CaseState, type Finish, type ImplantSpec, type Restoration, type SharedField,
} from './types'
import { archOf, chartOrder, csv, isContiguous, parseTeeth, rowOf, span, spansByArch } from './teeth'

export const EMPTY_CASE: CaseState = { items: [], missing: [] }

export const teethOf = (item: Pick<CaseItem, 'hambad'>): number[] => parseTeeth(item.hambad)
export const ponticsOf = (item: Pick<CaseItem, 'pontics'>): number[] => parseTeeth(item.pontics)
export const implantsOf = (item: Pick<CaseItem, 'implantaadid'>): number[] => parseTeeth(item.implantaadid)

/** The item a tooth belongs to (restorations only, not appliances lying over it nor a bar under it). */
export function ownerOf(state: CaseState, tooth: number): CaseItem | null {
  return state.items.find(i => !takesNoTooth(i.restoration ?? 'other') && teethOf(i).includes(tooth)) ?? null
}

/** Every item touching a tooth, appliances included. */
export const itemsAt = (state: CaseState, tooth: number): CaseItem[] => state.items.filter(i => teethOf(i).includes(tooth))

let seq = 0
/** An id for a new item. Random where crypto exists, else counted (tests). */
export function newItemId(): string {
  const c = (globalThis as { crypto?: { randomUUID?: () => string } }).crypto
  return c?.randomUUID ? c.randomUUID() : `item-${Date.now().toString(36)}-${++seq}`
}

/** Write a tooth list onto an item and keep its subsets (pontics, implants, specs) inside it. */
function withTeeth(item: CaseItem, teeth: readonly number[]): CaseItem {
  const keep = new Set(teeth)
  const out: CaseItem = { ...item, hambad: csv(teeth) }
  if (item.pontics !== undefined) out.pontics = csv(ponticsOf(item).filter(t => keep.has(t)))
  if (item.implantaadid !== undefined) out.implantaadid = csv(implantsOf(item).filter(t => keep.has(t)))
  if (item.disain_hambad !== undefined) out.disain_hambad = csv(parseTeeth(item.disain_hambad).filter(t => keep.has(t)))
  if (item.implantSpecs) out.implantSpecs = Object.fromEntries(Object.entries(item.implantSpecs).filter(([k]) => keep.has(Number(k))))
  if (item.kruvid) out.kruvid = Object.fromEntries(Object.entries(item.kruvid).filter(([k]) => keep.has(Number(k))))
  return out
}

/** Take teeth out of every restoration (and the missing list); drop items left empty. */
function freeTeeth(state: CaseState, teeth: readonly number[], keepId?: string): CaseState {
  const take = new Set(teeth)
  const items: CaseItem[] = []
  for (const i of state.items) {
    // A bar keeps its teeth here: they follow its items (settleFrameworks).
    if (i.id === keepId || takesNoTooth(i.restoration ?? 'other')) { items.push(i); continue }
    const left = teethOf(i).filter(t => !take.has(t))
    if (left.length === teethOf(i).length) { items.push(i); continue }
    if (left.length > 0) items.push(withTeeth(i, left))
  }
  return { items, missing: state.missing.filter(t => !take.has(t)) }
}

/** The fields a spec writes onto an item. */
function specFields(spec: CaseSpec): Partial<CaseItem> {
  const f: Partial<CaseItem> = { restoration: spec.restoration }
  if (spec.too !== undefined) f.too = spec.too
  if (spec.materialId !== undefined) f.materialId = spec.materialId
  if (spec.materjal !== undefined) f.materjal = spec.materjal
  if (spec.method !== undefined) f.method = spec.method
  if (spec.methodOther !== undefined) f.methodOther = spec.methodOther
  if (spec.shade !== undefined) f.shade = spec.shade
  if (spec.masina !== undefined) f.masina = spec.masina
  if (spec.connector !== undefined) f.connector = spec.connector
  if (spec.cantilever !== undefined) f.cantilever = spec.cantilever
  if (spec.designMode !== undefined) f.designMode = spec.designMode
  if (spec.note !== undefined) f.note = spec.note
  if (spec.valikud !== undefined) f.valikud = spec.valikud
  return f
}

/** The implant fields for these implant teeth: the spec on each, `kruvid` kept for pricing. */
function implantFields(implants: readonly number[], spec: ImplantSpec | undefined, prev?: CaseItem): Partial<CaseItem> {
  const specs: Record<string, ImplantSpec> = {}
  for (const t of implants) specs[String(t)] = { ...(prev?.implantSpecs?.[String(t)] ?? {}), ...(spec ?? {}) }
  return { implantaadid: csv(implants), implantSpecs: specs }
}

/**
 * Apply a restoration to teeth: the main action, from a menu, the panel or a
 * brush. Returns the new state and the ids of the items made.
 *
 * - Single-tooth restorations: one item holding all the teeth ("Crowns ×3").
 * - A bridge or implant bridge: one per arch, from the first tooth to the
 *   last; teeth marked missing inside become its pontics. An implant bridge
 *   starts on implants at both ends.
 * - A bar (All-on-X): the teeth chosen are the implant positions, and the bar
 *   carries the arch from the first molar to the first molar.
 * - Whole-arch appliances and full dentures: the arch of the teeth chosen.
 */
export function applyRestoration(
  state: CaseState, teeth: readonly number[], spec: CaseSpec,
  /** The jaw's visible teeth (28 / 32, shared/case/teeth chartTeeth): what a whole-jaw appliance covers. Default: all 16. */
  opts: { row?: (arch: 'upper' | 'lower') => readonly number[] } = {},
): { state: CaseState; made: string[] } {
  const chosen = chartOrder(teeth)
  if (chosen.length === 0) return { state, made: [] }
  const r = spec.restoration
  const groups: { teeth: number[]; implants: number[]; pontics: number[] }[] = []

  if (WHOLE_ARCH.has(r)) {
    for (const arch of ['upper', 'lower'] as const) {
      if (chosen.some(t => archOf(t) === arch)) groups.push({ teeth: [...(opts.row ?? rowOf)(arch)], implants: [], pontics: [] })
    }
  } else if (r === 'bar') {
    for (const arch of ['upper', 'lower'] as const) {
      const implants = chosen.filter(t => archOf(t) === arch)
      if (implants.length === 0) continue
      const row = rowOf(arch)
      const carried = span(row[2], row[13]) // 16–26 / 46–36
      const all = chartOrder([...carried, ...implants])
      const full = span(all[0], all[all.length - 1])
      groups.push({ teeth: full, implants, pontics: full.filter(t => !implants.includes(t)) })
    }
  } else if (JOINED.has(r)) {
    for (const s of spansByArch(chosen)) {
      // Pontics: the missing teeth inside, and the teeth inside that were not chosen
      // (14 and 16 chosen, Bridge: 15 is the pontic; 2.4.1, Kevin 2026-12-02). The ends are always chosen.
      const pontics = s.filter(t => state.missing.includes(t) || !chosen.includes(t))
      const implants = r === 'implant_bridge' ? [s[0], s[s.length - 1]].filter((t, i, a) => a.indexOf(t) === i) : []
      groups.push({ teeth: s, implants, pontics: r === 'implant_bridge' ? s.filter(t => !implants.includes(t)) : pontics })
    }
  } else {
    groups.push({ teeth: chosen, implants: r === 'implant_crown' ? chosen : [], pontics: [] })
  }

  let next = state
  const made: string[] = []
  for (const g of groups) {
    if (!takesNoTooth(r)) {
      // A missing tooth that becomes a pontic or an implant is still missing: the
      // restoration replaces it (2.4.2: an implant crown no longer wipes the mark).
      const stillMissing = next.missing.filter(t => g.pontics.includes(t) || g.implants.includes(t))
      next = freeTeeth(next, g.teeth)
      next = { ...next, missing: chartOrder([...next.missing, ...stillMissing]) }
    }
    const item: CaseItem = {
      id: newItemId(), too: spec.too ?? '', hambad: csv(g.teeth),
      ...specFields(spec),
      ...(JOINED.has(r) ? { bridge: true, pontics: csv(g.pontics) } : {}),
      ...(g.implants.length > 0 ? implantFields(g.implants, spec.implant) : {}),
    }
    if (r === 'bar') item.implantSpecs = Object.fromEntries(g.implants.map(t => [String(t), { connection: 'multi_unit' as const, ...(spec.implant ?? {}) }]))
    next = { ...next, items: [...next.items, item] }
    made.push(item.id)
  }
  return { state: next, made }
}

/** Change an item's settings (type, material, shade …) without touching its teeth. */
export function updateItem(state: CaseState, id: string, patch: Partial<CaseItem>): CaseState {
  return { ...state, items: state.items.map(i => (i.id === id ? { ...i, ...patch } : i)) }
}

// ─── Stump shade, glaze and texture ("More" in the item editor) ─────────────

/** Does this kind take a stump shade, glaze and texture (and a tooth shade)? Appliances and bars do not. */
export const takesFinish = (r: Restoration): boolean => !takesNoTooth(r) && r !== 'bar'

/** Is anything said in it? */
export const hasFinish = (f: Finish | null | undefined): boolean => !!(f?.dieShade || f?.glaze || f?.texture)

/** Only what is said: a null or empty value is left out. */
export function cleanFinish(f: Finish): Finish {
  const out: Finish = {}
  if (f.dieShade?.trim()) out.dieShade = f.dieShade
  if (f.glaze?.trim()) out.glaze = f.glaze
  if (f.texture?.trim()) out.texture = f.texture
  return out
}

/** An item's stump shade, glaze and texture: its own when it has them, else the job's ("Same for all items"). */
export const finishOf = (item: Pick<CaseItem, 'finish'>, job: Finish): Finish => item.finish ?? job

/** "Same for all items" off: the item takes the job's values as its own, and from now on keeps its own. */
export const ownFinish = (state: CaseState, id: string, job: Finish): CaseState => updateItem(state, id, { finish: cleanFinish(job) })

/** "Same for all items" on again: the item follows the job. */
export function shareFinish(state: CaseState, id: string): CaseState {
  return {
    ...state,
    items: state.items.map(i => {
      if (i.id !== id || !('finish' in i)) return i
      const { finish: _f, ...rest } = i
      return rest
    }),
  }
}

// ─── "Same for all items": shade, material, method, machine ─────────────────

const FIELD_KEYS: Record<SharedField, (keyof CaseItem)[]> = {
  shade: ['shade'], material: ['materialId', 'materjal'], method: ['method', 'methodOther'], machine: ['masina'],
}
const fieldApplies = (field: SharedField, item: CaseItem) => field !== 'shade' || takesFinish(item.restoration ?? 'other')

/** Does this item keep the field as its own? */
export const ownsField = (item: CaseItem, field: SharedField): boolean => (item.own ?? []).includes(field)

/**
 * The other items that share this item's field: of the same kind of work
 * (canCopySettings: a crown with a bridge, never with a night guard), the
 * field applies to them, and they do not keep it as their own.
 */
export function sharingItems(state: CaseState, item: CaseItem, field: SharedField): CaseItem[] {
  if (!fieldApplies(field, item)) return []
  return state.items.filter(o => o.id !== item.id && canCopySettings(item, o) && fieldApplies(field, o) && !ownsField(o, field))
}

/** An edit of a shared field: this item and every item sharing it get it; an item keeping its own, only itself. Returns the state and the items changed. */
export function setSharedField(state: CaseState, id: string, field: SharedField, patch: Partial<CaseItem>): { state: CaseState; ids: string[] } {
  const item = state.items.find(i => i.id === id)
  if (!item) return { state, ids: [] }
  const ids = [id, ...(ownsField(item, field) ? [] : sharingItems(state, item, field).map(o => o.id))]
  const set = new Set(ids)
  return { state: { ...state, items: state.items.map(i => (set.has(i.id) ? { ...i, ...patch } : i)) }, ids }
}

/**
 * "Same for all items" off (`own`): the item keeps its value as its own. On:
 * it takes the shared value again, from the first item sharing it.
 */
export function setFieldOwn(state: CaseState, id: string, field: SharedField, own: boolean): CaseState {
  const item = state.items.find(i => i.id === id)
  if (!item || ownsField(item, field) === own) return state
  const list = own ? [...(item.own ?? []), field] : (item.own ?? []).filter(f => f !== field)
  const next: CaseItem = { ...item }
  if (list.length) next.own = list
  else delete next.own
  if (!own) {
    const from = sharingItems(state, item, field)[0]
    if (from) for (const k of FIELD_KEYS[field]) {
      if (from[k] === undefined) delete (next as Partial<CaseItem>)[k]
      else (next as unknown as Record<string, unknown>)[k] = from[k]
    }
  }
  return { ...state, items: state.items.map(i => (i.id === id ? next : i)) }
}

/** The same value, read as stored: absent, null and blank text are all "nothing said". */
function sameSaid(a: unknown, b: unknown): boolean {
  const none = (v: unknown) => v === undefined || v === null || (typeof v === 'string' && !v.trim())
  if (none(a) || none(b)) return none(a) && none(b)
  if (typeof a === 'object' && typeof b === 'object') {
    const ka = Object.keys(a as object).filter(k => !none((a as Record<string, unknown>)[k]))
    const kb = Object.keys(b as object).filter(k => !none((b as Record<string, unknown>)[k]))
    return ka.length === kb.length && ka.every(k => sameSaid((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k]))
  }
  return a === b
}

/**
 * A stored case opened for editing (Edit job): a shared field ("Same for all
 * items") whose value differs from an item sharing it is that item's own.
 * Items made before the setting existed (two crowns, e.max and zirconia)
 * were never meant to follow each other, so changing one changes that one
 * only. Items that agree keep sharing, as Add Job made them. Pure; an item
 * with nothing to add is the same object.
 */
export function ownWhereDifferent(state: CaseState): CaseState {
  let changed = false
  const items = state.items.map(item => {
    const own = new Set(item.own ?? [])
    for (const field of SHARED_FIELDS) {
      if (own.has(field)) continue
      const differs = sharingItems(state, item, field).some(o => FIELD_KEYS[field].some(k => !sameSaid(item[k], o[k])))
      if (differs) own.add(field)
    }
    if (own.size === (item.own?.length ?? 0)) return item
    changed = true
    return { ...item, own: SHARED_FIELDS.filter(f => own.has(f)) }
  })
  return changed ? { ...state, items } : state
}

/** Is nothing said in this field on the item? */
function fieldEmpty(item: CaseItem, field: SharedField): boolean {
  switch (field) {
    case 'shade': return !item.shade?.base?.trim()
    case 'material': return !item.materialId && !item.materjal?.trim()
    case 'method': return !item.method
    case 'machine': return !item.masina?.trim()
  }
}

/**
 * New items take the shared values (Kevin, 2026-11-30): an item just made
 * whose field is empty gets it from the first item that shares it ("Same for
 * all items", sharingItems). A value the brush gave it is kept. Returns the
 * state and the ids whose material or method changed (their work type is
 * worked out again by the caller, resolveItem).
 */
export function takeSharedFields(state: CaseState, ids: readonly string[]): { state: CaseState; retyped: string[] } {
  let items = state.items
  const retyped: string[] = []
  for (const id of ids) {
    const item = items.find(i => i.id === id)
    if (!item) continue
    const next: CaseItem = { ...item }
    let changed = false
    for (const field of SHARED_FIELDS) {
      if (!fieldApplies(field, item) || !fieldEmpty(item, field)) continue
      const from = sharingItems({ ...state, items }, item, field).find(o => !ids.includes(o.id) && !fieldEmpty(o, field))
      if (!from) continue
      for (const k of FIELD_KEYS[field]) {
        if (from[k] !== undefined) (next as unknown as Record<string, unknown>)[k] = from[k]
      }
      changed = true
      if ((field === 'material' || field === 'method') && !retyped.includes(id)) retyped.push(id)
    }
    if (changed) items = items.map(i => (i.id === id ? next : i))
  }
  return { state: items === state.items ? state : { ...state, items }, retyped }
}

/** The same implant settings on every implant tooth of an item. */
export function setImplantSpec(state: CaseState, id: string, tooth: number | 'all', spec: ImplantSpec): CaseState {
  return {
    ...state,
    items: state.items.map(i => {
      if (i.id !== id) return i
      const targets = tooth === 'all' ? implantsOf(i) : [tooth]
      const specs = { ...(i.implantSpecs ?? {}) }
      for (const t of targets) specs[String(t)] = { ...(specs[String(t)] ?? {}), ...spec }
      return { ...i, implantSpecs: specs }
    }),
  }
}

/**
 * A tooth of a bridge becomes a pontic, or stops being one. In an implant
 * bridge or bar, "pontic" is "not on an implant": the implant list changes
 * with it. A bridge keeps at least one tooth that is not a pontic.
 */
export function togglePontic(state: CaseState, tooth: number): CaseState {
  const item = ownerOf(state, tooth)
  if (!item || !JOINED.has(item.restoration ?? 'other')) return state
  const pontics = new Set(ponticsOf(item))
  if (pontics.has(tooth)) pontics.delete(tooth)
  else {
    if (pontics.size + 1 >= teethOf(item).length) return state
    pontics.add(tooth)
  }
  const patch: Partial<CaseItem> = { pontics: csv([...pontics]) }
  if (item.restoration !== 'bridge') {
    const implants = teethOf(item).filter(t => !pontics.has(t))
    Object.assign(patch, implantFields(implants, undefined, item))
  }
  return updateItem(state, item.id, patch)
}

/** An implant on a tooth of an implant item, or not (a bridge: the tooth becomes an abutment or a pontic). */
export function toggleImplant(state: CaseState, tooth: number): CaseState {
  const item = ownerOf(state, tooth)
  if (!item) return state
  const r = item.restoration ?? 'other'
  if (r !== 'implant_bridge' && r !== 'bar') return state
  const implants = new Set(implantsOf(item))
  if (implants.has(tooth)) { if (implants.size === 1) return state; implants.delete(tooth) } else implants.add(tooth)
  const list = teethOf(item).filter(t => implants.has(t))
  return updateItem(state, item.id, { ...implantFields(list, undefined, item), pontics: csv(teethOf(item).filter(t => !implants.has(t))) })
}

/**
 * Kinds made on a tooth that is there (2.4.2). Put on a tooth marked missing,
 * the mark used to be dropped without a word; the editor now asks first
 * (missingUnder): an implant crown or a bridge pontic.
 */
export const NEEDS_TOOTH: ReadonlySet<Restoration> = new Set(['crown', 'partial_crown', 'inlay', 'onlay', 'veneer', 'temporary'])

/** The teeth marked missing that this restoration would be made on: empty when it may go ahead. */
export function missingUnder(state: CaseState, teeth: readonly number[], r: Restoration): number[] {
  if (!NEEDS_TOOTH.has(r)) return []
  return chartOrder(teeth.filter(t => state.missing.includes(t)))
}

/**
 * "A bridge pontic" for missing teeth: the bridge over the teeth chosen,
 * widened along the jaw to the nearest tooth that is there on each side (the
 * abutments). null when the teeth are on both jaws or a side has no tooth
 * left to hold it.
 */
export function bridgeOverMissing(
  state: CaseState, teeth: readonly number[],
  row: (arch: 'upper' | 'lower') => readonly number[] = rowOf,
): number[] | null {
  const chosen = chartOrder(teeth)
  if (chosen.length === 0) return null
  const arch = archOf(chosen[0])
  if (chosen.some(t => archOf(t) !== arch)) return null
  const line = row(arch)
  let i = line.indexOf(chosen[0])
  let j = line.indexOf(chosen[chosen.length - 1])
  if (i < 0 || j < 0) return null
  while (i >= 0 && state.missing.includes(line[i])) i--
  while (j < line.length && state.missing.includes(line[j])) j++
  if (i < 0 || j >= line.length || i === j) return null
  return line.slice(i, j + 1) as number[]
}

/** Teeth marked missing: out of every restoration, onto the missing list (bridges and dentures read it). */
export function markMissing(state: CaseState, teeth: readonly number[]): CaseState {
  const freed = freeTeeth(state, teeth)
  return { ...freed, missing: chartOrder([...freed.missing, ...teeth]) }
}

/** Take these teeth out of whatever they belong to, missing included: back to untouched. */
export const resetTeeth = (state: CaseState, teeth: readonly number[]): CaseState => {
  const take = new Set(teeth)
  const freed = freeTeeth(state, teeth)
  // Appliances too: reset means nothing is left on these teeth.
  return {
    ...freed,
    items: freed.items.flatMap(i => {
      if (!OVERLAY.has(i.restoration ?? 'other')) return [i]
      const left = teethOf(i).filter(t => !take.has(t))
      return left.length === 0 ? [] : left.length === teethOf(i).length ? [i] : [withTeeth(i, left)]
    }),
  }
}

/** Remove the whole items these teeth belong to. A bar under them stays: it is removed only by "Remove bar". */
export function removeItemsAt(state: CaseState, teeth: readonly number[]): CaseState {
  const ids = new Set(teeth.flatMap(t => itemsAt(state, t).filter(i => !i.framework).map(i => i.id)))
  return { ...state, items: state.items.filter(i => !ids.has(i.id)) }
}

export const removeItem = (state: CaseState, id: string): CaseState => ({ ...state, items: state.items.filter(i => i.id !== id) })

/** What an item says, as a spec to apply elsewhere ("Same as tooth …", duplicate). */
export function specOf(item: CaseItem): CaseSpec {
  const firstImplant = implantsOf(item)[0]
  return {
    restoration: item.restoration ?? 'other', too: item.too, materialId: item.materialId ?? null, materjal: item.materjal,
    method: item.method ?? null, ...(item.methodOther ? { methodOther: item.methodOther } : {}), shade: item.shade, masina: item.masina, connector: item.connector, cantilever: item.cantilever,
    implant: firstImplant !== undefined ? item.implantSpecs?.[String(firstImplant)] : undefined,
    designMode: item.designMode ?? null, valikud: item.valikud,
  }
}

/** "Same as tooth N": the selected teeth get what tooth N has. */
export function sameAsTooth(state: CaseState, source: number, teeth: readonly number[]): { state: CaseState; made: string[] } {
  const from = ownerOf(state, source)
  if (!from) return { state, made: [] }
  return applyRestoration(state, teeth.filter(t => t !== source), specOf(from))
}

/**
 * What an item is shaped like, for "Copy from…": an item copies only from one
 * of the same shape (a crown from a bridge or an implant crown, a night guard
 * from a splint), so its own teeth still make sense afterwards.
 */
function copyShape(r: Restoration): string {
  if (r === 'bar' || r === 'framework') return r
  const c = CATEGORY_OF[r]
  if (c === 'guard' || c === 'denture') return c
  return OVERLAY.has(r) ? 'overlay' : 'tooth'
}

/** Can `target` take `source`'s settings ("Copy from…")? */
export const canCopySettings = (target: CaseItem, source: CaseItem): boolean =>
  target.id !== source.id && copyShape(target.restoration ?? 'other') === copyShape(source.restoration ?? 'other')

/** The settings "Copy from…" carries over; everything else (the teeth, the design split) stays the item's own. */
const COPIED = ['restoration', 'too', 'materialId', 'materjal', 'method', 'methodOther', 'masina', 'shade', 'designMode', 'finish', 'valikud', 'valikuTegijad', 'note'] as const

/**
 * "Copy from…": this item takes another item's settings and keeps its own
 * teeth (and its id, its place in the list and its colour): the kind, work
 * type, material, method, machine, shade, design mode, its own stump shade,
 * glaze and texture (or "Same for all items" when the source has none),
 * options and note, the
 * bridge settings when both are bridges, and the implant details on each of
 * its implant teeth. A change of kind reshapes the item on its own teeth as
 * the item editor does: an implant crown has an implant under every tooth,
 * an implant bridge on its two ends, a bridge's missing teeth are pontics.
 */
export function copyItemSettings(state: CaseState, targetId: string, sourceId: string): CaseState {
  const target = state.items.find(i => i.id === targetId)
  const source = state.items.find(i => i.id === sourceId)
  if (!target || !source || !canCopySettings(target, source)) return state
  const r = source.restoration ?? 'other'
  const was = target.restoration ?? 'other'
  const teeth = chartOrder(teethOf(target))

  const out: CaseItem = { ...target }
  for (const k of COPIED) {
    const v = source[k]
    // Shared, not cloned: a case is never changed in place.
    if (v === undefined) delete (out as Partial<CaseItem>)[k]
    else (out as unknown as Record<string, unknown>)[k] = v
  }

  // The shape on its own teeth.
  let implants: number[] = []
  let pontics: number[] | null = null
  if (r === 'implant_crown') implants = teeth
  else if (r === 'implant_bridge') {
    if (was === 'implant_bridge') { implants = implantsOf(target); pontics = ponticsOf(target) } else {
      implants = [...new Set([teeth[0], teeth[teeth.length - 1]])].filter(t => t !== undefined)
      pontics = teeth.filter(t => !implants.includes(t))
    }
  } else if (r === 'bar') { implants = implantsOf(target); pontics = ponticsOf(target) }
  else if (r === 'bridge') pontics = JOINED.has(was) ? ponticsOf(target) : teeth.filter(t => state.missing.includes(t))

  delete out.bridge; delete out.pontics; delete out.connector; delete out.cantilever
  delete out.implantaadid; delete out.implantSpecs; delete out.kruvid; delete out.kruvi
  if (JOINED.has(r)) {
    out.bridge = true
    out.pontics = csv(pontics ?? [])
    if (source.connector) out.connector = source.connector
    if (r === 'bridge' && source.cantilever) out.cantilever = true
  }
  if (implants.length > 0) {
    const from = implantsOf(source).map(t => source.implantSpecs?.[String(t)]).find(Boolean)
    out.implantaadid = csv(implants)
    out.implantSpecs = Object.fromEntries(implants.map(t => [String(t), { ...(from ?? target.implantSpecs?.[String(t)] ?? {}) }]))
    if (!from) {
      // Nothing said on the source: the item keeps the codes it had for these teeth.
      const kept = Object.fromEntries(Object.entries(target.kruvid ?? {}).filter(([k]) => implants.includes(Number(k))))
      if (Object.keys(kept).length) out.kruvid = kept
    }
    if (source.kruvi) out.kruvi = source.kruvi
  }
  return { ...state, items: state.items.map(i => (i.id === targetId ? out : i)) }
}

/** Item problems the case cannot be sent with, and those only worth a word. */
export type CaseProblem =
  | { code: 'no_teeth'; itemId: string }
  | { code: 'bridge_short'; itemId: string }
  | { code: 'bridge_gap'; itemId: string }
  | { code: 'bridge_no_abutment'; itemId: string }
  | { code: 'bridge_end_pontic'; itemId: string }
  | { code: 'implant_none'; itemId: string }
  | { code: 'no_work_type'; itemId: string }
  | { code: 'tooth_twice'; itemId: string; tooth: number }

export function caseProblems(state: CaseState): CaseProblem[] {
  const out: CaseProblem[] = []
  const seen = new Map<number, string>()
  for (const i of state.items) {
    const r = i.restoration ?? 'other'
    const teeth = teethOf(i)
    if (teeth.length === 0 && CATEGORY_OF[r] !== 'guard') out.push({ code: 'no_teeth', itemId: i.id })
    if (!i.too?.trim()) out.push({ code: 'no_work_type', itemId: i.id })
    if (!takesNoTooth(r)) {
      for (const t of teeth) {
        if (seen.has(t) && seen.get(t) !== i.id) out.push({ code: 'tooth_twice', itemId: i.id, tooth: t })
        seen.set(t, i.id)
      }
    }
    if (JOINED.has(r)) {
      if (teeth.length < 2) out.push({ code: 'bridge_short', itemId: i.id })
      else if (!isContiguous(teeth)) out.push({ code: 'bridge_gap', itemId: i.id })
      const pontics = ponticsOf(i)
      const abutments = teeth.filter(t => !pontics.includes(t))
      if (teeth.length >= 2 && abutments.length === 0) out.push({ code: 'bridge_no_abutment', itemId: i.id })
      const ordered = chartOrder(teeth)
      const endPontic = pontics.includes(ordered[0]) || pontics.includes(ordered[ordered.length - 1])
      if (r === 'bridge' && endPontic && !i.cantilever) out.push({ code: 'bridge_end_pontic', itemId: i.id })
    }
    if ((r === 'implant_crown' || r === 'implant_bridge' || r === 'bar') && implantsOf(i).length === 0) {
      out.push({ code: 'implant_none', itemId: i.id })
    }
  }
  return out
}

/** Does this tooth show a screw channel (screw-retained connection)? */
export function hasScrewAccess(item: CaseItem, tooth: number): boolean {
  if (!implantsOf(item).includes(tooth)) return false
  const c = item.implantSpecs?.[String(tooth)]?.connection
  return !!c && SCREW_ACCESS.has(c)
}

/** The restoration's kind, read through the type (no field yet: other). */
export const restorationOf = (item: Pick<CaseItem, 'restoration'>): Restoration => item.restoration ?? 'other'

/**
 * Brush painting: these teeth join an existing item (taken from wherever they
 * were). An implant crown's new teeth are implants with the item's implant
 * settings; a joined item is re-spanned from its first tooth to its last.
 */
export function extendItem(state: CaseState, id: string, teeth: readonly number[]): CaseState {
  const item = state.items.find(i => i.id === id)
  if (!item) return state
  const r = item.restoration ?? 'other'
  let add = chartOrder(teeth).filter(t => !teethOf(item).includes(t))
  if (add.length === 0) return state
  if (JOINED.has(r)) {
    const all = chartOrder([...teethOf(item), ...add])
    const sameArch = all.filter(t => archOf(t) === archOf(all[0]))
    add = span(sameArch[0], sameArch[sameArch.length - 1]).filter(t => !teethOf(item).includes(t))
  }
  const freed = takesNoTooth(r) ? state : freeTeeth(state, add, id)
  const stillMissing = JOINED.has(r) || r === 'implant_crown' ? state.missing.filter(t => add.includes(t)) : []
  const base = freed.items.find(i => i.id === id) ?? item
  let next = withTeeth(base, [...teethOf(base), ...add])
  if (r === 'implant_crown') {
    const firstSpec = next.implantSpecs?.[String(implantsOf(next)[0])]
    next = { ...next, ...implantFields([...implantsOf(next), ...add], firstSpec, next) }
  } else if (JOINED.has(r)) {
    // New teeth in a bridge: a missing one is a pontic; an implant bridge's new teeth are pontics until marked.
    const pontics = [...ponticsOf(next), ...add.filter(t => r !== 'bridge' || stillMissing.includes(t))]
    next = { ...next, pontics: csv(pontics) }
  }
  return {
    items: freed.items.map(i => (i.id === id ? next : i)),
    missing: chartOrder([...freed.missing, ...stillMissing.filter(t => !freed.missing.includes(t))]),
  }
}

/** Brush painting off: these teeth leave the item; an item left with no teeth is removed (a bridge keeps its span). */
export function shrinkItem(state: CaseState, id: string, teeth: readonly number[]): CaseState {
  const item = state.items.find(i => i.id === id)
  if (!item) return state
  const take = new Set(teeth)
  const left = teethOf(item).filter(t => !take.has(t))
  if (left.length === 0) return removeItem(state, id)
  const r = item.restoration ?? 'other'
  // A bridge loses teeth only from its ends: a gap in the middle is not a bridge.
  const kept = JOINED.has(r) && !isContiguous(left) ? teethOf(item) : left
  return { ...state, items: state.items.map(i => (i.id === id ? withTeeth(i, kept) : i)) }
}

/**
 * An item's marks kept inside its teeth: pontics, implants, the designer's
 * teeth, the implant details and screw codes of a tooth that is no longer in
 * the item go. `hambad` itself is left exactly as it is (its order too). The
 * job page runs every change through this, so its own editor cannot leave a
 * stale pontic or implant behind. The same item back when nothing is stale.
 */
export function tidyItem<T extends Pick<CaseItem, 'hambad' | 'pontics' | 'implantaadid' | 'disain_hambad' | 'implantSpecs' | 'kruvid'>>(item: T): T {
  const keep = new Set(parseTeeth(item.hambad))
  const list = (s: string | undefined) => (s === undefined ? undefined : parseTeeth(s).filter(t => keep.has(t)).join(','))
  const map = <V,>(m: Record<string, V> | undefined) => (m === undefined ? undefined : Object.fromEntries(Object.entries(m).filter(([k]) => keep.has(Number(k)))))
  const out = { ...item }
  let changed = false
  for (const k of ['pontics', 'implantaadid', 'disain_hambad'] as const) {
    let next = list(item[k])
    // The designer's teeth all gone: unsaid, as readers already take an empty set (designTeeth: the whole item).
    if (k === 'disain_hambad' && next === '') next = undefined
    if (next !== item[k]) {
      if (next === undefined) delete (out as Record<string, unknown>)[k]
      else (out as Record<string, unknown>)[k] = next
      changed = true
    }
  }
  for (const k of ['implantSpecs', 'kruvid'] as const) {
    const next = map(item[k] as Record<string, unknown> | undefined)
    if (next && Object.keys(next).length !== Object.keys(item[k] ?? {}).length) { (out as Record<string, unknown>)[k] = next; changed = true }
  }
  return changed ? out : item
}
