/**
 * "Make jobs" at the scan visit (docs/PLAN-TREATMENT-PLAN.md 8.4): which
 * visits offer it and which jobs each visit's work already has, from the
 * plan's saved steps (sql/177 treatment_plan_steps.job_id). Pure: no React,
 * no database, no settings (PlanVisitsStep reads it; PlanJobs, with Add Job,
 * is loaded only when opened).
 */
import type { PublicService } from '@shared/portal/publicService'
import { jobItemsAt, jobStartStep, type PlanJobItem, type VisitBoard } from '@shared/plan'
import type { ItemDraft } from './planDraft'
import type { PlanStepRow } from './planBoardRows'

/** The plan's items as the job grouping reads them: the map mark from the price list. */
export function jobItemsOf(items: readonly ItemDraft[], services: readonly PublicService[]): PlanJobItem[] {
  const byId = new Map(services.map(s => [s.id, s]))
  return items.map(i => ({
    id: i.id, teeth: i.teeth, made_by: i.made_by, partner_org: i.partner_org, case_item: i.case_item,
    shade: i.shade, shade_later: i.shade_later, lab_note: i.lab_note, mark: byId.get(i.service_id)?.raviplaan?.marks,
  }))
}

/** Each item's job, where its start step at this visit already has one (link_plan_job). */
export function linkedJobs(board: VisitBoard, rows: readonly PlanStepRow[], items: readonly PlanJobItem[], visitId: string): Map<string, string> {
  const jobOf = new Map(rows.map(r => [r.id, r.job_id]))
  const out = new Map<string, string>()
  for (const i of items) {
    const start = jobStartStep(board, i.id, visitId)
    const job = start ? jobOf.get(start.id) : null
    if (job) out.set(i.id, job)
  }
  return out
}

/** The visits where lab work starts that has no job yet: "Make jobs" is offered there. */
export function visitsToMakeJobs(board: VisitBoard, rows: readonly PlanStepRow[], items: readonly PlanJobItem[]): Set<string> {
  const out = new Set<string>()
  for (const v of board.visits) {
    const here = jobItemsAt(board, items, v.id)
    const linked = linkedJobs(board, rows, here, v.id)
    if (here.some(i => !linked.has(i.id))) out.add(v.id)
  }
  return out
}

/** The jobs made from each visit's work, for "-> Job ..." on the visit. */
export function jobsByVisit(board: VisitBoard, rows: readonly PlanStepRow[], items: readonly PlanJobItem[]): Map<string, string[]> {
  const out = new Map<string, string[]>()
  for (const v of board.visits) {
    const jobs = [...new Set(linkedJobs(board, rows, jobItemsAt(board, items, v.id), v.id).values())]
    if (jobs.length) out.set(v.id, jobs)
  }
  return out
}
