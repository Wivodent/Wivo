/**
 * The case screens render (server-side, no browser): step 2 with a real case
 * on it, the item editor for each kind, the menu, Case details with prices.
 * A smoke test: what is drawn says what the case says, and nothing throws.
 */
import { describe, it, expect, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import {
  EMPTY_CASE, applyRestoration, markMissing, copyItemSettings, normaliseCatalog, DEFAULT_CATALOG, teethLabel, updateItem, type CaseState,
} from '@shared/case'
import { createEmptyNewJobState, wizardFieldsFromCase, type NewJobState } from '@shared/wizard'
import type { WorkType } from '@shared/pricing/workTypes'
import { t } from '@/lib/i18n'
import { en } from '@shared/i18n/en'

const TYPES = [
  { nimi: 'Kroon', hex: '#111', hind: 300 }, { nimi: 'Sild', hex: '#222', liik: 'bridge', hind: 250 },
  { nimi: 'Implantaadikroon', hex: '#333', hind: 900 }, { nimi: 'Öökaitse', hex: '#444', hind: 120 },
] as WorkType[]
const catalog = normaliseCatalog(undefined)
const book = { workTypes: TYPES, materialPrices: {}, hambaHind: 0, kiirtooKordaja: 2, designFee: 0, mudeliHind: 0, options: [] }

vi.mock('@/stores/useSettings', () => ({
  useWorkTypes: () => ({ types: TYPES }),
  useCaseCatalog: () => catalog,
  useEditorCatalog: () => catalog,
  useToothChart: () => 28,
  useSettings: () => ({ settings: { masinad: ['Ceramill Motion', 'SprintRay Pro'], tooValikud: [] } }),
}))
vi.mock('@/stores/useUiPrefs', () => ({ useOdontogramView: () => 'flat', setOdontogramView: () => {} }))
// The window's width: narrow (one column) unless a test says wide.
const screen = vi.hoisted(() => ({ wide: false }))
vi.mock('@/hooks/useWideScreen', () => ({ useWideScreen: () => screen.wide }))
vi.mock('@/components/JobDetail/MultiOdontogramPicker', () => ({ useOdontogramMirrorToggle: () => [false, () => {}] }))
vi.mock('@/components/teeth/ToothPicker', () => ({ ToothPicker: () => null }))
vi.mock('@/components/teeth/odontogram3dCore', () => ({ webglAvailable: () => false }))
vi.mock('../material/WizardDieShadePicker', () => ({ WizardDieShadePicker: () => <span>DIE</span> }))
vi.mock('./usePlanSteps', () => ({
  usePlanSteps: () => [
    { key: 'disain', label: 'Disain', hex: '#6366F1', icon: 'design', machine: null },
    { key: 'freesimine', label: 'Freesimine', hex: '#F97316', icon: 'milling', machine: 'Ceramill Motion' },
  ],
}))
vi.mock('./useWizardPriceBook', () => ({ useWizardPriceBook: () => book }))
// The patient's history reads the database: none here (caseHistory.test.tsx draws it).
vi.mock('./useCaseHistory', () => ({ useCaseHistory: () => null }))
// The case flow (docs/WORK-STEPS-PLAN.md §13): every item through Design and Milling, by one person.
vi.mock('./useCaseFlow', async importOriginal => {
  const real = await importOriginal<typeof import('./useCaseFlow')>()
  const { buildFlow } = await import('@shared/workflow/flow')
  return {
    ...real,
    useCaseFlow: (state: NewJobState) => {
      const ids = (state.case?.items ?? []).map(i => i.id)
      const steps = Object.fromEntries(ids.map(id => [id, { type: 'x', steps: [{ key: 'disain', people: ['p1'] }, { key: 'freesimine', people: ['p1'] }] }]))
      return { nodes: buildFlow(steps, ids, ['disain', 'freesimine']), steps, setSteps: () => {}, ready: false, defaultPeople: () => [] }
    },
  }
})
vi.mock('@/context/PipelineContext', () => ({
  usePipeline: () => ({ stages: [{ key: 'disain', label: 'Disain', hex: '#6366F1' }, { key: 'freesimine', label: 'Freesimine', hex: '#F97316' }],
    stageMap: { disain: { key: 'disain', label: 'Disain', hex: '#6366F1' }, freesimine: { key: 'freesimine', label: 'Freesimine', hex: '#F97316' } } }),
}))
vi.mock('@/components/flow/useFlowLabels', async importOriginal => ({
  ...(await importOriginal<typeof import('@/components/flow/useFlowLabels')>()),
  useFlowLabels: () => ({
    labels: { stage: (k: string) => ({ label: k === 'disain' ? 'Disain' : 'Freesimine', icon: null }), person: () => ({ name: 'Anna Lepp', named: true }) },
    people: [{ id: 'p1', name: 'Anna Lepp' }], stageKeys: ['disain', 'freesimine'],
  }),
}))

const { StepCase } = await import('../steps/StepCase')
const { CasePanel, ItemMore } = await import('./CasePanel')
const { QuickJobs } = await import('./QuickJobs')
const { CaseDetails, itemPrice } = await import('./CaseDetails')
const { ToothMenu } = await import('./ToothMenu')

function sampleCase(): CaseState {
  const zirc = DEFAULT_CATALOG.materials.find(m => m.category === 'zirconia')!
  let c = markMissing(EMPTY_CASE, [25])
  c = applyRestoration(c, [11, 21], { restoration: 'crown', too: 'Kroon', materialId: zirc.id, materjal: 'KATANA', shade: { base: 'A2', incisal: 'A1' } }).state
  c = applyRestoration(c, [24, 25, 26], { restoration: 'bridge', too: 'Sild', materjal: 'KATANA' }).state
  c = applyRestoration(c, [36], { restoration: 'implant_crown', too: 'Implantaadikroon', implant: { manufacturer: 'Straumann', line: 'BLX', platform: 'RC', connection: 'ti_base' } }).state
  c = applyRestoration(c, [16], { restoration: 'night_guard', too: 'Öökaitse' }).state
  return c
}

const stateWith = (c: CaseState): NewJobState => ({ ...createEmptyNewJobState({ date: '2026-11-29' }), case: c, ...wizardFieldsFromCase(c) })
const stepProps = (state: NewJobState) => ({
  state, patch: () => {}, rules: {} as never, errors: [], showErrors: false, goToStep: () => {},
})

describe('step 2 — Teeth & work', () => {
  it('the selection bar above the map (2.4.1): nothing yet, then "Selected: 16, 14 · Clear"; Clear only in the bar', () => {
    const empty = renderToStaticMarkup(<StepCase {...stepProps(stateWith(EMPTY_CASE))} />)
    expect(empty).toContain('data-selection-bar')
    expect(empty).toContain(t('caseChart.noneSelected'))
    // The bar comes before the map.
    expect(empty.indexOf('data-selection-bar')).toBeLessThan(empty.indexOf('data-chart="mouth-map"'))
    // No Clear in the toolbar any more: one Clear, in the bar, when there is something to clear.
    expect(empty).not.toContain(`>${t('caseEditor.clear')}</button>`)
    const picked = renderToStaticMarkup(<StepCase {...stepProps({ ...stateWith(EMPTY_CASE), selectTeeth: [14, 16] })} />)
    expect(picked).toContain(t('caseChart.selectedTeeth'))
    expect(picked).toMatch(/tabular-nums font-bold[^>]*>16, 14</)
    expect(picked).toMatch(new RegExp(`</svg> ${t('caseEditor.clear')}</button>`))
    expect(picked.match(new RegExp(`> ?${t('caseEditor.clear')}</button>`, 'g'))).toHaveLength(1)
  })

  it('the help says a click adds a tooth and a second click takes it off (under the map, and the start card)', () => {
    const html = renderToStaticMarkup(<StepCase {...stepProps(stateWith(EMPTY_CASE))} />)
    expect(html).toContain(t('caseEditor.selectHint'))
    expect(html).toContain(t('caseEditor.tipClick'))
    expect(html).toContain(t('caseEditor.tipMenu').replace(/"/g, '&quot;'))
    expect(en['caseEditor.tipClick']).toMatch(/every click adds one, a second click takes it off/)
    expect(en['caseEditor.selectHint']).toMatch(/click a selected tooth to take it off/)
  })

  it('an empty case: the rail (with Quick jobs at its foot), the chart and the start help', () => {
    const html = renderToStaticMarkup(<StepCase {...stepProps(stateWith(EMPTY_CASE))} />)
    // The clinic's chart is 28 teeth: no wisdom teeth; the mouth map's art and numbers.
    expect((html.match(/data-case-fdi=/g) ?? []).length).toBe(28)
    expect(html).not.toContain('data-case-fdi="18"')
    expect(html).toContain('data-chart="mouth-map"')
    expect(html).toMatch(/mouthmap\/gum\/28-upper@/)
    expect(html).toMatch(/mouthmap\/teeth\/11@2x/)
    expect(html).toContain(t('mouthMap.molars'))
    expect(html).toContain(`aria-label="${t('caseEditor.brushes')}"`)
    // Quick jobs: a button at the foot of the rail (one rail: the row above the chart here, without a window), the tiles behind it.
    expect(html.match(new RegExp(`aria-haspopup="dialog" aria-expanded="false" title="${t('quickJob.title')}"`, 'g'))).toHaveLength(1)
    expect(html).not.toContain('All-on-4')
    // "Whole case" is gone from step 2: its stump shade, glaze and texture are in the item editor's More.
    expect(html).not.toContain(t('caseEditor.wholeCase'))
  })

  it('quick jobs are tiles: a name and a hint each; a jaw job has Upper / Lower / Both inside its tile', () => {
    const editor = { kase: EMPTY_CASE, selection: [], chart: { row: () => [] }, applyMany: () => {} } as never
    const html = renderToStaticMarkup(<QuickJobs editor={editor} showTitle={false} />)
    const tile = (job: string) => html.split(`data-quick-job="${job}"`)[1]?.split('</li>')[0] ?? ''
    for (const [job, name, hint] of [
      ['all_on_4', 'All-on-4', t('quickJob.hint.all_on_4')], ['all_on_6', 'All-on-6', t('quickJob.hint.all_on_6')],
      ['full_denture', t('case.r.denture_full'), t('quickJob.hint.full_denture')], ['night_guard', t('case.r.night_guard'), t('quickJob.hint.night_guard')],
      ['splint', t('case.r.splint'), t('quickJob.hint.splint')], ['tray', t('case.r.tray'), t('quickJob.hint.tray')],
      ['smile_design', t('case.r.smile_design'), t('quickJob.hint.smile_design')],
    ]) {
      const one = tile(job)
      expect(one).toContain(name)
      expect(one).toContain(hint)
      for (const jaw of ['quickJob.upper', 'quickJob.lower', 'quickJob.both'] as const) expect(one).toContain(`>${t(jaw)}</button>`)
      expect(one).toMatch(/<h4 id=/)
    }
    // A job on marked teeth is one button, waiting for teeth; no jaw buttons.
    for (const [job, hint] of [['partial_denture', 'quickJob.hint.partial_denture'], ['surgical_guide', 'quickJob.hint.surgical_guide'], ['wax_up', 'quickJob.hint.wax_up']] as const) {
      const one = tile(job)
      expect(one).toContain(t(hint))
      expect(one).toContain('disabled=""')
      expect(one).not.toContain(t('quickJob.upper'))
    }
    expect(tile('partial_denture')).toContain(t('quickJob.needsTeeth'))
    expect(tile('wax_up')).toContain(t('quickJob.selectTeeth'))
    // No button inside a button anywhere on the step.
    expect(html).not.toMatch(/<button[^>]*>(?:(?!<\/button>).)*<button/s)
  })

  it('a case with a wisdom tooth shows all 32 on the 32-tooth art, even on a 28-tooth chart', () => {
    const c = applyRestoration(EMPTY_CASE, [38], { restoration: 'crown', too: 'Kroon' }).state
    const html = renderToStaticMarkup(<StepCase {...stepProps(stateWith(c))} />)
    expect((html.match(/data-case-fdi=/g) ?? []).length).toBe(32)
    expect(html).toMatch(/mouthmap\/gum\/32-lower@/)
    expect(html).toMatch(/mouthmap\/teeth\/38@2x/)
  })

  it('a case: every item in the legend and Case details, prices from the book, the steps that follow', () => {
    const html = renderToStaticMarkup(<StepCase {...stepProps(stateWith(sampleCase()))} />)
    for (const k of ['case.r.crown', 'case.r.bridge', 'case.r.implant_crown', 'case.r.night_guard'] as const) expect(html).toContain(t(k))
    expect(html).toContain(t('caseDetails.pontics', { teeth: '25' }))
    expect(html).toContain(t('caseDetails.implants', { teeth: '36' }))
    expect(html).toContain('Straumann BLX RC')
    expect(html).toContain('Freesimine (Ceramill Motion)')
    // Each item at its type's price from the book; the total under them.
    for (const p of ['300,00', '250,00', '900,00', '120,00', '1570,00']) expect(html).toContain(p)
    expect(html).toContain(t('caseDetails.missing', { teeth: '25' }))
  })

  it('the case flow under both columns: split by item, "Do together" between nodes of one step with the same doer', () => {
    const c = sampleCase()
    const html = renderToStaticMarkup(<StepCase {...stepProps(stateWith(c))} />)
    expect(html).toContain(t('flow.title'))
    // After the two columns' grid, not inside it.
    expect(html.indexOf(t('flow.title'))).toBeGreaterThan(html.indexOf(t('caseDetails.title')))
    expect(html.match(/data-node="disain"/g)).toHaveLength(c.items.length)
    expect(html.match(/data-node="freesimine"/g)).toHaveLength(c.items.length)
    expect(html).toContain('Anna Lepp')
    expect(html).toContain(t('flow.editNode', { step: 'Disain', items: `${t('case.r.crown')} 11, 21` }))
    // Everyone has the same doer here: a "Do together" between each pair, per step.
    expect(html.match(/data-together="disain"/g)).toHaveLength(c.items.length - 1)
    expect(html).toContain(`aria-label="${t('flow.doTogether', { step: 'Disain' })}"`)
    expect(html).not.toContain(t('caseEditor.wholeCase'))
  })

  it('a shared node offers Split', async () => {
    const { FlowGraph } = await import('@/components/flow/FlowGraph')
    const { buildFlow, mergeNodes } = await import('@shared/workflow/flow')
    let steps: import('@shared/workflow/flow').FlowSteps = { A: { type: 'x', steps: [{ key: 'disain', people: ['p1'] }] }, B: { type: 'x', steps: [{ key: 'disain', people: ['p1'] }] } }
    const [a, b] = buildFlow(steps, ['A', 'B'], ['disain'])
    steps = mergeNodes(steps, a, b)
    const items = [{ id: 'A', color: '#6d4fd8', label: 'Veneer 11' }, { id: 'B', color: '#b8580f', label: 'Crown 21' }]
    const labels = { stage: () => ({ label: 'Disain', icon: null, hex: '#6366F1' }), person: () => ({ name: 'Anna Lepp', named: true }) }
    const html = renderToStaticMarkup(<FlowGraph nodes={buildFlow(steps, ['A', 'B'], ['disain'])} items={items} labels={labels}
      onNode={() => {}} onMerge={() => {}} onSplit={() => {}} />)
    expect(html.match(/data-node="disain"/g)).toHaveLength(1)
    expect(html).toContain(`aria-label="${t('flow.splitNode', { step: 'Disain' })}"`)
    expect(html).not.toContain('data-together')
  })

  it('the job page: Start next to Mark done on a current node, Started by after; Undo done on a done node (sql/162)', async () => {
    const { FlowGraph, FlowList } = await import('@/components/flow/FlowGraph')
    const { buildFlow, nodeStates } = await import('@shared/workflow/flow')
    const steps = { A: { type: 'x', steps: [{ key: 'disain', people: ['p1'] }, { key: 'freesimine', people: ['p1'] }] } }
    const [d, f] = buildFlow(steps, ['A'], ['disain', 'freesimine'])
    const items = [{ id: 'A', color: '#6d4fd8', label: 'Crown 21' }]
    const labels = { stage: (k: string) => ({ label: k === 'disain' ? 'Disain' : 'Freesimine', icon: null }), person: () => ({ name: 'Anna Lepp', named: true }) }
    const props = { items, labels, onDone: () => {}, canDone: () => true, onStart: () => {}, canStart: () => true, onUndo: () => {}, canUndo: () => true }
    // Design done, Milling now and not started.
    let nodes = [{ ...d, doneAt: 'x', doneBy: 'p1' }, f]
    for (const html of [renderToStaticMarkup(<FlowGraph nodes={nodes} states={nodeStates(nodes)} {...props} />),
                        renderToStaticMarkup(<FlowList nodes={nodes} states={nodeStates(nodes)} {...props} />)]) {
      expect(html).toContain(`aria-label="${t('flow.startOn', { step: 'Freesimine', items: 'Crown 21' })}"`)
      expect(html).toContain(`aria-label="${t('flow.undoOn', { step: 'Disain', items: 'Crown 21' })}"`)
      expect(html).not.toContain(t('flow.undoOn', { step: 'Freesimine', items: 'Crown 21' }))
    }
    // Started: no Start; who started is said.
    nodes = [{ ...d, doneAt: 'x', doneBy: 'p1' }, { ...f, startedAt: 'y', startedBy: 'p1' }]
    const list = renderToStaticMarkup(<FlowList nodes={nodes} states={nodeStates(nodes)} {...props} />)
    expect(list).not.toContain(t('flow.startOn', { step: 'Freesimine', items: 'Crown 21' }))
    expect(list).toContain(t('flow.startedBy', { name: 'Anna Lepp' }))
    // Not allowed: neither button.
    const none = renderToStaticMarkup(<FlowGraph nodes={nodes} states={nodeStates(nodes)} {...props} canStart={() => false} canUndo={() => false} />)
    expect(none).not.toContain(t('flow.undo'))
  })

  it('Start and Mark done are never cut ("Mark d…"): stacked, full width, no ellipsis; the nodes grow with what they hold', async () => {
    const { FlowGraph, NODE_H } = await import('@/components/flow/FlowGraph')
    const { buildFlow, nodeStates } = await import('@shared/workflow/flow')
    const [d] = buildFlow({ A: { type: 'x', steps: [{ key: 'disain', people: ['p1'] }] } }, ['A'], ['disain'])
    const labels = { stage: () => ({ label: 'Disain', icon: null }), person: () => ({ name: 'Anna Lepp', named: true }) }
    const props = { items: [{ id: 'A', color: '#6d4fd8', label: 'Crown 21' }], labels, nodes: [d], states: nodeStates([d]), onDone: () => {}, canDone: () => true }
    /** The opening tag of the button whose label starts with this. */
    const button = (html: string, label: string) => {
      const at = html.indexOf(`aria-label="${label}`)
      return at < 0 ? '' : html.slice(html.lastIndexOf('<button', at), html.indexOf('>', at) + 1)
    }
    const both = renderToStaticMarkup(<FlowGraph {...props} onStart={() => {}} canStart={() => true} />)
    for (const b of [button(both, t('flow.startOn', { step: 'Disain', items: 'Crown 21' })), button(both, t('flow.doneOn', { step: 'Disain', items: 'Crown 21' }))]) {
      expect(b).not.toBe('')
      expect(b).not.toMatch(/\btruncate\b/)
      expect(b).toMatch(/\bw-full\b/)
    }
    expect(both).toContain('class="flex flex-col gap-1"')
    // No height kept for buttons (Kevin, 12 Dec): every node is measured; until then, NODE_H.
    expect(both).toContain('data-node-id=')
    expect(both).toContain(`height:${NODE_H}px`)
  })

  it('the drawing\'s rows: as tall as their tallest node, the first at the top, a shared node between its lanes, none overlapping', async () => {
    const { placeFlow, NODE_W } = await import('@/components/flow/FlowGraph')
    const at = (list: [string, number, number][]) => new Map(list.map(([id, col, row]) => [id, { col, row }]))
    const tall = (h: Record<string, number>) => (id: string) => h[id]
    // Every node shared by three items stands in lane 1: no empty lane above it (FUL-26-0140, 12 Dec).
    const shared = placeFlow(at([['a', 0, 1], ['b', 1, 1]]), tall({ a: 90, b: 150 }))
    expect(shared.boxes.get('a')).toEqual({ x: 14, y: 14, w: NODE_W, h: 150 })
    expect(shared.boxes.get('b')!.y).toBe(14)
    expect(shared.height).toBe(14 + 150 + 14)
    // Two lanes, then a step both items share: each row as tall as its tallest, the shared one between them.
    const two = placeFlow(at([['d1', 0, 0], ['d2', 0, 1], ['m', 1, 0.5]]), tall({ d1: 100, d2: 180, m: 120 }))
    expect(two.boxes.get('d1')).toMatchObject({ y: 14, h: 100 })
    expect(two.boxes.get('d2')).toMatchObject({ y: 14 + 100 + 30, h: 180 })
    expect(two.boxes.get('m')).toMatchObject({ y: 14 + (100 + 30) / 2, h: 120 })
    expect(two.height).toBe(14 + 100 + 30 + 180 + 14)
    // A tall shared row never runs into the lane under it in the same column.
    const tallMid = placeFlow(at([['x', 0, 0], ['y', 1, 0.5], ['z', 1, 1.5]]), tall({ x: 100, y: 300, z: 100 }))
    expect(tallMid.boxes.get('z')!.y).toBeGreaterThanOrEqual(tallMid.boxes.get('y')!.y + 300 + 30)
  })

  it('a node\'s own actions sit at its foot, under Start and Mark done, and never while the flow is edited', async () => {
    const { FlowGraph, FlowList } = await import('@/components/flow/FlowGraph')
    const { buildFlow, nodeStates } = await import('@shared/workflow/flow')
    const [d] = buildFlow({ A: { type: 'x', steps: [{ key: 'disain', people: ['p1'] }] } }, ['A'], ['disain'])
    const labels = { stage: () => ({ label: 'Disain', icon: null }), person: () => ({ name: 'Anna Lepp', named: true }) }
    const props = { items: [{ id: 'A', color: '#6d4fd8', label: 'Crown 21' }], labels, nodes: [d], states: nodeStates([d]), onDone: () => {}, canDone: () => true }
    const extra = () => <button type="button">GIVE-BACK</button>
    const html = renderToStaticMarkup(<FlowGraph {...props} extra={extra} />)
    expect(html.indexOf('GIVE-BACK')).toBeGreaterThan(html.indexOf(t('flow.done')))
    expect(html).toMatch(/class="relative z-\[2\] pointer-events-auto flex flex-col gap-1" data-node-own="disain"/)
    expect(renderToStaticMarkup(<FlowList {...props} extra={extra} />)).toContain('GIVE-BACK')
    expect(renderToStaticMarkup(<FlowGraph {...props} extra={extra} onNode={() => {}} />)).not.toContain('GIVE-BACK')
  })

  it('"Now" names each step and doer once: Design split per item with nobody yet is one "Disain · Nobody yet"', async () => {
    const { stepNames } = await import('@/components/JobDetail/JobSteps')
    const { buildFlow } = await import('@shared/workflow/flow')
    const nodes = buildFlow({ A: { type: 'x', steps: [{ key: 'disain', people: [] }] }, B: { type: 'x', steps: [{ key: 'disain', people: [] }] } }, ['A', 'B'], ['disain'])
    expect(nodes).toHaveLength(2)
    expect(stepNames(nodes, () => 'Disain · Nobody yet')).toBe('Disain · Nobody yet')
    expect(stepNames(nodes, n => `Disain · ${n.itemIds[0] === 'A' ? 'Anna' : 'Mari'}`)).toBe('Disain · Anna, Disain · Mari')
  })

  it('a rebuild that would drop edits asks first, naming what would go', async () => {
    const { CaseFlow } = await import('./CaseFlow')
    const { buildFlow } = await import('@shared/workflow/flow')
    const c = sampleCase()
    const steps = { [c.items[0].id]: { type: 'x', steps: [{ key: 'disain', people: ['p1'] }] } }
    const html = renderToStaticMarkup(<CaseFlow items={c.items} nodes={buildFlow(steps, [c.items[0].id], ['disain'])} steps={steps} onSteps={() => {}}
      rebuild={{ lost: [{ itemId: c.items[0].id, key: 'freesimine', change: 'skipped' }, { itemId: c.items[0].id, key: 'disain', change: 'people', people: ['p1'] }], keep: () => {}, rebuild: () => {} }} />)
    expect(html).toContain('role="alertdialog"')
    expect(html).toContain(t('flow.rebuild.title'))
    expect(html).toContain(`Freesimine · ${t('case.r.crown')} 11, 21: ${t('flow.lost.skipped')}`)
    expect(html).toContain('Disain · ')
    expect(html).toContain('Anna Lepp')
    expect(html).toContain(t('flow.rebuild.keep'))
    expect(html).toContain(t('flow.rebuild.rebuild'))
  })

  it('an empty case: the flow says it fills as work is added', () => {
    const html = renderToStaticMarkup(<StepCase {...stepProps(stateWith(EMPTY_CASE))} />)
    expect(html).toContain(t('flow.empty'))
  })
})

describe('the panel', () => {
  const c = sampleCase()
  const editor = (activeIdx: number | null, brush: 'select' | 'single' | 'bar' = 'select', selection: number[] = []) => ({
    kase: c, active: activeIdx == null ? null : c.items[activeIdx], activeId: activeIdx == null ? null : c.items[activeIdx].id,
    brush, selection, anchor: null, typeLocked: new Set<string>(),
    specs: {
      single: { restoration: 'crown', materialId: null, method: null, shade: {}, masina: null, implant: {}, designMode: null },
      bridge: { restoration: 'bridge', materialId: null, method: null, shade: {}, masina: null, implant: {}, designMode: null },
      implant: { restoration: 'implant_crown', materialId: null, method: null, shade: {}, masina: null, implant: {}, designMode: null },
      bar: { restoration: 'bar', materialId: null, method: null, shade: {}, masina: null, implant: { connection: 'multi_unit' }, designMode: null },
      guard: { restoration: 'night_guard', materialId: null, method: null, shade: {}, masina: null, implant: {}, designMode: null },
      denture: { restoration: 'denture_full', materialId: null, method: null, shade: {}, masina: null, implant: {}, designMode: null },
    },
    commit: () => c, setActiveId: () => {}, setSelection: () => {}, setBrushSpec: () => {}, applyTo: () => null, applyMany: () => {}, lockType: () => {},
  }) as never
  const colorOf = () => '#6d4fd8'

  it('editing a crown: kind, work type, material, method, machine, shade, design mode', () => {
    const html = renderToStaticMarkup(<CasePanel editor={editor(0)} catalog={catalog} types={TYPES} colorOf={colorOf} />)
    expect(html).toContain(t('caseEditor.editing'))
    expect(html).toContain(t('case.r.partial_crown'))
    expect(html).toContain('KATANA')
    expect(html).toContain('Ceramill Motion')
    expect(html).toContain(t('caseEditor.designIndividual'))
  })

  it('shade, material, method and machine are "Same for all items" (ticked) while another item shares them; an item keeping its own: unticked', async () => {
    const { setFieldOwn } = await import('@shared/case')
    const ticked = (html: string) => (html.match(/<input type="checkbox" class="h-4 w-4" checked=""/g) ?? []).length
    expect(ticked(renderToStaticMarkup(<CasePanel editor={editor(0)} catalog={catalog} types={TYPES} colorOf={colorOf} />))).toBe(4)
    const own = setFieldOwn(c, c.items[0].id, 'material', true)
    const ed = { ...(editor(0) as unknown as Record<string, unknown>), kase: own, active: own.items[0] } as never
    const html = renderToStaticMarkup(<CasePanel editor={ed} catalog={catalog} types={TYPES} colorOf={colorOf} />)
    expect(ticked(html)).toBe(3)
    expect(html.split(t('caseEditor.sameForAllItems')).length - 1).toBe(4)
  })

  const job = { dieShade: 'ND2', glaze: 'Matt', texture: null }
  const jobFinish = { value: job, onChange: () => {} }

  it('the item editor has More, closed: stump shade, glaze and texture are behind it', () => {
    const html = renderToStaticMarkup(<CasePanel editor={editor(0)} catalog={catalog} types={TYPES} colorOf={colorOf} jobFinish={jobFinish} />)
    expect(html).toMatch(new RegExp(`aria-expanded="false"[^>]*>(?:(?!</button>).)*${t('caseEditor.more')}`, 's'))
    // Closed: its own "Same for all items" is not drawn; the four of material, method, machine and shade are.
    expect(html.split(t('caseEditor.sameForAllItems')).length - 1).toBe(4)
    expect(html).not.toContain('data-die-shade')
    // Closed, it says what is set: the job's values while the item follows the job.
    expect(html).toContain(`ND2 · ${t('wizard.matte')}`)
    // More sits before Remove this item.
    expect(html.indexOf(t('caseEditor.more'))).toBeLessThan(html.indexOf(t('caseChart.removeItem')))
    // An appliance has none.
    expect(renderToStaticMarkup(<CasePanel editor={editor(3)} catalog={catalog} types={TYPES} colorOf={colorOf} jobFinish={jobFinish} />))
      .not.toContain(t('caseEditor.more'))
  })

  it('More, open, with several items: "Same for all items" on edits the job; off, the item has its own', () => {
    const c = sampleCase()
    const props = { job, many: true, onJob: () => {}, onItem: () => {}, onShare: () => {}, initialOpen: true }
    const same = renderToStaticMarkup(<ItemMore item={c.items[0]} {...props} />)
    expect(same).toContain(t('caseEditor.sameForAllItems'))
    expect(same).toMatch(/type="checkbox"[^>]*checked=""/)
    for (let n = 1; n <= 9; n++) expect(same).toContain(`data-die-shade="ND${n}"`)
    expect(same).toMatch(/aria-checked="true"[^>]*data-die-shade="ND2"/)
    expect(same).toContain(t('caseEditor.notNeeded'))
    expect(same).toContain(t('wizard.glossy'))
    expect(same).toContain(t('wizard.pronounced'))
    // The item's own: unticked, its values shown.
    const own = updateItem(c, c.items[0].id, { finish: { dieShade: 'ND7', texture: 'Tugev' } }).items[0]
    const html = renderToStaticMarkup(<ItemMore item={own} {...props} />)
    expect(html).not.toMatch(/type="checkbox"[^>]*checked=""/)
    expect(html).toMatch(/aria-checked="true"[^>]*data-die-shade="ND7"/)
    expect(html).not.toMatch(/aria-checked="true"[^>]*data-die-shade="ND2"/)
    // One item: nothing to share with, no checkbox; the controls are the job's.
    const one = renderToStaticMarkup(<ItemMore item={c.items[0]} {...props} many={false} />)
    expect(one).not.toContain(t('caseEditor.sameForAllItems'))
    expect(one).toContain('data-die-shade="ND1"')
  })

  it('editing a bridge: pontics, connector, cantilever', () => {
    const html = renderToStaticMarkup(<CasePanel editor={editor(1)} catalog={catalog} types={TYPES} colorOf={colorOf} />)
    expect(html).toContain(t('caseEditor.ponticsLine', { teeth: '25' }))
    expect(html).toContain(t('case.connector.anatomic'))
    expect(html).toContain(t('caseEditor.cantilever'))
  })

  it('editing an implant crown: the implant on its tooth with its connection and Ti base', () => {
    const html = renderToStaticMarkup(<CasePanel editor={editor(2)} catalog={catalog} types={TYPES} colorOf={colorOf} />)
    expect(html).toContain(t('caseEditor.implantOnTooth', { tooth: 36 }))
    expect(html).toContain(t('caseEditor.tiBase'))
    expect(html).toContain(t('caseEditor.scanBody'))
  })

  it('a brush on: its kinds and what it becomes; the bar brush offers All-on-4 / 6', () => {
    expect(renderToStaticMarkup(<CasePanel editor={editor(null, 'single')} catalog={catalog} types={TYPES} colorOf={colorOf} />))
      .toContain(t('caseEditor.becomesType', { type: 'Kroon' }))
    const bar = renderToStaticMarkup(<CasePanel editor={editor(null, 'bar', [15, 12, 22, 25])} catalog={catalog} types={TYPES} colorOf={colorOf} />)
    expect(bar).toContain(t('caseEditor.implantPositions', { teeth: '15, 12, 22, 25' }))
    expect(bar).toContain('All-on-6')
  })

  it('teeth selected: what to make of them', () => {
    const html = renderToStaticMarkup(<CasePanel editor={editor(null, 'select', [13, 12])} catalog={catalog} types={TYPES} colorOf={colorOf} />)
    expect(html).toContain(t('caseChart.teethHeading', { teeth: teethLabel([13, 12]) }))
    expect(html).toContain(t('case.r.veneer'))
    expect(html).toContain(t('case.r.missing'))
  })
})

// Kevin, 2026-12-01, the way CEREC does it: what is made left of the chart, how it is made right of it.
describe('the panel in two halves (a wide screen)', () => {
  const c = sampleCase()
  const editor = (activeIdx: number | null, brush: 'select' | 'bar' = 'select', selection: number[] = []) => ({
    kase: c, active: activeIdx == null ? null : c.items[activeIdx], activeId: activeIdx == null ? null : c.items[activeIdx].id,
    brush, selection, anchor: null, typeLocked: new Set<string>(),
    specs: { bar: { restoration: 'bar', materialId: null, method: null, shade: {}, masina: null, implant: { connection: 'multi_unit' }, designMode: null } },
    commit: () => c, setActiveId: () => {}, setSelection: () => {}, setBrushSpec: () => {}, applyTo: () => null, applyMany: () => {}, lockType: () => {},
  }) as never
  const colorOf = () => '#6d4fd8'
  const jobFinish = { value: { dieShade: 'ND2', glaze: null, texture: null }, onChange: () => {} }
  const render = (ed: never, part?: 'what' | 'how') =>
    // Without React's markers between text pieces ("Crown<!-- --> · <!-- -->11, 21").
    renderToStaticMarkup(<CasePanel editor={ed} catalog={catalog} types={TYPES} colorOf={colorOf} jobFinish={jobFinish} part={part} />).replace(/<!-- -->/g, '')

  it('an item: What has its teeth\'s options, the kind, the work type and Remove; How has material, method, machine, shade, design, note and More', () => {
    const ed = editor(0, 'select', [11])
    const what = render(ed, 'what')
    const how = render(ed, 'how')
    // Both say which item they are about.
    for (const html of [what, how]) expect(html.replace(/<[^>]+>/g, '')).toContain(`${t('case.r.crown')} · 11, 21`)
    // What.
    expect(what).toContain(t('caseChart.teethHeading', { teeth: '11' }))
    expect(what).toContain(t('case.r.partial_crown'))
    // A crown is one work type here: a line and Change, not the kind said twice (Kevin, 2026-12-01).
    expect(what).toContain(t('caseEditor.typeLine', { type: 'Kroon' }))
    expect(what).toContain('data-work-type-line')
    expect(what).toContain(t('caseChart.removeItem'))
    expect(what).toContain(`aria-label="${t('caseEditor.doneEditing')}"`)
    for (const s of ['KATANA', 'Ceramill Motion', t('caseEditor.designIndividual'), t('caseEditor.note'), t('caseEditor.more'), t('caseEditor.sameForAllItems')]) {
      expect(what).not.toContain(s)
    }
    // How.
    for (const s of ['KATANA', 'Ceramill Motion', t('caseEditor.designIndividual'), t('caseEditor.note'), t('caseEditor.more')]) expect(how).toContain(s)
    expect(how.split(t('caseEditor.sameForAllItems')).length - 1).toBe(4)
    for (const s of [t('caseEditor.workType'), t('caseEditor.typeLine', { type: 'Kroon' }), t('caseChart.removeItem'), t('case.r.partial_crown'), t('caseChart.teethHeading', { teeth: '11' }), `aria-label="${t('caseEditor.doneEditing')}"`]) {
      expect(how).not.toContain(s)
    }
  })

  it('the two halves hold everything the whole panel does, in the same order, nothing twice', () => {
    const text = (html: string) => html.replace(/<[^>]+>/g, '\n').split('\n').map(s => s.trim()).filter(Boolean)
    for (const ed of [editor(0, 'select', [11]), editor(1), editor(2), editor(null, 'bar', [15, 12, 22, 25])]) {
      const whole = text(render(ed))
      const what = text(render(ed, 'what'))
      const how = text(render(ed, 'how'))
      // The How half repeats the heading (the item or the brush) so it says what it is about.
      const heading = how.slice(0, how.findIndex(s => !what.includes(s)))
      // Remove this item ends the What half (it ends the whole panel).
      const remove = t('caseChart.removeItem')
      if (whole.includes(remove)) expect(what.at(-1)).toBe(remove)
      const less = (xs: string[]) => xs.filter(s => s !== remove)
      expect([...less(what), ...how.slice(heading.length)]).toEqual(less(whole))
    }
  })

  it('teeth selected, or nothing: all of it is What; How is empty', () => {
    for (const ed of [editor(null, 'select', [13, 12]), editor(null)]) {
      // The same, except that in the narrow column the choices wrap by their length instead of two columns.
      expect(render(ed, 'what').replace('flex flex-wrap gap-2', 'grid grid-cols-2 gap-2')).toBe(render(ed))
      expect(render(ed, 'how')).toBe('')
    }
    expect(render(editor(null, 'select', [13, 12]), 'what')).toContain('class="flex flex-wrap gap-2"')
  })

  it('a brush: its kinds and the bar\'s implant positions are What; the implant, material and design are How', () => {
    const ed = editor(null, 'bar', [15, 12, 22, 25])
    const what = render(ed, 'what')
    const how = render(ed, 'how')
    expect(what).toContain(t('caseEditor.implantPositions', { teeth: '15, 12, 22, 25' }))
    expect(what).toContain('All-on-6')
    expect(how).not.toContain('All-on-6')
    expect(how).toContain(t('caseEditor.implantForBrush'))
    expect(what).not.toContain(t('caseEditor.implantForBrush'))
  })

  it('step 2, wide: brushes │ What and Case details │ the chart │ How; the flow under them all', () => {
    screen.wide = true
    try {
      const html = renderToStaticMarkup(<StepCase {...stepProps(stateWith(sampleCase()))} />)
      expect(html).toContain('data-case-layout="wide"')
      const at = (s: string) => html.indexOf(s)
      expect(at('aria-orientation="vertical"')).toBeGreaterThan(-1)
      expect(at('data-case-column="what"')).toBeLessThan(at('data-case-column="chart"'))
      expect(at('data-case-column="chart"')).toBeLessThan(at('data-case-column="how"'))
      // Case details under What, before the chart.
      expect(at(t('caseDetails.title'))).toBeGreaterThan(at('data-case-column="what"'))
      expect(at(t('caseDetails.title'))).toBeLessThan(at('data-case-column="chart"'))
      expect(at(t('flow.title'))).toBeGreaterThan(at('data-case-column="how"'))
      // One rail, one chart.
      expect(html.match(/role="toolbar" aria-label="[^"]*" aria-orientation/g)).toHaveLength(1)
      expect((html.match(/data-case-fdi="11"/g) ?? []).length).toBe(1)
    } finally {
      screen.wide = false
    }
  })

  it('step 2, narrow (and without a window): one column, the brushes in a row, the whole panel under the chart', () => {
    const html = renderToStaticMarkup(<StepCase {...stepProps(stateWith(sampleCase()))} />)
    expect(html).toContain('data-case-layout="stacked"')
    expect(html).toContain('aria-orientation="horizontal"')
    expect(html).not.toContain('data-case-column="what"')
    expect(html).not.toContain('data-panel-part')
  })
})

describe('the menu and Case details', () => {
  it('the menu on a bridge tooth offers Pontic; Copy from lists the other items', () => {
    const c = sampleCase()
    const html = renderToStaticMarkup(<ToothMenu kase={c} tooth={25} teeth={[25]} x={10} y={10} onClose={() => {}}
      actions={{ make: () => {}, missing: () => {}, togglePontic: () => {}, toggleImplant: () => {}, sameAs: () => {}, edit: () => {}, removeItem: () => {}, clear: () => {} }} />)
    expect(html).toContain('role="menu"')
    expect(html).toContain(t('icon.pontic'))
    expect(html).toContain(t('caseChart.copyFrom'))
    expect(html).toContain(t('caseChart.removeItem'))
  })

  const noop = { make: () => {}, missing: () => {}, togglePontic: () => {}, toggleImplant: () => {}, sameAs: () => {}, edit: () => {}, removeItem: () => {}, clear: () => {} }
  const at = (html: string, text: string) => { const i = html.indexOf(text); expect(i, text).toBeGreaterThan(-1); return i }

  it('a tooth in an item: the item\'s own actions first (Pontic, Missing, its options, Remove from item, Copy from…), then Change to…', () => {
    const c = sampleCase()
    const options = {
      of: () => [{ group: { key: 'g', nimi: 'Frame', valikud: ['ti'], mitu: true }, chosen: ['ti'], options: [{ id: 'ti', nimi: 'Titanium mesh' }] }] as never,
      set: () => {},
    }
    const html = renderToStaticMarkup(<ToothMenu kase={c} tooth={24} teeth={[24]} x={10} y={10} onClose={() => {}} actions={{ ...noop, options }} />)
    const order = [t('icon.pontic'), t('case.r.missing'), 'Titanium mesh', t('caseChart.removeFromItem'), t('caseChart.copyFrom'), t('caseChart.changeTo'), t('case.r.crown'), t('caseChart.removeItem')]
    const places = order.map(x => at(html, x))
    expect(places).toEqual([...places].sort((a, b) => a - b))
    // The option is a toggle, on.
    expect(html).toMatch(/role="menuitemcheckbox" aria-checked="true"[^>]*><span class="min-w-0 break-words">Titanium mesh/)
    // The middle of a bridge cannot be taken out: only its ends.
    const middle = renderToStaticMarkup(<ToothMenu kase={c} tooth={25} teeth={[25]} x={10} y={10} onClose={() => {}} actions={noop} />)
    expect(middle).toMatch(new RegExp(`disabled=""[^>]*>${t('caseChart.removeFromItem')}`))
  })

  it('a pontic the bridge rule made (14 and 16 chosen, 15 between): the menu on 15 offers Pontic, ticked; pressed, 15 is an abutment and the toggle unticked', async () => {
    const { togglePontic, ponticsOf } = await import('@shared/case')
    const c = applyRestoration(EMPTY_CASE, [14, 16], { restoration: 'bridge', too: 'Sild' }).state
    expect(ponticsOf(c.items[0])).toEqual([15])
    const menu = (k: CaseState) => renderToStaticMarkup(<ToothMenu kase={k} tooth={15} teeth={[15]} x={10} y={10} onClose={() => {}} actions={noop} />)
    const ticked = (html: string) => new RegExp(`role="menuitemcheckbox" aria-checked="(true|false)"[^>]*>(?:(?!</button>).)*${t('icon.pontic')}`).exec(html)?.[1]
    expect(ticked(menu(c))).toBe('true')
    // What the toggle runs (StepCase, the phone, the Network form: togglePontic on the tooth).
    const after = togglePontic(c, 15)
    expect(ponticsOf(after.items[0])).toEqual([])
    expect(ticked(menu(after))).toBe('false')
  })

  it('an implant bridge: "Implant on this tooth" before Pontic', () => {
    const c = applyRestoration(EMPTY_CASE, [34, 35, 36], { restoration: 'implant_bridge', too: 'Sild' }).state
    const html = renderToStaticMarkup(<ToothMenu kase={c} tooth={35} teeth={[35]} x={10} y={10} onClose={() => {}} actions={noop} />)
    expect(at(html, t('caseChart.implantHere'))).toBeLessThan(at(html, t('icon.pontic')))
    expect(at(html, t('icon.pontic'))).toBeLessThan(at(html, t('caseChart.changeTo')))
  })

  it('selecting from the menu (2.4.1): first on a tooth without an item; "Add to selection" only for a tooth not selected yet', () => {
    const select = { add: () => {}, from: () => {}, arch: () => {} }
    const html = renderToStaticMarkup(<ToothMenu kase={sampleCase()} tooth={14} teeth={[14]} x={10} y={10} onClose={() => {}} actions={{ ...noop, select }} />)
    const order = [t('caseChart.addToSelection'), t('caseChart.selectFrom'), t('caseChart.selectArch'), t('case.r.crown')]
    const places = order.map(x => at(html, x))
    expect(places).toEqual([...places].sort((a, b) => a - b))
    const selected = renderToStaticMarkup(<ToothMenu kase={sampleCase()} tooth={14} teeth={[14, 15]} selected x={10} y={10} onClose={() => {}} actions={{ ...noop, select }} />)
    expect(selected).not.toContain(t('caseChart.addToSelection'))
    expect(selected).toContain(t('caseChart.selectFrom'))
    expect(selected).toContain(t('caseChart.selectArch'))
    // A chart that does not select (no select actions): none of them.
    const none = renderToStaticMarkup(<ToothMenu kase={sampleCase()} tooth={14} teeth={[14]} x={10} y={10} onClose={() => {}} actions={noop} />)
    expect(none).not.toContain(t('caseChart.selectFrom'))
  })

  it("selecting from the menu on a tooth in an item: after the item's own actions (Kevin, 2026-11-30), before Change to…", () => {
    const select = { add: () => {}, from: () => {}, arch: () => {} }
    const html = renderToStaticMarkup(<ToothMenu kase={sampleCase()} tooth={24} teeth={[24]} x={10} y={10} onClose={() => {}} actions={{ ...noop, select }} />)
    const order = [t('icon.pontic'), t('caseChart.removeFromItem'), t('caseChart.addToSelection'), t('caseChart.selectArch'), t('caseChart.changeTo')]
    const places = order.map(x => at(html, x))
    expect(places).toEqual([...places].sort((a, b) => a - b))
  })

  it('a tooth without an item: Missing first (2.4.2), then what to make of it', () => {
    const html = renderToStaticMarkup(<ToothMenu kase={sampleCase()} tooth={14} teeth={[14]} x={10} y={10} onClose={() => {}} actions={noop} />)
    expect(at(html, t('case.r.missing'))).toBeLessThan(at(html, t('case.r.crown')))
    expect(html).not.toContain(t('caseChart.changeTo'))
    expect(html).not.toContain(t('caseChart.removeFromItem'))
  })

  it('the panel: a selected tooth in an item opens that item\'s editor with the tooth\'s options on top, not "What are they?"', async () => {
    const { CasePanel } = await import('./CasePanel')
    const c = sampleCase()
    const ed = (selection: number[]) => ({
      kase: c, active: null, activeId: null, brush: 'select', selection, anchor: null, typeLocked: new Set<string>(),
      specs: {}, commit: () => c, setActiveId: () => {}, setSelection: () => {}, setBrushSpec: () => {}, applyTo: () => null, applyMany: () => {}, lockType: () => {},
    }) as never
    const html = renderToStaticMarkup(<CasePanel editor={ed([24])} catalog={catalog} types={TYPES} colorOf={() => '#6d4fd8'} />)
    expect(html).toContain(t('caseEditor.editing'))
    expect(html).not.toContain(t('caseEditor.makeWhat'))
    // The tooth's own options come before the item's fields.
    expect(at(html, t('icon.pontic'))).toBeLessThan(at(html, 'data-work-type-line'))
    expect(at(html, t('caseChart.removeFromItem'))).toBeLessThan(at(html, 'data-work-type-line'))
    // A tooth without an item, or teeth of two items: today's list.
    expect(renderToStaticMarkup(<CasePanel editor={ed([14])} catalog={catalog} types={TYPES} colorOf={() => '#000'} />)).toContain(t('caseEditor.makeWhat'))
    expect(renderToStaticMarkup(<CasePanel editor={ed([11, 24])} catalog={catalog} types={TYPES} colorOf={() => '#000'} />)).toContain(t('caseEditor.makeWhat'))
  })

  it('Case details: "Copy from…" on an item that has another of its shape; the copy prices as its new work type', () => {
    let c = applyRestoration(EMPTY_CASE, [13, 12, 11], { restoration: 'veneer', too: 'Laminaat' }).state
    c = applyRestoration(c, [21], { restoration: 'crown', too: 'Kroon', materjal: 'KATANA' }).state
    c = applyRestoration(c, [16], { restoration: 'night_guard', too: 'Öökaitse' }).state
    const html = renderToStaticMarkup(<CaseDetails items={c.items} missing={c.missing} colorOf={() => '#000'} book={book} onCopyFrom={() => {}} />)
    // The veneer and the crown can copy from each other; the night guard has nothing of its shape.
    // "Copy", named and titled "Copy from…" (it read as cut off): never a cut label.
    expect(html.split(`aria-label="${t('caseChart.copyFrom')}" title="${t('caseChart.copyFrom')}"`).length - 1).toBe(2)
    expect(html.split(`</svg> ${t('caseChart.copy')}</button>`).length - 1).toBe(2)
    expect(html).not.toMatch(/\btruncate\b/)
    expect(itemPrice(c.items[0], book)).toBeNull() // Laminaat is not on this price list
    const copied = copyItemSettings(c, c.items[0].id, c.items[1].id)
    const fresh = applyRestoration(EMPTY_CASE, [13, 12, 11], { restoration: 'crown', too: 'Kroon', materjal: 'KATANA' }).state.items[0]
    expect(itemPrice(copied.items[0], book)).toBe(itemPrice(fresh, book))
    expect(itemPrice(copied.items[0], book)).toBeGreaterThan(0)
  })

  it('an item with its own stump shade, glaze and texture says them in its details line', () => {
    const c = sampleCase()
    const items = updateItem(c, c.items[0].id, { finish: { dieShade: 'ND3', glaze: 'Läikiv', texture: 'Loomulik' } }).items
    const html = renderToStaticMarkup(<CaseDetails items={items} missing={c.missing} colorOf={() => '#000'} readOnly />)
    expect(html).toContain(`${t('caseDetails.stump', { shade: 'ND3' })} · ${t('wizard.glossy')} · ${t('wizard.natural')}`)
  })

  it('read only: no buttons', () => {
    const c = sampleCase()
    const html = renderToStaticMarkup(<CaseDetails items={c.items} missing={c.missing} colorOf={() => '#000'} readOnly />)
    expect(html).not.toContain('<button')
    expect(html).toContain(t('case.r.bridge'))
  })
})

describe('quick jobs on their own (the phone, the Network form)', () => {
  it('keeps its heading; a job on teeth is ready once teeth are selected', () => {
    const editor = { kase: EMPTY_CASE, selection: [12, 11], chart: { row: () => [] }, applyMany: () => {} } as never
    const html = renderToStaticMarkup(<QuickJobs editor={editor} />)
    expect(html).toContain(`<h3 class="text-base font-bold text-ink">${t('quickJob.title')}</h3>`)
    const wax = html.split('data-quick-job="wax_up"')[1].split('</li>')[0]
    expect(wax).not.toContain('disabled=""')
    expect(renderToStaticMarkup(<QuickJobs editor={editor} showTitle={false} />)).not.toContain('<h3')
  })
})

describe('the technician and designer of a new case job come from its flow', () => {
  it('the design steps\' doer is the designer, the other steps\' the technician', async () => {
    const { doersForCreate } = await import('./useCaseFlow')
    const c = sampleCase()
    // The final step (Valmis, the clinic's last) is left out: its checker is not the technician.
    const flowSteps = Object.fromEntries(c.items.map(i => [i.id, { type: 'x', steps: [
      { key: 'disain', people: ['anna'] }, { key: 'freesimine', people: ['jaan'] }, { key: 'valmis', people: ['luks'] }] }]))
    const stages = [{ key: 'disain', label: 'Disain' }, { key: 'freesimine', label: 'Freesimine' }, { key: 'valmis', label: 'Valmis' }]
    expect(doersForCreate({ case: c, flowSteps }, stages)).toEqual({ assigned_to: 'jaan', designed_by: 'anna' })
    expect(doersForCreate({ case: EMPTY_CASE, flowSteps }, stages)).toEqual({})
  })
})

// Add Job polish (Kevin, 2026-12-01): the work type said once, nothing cut, the How column's fields whole.
describe('Add Job, wide: no duplicate, nothing cut', () => {
  const colorOf = () => '#6d4fd8'
  const editorFor = (kase: CaseState) => ({
    kase, active: kase.items[0], activeId: kase.items[0].id, brush: 'select', selection: [], anchor: null, typeLocked: new Set<string>(),
    specs: {}, commit: () => kase, setActiveId: () => {}, setSelection: () => {}, setBrushSpec: () => {}, applyTo: () => null, applyMany: () => {}, lockType: () => {},
  }) as never

  it('a kind with one work type: "→ Kroon" and Change; a kind with several (Viniir, Laminaat): the dropdown', async () => {
    const { workTypesForKind } = await import('@shared/case')
    expect(workTypesForKind('crown', catalog, TYPES)).toEqual(['Kroon'])
    const veneers = [...TYPES, { nimi: 'Viniir', hex: '#0a0' }, { nimi: 'Laminaat', hex: '#0b0' }] as WorkType[]
    expect(workTypesForKind('veneer', catalog, veneers)).toEqual(['Viniir', 'Laminaat'])
    // Implant crowns are not "every type on implants".
    expect(workTypesForKind('implant_crown', catalog, TYPES)).toEqual(['Implantaadikroon'])

    const crown = applyRestoration(EMPTY_CASE, [21], { restoration: 'crown', too: 'Kroon' }).state
    const one = renderToStaticMarkup(<CasePanel editor={editorFor(crown)} catalog={catalog} types={TYPES} colorOf={colorOf} part="what" />)
    expect(one).toContain(t('caseEditor.typeLine', { type: 'Kroon' }))
    expect(one).toContain(`aria-label="${t('caseEditor.changeTypeOf', { type: 'Kroon' })}"`)
    expect(one).not.toContain(t('caseEditor.workType'))

    const veneer = applyRestoration(EMPTY_CASE, [11], { restoration: 'veneer', too: 'Viniir' }).state
    const two = renderToStaticMarkup(<CasePanel editor={editorFor(veneer)} catalog={catalog} types={veneers} colorOf={colorOf} part="what" />)
    expect(two).toContain(t('caseEditor.workType'))
    expect(two).toMatch(/<option value="Laminaat">/)
    expect(two).not.toContain('data-work-type-line')

    // A type chosen by hand that is not of this kind keeps the dropdown, so it can be seen and changed.
    const odd = applyRestoration(EMPTY_CASE, [21], { restoration: 'crown', too: 'Sild' }).state
    expect(renderToStaticMarkup(<CasePanel editor={editorFor(odd)} catalog={catalog} types={TYPES} colorOf={colorOf} part="what" />))
      .toContain(t('caseEditor.workType'))
  })

  it('nothing in Add Job\'s case screens is cut with an ellipsis', () => {
    const dir = join(__dirname)
    for (const f of ['CasePanel.tsx', 'CaseDetails.tsx', 'ToothMenu.tsx', 'ItemFields.tsx', 'CaseRail.tsx', 'QuickJobs.tsx', 'CaseColumns.tsx', 'CaseBoard.tsx']) {
      expect(readFileSync(join(dir, f), 'utf8'), f).not.toMatch(/\btruncate\b/)
    }
  })

  it('the How column is at least 340 px; the implant fields and the shade inputs sit side by side only where they fit whole', () => {
    const cols = readFileSync(join(__dirname, 'CaseColumns.tsx'), 'utf8').match(/grid-cols-\[auto_(\d+)px_minmax\(0,1fr\)_(\d+)px\]/g) ?? []
    expect(cols.length).toBe(2)
    for (const c of cols) expect(Number(c.match(/_(\d+)px\]$/)![1])).toBeGreaterThanOrEqual(340)
    const fields = readFileSync(join(__dirname, 'ItemFields.tsx'), 'utf8')
    expect(fields).toContain('grid-cols-[repeat(auto-fit,minmax(13rem,1fr))]')
    expect(fields).toContain('grid-cols-[repeat(auto-fit,minmax(6.5rem,1fr))]')
    // A span of 2 on a one-track grid makes a second column: everything spans the real ones.
    expect(fields).not.toMatch(/sm:grid-cols-2|grid-cols-3|col-span-2/)
  })
})
