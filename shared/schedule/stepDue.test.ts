import { describe, it, expect } from 'vitest'
import {
  labSecondsBetween, labSubSeconds, nodeKind, planSeconds, proposeStepDues, withProposedDues, stepDueState, currentStepDue,
  type PlanNode,
} from './stepDue'
import type { FlowNode } from '../workflow/flow'
import type { LabHours } from './labHours'

const H = 3600
const WEEK: LabHours = { days: [1, 2, 3, 4, 5], start: '08:00', end: '16:00' }
/** Local time: 2030-01-07 is a Monday. */
const at = (day: number, hour: number, min = 0) => new Date(2030, 0, day, hour, min)
const node = (id: string, itemIds: string[], position: number, secs: number | null, more: Partial<PlanNode> = {}): PlanNode =>
  ({ id, itemIds, position, secs, ...more })
const dues = (m: Map<string, { at: Date }>) => Object.fromEntries([...m].map(([k, v]) => [k, v.at.getTime()]))

describe('working time, both ways', () => {
  it('between two moments: only the working hours of working days', () => {
    // Friday 14:00 to Monday 10:00: Friday 2 h, Monday 2 h.
    expect(labSecondsBetween(at(4, 14), at(7, 10), WEEK)).toBe(4 * H)
    expect(labSecondsBetween(at(7, 10), at(4, 14), WEEK)).toBe(0)
    expect(labSecondsBetween(at(4, 14), at(7, 10), null)).toBe(68 * H)
  })

  it('backwards over a weekend; the start of a working day is the end of the one before', () => {
    expect(labSubSeconds(at(7, 10), 4 * H, WEEK)).toEqual(at(4, 14))
    expect(labSubSeconds(at(7, 10), 2 * H, WEEK)).toEqual(at(4, 16))
    expect(labSubSeconds(at(7, 10), 0, WEEK)).toEqual(at(7, 10))
    // A moment after hours counts from the day's end.
    expect(labSubSeconds(at(7, 20), 1 * H, WEEK)).toEqual(at(7, 15))
    expect(labSubSeconds(at(7, 10), 3 * H, null)).toEqual(at(7, 7))
  })
})

describe('the proposal, backwards from the job\'s due date', () => {
  it('a line of steps: each due when the next must start, the last at the due date, the weekend left out', () => {
    // Design 4 h -> Milling 6 h -> Valmis 1 h, due Monday 10:00.
    const p = proposeStepDues([
      node('d', ['a'], 0, 4 * H), node('m', ['a'], 1, 6 * H), node('v', ['a'], 2, 1 * H),
    ], at(7, 10), at(1, 8), WEEK)
    expect(dues(p)).toEqual({
      v: at(7, 10).getTime(),
      // Valmis starts Monday 09:00; Milling's 6 h before that: Monday 08:00-09:00 and Friday 11:00-16:00.
      m: at(7, 9).getTime(),
      d: at(4, 11).getTime(),
    })
  })

  it('parallel paths are planned each on its own, joined where they meet', () => {
    // a: Design 2 h -> Milling 3 h -> Valmis (both, 1 h); b: Design 1 h -> Valmis. Calendar hours.
    const p = proposeStepDues([
      node('da', ['a'], 0, 2 * H), node('db', ['b'], 1, 1 * H), node('ma', ['a'], 2, 3 * H), node('v', ['a', 'b'], 3, 1 * H),
    ], at(10, 12), at(1, 8), null)
    expect(dues(p)).toEqual({
      v: at(10, 12).getTime(), ma: at(10, 11).getTime(), da: at(10, 8).getTime(), db: at(10, 11).getTime(),
    })
  })

  it('a step done together for several items is due before the earliest step after it on any of them', () => {
    // Design (a+b) -> Milling a 3 h, Layering b 5 h -> Valmis (both).
    const p = proposeStepDues([
      node('d', ['a', 'b'], 0, 2 * H), node('ma', ['a'], 1, 3 * H), node('lb', ['b'], 2, 5 * H), node('v', ['a', 'b'], 3, 0),
    ], at(10, 16), at(1, 8), null)
    expect(dues(p)).toEqual({ v: at(10, 16).getTime(), ma: at(10, 16).getTime(), lb: at(10, 16).getTime(), d: at(10, 11).getTime() })
  })

  it('no step known: the time from now to the due date spread evenly', () => {
    // Monday 08:00 to Wednesday 16:00 in working hours: 24 h over 3 steps, 8 h (a working day) each.
    const p = proposeStepDues([node('d', ['a'], 0, null), node('m', ['a'], 1, null), node('v', ['a'], 2, null)], at(9, 16), at(7, 8), WEEK)
    expect(dues(p)).toEqual({ v: at(9, 16).getTime(), m: at(8, 16).getTime(), d: at(7, 16).getTime() })
    expect(p.get('m')!.source).toBe('even')
  })

  it('a step with no time known takes as long as the known ones on average, never more than they leave', () => {
    // Monday 08:00 to 16:00 (8 working hours): Design 2 h known; Milling and Valmis unknown: 2 h each (the average), not 3.
    const p = proposeStepDues([node('d', ['a'], 0, 2 * H), node('m', ['a'], 1, null), node('v', ['a'], 2, null)], at(7, 16), at(7, 8), WEEK)
    expect(dues(p)).toEqual({ v: at(7, 16).getTime(), m: at(7, 14).getTime(), d: at(7, 12).getTime() })
    // The known ones take 6 h of 8: the two unknown share the 2 h left, 1 h each.
    const r = proposeStepDues([node('d', ['a'], 0, 6 * H), node('m', ['a'], 1, null), node('v', ['a'], 2, null)], at(7, 16), at(7, 8), WEEK)
    expect(dues(r)).toEqual({ v: at(7, 16).getTime(), m: at(7, 15).getTime(), d: at(7, 14).getTime() })
    // Less time than the known steps take: the unknown ones get none (due with the step after them), and the plan falls before now.
    const q = proposeStepDues([node('d', ['a'], 0, 10 * H), node('v', ['a'], 1, null)], at(7, 16), at(7, 8), WEEK)
    expect(dues(q)).toEqual({ v: at(7, 16).getTime(), d: at(7, 16).getTime() })
  })

  it('done and skipped steps are left out: nothing proposed for them, no time taken', () => {
    const p = proposeStepDues([
      node('d', ['a'], 0, 2 * H, { done: true }), node('s', ['a'], 1, 5 * H, { skipped: true }), node('m', ['a'], 2, 1 * H), node('v', ['a'], 3, 1 * H),
    ], at(10, 12), at(1, 8), null)
    expect(dues(p)).toEqual({ v: at(10, 12).getTime(), m: at(10, 11).getTime() })
  })

  it('a step of a job made before the flow covers every item', () => {
    const p = proposeStepDues([node('d', [], 0, 1 * H), node('ma', ['a'], 1, 2 * H), node('mb', ['b'], 2, 4 * H)], at(10, 12), at(1, 8), null)
    expect(p.get('d')!.at).toEqual(at(10, 8))
  })

  it('a date that falls between quarters is rounded down; the job\'s own due date never', () => {
    const p = proposeStepDues([node('d', ['a'], 0, 1.3 * H), node('v', ['a'], 1, 0.6 * H)], at(10, 12, 50), at(1, 8), null)
    // Valmis starts 12:14: Design due 12:00 (12:14 rounded down); Valmis at 12:50 itself.
    expect(p.get('d')!.at).toEqual(at(10, 12, 0))
    expect(p.get('v')!.at).toEqual(at(10, 12, 50))
  })
})

describe('a step\'s expected time', () => {
  const rows = [{ stage_key: 'disain', kind: 'Crown + Veneer', item_count: 2, plan_hours: 3 }, { stage_key: 'disain', kind: 'Crown', item_count: 1, plan_hours: 1.5 }]

  it('the lab\'s typical time for the step, kind and count; else "usually takes"; else none', () => {
    expect(planSeconds('disain', 'Veneer + Crown', 2, rows, {})).toEqual({ secs: 3 * H, source: 'stats' })
    expect(planSeconds('disain', 'Crown', 1, rows, { disain: 9 })).toEqual({ secs: 1.5 * H, source: 'stats' })
    expect(planSeconds('disain', 'Crown', 3, rows, { disain: 2 })).toEqual({ secs: 2 * H, source: 'usual' })
    expect(planSeconds('freesimine', 'Crown', 1, rows, {})).toBeNull()
  })

  it('a node\'s kind as the database names it', () => {
    expect(nodeKind([{ too: 'Veneer' }, { too: ' Crown ' }, { too: 'Veneer' }, { too: '' }])).toBe('Crown + Veneer')
  })
})

describe('the flow with its proposed dates', () => {
  const n = (id: string, position: number, more: Partial<FlowNode> = {}): FlowNode =>
    ({ id, stageKey: id, itemIds: ['a'], people: [], skipped: false, position, ...more })
  const plan = { rows: [], usual: { disain: 2, valmis: 1 }, hours: null }

  it('a date set by hand and a done step stay; a skipped step has none; the rest follow the due date', () => {
    const nodes = [
      n('disain', 0, { doneAt: '2030-01-01T10:00:00Z', dueAt: '2030-01-02T10:00:00.000Z' }),
      n('print', 1, { dueAt: '2030-01-09T09:00:00.000Z', dueManual: true }),
      n('glasuur', 2, { skipped: true, dueAt: '2030-01-09T09:00:00.000Z' }),
      n('valmis', 3),
    ]
    const out = withProposedDues(nodes, [{ id: 'a', too: 'Crown' }], at(10, 12), plan, at(1, 8))
    expect(out.map(x => [x.id, x.dueAt ?? null, !!x.dueManual])).toEqual([
      ['disain', '2030-01-02T10:00:00.000Z', false],
      ['print', '2030-01-09T09:00:00.000Z', true],
      ['glasuur', null, false],
      ['valmis', at(10, 12).toISOString(), false],
    ])
  })

  it('without the job\'s due date nothing is proposed: every node keeps its date', () => {
    const nodes = [n('disain', 0, { dueAt: '2030-01-02T10:00:00.000Z' }), n('valmis', 1)]
    expect(withProposedDues(nodes, [], null, plan, at(1, 8))).toEqual(nodes)
  })
})

describe('overdue', () => {
  const now = at(7, 12)
  it('passed and not done, not skipped: overdue; otherwise due or nothing', () => {
    expect(stepDueState({ dueAt: at(7, 11).toISOString(), doneAt: null, skipped: false }, now)).toBe('overdue')
    expect(stepDueState({ dueAt: at(7, 13).toISOString(), doneAt: null, skipped: false }, now)).toBe('due')
    expect(stepDueState({ dueAt: at(7, 11).toISOString(), doneAt: at(7, 10).toISOString(), skipped: false }, now)).toBeNull()
    expect(stepDueState({ dueAt: at(7, 11).toISOString(), doneAt: null, skipped: true }, now)).toBeNull()
    expect(stepDueState({ dueAt: null, doneAt: null, skipped: false }, now)).toBeNull()
  })

  it('the board card: the earliest date of the steps current now', () => {
    const nodes: FlowNode[] = [
      { id: '1', stageKey: 'disain', itemIds: ['a'], people: [], skipped: false, position: 0, doneAt: 'x', dueAt: at(6, 9).toISOString() },
      { id: '2', stageKey: 'print', itemIds: ['a'], people: [], skipped: false, position: 1, dueAt: at(8, 9).toISOString() },
      { id: '3', stageKey: 'disain', itemIds: ['b'], people: [], skipped: false, position: 2, dueAt: at(7, 15).toISOString() },
      { id: '4', stageKey: 'valmis', itemIds: ['a', 'b'], people: [], skipped: false, position: 3, dueAt: at(7, 10).toISOString() },
    ]
    expect(currentStepDue(nodes)).toEqual({ stageKey: 'disain', at: at(7, 15).toISOString() })
    expect(currentStepDue(nodes.map(x => ({ ...x, dueAt: null })))).toBeNull()
  })
})
