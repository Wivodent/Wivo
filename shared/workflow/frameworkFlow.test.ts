/**
 * The steps of a shared framework (docs/PLAN-FRAMEWORK.md §7): the bar's own
 * steps first, then one shared node per later step with its items; an
 * existing job's flow after the bar changed (rejoinBar), a done node never
 * changed; and the step due dates (sql/190) planned through the bar.
 */
import { describe, it, expect } from 'vitest'
import {
  buildFlow, nodeStates, reconcileFlow, setNodePeople, splitNode, withProgress, flowPayload, nodesFromRows,
  type FlowNode, type FlowSteps, type ItemStep,
} from './flow'
import { barGroup, barOnInNodes, barOwnSteps, barSteps, barsOffTheirSteps, rejoinBar, rejoinBars } from './frameworkFlow'
import { proposeStepDues, withProposedDues } from '../schedule/stepDue'

const ORDER = ['disain', 'raamidisain', 'freesimine', 'kihtimine', 'glasuur', 'valmis']
const MAKING = (k: string) => k === 'freesimine'
const st = (keys: string[], who = 'p'): ItemStep[] => keys.map(key => ({ key, people: [who] }))
const label = (nodes: FlowNode[]) => nodes.map(n => `${n.stageKey}:${n.itemIds.join('+')}`)

/** The plan's example: crowns C (12, 11), implant bridge B (15–13), bar X under both. */
function example(): FlowSteps {
  const own = st(['raamidisain', 'freesimine'], 'mari')
  return {
    C: { type: 'Kroon', steps: st(['disain', 'freesimine', 'kihtimine', 'glasuur', 'valmis']) },
    B: { type: 'Implantaadisild', steps: st(['disain', 'kihtimine', 'glasuur', 'valmis']) },
    X: { type: 'Titanium bar', steps: own, base: own },
  }
}
const CASE = ['B', 'C', 'X']
const BAR = { barId: 'X', memberIds: ['B', 'C'] }

describe('the bar\'s own steps (§7.1, 1)', () => {
  const job = st(['disain', 'freesimine', 'kihtimine', 'glasuur', 'valmis'])
  it('its type\'s own template: all of it but the final step', () => {
    expect(barOwnSteps(st(['raamidisain', 'freesimine', 'valmis']), true, 'valmis', MAKING).map(s => s.key)).toEqual(['raamidisain', 'freesimine'])
  })
  it('the job\'s template: up to and including its first making step; with none, the first step only', () => {
    expect(barOwnSteps(job, false, 'valmis', MAKING).map(s => s.key)).toEqual(['disain', 'freesimine'])
    expect(barOwnSteps(st(['disain', 'kihtimine', 'valmis']), false, 'valmis', MAKING).map(s => s.key)).toEqual(['disain'])
  })
})

describe('barSteps: the plan\'s example, node by node (§7.1)', () => {
  const steps = barSteps(example(), [BAR], ORDER)
  const nodes = buildFlow(steps, CASE, ORDER)

  it('the items\' own steps first (the bar\'s beside them), then Layering, Glaze and Done each one node for [bridge, crowns, bar]', () => {
    expect(label(nodes)).toEqual([
      'disain:B', 'disain:C', 'raamidisain:X', 'freesimine:C', 'freesimine:X',
      'kihtimine:B+C+X', 'glasuur:B+C+X', 'valmis:B+C+X',
    ])
    expect(nodes.filter(n => n.itemIds.includes('X') && n.itemIds.length > 1).every(n => n.group === barGroup('X'))).toBe(true)
  })

  it('Layering waits until the bar\'s Milling (and every item\'s earlier steps) are done', () => {
    const done = (ids: string[]) => nodes.map(n => (ids.includes(n.id) ? { ...n, doneAt: '2026-12-03' } : n))
    const layering = nodes.find(n => n.stageKey === 'kihtimine')!
    const allButBarMilling = nodes.filter(n => n.position < layering.position && !(n.stageKey === 'freesimine' && n.itemIds[0] === 'X')).map(n => n.id)
    expect(nodeStates(done(allButBarMilling)).get(layering.id)).toBe('waiting')
    const all = nodes.filter(n => n.position < layering.position).map(n => n.id)
    expect(nodeStates(done(all)).get(layering.id)).toBe('now')
  })

  it('the same object again when nothing changes (no loop in Add Job)', () => {
    expect(barSteps(steps, [BAR], ORDER)).toBe(steps)
    expect(barSteps(example(), [], ORDER)).toEqual(example())
  })

  it('the members\' defaults carry the group too, so a rebuild does not take it for an edit', () => {
    const withBase: FlowSteps = { ...example(), C: { ...example().C, base: example().C.steps } }
    const s = barSteps(withBase, [BAR], ORDER)
    expect(s.C.base!.find(x => x.key === 'kihtimine')!.group).toBe(barGroup('X'))
    const r = reconcileFlow(s, CASE.map(id => ({ id, type: s[id].type })), () => [])
    expect(r.steps).toBe(s)
  })

  it('people set on a shared node stay; Split by hand stays split', () => {
    const glaze = nodes.find(n => n.stageKey === 'glasuur')!
    const s1 = barSteps(setNodePeople(steps, glaze, ['anna']), [BAR], ORDER)
    expect(buildFlow(s1, CASE, ORDER).find(n => n.stageKey === 'glasuur')!.people).toEqual(['anna'])
    const split = barSteps(splitNode(steps, glaze), [BAR], ORDER)
    expect(label(buildFlow(split, CASE, ORDER)).filter(l => l.startsWith('glasuur'))).toEqual(['glasuur:B', 'glasuur:C', 'glasuur:X'])
  })

  it('an item taken off the bar leaves its shared nodes; the bar\'s later steps follow its items', () => {
    const s = barSteps(steps, [{ barId: 'X', memberIds: ['C'] }], ORDER)
    expect(label(buildFlow(s, CASE, ORDER))).toEqual([
      'disain:B', 'disain:C', 'raamidisain:X', 'freesimine:C', 'freesimine:X',
      'kihtimine:B', 'kihtimine:C+X', 'glasuur:B', 'glasuur:C+X', 'valmis:B', 'valmis:C+X',
    ])
    // The bar removed: no bar group anywhere.
    const gone = { ...s }
    delete gone.X
    const none = barSteps(gone, [], ORDER)
    expect(Object.values(none).flatMap(f => f.steps).some(x => x.group?.startsWith('~bar:'))).toBe(false)
  })

  it('two bars: each its own shared nodes', () => {
    const two: FlowSteps = {
      ...example(),
      D: { type: 'Kroon', steps: st(['disain', 'kihtimine', 'valmis']) },
      Y: { type: 'Titanium bar', steps: st(['freesimine']), base: st(['freesimine']) },
    }
    const s = barSteps(two, [BAR, { barId: 'Y', memberIds: ['D'] }], ORDER)
    expect(label(buildFlow(s, ['B', 'C', 'X', 'D', 'Y'], ORDER)).filter(l => l.startsWith('valmis'))).toEqual(['valmis:B+C+X', 'valmis:D+Y'])
  })

  it('create_job gets the bar\'s id in the shared nodes\' items (job_stage.work_item_ids)', () => {
    const payload = flowPayload(nodes)
    expect(payload.find(n => n.stage_key === 'kihtimine')!.items).toEqual(['B', 'C', 'X'])
    expect(payload.find(n => n.stage_key === 'raamidisain')!.items).toEqual(['X'])
  })
})

describe('rejoinBar: an existing job (§7.3)', () => {
  const ITEMS = [{ id: 'B', type: 'b' }, { id: 'C', type: 'c' }, { id: 'X', type: 'x' }]
  /** The example as saved rows: Design and the bar's design done. */
  const saved = (): FlowNode[] => buildFlow(barSteps(example(), [BAR], ORDER), CASE, ORDER).map((n, i) => ({
    ...n, id: `r${i}`, rowId: `r${i}`, group: `r${i}`, ...(i < 3 ? { doneAt: '2026-12-02' } : {}),
  }))
  const rebuilt = (nodes: FlowNode[], steps: FlowSteps) => withProgress(buildFlow(steps, CASE, ORDER), nodes)

  it('nothing changed: the same nodes, the same rows', () => {
    const nodes = saved()
    const out = rebuilt(nodes, rejoinBar(nodes, ITEMS, { ...BAR, wasOn: ['B', 'C'] }, ORDER))
    expect(label(out)).toEqual(label(nodes))
    expect(out.map(n => n.rowId)).toEqual(nodes.map(n => n.rowId))
  })

  it('an item unticked leaves the bar\'s not-done nodes (a node of its own); done nodes are never changed', () => {
    const nodes = saved().map(n => (n.stageKey === 'kihtimine' ? { ...n, doneAt: '2026-12-03' } : n))
    const out = rebuilt(nodes, rejoinBar(nodes, ITEMS, { barId: 'X', memberIds: ['C'], wasOn: ['B', 'C'] }, ORDER))
    expect(label(out)).toEqual([
      'disain:B', 'disain:C', 'raamidisain:X', 'freesimine:C', 'freesimine:X',
      'kihtimine:B+C+X', 'glasuur:B', 'glasuur:C+X', 'valmis:B', 'valmis:C+X',
    ])
    // Every done node: the same row, the same items, still done.
    for (const n of nodes.filter(x => x.doneAt)) {
      const o = out.find(x => x.rowId === n.rowId)!
      expect([o.itemIds, o.doneAt]).toEqual([n.itemIds, n.doneAt])
    }
  })

  it('an item ticked joins the bar\'s not-done nodes of its later steps', () => {
    const nodes = nodesFromRows(saved().map(n => ({
      id: n.rowId!, stageKey: n.stageKey, position: n.position, people: n.people, skipped: false, doneAt: n.doneAt ?? null,
      itemIds: n.itemIds.filter(id => id !== 'B'),
    })).concat([
      { id: 'b1', stageKey: 'disain', position: 0.5, itemIds: ['B'], people: ['p'], skipped: false, doneAt: '2026-12-02' },
      { id: 'b2', stageKey: 'kihtimine', position: 5.5, itemIds: ['B'], people: ['p'], skipped: false, doneAt: null },
      { id: 'b3', stageKey: 'valmis', position: 7.5, itemIds: ['B'], people: ['p'], skipped: false, doneAt: null },
    ]).filter(r => r.itemIds.length > 0), CASE)
    const out = rebuilt(nodes, rejoinBar(nodes, ITEMS, { barId: 'X', memberIds: ['B', 'C'], wasOn: ['C'] }, ORDER))
    expect(label(out).filter(l => /^(kihtimine|valmis)/.test(l))).toEqual(['kihtimine:B+C+X', 'valmis:B+C+X'])
  })

  it('a new bar on an existing job: its own steps, then it joins its items\' later nodes', () => {
    const plain: FlowSteps = { C: example().C, B: example().B, X: { type: 'x', steps: [] } }
    const nodes = buildFlow(plain, CASE, ORDER).map((n, i) => ({ ...n, id: `r${i}`, rowId: `r${i}`, group: `r${i}`, ...(i < 2 ? { doneAt: '2026-12-02' } : {}) }))
    const out = rebuilt(nodes, rejoinBar(nodes, ITEMS, BAR, ORDER, st(['raamidisain', 'freesimine'])))
    expect(label(out)).toEqual([
      'disain:B', 'disain:C', 'raamidisain:X', 'freesimine:C', 'freesimine:X',
      'kihtimine:B+C+X', 'glasuur:B+C+X', 'valmis:B+C+X',
    ])
    expect(out.slice(0, 2).every(n => n.doneAt)).toBe(true)
  })
})

describe('"The bar\'s items changed: update the steps" on the job page (§7.3)', () => {
  const ITEMS = [{ id: 'B', type: 'b' }, { id: 'C', type: 'c' }, { id: 'X', type: 'x' }]
  const saved = (): FlowNode[] => buildFlow(barSteps(example(), [BAR], ORDER), CASE, ORDER).map((n, i) => ({
    ...n, id: `r${i}`, rowId: `r${i}`, group: `r${i}`, ...(i < 3 ? { doneAt: '2026-12-02' } : {}),
  }))

  it('the items a bar\'s nodes share: its items as the steps were made', () => {
    expect(barOnInNodes(saved(), 'X')).toEqual(['B', 'C'])
  })
  it('nothing changed: nothing to update; a job without nodes, or a bar on no item: nothing', () => {
    expect(barsOffTheirSteps(saved(), [BAR])).toEqual([])
    expect(barsOffTheirSteps([], [BAR])).toEqual([])
    expect(barsOffTheirSteps(saved(), [{ barId: 'X', memberIds: [] }])).toEqual([])
    expect(rejoinBars(saved(), ITEMS, [BAR], ORDER, () => [])).toBeNull()
  })
  it('an item taken off (saved in Edit job): asked; updated, it leaves the shared nodes not done, and then nothing is asked', () => {
    const nodes = saved()
    const now = { barId: 'X', memberIds: ['C'] }
    expect(barsOffTheirSteps(nodes, [now])).toEqual([{ ...now, wasOn: ['B', 'C'] }])
    const steps = rejoinBars(nodes, ITEMS, [now], ORDER, () => [])!
    const out = withProgress(buildFlow(steps, CASE, ORDER), nodes)
    expect(label(out).filter(l => l.startsWith('kihtimine'))).toEqual(['kihtimine:B', 'kihtimine:C+X'])
    expect(barsOffTheirSteps(out, [now])).toEqual([])
  })
  it('a shared node already done is never a reason to ask (it is never changed)', () => {
    const nodes = saved().map(n => (n.itemIds.length === 3 ? { ...n, doneAt: '2026-12-03' } : n))
    expect(barsOffTheirSteps(nodes, [{ barId: 'X', memberIds: ['C'] }])).toEqual([])
  })
  it('a new bar made in Edit job (no node yet): asked; its own steps from ownOf, then its items\' later nodes', () => {
    const plain: FlowSteps = { C: example().C, B: example().B, X: { type: 'x', steps: [] } }
    const nodes = buildFlow(plain, CASE, ORDER).map((n, i) => ({ ...n, id: `r${i}`, rowId: `r${i}`, group: `r${i}` }))
    expect(barsOffTheirSteps(nodes, [BAR]).map(b => b.barId)).toEqual(['X'])
    const steps = rejoinBars(nodes, ITEMS, [BAR], ORDER, id => (id === 'X' ? st(['raamidisain', 'freesimine']) : []))!
    expect(label(withProgress(buildFlow(steps, CASE, ORDER), nodes))).toEqual([
      'disain:B', 'disain:C', 'raamidisain:X', 'freesimine:C', 'freesimine:X',
      'kihtimine:B+C+X', 'glasuur:B+C+X', 'valmis:B+C+X',
    ])
  })
})

describe('step due dates through a bar (sql/190, shared/schedule/stepDue)', () => {
  const nodes = buildFlow(barSteps(example(), [BAR], ORDER), CASE, ORDER)
  const due = new Date(2026, 11, 20, 17, 0)
  const now = new Date(2026, 11, 3, 9, 0)
  const hours = (n: FlowNode) => ({ id: n.id, itemIds: n.itemIds, position: n.position, secs: 8 * 3600 })

  it('the bar\'s own Milling is due before the shared Layering starts, as each item\'s earlier steps are', () => {
    const p = proposeStepDues(nodes.map(hours), due, now, null)
    const at = (key: string, item: string) => p.get(nodes.find(n => n.stageKey === key && n.itemIds.includes(item))!.id)!.at.getTime()
    expect(at('freesimine', 'X')).toBeLessThanOrEqual(at('kihtimine', 'X') - 8 * 3600 * 1000)
    expect(at('freesimine', 'C')).toBe(at('freesimine', 'X'))
    expect(at('raamidisain', 'X')).toBeLessThan(at('freesimine', 'X'))
    expect(at('valmis', 'X')).toBe(due.getTime())
  })

  it('the whole flow gets dates: a shared node one date for all its items', () => {
    const out = withProposedDues(nodes, [{ id: 'B', too: 'Implantaadisild' }, { id: 'C', too: 'Kroon' }, { id: 'X', too: 'Titanium bar' }], due,
      { rows: [], usual: { raamidisain: 4, freesimine: 6, kihtimine: 8, glasuur: 2, valmis: 1, disain: 4 }, hours: null }, now)
    expect(out.every(n => typeof n.dueAt === 'string')).toBe(true)
    const shared = out.filter(n => n.itemIds.length === 3)
    expect(shared.map(n => n.stageKey)).toEqual(['kihtimine', 'glasuur', 'valmis'])
  })
})
