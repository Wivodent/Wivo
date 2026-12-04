/**
 * Smile preview v1 (Kevin, 2026-12-04): each tooth of the illustration, Now
 * or After an option. Only what the doctor already chose: nothing here adds
 * work, marks a tooth as needing anything or picks a shade (Wivo is not a
 * medical device).
 *
 * Now: every tooth the mouth record has, in the patient's natural shade (the
 *   mouth record's, A3 when none is recorded); a missing tooth is a gap.
 * After: as Now, then
 *   - a planned extraction is a gap, unless the option replaces the tooth;
 *   - a whitening item (a service ticked "Whitening" in the price list) sets
 *     the natural teeth to its shade (the whitening target);
 *   - a crown, veneer, bridge (its pontics too), implant crown or bridge, or
 *     a denture puts the tooth back in the item's shade (with "Decide later"
 *     or no shade: in the natural shade after whitening);
 *   - an implant with nothing on it yet leaves the tooth as it is (a gap
 *     stays a gap while it heals); fillings, inlays and root canals change
 *     nothing seen from the front; guards, trays, wax-ups and frameworks are
 *     not drawn.
 * Primary teeth are not drawn.
 */
import { DEFAULT_NATURAL_SHADE, shadeCode } from './shade'

export type SmileView = 'now' | 'after'

/** The 32 permanent teeth, FDI. */
export const SMILE_TEETH: readonly number[] = [1, 2, 3, 4].flatMap(q => [1, 2, 3, 4, 5, 6, 7, 8].map(n => q * 10 + n))

const UPPER = SMILE_TEETH.filter(t => t < 30)
const LOWER = SMILE_TEETH.filter(t => t > 30)

/** Restorations that are the tooth seen from the front. */
const REPLACING = new Set(['crown', 'partial_crown', 'veneer', 'temporary', 'bridge', 'implant_crown', 'implant_bridge', 'denture_full', 'denture_partial'])

/** One plan item, as the illustration reads it. */
export interface SmileItem {
  teeth: readonly number[]
  arch: 'upper' | 'lower' | 'both' | null
  /** The service's mark on the map. */
  mark: 'restoration' | 'extraction' | 'implant' | 'surface' | 'none'
  /** The item's kind of restoration (its case item's, else its service's); null: none. */
  restoration: string | null
  /** The item's shade; null with "Decide later" or none set. */
  shade: string | null
  /** A service ticked "Whitening": its shade is the target for the natural teeth. */
  whitening: boolean
}

export interface SmileTooth {
  fdi: number
  /** Drawn; false: a gap. */
  shown: boolean
  /** The shade it is drawn in (a code of the shade table). */
  shade: string
  /** Planned work in this option (After only). */
  planned: boolean
}

export interface SmileTeethInput {
  view: SmileView
  /** The mouth record's missing teeth today. */
  missingToday: readonly number[]
  /** The mouth record's natural shade; null: none recorded (A3 is drawn). */
  natural: string | null
  items: readonly SmileItem[]
}

function archTeeth(arch: SmileItem['arch']): readonly number[] {
  return arch === 'upper' ? UPPER : arch === 'lower' ? LOWER : arch === 'both' ? SMILE_TEETH : []
}

export function smileTeeth(a: SmileTeethInput): SmileTooth[] {
  const natural = shadeCode(a.natural) ?? DEFAULT_NATURAL_SHADE
  const gap = new Set(a.missingToday)
  const teeth = new Map<number, SmileTooth>(SMILE_TEETH.map(fdi => [fdi, { fdi, shown: !gap.has(fdi), shade: natural, planned: false }]))
  if (a.view === 'now') return [...teeth.values()]

  for (const item of a.items) {
    if (item.mark !== 'extraction') continue
    for (const fdi of item.teeth) {
      const t = teeth.get(fdi)
      if (t) { t.shown = false; t.planned = true }
    }
  }
  const whitened = a.items.filter(i => i.whitening).map(i => shadeCode(i.shade)).find((s): s is string => !!s) ?? null
  const after = whitened ?? natural
  if (whitened) for (const t of teeth.values()) t.shade = whitened

  for (const item of a.items) {
    if (item.mark === 'extraction' || !item.restoration || !REPLACING.has(item.restoration)) continue
    const on = item.teeth.length
      ? item.teeth
      : item.restoration === 'denture_partial'
        ? archTeeth(item.arch).filter(fdi => !teeth.get(fdi)?.shown)
        : archTeeth(item.arch)
    const shade = shadeCode(item.shade) ?? after
    for (const fdi of on) {
      const t = teeth.get(fdi)
      if (t) { t.shown = true; t.shade = shade; t.planned = true }
    }
  }
  return [...teeth.values()]
}

/** A short key of what is drawn: two pictures with the same key are the same picture. */
export function smileTeethKey(teeth: readonly SmileTooth[]): string {
  return teeth.map(t => (t.shown ? `${t.fdi}${t.shade}` : `${t.fdi}-`)).join(' ')
}
