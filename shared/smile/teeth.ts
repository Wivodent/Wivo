/**
 * Smile preview v1 (Kevin, 2026-12-04): each tooth of the illustration, Now
 * or After an option. Only what the doctor already chose: nothing here adds
 * work, marks a tooth as needing anything or picks a shade (Wivo is not a
 * medical device).
 *
 * Now: every tooth the mouth record has, in the patient's natural shade (the
 *   mouth record's, A3 when none is recorded); a missing tooth is a gap.
 * After (S3, Kevin 2026-12-04: "the items' shades, the rest natural"): as
 * Now, then
 *   - a planned extraction is a gap, unless the option replaces the tooth;
 *   - a whitening item (a service ticked "Whitening" in the price list) sets
 *     the natural teeth to its shade (the whitening target);
 *   - a crown, veneer, bridge (its pontics too), implant crown or bridge, a
 *     denture, or any treatment marked as a restoration with no kind set in
 *     the price list, puts the tooth back in the item's shade (with "Decide
 *     later" or no shade: in the natural shade after whitening);
 *   - any other treatment on a tooth that is there (a filling, an inlay ...)
 *     draws it in the item's shade when it has one;
 *   - an implant with nothing on it yet leaves the tooth as it is (a gap
 *     stays a gap while it heals); guards, splints, trays, wax-ups and
 *     frameworks are not drawn.
 * v1 drew only the replacing kinds: a plan of fillings, or of treatments
 * whose service had no kind of restoration, looked the same Now and After.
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
/** Not the teeth: appliances and lab aids, never drawn. */
const NOT_DRAWN = new Set(['guard', 'night_guard', 'splint', 'tray', 'surgical_guide', 'wax_up', 'smile_design', 'framework', 'bar', 'implant'])

/** Whether the item is the tooth itself after the work (it brings back a missing one). */
const replaces = (i: SmileItem): boolean =>
  (i.restoration != null && REPLACING.has(i.restoration))
  || (i.mark === 'restoration' && (i.restoration == null || i.restoration === 'other' || i.restoration === 'single'))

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
  /** Its incisal and cervical shades (the builder's Incisal and Cervical); null or absent: none. */
  incisal?: string | null
  cervical?: string | null
  /** A service ticked "Whitening": its shade is the target for the natural teeth. */
  whitening: boolean
}

export interface SmileTooth {
  fdi: number
  /** Drawn; false: a gap. */
  shown: boolean
  /** The shade it is drawn in (a code of the shade table). */
  shade: string
  /** The incisal and cervical thirds' shades (codes); null: drawn from the base (bluish-grey at the edge, warmer at the neck). */
  incisal?: string | null
  cervical?: string | null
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
    if (item.mark === 'extraction' || item.whitening || (item.restoration != null && NOT_DRAWN.has(item.restoration))) continue
    const own = shadeCode(item.shade)
    if (replaces(item)) {
      const on = item.teeth.length
        ? item.teeth
        : item.restoration === 'denture_partial'
          ? archTeeth(item.arch).filter(fdi => !teeth.get(fdi)?.shown)
          : archTeeth(item.arch)
      for (const fdi of on) {
        const t = teeth.get(fdi)
        if (t) { t.shown = true; t.shade = own ?? after; t.planned = true; thirds(t, item) }
      }
    } else if (own) {
      // A treatment on a tooth that is there, with a shade: the tooth in it. A gap stays a gap.
      for (const fdi of item.teeth) {
        const t = teeth.get(fdi)
        if (t?.shown) { t.shade = own; t.planned = true; thirds(t, item) }
      }
    }
  }
  return [...teeth.values()]
}

/** The item's incisal and cervical shades on the tooth, when it has them and they are shades the table knows. */
function thirds(t: SmileTooth, item: SmileItem): void {
  const inc = shadeCode(item.incisal)
  const cer = shadeCode(item.cervical)
  if (inc) t.incisal = inc; else delete t.incisal
  if (cer) t.cervical = cer; else delete t.cervical
}

/** A short key of what is drawn: two pictures with the same key are the same picture. */
export function smileTeethKey(teeth: readonly SmileTooth[]): string {
  return teeth.map(t => (t.shown ? `${t.fdi}${t.shade}${t.incisal ? `i${t.incisal}` : ''}${t.cervical ? `c${t.cervical}` : ''}` : `${t.fdi}-`)).join(' ')
}
