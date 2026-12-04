/**
 * Jobs at the scan visit (docs/PLAN-TREATMENT-PLAN.md 8.4, Q11), on the
 * board's Plan A: the lab work that starts at visit 2 (the implant 36, the
 * bridge 35-37, the e.max 21 22 by the partner, the crown 17 "Decide later"),
 * grouped into the board's three jobs, and what Add Job is opened with for
 * each: the case, the shade (required when left for later), the deadline (the
 * working day before the fit visit, 17:00), the lab note, the partner.
 */
import { describe, it, expect } from 'vitest'
import type { CaseItem } from '../case/types'
import { createEmptyNewJobState, newJobStateFrom, validateStep } from '../wizard'
import type { WorkType } from '../pricing/workTypes'
import {
  canJoinJobs, connectedTeeth, defaultJobGroups, jobItemsAt, joinJobGroups, neighbours, planJobSeed, splitJobGroup, workingDayBefore,
  type BoardStep, type PlanJobItem, type VisitBoard,
} from './index'

const V = ['v1', 'v2', 'v3', 'v4']
const DAYS = ['2026-12-14', '2027-03-15', '2027-03-22', '2027-03-30']
const step = (id: string, itemId: string, stepNo: number, kind: BoardStep['kind'], visit: number, waitLab = false): BoardStep =>
  ({ id, itemId, stepNo, title: kind, kind, chairMin: 20, bills: false, waitDays: waitLab ? 5 : 0, waitLab, visitId: V[visit] })
const BOARD: VisitBoard = {
  visits: V.map((id, i) => ({ id, seq: i + 1, kind: (['surgery', 'scan', 'fit', 'fit'] as const)[i], day: DAYS[i], time: '10:00', chairMin: 45, bookedId: null })),
  steps: [
    step('x47:0', 'x47', 0, 'treatment', 0),
    step('i36:0', 'i36', 0, 'surgery', 0),
    step('i36:1', 'i36', 1, 'scan', 1),
    step('b35:0', 'b35', 0, 'scan', 1),
    step('b35:1', 'b35', 1, 'fit', 2, true),
    step('c17:0', 'c17', 0, 'scan', 1),
    step('c17:1', 'c17', 1, 'fit', 2, true),
    step('e21:0', 'e21', 0, 'scan', 1),
    step('e21:1', 'e21', 1, 'fit', 3, true),
  ],
}
const ci = (id: string, too: string, hambad: string, more: Partial<CaseItem> = {}): CaseItem => ({ id, too, hambad, ...more })
const item = (id: string, teeth: number[], more: Partial<PlanJobItem> = {}): PlanJobItem => ({
  id, teeth, made_by: 'in_house', partner_org: null, case_item: null, shade: null, shade_later: false, lab_note: null, mark: 'restoration', ...more,
})
const ITEMS: PlanJobItem[] = [
  item('x47', [47], { mark: 'extraction' }),
  item('i36', [36], { mark: 'implant', case_item: ci('i36', 'Implant', '36', { restoration: 'implant_crown', implantaadid: '36' }) }),
  item('b35', [35, 36, 37], { shade: 'A2', case_item: ci('b35', 'Sild', '35,36,37', { restoration: 'bridge', bridge: true, materjal: 'Zirconia' }) }),
  item('e21', [21, 22], { made_by: 'partner', partner_org: 'org-dentiks', shade: 'A2', lab_note: 'contact light',
    case_item: ci('e21', 'Kroon', '21,22', { restoration: 'crown', materjal: 'Pressed ceramic' }) }),
  item('c17', [17], { shade_later: true, case_item: ci('c17', 'Kroon', '17', { restoration: 'crown', materjal: 'Zirconia', shade: { base: 'A3' } }) }),
]
const WORK_TYPES = ['Kroon', 'Sild']
const CLOSED = ['2027-03-26', '2027-03-29']
const seed = (group: string[], items = ITEMS) =>
  planJobSeed({ planId: 'plan-1', visitId: 'v2', board: BOARD, items, group, closed: CLOSED, workTypes: WORK_TYPES })

describe('which work starts at a visit', () => {
  it('the scan visit has the lab work (a case item and its scan there); the surgery visit and an extraction have none', () => {
    expect(jobItemsAt(BOARD, ITEMS, 'v2').map(i => i.id)).toEqual(['i36', 'b35', 'e21', 'c17'])
    expect(jobItemsAt(BOARD, ITEMS, 'v1')).toEqual([])
    expect(jobItemsAt(BOARD, ITEMS, 'v3')).toEqual([])
  })

  it('a step the next one waits for the lab after is a start too, whatever its kind is called', () => {
    const board = { ...BOARD, steps: BOARD.steps.map(s => (s.id === 'c17:0' ? { ...s, kind: 'other' as const } : s)) }
    expect(jobItemsAt(board, ITEMS, 'v2').map(i => i.id)).toContain('c17')
  })
})

describe('the default jobs (Q11): one per item, joined for connected teeth with the same maker', () => {
  it('neighbours are side by side in one jaw, 11 and 21 too; never across the jaws', () => {
    expect(neighbours(17, 16)).toBe(true)
    expect(neighbours(11, 21)).toBe(true)
    expect(neighbours(31, 41)).toBe(true)
    expect(neighbours(17, 15)).toBe(false)
    expect(neighbours(18, 48)).toBe(false)
    expect(connectedTeeth([36], [35, 36, 37])).toBe(true)
    expect(connectedTeeth([17], [21, 22])).toBe(false)
  })

  it('the board\'s three jobs: the bridge 35-37 with the implant 36, the e.max 21 22, the crown 17', () => {
    expect(defaultJobGroups(jobItemsAt(BOARD, ITEMS, 'v2'))).toEqual([['i36', 'b35'], ['e21'], ['c17']])
  })

  it('connected teeth of different makers stay apart; of the same partner they join', () => {
    const inHouse23 = item('h23', [23], { case_item: ci('h23', 'Kroon', '23') })
    const samePartner23 = item('p23', [23], { made_by: 'partner', partner_org: 'org-dentiks', case_item: ci('p23', 'Kroon', '23') })
    const otherPartner23 = item('o23', [23], { made_by: 'partner', partner_org: 'org-other', case_item: ci('o23', 'Kroon', '23') })
    const e21 = ITEMS[3]
    expect(defaultJobGroups([e21, inHouse23])).toEqual([['e21'], ['h23']])
    expect(defaultJobGroups([e21, samePartner23])).toEqual([['e21', 'p23']])
    expect(defaultJobGroups([e21, otherPartner23])).toEqual([['e21'], ['o23']])
  })

  it('the doctor splits and joins; only work of one maker can be one job', () => {
    const here = jobItemsAt(BOARD, ITEMS, 'v2')
    const groups = defaultJobGroups(here)
    expect(splitJobGroup(groups, 0)).toEqual([['i36'], ['b35'], ['e21'], ['c17']])
    expect(joinJobGroups(groups, [0, 2])).toEqual([['i36', 'b35', 'c17'], ['e21']])
    expect(joinJobGroups(groups, [1])).toEqual(groups)
    expect(canJoinJobs(here, [groups[0], groups[2]])).toBe(true)
    expect(canJoinJobs(here, [groups[1], groups[2]])).toBe(false)
    expect(canJoinJobs(here, [groups[0]])).toBe(false)
  })
})

describe('Add Job\'s pre-fill for a job (8.4)', () => {
  it('the bridge with the implant: one bridge, 36 on an implant, its shade, due the working day before the fit at 17:00, in-house', () => {
    const s = seed(['i36', 'b35'])
    expect(s.case).toEqual({
      items: [{ id: 'b35', too: 'Sild', hambad: '35,36,37', restoration: 'bridge', bridge: true, materjal: 'Zirconia', implantaadid: '36', shade: { base: 'A2' } }],
      missing: [],
    })
    expect(s.stepIds.sort()).toEqual(['b35:0', 'b35:1', 'i36:1'])
    expect(workingDayBefore('2027-03-22', new Set())).toBe('2027-03-19')
    expect(s.deadline).toBe('2027-03-19')
    expect(s.time).toBe('17:00')
    expect(s.partnerOrg).toBeNull()
    expect(s.requireShade).toEqual([])
    expect(s.description).toBe('')
  })

  it('the e.max: the partner, the lab note, the deadline before the fit less the clinic\'s closed days', () => {
    const s = seed(['e21'])
    expect(s.partnerOrg).toBe('org-dentiks')
    expect(s.description).toBe('contact light')
    // Fit Tue 30 Mar; Mon 29 and Fri 26 are closed: Thu 25 Mar.
    expect(s.deadline).toBe('2027-03-25')
    // T5: the clinic's buffer of working days (planLabBufferDays): 3 working days before the fit, 0 the fit day itself.
    const buffered = (n: number) => planJobSeed({ planId: 'plan-1', visitId: 'v2', board: BOARD, items: ITEMS, group: ['e21'], closed: CLOSED, workTypes: WORK_TYPES, bufferDays: n }).deadline
    expect(buffered(1)).toBe('2027-03-25')
    expect(buffered(3)).toBe('2027-03-23')
    expect(buffered(0)).toBe('2027-03-30')
    expect(s.case.items).toEqual([{ id: 'e21', too: 'Kroon', hambad: '21,22', restoration: 'crown', materjal: 'Pressed ceramic', shade: { base: 'A2' } }])
    expect(s.stepIds).toEqual(['e21:0', 'e21:1'])
  })

  it('"Decide later": no shade (not even the one the case item once had), and Add Job must ask for it', () => {
    const s = seed(['c17'])
    expect(s.case.items[0].shade).toBeUndefined()
    expect(s.requireShade).toEqual(['c17'])
    const state = newJobStateFrom({ patient: { name: 'Anna Tamm', patientId: 'p1' }, case: s.case, requireShade: s.requireShade, seedKey: s.key })
    const types = [{ nimi: 'Kroon' }] as unknown as WorkType[]
    const shadeErrors = (st: typeof state) => validateStep(2, st, types).filter(e => e.severity === 'error' && /17/.test(e.message) && e.field === 'case')
    expect(shadeErrors(state).length).toBe(1)
    const chosen = { ...state, case: { ...state.case!, items: state.case!.items.map(i => ({ ...i, shade: { base: 'A1' } })) } }
    expect(shadeErrors(chosen)).toEqual([])
    // Without the plan's mark, a crown with no shade is no error (Add Job as always).
    expect(shadeErrors({ ...state, requireShade: undefined })).toEqual([])
  })

  it('a work type the clinic does not have is left empty for Add Job to ask, never guessed', () => {
    const s = seed(['i36'])
    expect(s.case.items[0].too).toBe('')
    expect(s.case.items[0].implantaadid).toBe('36')
  })

  it('a partner and in-house work joined by hand: no partner pre-filled', () => {
    expect(seed(['b35', 'e21']).partnerOrg).toBeNull()
  })

  it('the same group gives the same key, whatever the order; another group another key', () => {
    expect(seed(['i36', 'b35']).key).toBe(seed(['b35', 'i36']).key)
    expect(seed(['c17']).key).not.toBe(seed(['e21']).key)
    expect(seed(['c17']).key).toBe('plan:plan-1:v2:c17')
  })

  it('with new ids the job carries no id of the plan; the shade still asked for its item', () => {
    let k = 0
    const s = planJobSeed({ planId: 'plan-1', visitId: 'v2', board: BOARD, items: ITEMS, group: ['c17', 'i36', 'b35'], closed: CLOSED, workTypes: WORK_TYPES, newId: () => `job-item-${++k}` })
    expect(s.case.items.map(i => i.id)).toEqual(['job-item-1', 'job-item-2'])
    expect(s.requireShade).toEqual(['job-item-2'])
    expect(JSON.stringify(s.case)).not.toMatch(/b35|c17|i36/)
  })

  it('the seed holds the work only: no price, no visit day, no plan words', () => {
    const json = JSON.stringify(seed(['e21']))
    for (const word of ['2027-03-30', 'unit_price', 'price', 'option']) expect(json).not.toContain(word)
  })

  it('the wizard state from a seed: the case, its per-type fields, the patient, the deadline, the description', () => {
    const s = seed(['e21'])
    const state = newJobStateFrom({ patient: { name: 'Anna Tamm', patientId: 'p1' }, case: s.case, description: s.description,
      requireShade: s.requireShade, seedKey: s.key, deadline: s.deadline!, time: s.time! })
    expect(state.case?.items.map(i => i.id)).toEqual(['e21'])
    expect(state.jobTypes).toEqual(['Kroon'])
    expect(state.selectedTeeth).toEqual({ Kroon: [21, 22] })
    expect(state.defaultShade).toBe('A2')
    expect(state.description).toBe('contact light')
    expect(state.deadline).toBe('2027-03-25')
    expect(state.time).toBe('17:00')
    expect(state.seedKey).toBe(s.key)
    expect(state.patient).toEqual({ name: 'Anna Tamm', patientId: 'p1' })
    // Without a case: exactly the empty state, as always.
    expect(newJobStateFrom({ machine: null })).toEqual(createEmptyNewJobState({ machine: null }))
  })
})
