/**
 * What a work type makes, and which work type makes a restoration.
 *
 * Old items have no `restoration`: it is worked out from their work type, in
 * this order, the first answer winning:
 *   1. the catalogue entry the type came from (`katalog`: crown-zirconia,
 *      implant-bridge, night-guard …);
 *   2. the type's own words, in et / en / ru / lv;
 *   3. its kind of teeth (`liik`: bridge, arch) and whether it sits on implants;
 *   4. else 'other'. Nothing is ever guessed beyond that.
 *
 * The other direction (a restoration → the clinic's work type) asks the
 * clinic's mapping first (Settings → Case setup), then the same classification
 * on each work type.
 */
import type { WorkType } from '../pricing/workTypes'
import { catalogueEntry } from '../pricing/workTypeCatalogue'
import type { CaseCatalog, MaterialCategory } from './catalog'
import type { Method, Restoration } from './types'

const BY_CATALOGUE: Record<string, Restoration> = {
  'crown-zirconia': 'crown', 'crown-metal-ceramic': 'crown', 'crown-temporary': 'temporary', 'telescopic-crown': 'crown',
  'post-core': 'other', 'inlay-onlay': 'inlay', filling: 'other', veneer: 'veneer',
  bridge: 'bridge', 'maryland-bridge': 'bridge',
  'crown-implant': 'implant_crown', 'implant-bridge': 'implant_bridge', 'implant-abutment': 'implant_crown', 'custom-abutment': 'implant_crown',
  'all-on-4': 'bar', 'all-on-4-bar': 'bar', 'all-on-5': 'bar', 'all-on-6': 'bar', 'hybrid-denture': 'bar', overdenture: 'denture_full',
  'surgical-guide': 'surgical_guide',
  'denture-full': 'denture_full', 'denture-partial': 'denture_partial', 'denture-immediate': 'denture_full',
  'night-guard': 'night_guard', 'retainer-removable': 'splint',
}

/** Words → restoration. Earlier rules win: "implant bridge" before "bridge", "partial denture" before "denture". */
const WORDS: [RegExp, Restoration][] = [
  [/all[\s-]?on|\bbar\b|riba|балк|sij/, 'bar'],
  [/implant\w*\s*(sild|bridge|мост|tilt)|(sild|bridge|мост|tilt)\w*\s*implant/, 'implant_bridge'],
  [/implant|имплант/, 'implant_crown'],
  [/osaprotees|partial\s*denture|частичн\w*\s*протез|бюгел|daļēj\w*\s*protēz/, 'denture_partial'],
  [/protees|denture|протез|protēz/, 'denture_full'],
  [/sild|bridge|мост|tilt/, 'bridge'],
  [/osakroon|partial\s*crown|overlay|частичн\w*\s*коронк|daļēj\w*\s*kron/, 'partial_crown'],
  [/onlay|онлей/, 'onlay'],
  [/inlay|вкладк|инлей|ielik/, 'inlay'],
  [/viniir|veneer|laminaat|laminate|винир|винир|venīr|lamināt/, 'veneer'],
  [/ajutine|temporary|provisional|временн|pagaidu/, 'temporary'],
  [/juhik|surgical\s*guide|guide|шаблон|šablon/, 'surgical_guide'],
  [/öökaitse|night\s*guard|kaitse|guard|капп|kap(e|i)/, 'night_guard'],
  [/lahas|splint|шина|šina/, 'splint'],
  [/lusikas|tray|ложк|karot/, 'tray'],
  [/vaha|wax|воск|vask/, 'wax_up'],
  [/smile|naeratus|улыбк|smaid/, 'smile_design'],
  [/kroon|crown|коронк|kron/, 'crown'],
]

/** What this work type makes. A framework type (WorkType.raam) makes bars under other items. */
export function restorationOfType(type: (Pick<WorkType, 'nimi' | 'katalog' | 'liik'> & Partial<Pick<WorkType, 'raam'>>) | null | undefined, onImplants = false): Restoration {
  if (!type) return 'other'
  if (type.raam === true) return 'framework'
  const fromCatalogue = type.katalog ? BY_CATALOGUE[type.katalog] : undefined
  if (fromCatalogue) return fromCatalogue
  const name = type.nimi.toLowerCase()
  for (const [re, r] of WORDS) {
    if (re.test(name)) {
      if (r === 'bridge' && onImplants) return 'implant_bridge'
      if (r === 'crown' && onImplants) return 'implant_crown'
      return r
    }
  }
  if (type.liik === 'bridge') return onImplants ? 'implant_bridge' : 'bridge'
  const entry = catalogueEntry(type.katalog)
  if (entry?.kind === 'guard') return 'night_guard'
  if (entry?.kind === 'denture') return 'denture_full'
  if (onImplants) return 'implant_crown'
  return 'other'
}

/**
 * Every active work type this kind can be: the clinic's mapping for it, then
 * the types that make it. Add Job offers the work type as a choice only when
 * there are several (Kevin, 2026-12-01: the kind chips and the dropdown both
 * said "Kroon"). Pure.
 */
export function workTypesForKind(
  restoration: Restoration,
  catalog: Pick<CaseCatalog, 'mapping'>,
  types: readonly WorkType[],
): string[] {
  const active = types.filter(t => !t.arhiivis)
  const out = new Set<string>()
  for (const r of catalog.mapping) if (r.restoration === restoration && active.some(t => t.nimi === r.workType)) out.add(r.workType)
  // A type of this kind by itself: not "anything on implants" (restorationOfType's fallback).
  for (const t of active) if (restorationOfType(t) === restoration) out.add(t.nimi)
  return [...out]
}

/**
 * The work type for a restoration: the clinic's mapping (most specific rule
 * first), then the first active type that makes it. Null: none does, and the
 * person picks one.
 */
export function workTypeFor(
  restoration: Restoration,
  material: { category?: MaterialCategory | null; method?: Method | null },
  catalog: Pick<CaseCatalog, 'mapping'>,
  types: readonly WorkType[],
): string | null {
  const active = types.filter(t => !t.arhiivis)
  const exists = (name: string) => active.some(t => t.nimi === name)
  const rules = catalog.mapping.filter(r => r.restoration === restoration && exists(r.workType))
  const score = (r: typeof rules[number]) => {
    if (r.category && r.category !== material.category) return -1
    if (r.method && r.method !== material.method) return -1
    return (r.category ? 2 : 0) + (r.method ? 1 : 0)
  }
  const best = rules.map(r => ({ r, s: score(r) })).filter(x => x.s >= 0).sort((a, b) => b.s - a.s)[0]
  if (best) return best.r.workType
  const onImplants = restoration === 'implant_crown' || restoration === 'implant_bridge' || restoration === 'bar'
  return active.find(t => restorationOfType(t, onImplants) === restoration)?.nimi ?? null
}
