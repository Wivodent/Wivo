import { describe, it, expect } from 'vitest'
import {
  orderKeys, buildFlow, reconcileFlow, setNodePeople, setNodeSkipped, addStepAfter, mergeNodes, splitNode,
  mergeCandidates, nodesFromRows, stepsFromNodes, withProgress, flowPayload, nodeStates, flowProgress, flowStatus,
  layoutFlow, isFlowJob, sameFlow, type FlowSteps, type FlowNode, type FlowRow,
} from './flow'

const ORDER = ['disain', 'print', 'puhastus', 'kihtimine', 'freesimine', 'glasuur', 'valmis']
const MARI = 'mari', JAAN = 'jaan', TEHNIK = 'tehnik', ANNA = 'anna', LUKS = 'luks'

/** The JobFlow board: veneers (V) and a crown (C). */
function board(): FlowSteps {
  return {
    V: { type: 'Laminaat', steps: [
      { key: 'disain', people: [MARI] }, { key: 'print', people: [TEHNIK] }, { key: 'puhastus', people: [TEHNIK] },
      { key: 'kihtimine', people: [ANNA] }, { key: 'glasuur', people: [TEHNIK] }, { key: 'valmis', people: [LUKS] },
    ] },
    C: { type: 'Kroon', steps: [
      { key: 'disain', people: [JAAN] }, { key: 'print', people: [TEHNIK] }, { key: 'puhastus', people: [TEHNIK] },
      { key: 'freesimine', people: [TEHNIK] }, { key: 'glasuur', people: [TEHNIK] }, { key: 'valmis', people: [LUKS] },
    ] },
  }
}
const label = (nodes: FlowNode[]) => nodes.map(n => `${n.stageKey}:${n.itemIds.join('+')}`)

describe('building the flow', () => {
  it('the board: two designs, shared printing and cleaning, a branch, merged again at glazing', () => {
    const nodes = buildFlow(board(), ['V', 'C'], ORDER)
    expect(label(nodes)).toEqual([
      'disain:V', 'disain:C', 'print:V+C', 'puhastus:V+C', 'kihtimine:V', 'freesimine:C', 'glasuur:V+C', 'valmis:V+C',
    ])
    expect(nodes.map(n => n.position)).toEqual([0, 1, 2, 3, 4, 5, 6, 7])
    expect(nodes[0].people).toEqual([MARI])
  })

  it('the same doer on the same step is one node; one item alone is a line', () => {
    const s = board()
    s.C.steps[0].people = [MARI]
    expect(label(buildFlow(s, ['V', 'C'], ORDER))[0]).toBe('disain:V+C')
    expect(label(buildFlow({ V: s.V }, ['V'], ORDER))).toEqual(s.V.steps.map(x => `${x.key}:V`))
  })

  it('order: each item keeps its own, the clinic order breaks ties and disagreements', () => {
    expect(orderKeys([['a', 'c'], ['b', 'c']], ['b', 'a', 'c'])).toEqual(['b', 'a', 'c'])
    expect(orderKeys([['x', 'a']], ['a'])).toEqual(['x', 'a'])
    expect(orderKeys([['a', 'b'], ['b', 'a']], ['b', 'a'])).toEqual(['b', 'a'])
  })
})

describe('editing', () => {
  const build = (s: FlowSteps) => buildFlow(s, ['V', 'C'], ORDER)

  it('a doer: the two designs join when they get the same person', () => {
    let s = board()
    const nodes = build(s)
    s = setNodePeople(s, nodes[1], [MARI])
    expect(label(build(s))[0]).toBe('disain:V+C')
  })

  it('split, then do together again, whatever the people', () => {
    let s = board()
    const printing = build(s)[2]
    s = splitNode(s, printing)
    expect(label(build(s)).slice(2, 4)).toEqual(['print:V', 'print:C'])
    const [pv, pc] = build(s).slice(2, 4)
    s = setNodePeople(s, pc, [ANNA])
    s = mergeNodes(s, pv, { ...pc, people: [ANNA] })
    const merged = build(s)[2]
    expect(label([merged])).toEqual(['print:V+C'])
    expect(merged.people).toEqual([TEHNIK])
  })

  it('skip and take back; a skipped item leaves the shared node', () => {
    let s = board()
    const glaze = build(s)[6]
    s = setNodeSkipped(s, glaze, true)
    expect(build(s)[6]).toMatchObject({ stageKey: 'glasuur', skipped: true, itemIds: ['V', 'C'] })
    s = setNodeSkipped(s, glaze, false)
    expect(build(s)[6].skipped).toBe(false)
  })

  it('add a step after a node, on its items only', () => {
    let s = board()
    s = addStepAfter(s, build(s)[4], 'freesimine', [ANNA]) // kihtimine:V → also milling for V, by Anna
    expect(s.V.steps.map(x => x.key)).toEqual(['disain', 'print', 'puhastus', 'kihtimine', 'freesimine', 'glasuur', 'valmis'])
    expect(label(build(s))).toContain('freesimine:V')
    expect(label(build(s))).toContain('freesimine:C')
  })

  it('candidates for "do together": the other nodes of the step', () => {
    const nodes = build(board())
    expect(mergeCandidates(nodes, nodes[0]).map(n => n.id)).toEqual([nodes[1].id])
    expect(mergeCandidates(nodes, nodes[2])).toEqual([])
  })
})

describe('following the items', () => {
  const defaults = (item: { id: string; type: string }) =>
    item.type === 'Kroon' ? board().C.steps : board().V.steps

  it('a new item gets its defaults, a removed one goes, a changed type starts again, edits stay', () => {
    let s = reconcileFlow({}, [{ id: 'V', type: 'Laminaat' }], defaults)
    s = { ...s, V: { ...s.V, steps: s.V.steps.map(x => (x.key === 'glasuur' ? { ...x, skipped: true } : x)) } }
    const two = reconcileFlow(s, [{ id: 'V', type: 'Laminaat' }, { id: 'C', type: 'Kroon' }], defaults)
    expect(two.V).toBe(s.V)
    expect(two.C.type).toBe('Kroon')
    expect(reconcileFlow(two, [{ id: 'V', type: 'Laminaat' }, { id: 'C', type: 'Kroon' }], defaults)).toBe(two)
    const retyped = reconcileFlow(two, [{ id: 'V', type: 'Kroon' }], defaults)
    expect(Object.keys(retyped)).toEqual(['V'])
    expect(retyped.V.steps.find(x => x.key === 'glasuur')?.skipped).toBeUndefined()
  })
})

describe('progress', () => {
  const done = (nodes: FlowNode[], ...i: number[]) => nodes.map((n, k) => (i.includes(k) ? { ...n, doneAt: '2026-11-30' } : n))

  it('the board: 3 of 8 done, cleaning now; then layering and milling now together', () => {
    let nodes = done(buildFlow(board(), ['V', 'C'], ORDER), 0, 1, 2)
    let p = flowProgress(nodes)
    expect([p.done, p.total]).toEqual([3, 8])
    expect(p.now.map(n => n.stageKey)).toEqual(['puhastus'])
    expect(p.next.map(n => n.stageKey)).toEqual(['kihtimine', 'freesimine'])
    expect(flowStatus(nodes)).toBe('puhastus')

    nodes = done(nodes, 3)
    p = flowProgress(nodes)
    expect(p.now.map(n => n.stageKey)).toEqual(['kihtimine', 'freesimine'])
    expect(p.next.map(n => n.stageKey)).toEqual(['glasuur'])
    nodes = done(nodes, 5) // milling done, layering not: glazing waits for the veneers
    expect(nodeStates(nodes).get(nodes[6].id)).toBe('waiting')
    expect(flowStatus(nodes)).toBe('kihtimine')
  })

  it('one design done, the other not: the shared printing waits; a skipped node does not hold anything up', () => {
    const nodes = done(buildFlow(board(), ['V', 'C'], ORDER), 0)
    const st = nodeStates(nodes)
    expect([st.get(nodes[0].id), st.get(nodes[1].id), st.get(nodes[2].id)]).toEqual(['done', 'now', 'waiting'])
    const skipped = nodes.map((n, i) => (i === 1 ? { ...n, skipped: true } : n))
    expect(nodeStates(skipped).get(nodes[2].id)).toBe('now')
    expect(flowProgress(skipped).total).toBe(7)
  })

  it('all done: the status is the last step', () => {
    const nodes = buildFlow(board(), ['V', 'C'], ORDER).map(n => ({ ...n, doneAt: 'x' }))
    expect(flowStatus(nodes)).toBe('valmis')
    expect(flowProgress(nodes).now).toEqual([])
  })
})

describe('layout', () => {
  it('columns follow the paths; branches share a column; edges carry their items', () => {
    const nodes = buildFlow(board(), ['V', 'C'], ORDER)
    const l = layoutFlow(nodes, ['V', 'C'])
    expect(nodes.map(n => l.at.get(n.id)!.col)).toEqual([0, 0, 1, 2, 3, 3, 4, 5])
    expect(nodes.map(n => l.at.get(n.id)!.row)).toEqual([0, 1, 0, 0, 0, 1, 0, 0])
    expect([l.columns, l.rows]).toEqual([6, 2])
    const byPair = (a: number, b: number) => l.edges.find(e => e.from === nodes[a].id && e.to === nodes[b].id)?.itemIds
    expect(byPair(0, 2)).toEqual(['V'])
    expect(byPair(1, 2)).toEqual(['C'])
    expect(byPair(2, 3)).toEqual(['V', 'C'])
    expect(byPair(3, 4)).toEqual(['V'])
    expect(byPair(5, 6)).toEqual(['C'])
    expect(l.edges).toHaveLength(8)
  })
})

describe('the job rows', () => {
  const rows = (): FlowRow[] => buildFlow(board(), ['V', 'C'], ORDER).map((n, i) => ({
    id: `row${i}`, stageKey: n.stageKey, position: i, itemIds: n.itemIds, people: n.people, skipped: false,
    doneAt: i < 2 ? '2026-11-30' : null,
  }))

  it('rows → nodes → each item\'s steps → the same nodes, row ids kept, done marks back', () => {
    const nodes = nodesFromRows(rows(), ['V', 'C'])
    expect(isFlowJob(rows())).toBe(true)
    const steps = stepsFromNodes(nodes, [{ id: 'V', type: 'Laminaat' }, { id: 'C', type: 'Kroon' }])
    const rebuilt = withProgress(buildFlow(steps, ['V', 'C'], ORDER), nodes)
    expect(sameFlow(rebuilt, nodes)).toBe(true)
    expect(rebuilt.map(n => n.rowId)).toEqual(nodes.map(n => n.rowId))
    expect(rebuilt[0].doneAt).toBe('2026-11-30')
    expect(flowPayload(rebuilt)[2]).toEqual({ id: 'row2', stage_key: 'print', items: ['V', 'C'], people: [TEHNIK], skipped: false })
  })

  it('split a saved node: the first item keeps its row, the other is new', () => {
    const nodes = nodesFromRows(rows(), ['V', 'C'])
    let steps = stepsFromNodes(nodes, [{ id: 'V', type: 'Laminaat' }, { id: 'C', type: 'Kroon' }])
    steps = splitNode(steps, nodes[2])
    const rebuilt = withProgress(buildFlow(steps, ['V', 'C'], ORDER), nodes)
    const prints = rebuilt.filter(n => n.stageKey === 'print')
    expect(prints.map(n => [n.itemIds.join(), n.rowId])).toEqual([['V', 'row2'], ['C', null]])
    expect(flowPayload(rebuilt).filter(p => p.stage_key === 'print').map(p => p.id)).toEqual(['row2', undefined])
  })

  it('a job made before the flow: rows without items cover every item, and it is not a flow job', () => {
    const old: FlowRow[] = [{ id: 'a', stageKey: 'disain', position: 0, itemIds: null, people: [], skipped: false, doneAt: null }]
    expect(isFlowJob(old)).toBe(false)
    expect(nodesFromRows(old, ['V', 'C'])[0].itemIds).toEqual(['V', 'C'])
  })
})
