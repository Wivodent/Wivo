/**
 * The Visits & payment board (docs/PLAN-TREATMENT-PLAN.md 6.3 step 5, 8.4):
 * the visits of the chosen option and the work at each, as the doctor edits
 * them after Auto-split. Pure: no React, no database.
 *
 * - Auto-split is splitIntoVisits over the clinic's own steps; this keeps the
 *   step ids it already had, so a saved step is updated, not made twice.
 * - The doctor moves a piece of work to another visit, adds a visit, changes
 *   a day, a time or a length. A move is NEVER refused: a step placed earlier
 *   than the step before it plus its wait is only MARKED (earlyMarks).
 * - The schedule is paymentSchedule over the board's visits in the order of
 *   their day, as the database's twin reads them (sql/178).
 *
 * The doctor decides the treatment; Wivo only adds up prices and times.
 */
import type { PlanStepKind } from './types'
import type { PlanStepRef, PlanVisitDraft } from './split'
import { addDays, addWorkingDays, workingDayFrom } from './calendar'

export interface BoardStep {
  id: string
  itemId: string
  /** 0-based index into the price list entry's steps. */
  stepNo: number
  title: string
  kind: PlanStepKind
  chairMin: number
  /** The item's price falls due at this step (some of it: `payPct`). */
  bills: boolean
  /** The share of the item's price paid at this step, % ("Paid here"): the price list's default, changed per plan. */
  payPct?: number
  /** The wait before this step after the one before it: days, and whether they are the lab's working days. */
  waitDays: number
  waitLab: boolean
  /** The unit the clinic gave the wait (hours: the same day), for "after 3 months"; absent: days. */
  waitUnit?: 'hours' | 'days' | 'weeks' | 'months'
  waitN?: number
  /** The clinic's calendar visit type of this step. */
  visitType?: string | null
  /** A partner's lab work and no partner picked: the wait "depends on the partner". */
  partnerWait?: boolean
  /** The visit it is placed at; null: at no visit yet. */
  visitId: string | null
}

export interface BoardVisit {
  id: string
  seq: number
  kind: PlanStepKind
  /** 'YYYY-MM-DD' */
  day: string
  /** 'HH:MM' in the clinic's own clock; null until the doctor gives one (accepting needs it). */
  time: string | null
  chairMin: number
  /** The booked visit in the calendar, once accepted (or kept from the version before). */
  bookedId: string | null
  /** The clinic's calendar visit type it is booked as (from its steps); null: the kind's mapping in the plan settings. */
  visitType?: string | null
}

export interface VisitBoard {
  visits: BoardVisit[]
  steps: BoardStep[]
}

export const emptyBoard = (): VisitBoard => ({ visits: [], steps: [] })

/** A board step from a step the split placed. */
function stepOfRef(s: PlanStepRef, id: string, visitId: string | null): BoardStep {
  return {
    id, itemId: s.itemId, stepNo: s.stepNo, title: s.title, kind: s.kind, chairMin: s.chairMin, bills: s.bills, payPct: s.payPct,
    waitDays: s.wait?.days ?? 0, waitLab: s.wait?.lab ?? false,
    ...(s.wait?.unit && s.wait.unit !== 'days' ? { waitUnit: s.wait.unit, waitN: s.wait.n } : {}),
    visitType: s.visitType ?? null,
    ...(s.partnerWait ? { partnerWait: true } : {}),
    visitId,
  }
}

const key = (itemId: string, stepNo: number): string => `${itemId}:${stepNo}`

/** The kind of the steps with the most chair time (the chip colour, the visit type). */
export function mainKindOf(steps: readonly Pick<BoardStep, 'kind' | 'chairMin'>[]): PlanStepKind {
  const minutes = new Map<PlanStepKind, number>()
  for (const s of steps) minutes.set(s.kind, (minutes.get(s.kind) ?? 0) + s.chairMin)
  let main: PlanStepKind = steps[0]?.kind ?? 'other'
  for (const [k, m] of minutes) if (m > (minutes.get(main) ?? 0)) main = k
  return main
}

/** The visits in the order of their day (then their number), numbered 1, 2, 3 ... */
export function ordered(board: VisitBoard): VisitBoard {
  const visits = [...board.visits]
    .sort((a, b) => a.day.localeCompare(b.day) || a.seq - b.seq)
    .map((v, i) => ({ ...v, seq: i + 1 }))
  return { ...board, visits }
}

/**
 * A board from Auto-split. A step already on the board (the same item and
 * step) keeps its id; a visit gets a new one.
 */
export function boardFromSplit(split: readonly PlanVisitDraft[], newId: () => string, keep?: VisitBoard): VisitBoard {
  const ids = new Map((keep?.steps ?? []).map(s => [key(s.itemId, s.stepNo), s.id]))
  const visits: BoardVisit[] = []
  const steps: BoardStep[] = []
  for (const v of split) {
    const id = newId()
    visits.push({ id, seq: v.seq, kind: v.kind, day: v.day, time: null, chairMin: v.chairMin, bookedId: null, visitType: v.visitType ?? null })
    for (const s of v.steps) steps.push(stepOfRef(s, ids.get(key(s.itemId, s.stepNo)) ?? newId(), id))
  }
  return ordered({ visits, steps })
}

/**
 * Items the board does not have yet (added in the builder after the split):
 * their steps, at no visit, for the doctor to place or to Auto-split again.
 */
export function withMissingItems(board: VisitBoard, missing: readonly PlanVisitDraft[], newId: () => string): VisitBoard {
  const have = new Set(board.steps.map(s => s.itemId))
  const extra: BoardStep[] = missing.flatMap(v => v.steps)
    .filter(s => !have.has(s.itemId))
    .map(s => stepOfRef(s, newId(), null))
  return extra.length ? { ...board, steps: [...board.steps, ...extra] } : board
}

/** Steps of items no longer in the option (removed in the builder) leave the board. */
export function withoutGoneItems(board: VisitBoard, itemIds: ReadonlySet<string>): VisitBoard {
  const steps = board.steps.filter(s => itemIds.has(s.itemId))
  return steps.length === board.steps.length ? board : { ...board, steps }
}

/**
 * A piece of work moved to another visit (or off every visit). The chair
 * times follow it; the visits' kinds are worked out again. Never refused.
 */
export function moveStep(board: VisitBoard, stepId: string, toVisitId: string | null): VisitBoard {
  const step = board.steps.find(s => s.id === stepId)
  if (!step || step.visitId === toVisitId) return board
  if (toVisitId !== null && !board.visits.some(v => v.id === toVisitId)) return board
  const from = step.visitId
  const steps = board.steps.map(s => (s.id === stepId ? { ...s, visitId: toVisitId } : s))
  const visits = board.visits.map(v => {
    if (v.id !== from && v.id !== toVisitId) return v
    const at = steps.filter(s => s.visitId === v.id)
    const chairMin = Math.max(0, v.id === from ? v.chairMin - step.chairMin : v.chairMin + step.chairMin)
    return { ...v, chairMin, kind: at.length ? mainKindOf(at) : v.kind }
  })
  return { visits, steps }
}

/** "+ Visit": an empty visit on this day, numbered in the order of the days. */
export function addVisit(board: VisitBoard, day: string, newId: () => string): VisitBoard {
  return ordered({ ...board, visits: [...board.visits, { id: newId(), seq: board.visits.length + 1, kind: 'other', day, time: null, chairMin: 0, bookedId: null }] })
}

/** An empty visit removed; a visit with work on it stays (its work is moved first). */
export function removeVisit(board: VisitBoard, visitId: string): VisitBoard {
  if (board.steps.some(s => s.visitId === visitId)) return board
  return ordered({ ...board, visits: board.visits.filter(v => v.id !== visitId) })
}

export function setVisit(board: VisitBoard, visitId: string, patch: Partial<Pick<BoardVisit, 'day' | 'time' | 'chairMin'>>): VisitBoard {
  const visits = board.visits.map(v => (v.id === visitId ? { ...v, ...patch } : v))
  return patch.day !== undefined ? ordered({ ...board, visits }) : { ...board, visits }
}

/** The step before this one of the same item (the highest step number below it). */
function before(board: VisitBoard, step: BoardStep): BoardStep | undefined {
  let found: BoardStep | undefined
  for (const s of board.steps) {
    if (s.itemId === step.itemId && s.stepNo < step.stepNo && (!found || s.stepNo > found.stepNo)) found = s
  }
  return found
}

/** The earliest day a step may be on: the day of the step before it plus its wait (lab waits in working days). */
export function earliestDay(board: VisitBoard, step: BoardStep, closedDays: readonly string[] = []): string | null {
  const prev = before(board, step)
  const prevDay = prev?.visitId ? board.visits.find(v => v.id === prev.visitId)?.day : undefined
  if (!prevDay) return null
  const closed = new Set(closedDays)
  return step.waitLab
    ? addWorkingDays(prevDay, step.waitDays, closed)
    : step.waitDays > 0 ? workingDayFrom(addDays(prevDay, step.waitDays), closed) : prevDay
}

/**
 * The steps placed "earlier than the step before it plus its wait": marked
 * for the doctor, never blocked (6.3 step 5). The ids.
 */
export function earlyMarks(board: VisitBoard, closedDays: readonly string[] = []): Set<string> {
  const marked = new Set<string>()
  for (const s of board.steps) {
    if (!s.visitId) continue
    const day = board.visits.find(v => v.id === s.visitId)?.day
    const earliest = earliestDay(board, s, closedDays)
    if (day && earliest && day < earliest) marked.add(s.id)
  }
  return marked
}

/** The board as the schedule reads it: the visits in the order of their day, each with its steps. */
export function splitOf(board: VisitBoard): PlanVisitDraft[] {
  return ordered(board).visits.map(v => ({
    seq: v.seq, day: v.day, chairMin: v.chairMin, kind: v.kind,
    steps: board.steps.filter(s => s.visitId === v.id).map((s): PlanStepRef => ({
      itemId: s.itemId, stepNo: s.stepNo, title: s.title, kind: s.kind, chairMin: s.chairMin, bills: s.bills, payPct: s.payPct,
      wait: s.waitDays > 0 ? { days: s.waitDays, lab: s.waitLab } : null,
    })),
  }))
}

/** What stops accepting, as the database checks it: no visit, a visit with no time, work at no visit. */
export function boardProblems(board: VisitBoard): { noVisits: boolean; untimed: number; unplaced: number } {
  return {
    noVisits: board.visits.length === 0,
    untimed: board.visits.filter(v => !v.time).length,
    unplaced: board.steps.filter(s => !s.visitId || !board.visits.some(v => v.id === s.visitId)).length,
  }
}

export interface WaitInfo { days: number; lab: boolean; unit?: BoardStep['waitUnit']; n?: number; partner?: boolean }

/** The longest wait before a visit's work, for "after 90 days" / "after 3 months" / "depends on the partner" under its date. */
export function waitBefore(board: VisitBoard, visitId: string): WaitInfo | null {
  let longest: WaitInfo | null = null
  for (const s of board.steps) {
    if (s.visitId !== visitId) continue
    if (s.partnerWait) return { days: s.waitDays, lab: true, partner: true }
    const hours = s.waitUnit === 'hours'
    if ((s.waitDays > 0 || hours) && (!longest || s.waitDays > longest.days)) {
      longest = { days: s.waitDays, lab: s.waitLab, ...(s.waitUnit ? { unit: s.waitUnit, n: s.waitN } : {}) }
    }
  }
  return longest
}

/** A step's share of its item's price, %: its own, else all of it where it bills (saved before "Paid here" %). */
export const stepPayPct = (s: Pick<BoardStep, 'payPct' | 'bills'>): number =>
  typeof s.payPct === 'number' && Number.isFinite(s.payPct) ? Math.min(Math.max(s.payPct, 0), 100) : s.bills ? 100 : 0

/** "Paid here" changed for one step of the plan (D1): the share of its item's price, %. */
export function setStepPay(board: VisitBoard, stepId: string, pct: number): VisitBoard {
  const p = Number.isFinite(pct) ? Math.min(Math.max(Math.round(pct * 100) / 100, 0), 100) : 0
  return { ...board, steps: board.steps.map(s => (s.id === stepId ? { ...s, payPct: p, bills: p > 0 } : s)) }
}

/** The items whose steps' "Paid here" do not add up to 100 % (D1): their ids and the sum. */
export function payProblems(board: VisitBoard): { itemId: string; sum: number }[] {
  const sums = new Map<string, number>()
  for (const s of board.steps) sums.set(s.itemId, Math.round(((sums.get(s.itemId) ?? 0) + stepPayPct(s)) * 100) / 100)
  return [...sums].filter(([, sum]) => Math.round(sum * 100) !== 100 * 100).map(([itemId, sum]) => ({ itemId, sum }))
}
