/**
 * The Visits & payment board (shared/plan/visitBoard) and its rows in the
 * database (sql/177): treatment_plan_visits, treatment_plan_steps and
 * treatment_plan_payments. Pure: no React, no database.
 *
 * A visit's time is the clinic's own clock: the app writes `start` from the
 * day and the time on this computer (the clinic's), and the database sets the
 * day from it in the clinic's time zone.
 */
import {
  boardFromSplit, ordered, splitIntoVisits, withMissingItems, withoutGoneItems,
  type BoardStep, type BoardVisit, type PaymentSchedule, type PlanSettings, type PlanStepKind, type VisitBoard,
} from '@shared/plan'
import type { PublicService } from '@shared/portal/publicService'
import type { ItemDraft } from './planDraft'

export interface PlanVisitRow {
  id: string; org_id: string; plan_id: string; option_id: string; seq: number; kind: PlanStepKind
  day: string; start: string | null; chair_min: number; wait_note: string | null; visit_id: string | null
  /** sql/193: the clinic's calendar visit type; absent on a database before it. */
  visit_type?: string | null
}
export interface PlanStepRow {
  id: string; org_id: string; plan_id: string; item_id: string; step_no: number; title: string; kind: PlanStepKind
  chair_min: number; wait_days: number; wait_lab: boolean; plan_visit_id: string | null; bills: boolean; job_id: string | null
  /** sql/193: "Paid here" %, the wait's unit and number; absent on a database before it. */
  pay_pct?: number | string | null; wait_unit?: 'hours' | 'days' | 'weeks' | 'months' | null; wait_n?: number | null
}
export interface PlanPaymentRow {
  id: string; org_id: string; plan_id: string; seq: number; kind: 'deposit' | 'visit' | 'instalment' | 'all'
  plan_visit_id: string | null; due: string | null; amount: number | string; deposit_applied: number | string; invoice_id: string | null
  /** sql/198: the online booking fee credited on this row (the deposit's); absent before it. */
  fee_applied?: number | string
}

const pad = (n: number): string => String(n).padStart(2, '0')

/** 'HH:MM' on this computer's clock of a timestamp; null without one. */
export function timeOf(start: string | null | undefined): string | null {
  if (!start) return null
  const d = new Date(start)
  return Number.isNaN(d.getTime()) ? null : `${pad(d.getHours())}:${pad(d.getMinutes())}`
}

/** 'YYYY-MM-DD' and 'HH:MM' on this computer's clock as a timestamp; null without a valid time. */
export function startOf(day: string, time: string | null): string | null {
  if (!time || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time) || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return null
  const d = new Date(`${day}T${time}:00`)
  return Number.isNaN(d.getTime()) ? null : d.toISOString()
}

/** The board of one option, from its saved rows. */
export function boardFromRows(visits: readonly PlanVisitRow[], steps: readonly PlanStepRow[], optionId: string, itemIds: ReadonlySet<string>): VisitBoard {
  const mine = visits.filter(v => v.option_id === optionId)
  const visitIds = new Set(mine.map(v => v.id))
  const boardVisits: BoardVisit[] = mine.map(v => ({
    id: v.id, seq: v.seq, kind: v.kind, day: v.day, time: timeOf(v.start), chairMin: v.chair_min, bookedId: v.visit_id,
    visitType: v.visit_type ?? null,
  }))
  const boardSteps: BoardStep[] = steps.filter(s => itemIds.has(s.item_id)).map(s => ({
    id: s.id, itemId: s.item_id, stepNo: s.step_no, title: s.title, kind: s.kind, chairMin: s.chair_min, bills: s.bills,
    waitDays: s.wait_days, waitLab: s.wait_lab, visitId: s.plan_visit_id && visitIds.has(s.plan_visit_id) ? s.plan_visit_id : null,
    ...(s.pay_pct !== null && s.pay_pct !== undefined && s.pay_pct !== '' ? { payPct: Number(s.pay_pct) } : {}),
    ...(s.wait_unit && s.wait_unit !== 'days' ? { waitUnit: s.wait_unit, waitN: s.wait_n ?? undefined } : {}),
  }))
  return ordered({ visits: boardVisits, steps: boardSteps })
}

/**
 * The board an option opens with: its saved rows, with the items added since
 * (at no visit yet) and without the items removed; Auto-split when nothing is
 * saved yet.
 */
export function openingBoard(a: {
  visits: readonly PlanVisitRow[]; steps: readonly PlanStepRow[]; optionId: string; items: readonly ItemDraft[]
  services: readonly PublicService[]; settings: Pick<PlanSettings, 'planScanTogether' | 'planMaxVisitMin'>; start: string; closed: readonly string[]
  newId: () => string
}): { board: VisitBoard; fresh: boolean } {
  const ids = new Set(a.items.map(i => i.id))
  const saved = boardFromRows(a.visits, a.steps, a.optionId, ids)
  if (saved.visits.length === 0 && saved.steps.length === 0) {
    return { board: boardFromSplit(splitIntoVisits(a.items, a.services, a.settings, a.start, a.closed), a.newId), fresh: true }
  }
  const missing = a.items.filter(i => !saved.steps.some(s => s.itemId === i.id))
  const withNew = missing.length ? withMissingItems(saved, splitIntoVisits(missing, a.services, a.settings, a.start, a.closed), a.newId) : saved
  return { board: withoutGoneItems(withNew, ids), fresh: false }
}

/**
 * Save draft's rows: the visits (with their times), then the steps. `extras`:
 * the database has sql/193's columns (the visit type, "Paid here" %, the
 * wait's unit); without them nothing is sent it lacks.
 */
export function rowsOfBoard(board: VisitBoard, ids: { orgId: string; planId: string; optionId: string }, waitNote: (visitId: string) => string | null, extras = false) {
  const visits = ordered(board).visits.map(v => ({
    id: v.id, org_id: ids.orgId, plan_id: ids.planId, option_id: ids.optionId, seq: v.seq, kind: v.kind, day: v.day,
    start: startOf(v.day, v.time), chair_min: Math.max(0, Math.min(600, Math.round(v.chairMin))), wait_note: waitNote(v.id),
    ...(extras ? { visit_type: v.visitType?.trim().slice(0, 80) || null } : {}),
  }))
  const steps = board.steps.map(s => ({
    id: s.id, org_id: ids.orgId, plan_id: ids.planId, item_id: s.itemId, step_no: s.stepNo, title: s.title.slice(0, 200), kind: s.kind,
    chair_min: Math.max(0, Math.min(600, Math.round(s.chairMin))), wait_days: Math.max(0, Math.round(s.waitDays)), wait_lab: s.waitLab,
    plan_visit_id: s.visitId, bills: s.bills,
    ...(extras ? {
      pay_pct: typeof s.payPct === 'number' ? s.payPct : null,
      wait_unit: s.waitUnit ?? (s.waitDays > 0 ? 'days' : null),
      wait_n: s.waitUnit ? s.waitN ?? null : s.waitDays > 0 ? s.waitDays : null,
    } : {}),
  }))
  return { visits, steps }
}

/** The draft schedule's rows (accepting replaces them with the database's own, sql/178). */
export function paymentRowsOf(schedule: PaymentSchedule, board: VisitBoard, ids: { orgId: string; planId: string }) {
  const bySeq = new Map(ordered(board).visits.map(v => [v.seq, v.id]))
  return schedule.rows.map(r => ({
    org_id: ids.orgId, plan_id: ids.planId, seq: r.seq, kind: r.kind,
    plan_visit_id: r.visitSeq !== null ? bySeq.get(r.visitSeq) ?? null : null,
    due: r.due, amount: r.amount, deposit_applied: r.depositApplied,
  }))
}
