import { describe, it, expect } from 'vitest'
import {
  orderKeys, buildFlow, reconcileFlow, rebaseItem, applyRebuild, setNodePeople, setNodeSkipped, setNodeDue, addStepAfter, mergeNodes, splitNode,
  mergeCandidates, offerTogether, nodesFromRows, stepsFromNodes, withProgress, flowPayload, nodeStates, flowProgress, flowStatus,
  layoutFlow, isFlowJob, sameFlow, flowDoers, flowFinished, readyToSend, type FlowSteps, type FlowNode, type FlowRow, type ItemStep,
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

/** The board as drawn: printing, cleaning, glazing and the last step done together. */
function shared(): FlowSteps {
  let s = board()
  for (const key of ['print', 'puhastus', 'glasuur', 'valmis']) {
    const [a, b] = buildFlow(s, ['V', 'C'], ORDER).filter(n => n.stageKey === key)
    s = mergeNodes(s, a, b)
  }
  return s
}

describe('building the flow', () => {
  it('split by default: every item has its own node for every step, in its own order', () => {
    const nodes = buildFlow(board(), ['V', 'C'], ORDER)
    expect(label(nodes)).toEqual([
      'disain:V', 'disain:C', 'print:V', 'print:C', 'puhastus:V', 'puhastus:C',
      'kihtimine:V', 'freesimine:C', 'glasuur:V', 'glasuur:C', 'valmis:V', 'valmis:C',
    ])
    expect(nodes.map(n => n.position)).toEqual([...nodes.keys()])
  })

  it('the board, put together by hand: two designs, shared printing and cleaning, a branch, merged again at glazing', () => {
    const nodes = buildFlow(shared(), ['V', 'C'], ORDER)
    expect(label(nodes)).toEqual([
      'disain:V', 'disain:C', 'print:V+C', 'puhastus:V+C', 'kihtimine:V', 'freesimine:C', 'glasuur:V+C', 'valmis:V+C',
    ])
    expect(nodes[2].people).toEqual([TEHNIK])
  })

  it('the same doer alone does not join two nodes; one item alone is a line', () => {
    const s = board()
    s.C.steps[0].people = [MARI]
    expect(label(buildFlow(s, ['V', 'C'], ORDER)).slice(0, 2)).toEqual(['disain:V', 'disain:C'])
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

  it('"Do together" is offered for the same step with the same people, and one click makes one node', () => {
    let s = board()
    const [dv, dc] = build(s)
    expect(offerTogether(dv, dc)).toBe(false) // Mari and Jaan
    s = setNodePeople(s, dc, [MARI])
    const [dv2, dc2] = build(s)
    expect(offerTogether(dv2, dc2)).toBe(true)
    s = mergeNodes(s, dv2, dc2)
    expect(label(build(s))[0]).toBe('disain:V+C')
    expect(offerTogether(build(s)[0], { ...build(s)[0], id: 'x', doneAt: 'y' })).toBe(false)
  })

  it('split a shared node, then do it together again, whatever the people', () => {
    let s = shared()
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

  it('skip and take back; a skip stays in its lane', () => {
    let s = shared()
    const glaze = build(s)[6]
    s = setNodeSkipped(s, glaze, true)
    expect(build(s)[6]).toMatchObject({ stageKey: 'glasuur', skipped: true, itemIds: ['V', 'C'] })
    s = setNodeSkipped(s, glaze, false)
    expect(build(s)[6].skipped).toBe(false)
    const split = board()
    const gv = build(split).find(n => n.stageKey === 'glasuur' && n.itemIds[0] === 'V')!
    expect(build(setNodeSkipped(split, gv, true)).filter(n => n.stageKey === 'glasuur').map(n => [n.itemIds.join(), n.skipped]))
      .toEqual([['V', true], ['C', false]])
  })

  it('add a step after a node, on its items only', () => {
    let s = shared()
    s = addStepAfter(s, build(s)[4], 'freesimine', [ANNA]) // kihtimine:V → also milling for V, by Anna
    expect(s.V.steps.map(x => x.key)).toEqual(['disain', 'print', 'puhastus', 'kihtimine', 'freesimine', 'glasuur', 'valmis'])
    expect(label(build(s))).toContain('freesimine:V')
    expect(label(build(s))).toContain('freesimine:C')
  })

  it('candidates for "do together": the other nodes of the step', () => {
    const nodes = build(shared())
    expect(mergeCandidates(nodes, nodes[0]).map(n => n.id)).toEqual([nodes[1].id])
    expect(mergeCandidates(nodes, nodes[2])).toEqual([])
  })
})

describe('following the items', () => {
  const defaults = (item: { id: string; type: string }) =>
    item.type === 'Kroon' ? board().C.steps : board().V.steps

  it('a new item gets its defaults, a removed one goes; nothing changed is the same object', () => {
    const one = reconcileFlow({}, [{ id: 'V', type: 'Laminaat' }], defaults).steps
    expect(one.V.steps.map(x => x.key)).toEqual(board().V.steps.map(x => x.key))
    const two = reconcileFlow(one, [{ id: 'V', type: 'Laminaat' }, { id: 'C', type: 'Kroon' }], defaults).steps
    expect(two.V).toBe(one.V)
    expect(reconcileFlow(two, [{ id: 'V', type: 'Laminaat' }, { id: 'C', type: 'Kroon' }], defaults).steps).toBe(two)
    expect(Object.keys(reconcileFlow(two, [{ id: 'C', type: 'Kroon' }], defaults).steps)).toEqual(['C'])
  })
})

describe('a rebuild keeps the edits made by hand', () => {
  // The veneers, edited: Jaan designs, glazing skipped, a Polishing step added after layering.
  const edited = (): FlowSteps => {
    const base = board().V.steps
    let s: FlowSteps = { V: { type: 'A', steps: base, base } }
    const nodes = buildFlow(s, ['V'], ORDER)
    s = setNodePeople(s, nodes[0], [JAAN])
    s = setNodeSkipped(s, nodes.find(n => n.stageKey === 'glasuur')!, true)
    s = addStepAfter(s, nodes.find(n => n.stageKey === 'kihtimine')!, 'poleerimine', [ANNA])
    return s
  }

  it('a new template that still has the steps: every edit carried, nothing asked', () => {
    // Template B: no printing and no cleaning; Design and Glazing are still there.
    const b = (): ItemStep[] => [
      { key: 'disain', people: [MARI] }, { key: 'kihtimine', people: [ANNA] }, { key: 'glasuur', people: [TEHNIK] }, { key: 'valmis', people: [LUKS] },
    ]
    const r = reconcileFlow(edited(), [{ id: 'V', type: 'B' }], b)
    expect(r.lost).toEqual([])
    expect(r.steps.V.steps).toEqual([
      { key: 'disain', people: [JAAN] }, { key: 'kihtimine', people: [ANNA] }, { key: 'poleerimine', people: [ANNA] },
      { key: 'glasuur', people: [TEHNIK], skipped: true }, { key: 'valmis', people: [LUKS] },
    ])
    expect(r.steps.V.base).toEqual(b())
  })

  it('a new template without an edited step: the item keeps its steps, the loss is named; Rebuild drops only that', () => {
    // Template C: no Glazing (which was skipped by hand).
    const c = (): ItemStep[] => [{ key: 'disain', people: [MARI] }, { key: 'kihtimine', people: [ANNA] }, { key: 'valmis', people: [LUKS] }]
    const before = edited()
    const r = reconcileFlow(before, [{ id: 'V', type: 'C' }], c)
    expect(r.lost).toEqual([{ itemId: 'V', key: 'glasuur', change: 'skipped' }])
    expect(r.steps.V.steps).toBe(before.V.steps) // nothing dropped yet
    expect(r.steps.V.type).toBe('C') // and not asked again for the same change
    expect(reconcileFlow(r.steps, [{ id: 'V', type: 'C' }], c).lost).toEqual([])
    const rebuilt = applyRebuild(r.steps, r.pending)
    expect(rebuilt.V.steps).toEqual([
      { key: 'disain', people: [JAAN] }, { key: 'kihtimine', people: [ANNA] }, { key: 'poleerimine', people: [ANNA] }, { key: 'valmis', people: [LUKS] },
    ])
  })

  it('a doer changed on a step the new workflow lacks is named with the people; a draft without defaults loses nothing', () => {
    let s = edited()
    const nodes = buildFlow(s, ['V'], ORDER)
    s = setNodePeople(s, nodes.find(n => n.stageKey === 'print')!, [ANNA])
    const lost = rebaseItem('V', s.V, 'D', [{ key: 'disain', people: [MARI] }]).lost
    expect(lost).toContainEqual({ itemId: 'V', key: 'print', change: 'people', people: [ANNA] })
    expect(rebaseItem('V', { type: 'x', steps: board().V.steps }, 'D', [{ key: 'disain', people: [MARI] }]).lost).toEqual([])
  })
})

describe('progress', () => {
  const done = (nodes: FlowNode[], ...i: number[]) => nodes.map((n, k) => (i.includes(k) ? { ...n, doneAt: '2026-11-30' } : n))

  it('the board: 3 of 8 done, cleaning now; then layering and milling now together', () => {
    let nodes = done(buildFlow(shared(), ['V', 'C'], ORDER), 0, 1, 2)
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
    const nodes = done(buildFlow(shared(), ['V', 'C'], ORDER), 0)
    const st = nodeStates(nodes)
    expect([st.get(nodes[0].id), st.get(nodes[1].id), st.get(nodes[2].id)]).toEqual(['done', 'now', 'waiting'])
    const skipped = nodes.map((n, i) => (i === 1 ? { ...n, skipped: true } : n))
    expect(nodeStates(skipped).get(nodes[2].id)).toBe('now')
    expect(flowProgress(skipped).total).toBe(7)
  })

  it('all done: the status is the last step', () => {
    const nodes = buildFlow(shared(), ['V', 'C'], ORDER).map(n => ({ ...n, doneAt: 'x' }))
    expect(flowStatus(nodes)).toBe('valmis')
    expect(flowProgress(nodes).now).toEqual([])
  })
})

describe('layout', () => {
  it('split: every item keeps its lane, a missing step leaves its lane empty', () => {
    const nodes = buildFlow(board(), ['V', 'C'], ORDER)
    const l = layoutFlow(nodes, ['V', 'C'])
    for (const n of nodes) expect(l.at.get(n.id)!.row).toBe(n.itemIds[0] === 'V' ? 0 : 1)
    expect([l.columns, l.rows]).toEqual([6, 2])
  })


  it('columns follow the paths; branches share a column; edges carry their items', () => {
    const nodes = buildFlow(shared(), ['V', 'C'], ORDER)
    const l = layoutFlow(nodes, ['V', 'C'])
    expect(nodes.map(n => l.at.get(n.id)!.col)).toEqual([0, 0, 1, 2, 3, 3, 4, 5])
    // Each item its lane; a shared node between them.
    expect(nodes.map(n => l.at.get(n.id)!.row)).toEqual([0, 1, 0.5, 0.5, 0, 1, 0.5, 0.5])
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
  const rows = (): FlowRow[] => buildFlow(shared(), ['V', 'C'], ORDER).map((n, i) => ({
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

describe('the technician and designer, from the flow', () => {
  const isDesign = (k: string) => k === 'disain'
  it('the designer from the design steps, the technician from the others; the current one first, else the first', () => {
    const nodes = buildFlow(board(), ['V', 'C'], ORDER)
    let d = flowDoers(nodes, isDesign)
    expect([d.designer, d.technician]).toEqual([MARI, TEHNIK])
    expect(d.designers).toEqual([MARI, JAAN])
    expect(d.makers).toEqual([TEHNIK, ANNA, LUKS])
    // Mari's design done: Jaan's is the current one.
    d = flowDoers(nodes.map((n, i) => (i === 0 ? { ...n, doneAt: 'x' } : n)), isDesign)
    expect(d.designer).toBe(JAAN)
  })
  it('a skipped step counts for nobody; a flow without design: no designer', () => {
    const nodes = buildFlow({ V: { type: 'x', steps: [{ key: 'disain', people: [MARI], skipped: true }, { key: 'print', people: [TEHNIK] }] } }, ['V'], ORDER)
    expect(flowDoers(nodes, isDesign)).toEqual({ designer: null, technician: TEHNIK, designers: [], makers: [TEHNIK] })
  })
  it('the final step (Valmis) counts for nobody: its checker is not the technician', () => {
    const only = buildFlow({ V: { type: 'x', steps: [{ key: 'disain', people: [MARI] }, { key: 'valmis', people: [LUKS] }] } }, ['V'], ORDER)
    expect(flowDoers(only, isDesign, 'valmis')).toEqual({ designer: MARI, technician: null, designers: [MARI], makers: [] })
    expect(flowDoers(buildFlow(board(), ['V', 'C'], ORDER), isDesign, 'valmis').makers).toEqual([TEHNIK, ANNA])
  })
})

// Test copy 2026-12-01 (TF-FO-261201-001: crown 13 + implant bridge 12–21, a
// combined Design, then each item its own steps): "Mark as sent" showed after
// the first step was done.
describe('ready to go out (Mark as sent)', () => {
  const row = (id: string, stageKey: string, position: number, itemIds: string[] | null, done = false, skipped = false) =>
    ({ id, stageKey, position, itemIds, people: [], skipped, doneAt: done ? '2026-12-01' : null })
  // Design for both; then the crown: milling, Valmis; the bridge: print, layering, Valmis.
  const job = (done: string[], skipped: string[] = []) => [
    row('d', 'disain', 0, ['C', 'B']),
    row('m', 'freesimine', 1, ['C']), row('p', 'print', 2, ['B']), row('l', 'kihtimine', 3, ['B']),
    row('vc', 'valmis', 4, ['C']), row('vb', 'valmis', 5, ['B']),
  ].map(r => ({ ...r, doneAt: done.includes(r.id) ? '2026-12-01' : null, skipped: skipped.includes(r.id) }))

  it('only when every step on every item\'s path is done or skipped, Valmis too', () => {
    expect(flowFinished(job([]))).toBe(false)
    expect(flowFinished(job(['d']))).toBe(false)
    // One whole branch, Valmis included: the other is still at work.
    expect(flowFinished(job(['d', 'm', 'vc']))).toBe(false)
    // Every step but one Valmis.
    expect(flowFinished(job(['d', 'm', 'p', 'l', 'vc']))).toBe(false)
    expect(flowFinished(job(['d', 'm', 'p', 'l', 'vc', 'vb']))).toBe(true)
    // A skipped step does not hold it.
    expect(flowFinished(job(['d', 'm', 'p', 'vc', 'vb'], ['l']))).toBe(true)
    expect(flowFinished([])).toBe(false)
  })

  it('a flow job by its steps, whatever its status says; a job made before the flow by its status', () => {
    // The status already at the last stage after Design: not ready.
    expect(readyToSend('valmis', 'valmis', job(['d']))).toBe(false)
    expect(readyToSend('valmis', 'valmis', job(['d', 'm', 'p', 'l', 'vc', 'vb']))).toBe(true)
    const old = [row('a', 'disain', 0, null, true), row('b', 'valmis', 1, null)]
    expect(readyToSend('valmis', 'valmis', old)).toBe(true)
    expect(readyToSend('disain', 'valmis', old)).toBe(false)
    expect(readyToSend('valmis', 'valmis', [])).toBe(true)
  })
})

// Test copy 2026-12-02, job "Implantaadisild": an implant bridge 15–21 and a
// bridge 22–25, cleaning (Puhastamine) done together. After it only the
// implant bridge went on (Poleerimine → Valmis); the bridge had nothing after
// cleaning. Putting a step together never takes an item's later steps: the
// flow shows what each item's template gives it.
describe('a step done together keeps every item\'s later steps', () => {
  const KEYS = ['disain', 'implantaadid', 'freesimine', 'puhastamine', 'poleerimine', 'valmis']
  const step = (key: string): ItemStep => ({ key, people: [TEHNIK] })
  const implantBridge = (): FlowSteps[string] => ({ type: 'Implantaadisild', steps: ['disain', 'implantaadid', 'freesimine', 'puhastamine', 'poleerimine', 'valmis'].map(step) })
  const bridge = (keys = ['disain', 'freesimine', 'puhastamine', 'poleerimine', 'valmis']): FlowSteps[string] => ({ type: 'Sild', steps: keys.map(step) })
  const after = (nodes: readonly FlowNode[], item: string, key: string) => {
    const ordered = [...nodes].sort((a, b) => a.position - b.position).filter(n => n.itemIds.includes(item))
    return ordered.slice(ordered.findIndex(n => n.stageKey === key) + 1).map(n => n.stageKey)
  }
  const together = (s: FlowSteps) => {
    const [a, b] = buildFlow(s, ['IB', 'B'], KEYS).filter(n => n.stageKey === 'puhastamine')
    return mergeNodes(s, a, b)
  }
  /** What the database keeps and gives back (save_job_flow / create_job write the nodes as sent). */
  const stored = (nodes: readonly FlowNode[], done: readonly string[] = []): FlowRow[] =>
    flowPayload(nodes).map((p, i) => ({
      id: `row${i}`, stageKey: p.stage_key, position: i, itemIds: [...p.items], people: [...p.people], skipped: p.skipped,
      doneAt: done.includes(`${p.stage_key}:${p.items.join('+')}`) ? '2026-12-02T10:00:00Z' : null,
    }))

  it('Add Job: cleaning together, then each item polishes and finishes on its own', () => {
    const nodes = buildFlow(together({ IB: implantBridge(), B: bridge() }), ['IB', 'B'], KEYS)
    expect(nodes.filter(n => n.stageKey === 'puhastamine').map(n => n.itemIds)).toEqual([['IB', 'B']])
    expect(after(nodes, 'IB', 'puhastamine')).toEqual(['poleerimine', 'valmis'])
    expect(after(nodes, 'B', 'puhastamine')).toEqual(['poleerimine', 'valmis'])
    // Saved and read back: the same.
    const back = nodesFromRows(stored(nodes), ['IB', 'B'])
    expect(after(back, 'B', 'puhastamine')).toEqual(['poleerimine', 'valmis'])
    expect(layoutFlow(back, ['IB', 'B']).at.size).toBe(back.length)
  })

  it('the job page: Edit flow, Do together on cleaning after the earlier steps are done, Save', () => {
    const made = buildFlow({ IB: implantBridge(), B: bridge() }, ['IB', 'B'], KEYS)
    const saved = nodesFromRows(stored(made, ['disain:IB', 'disain:B', 'implantaadid:IB', 'freesimine:IB', 'freesimine:B']), ['IB', 'B'])
    const editing = together(stepsFromNodes(saved, [{ id: 'IB', type: 'Implantaadisild' }, { id: 'B', type: 'Sild' }]))
    const shown = withProgress(buildFlow(editing, ['IB', 'B'], KEYS), saved)
    expect(shown.filter(n => n.stageKey === 'puhastamine').map(n => n.itemIds)).toEqual([['IB', 'B']])
    expect(after(shown, 'B', 'puhastamine')).toEqual(['poleerimine', 'valmis'])
    expect(after(shown, 'IB', 'puhastamine')).toEqual(['poleerimine', 'valmis'])
    expect(shown.filter(n => n.doneAt)).toHaveLength(5)
    const payload = flowPayload(shown)
    expect(payload.filter(p => p.items.includes('B')).map(p => p.stage_key)).toEqual(['disain', 'freesimine', 'puhastamine', 'poleerimine', 'valmis'])
  })

  it('what the test copy shows comes from a bridge template that ends at cleaning', () => {
    const nodes = buildFlow(together({ IB: implantBridge(), B: bridge(['disain', 'freesimine', 'puhastamine']) }), ['IB', 'B'], KEYS)
    expect(after(nodes, 'IB', 'puhastamine')).toEqual(['poleerimine', 'valmis'])
    expect(after(nodes, 'B', 'puhastamine')).toEqual([])
  })
})

describe('a due date per step (sql/190)', () => {
  const rows: FlowRow[] = [
    { id: 'r1', stageKey: 'disain', position: 0, itemIds: ['V'], people: [MARI], skipped: false, doneAt: null, dueAt: '2030-01-07T10:00:00.000Z', dueManual: true },
    { id: 'r2', stageKey: 'valmis', position: 1, itemIds: ['V'], people: [], skipped: false, doneAt: null, dueAt: null },
  ]

  it('a row\'s date goes through Edit flow and comes back in the payload, set by hand or not', () => {
    const saved = nodesFromRows(rows, ['V'])
    const again = buildFlow(stepsFromNodes(saved, [{ id: 'V', type: 'x' }]), ['V'], ORDER)
    expect(flowPayload(again).map(n => [n.id, n.due_at, n.due_manual])).toEqual([
      ['r1', '2030-01-07T10:00:00.000Z', true], ['r2', null, false],
    ])
  })

  it('a node whose date is not known here is sent without one, so the database keeps it (as from an older build)', () => {
    const old = nodesFromRows(rows.map(({ dueAt: _d, dueManual: _m, ...r }) => r), ['V'])
    expect(flowPayload(old).every(n => !('due_at' in n) && !('due_manual' in n))).toBe(true)
  })

  it('set by hand on a node; taken back, it is the proposal\'s again (no date until one is proposed)', () => {
    const s = board()
    const node = buildFlow(s, ['V', 'C'], ORDER).find(n => n.stageKey === 'kihtimine')!
    const set = setNodeDue(s, node, '2030-01-08T15:00:00.000Z', true)
    const after = buildFlow(set, ['V', 'C'], ORDER).find(n => n.stageKey === 'kihtimine')!
    expect([after.dueAt, after.dueManual]).toEqual(['2030-01-08T15:00:00.000Z', true])
    const back = buildFlow(setNodeDue(set, after, null, false), ['V', 'C'], ORDER).find(n => n.stageKey === 'kihtimine')!
    expect([back.dueAt, !!back.dueManual]).toEqual([null, false])
  })

  it('a rebuild keeps a date set by hand on its step', () => {
    const steps = board().V.steps.map(x => (x.key === 'glasuur' ? { ...x, due: '2030-01-09T12:00:00.000Z', dueManual: true } : x))
    const r = rebaseItem('V', { type: 'a', steps, base: board().V.steps }, 'b', board().V.steps)
    expect(r.rebuilt.steps.find(x => x.key === 'glasuur')).toMatchObject({ due: '2030-01-09T12:00:00.000Z', dueManual: true })
    expect(r.lost).toEqual([])
  })
})

describe('one doer per step (sql/212)', () => {
  const two = (): FlowSteps => ({
    A: { type: 't', steps: [{ key: 'disain', people: [], candidates: ['ann', 'ben'] }, { key: 'valmis', people: [] }] },
    B: { type: 't', steps: [{ key: 'disain', people: [], candidates: ['cid'] }, { key: 'valmis', people: [] }] },
  })
  it('a node carries its possible people, and the payload sends them for create_job', () => {
    const s = two()
    s.B.steps[0].group = '~g'; s.A.steps[0].group = '~g'
    const nodes = buildFlow(s, ['A', 'B'], ['disain', 'valmis'])
    expect(nodes[0].candidates).toEqual(['ann', 'ben', 'cid'])
    expect(flowPayload(nodes)[0]).toMatchObject({ stage_key: 'disain', people: [], candidates: ['ann', 'ben', 'cid'] })
    expect('candidates' in flowPayload(nodes)[1]).toBe(false)
  })
  it('choosing a doer keeps one person, the last chosen; none leaves the step open', () => {
    let s = two()
    const node = buildFlow(s, ['A', 'B'], ['disain', 'valmis'])[0]
    s = setNodePeople(s, node, ['ann', 'ben'])
    expect(s.A.steps[0].people).toEqual(['ben'])
    expect(s.A.steps[0].candidates).toEqual(['ann', 'ben'])
    s = setNodePeople(s, node, [])
    expect(s.A.steps[0].people).toEqual([])
  })
  it('a step added by hand with several default people gets them as possible people, no doer', () => {
    const s = two()
    const node = buildFlow(s, ['A', 'B'], ['disain', 'valmis'])[0]
    const many = addStepAfter(s, node, 'qc', ['p', 'q'])
    expect(many.A.steps[1]).toEqual({ key: 'qc', people: [], candidates: ['p', 'q'] })
    const one = addStepAfter(s, node, 'qc', ['p'])
    expect(one.A.steps[1]).toEqual({ key: 'qc', people: ['p'] })
  })
})
