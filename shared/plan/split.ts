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
import { stepWait, waitInDays, type PlanWait, type PublicPlanStep, type PublicService } from '../portal/publicService'
import type { PlanItemLike, PlanSettings, PlanStepKind } from './types'
import { addDays, addWorkingDays, daysBetween, workingDayFrom } from './calendar'
import { isBarItem } from './totals'

/** One step of one item, as the split places it. */
export interface PlanStepRef {
  itemId: string
  /** 0-based index into the entry's `samm`; 0 for a treatment with no steps. */
  stepNo: number
  title: string
  kind: PlanStepKind
  chairMin: number
  /** The item's price falls due at this step (some of it: `payPct`). */
  bills: boolean
  /** The share of the item's price paid at this step, %; absent: all of it where it bills. */
  payPct?: number
  /** What it waited for after the previous step: days, and whether that was the lab; the unit the clinic gave it. */
  wait: { days: number; lab: boolean; unit?: PlanWait['unit']; n?: number } | null
  /** The clinic's calendar visit type for this step (the price list's visits table). */
  visitType?: string | null
  /** Its lab work is a partner's, and no partner is picked yet: the wait "depends on the partner". */
  partnerWait?: boolean
}

export interface PlanVisitDraft {
  seq: number
  day: string
  chairMin: number
  /** The kind of the step with the most chair time (the chip colour, the visit type). */
  kind: PlanStepKind
  steps: PlanStepRef[]
  /** The calendar visit type: the clinic's own, from the step with the most chair time that has one. */
  visitType?: string | null
}

export interface ResolvedStep {
  title: string
  kind: PlanStepKind
  chairMin: number
  bills: boolean
  payPct: number
  waitDays: number
  /** The wait is in hours: the same day, at a later visit. */
  waitHours: boolean
  wait: PlanWait | null
  waitsForLab: boolean
  partner: boolean
  visitType: string | null
}

const nonNeg = (n: unknown): number => (typeof n === 'number' && Number.isFinite(n) && n > 0 ? Math.round(n) : 0)

/**
 * A step's kind for the plan's own arithmetic (scans share a visit, the chip
 * colour, "Make jobs"): the kind an older list gave it; else the visit that
 * waits for the lab is a fit and the visit before the first one is the scan.
 */
export function stepKindOf(samm: readonly PublicPlanStep[], i: number): PlanStepKind {
  const s = samm[i]
  if (s.liik) return s.liik
  if (s.ootabLaborit) return 'fit'
  const firstLab = samm.findIndex(x => x.ootabLaborit)
  if (firstLab > 0 && i === firstLab - 1) return 'scan'
  return 'treatment'
}

/**
 * The share of the price paid at each step, % (D1): the clinic's own when it
 * gave any (missing ones 0), else 100 % at the `arveldab` step, else at the last.
 */
export function payPctsOf(samm: readonly Pick<PublicPlanStep, 'tasuProtsent' | 'arveldab'>[]): number[] {
  if (samm.length === 0) return [100]
  if (samm.some(x => typeof x.tasuProtsent === 'number' && Number.isFinite(x.tasuProtsent))) {
    return samm.map(x => (typeof x.tasuProtsent === 'number' && Number.isFinite(x.tasuProtsent) ? Math.min(Math.max(x.tasuProtsent, 0), 100) : 0))
  }
  const billing = samm.findIndex(x => x.arveldab)
  const at = billing >= 0 ? billing : samm.length - 1
  return samm.map((_, i) => (i === at ? 100 : 0))
}

/** An item's steps from its price-list entry; one empty step when it has none. */
export function stepsOf(service: PublicService | undefined): ResolvedStep[] {
  const samm = service?.samm ?? []
  if (samm.length === 0) {
    return [{ title: service?.nimi ?? '', kind: 'other', chairMin: 0, bills: true, payPct: 100, waitDays: 0, waitHours: false, wait: null, waitsForLab: false, partner: false, visitType: null }]
  }
  const pcts = payPctsOf(samm)
  return samm.map((s, i) => {
    const wait = stepWait(s)
    return {
      title: s.pealkiri,
      kind: stepKindOf(samm, i),
      chairMin: nonNeg(s.kestusMin),
      bills: pcts[i] > 0,
      payPct: pcts[i],
      waitDays: waitInDays(wait),
      waitHours: wait?.unit === 'hours',
      wait,
      waitsForLab: !!s.ootabLaborit,
      partner: !!s.partnerilt,
      visitType: s.tyyp?.trim() || null,
    }
  })
}

type SplitItem = Pick<PlanItemLike, 'id' | 'service_id' | 'lab_days' | 'extra_days'> & { made_by?: string | null; partner_org?: string | null; material_key?: string | null }

/**
 * The lab's working days before a step that waits for the lab: the item's own
 * (its material's or its partner's, with the partner's extra days), else the
 * wait the clinic gave the step in its price list.
 */
export function labWaitDays(item: Pick<SplitItem, 'lab_days' | 'extra_days'>, step: Pick<ResolvedStep, 'wait'>): number {
  const own = nonNeg(item.lab_days) + nonNeg(item.extra_days)
  return own > 0 ? own : waitInDays(step.wait)
}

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
    // A bar rides along with its treatment's steps: no chair time of its own (C1).
    item, order, steps: isBarItem({ material_key: item.material_key ?? null }) ? stepsOf(byId.get(item.service_id)).map(x => ({ ...x, chairMin: 0 })) : stepsOf(byId.get(item.service_id)), next: 0, lastDay: null as string | null,
    lastVisit: null as object | null,
  }))
  const visits: { day: string; chairMin: number; steps: PlanStepRef[]; made: number }[] = []
  let made = 0

  type Chain = (typeof chains)[number]
  type Visit = (typeof visits)[number]
  /**
   * A step's earliest day. A treatment's next visit is never the visit before
   * it (A4: three visits with no wait are three visits, on three working
   * days); a wait in hours is the same day, at a later visit.
   */
  const earliest = (c: Chain): string => {
    const step = c.steps[c.next]
    if (c.lastDay === null) return first
    if (step.waitsForLab) {
      const days = labWaitDays(c.item, step)
      return days > 0 ? addWorkingDays(c.lastDay, days, closed) : addWorkingDays(c.lastDay, 1, closed)
    }
    if (step.waitHours) return c.lastDay
    if (step.waitDays > 0) return workingDayFrom(addDays(c.lastDay, step.waitDays), closed)
    return addWorkingDays(c.lastDay, 1, closed)
  }
  const ref = (c: Chain): PlanStepRef => {
    const s = c.steps[c.next]
    const days = s.waitsForLab ? labWaitDays(c.item, s) : s.waitDays
    const partnerWait = s.waitsForLab && s.partner && !(c.item.made_by === 'partner' && c.item.partner_org)
    const hasWait = c.lastDay !== null && (days > 0 || s.waitHours)
    return {
      itemId: c.item.id, stepNo: c.next, title: s.title, kind: s.kind, chairMin: s.chairMin, bills: s.bills, payPct: s.payPct,
      wait: hasWait
        ? { days, lab: s.waitsForLab, ...(!s.waitsForLab && s.wait && s.wait.unit !== 'days' ? { unit: s.wait.unit, n: s.wait.n } : {}) }
        : null,
      visitType: s.visitType,
      ...(partnerWait ? { partnerWait: true } : {}),
    }
  }
  /**
   * A visit on this day with room for this much chair time (never the visit
   * holding the step before it), else a new one: on the same day after a
   * wait in hours, else on the next working day with no visit.
   */
  const visitFor = (day: string, minutes: number, together: boolean, avoid: ReadonlySet<object>, sameDayOk: boolean): Visit => {
    const sameDay = visits.filter(v => v.day === day && !avoid.has(v))
    const fits = together ? sameDay[0] : sameDay.find(v => v.chairMin + minutes <= settings.planMaxVisitMin)
    if (fits) return fits
    let d = day
    if (!sameDayOk && visits.some(v => v.day === day)) {
      do d = addWorkingDays(d, 1, closed)
      while (visits.some(v => v.day === d))
    }
    const v = { day: d, chairMin: 0, steps: [] as PlanStepRef[], made: made++ }
    visits.push(v)
    return v
  }
  const advance = (c: Chain, v: Visit) => { c.lastDay = v.day; c.lastVisit = v; c.next++ }
  const avoidOf = (cs: readonly Chain[]): Set<object> => new Set(cs.map(c => c.lastVisit).filter((v): v is object => v !== null))

  for (;;) {
    const open = chains.filter(c => c.next < c.steps.length)
    if (!open.length) break
    const isScan = (c: Chain) => c.steps[c.next].kind === 'scan'
    const placeable = settings.planScanTogether ? open.filter(c => !isScan(c)) : open
    if (placeable.length === 0) {
      // Every open item is at a scan: they meet at the latest scan's day.
      const days = open.map(earliest).sort()
      const day = days[days.length - 1]
      // One scan session: the visit's chair time is the longest scan's, not the sum.
      const minutes = Math.max(0, ...open.map(c => c.steps[c.next].chairMin))
      const v = visitFor(day, minutes, true, avoidOf(open), open.some(c => c.steps[c.next].waitHours))
      v.chairMin += minutes
      for (const c of open) { v.steps.push(ref(c)); advance(c, v) }
      continue
    }
    const pick = placeable
      .map(c => ({ c, day: earliest(c) }))
      .sort((a, b) => a.day.localeCompare(b.day) || a.c.order - b.c.order)[0]
    const step = pick.c.steps[pick.c.next]
    const v = visitFor(pick.day, step.chairMin, false, avoidOf([pick.c]), step.waitHours)
    v.steps.push(ref(pick.c))
    v.chairMin += step.chairMin
    advance(pick.c, v)
  }

  return visits
    .sort((a, b) => a.day.localeCompare(b.day) || a.made - b.made)
    .map((v, i) => ({ seq: i + 1, day: v.day, chairMin: v.chairMin, kind: mainKind(v.steps), steps: v.steps, visitType: mainVisitType(v.steps) }))
}

function mainKind(steps: readonly PlanStepRef[]): PlanStepKind {
  const minutes = new Map<PlanStepKind, number>()
  for (const s of steps) minutes.set(s.kind, (minutes.get(s.kind) ?? 0) + s.chairMin)
  let best: PlanStepKind = steps[0]?.kind ?? 'other'
  for (const [k, m] of minutes) if (m > (minutes.get(best) ?? 0)) best = k
  return best
}

/** The visit type of the steps with the most chair time that have one; null when none has. */
export function mainVisitType(steps: readonly Pick<PlanStepRef, 'visitType' | 'chairMin'>[]): string | null {
  const minutes = new Map<string, number>()
  for (const s of steps) if (s.visitType) minutes.set(s.visitType, (minutes.get(s.visitType) ?? 0) + s.chairMin)
  let best: string | null = null
  for (const [k, m] of minutes) if (best === null || m > (minutes.get(best) ?? 0)) best = k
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
