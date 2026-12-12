/**
 * D2, part (b) (docs/OPEN-QUESTIONS.md 42, Kevin 2026-12-04): a treatment's
 * price includes its visits. A separate visit or consultation item at a visit
 * where a treatment of the plan is done is shown as "Already included in
 * <treatment>": a warning only, the doctor decides.
 */
import type { PublicService } from '../portal/publicService'
import type { VisitBoard } from './visitBoard'
import type { PlanVisitDraft } from './split'

/**
 * A visit or consultation service: draws nothing on the mouth map, makes no
 * job (no restoration, no work type), has at most one step, and that step is
 * a check or other.
 */
export function isVisitService(s: PublicService | undefined): boolean {
  const p = s?.raviplaan
  if (!s || !p) return false
  if (p.marks !== 'none' || p.restoration || p.workType) return false
  const samm = s.samm ?? []
  if (samm.length > 1) return false
  const kind = samm[0]?.liik
  return !kind || kind === 'check' || kind === 'other'
}

export interface IncludedVisitWarning {
  /** The visit item that is already included. */
  itemId: string
  /** The treatment it is included in (the first at that visit). */
  inItemId: string
  inServiceId: string
}

/**
 * The visit items that share a board visit with a treatment that is not one.
 * Each visit item is named once, with the first treatment at its first such visit.
 */
export function includedVisitWarnings(
  board: { visits: readonly Pick<VisitBoard['visits'][number], 'id' | 'seq'>[]; steps: readonly Pick<VisitBoard['steps'][number], 'itemId' | 'visitId'>[] },
  items: readonly { id: string; service_id: string }[],
  services: readonly PublicService[],
): IncludedVisitWarning[] {
  const serviceOf = new Map(items.map(i => [i.id, i.service_id]))
  const visitItem = (itemId: string): boolean => isVisitService(services.find(s => s.id === serviceOf.get(itemId)))
  const out: IncludedVisitWarning[] = []
  const seen = new Set<string>()
  const visits = [...board.visits].sort((a, b) => a.seq - b.seq)
  for (const v of visits) {
    const here = board.steps.filter(s => s.visitId === v.id && serviceOf.has(s.itemId))
    const treatment = here.find(s => !visitItem(s.itemId))
    if (!treatment) continue
    for (const s of here) {
      if (seen.has(s.itemId) || !visitItem(s.itemId)) continue
      seen.add(s.itemId)
      out.push({ itemId: s.itemId, inItemId: treatment.itemId, inServiceId: serviceOf.get(treatment.itemId)! })
    }
  }
  return out
}

/** The same for the builder, from the automatic split (before the doctor has a board). */
export function includedVisitWarningsOfSplit(
  split: readonly PlanVisitDraft[],
  items: readonly { id: string; service_id: string }[],
  services: readonly PublicService[],
): IncludedVisitWarning[] {
  const board = {
    visits: split.map(v => ({ id: `v${v.seq}`, seq: v.seq })),
    steps: split.flatMap(v => v.steps.map(s => ({ itemId: s.itemId, visitId: `v${v.seq}` }))),
  }
  return includedVisitWarnings(board, items, services)
}
