/**
 * Splitting an option into visits, and its estimate (docs/PLAN-TREATMENT-PLAN.md
 * 6.2 and 6.3). Calendar arithmetic over the CLINIC'S OWN steps: the steps,
 * chair times and waits of each treatment are its entries in the patient
 * price list (`samm`). Wivo ships none: a treatment without steps is one
 * visit, and an option whose treatments have no steps is one visit.
 *
 * 1. Each item's steps come from its price-list entry, in order.
 * 2. A step's earliest day is the previous step's day plus its wait
 *    (`ootaegPaevad`, calendar days), or, for a step that waits for the lab
 *    (`ootabLaborit`), plus the material's lab days and extra days, in
 *    working days. A day off moves it to the next working day.
 * 3. Steps are placed in order of earliest day. A step joins the visit on
 *    that day while the visit's chair time stays within `planMaxVisitMin`;
 *    otherwise it starts a new visit (on the next working day with no visit
 *    when that day already has a full one).
 * 4. With `planScanTogether`, every scan of the option waits for the latest
 *    one and they share one visit: one scan session covers the mouth.
 *
 * The doctor then moves steps between visits by hand (release 3): a move is
 * never blocked, only marked.
 */
import type { PublicService } from '../portal/publicService'
import type { PlanItemLike, PlanSettings, PlanStepKind } from './types'
import { addDays, addWorkingDays, daysBetween, workingDayFrom } from './calendar'

/** One step of one item, as the split places it. */
export interface PlanStepRef {
  itemId: string
  /** 0-based index into the entry's `samm`; 0 for a treatment with no steps. */
  stepNo: number
  title: string
  kind: PlanStepKind
  chairMin: number
  /** The item's price falls due at this step. */
  bills: boolean
  /** What it waited for after the previous step: days, and whether that was the lab. */
  wait: { days: number; lab: boolean } | null
}

export interface PlanVisitDraft {
  seq: number
  day: string
  chairMin: number
  /** The kind of the step with the most chair time (the chip colour, the visit type). */
  kind: PlanStepKind
  steps: PlanStepRef[]
}

interface Resolved {
  title: string
  kind: PlanStepKind
  chairMin: number
  bills: boolean
  waitDays: number
  waitsForLab: boolean
}

const nonNeg = (n: unknown): number => (typeof n === 'number' && Number.isFinite(n) && n > 0 ? Math.round(n) : 0)

/** An item's steps from its price-list entry; one empty step when it has none. */
export function stepsOf(service: PublicService | undefined): Resolved[] {
  const samm = service?.samm ?? []
  if (samm.length === 0) return [{ title: service?.nimi ?? '', kind: 'other', chairMin: 0, bills: true, waitDays: 0, waitsForLab: false }]
  const billing = samm.findIndex(s => s.arveldab)
  const billsAt = billing >= 0 ? billing : samm.length - 1
  return samm.map((s, i) => ({
    title: s.pealkiri,
    kind: s.liik ?? 'other',
    chairMin: nonNeg(s.kestusMin),
    bills: i === billsAt,
    waitDays: nonNeg(s.ootaegPaevad),
    waitsForLab: !!s.ootabLaborit,
  }))
}

type SplitItem = Pick<PlanItemLike, 'id' | 'service_id' | 'lab_days' | 'extra_days'>

export function splitIntoVisits(
  items: readonly SplitItem[],
  priceList: readonly PublicService[],
  settings: Pick<PlanSettings, 'planScanTogether' | 'planMaxVisitMin'>,
  start: string,
  closedDays: readonly string[] = [],
): PlanVisitDraft[] {
  const closed = new Set(closedDays)
  const first = workingDayFrom(start, closed)
  const byId = new Map(priceList.map(s => [s.id, s]))
  const chains = items.map((item, order) => ({
    item, order, steps: stepsOf(byId.get(item.service_id)), next: 0, lastDay: null as string | null,
  }))
  const visits: { day: string; chairMin: number; steps: PlanStepRef[]; made: number }[] = []
  let made = 0

  const earliest = (c: (typeof chains)[number]): string => {
    const step = c.steps[c.next]
    if (c.lastDay === null) return first
    if (step.waitsForLab) return addWorkingDays(c.lastDay, nonNeg(c.item.lab_days) + nonNeg(c.item.extra_days), closed)
    return workingDayFrom(addDays(c.lastDay, step.waitDays), closed)
  }
  const ref = (c: (typeof chains)[number]): PlanStepRef => {
    const s = c.steps[c.next]
    const days = s.waitsForLab ? nonNeg(c.item.lab_days) + nonNeg(c.item.extra_days) : s.waitDays
    return {
      itemId: c.item.id, stepNo: c.next, title: s.title, kind: s.kind, chairMin: s.chairMin, bills: s.bills,
      wait: c.lastDay !== null && days > 0 ? { days, lab: s.waitsForLab } : null,
    }
  }
  /** A visit on this day with room for this much chair time, else a new one; the day it ended up on. */
  const visitFor = (day: string, minutes: number, together: boolean): (typeof visits)[number] => {
    const sameDay = visits.filter(v => v.day === day)
    const fits = together ? sameDay[0] : sameDay.find(v => v.chairMin + minutes <= settings.planMaxVisitMin)
    if (fits) return fits
    let d = day
    if (sameDay.length) {
      do d = addWorkingDays(d, 1, closed)
      while (visits.some(v => v.day === d))
    }
    const v = { day: d, chairMin: 0, steps: [] as PlanStepRef[], made: made++ }
    visits.push(v)
    return v
  }
  const advance = (c: (typeof chains)[number], day: string) => { c.lastDay = day; c.next++ }

  for (;;) {
    const open = chains.filter(c => c.next < c.steps.length)
    if (!open.length) break
    const isScan = (c: (typeof chains)[number]) => c.steps[c.next].kind === 'scan'
    const placeable = settings.planScanTogether ? open.filter(c => !isScan(c)) : open
    if (placeable.length === 0) {
      // Every open item is at a scan: they meet at the latest scan's day.
      const days = open.map(earliest).sort()
      const day = days[days.length - 1]
      // One scan session: the visit's chair time is the longest scan's, not the sum.
      const minutes = Math.max(0, ...open.map(c => c.steps[c.next].chairMin))
      const v = visitFor(day, minutes, true)
      v.chairMin += minutes
      for (const c of open) { v.steps.push(ref(c)); advance(c, v.day) }
      continue
    }
    const pick = placeable
      .map(c => ({ c, day: earliest(c) }))
      .sort((a, b) => a.day.localeCompare(b.day) || a.c.order - b.c.order)[0]
    const step = pick.c.steps[pick.c.next]
    const v = visitFor(pick.day, step.chairMin, false)
    v.steps.push(ref(pick.c))
    v.chairMin += step.chairMin
    advance(pick.c, v.day)
  }

  return visits
    .sort((a, b) => a.day.localeCompare(b.day) || a.made - b.made)
    .map((v, i) => ({ seq: i + 1, day: v.day, chairMin: v.chairMin, kind: mainKind(v.steps), steps: v.steps }))
}

function mainKind(steps: readonly PlanStepRef[]): PlanStepKind {
  const minutes = new Map<PlanStepKind, number>()
  for (const s of steps) minutes.set(s.kind, (minutes.get(s.kind) ?? 0) + s.chairMin)
  let best: PlanStepKind = steps[0]?.kind ?? 'other'
  for (const [k, m] of minutes) if (m > (minutes.get(best) ?? 0)) best = k
  return best
}

export interface OptionEstimate {
  visits: number
  /** Rounded: "about 4 months". 0 for a single visit. */
  months: number
  /** The last visit's day. */
  readyEarliest: string | null
}

/**
 * "About 4 visits, about 4 months, ready earliest 2 Apr 2027": the split run
 * from the first working day after today, read off its last visit.
 */
export function estimateOption(
  items: readonly SplitItem[],
  priceList: readonly PublicService[],
  settings: Pick<PlanSettings, 'planScanTogether' | 'planMaxVisitMin'>,
  today: string,
  closedDays: readonly string[] = [],
): OptionEstimate {
  if (items.length === 0) return { visits: 0, months: 0, readyEarliest: null }
  const visits = splitIntoVisits(items, priceList, settings, addDays(today, 1), closedDays)
  const firstDay = visits[0].day
  const last = visits[visits.length - 1].day
  return { visits: visits.length, months: Math.round(daysBetween(firstDay, last) / 30), readyEarliest: last }
}
