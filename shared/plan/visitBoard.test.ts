/**
 * The Visits & payment board (shared/plan/visitBoard, docs/PLAN-TREATMENT-PLAN.md
 * 6.3 step 5, 8.4) on the boards' Plan A: Auto-split gives fixture 2's four
 * visits and fixture 3's 678 / 0 / 988 / 798; a moved chip is never refused,
 * only marked when it lands earlier than the step before it plus its wait;
 * the visits follow their days; what stops accepting is listed.
 */
import { describe, it, expect } from 'vitest'
import { emptyPublicService, type PublicService } from '../portal/publicService'
import {
  PLAN_SETTINGS_DEFAULTS, addVisit, boardFromSplit, boardProblems, earlyMarks, mainKindOf, moveStep, ordered, paymentSchedule,
  removeVisit, scheduleSum, setVisit, splitIntoVisits, splitOf, waitBefore, withMissingItems, withoutGoneItems,
  type PlanItemLike, type PlanOptionLike, type VisitBoard,
} from './index'

const svc = (id: string, more: Partial<PublicService>): PublicService => ({ ...emptyPublicService(id, 1), nimi: id, ...more })
/** The test clinic's own steps (as in plan.test.ts). */
const LIST: PublicService[] = [
  svc('extraction', { samm: [{ pealkiri: 'Extraction', liik: 'treatment', kestusMin: 30 }] }),
  svc('implant', { samm: [{ pealkiri: 'Surgery', liik: 'surgery', kestusMin: 60, arveldab: true }, { pealkiri: 'Scan', liik: 'scan', kestusMin: 20, ootaegPaevad: 90 }] }),
  svc('bridge', { samm: [{ pealkiri: 'Scan', liik: 'scan', kestusMin: 20 }, { pealkiri: 'Fit', liik: 'fit', kestusMin: 20, ootabLaborit: true }] }),
  svc('emax', { samm: [{ pealkiri: 'Scan', liik: 'scan', kestusMin: 20 }, { pealkiri: 'Fit', liik: 'fit', kestusMin: 45, ootabLaborit: true }] }),
  svc('crown', { samm: [{ pealkiri: 'Scan', liik: 'scan', kestusMin: 20 }, { pealkiri: 'Fit', liik: 'fit', kestusMin: 25, ootabLaborit: true }] }),
]
const item = (id: string, service_id: string, teeth: number[], unit_price: number, more: Partial<PlanItemLike> = {}): PlanItemLike => ({
  id, service_id, teeth, material_key: null, lab_days: 0, extra_days: 0, unit_price, qty: teeth.length || 1, price_override: null, ...more,
})
const PLAN_A: PlanOptionLike = {
  discount_pct: 5, discount_amount: null,
  items: [
    item('x47', 'extraction', [47], 90),
    item('i36', 'implant', [36], 1150),
    item('b35', 'bridge', [35, 36, 37], 240, { lab_days: 5 }),
    item('e21', 'emax', [21, 22], 420, { lab_days: 5, extra_days: 4 }),
    item('c17', 'crown', [17], 320, { lab_days: 5 }),
  ],
}
const CLOSED = ['2027-03-26', '2027-03-29']
const SETTINGS = { ...PLAN_SETTINGS_DEFAULTS }
let n = 0
const newId = () => `id-${++n}`
const split = () => splitIntoVisits(PLAN_A.items, LIST, SETTINGS, '2026-12-14', CLOSED)
const stepOf = (b: VisitBoard, itemId: string, stepNo: number) => b.steps.find(s => s.itemId === itemId && s.stepNo === stepNo)!

describe('Auto-split on the board (fixtures 2 and 3)', () => {
  const board = boardFromSplit(split(), newId)

  it('four visits on the fixture calendar, each piece of work at its visit', () => {
    expect(board.visits.map(v => [v.seq, v.day, v.chairMin, v.kind, v.time])).toEqual([
      [1, '2026-12-14', 90, 'surgery', null], [2, '2027-03-15', 20, 'scan', null], [3, '2027-03-22', 45, 'fit', null], [4, '2027-03-30', 45, 'fit', null],
    ])
    expect(board.steps).toHaveLength(9)
    expect(stepOf(board, 'e21', 1).visitId).toBe(board.visits[3].id)
    expect(waitBefore(board, board.visits[1].id)).toEqual({ days: 90, lab: false })
    expect(waitBefore(board, board.visits[3].id)).toEqual({ days: 9, lab: true })
  })

  it('the schedule from the board is fixture 3: 500, then 678 / 0 / 988 / 798', () => {
    const s = paymentSchedule(PLAN_A, splitOf(board), 'per_visit', 500, SETTINGS)
    expect(s.rows.map(r => r.amount)).toEqual([500, 678, 0, 988, 798])
    expect(s.rows.map(r => r.depositApplied)).toEqual([0, 500, 0, 0, 0])
    expect(scheduleSum(s)).toBe(2964)
  })

  it('nothing on it is marked; it cannot be accepted until every visit has a time', () => {
    expect(earlyMarks(board, CLOSED).size).toBe(0)
    expect(boardProblems(board)).toEqual({ noVisits: false, untimed: 4, unplaced: 0 })
    const timed = board.visits.reduce((b, v) => setVisit(b, v.id, { time: '10:00' }), board)
    expect(boardProblems(timed)).toEqual({ noVisits: false, untimed: 0, unplaced: 0 })
  })

  it('Auto-split again keeps the step ids it had (a saved step is updated, not made twice)', () => {
    const again = boardFromSplit(split(), newId, board)
    expect(again.steps.map(s => s.id).sort()).toEqual(board.steps.map(s => s.id).sort())
    expect(again.visits.map(v => v.id)).not.toEqual(board.visits.map(v => v.id))
  })
})

describe('moving work (the drag, and the keyboard\'s "Move here")', () => {
  it('a fit moved before its scan is moved, and marked, never refused; chair times and kinds follow', () => {
    const board = boardFromSplit(split(), newId)
    const fit = stepOf(board, 'e21', 1)
    const moved = moveStep(board, fit.id, board.visits[0].id)
    expect(stepOf(moved, 'e21', 1).visitId).toBe(board.visits[0].id)
    expect([...earlyMarks(moved, CLOSED)]).toEqual([fit.id])
    expect(moved.visits[0].chairMin).toBe(135)
    expect(moved.visits[3].chairMin).toBe(0)
    // Back where it was: no mark.
    expect(earlyMarks(moveStep(moved, fit.id, board.visits[3].id), CLOSED).size).toBe(0)
  })

  it('the scan moved earlier than 90 days after the surgery is marked; on the same visit as the surgery too', () => {
    const board = boardFromSplit(split(), newId)
    const scan = stepOf(board, 'i36', 1)
    const early = moveStep(board, scan.id, board.visits[0].id)
    expect(earlyMarks(early, CLOSED).has(scan.id)).toBe(true)
  })

  it('a fit on a lab day after the scan plus its working days is not marked, a day before it is', () => {
    const board = boardFromSplit(split(), newId)
    // The e.max fit needs 9 working days after 15 Mar (over Easter): 30 Mar.
    const v4 = board.visits[3].id
    expect(earlyMarks(setVisit(board, v4, { day: '2027-03-30' }), CLOSED).size).toBe(0)
    const dayBefore = setVisit(board, v4, { day: '2027-03-25' })
    expect(earlyMarks(dayBefore, CLOSED).has(stepOf(board, 'e21', 1).id)).toBe(true)
  })

  it('off every visit, and back; a move to a visit that does not exist does nothing', () => {
    const board = boardFromSplit(split(), newId)
    const s = stepOf(board, 'c17', 1)
    const off = moveStep(board, s.id, null)
    expect(boardProblems(off).unplaced).toBe(1)
    expect(moveStep(off, s.id, 'nowhere')).toBe(off)
    // An item whose billing step is at no visit is billed at the last visit (the schedule still adds up).
    expect(scheduleSum(paymentSchedule(PLAN_A, splitOf(off), 'per_visit', 500, SETTINGS))).toBe(2964)
  })
})

describe('visits by hand', () => {
  it('+ Visit, a day change re-numbers by day, an empty visit is removed, one with work is not', () => {
    const board = boardFromSplit(split(), newId)
    const added = addVisit(board, '2027-01-10', newId)
    expect(added.visits.map(v => v.day)).toEqual(['2026-12-14', '2027-01-10', '2027-03-15', '2027-03-22', '2027-03-30'])
    expect(added.visits.map(v => v.seq)).toEqual([1, 2, 3, 4, 5])
    const extra = added.visits[1]
    const moved = setVisit(added, extra.id, { day: '2027-04-20' })
    expect(ordered(moved).visits[4].id).toBe(extra.id)
    expect(removeVisit(moved, extra.id).visits).toHaveLength(4)
    expect(removeVisit(moved, board.visits[0].id).visits).toHaveLength(5)
    expect(boardProblems({ visits: [], steps: [] }).noVisits).toBe(true)
  })

  it('a treatment added in the builder comes at no visit; a removed one leaves', () => {
    const board = boardFromSplit(splitIntoVisits(PLAN_A.items.slice(0, 2), LIST, SETTINGS, '2026-12-14', CLOSED), newId)
    const more = withMissingItems(board, splitIntoVisits(PLAN_A.items.slice(4), LIST, SETTINGS, '2026-12-14', CLOSED), newId)
    expect(more.steps.filter(s => s.itemId === 'c17').map(s => s.visitId)).toEqual([null, null])
    const less = withoutGoneItems(more, new Set(['x47', 'c17']))
    expect(new Set(less.steps.map(s => s.itemId))).toEqual(new Set(['x47', 'c17']))
  })

  it('a visit\'s kind is the kind with the most chair time', () => {
    expect(mainKindOf([{ kind: 'scan', chairMin: 20 }, { kind: 'fit', chairMin: 45 }, { kind: 'scan', chairMin: 20 }])).toBe('fit')
    expect(mainKindOf([])).toBe('other')
  })
})
