/**
 * What the editor adds around a change: the work type a restoration becomes
 * (the clinic's mapping, else the first type that makes it) and the label a
 * catalog material writes into `materjal`. Pure; the desktop, the phone and the
 * Network form call the same.
 */
import type { WorkType } from '../pricing/workTypes'
import { materialLabel, type CaseCatalog, type MaterialEntry } from './catalog'
import { workTypeFor } from './classify'
import type { CaseItem, CaseSpec, CaseState, ImplantSpec } from './types'
import { takeSharedFields } from './ops'

export const materialOf = (catalog: Pick<CaseCatalog, 'materials'>, id: string | null | undefined): MaterialEntry | null =>
  (id ? catalog.materials.find(m => m.id === id) : undefined) ?? null

/**
 * The spec with its derived fields: the material's label, and the work type
 * when the person has not chosen one (`too` set by hand is kept).
 */
export function resolveSpec(spec: CaseSpec, catalog: CaseCatalog, types: readonly WorkType[]): CaseSpec {
  const m = materialOf(catalog, spec.materialId)
  const out: CaseSpec = { ...spec }
  if (m) out.materjal = materialLabel(m)
  if (!spec.too) {
    const too = workTypeFor(spec.restoration, { category: m?.category ?? null, method: spec.method ?? null }, catalog, types)
    if (too) out.too = too
  }
  return out
}

/**
 * After a change to an item's restoration, material or method: its label and
 * its work type again, unless the person chose the type by hand (`typeLocked`
 * is the editor's flag for that, kept outside the stored item).
 */
export function resolveItem(item: CaseItem, catalog: CaseCatalog, types: readonly WorkType[], typeLocked = false): CaseItem {
  const m = materialOf(catalog, item.materialId)
  const out: CaseItem = { ...item }
  if (m) out.materjal = materialLabel(m)
  if (!typeLocked) {
    const too = workTypeFor(item.restoration ?? 'other', { category: m?.category ?? null, method: item.method ?? null }, catalog, types)
    if (too) out.too = too
  }
  return out
}

/** The same for every item in `ids` (made by one apply). */
export function resolveItems(state: CaseState, ids: readonly string[], catalog: CaseCatalog, types: readonly WorkType[]): CaseState {
  const set = new Set(ids)
  return { ...state, items: state.items.map(i => (set.has(i.id) && !i.too ? resolveItem(i, catalog, types) : i)) }
}

/**
 * The plain reference older screens show for an implant tooth (`kruvid`, read
 * by abutmentFor on the job page and in the review): "Straumann BLX RC".
 * Empty when nothing is said about the system.
 */
export function implantCode(spec: ImplantSpec | undefined): string {
  if (!spec) return ''
  return [spec.manufacturer, spec.line, spec.platform].filter(s => s && s.trim()).join(' ').trim()
}

/**
 * `kruvid` worked out from an item's implant specs, so the job page reads what
 * the case says. A tooth whose spec names no system keeps the code it had (an
 * item from before 2.3.2 typed by hand); a tooth no longer an implant loses it.
 */
export function withImplantCodes(item: CaseItem): CaseItem {
  if (!item.implantSpecs) return item
  const implants = new Set((item.implantaadid ?? '').split(',').map(s => s.trim()).filter(Boolean))
  const codes: Record<string, string> = {}
  for (const tooth of implants) {
    const code = implantCode(item.implantSpecs[tooth]) || item.kruvid?.[tooth] || ''
    if (code) codes[tooth] = code
  }
  const { kruvid: _old, ...rest } = item
  return Object.keys(codes).length > 0 ? { ...rest, kruvid: codes } : rest
}

/**
 * Items just made, with the shared values filled in (takeSharedFields: an
 * empty shade, material, method or machine takes the one its "Same for all
 * items" siblings have), and their work type worked out again when the
 * material or method came from them. Pure.
 */
export function withSharedFields(state: CaseState, made: readonly string[], catalog: CaseCatalog, types: readonly WorkType[]): CaseState {
  if (made.length === 0) return state
  const r = takeSharedFields(state, made)
  if (r.retyped.length === 0) return r.state
  const set = new Set(r.retyped)
  return { ...r.state, items: r.state.items.map(i => (set.has(i.id) ? resolveItem(i, catalog, types) : i)) }
}
