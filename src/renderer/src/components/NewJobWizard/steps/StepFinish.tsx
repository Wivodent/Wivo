/**
 * Step 3 — Review and production (docs/ADD-JOB-PLAN.md §2).
 *
 * What is still to say (people, the workflow, the dates, rush and model), then
 * the job as it will be made: who it is for, the case read only, and the price
 * from the client's price list. "Edit" goes back to the step that says it.
 */
import { useMemo } from 'react'
import { AlertCircle, Pencil } from 'lucide-react'
import { ITEM_COLORS, EMPTY_CASE } from '@shared/case'
import { quoteJob } from '@shared/pricing/quote'
import type { StepId } from '@shared/wizard'
import { useWorkTypes, useEditorCatalog } from '@/stores/useSettings'
import { useCustomers } from '@/hooks/useCustomers'
import { useClinicProfiles } from '@/hooks/useClinicProfiles'
import type { WorkItem } from '@/types/job'
import type { WizardStepComponent } from '../types'
import { StepProduction } from './StepProduction'
import { PriceSummary } from '../review/PriceSummary'
import { WizardSummaryRow } from '../ui/WizardSummaryRow'
import { wizardQuoteInput } from '../state/workItems'
import { SectionCard } from '../../ui/SectionCard'
import { CaseDetails } from '../case/CaseDetails'
import { usePlanSteps } from '../case/usePlanSteps'
import { useCaseFlow, itemPlanSteps } from '../case/useCaseFlow'
import { usePipeline } from '@/context/PipelineContext'
import { useWizardPriceBook } from '../case/useWizardPriceBook'
import { FOCUS_RING } from '../wizardTheme'
import { t } from '@/lib/i18n'
import { finishLabel } from './StepMaterial'

function EditButton({ step, onEdit }: { step: StepId; onEdit: (s: StepId) => void }) {
  return (
    <button type="button" onClick={() => onEdit(step)}
      className={`min-h-[40px] px-3 rounded-xl border border-ink-faint/40 text-base text-ink hover:border-accent flex items-center gap-1.5 ${FOCUS_RING}`}>
      <Pencil size={16} aria-hidden="true" /> {t('wizard.edit')}
    </button>
  )
}

export const StepFinish: WizardStepComponent = props => {
  const { state, patch, errors, showErrors, goToStep } = props
  const { types } = useWorkTypes()
  const catalog = useEditorCatalog()
  const { data: customers = [] } = useCustomers()
  const { data: workers = [] } = useClinicProfiles()
  const book = useWizardPriceBook(state)
  const kase = state.case ?? EMPTY_CASE
  const colors = useMemo(() => new Map(kase.items.map((i, n) => [i.id, ITEM_COLORS[n % ITEM_COLORS.length] as string])), [kase.items])
  const steps = usePlanSteps(state, kase.items as WorkItem[])
  const flow = useCaseFlow(state, patch, kase.items)
  const { stageMap } = usePipeline()

  // One builder for the number shown and the number saved (state/workItems), priced from the client's book.
  const quote = useMemo(() => quoteJob(wizardQuoteInput(state, types), book), [state, types, book])
  const discountAvailable = useMemo(
    () => state.jobTypes.some(n => book.workTypes.find(type => type.nimi === n.split('§')[0])?.soodushind != null),
    [state.jobTypes, book],
  )

  const blocking = errors.filter(e => e.severity === 'error')
  const customerName = state.orderSource === 'own'
    ? (() => {
        const doctor = state.orderDoctor ? workers.find(p => p.id === state.orderDoctor)?.full_name : null
        return doctor ? t('wizard.ourClinicWithDoctor', { doctor }) : t('wizard.orderOwn')
      })()
    : state.customer ? customers.find(c => c.id === state.customer)?.name ?? t('wizard.unknownClient') : ''

  return (
    <div className="flex flex-col gap-6 max-w-[1100px]">
      {showErrors && blocking.length > 0 && (
        <div className="rounded-xl border border-rose-400/70 bg-rose-500/10 p-4" role="alert">
          <p className="flex items-center gap-2 text-base font-semibold text-rose-600">
            <AlertCircle className="w-5 h-5 flex-shrink-0" aria-hidden="true" />
            {t('wizard.theJobIsNotReadyTo')}
          </p>
          <ul className="mt-2 space-y-1">
            {blocking.map((e, i) => <li key={i} className="text-base text-ink-soft">· {e.message}</li>)}
          </ul>
        </div>
      )}

      <StepProduction {...props} />

      <div className="grid gap-4 lg:grid-cols-2">
        <SectionCard title={t('wizardRules.stepPatientTitle')} action={<EditButton step={1} onEdit={goToStep} />}>
          <WizardSummaryRow label={t('wizard.name')} value={state.patient?.name.trim() ?? ''} empty={!state.patient?.name.trim()} />
          <WizardSummaryRow label={t('wizard.orderedByBox')} value={customerName} empty={!customerName} />
          {state.orderSource !== 'own' && (
            <WizardSummaryRow label={t('wizard.clientReference')} value={state.customerReference} empty={!state.customerReference.trim()} />
          )}
          {(state.description.trim() || state.notes.trim()) && (
            <WizardSummaryRow label={t('wizard.descriptionAndNotes')}
              value={<span className="whitespace-pre-wrap">{[state.description.trim(), state.notes.trim()].filter(Boolean).join('\n')}</span>} />
          )}
        </SectionCard>

        <SectionCard title={t('caseEditor.finishTitle')} action={<EditButton step={2} onEdit={goToStep} />}>
          <WizardSummaryRow label={t('wizard.stumpShade')} value={state.dieShade ?? ''} empty={!state.dieShade} />
          <WizardSummaryRow label={t('wizard.glaze')} value={state.glaze ? finishLabel(state.glaze) : ''} empty={!state.glaze} />
          <WizardSummaryRow label={t('wizard.texture')} value={state.texture ? finishLabel(state.texture) : ''} empty={!state.texture} />
        </SectionCard>
      </div>

      <SectionCard title={t('caseDetails.title')} subtitle={t('caseDetails.reviewSub')} action={<EditButton step={2} onEdit={goToStep} />}>
        <CaseDetails items={kase.items} missing={kase.missing} colorOf={id => colors.get(id) ?? '#64748b'}
          catalog={catalog} book={book} steps={steps} readOnly
          stepsOf={flow.ready ? id => itemPlanSteps(flow.nodes, kase.items, stageMap, id) : undefined} />
      </SectionCard>

      <PriceSummary quote={quote} pricing={state.pricing} onChange={pricing => patch({ pricing })} discountAvailable={discountAvailable} />
    </div>
  )
}
