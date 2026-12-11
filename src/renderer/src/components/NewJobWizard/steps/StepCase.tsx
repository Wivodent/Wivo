/**
 * Step 2 — Teeth & work (docs/ADD-JOB-PLAN.md §2): the case.
 *
 *   brushes │ what is made, Case details │ the chart and its toolbar │ how it is made
 *
 * on a wide screen; one column on a narrower one (CaseColumns). The board is
 * case/CaseBoard, which Edit job draws too (JobDetail/JobCaseEditor); this
 * step adds what only a new job has: the steps it will go through and the
 * case flow under the board.
 *
 * Both ways work on the same screen: select teeth and say what they are, or
 * choose a brush and paint. Every change is one Undo step. The case is saved
 * in the draft with everything else (state.case).
 *
 * With a patient linked by id (and patients.read), their history comes in
 * (useCaseHistory, caseHistory): drawn faded under the case, in each
 * tooth's menu, and as the editor's recorded facts. The teeth recorded
 * missing are marked missing on the case once, when the step first has the
 * history (state.historySeed); a change of patient takes them out again
 * (useNewJobWizard, forgetOtherPatient).
 */
import { useContext, useEffect } from 'react'
import type { WorkItem } from '@/types/job'
import { useWorkTypes, useEditorCatalog, useToothChart } from '@/stores/useSettings'
import type { WizardStepComponent } from '../types'
import { fieldErrors } from '../types'
import { SectionCard } from '../../ui/SectionCard'
import { t } from '@/lib/i18n'
import { useCaseEditor } from '../case/useCaseEditor'
import { CaseBoard } from '../case/CaseBoard'
import type { JobFinish } from '../case/CasePanel'
import { usePlanSteps } from '../case/usePlanSteps'
import { useCaseFlow, itemPlanSteps } from '../case/useCaseFlow'
import { CaseFlow } from '../case/CaseFlow'
import { ItemTemplates } from '../case/ItemTemplates'
import { usePipeline } from '@/context/PipelineContext'
import { useWizardPriceBook } from '../case/useWizardPriceBook'
import { useCaseHistory } from '../case/useCaseHistory'
import { missingToMark } from '../case/caseHistory'
import { WizardLinksContext } from '../ui/ChangeTypeLink'
import { chartOrder } from '@shared/case'

export const StepCase: WizardStepComponent = ({ state, patch, errors, showErrors }) => {
  const { types } = useWorkTypes()
  const catalog = useEditorCatalog()
  const toothChart = useToothChart()
  // The patient's history: only a patient linked by id; keyed by that id, so another patient's never shows.
  const patientId = state.patient?.patientId ?? null
  const history = useCaseHistory(patientId)
  const { openJob } = useContext(WizardLinksContext)
  const editor = useCaseEditor({ state, patch, catalog, types, toothChart, recorded: history?.facts ?? null })
  const book = useWizardPriceBook(state)
  const kase = editor.kase
  const steps = usePlanSteps(state, kase.items as WorkItem[])
  // The case flow (docs/WORK-STEPS-PLAN.md §13): each item's steps, built as items are added, edited below the chart.
  const flow = useCaseFlow(state, patch, kase.items)
  const { stageMap } = usePipeline()
  const stepsOf = (itemId: string) => itemPlanSteps(flow.nodes, kase.items, stageMap, itemId)

  /** The job's stump shade, glaze and texture: the item editor's More edits them while "Same for all items" is on. */
  const jobFinish: JobFinish = {
    value: { dieShade: state.dieShade, glaze: state.glaze, texture: state.texture },
    onChange: patch,
  }

  // The teeth recorded missing, marked on the case once per patient (not an Undo step: Clear takes one off).
  useEffect(() => {
    if (!history?.ready || history.patientId !== patientId || state.historySeed?.patientId === patientId) return
    const add = missingToMark(kase, history.facts)
    if (add.length > 0) editor.commit({ ...kase, missing: chartOrder([...kase.missing, ...add]) }, [], false)
    patch({ historySeed: { patientId: history.patientId, missing: add } })
  }, [history, patientId, state.historySeed, kase, editor, patch])

  const caseErrors = showErrors ? fieldErrors(errors, 'case').map(e => e.message) : []
  const warnings = errors.filter(e => e.severity === 'warning' && e.field === 'materials').map(w => w.message)

  return (
    <div className="flex flex-col gap-5">
      <CaseBoard editor={editor} catalog={catalog} types={types} book={book} steps={steps}
        stepsOf={flow.ready ? stepsOf : undefined} jobFinish={jobFinish} errors={caseErrors} warnings={warnings}
        history={history} onOpenJob={openJob} />

      {/* The case flow, full width under the chart and the panel (§13.1 A3): it fits the width it has. */}
      <SectionCard title={t('flow.title')} subtitle={t('flow.sub')}>
        {/* Each item's workflow, next to its steps (2.5.0). */}
        <ItemTemplates state={state} patch={patch} items={kase.items} templates={flow.templates} />
        <CaseFlow items={kase.items} nodes={flow.nodes} steps={flow.steps} onSteps={flow.setSteps} defaultPeople={flow.defaultPeople} rebuild={flow.rebuild} proposed={flow.proposed} />
      </SectionCard>
    </div>
  )
}
