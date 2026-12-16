/**
 * A new job from the phone (docs/ADD-JOB-PLAN.md §2, must-have 10): the same
 * case as the desk, touch-first.
 *
 *   - the patient and who ordered it (the client sets the price list);
 *   - the brushes in a row, the chart on top (finger-sized teeth, scrolls
 *     sideways): tap to select or paint, sweep for a range, a long press
 *     for the tooth menu; quick jobs under it;
 *   - a bottom sheet for what is going on: the item being edited, the brush's
 *     options, or what to make of the selected teeth;
 *   - the Case list (Case details), then the due date, rush / model and the
 *     workflow.
 *
 * The same state, the same case editor, the same toJobInput and the same
 * create_job as the desk, so the job is the same job.
 */
import { useCallback, useMemo, useRef, useState } from 'react'
import { Loader2, Undo2, Redo2, X } from 'lucide-react'
import { quoteJob } from '@shared/pricing/quote'
import { canCreate, createEmptyNewJobState, validateAll, type NewJobState } from '@shared/wizard'
import {
  ITEM_COLORS, togglePontic, toggleImplant, copyItemSettings, removeItem, resetTeeth, markMissing, shrinkItem,
} from '@shared/case'
import { useSettings, useWorkTypes, useEditorCatalog, useToothChart } from '../stores/useSettings'
import { usePipeline } from '../context/PipelineContext'
import { useCreateWorkflowJob } from '../hooks/useJobs'
import { useCustomers } from '../hooks/useCustomers'
import { useWorkflowTemplates } from '../hooks/useWorkflowTemplates'
import { WorkflowSection } from '../components/NewJobWizard/production/WorkflowSection'
import { switchesToSend } from '../components/NewJobWizard/state/workflowFields'
import { wizardQuoteInput } from '../components/NewJobWizard/state/workItems'
import { toJobInput } from '../components/NewJobWizard/state/toJobInput'
import { useCaseEditor } from '../components/NewJobWizard/case/useCaseEditor'
import { CaseChart } from '../components/NewJobWizard/case/CaseChart'
import { CaseRail } from '../components/NewJobWizard/case/CaseRail'
import { CasePanel, type JobFinish } from '../components/NewJobWizard/case/CasePanel'
import { CaseDetails } from '../components/NewJobWizard/case/CaseDetails'
import { flowForCreate, doersForCreate } from '../components/NewJobWizard/case/useCaseFlow'
import { useStepPlan } from '../lib/stepDues'
import { QuickJobsButton } from '../components/NewJobWizard/case/QuickJobs'
import { SelectionBar } from '../components/NewJobWizard/case/SelectionBar'
import { ToothMenu, type ToothMenuActions } from '../components/NewJobWizard/case/ToothMenu'
import { MissingToothDialog } from '../components/NewJobWizard/case/MissingToothDialog'
import { FrameworkDialog } from '../components/NewJobWizard/case/FrameworkDialog'
import { useItemOptions } from '../components/NewJobWizard/production/OptionGroupButtons'
import { useWizardPriceBook } from '../components/NewJobWizard/case/useWizardPriceBook'
import { describeError } from '../components/Patients/errors'
import type { StageKey } from '../types/job'
import { intlLocale, t } from '@/lib/i18n'
import { Layer } from '../components/ui/Layer'

const FIELD = 'w-full rounded-xl border border-ink-faint/30 bg-bg-card px-3 py-3 text-base outline-none focus:border-accent'
const LABEL = 'mb-1 block text-sm font-medium text-ink-soft'
const TOOL = 'min-h-[44px] px-3 rounded-xl border border-ink-faint/40 bg-bg-card text-sm text-ink-soft flex items-center gap-1.5 disabled:opacity-40'

export function MobileNewJob({ onCreated }: { onCreated: (jobId: string) => void }) {
  const { settings } = useSettings()
  const { types } = useWorkTypes()
  const catalog = useEditorCatalog()
  const { stages } = usePipeline()
  // What each step's proposed due date is worked out from (sql/190).
  const stepPlan = useStepPlan()
  const { data: templates = [] } = useWorkflowTemplates()
  const { data: customers = [] } = useCustomers()
  const createJob = useCreateWorkflowJob()
  const [state, setState] = useState<NewJobState>(() => createEmptyNewJobState({ machine: settings.defaultMachine || null }))
  const [showErrors, setShowErrors] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [menu, setMenu] = useState<{ tooth: number; x: number; y: number } | null>(null)
  /** The sheet the person closed; it opens again for the next thing. */
  const [closedFor, setClosedFor] = useState<string | null>(null)
  const inFlight = useRef(false)
  const patch = useCallback((p: Partial<NewJobState>) => setState(s => ({ ...s, ...p })), [])

  const toothChart = useToothChart()
  const editor = useCaseEditor({ state, patch, catalog, types, toothChart })
  const kase = editor.kase
  const book = useWizardPriceBook(state)
  const colors = useMemo(() => new Map(kase.items.map((i, n) => [i.id, ITEM_COLORS[n % ITEM_COLORS.length] as string])), [kase.items])
  const colorOf = (id: string) => colors.get(id) ?? '#64748b'
  /** The job's stump shade, glaze and texture, as on the desk: the item's More edits them while "Same for all items" is on. */
  const jobFinish: JobFinish = { value: { dieShade: state.dieShade, glaze: state.glaze, texture: state.texture }, onChange: patch }

  const quote = useMemo(() => quoteJob(wizardQuoteInput(state, types), book), [state, types, book])
  const problems = useMemo(() => validateAll(state, types).filter(e => e.severity === 'error'), [state, types])

  // The sheet opens for whatever is going on; closing it lasts until the next thing happens.
  const sheetFor = editor.active ? `item:${editor.active.id}` : editor.brush !== 'select' ? `brush:${editor.brush}` : editor.selection.length ? `sel:${editor.selection.join()}` : null
  const sheetOpen = sheetFor !== null && closedFor !== sheetFor

  const itemOptions = useItemOptions()
  const actions: ToothMenuActions = {
    make: (teeth, r) => editor.applyTo(teeth, r),
    missing: teeth => { editor.commit(markMissing(kase, teeth)); editor.clearSelection() },
    togglePontic: tooth => editor.commit(togglePontic(kase, tooth)),
    toggleImplant: tooth => editor.commit(toggleImplant(kase, tooth)),
    sameAs: editor.sameAs,
    edit: id => editor.setActiveId(id),
    removeItem: id => editor.commit(removeItem(kase, id)),
    clear: teeth => { editor.commit(resetTeeth(kase, teeth)); editor.clearSelection() },
    removeFromItem: (id, teeth) => { editor.commit(shrinkItem(kase, id, teeth)); editor.clearSelection() },
    options: { of: itemOptions, set: editor.setOptions },
    ...(editor.chart.layout === 28 ? { showWisdom: () => editor.setShowWisdom(true) } : {}),
    select: { add: editor.addToSelection, from: editor.selectFrom, arch: editor.selectArch },
  }

  async function create() {
    if (inFlight.current) return
    if (!canCreate(state, types)) { setShowErrors(true); return }
    inFlight.current = true
    setError(null)
    try {
      const template = templates.find(x => x.id === state.templateId) ?? templates.find(x => x.isDefault) ?? null
      const job = await createJob.mutateAsync({
        input: { ...toJobInput(state, { defaultStatus: (stages[0]?.key ?? 'disain') as StageKey, quote, types }), ...doersForCreate(state, stages) },
        switches: template ? switchesToSend(template.stages, state.switches) : {},
        flow: flowForCreate(state, stages.map(s => s.key), stepPlan),
        stageEdits: { people: state.stagePeople, skipped: state.stageSkipped },
        onStageEditsFailed: e => window.alert(t('workflow.couldNotApplyStages', { e: describeError(e) })),
      })
      onCreated(job.id)
    } catch (e) {
      setError(t('wizard.couldnTCreateTheJob', { e: describeError(e) }))
    } finally {
      inFlight.current = false
    }
  }

  const orderValue = state.orderSource === 'own' ? 'own' : state.customer ?? ''

  return (
    <main className={`mx-auto max-w-xl space-y-4 px-4 pt-2 ${sheetOpen ? 'pb-[62vh]' : 'pb-10'}`}>
      <h1 className="text-[26px] font-bold leading-tight tracking-tight text-page-ink">{t('mobile.newJob')}</h1>

      {/* Who it is for, and whose price list: first, as on the desk. */}
      <div className="card rounded-3xl p-4 space-y-4">
        <div>
          <label htmlFor="m-patient" className={LABEL}>{t('mobile.patientName')}</label>
          <input id="m-patient" className={FIELD} value={state.patient?.name ?? ''} autoComplete="off"
            onChange={e => patch({ patient: e.target.value ? { name: e.target.value, patientId: null } : null })} />
        </div>
        <div>
          <label htmlFor="m-order" className={LABEL}>{t('wizard.orderedByBox')}</label>
          <select id="m-order" className={FIELD} value={orderValue}
            onChange={e => {
              const v = e.target.value
              if (v === 'own') patch({ orderSource: 'own', customer: null })
              else {
                const c = customers.find(x => x.id === v)
                patch({ orderSource: c ? (c.kind === 'person' ? 'person' : 'clinic') : null, customer: c?.id ?? null })
              }
            }}>
            <option value="">{t('wizard.notSet')}</option>
            <option value="own">{t('wizard.orderOwn')}</option>
            {customers.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </div>
      </div>

      {/* The case: brushes, the chart, quick jobs. */}
      <div className="card rounded-3xl p-3 space-y-3">
        <CaseRail brush={editor.brush} onBrush={editor.setBrush} vertical={false} footer={<QuickJobsButton editor={editor} vertical={false} sheet />} />
        <div className="flex flex-wrap gap-2">
          <button type="button" className={TOOL} onClick={() => editor.setSelection(editor.chart.upper)}>{t('caseEditor.upper')}</button>
          <button type="button" className={TOOL} onClick={() => editor.setSelection(editor.chart.lower)}>{t('caseEditor.lower')}</button>
          <button type="button" className={TOOL} onClick={() => editor.setSelection(editor.chart.all)}>{t('caseEditor.all')}</button>
          <button type="button" className={TOOL} disabled={!editor.canUndo} onClick={editor.undo} aria-label={t('caseEditor.undo')}><Undo2 size={18} aria-hidden="true" /></button>
          <button type="button" className={TOOL} disabled={!editor.canRedo} onClick={editor.redo} aria-label={t('caseEditor.redo')}><Redo2 size={18} aria-hidden="true" /></button>
        </div>
        <SelectionBar selection={editor.selection} rangeFrom={editor.rangeFrom} onClear={editor.clearSelection} onCancelRange={editor.cancelRange} />
        <CaseChart kase={kase} colors={colors} selection={editor.selection} anchor={editor.rangeFrom ?? editor.anchor} activeId={editor.activeId}
          mirror={false} minWidth={600} chart={editor.chart} onTooth={editor.paintTooth} onSweep={editor.paintSweep}
          onMenu={(tooth, x, y) => setMenu({ tooth, x, y })} onBar={editor.editBar} />
      </div>

      {/* The Case list. */}
      <div className="card rounded-3xl p-3 space-y-2">
        <h2 className="text-base font-bold text-ink">{t('caseDetails.title')}</h2>
        <CaseDetails items={kase.items} missing={kase.missing} colorOf={colorOf} catalog={catalog} book={book}
          activeId={editor.activeId} onEdit={id => editor.setActiveId(id)} onRemove={id => editor.commit(removeItem(kase, id))}
          onEditBar={editor.editBar}
          onCopyFrom={(id, sourceId) => {
            const next = copyItemSettings(kase, id, sourceId)
            if (next === kase) return
            editor.lockType(id, editor.typeLocked.has(sourceId))
            editor.commit(next)
          }} />
      </div>

      <div className="card rounded-3xl p-4 space-y-4">
        <div>
          <label htmlFor="m-due" className={LABEL}>{t('wizard.dueDate')}</label>
          <input id="m-due" type="date" className={FIELD} value={state.deadline ?? ''}
            onChange={e => patch({ deadline: e.target.value || null })} />
        </div>
        <fieldset>
          <legend className={LABEL}>{t('wizard.jobPriority')}</legend>
          <label className="flex items-center gap-3 py-2 text-base">
            <input type="checkbox" className="h-5 w-5" checked={state.rush} onChange={e => patch({ rush: e.target.checked })} />
            {t('wizard.rushJob')}
          </label>
          <label className="flex items-center gap-3 py-2 text-base">
            <input type="checkbox" className="h-5 w-5" checked={state.model} onChange={e => patch({ model: e.target.checked })} />
            {t('wizard.model')}
          </label>
        </fieldset>
        {quote.unpriced.length === 0 && quote.production > 0 && (
          <p className="text-base font-semibold text-ink">
            {t('caseDetails.total')}: {new Intl.NumberFormat(intlLocale, { style: 'currency', currency: 'EUR' }).format(quote.production)}
          </p>
        )}
      </div>

      <WorkflowSection state={state} patch={patch} isPhone asCard />

      {showErrors && problems.length > 0 && (
        <div role="alert" className="rounded-xl bg-rose-50 p-3 text-sm text-rose-700">
          <p className="font-medium">{t('mobile.fixFirst')}</p>
          <ul className="list-disc pl-5">{problems.map((p, i) => <li key={i}>{p.message}</li>)}</ul>
        </div>
      )}
      {error && <p role="alert" className="rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</p>}

      <button type="button" onClick={() => void create()} disabled={createJob.isPending}
        className="btn-primary flex min-h-[54px] w-full items-center justify-center gap-2 rounded-2xl text-base font-bold">
        {createJob.isPending && <Loader2 size={18} className="animate-spin" aria-hidden="true" />}
        {t('jobDetail.createJob')}
      </button>

      {/* The bottom sheet: the item, the brush, or the selected teeth. */}
      {sheetOpen && (
        <Layer>
          <div role="dialog" aria-label={t('mobile.caseSheet')}
            className="fixed inset-x-0 bottom-0 z-modal max-h-[60vh] overflow-y-auto rounded-t-2xl bg-bg-card shadow-panel border-t border-ink-faint/20">
            <div className="sticky top-0 z-10 flex items-center justify-between bg-bg-card px-3 pt-2 pb-1">
              <span className="mx-auto h-1.5 w-12 rounded-full bg-ink-faint/40" aria-hidden="true" />
              <button type="button" onClick={() => setClosedFor(sheetFor)} aria-label={t('wizard.close')}
                className="absolute right-2 top-1 min-h-[44px] min-w-[44px] flex items-center justify-center text-ink-muted">
                <X size={20} aria-hidden="true" />
              </button>
            </div>
            <div className="px-2 pb-4 [&>.card]:shadow-none [&>.card]:border-0">
              <CasePanel editor={editor} catalog={catalog} types={types} colorOf={colorOf} jobFinish={jobFinish} />
            </div>
          </div>
        </Layer>
      )}

      <MissingToothDialog ask={editor.missingAsk} onAnswer={editor.answerMissing} />
      <FrameworkDialog ask={editor.barAsk} kase={kase} types={types} colorOf={colorOf} book={book}
        onWhich={editor.answerWhich} onSame={editor.answerSame} onExisting={editor.answerExisting} onLastItem={editor.answerLastItem} />
      {menu && (
        <ToothMenu kase={kase} tooth={menu.tooth} x={menu.x} y={menu.y} actions={actions}
          teeth={editor.selection.includes(menu.tooth) ? editor.selection : [menu.tooth]} selected={editor.selection.includes(menu.tooth)}
          onClose={() => setMenu(null)} />
      )}
    </main>
  )
}

