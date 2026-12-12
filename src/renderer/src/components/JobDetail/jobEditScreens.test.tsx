/**
 * Edit job's screens (Kevin, 2026-12-02): the work is Add Job's case board
 * (the same rail, mouth map, item list and panel), and a flow job's status
 * is its flow's, read only, with the way to Edit flow.
 */
import { describe, it, expect, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { normaliseCatalog } from '@shared/case'
import { DEFAULT_WORK_TYPES, type WorkType } from '@shared/pricing/workTypes'
import { isFlowJob } from '@shared/workflow/flow'
import { newJobStateFrom } from '@shared/wizard'
import { t } from '@/lib/i18n'
import { jobStagesFromRows } from '@/lib/jobStages'
import { flowRowsOf } from '@/lib/jobFlow'
import { EDIT_JOBS, EDIT_JOB_STAGES } from '@/dev/previewEditJobs'

const TYPES = DEFAULT_WORK_TYPES as readonly WorkType[] as WorkType[]
const catalog = normaliseCatalog(undefined)
const screen = vi.hoisted(() => ({ wide: false }))

vi.mock('@/stores/useSettings', () => ({
  useWorkTypes: () => ({ types: TYPES }),
  useCaseCatalog: () => catalog,
  useEditorCatalog: () => catalog,
  useToothChart: () => 28,
  useSettings: () => ({ settings: { masinad: ['Ceramill Motion 2'], tooValikud: [] } }),
}))
vi.mock('@/stores/useUiPrefs', () => ({ useOdontogramView: () => 'flat', setOdontogramView: () => {} }))
vi.mock('@/hooks/useWideScreen', () => ({ useWideScreen: () => screen.wide }))
// The patient's history reads the database: none here (caseHistory.test.tsx draws it).
vi.mock('../NewJobWizard/case/useCaseHistory', () => ({ useCaseHistory: () => null }))
vi.mock('@/components/JobDetail/MultiOdontogramPicker', () => ({ useOdontogramMirrorToggle: () => [false, () => {}] }))
vi.mock('@/components/teeth/ToothPicker', () => ({ ToothPicker: () => null }))
vi.mock('@/components/teeth/odontogram3dCore', () => ({ webglAvailable: () => false }))
vi.mock('@/lib/jobStages', async importOriginal => {
  const real = await importOriginal<typeof import('@/lib/jobStages')>()
  return { ...real, useJobStages: (id: string) => ({ data: id === 'job-flow' ? real.jobStagesFromRows(EDIT_JOB_STAGES as never) : [], isLoading: false }) }
})
// JobSteps reads the database; its pure stepNames, as it is.
vi.mock('./JobSteps', () => ({
  stepNames: <T,>(list: readonly T[], name: (n: T) => string) => [...new Set(list.map(name))].join(', '),
  useMayEditJobStages: () => ({ data: true }),
}))
vi.mock('@/components/flow/useFlowLabels', () => ({
  useFlowLabels: () => ({
    labels: { stage: (k: string) => ({ label: k === 'disain' ? 'Disain' : k === 'printimine' ? 'Printimine' : 'Valmis', icon: null }), person: (id: string) => (id === 'p3' ? { name: 'Tehnik', named: true } : null) },
    people: [], stageKeys: ['disain', 'printimine', 'valmis'],
  }),
}))

const { JobCaseEditor } = await import('./JobCaseEditor')
const { JobFlowNow } = await import('./JobFlowNow')
const { startCaseOf } = await import('./jobEdit')

const finish = { value: { dieShade: 'ND2', glaze: null, texture: null }, onChange: () => {}, only: ['dieShade' as const] }

describe('Edit job: the work is Add Job\'s case board', () => {
  it.each(['single', 'bridge', 'implantBridge', 'allOn4', 'flow', 'oldItems', 'preItems', 'framework'] as const)('%s: the rail, the mouth map, a legend entry per item and Case details', kind => {
    const kase = startCaseOf(EDIT_JOBS[kind], TYPES)
    const html = renderToStaticMarkup(
      <JobCaseEditor state={newJobStateFrom({ case: kase })} patch={() => {}} jobFinish={finish} lockedTypes={kase.items.map(i => i.id)} />,
    )
    expect(html).toContain('data-case-layout="stacked"')
    expect(html).toContain('data-case-column="chart"')
    expect(html).toContain(`aria-label="${t('caseEditor.legend')}"`)
    expect(html).toContain(t('caseDetails.title'))
    // One legend button per item.
    expect(html.match(/aria-pressed="false"[^>]*class="flex items-center gap-2 rounded-full/g)?.length ?? 0).toBe(kase.items.length)
    // No price without the price book (Edit job without Payments).
    expect(html).not.toMatch(/€/)
  })

  it('2.4.1\'s tooth selection is Edit job\'s too: the selection bar above the map, and no toolbar Clear', () => {
    const kase = startCaseOf(EDIT_JOBS.bridge, TYPES)
    const html = renderToStaticMarkup(<JobCaseEditor state={newJobStateFrom({ case: kase })} patch={() => {}} jobFinish={finish} lockedTypes={[]} />)
    expect(html).toContain('data-selection-bar=""')
    expect(html).toContain(t('caseChart.noneSelected'))
    // The only Clear is the bar's (shown with a selection); the toolbar's own is gone.
    expect(html).not.toContain(`>${t('caseEditor.clear')}</button>`)
  })

  it('a wide window: What │ chart │ How, as Add Job', () => {
    screen.wide = true
    try {
      const kase = startCaseOf(EDIT_JOBS.bridge, TYPES)
      const html = renderToStaticMarkup(<JobCaseEditor state={newJobStateFrom({ case: kase })} patch={() => {}} jobFinish={finish} lockedTypes={[]} />)
      expect(html).toContain('data-case-layout="wide"')
      expect(html).toContain('data-case-column="what"')
      expect(html).toContain('data-case-column="how"')
    } finally { screen.wide = false }
  })

  it('2.4.2 is Edit job\'s too: the clinic\'s own materials (useEditorCatalog), and the board asks about a crown on a missing tooth', () => {
    const editorSrc = readFileSync(join(__dirname, 'JobCaseEditor.tsx'), 'utf8')
    expect(editorSrc).toContain('useEditorCatalog()')
    expect(editorSrc).not.toContain('useCaseCatalog()')
    const boardSrc = readFileSync(join(__dirname, '../NewJobWizard/case/CaseBoard.tsx'), 'utf8')
    expect(boardSrc).toContain('<MissingToothDialog ask={editor.missingAsk} onAnswer={editor.answerMissing} />')
    expect(boardSrc).toContain('sameAs: editor.sameAs,')
  })

  it('the old Edit page\'s pickers are gone from the panel: no square tooth chart, no work-type grid, no per-field material or machine buttons', () => {
    const src = readFileSync(join(__dirname, 'JobDetailPanel.tsx'), 'utf8')
    for (const gone of ['<ToothPicker', '<WorkItemsField', '<AbutmentField', '<ShadePicker', '<DieShadePicker', '<SecondMaterialField', 'workTypeImage(', 'MATERIAL_SHADES', 'showAllTypes']) {
      expect(src, gone).not.toContain(gone)
    }
    expect(src).toContain('<JobCaseEditor')
    // The status: the flow's for a flow job, the buttons for any other.
    expect(src).toContain('<JobFlowNow')
    expect(src).toMatch(/job && !copying && hasFlow === true \? \(/)
  })
})

describe('Edit job: a flow job\'s status', () => {
  it('a job with its own flow is a flow job; a job from before the flow (its steps cover every item) is not', () => {
    expect(isFlowJob(flowRowsOf(jobStagesFromRows(EDIT_JOB_STAGES as never)))).toBe(true)
    const line = EDIT_JOB_STAGES.map(r => ({ ...r, work_item_ids: null }))
    expect(isFlowJob(flowRowsOf(jobStagesFromRows(line as never)))).toBe(false)
  })

  it('read only: what it is at now and next, and Edit flow; no Status buttons', () => {
    const html = renderToStaticMarkup(<JobFlowNow job={EDIT_JOBS.flow} onEditFlow={() => {}} editFlowBlocked={false} />).replace(/<!-- -->/g, '')
    expect(html).toContain('data-job-flow-status')
    expect(html).toContain(`${t('flow.now')}:</b> Printimine · Tehnik`)
    expect(html).toContain(`${t('flow.next')}: Valmis`)
    expect(html).toContain(t('jobEdit.editFlowOnPage'))
    expect(html).toContain(t('jobEdit.flowStatusHelp', { done: 2, total: 5 }))
    expect(html).not.toContain('stageChipStyle')
  })

  it('unsaved changes: Edit flow says to save or cancel first; an added item has no steps yet', () => {
    const html = renderToStaticMarkup(<JobFlowNow job={EDIT_JOBS.flow} onEditFlow={() => {}} editFlowBlocked addedItems={1} />)
    expect(html).toContain(t('jobEdit.saveBeforeFlow'))
    expect(html).toContain(t('jobEdit.newItemsNotInFlow', { n: 1 }))
  })
})

describe('Edit job: a shared framework on an existing job (docs/PLAN-FRAMEWORK.md §8, §9.3)', async () => {
  const { DoneBarDialog, BarPriceLine, OldBuildNotice } = await import('./FrameworkEditParts')
  const { barChanges, doneBarAsk } = await import('./frameworkEdit')
  const { existingAsk } = await import('../NewJobWizard/case/frameworkAsk')
  const { applyRestoration, setBarItems, removeBar } = await import('@shared/case')
  const kase = startCaseOf(EDIT_JOBS.framework, TYPES)
  const node = (id: string, stageKey: string, itemIds: string[], position: number, doneAt: string | null = null) =>
    ({ id, rowId: id, stageKey, itemIds, people: ['p3'], skipped: false, position, doneAt, doneBy: doneAt ? 'p3' : null })
  const NODES = [
    node('n1', 'disain', ['it-fw3'], 0, '2026-12-01T10:00:00Z'), node('n2', 'freesimine', ['it-fw3'], 1, '2026-12-02T10:00:00Z'),
    node('n3', 'kihtimine', ['it-fw1', 'it-fw2', 'it-fw3'], 2),
  ]
  const names = { stepName: (k: string) => (k === 'freesimine' ? 'Milling' : k), personName: (id?: string | null) => (id === 'p3' ? 'Kadri' : null) }

  it('the bar milled and its items changed: the warning names the step, and offers Remake the bar and Make a new bar', () => {
    const ask = doneBarAsk(kase, setBarItems(kase, 'it-fw3', ['it-fw1']), NODES as never)!
    const html = renderToStaticMarkup(<DoneBarDialog ask={ask} onAnswer={() => {}} {...names} />)
    expect(html).toContain(t('framework.doneTitle', { step: 'Milling' }))
    expect(html).toContain('Kadri')
    expect(html).toContain(t('framework.doneBody'))
    expect(html).toContain(t('framework.remake'))
    expect(html).toContain(t('framework.newBar'))
    expect(html).toContain(t('framework.cancel'))
  })

  it('the milled bar removed: Remove the bar or Cancel', () => {
    const ask = doneBarAsk(kase, removeBar(kase, 'it-fw3'), NODES as never)!
    const html = renderToStaticMarkup(<DoneBarDialog ask={ask} onAnswer={() => {}} {...names} />)
    expect(html).toContain(t('framework.doneRemoveBody'))
    expect(html).toContain(t('framework.lastItemRemove'))
    expect(html).not.toContain(t('framework.newBar'))
  })

  const change = { barId: 'it-fw3', label: 'Titanium bar 15–11', before: 600, after: 720, unitsBefore: 5, unitsAfter: 6, spanBefore: '15–11', spanAfter: '15–21' }
  it('the price line: offered with Use the new price, never applied by itself', () => {
    const html = renderToStaticMarkup(<BarPriceLine changes={[change]} invoiceNumber={null} onUse={() => {}} onBill={() => {}} />)
    expect(html).toContain('data-bar-price')
    expect(html).toMatch(/600,00\s€|€600\.00|600\.00\s€/)
    expect(html).toContain('5 → 6')
    expect(html).toContain(t('framework.useNewPrice'))
    expect(html).not.toContain(t('framework.billDifference'))
  })

  it('invoiced: higher, Bill the difference (no Use the new price); lower, the invoice named for a credit note', () => {
    const up = renderToStaticMarkup(<BarPriceLine changes={[change]} invoiceNumber="2026-041" onUse={() => {}} onBill={() => {}} />)
    expect(up).toContain(t('framework.billDifference'))
    expect(up).not.toContain(t('framework.useNewPrice'))
    expect(up).toContain('2026-041')
    const down = renderToStaticMarkup(<BarPriceLine changes={[{ ...change, after: 480, unitsAfter: 4 }]} invoiceNumber="2026-041" onUse={() => {}} onBill={() => {}} />)
    expect(down).toContain('data-bar-credit')
    expect(down).toContain('2026-041')
    expect(down).not.toContain(t('framework.billDifference'))
    expect(renderToStaticMarkup(<BarPriceLine changes={[]} invoiceNumber={null} onUse={() => {}} onBill={() => {}} />)).toBe('')
  })

  it('changed in an older version of Wivo: the notice and Fix the bar; nothing for a bar as this build writes it', () => {
    const damaged = { ...EDIT_JOBS.framework, work_items: EDIT_JOBS.framework.work_items!.map(i => (i.id === 'it-fw2' ? { ...i, hambad: '12' } : i)) }
    const html = renderToStaticMarkup(<OldBuildNotice kase={startCaseOf(damaged as never, TYPES)} onFix={() => {}} />)
    expect(html).toContain(t('framework.oldTitle'))
    expect(html).toContain(t('framework.oldSpan', { stored: '15–11', span: '15–12' }))
    expect(html).toContain(t('framework.fixBar'))
    expect(renderToStaticMarkup(<OldBuildNotice kase={kase} onFix={() => {}} />)).toBe('')
  })

  it('the flow card: the bar\'s items changed, its steps follow after saving', () => {
    expect(barChanges(kase, setBarItems(kase, 'it-fw3', ['it-fw1'])).map(c => c.kind)).toEqual(['changed'])
    const html = renderToStaticMarkup(<JobFlowNow job={EDIT_JOBS.flow} onEditFlow={() => {}} editFlowBlocked={false} barChanged />)
    expect(html).toContain(t('jobEdit.barNotInFlow'))
  })

  it('"Is this on the existing bar (15–11)?" in Edit job too: a crown added on 16 asks about the stored bar', () => {
    const r = applyRestoration(kase, [16], { restoration: 'crown', too: 'Kroon' })
    expect(existingAsk(r.state, r.made)).toMatchObject({ kind: 'existing', barId: 'it-fw3' })
    // Edit job's board is useCaseEditor with bars on (JobCaseEditor passes no `bars: false`).
    const src = readFileSync(join(__dirname, 'JobCaseEditor.tsx'), 'utf8')
    expect(src).not.toContain('bars: false')
  })
})

describe('"Make one bar" on a job made before bars (docs/PLAN-FRAMEWORK.md §10)', async () => {
  const { MakeOneBarOffer, BarPriceLine } = await import('./FrameworkEditParts')
  const { oneBarOffers, proposeOneBar, itemName } = await import('./makeOneBar')
  const types = [...TYPES, { nimi: 'Titanium bar', hex: '#555', raam: true, raamValik: 'metal-bar', hind: 144, hinnaTyyp: 'hammas' }] as WorkType[]
  const options = [{ id: 'metal-bar', nimi: 'Metal bar', lisahind: 450, kulu: 0, yhik: 'too' as const }]
  const kase = startCaseOf(EDIT_JOBS.oneBar, types)
  const offers = oneBarOffers(kase, types, options)

  it('the job page: Metal bar on 2 items, the items named, [Make one bar], and that nothing changes until Save', () => {
    const html = renderToStaticMarkup(<MakeOneBarOffer kase={kase} offers={offers} where="page" onMake={() => {}} />)
    expect(html).toContain('data-make-one-bar')
    const items = kase.items.map(itemName).join(', ')
    expect(items).toMatch(/15–13, .* 12, 11$/)
    expect(html).toContain(t('framework.oneBarOffer', { option: 'Metal bar', n: 2, items, type: 'Titanium bar' }).replace(/'/g, '&#x27;'))
    expect(html).toContain(t('framework.makeOneBar'))
    expect(html).toContain(t('framework.oneBarHintPage'))
    // No offer: nothing at all.
    expect(renderToStaticMarkup(<MakeOneBarOffer kase={kase} offers={[]} where="edit" onMake={() => {}} />)).toBe('')
  })

  it('Edit job with the bar proposed: the board shows one bar, the price line "Now … As one bar …" with Use the new price', async () => {
    const next = proposeOneBar(kase, offers[0]).state
    const html = renderToStaticMarkup(
      <JobCaseEditor state={newJobStateFrom({ case: next })} patch={() => {}} jobFinish={finish} lockedTypes={kase.items.map(i => i.id)} />,
    )
    expect(html.match(/aria-pressed="false"[^>]*class="flex items-center gap-2 rounded-full/g)?.length ?? 0).toBe(3)
    const { barPriceChanges } = await import('./frameworkEdit')
    const changes = barPriceChanges(kase, next, { workTypes: types, materialPrices: {}, hambaHind: 0, kiirtooKordaja: 1.5, designFee: 0, mudeliHind: 0, options })
    const line = renderToStaticMarkup(<BarPriceLine changes={changes} invoiceNumber={null} onUse={() => {}} onBill={() => {}} />)
    const { barPriceLineText } = await import('./FrameworkEditParts')
    expect(changes[0]).toMatchObject({ before: 900, after: 720, fromOption: { name: 'Metal bar', items: 2 } })
    expect(line).toContain(barPriceLineText(changes[0]))
    expect(barPriceLineText(changes[0])).toMatch(/Metal bar .*900[.,]00.*Titanium bar 15–11.*720[.,]00/)
    expect(line).toContain(t('framework.useNewPrice'))
    // On an invoice and lower: the credit note, no Use the new price.
    const billed = renderToStaticMarkup(<BarPriceLine changes={changes} invoiceNumber="2026-041" onUse={() => {}} onBill={() => {}} />)
    expect(billed).toContain('data-bar-credit')
    expect(billed).not.toContain(t('framework.useNewPrice'))
  })
})
