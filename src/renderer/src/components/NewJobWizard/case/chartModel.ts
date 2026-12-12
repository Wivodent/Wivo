/**
 * What every tooth on a case chart shows, worked out once for both drawings
 * (the mouth map and the small-screen square chart): the item it belongs to,
 * the appliances over it, pontic, missing, implant, screw access, and the
 * words a screen reader says for it.
 */
import {
  ALL_TEETH, OVERLAY, UNDER, JOINED, teethOf, ponticsOf, implantsOf, hasScrewAccess, restorationLabel,
  type CaseItem, type CaseState,
} from '@shared/case'
import type { PlanMark } from '@shared/portal/publicService'
import { t } from '@/lib/i18n'

/**
 * The treatment plan's layer (docs/PLAN-TREATMENT-PLAN.md 7): what the doctor
 * planned, drawn over what exists. "Today" draws no plan; "Plan on top" draws
 * the planned teeth dashed in their colour over today's solid state, an
 * extraction as a red cross; "Only plan" draws the planned work as the case.
 * A map without a layer is drawn exactly as before.
 */
export const PLAN_VIEWS = ['today', 'plan', 'only'] as const
export type PlanView = (typeof PLAN_VIEWS)[number]

export interface PlanLayer {
  view: PlanView
  /** The planned work as case items: drawn as the case in "Only plan". */
  kase: CaseState
  colors: Map<string, string>
  /** Each planned tooth: how it is marked and in which colour. */
  marks: Map<number, { mark: PlanMark; color: string }>
}

/**
 * The patient's earlier work (Add Job and Edit job, case/caseHistory): the
 * patient card's mouth today, drawn faded under the case on every tooth the
 * case leaves free. What the case has on a tooth is drawn over it as always.
 * A map without it is drawn exactly as before.
 */
export interface HistoryLayer {
  kase: CaseState
  colors: Map<string, string>
}

/** What a screen reader says for a tooth's earlier work ("earlier: Crown"), or null. */
export function historyLabel(s: ToothState | undefined): string | null {
  if (!s) return null
  if (s.owner) return t('caseHistory.earlierOn', { what: restorationLabel(s.owner.restoration ?? 'other') })
  return s.missing ? t('caseHistory.earlierOn', { what: t('case.r.missing') }) : null
}

/** Red, for the extraction cross (also in the builder's legend). */
export const EXTRACTION_RED = '#dc2626'

export interface ToothState {
  owner: CaseItem | null
  overlays: CaseItem[]
  /** The bars under the tooth (docs/PLAN-FRAMEWORK.md §4.4): drawn as a line under it, never its owner. */
  bars: CaseItem[]
  color: string | null
  pontic: boolean
  missing: boolean
  implant: boolean
  screw: boolean
}

export function chartModel(kase: CaseState, colors: Map<string, string>): Map<number, ToothState> {
  const m = new Map<number, ToothState>()
  for (const tooth of ALL_TEETH) m.set(tooth, { owner: null, overlays: [], bars: [], color: null, pontic: false, missing: kase.missing.includes(tooth), implant: false, screw: false })
  for (const item of kase.items) {
    const over = OVERLAY.has(item.restoration ?? 'other')
    const under = !!item.framework || UNDER.has(item.restoration ?? 'other')
    for (const tooth of teethOf(item)) {
      const e = m.get(tooth)
      if (!e) continue
      if (under) { e.bars.push(item); continue }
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

/**
 * A bar's line under its teeth (docs/PLAN-FRAMEWORK.md §5.2): on one row of
 * the chart, every shown tooth from its first to its last (a gap in its items
 * is crossed: the bar is one piece), in the row's order.
 */
export interface BarLine {
  bar: CaseItem
  teeth: number[]
}

export function barLines(kase: CaseState, row: readonly number[]): BarLine[] {
  const out: BarLine[] = []
  for (const bar of kase.items) {
    if (!bar.framework && !UNDER.has(bar.restoration ?? 'other')) continue
    const at = teethOf(bar).map(t => row.indexOf(t)).filter(i => i >= 0)
    if (at.length === 0) continue
    out.push({ bar, teeth: row.slice(Math.min(...at), Math.max(...at) + 1) as number[] })
  }
  return out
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
