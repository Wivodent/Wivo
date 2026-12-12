/**
 * A shared framework (bar) in the case editor (docs/PLAN-FRAMEWORK.md §5),
 * server rendered: "Which items are on this bar?" (the type, the items with
 * the ones that cannot be on it greyed and why, the span, the price), Edit
 * bar with Remove bar, "Same bar as …?", "Is this on the existing bar?",
 * "Remove the bar too?", the bar's row and its items' mark in Case details,
 * the item editor's bar section, the option shown as one bar, "Add bar", and
 * the bar's line on the map (the mouth map and the square chart). The
 * questions' logic is frameworkAsk.test.ts.
 */
import { describe, it, expect, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { chartTeeth, makeBar, normaliseCatalog, type CaseItem, type CaseState } from '@shared/case'
import { createEmptyNewJobState, wizardFieldsFromCase, type NewJobState } from '@shared/wizard'
import type { WorkType } from '@shared/pricing/workTypes'
import { t } from '@/lib/i18n'

const TYPES = [
  { nimi: 'Kroon', hex: '#111', hind: 300 }, { nimi: 'Implantaadisild', hex: '#222', liik: 'bridge', hind: 250 },
  { nimi: 'Öökaitse', hex: '#444', hind: 120 },
  { nimi: 'Titanium bar', hex: '#555', raam: true, raamValik: 'metal-bar', hind: 144, hinnaTyyp: 'hammas', valikuGrupid: [] },
  { nimi: 'PEEK bar', hex: '#666', raam: true, hind: 650 },
  { nimi: 'Kroon valikutega', hex: '#777', hind: 300, valikuGrupid: [{ key: 'framework', nimi: 'Framework', mitu: false, valikud: ['metal-bar', 'gingiva'] }] },
] as WorkType[]
const catalog = normaliseCatalog(undefined)
const book = { workTypes: TYPES, materialPrices: {}, hambaHind: 0, kiirtooKordaja: 2, designFee: 0, mudeliHind: 0, options: [] }

vi.mock('@/stores/useSettings', () => ({
  useWorkTypes: () => ({ types: TYPES }),
  useCaseCatalog: () => catalog,
  useEditorCatalog: () => catalog,
  useToothChart: () => 28,
  useSettings: () => ({ settings: { masinad: ['Ceramill Motion', 'SprintRay Pro'], tooValikud: [{ id: 'metal-bar', nimi: 'Metal bar', lisahind: 144 }, { id: 'gingiva', nimi: 'Pink gingiva' }] } }),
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
const { CasePanel } = await import('./CasePanel')
const { CaseDetails } = await import('./CaseDetails')
const { FrameworkDialog, barPriceText } = await import('./FrameworkDialog')
const { SelectionBar } = await import('./SelectionBar')
const { MouthMap } = await import('./MouthMap')
const { SquareChart } = await import('./SquareChart')
const { OptionGroupsPicker } = await import('../production/OptionGroupButtons')

const item = (id: string, too: string, hambad: string, extra: Partial<CaseItem> = {}): CaseItem => ({ id, too, hambad, restoration: 'crown', ...extra })
/** Implant bridge 15–13, crowns 12, 11, crown 24, crown 36, a night guard. */
const BASE: CaseState = {
  items: [
    item('ib', 'Implantaadisild', '15,14,13', { restoration: 'implant_bridge', implantaadid: '15,13', pontics: '14', bridge: true }),
    item('cr', 'Kroon', '12,11'),
    item('c24', 'Kroon', '24'),
    item('c36', 'Kroon', '36'),
    item('ng', 'Öökaitse', '17,16,15,14,13,12,11,21,22,23,24,25,26,27', { restoration: 'night_guard' }),
  ],
  missing: [],
}
const made = makeBar(BASE, 'Titanium bar', ['ib', 'cr'], { materjal: 'Ti Grade 5' })
const WITH_BAR = made.state
const BAR = made.made!
const colorOf = () => '#6d4fd8'
const noop = () => {}
const dialog = (ask: Parameters<typeof FrameworkDialog>[0]['ask'], kase = WITH_BAR, withBook = true) => renderToStaticMarkup(
  <FrameworkDialog ask={ask} kase={kase} types={TYPES} colorOf={colorOf} book={withBook ? book : undefined}
    onWhich={noop} onSame={noop} onExisting={noop} onLastItem={noop} />,
).replace(/<!-- -->/g, '')
const stateWith = (c: CaseState): NewJobState => ({ ...createEmptyNewJobState({ date: '2026-12-03' }), case: c, ...wizardFieldsFromCase(c) })
const stepProps = (state: NewJobState) => ({ state, patch: () => {}, rules: {} as never, errors: [], showErrors: false, goToStep: () => {} })

describe('"Which items are on this bar?"', () => {
  it('a new bar: the clinic\'s framework types, a checkbox per item (not the bar), the ticked one, the span and its price', () => {
    const html = dialog({ kind: 'which', barId: null, typeName: 'Titanium bar', ticked: ['ib', 'cr'] }, BASE)
    expect(html).toContain(t('framework.whichTitle'))
    expect(html).toContain('<option value="Titanium bar" selected="">Titanium bar</option>')
    expect(html).toContain('<option value="PEEK bar">PEEK bar</option>')
    expect(html).not.toContain('<option value="Kroon">')
    expect((html.match(/data-bar-item=/g) ?? []).length).toBe(5)
    expect(html).toContain(t('framework.span', { teeth: '15–11', n: 5 }))
    // 5 units × 144 € (per tooth of the bar).
    expect(html).toContain(barPriceText('Titanium bar', 5, book)!)
    expect(barPriceText('PEEK bar', 5, book)).toMatch(/650/)
    expect(barPriceText('Titanium bar', 5, undefined)).toBeNull()
    // No Remove bar on a new one.
    expect(html).not.toContain(t('framework.removeBar'))
  })

  it('an item that cannot be on it is greyed, with why: the other jaw, an overlay', () => {
    const html = dialog({ kind: 'which', barId: null, typeName: 'Titanium bar', ticked: ['ib'] }, BASE)
    const row = (id: string) => html.split(`data-bar-item="${id}"`)[1].split('</label>')[0]
    expect(row('c36')).toContain(t('framework.refusalOtherJaw'))
    expect(row('c36')).toContain('disabled=""')
    expect(row('ng')).toContain(t('framework.refusalOverlay'))
    expect(row('c24')).not.toContain('disabled=""')
  })

  it('an item on another bar: "On the bar 24"', () => {
    const two = makeBar(WITH_BAR, 'PEEK bar', ['c24']).state
    const html = dialog({ kind: 'which', barId: BAR, typeName: 'Titanium bar', ticked: ['ib', 'cr'] }, two)
    expect(html.split('data-bar-item="c24"')[1].split('</label>')[0]).toContain(t('framework.refusalOnOtherBar', { teeth: '24' }))
  })

  it('Edit bar: its items ticked, Remove bar', () => {
    const html = dialog({ kind: 'which', barId: BAR, typeName: 'Titanium bar', ticked: ['ib', 'cr'] })
    expect(html).toContain(t('framework.editTitle'))
    expect(html).toContain(t('framework.removeBar'))
    expect((html.match(/type="checkbox" class="h-5 w-5 accent-accent" checked=""/g) ?? []).length).toBe(2)
  })

  it('no framework type in the price list: says where to add one; no price without the price book', () => {
    const html = renderToStaticMarkup(<FrameworkDialog ask={{ kind: 'which', barId: null, typeName: null, ticked: [] }} kase={BASE} types={TYPES.filter(x => !x.raam)}
      colorOf={colorOf} onWhich={noop} onSame={noop} onExisting={noop} onLastItem={noop} />)
    expect(html).toContain('data-framework-no-type')
    expect(dialog({ kind: 'which', barId: null, typeName: 'Titanium bar', ticked: ['cr'] }, BASE, false)).not.toMatch(/€/)
  })
})

describe('the short questions', () => {
  it('"Same bar as Implant bridge 15–13 (Titanium bar)?" [Same bar] [A new bar]', () => {
    const html = dialog({ kind: 'same', itemIds: ['c24'], barId: BAR, typeName: 'Titanium bar' })
    expect(html).toContain(t('framework.sameAsk', { item: `${t('case.r.implant_bridge')} 15–13 (Titanium bar)` }))
    expect(html).toContain(t('framework.sameYes'))
    expect(html).toContain(t('framework.sameNew'))
  })

  it('"Is this on the existing bar (15–11)?" and "Remove the bar too?"', () => {
    expect(dialog({ kind: 'existing', itemIds: ['c24'], barId: BAR })).toContain(t('framework.existingAsk', { teeth: '15–11' }))
    const last = dialog({ kind: 'lastItem', barId: BAR })
    expect(last).toContain(t('framework.lastItemAsk'))
    // Remove the bar is the default (first, focused).
    expect(last.indexOf(t('framework.lastItemRemove'))).toBeLessThan(last.indexOf(t('framework.lastItemKeep')))
  })

  it('nothing waiting: nothing drawn', () => {
    expect(dialog(null)).toBe('')
  })
})

describe('the bar in Case details and the item editor', () => {
  it('the bar\'s row: "Under Implant bridge 15–13, Crown 12, 11", Edit bar; each item on it: "On the bar 15–11"', () => {
    const html = renderToStaticMarkup(<CaseDetails items={WITH_BAR.items} missing={[]} colorOf={colorOf} catalog={catalog} onEditBar={noop} />).replace(/<!-- -->/g, '')
    expect(html).toContain(t('framework.under', { items: `${t('case.r.implant_bridge')} 15–13, ${t('case.r.crown')} 12, 11` }))
    expect(html).toContain(`data-edit-bar="${BAR}"`)
    expect((html.match(/data-on-bar=/g) ?? []).length).toBe(2)
    expect(html).toContain(t('framework.onBar', { teeth: '15–11' }))
    // Read only (the job page): no Edit bar.
    expect(renderToStaticMarkup(<CaseDetails items={WITH_BAR.items} missing={[]} colorOf={colorOf} readOnly />)).not.toContain('data-edit-bar')
  })

  const editor = (kase: CaseState, id: string) => ({
    kase, active: kase.items.find(i => i.id === id), activeId: id, brush: 'select', selection: [], anchor: null, typeLocked: new Set<string>(),
    specs: {}, barsAllowed: true, commit: () => kase, setActiveId: noop, setSelection: noop, setBrushSpec: noop, applyTo: () => null, applyMany: noop,
    lockType: noop, editBar: noop, setOptions: noop,
  }) as never

  it('the bar open: what it is under, Edit bar; no shade, no kind chips', () => {
    const html = renderToStaticMarkup(<CasePanel editor={editor(WITH_BAR, BAR)} catalog={catalog} types={TYPES} colorOf={colorOf} />).replace(/<!-- -->/g, '')
    expect(html).toContain(`data-bar-panel="${BAR}"`)
    expect(html).toContain(t('framework.editBar'))
    expect(html).not.toContain(t('wizard.shade'))
    expect(html).not.toContain('role="radiogroup" aria-label="' + t('caseEditor.kind') + '"')
  })

  it('an item on the bar open: "On the bar 15–11", Edit bar, Take off the bar', () => {
    const html = renderToStaticMarkup(<CasePanel editor={editor(WITH_BAR, 'cr')} catalog={catalog} types={TYPES} colorOf={colorOf} />).replace(/<!-- -->/g, '')
    expect(html).toContain(`data-on-bar="${BAR}"`)
    expect(html).toContain(t('framework.takeOff'))
  })

  it('an option a framework type stands for reads "Metal bar (one bar for several items)"', () => {
    const html = renderToStaticMarkup(<OptionGroupsPicker typeName="Kroon valikutega" value={null} onChange={noop} barOptions={new Set(['metal-bar'])} />).replace(/<!-- -->/g, '')
    expect(html).toContain(t('framework.optionMakesBar', { option: 'Metal bar' }))
    expect(html).toContain('Pink gingiva')
    expect(html).not.toContain(t('framework.optionMakesBar', { option: 'Pink gingiva' }))
  })
})

describe('Add bar, and the bar on the map', () => {
  it('Add bar in the legend (Add Job); in the selection bar with teeth selected', () => {
    const html = renderToStaticMarkup(<StepCase {...stepProps(stateWith(BASE))} />)
    expect(html).toContain('data-add-bar="legend"')
    const bar = renderToStaticMarkup(<SelectionBar selection={[12]} rangeFrom={null} onClear={noop} onCancelRange={noop} onAddBar={noop} />)
    expect(bar).toContain('data-add-bar="selection"')
    expect(renderToStaticMarkup(<SelectionBar selection={[]} rangeFrom={null} onClear={noop} onCancelRange={noop} onAddBar={noop} />)).not.toContain('data-add-bar')
  })

  it('Add Job draws the bar\'s line under its teeth, pressable (Edit bar); its legend entry is a line', () => {
    const html = renderToStaticMarkup(<StepCase {...stepProps(stateWith(WITH_BAR))} />)
    expect(html).toContain(`data-bar-line="${BAR}"`)
    expect(html).toContain(`data-bar-edit="${BAR}"`)
    expect(html).toContain('w-4 h-1.5 rounded-full')
  })

  const base = { kase: WITH_BAR, colors: new Map(WITH_BAR.items.map(i => [i.id, '#6d4fd8'])), selection: [], anchor: null, activeId: null, onTooth: noop, onSweep: noop, onMenu: noop }
  it('the mouth map: one line through 15 to 11; read only: drawn, not pressable', () => {
    const html = renderToStaticMarkup(<MouthMap {...base} mirror={false} chart={chartTeeth(28, WITH_BAR)} onBar={noop} />)
    expect((html.match(/data-bar-line=/g) ?? []).length).toBe(1)
    expect(html).toContain('data-bar-edit')
    const ro = renderToStaticMarkup(<MouthMap {...base} mirror={false} readOnly chart={chartTeeth(28, WITH_BAR)} onBar={noop} />)
    expect(ro).toContain('data-bar-line')
    expect(ro).not.toContain('data-bar-edit')
  })

  it('the square chart: a piece under each tooth from 15 to 11 (a gap in the items crossed)', () => {
    const gap = makeBar({ items: [item('a', 'Kroon', '15,14'), item('b', 'Kroon', '12,11')], missing: [] }, 'Titanium bar', ['a', 'b']).state
    const html = renderToStaticMarkup(<SquareChart {...base} kase={gap} mirror={false} chart={chartTeeth(28, gap)} />)
    expect((html.match(/data-bar-line=/g) ?? []).length).toBe(5)
  })
})
