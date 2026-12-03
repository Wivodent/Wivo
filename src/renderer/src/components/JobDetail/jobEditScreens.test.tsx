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
