/**
 * What every tooth on a case chart shows, worked out once for both drawings
 * (the mouth map and the small-screen square chart): the item it belongs to,
 * the appliances over it, pontic, missing, implant, screw access, and the
 * words a screen reader says for it.
 */
import {
  ALL_TEETH, OVERLAY, JOINED, teethOf, ponticsOf, implantsOf, hasScrewAccess, restorationLabel,
  type CaseItem, type CaseState,
} from '@shared/case'
import { t } from '@/lib/i18n'

export interface ToothState {
  owner: CaseItem | null
  overlays: CaseItem[]
  color: string | null
  pontic: boolean
  missing: boolean
  implant: boolean
  screw: boolean
}

export function chartModel(kase: CaseState, colors: Map<string, string>): Map<number, ToothState> {
  const m = new Map<number, ToothState>()
  for (const tooth of ALL_TEETH) m.set(tooth, { owner: null, overlays: [], color: null, pontic: false, missing: kase.missing.includes(tooth), implant: false, screw: false })
  for (const item of kase.items) {
    const over = OVERLAY.has(item.restoration ?? 'other')
    for (const tooth of teethOf(item)) {
      const e = m.get(tooth)
      if (!e) continue
      if (over) { e.overlays.push(item); continue }
      e.owner = item
      e.color = colors.get(item.id) ?? '#64748b'
      e.pontic = ponticsOf(item).includes(tooth)
      e.implant = implantsOf(item).includes(tooth)
      e.screw = hasScrewAccess(item, tooth)
    }
  }
  return m
}

/** The two teeth are neighbours in one bridge, implant bridge or bar: the colour of their connector, else null. */
export function connectorColor(model: Map<number, ToothState>, a: number, b: number): string | null {
  const owner = model.get(a)?.owner
  if (!owner || !JOINED.has(owner.restoration ?? 'other')) return null
  return model.get(b)?.owner?.id === owner.id ? model.get(a)!.color : null
}

/** What a screen reader says for a tooth: its number, its work, its marks, selected. */
export function toothLabel(tooth: number, s: ToothState, selected: boolean): string {
  return [
    t('caseChart.tooth', { tooth }),
    s.owner ? restorationLabel(s.owner.restoration ?? 'other') : null,
    s.owner?.materjal ?? null,
    s.pontic ? t('icon.pontic') : null,
    s.missing ? t('case.r.missing') : null,
    s.implant ? t('caseChart.onImplant') : null,
    ...s.overlays.map(o => restorationLabel(o.restoration ?? 'other')),
    selected ? t('caseChart.selected') : null,
  ].filter(Boolean).join(', ')
}
