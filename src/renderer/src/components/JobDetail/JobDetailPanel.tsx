import { useState, useEffect, useCallback, useRef, useMemo } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  X, Trash2, Euro, Check, Calendar, Save, Loader2, Cpu, Calculator, Pencil, Zap, UserRound, Building2, Banknote, ChevronLeft, RotateCw
} from 'lucide-react'
import type { Job, JobInput, StageKey, Revision, WorkItem } from '../../types/job'
import { jobWorkItems, workItemDesigner } from '../../types/job'
import { usePipeline } from '../../context/PipelineContext'
import { MarkSentButton } from '../Network/MarkSent'
import { JobOrderThread } from '../Network/OrderThread'
import { JobFeedback } from '../Feedback/Feedback'
import { JobDelivery } from '../Delivery/JobDelivery'
import { JobDeleteDialog } from '../JobDelete/JobDeleteDialog'
import { stageChipStyle } from '../../config/pipeline'
import { RevisionBlock } from './RevisionBlock'
import { RevisionEditFullscreen } from './RevisionEditFullscreen'
import { PatientPicker } from '../Patients/PatientPicker'
import { JobReadView } from './JobReadView'
import { JobTimeline } from './JobTimeline'
import { OptionDoers } from './OptionDoers'
import { StatusPill } from '../ui/StatusPill'
import { SectionCard } from '../ui/SectionCard'
import { useSettings, useWorkTypes, calcProduction, countSmallTeeth, countLargeTeeth, workTypePriceFor, priceBookOf } from '../../stores/useSettings'
import { quoteJob, quoteItemOf } from '@shared/pricing/quote'
import { jobRules, keepDesignSplit, newJobStateFrom, type NewJobState } from '@shared/wizard'
import {
  EMPTY_CASE, ITEM_COLORS, caseOfJob, removeBar, restorationLabel, settleFrameworks, teethLabel, teethOf, updateItem, type CaseState,
} from '@shared/case'
import { useStepPlan, proposeStepDuesAfterDueSet } from '../../lib/stepDues'
import { useJobStages, useRefreshJobStages } from '../../lib/jobStages'
import { jsonEqual } from '@shared/concurrency/merge'
import { JobCaseEditor } from './JobCaseEditor'
import { JobFlowNow, useJobHasFlow } from './JobFlowNow'
import { flowRowsOf, jobNodes } from '../../lib/jobFlow'
import { isFlowJob } from '@shared/workflow/flow'
import { useFlowLabels } from '../flow/useFlowLabels'
import {
  barChanges, barLabel, barPriceChanges, differenceRevision, doneBarAsk, jobInvoice, newBarInstead, type DoneBar,
} from './frameworkEdit'
import { BarPriceLine, DoneBarDialog, MakeOneBarOffer, OldBarLeftDialog, OldBuildNotice, type DoneBarAnswer } from './FrameworkEditParts'
import { oneBarOffers, proposeOneBar, type OneBarOffer } from './makeOneBar'
import {
  CASE_COLUMNS, addedItems, caseChanged, formFromJob, formWithCase, jobEditChanges, newJobInput, rebaseCase, startCaseOf,
  type EditStart,
} from './jobEdit'
import { DesignSplit } from '../NewJobWizard/production/DesignSplit'
import { useWizardPriceBook } from '../NewJobWizard/case/useWizardPriceBook'

const toothCountOf = (h: string) => h.split(',').filter(tooth => tooth.trim()).length
import { useClinicProfiles } from '../../hooks/useClinicProfiles'
import { WorkerSelect } from './WorkerSelect'
import { useCustomers } from '../../hooks/useCustomers'
import { DELIVERY_LABEL } from '../../types/customer'
import { useMarkJobsPaid, usePayments, useInvoices } from '../../hooks/useInvoices'
import { useWorkerRates } from '../../hooks/useWorkerPay'
import { jobPaymentState } from '../../lib/jobPayments'
import { jobMaterialDetail } from '../../lib/finance'
import { usesCapsules } from '@shared/pricing/priceBook'
import { jobCosts } from '../../lib/jobCosts'
import { payCostLines } from '../../lib/jobPayBreakdown'
import { useJobPayBreakdown } from '../../hooks/useJobPayBreakdown'
import { CostBreakdown } from './CostBreakdown'
import { usePlanJobs } from '../../hooks/useTreatmentPlans'
import { MarkPaidDialog } from './MarkPaidDialog'
import { usePermissions } from '../../hooks/usePermissions'
import { materialList } from '@shared/pricing/materials'
import { t } from '@/lib/i18n'
import { describeError } from '../Patients/errors'
import { useHoldRestart } from '../../lib/restartGuard'
import { useFreshJobOnOpen, useUpdateJob } from '../../hooks/useJobs'
import { isConflict, type FieldConflict } from '@shared/concurrency/guardedSave'
import { ConflictBanner } from '../ui/ConflictBanner'
import { jobFieldLabel } from '../../lib/conflictLabels'
import { useMarkJobSeen } from '../../hooks/useJobActivity'
import { TimeInput } from '../ui/TimeInput'
import { Layer } from '../ui/Layer'

interface JobDetailPanelProps {
  job: Job | null       // null = create mode
  onClose: () => void
  /** A new job (create mode). An existing job is saved here, field by field (2.2.3). */
  onSave: (input: JobInput) => Promise<void>
  /** "Duplicate": the copy is a NEW job; the original is never written. Hidden without it. */
  onCreateCopy?: (input: JobInput) => Promise<void>
  /** Into the bin; from a Network order with a reason and the code typed (sql/146, JobDeleteDialog). */
  onDelete?: (id: string, opts?: { reason?: string | null; confirm?: string | null }) => Promise<void>
  saving?: boolean
  position?: 'side' | 'bottom' | 'fullscreen'  // default: side
  initialDate?: string           // pre-fill valmis_aeg for new jobs (ISO or datetime-local)
  highlightRevisionId?: string   // auto-expand + scroll to this revision on open
  highlightNoteId?: string       // scroll to + highlight this note on open
  /** Open a patient's page; with planId, that treatment plan on it. */
  onOpenPatient?: (patientId: string, planId?: string) => void
}

const EMPTY_FORM: JobInput = {
  status: 'disain',
  kuupaev: new Date().toISOString().split('T')[0],
  patsient: '',
  patient_id: null,
  customer_id: null,
  customer_ref: '',
  delivery_status: 'labor',
  delivered_at: null,
  too: '',
  kirjeldus: '',
  materjal: '',
  masina: '',
  print_id: '',
  disain_id: '',
  varv: '',
  kondivarv: '',
  hambad: '',
  work_items: [],
  extras: [],
  extra_costs: [],
  kulu_yle: {},
  valmis_aeg: '',
  valmis_kuupaev: null,
  kiirtoo: false,
  mudel: false,
  mudel_id: '',
  revisions: [],
  hind: null,
  disain_hind: null,
  makstud: false,
  makse_kuupaev: '',
  assigned_to: null,
  designed_by: null
}

// ─── Worker select ────────────────────────────────────────────────────────────
// Reads the clinic's profiles. Empty is a real answer — plenty of work is done
// by someone who is not in the system, or outsourced, and forcing a name would
// put fictional people on payroll reports.
// ─── Customer select ──────────────────────────────────────────────────────────
// Archived customers are still shown when one is already selected, so opening
// an old job does not silently blank the practice it was ordered by.
function CustomerSelect({ value, onChange }: {
  value: string | null
  onChange: (v: string | null) => void
}) {
  const { data: customers = [] } = useCustomers()
  const options = customers.filter(c => !c.archived_at || c.id === value)
  return (
    <div>
      <label className="label flex items-center gap-1.5">
        <Building2 size={11} /> {t('jobDetail.client')}
      </label>
      <select
        value={value ?? ''}
        onChange={e => onChange(e.target.value || null)}
        className="input"
      >
        <option value="">—</option>
        {options.map(c => (
          <option key={c.id} value={c.id}>
            {c.name}{c.archived_at ? t('jobDetail.archived') : ''}
          </option>
        ))}
      </select>
    </div>
  )
}

// ─── Pricing sub-component (shared between side + bottom layouts) ─────────────
/**
 * T5 (sql/200): a job made from a treatment plan is paid by the patient through
 * the plan; the job's own price here is what the lab's work costs the clinic.
 */
function PlanPaidNote({ jobId, labCost, onOpenPlan }: { jobId: string; labCost: number | null; onOpenPlan?: (patientId: string, planId: string) => void }) {
  const { data: links } = usePlanJobs()
  const link = links?.get(jobId)
  if (!link) return null
  const label = t('jobs.paidThroughPlan', { version: link.version })
  return (
    <p className="rounded-lg border border-accent/30 bg-accent/5 px-3 py-2 text-xs text-ink" data-job-plan-paid>
      {/* A link to the plan (Kevin 2026-12-04): its patient's page, the plan open. */}
      {onOpenPlan && link.patient_id
        ? <button type="button" onClick={() => onOpenPlan(link.patient_id, link.plan_id)} data-job-plan-link
            className="font-semibold text-accent underline underline-offset-2 hover:text-accent/80">{label}</button>
        : label}
      {labCost != null && <span className="block text-ink-muted">{t('jobs.planLabCost', { cost: `${labCost.toFixed(2)} €` })}</span>}
    </p>
  )
}

function PricingBlock({ form, set, settings, smallCount, largeCount, prodPrice, hasCalc, onHindChange, useDiscount, onDiscountChange, onRequestMarkPaid, paidSoFar, allRates, jobId, onOpenPlan }: {
  form: JobInput
  /** The plan's link in "Paid by the patient through plan v2". */
  onOpenPlan?: (patientId: string, planId: string) => void
  /** T5: the saved job, for "Paid by the patient through treatment plan". */
  jobId?: string
  set: <K extends keyof JobInput>(key: K, val: JobInput[K]) => void
  settings: ReturnType<typeof useSettings>['settings']
  smallCount: number
  largeCount: number
  prodPrice: number
  hasCalc: boolean
  onHindChange: (v: number | null) => void
  useDiscount: boolean
  onDiscountChange: (v: boolean) => void
  onRequestMarkPaid?: () => void
  paidSoFar: number
  allRates: import('../../lib/earnings').WorkerRate[]
}) {
  // Recomputed here rather than threaded in: this block is rendered by two
  // layouts, and a prop the two callers could set differently is a way for the
  // side panel and the bottom panel to disagree about the same job's price.
  const teeth = toothCountOf(form.hambad ?? '')
  const info = workTypePriceFor(form.too, settings.tooTuubid, teeth, useDiscount)
  const typePrice = info?.amount ?? null

  // Read here for the same reason: a job split between two designers needs
  // their names on the cost lines, and a prop would be one more thing two
  // layouts could pass differently.
  const { data: costWorkers = [] } = useClinicProfiles()
  const workerNameOf = (id: string | null | undefined): string =>
    (id ? costWorkers.find(w => w.id === id)?.full_name : '') || ''

  // What the job pays its people, by step and by the old rules, as on the
  // read view's pay card: the cost price's technician and designer lines.
  // Everyone's only for a payroll manager; anyone else sees the rules
  // re-derived from what they may read, as before.
  const { can } = usePermissions()
  const editPay = useJobPayBreakdown({ ...form, id: jobId ?? '' } as Job)
  const payLines = can('payroll.manage')
    ? payCostLines(editPay, id => (id ? workerNameOf(id) || '?' : t('jobPay.notAssigned')))
    : undefined

  // Same reasoning as above: computed here, from the same function the
  // auto-price effect and the repricer call, rather than passed down.
  const unpriced = quoteJob({
    items: jobWorkItems({
      work_items: form.work_items,
      too: form.too,
      hambad: form.hambad,
    }).map((i, _, all) => quoteItemOf(i, all)),
    materjal: form.materjal,
    kiirtoo: form.kiirtoo,
    mudel: form.mudel,
    useDiscount,
  }, priceBookOf(settings)).unpriced

  return (
    <div className="card p-5 space-y-4">
      <p className="text-sm font-semibold text-ink flex items-center gap-2">
        <Euro size={15} className="text-accent" />
        {t('jobDetail.priceAndPayment')}
      </p>
      {jobId && <PlanPaidNote jobId={jobId} labCost={form.hind ?? null} onOpenPlan={onOpenPlan} />}

      {/* The auto-price deliberately leaves the field alone when it cannot work
          a number out. Silence would read as "nothing to do here", so it says
          what is missing — otherwise the price is quietly whatever was typed. */}
      {unpriced.length > 0 && (
        <div className="rounded-lg bg-amber-500/10 border border-amber-500/30 px-3 py-2">
          <p className="text-xs font-medium text-amber-700 dark:text-amber-400">
            {t('jobDetail.priceWasNotCalculatedAutomatically')}
          </p>
          <ul className="mt-1 space-y-0.5">
            {unpriced.map((reason, i) => (
              <li key={i} className="text-[11px] text-ink-muted">· {reason}</li>
            ))}
          </ul>
          <p className="text-[11px] text-ink-faint mt-1">
            {t('jobDetail.enterThePriceManuallyOrSet')}
          </p>
        </div>
      )}

      {hasCalc && (
        <div className="bg-bg-sidebar rounded-xl p-3 space-y-1.5">
          <p className="text-xs font-semibold text-ink-muted mb-2">{t('jobDetail.autoCalculation')}</p>
          {/* A work-type price replaces the per-tooth rows rather than adding to
              them — showing both would read as if they were summed. */}
          {typePrice != null && info ? (
            <>
              <div className="flex justify-between text-xs text-ink-muted">
                <span>
                  {info.mode === 'hammas'
                    ? t('jobDetail.tooth', { teeth, unit: info.unit.toFixed(2) })
                    : t('jobDetail.n1PricePerJobJob', { form })}
                  {/* Says WHY the unit price is what it is. Without this the
                      number quietly moves when a sixth tooth is clicked and
                      nobody can explain it to the dentist who was quoted the
                      other one. */}
                  {info.tier && (
                    <span className="ml-1.5 text-[10px] font-medium text-accent bg-accent/10 px-1.5 py-0.5 rounded">
                      {t('jobDetail.volumePriceFrom', { alates: info.tier.alates })}
                    </span>
                  )}
                </span>
                <span className="font-medium text-ink">{typePrice.toFixed(2)} €</span>
              </div>
              {info.hasDiscount && (
                <div className="flex items-center gap-1.5 pt-0.5">
                  <button
                    type="button"
                    onClick={() => onDiscountChange(false)}
                    className={`text-[10px] px-2 py-0.5 rounded font-medium transition-colors ${
                      !useDiscount ? 'bg-accent text-white' : 'bg-ink-faint/20 text-ink-muted hover:text-ink'
                    }`}
                  >
                    {t('jobDetail.fullPrice')}
                  </button>
                  <button
                    type="button"
                    onClick={() => onDiscountChange(true)}
                    className={`text-[10px] px-2 py-0.5 rounded font-medium transition-colors ${
                      useDiscount ? 'bg-accent text-white' : 'bg-ink-faint/20 text-ink-muted hover:text-ink'
                    }`}
                  >
                    {t('jobDetail.discountPrice')}
                  </button>
                </div>
              )}
            </>
          ) : prodPrice > 0 && form.materjal && (
            <>
              {smallCount > 0 && (
                <div className="flex justify-between text-xs text-ink-muted">
                  <span>{smallCount} × {t('jobDetail.smallTooth')}</span>
                  <span className="font-medium text-ink">
                    {(smallCount * materialList(form.materjal).reduce((sum, m) => sum + (settings.materialPrices[m]?.small ?? 0), 0)).toFixed(2)} €
                  </span>
                </div>
              )}
              {largeCount > 0 && (
                <div className="flex justify-between text-xs text-ink-muted">
                  <span>{largeCount} × {t('jobDetail.largeTooth')}</span>
                  <span className="font-medium text-ink">
                    {(largeCount * materialList(form.materjal).reduce((sum, m) => sum + (settings.materialPrices[m]?.large ?? 0), 0)).toFixed(2)} €
                  </span>
                </div>
              )}
            </>
          )}
          {settings.designFee > 0 && (
            <div className="flex items-center justify-between text-xs text-ink-muted">
              <span className="flex items-center gap-1"><Pencil size={10} /> {t('jobDetail.design')}</span>
              <div className="flex items-center gap-2">
                <span className="font-medium text-ink">{settings.designFee.toFixed(2)} €</span>
                <button
                  type="button"
                  onClick={() => set('disain_hind', form.disain_hind != null ? null : settings.designFee)}
                  className={`text-[10px] px-1.5 py-0.5 rounded font-medium transition-colors ${
                    form.disain_hind != null
                      ? 'bg-accent text-white'
                      : 'bg-ink-faint/20 text-ink-muted hover:bg-accent/20 hover:text-accent'
                  }`}
                >
                  {form.disain_hind != null ? t('jobDetail.added') : t('jobDetail.add')}
                </button>
              </div>
            </div>
          )}
          {(prodPrice > 0 || form.disain_hind != null) && (() => {
            const base = prodPrice + (form.disain_hind ?? 0)
            const total = form.kiirtoo ? base * settings.kiirtooKordaja : base
            return (
              <>
                <div className="border-t border-ink-faint/20 pt-1.5 flex items-center justify-between">
                  <span className="text-xs font-semibold text-ink flex items-center gap-1">
                    {t('jobDetail.total')}
                    {form.kiirtoo && (
                      <span className="text-[10px] bg-orange-100 text-orange-700 px-1.5 py-0.5 rounded font-bold">
                        {settings.kiirtooKordaja}×
                      </span>
                    )}
                  </span>
                  <span className="text-sm font-bold text-accent">{total.toFixed(2)} €</span>
                </div>
                <button
                  type="button"
                  onClick={() => set('hind', total)}
                  className="w-full flex items-center justify-center gap-1.5 text-xs text-accent hover:text-accent-dark font-semibold mt-1 py-1 rounded-lg hover:bg-accent/5 transition-colors"
                >
                  <Calculator size={11} />
                  {t('jobDetail.copyToPriceField')}
                </button>
              </>
            )
          })()}
        </div>
      )}

      {/* ── Cost breakdown — what this job costs the lab ── */}
      {(() => {
        // The maths lives in lib/jobCosts so the read view can show the same
        // table without opening the form. Do not inline it back here.
        const costs = jobCosts({
          job: form,
          rates: allRates,
          workTypes: settings.tooTuubid,
          materialCosts: settings.materialCosts,
          materialPrices: settings.materialPrices,
          workers: costWorkers,
          options: settings.tooValikud,
          pay: payLines,
        })
        return (
          <CostBreakdown
            costs={costs}
            editable
            onOverride={(key, value) => {
              const next = { ...(form.kulu_yle ?? {}) }
              // Deleting the key is what "back to the rules" means. Writing 0
              // instead would be a deliberate zero, which is a different claim.
              if (value == null) delete next[key]
              else next[key] = value
              set('kulu_yle', next)
            }}
            extraCostsSlot={
              <>
                {(form.extra_costs ?? []).map((c, i) => (
                  <div key={i} className="flex items-center gap-1 text-xs text-ink-muted">
                    <input type="text" value={c.nimi}
                      onChange={e => {
                        const next = [...(form.extra_costs ?? [])]
                        next[i] = { ...next[i], nimi: e.target.value }
                        set('extra_costs', next)
                      }}
                      placeholder={t('jobDetail.costName')}
                      className="input py-0.5 px-1.5 text-xs flex-1 min-w-0"
                    />
                    <div className="relative w-20">
                      <input type="number" min="0" step="0.01" value={c.summa || ''}
                        onChange={e => {
                          const next = [...(form.extra_costs ?? [])]
                          next[i] = { ...next[i], summa: parseFloat(e.target.value) || 0 }
                          set('extra_costs', next)
                        }}
                        className="input py-0.5 px-1.5 pr-5 text-xs text-right"
                      />
                      <span className="absolute right-1.5 top-1/2 -translate-y-1/2 text-[9px] text-ink-faint pointer-events-none">€</span>
                    </div>
                    <button type="button" onClick={() => set('extra_costs', (form.extra_costs ?? []).filter((_, j) => j !== i))}
                      className="text-red-400 hover:text-red-500 text-xs px-0.5">×</button>
                  </div>
                ))}
                <button type="button" onClick={() => set('extra_costs', [...(form.extra_costs ?? []), { nimi: '', summa: 0 }])}
                  className="text-[10px] text-accent hover:text-accent/80 font-medium">
                  + {t('jobDetail.addCost')}
                </button>
              </>
            }
          />
        )
      })()}

      <div className="grid grid-cols-2 gap-4">
        <div>
          <label className="label">{t('jobDetail.totalPrice')}</label>
          <input
            type="number" step="0.01" min="0"
            value={form.hind ?? ''}
            onChange={e => {
              onHindChange(e.target.value === '' ? null : parseFloat(e.target.value))
            }}
            placeholder="0.00" className="input"
          />
        </div>
        <div>
          <label className="label flex items-center gap-1">
            <Pencil size={10} /> {t('jobDetail.designPrice')}
          </label>
          <input
            type="number" step="0.01" min="0"
            value={form.disain_hind ?? ''}
            onChange={e => set('disain_hind', e.target.value === '' ? null : parseFloat(e.target.value))}
            placeholder="0.00" className="input"
          />
        </div>
      </div>

      <div className="flex flex-col">
        <label className="label">{t('jobDetail.paid')}</label>
        {/* An ACTION when unpaid, a STATE when paid — the same shape as the read
            view, and for a reason that cost a real person real time: this used
            to render a tick-box labelled "Maksmata" in both states. It looked
            like something to tick, but clicking it opens the payment dialog,
            and the label named the situation rather than the thing the button
            does. The administrator could not find where to press. */}
        {form.makstud ? (
          <div className="flex items-center gap-2">
            <span className="flex items-center gap-2 px-3 py-2 rounded-lg border-2 bg-green-50 border-green-400 text-green-700 text-sm font-medium">
              <span className="w-4 h-4 rounded-full bg-green-500 flex items-center justify-center flex-shrink-0">
                <Check size={10} className="text-white" />
              </span>
              {t('jobDetail.paid')}
            </span>
            <button
              type="button"
              onClick={() => { set('makstud', false); set('makse_kuupaev', '') }}
              className="text-[11px] text-ink-faint hover:text-red-500"
            >
              {t('jobDetail.undo')}
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => onRequestMarkPaid?.()}
            className="flex items-center gap-2 px-3 py-2 rounded-lg border-2 border-accent/40 bg-accent/5 text-accent text-sm font-semibold hover:bg-accent/10 transition-colors"
          >
            <Banknote size={14} />
            {paidSoFar > 0 ? t('jobDetail.addPayment') : t('jobDetail.markAsPaid')}
          </button>
        )}
        {/* A job can be unpaid by the flag and still have money against it. */}
        {paidSoFar > 0 && !form.makstud && (
          <p className="text-[11px] text-amber-600 mt-1 leading-relaxed">
            {t('jobDetail.partlyPaidReceived', { paidSoFar: paidSoFar.toFixed(2) })}
          </p>
        )}
      </div>

      {form.makstud && (
        <div>
          <label className="label flex items-center gap-1">
            <Calendar size={11} /> {t('jobDetail.paymentDate')}
          </label>
          <input
            type="date"
            value={form.makse_kuupaev ?? ''}
            onChange={e => set('makse_kuupaev', e.target.value)}
            className="input"
          />
        </div>
      )}
    </div>
  )
}

export function JobDetailPanel({ job, onClose, onSave, onCreateCopy, onDelete, saving, position = 'side', initialDate, highlightRevisionId, highlightNoteId, onOpenPatient }: JobDetailPanelProps) {
  // An update restart waits while a job's form is open (lib/restartGuard).
  useHoldRestart()
  // Opening a job reads it from the database: another computer's note or
  // price is on screen now, not after a restart (2.2.3).
  useFreshJobOnOpen(job?.id)
  // Opened: no longer "new" for me, here and on my other devices (sql/136).
  useMarkJobSeen(job?.id)
  const isBottom = position === 'bottom'
  const isFullscreen = position === 'fullscreen'
  // Both bottom and fullscreen are sheets: they rise from the bottom edge and
  // stop short of the top, so the blurred page underneath stays visible and the
  // panel keeps reading as something layered over your work, not a new screen.
  // They differ only in how far up they go.
  const isSheet = isBottom || isFullscreen
  const { settings } = useSettings()
  const wt = useWorkTypes()
  const refreshStages = useRefreshJobStages()
  const perms = usePermissions()
  const money = perms.can('payments.read')
  // Without Edit jobs the job is read only: no edit, no remake, no copy (the
  // database would refuse the save).
  const canEdit = perms.can('jobs.write')
  // Full price vs the type's discount price. Per job, not a setting: the person
  // filling the form is the one who knows whether this case is discounted.
  const [useDiscount, setUseDiscount] = useState(false)
  // Marking paid always asks HOW — see MarkPaidDialog.
  const [paidDialog, setPaidDialog] = useState(false)
  const markPaid = useMarkJobsPaid()
  const { data: jobPayments = [] } = usePayments()
  // A job billed on an invoice is settled through that invoice, not by a row of
  // its own — without these the dialog opens at the full price of a paid job.
  const { data: allInvoices = [] } = useInvoices()
  const { data: workerRates = [] } = useWorkerRates()
  // Named here as well as inside WorkerSelect, because the per-item designer
  // rows below need the same list and the cost breakdown needs the names.
  const { data: clinicWorkers = [] } = useClinicProfiles()
  const { stages, doneStageKey } = usePipeline()
  const [form, setForm] = useState<JobInput>(EMPTY_FORM)
  const [editingRevId, setEditingRevId] = useState<string | null>(null)
  // Revision overlay on read view: '__new__' = add, revision id = edit, null = hidden
  const [quickRevisionId, setQuickRevisionId] = useState<string | null>(null)
  const [deleteConfirm, setDeleteConfirm] = useState(false)
  // Opening an existing job shows it, it does not offer to change it. A new job
  // has nothing to look at, so it starts in the form.
  const [editing, setEditing] = useState(job == null)
  // A due date set here proposes the steps' dates when they have none yet (sql/190): read while editing.
  const stepPlan = useStepPlan(editing)
  // Which variant the read view is showing: null = the original job, otherwise a
  // revision id. Seeded from the row that was clicked, so opening a "-M1" line
  // from the patient history lands on that revision instead of the original.
  const [activeRevId, setActiveRevId] = useState<string | null>(highlightRevisionId ?? null)
  const [saveError, setSaveError] = useState<string | null>(null)
  // Where this edit started: the job as it stood, the form made from it and the
  // case it opened as. The save sends only what differs from that, and only over
  // that job (2.2.3); somebody else's save in between is kept, never overwritten.
  const editStart = useRef<EditStart | null>(null)
  // The work, as Add Job's case editor edits it (JobCaseEditor): the case the
  // form opened with (`caseStart`; an unchanged case writes nothing) and the one
  // being edited, inside a wizard state (the editor's own shape).
  const caseStart = useRef<{ kase: CaseState; stored: WorkItem[] }>({ kase: EMPTY_CASE, stored: [] })
  const [caseWiz, setCaseWiz] = useState<NewJobState>(() => newJobStateFrom({}))
  // A new number for each edit: the case editor (and its Undo) starts afresh.
  const [editKey, setEditKey] = useState(0)
  const kase: CaseState = caseWiz.case ?? EMPTY_CASE
  /** The wizard state's patch, as the case editor and DesignSplit send it. */
  const patchCase = useCallback((p: Partial<NewJobState>) => setCaseWiz(s => {
    const next = { ...s, ...p }
    // The designer's teeth (DesignSplit, per type key) go onto the items they belong to.
    if (p.designByType && !p.case && s.case) next.case = keepDesignSplit(s.case, p.designByType, s.case)
    return next
  }), [])
  /** A change of the case made beside the editor (a designer per item). */
  const setCase = useCallback((fn: (k: CaseState) => CaseState) => setCaseWiz(s => {
    const before = s.case ?? EMPTY_CASE
    const after = fn(before)
    return after === before ? s : { ...s, case: after }
  }), [])
  /** Open the case editor on this case: it is also where the edit's comparison starts. */
  const openCase = useCallback((k: CaseState, stored: WorkItem[]) => {
    caseStart.current = { kase: k, stored }
    setCaseWiz(newJobStateFrom({ case: k }))
    setEditKey(n => n + 1)
  }, [])
  // The items the job opened with: their work type is chosen (a change of material keeps it).
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const lockedTypes = useMemo(() => caseStart.current.kase.items.map(i => i.id), [editKey])
  // "Duplicate": the form holds a copy that is saved as a NEW job.
  const [copying, setCopying] = useState(false)
  // Somebody else changed the same thing first: shown above the form, nothing written.
  const [conflict, setConflict] = useState<{ conflicts: FieldConflict[]; current: Job; mine: Partial<JobInput> } | null>(null)
  const updateJob = useUpdateJob()
  // A flow job's status is its flow's: no Status buttons (JobFlowNow). null: still reading its steps.
  const hasFlow = useJobHasFlow(job?.id)
  // "Edit flow" from Edit job: each new number opens it on the job page (JobTimeline → JobSteps).
  const [flowEditAsk, setFlowEditAsk] = useState(0)
  const [flowBlocked, setFlowBlocked] = useState(false)
  // A shared framework changed on this job (docs/PLAN-FRAMEWORK.md §8): its steps as stored, the
  // question when its own steps are done, the bars already answered in this edit, and the remake
  // form that "Remake the bar" opens once the change is saved.
  const { data: stageRows = [] } = useJobStages(job?.id)
  const { labels: flowLabels } = useFlowLabels()
  const [doneAsk, setDoneAsk] = useState<DoneBar | null>(null)
  const [oldBarLeft, setOldBarLeft] = useState<string | null>(null)
  const barAnswered = useRef<Set<string>>(new Set())
  const [revisionSeed, setRevisionSeed] = useState<Revision | null>(null)
  // The price each item has in Case details: as the job's client pays it.
  const priceBook = useWizardPriceBook({ orderSource: form.order_source ?? null, customer: form.customer_id ?? null })

  /**
   * Edit the job as it stands now. With an offer ("Make one bar",
   * docs/PLAN-FRAMEWORK.md §10): the bar is proposed in the opened case, over
   * the case as stored (`caseStart`), so the edit shows it as a change and
   * nothing is saved until Save.
   */
  const startEditing = useCallback((offer?: OneBarOffer) => {
    if (!job) return
    const f = formFromJob(job)
    const k = startCaseOf(job, wt.types)
    hindAutoRef.current = job.hind == null
    setForm(f)
    editStart.current = { row: job, form: f, kase: k }
    openCase(k, job.work_items ?? [])
    if (offer) setCase(c => proposeOneBar(c, offer).state)
    setCopying(false)
    setConflict(null)
    setSaveError(null)
    setFlowBlocked(false)
    barAnswered.current = new Set()
    setDoneAsk(null)
    setOldBarLeft(null)
    setEditing(true)
  }, [job, wt.types, openCase, setCase])

  // Auto-price mode: on for new jobs OR existing jobs with no price set
  const hindAutoRef = useRef(false)

  // Populate form when job changes
  useEffect(() => {
    hindAutoRef.current = job ? job.hind == null : true  // auto on if no price exists yet
    if (job) {
      const f = formFromJob(job)
      setForm(f)
      editStart.current = { row: job, form: f, kase: startCaseOf(job, wt.types) }
    } else {
      setForm({
        ...EMPTY_FORM,
        masina: settings.defaultMachine ?? '',
        valmis_aeg: initialDate ?? '',
      })
      openCase(EMPTY_CASE, [])
    }
    setDeleteConfirm(false)
    setEditing(job == null)
    setActiveRevId(highlightRevisionId ?? null)
  // Keyed on the job ID, not the object: adding a note refetches `jobs` and hands
  // us a new object for the same job. Re-running on that would reset the variant
  // selection and, mid-edit, overwrite the form with server values.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [job?.id, highlightRevisionId])

  const set = useCallback(<K extends keyof JobInput>(key: K, val: JobInput[K]) => {
    setForm(f => ({ ...f, [key]: val }))
  }, [])

  // The form with the case's work in it, as it would be saved: what the price,
  // the costs and the capsules read while editing.
  const liveForm = useMemo(() => {
    if (!editing) return form
    const f = formWithCase(form, kase, caseStart.current.kase, caseStart.current.stored, settings.kapslimasinad)
    return f.work_items.length > 0
      ? { ...f, too: f.work_items[0].too, hambad: [...new Set(f.work_items.flatMap(i => teethOf(i)))].join(',') }
      : f
  }, [editing, form, kase, settings.kapslimasinad])
  const workChanged = editing && caseChanged(kase, caseStart.current.kase)

  // Two work items or more and the designer is asked per item instead of once
  // for the job — the two controls are alternatives, never both at once.
  const designerPerItem = kase.items.length > 1

  // What this job is worth, by the same rules the repricer and the web order
  // form use — see shared/pricing/quote.ts. Every work item is priced on its
  // own, so a job holding crowns AND a bridge is the sum of both rather than
  // one type spread across all the teeth.
  const quote = useMemo(() => quoteJob({
    items: jobWorkItems({
      work_items: liveForm.work_items,
      too: liveForm.too,
      hambad: liveForm.hambad,
    }).map((i, _, all) => quoteItemOf(i, all)),
    materjal: liveForm.materjal,
    kiirtoo: liveForm.kiirtoo,
    mudel: liveForm.mudel,
    useDiscount,
  }, priceBookOf(settings)),
  [liveForm.work_items, liveForm.too, liveForm.hambad, liveForm.materjal, liveForm.kiirtoo, liveForm.mudel, useDiscount, settings])

  // Live auto-price (a new job, or a job with no price yet once its work is
  // changed: opening and saving a job unchanged writes nothing). Leaves the
  // field ALONE when any part of the job cannot be priced: this used to write
  // `teeth * hambaHind` even when that rate was 0, stamping a free job onto
  // the record. A gap is not a price.
  useEffect(() => {
    if (!hindAutoRef.current) return
    if (job && !copying && !workChanged) return
    if (quote.unpriced.length > 0) return
    if (quote.production === 0) return
    set('hind', quote.production)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [quote.production, quote.unpriced.length, workChanged])

  /** Edit job's "Edit flow": the job page's own, when nothing here is left unsaved. */
  const openEditFlow = useCallback(() => {
    if (!job) return
    const start = editStart.current ?? { row: job, form: formFromJob(job), kase: startCaseOf(job, wt.types) }
    const pending = jobEditChanges({ start, form, kase, doneStageKey, today: new Date().toISOString().slice(0, 10), capsuleMachines: settings.kapslimasinad })
    if (Object.keys(pending).length > 0) { setFlowBlocked(true); return }
    setFlowBlocked(false)
    setEditing(false)
    setFlowEditAsk(n => n + 1)
  }, [job, wt.types, form, kase, doneStageKey, settings.kapslimasinad])

  // The revision currently being viewed, if any — drives both the timeline and
  // the read view so they never disagree about what is on screen.
  const activeRev = job && activeRevId
    ? (job.revisions ?? []).find(r => r.id === activeRevId) ?? null
    : null

  const hambad = liveForm.hambad ?? ''

  // Capsules. Computed ONCE, here, because three places need the same answer —
  // the field, the save guard and the price hint — and a rule with three
  // implementations is a rule that will disagree with itself.
  //
  // The teeth are read the way jobCosts reads them: from the work items when
  // there are any, falling back to the flat column. The flat one is only synced
  // on save, so reading it alone made this wrong on every split job.
  const kapsel = (() => {
    // The MACHINE decides. A capsule belongs to a printer, and the same resin
    // is a cartridge on a Midas and a bottle on a Pro2 — so keying this off the
    // material asked for a capsule count on every machine in the lab, and
    // refused to save a finished job until it got one.
    if (!usesCapsules(liveForm.masina, settings.kapslimasinad)) return null
    const mat = liveForm.work_items.find(i => i.materjal)?.materjal ?? (liveForm.materjal ?? '')
    if (!mat) return null
    const teeth = liveForm.work_items.length > 0
      ? liveForm.work_items.map(i => i.hambad).filter(Boolean).join(',')
      : hambad
    const arg = { materjal: mat, hambad: teeth, masina: liveForm.masina }
    const hambaPohine = jobMaterialDetail(
      { ...arg, materjali_yhikud: null }, settings.materialCosts, settings.materialPrices,
    )
    if (!hambaPohine || hambaPohine.tykihind <= 0) return null
    const sisestatud = jobMaterialDetail(
      { ...arg, materjali_yhikud: liveForm.materjali_yhikud }, settings.materialCosts, settings.materialPrices,
    )
    return {
      tykihind: hambaPohine.tykihind,
      /** What the material costs if no count is given — the per-tooth sum. */
      hammasteJargi: hambaPohine.summa,
      /** What it costs with the count that is currently typed, if any. */
      summa: sisestatud?.summa ?? hambaPohine.summa,
    }
  })()

  // Asked for at the done stage, and only when a MACHINE is set. A capsule
  // belongs to a printer: a job that never went near one was not printed from a
  // capsule, and blocking it would be asking for a number that does not exist.
  // Before "Valmis" the plate may not exist yet either, and this is the last
  // moment before the figure lands in the month's costs.
  const kapselPuudu = !!kapsel
    && form.status === doneStageKey && liveForm.materjali_yhikud == null
  const smallCount = countSmallTeeth(hambad)
  const largeCount = countLargeTeeth(hambad)
  const typePriceInfo = workTypePriceFor(liveForm.too, settings.tooTuubid, toothCountOf(hambad), useDiscount)
  const prodPrice = typePriceInfo?.amount ?? (liveForm.materjal
    ? calcProduction(hambad, liveForm.materjal, settings.materialPrices)
    : 0)
  const hasCalc = prodPrice > 0 || settings.designFee > 0

  /** "Make one bar" on the job page (§10): items of the stored job carrying the framework option. */
  const pageOneBars = useMemo(() => (job && canEdit
    ? oneBarOffers(startCaseOf(job, wt.types), wt.types, settings.tooValikud)
    : []), [job, canEdit, wt.types, settings.tooValikud])

  /** The job's nodes as stored: a bar's own steps done or not (§8.2). */
  const storedNodes = useMemo(() => {
    if (!job) return []
    const order = (job.work_items ?? []).map(i => i.id)
    return jobNodes(stageRows, order, job.status, isFlowJob(flowRowsOf(stageRows)))
  }, [stageRows, job])

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    // A bar whose own steps are done, changed here: asked first (§8.2).
    if (job && !copying && !kapselPuudu) {
      const ask = doneBarAsk(caseStart.current.kase, kase, storedNodes, barAnswered.current)
      if (ask) { setDoneAsk(ask); return }
    }
    await saveEdit()
  }

  /** The answer to "The bar's Milling is already done" (§8.2). */
  async function answerDoneBar(a: DoneBarAnswer) {
    const ask = doneAsk
    setDoneAsk(null)
    if (!ask || a === 'cancel') return
    barAnswered.current.add(ask.change.barId)
    if (a === 'newBar') {
      // The change becomes a new bar; the old one, on no item now: "Remove it too?"
      const r = newBarInstead(caseStart.current.kase, kase, ask.change.barId)
      if (r.newId) { setCase(() => r.state); setOldBarLeft(ask.change.barId) }
      return
    }
    // Remake: the change saved, then the remake form on the bar as it is now (the existing revisions flow).
    const bar = ask.change.after
    const seed: Revision | null = a === 'remake' && bar ? {
      id: crypto.randomUUID(), ts: new Date().toISOString(), note: t('framework.remakeNote', { bar: barLabel(bar) }),
      status: stages[0]?.key ?? 'disain', work_items: [{ ...bar } as WorkItem],
    } : null
    const ok = await saveEdit()
    if (ok && seed) { setRevisionSeed(seed); setQuickRevisionId('__new__') }
  }

  async function saveEdit(): Promise<boolean> {
    setSaveError(null)
    // A capsule count is asked for at the DONE stage and not before. Earlier the
    // plate does not exist yet, so the only number anybody could type would be
    // the one we computed — a guess wearing a technician's name. At "Valmis" the
    // plate has been seen, and this is the last moment before the figure enters
    // the month's costs, where correcting it means correcting a paid period.
    if (kapselPuudu) {
      setSaveError(t('jobDetail.enterTheNumberOfCapsulesIs', { masina: liveForm.masina }))
      return false
    }
    const today = new Date().toISOString().slice(0, 10)
    // Edit job's form and case → what is written (jobEdit.ts): the case's work
    // in the columns only where the case changed.
    const start = job ? editStart.current ?? { row: job, form: formFromJob(job), kase: startCaseOf(job, wt.types) } : null
    const changesNow = () => jobEditChanges({ start: start!, form, kase, doneStageKey, today, capsuleMachines: settings.kapslimasinad })
    try {
      if (!job) {
        await onSave(newJobInput({ form, kase, start: caseStart.current.kase, stored: [], doneStageKey, today, job: null }))
        return true
      }
      if (copying) {
        if (!onCreateCopy) return false
        await onCreateCopy(newJobInput({ form, kase, start: caseStart.current.kase, stored: caseStart.current.stored, doneStageKey, today, job }))
        setCopying(false)
        setEditing(false)
        return true
      }
      // Only what this person changed, over the job as it stood when they
      // pressed Edit (2.2.3). A stage, a doer or a price somebody else set in
      // the meantime is not sent back with the old value. Nothing changed:
      // nothing is written.
      const changes = changesNow()
      if (Object.keys(changes).length > 0) {
        await updateJob.mutateAsync({ id: job.id, base: start!.row, ...changes } as Partial<Job> & { id: string; base: Job })
        // The due date set: the steps with no date yet get the proposal (sql/190); steps
        // that have dates follow the new due date in the database. Never stops the save.
        const due = (changes as Partial<Job>).valmis_aeg
        if (due) {
          void proposeStepDuesAfterDueSet({ id: job.id, status: (changes as Partial<Job>).status ?? job.status, valmis_aeg: due },
            kase.items.length ? kase.items : caseOfJob(job, wt.types).items, stepPlan)
            .then(made => { if (made) refreshStages(job.id) })
        }
      }
      editStart.current = null
      setConflict(null)
      setEditing(false)
      return true
    } catch (err: unknown) {
      if (isConflict(err) && err.current && job && !copying) {
        setConflict({
          conflicts: err.conflicts,
          current: err.current as unknown as Job,
          mine: changesNow(),
        })
        return false
      }
      setSaveError(describeError(err) || t('jobDetail.savingFailed'))
      return false
    }
  }

  /**
   * "Reload": the job as it is stored now, with this person's own changes
   * kept wherever nobody else touched the same field. The fields both
   * changed show the other person's value; saving again saves what is shown.
   * The work is the case: kept where nobody else changed it (rebaseCase),
   * else the job's as stored now.
   */
  function reloadAfterConflict(): void {
    if (!conflict) return
    const latest = formFromJob(conflict.current)
    const latestKase = startCaseOf(conflict.current, wt.types)
    const theirs = new Set(conflict.conflicts.map(c => c.field))
    const next = { ...latest } as Record<string, unknown>
    const caseColumn = (k: string) => (CASE_COLUMNS as readonly string[]).includes(k)
    for (const k of Object.keys(conflict.mine)) {
      if (!theirs.has(k) && k in form && !caseColumn(k)) next[k] = (form as unknown as Record<string, unknown>)[k]
    }
    const caseClash = [...theirs].some(caseColumn)
    const mine = caseClash ? latestKase : rebaseCase(kase, caseStart.current.kase, latestKase)
    setForm(next as unknown as JobInput)
    editStart.current = { row: conflict.current, form: latest, kase: latestKase }
    openCase(latestKase, conflict.current.work_items ?? [])
    if (!jsonEqual(mine, latestKase)) setCaseWiz(newJobStateFrom({ case: mine }))
    setConflict(null)
    setSaveError(null)
  }

  async function handleDelete(opts: { reason: string | null; confirm: string | null }) {
    if (!job || !onDelete) return
    await onDelete(job.id, opts)
    onClose()
  }

  return (
    <Layer>
      <AnimatePresence>
        <motion.div
          key="overlay"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 bg-black/20 z-modal backdrop-blur-sm"
          onClick={onClose}
        />
        <motion.aside
          key="panel"
          initial={isSheet ? { y: '100%' } : { x: '100%' }}
          animate={isSheet ? { y: 0 } : { x: 0 }}
          exit={isSheet ? { y: '100%' } : { x: '100%' }}
          transition={{ type: 'spring', damping: 28, stiffness: 300 }}
          className={
            // Edit job is Add Job's page (2026-12-02): the whole window, as the wizard has it,
            // whichever way the job page itself is shown.
            editing
              ? 'fixed left-0 right-0 bottom-0 top-0 md:top-3 bg-bg-card shadow-panel z-modal flex flex-col overflow-hidden md:rounded-t-2xl border-t border-ink-faint/15'
              // The job page itself (the 2026 look, 03): the page's colour, its cards white on it.
              : `${isFullscreen
              ? 'fixed left-0 right-0 bottom-0 top-8 shadow-panel z-modal flex flex-col overflow-hidden rounded-t-2xl border-t border-ink-faint/15'
              : isBottom
                ? 'fixed left-0 right-0 bottom-0 h-panel shadow-panel z-modal flex flex-col overflow-hidden rounded-t-2xl border-t border-ink-faint/15'
                : 'fixed right-0 top-0 bottom-0 w-[680px] shadow-panel z-modal flex flex-col overflow-hidden'} ${job ? 'theme-page bg-bg' : 'bg-bg-card'}`
          }
          onClick={e => e.stopPropagation()}
        >
          {/* Work-type colour strip — sheets only, where there is a top edge to
              crown. Colour comes from Seaded → Valikud, same source as the
              calendar and the legend. */}
          {isSheet && (
            <div
              className="h-1.5 flex-shrink-0 rounded-t-2xl"
              style={{ backgroundColor: wt.hex(job?.too ?? form.too) }}
            />
          )}

          {/* The job page's header (the 2026 look, 03): back, the work in large type with its
              status, who · code · teeth · shade · date under it; on the right Add revision, Edit
              and Delete. The same actions as before, in the page's colours. */}
          {job && !editing ? (
            <div className="flex flex-wrap items-start gap-x-4 gap-y-3 px-7 pt-5 pb-1 flex-shrink-0" data-job-header>
              <button type="button" onClick={onClose} aria-label={t('jobPage.back')} title={t('jobPage.back')}
                className="btn-on-page h-10 w-10 flex-shrink-0 justify-center rounded-xl p-0">
                <ChevronLeft size={18} aria-hidden="true" />
              </button>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 min-w-0">
                  <h2 className="text-[28px] font-extrabold leading-tight tracking-tight text-page-ink break-words">
                    {job.too || t('jobDetail.job')}
                    {activeRev && (
                      <span className="font-semibold text-page-muted">
                        {' '}· {t('jobDetail.revision2')} {(job.revisions ?? []).findIndex(r => r.id === activeRev.id) + 1}
                      </span>
                    )}
                  </h2>
                  <StatusPill status={activeRev?.status ?? job.status} />
                </div>
                {/* Identity line: who, the code, how many teeth, the shade, when. */}
                <p className="mt-1 flex flex-wrap items-center gap-x-1.5 text-sm text-page-muted min-w-0">
                  {(() => {
                    const teethStr = (activeRev ? activeRev.hambad : job.hambad) ?? ''
                    const n = teethStr.split(',').filter(x => x.trim()).length
                    const shade = activeRev ? null : job.varv
                    const date = activeRev
                      ? (activeRev.ts ?? '').slice(0, 10).split('-').reverse().join('.')
                      : (job.kuupaev ? job.kuupaev.split('-').reverse().join('.') : '')
                    const parts: React.ReactNode[] = [
                      job.patsient ? <span key="p" className="truncate">{job.patsient}</span> : null,
                      job.job_code ? <span key="c" className="font-mono text-[13px]">{job.job_code}</span> : null,
                      !activeRev && job.print_id ? <span key="i">{job.print_id}</span> : null,
                      n > 0 ? <span key="n" className="whitespace-nowrap">{t('jobDetail.toothTeeth', { n })}</span> : null,
                      shade ? <span key="s">{shade}</span> : null,
                      date ? <span key="d" className="whitespace-nowrap">{date}</span> : null,
                    ].filter(Boolean)
                    return parts.flatMap((x, i) => (i ? [<span key={`dot${i}`} aria-hidden="true">·</span>, x] : [x]))
                  })()}
                </p>
                {!canEdit && (
                  <p className="mt-1 text-[11px] text-page-muted">{t('jobDetail.readOnly', { perm: t('usePermissions.editJobs') })}</p>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {canEdit && (
                  <button type="button" onClick={() => setQuickRevisionId('__new__')} className="btn-on-page h-10 rounded-xl px-4">
                    <RotateCw size={15} aria-hidden="true" />
                    {t('jobDetail.addRevision')}
                  </button>
                )}
                {canEdit && (
                  <button type="button" onClick={() => {
                    if (activeRev) setQuickRevisionId(activeRev.id)
                    else startEditing()
                  }} className="btn-on-page h-10 rounded-xl px-4">
                    <Pencil size={15} aria-hidden="true" />
                    {activeRev ? t('jobDetail.editRevision') : t('jobDetail.edit2')}
                  </button>
                )}
                {onDelete && (
                  <>
                    <button type="button" onClick={() => setDeleteConfirm(true)} aria-label={t('jobDelete.delete')} title={t('jobDelete.delete')}
                      className="btn-on-page h-10 w-10 justify-center rounded-xl p-0">
                      <Trash2 size={15} aria-hidden="true" />
                    </button>
                    {deleteConfirm && <JobDeleteDialog jobId={job.id} jobCode={job.job_code} onConfirm={handleDelete} onClose={() => setDeleteConfirm(false)} />}
                  </>
                )}
              </div>
            </div>
          ) : (
          // A new job, or Edit job: the white sheet's header (the job page's own is above).
          <div className="flex items-center justify-between px-6 py-4 border-b border-ink-faint/20 flex-shrink-0 bg-bg-card">
            <div className="min-w-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <h2 className="text-base font-semibold text-ink truncate">
                  {!job ? t('jobDetail.newJob') : t('jobDetail.editJob')}
                </h2>
                {job && <StatusPill status={activeRev?.status ?? job.status} />}
              </div>
            </div>
            <div className="flex items-center gap-2">
              {job && onDelete && (
                <>
                  <button
                    type="button"
                    onClick={() => setDeleteConfirm(true)}
                    aria-label={t('jobDelete.delete')}
                    className="btn-ghost text-red-400 hover:text-red-600 hover:bg-red-50 p-2"
                  >
                    <Trash2 size={15} />
                  </button>
                  {/* What the job is tied to decides what deleting asks (sql/146). */}
                  {deleteConfirm && <JobDeleteDialog jobId={job.id} jobCode={job.job_code} onConfirm={handleDelete} onClose={() => setDeleteConfirm(false)} />}
                </>
              )}
              {/* Save/Cancel in header when editing */}
              {editing && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      if (!job) { onClose(); return }
                      setEditing(false); setCopying(false); setConflict(null); setSaveError(null)
                    }}
                    className="btn-ghost text-sm"
                  >
                    {t('jobDetail.cancel2')}
                  </button>
                  <button
                    type="submit"
                    form="job-form"
                    disabled={saving || updateJob.isPending || !form.patsient}
                    className="btn-primary disabled:opacity-50"
                  >
                    {saving || updateJob.isPending ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
                    {job ? t('jobDetail.save') : t('jobDetail.createJob')}
                  </button>
                </>
              )}
              <button type="button" onClick={onClose} className="btn-ghost p-2">
                <X size={15} />
              </button>
            </div>
          </div>
          )}

          {/* Read-only view of an existing job — the form is one click away */}
          {job && !editing ? (
            <>
              {/* One scroll for the whole page (Kevin, 2026-11-30): the flow at the top,
                  at its full height, scrolls away with the rest; nothing is pinned, nothing overlaps. */}
              <div className="theme-page job-page flex-1 overflow-y-auto">
                <JobTimeline
                  job={job}
                  openEditFlow={flowEditAsk}
                  status={activeRev?.status ?? job.status}
                  isRevision={!!activeRev}
                  finishedAt={activeRev ? (activeRev.deadline ?? null) : undefined}
                />
                {/* The chosen options and who makes each (sql/130). */}
                {!activeRev && <OptionDoers job={job} className="card mx-7 mt-3 px-5 py-3" />}
                {/* Items carrying the framework option: "Make one bar" opens Edit job with the bar proposed (docs/PLAN-FRAMEWORK.md §10). */}
                {!activeRev && pageOneBars.length > 0 && (
                  <MakeOneBarOffer kase={startCaseOf(job, wt.types)} offers={pageOneBars} where="page" onMake={o => startEditing(o)} className="mx-7 mt-3" />
                )}
                {/* At the last stage and still at the lab: send it (and tell the client, if it is an order). */}
                {!activeRev && <div className="mx-7 mt-3 flex justify-end empty:hidden"><MarkSentButton job={job} /></div>}
                {/* Sent: Received, or a delivery problem until it is resolved (sql/145). */}
                {!activeRev && <div className="mx-7 mt-3 empty:hidden"><JobDelivery job={job} /></div>}
                {/* A job from a Network order: its conversation, files and reviews go on here (sql/143). */}
                {!activeRev && <div className="mx-7 mt-3 empty:hidden"><JobOrderThread jobId={job.id} /></div>}
                {/* Fitted / Needs adjustment and ratings (sql/144, module ratings). */}
                {!activeRev && <div className="mx-7 mt-3 empty:hidden"><JobFeedback job={job} /></div>}
                <JobReadView
                  job={job}
                  isBottom={isBottom}
                  activeRevisionId={activeRevId}
                  onSelectVariant={setActiveRevId}
                  highlightNoteId={highlightNoteId}
                  onOpenPatient={onOpenPatient}
                  onMarkPaid={() => setPaidDialog(true)}
                  onDuplicate={!canEdit || !onCreateCopy ? undefined : () => {
                    // A copy for a NEW job. Before 2.2.3 the form was saved over
                    // the original: its stage went back to the first one, its
                    // revisions and its payment were wiped.
                    const { id: _id, created_at: _c, updated_at: _u, markused: _m, job_code: _jc, pay_stages: _ps, ...rest } =
                      job as Job & { job_code?: unknown; pay_stages?: unknown }
                    const copy = formFromJob(job)
                    // The columns the form does not show (who ordered it, the template) come along as they are.
                    const more = Object.fromEntries(Object.entries(rest).filter(([k]) => !(k in copy)))
                    setForm({
                      ...copy,
                      ...(more as Partial<JobInput>),
                      revisions: [],
                      makstud: false,
                      makse_kuupaev: null,
                      valmis_kuupaev: null,
                      delivery_status: 'labor',
                      delivered_at: null,
                      status: stages[0]?.key ?? 'disain',
                      kuupaev: new Date().toISOString().split('T')[0],
                    })
                    editStart.current = null
                    // The copy's work is the job's, in the case editor (unchanged items are copied as stored).
                    openCase(startCaseOf(job, wt.types), job.work_items ?? [])
                    setConflict(null)
                    setCopying(true)
                    setEditing(true)
                  }}
                />
              </div>
            </>
          ) : (
          /* The form: Add Job's page (Kevin, 2026-12-02). The job's own fields,
             Add Job's case editor for the work, then the money and the revisions. */
          <form id="job-form" onSubmit={handleSubmit} className="theme-page wizard-page flex-1 overflow-y-auto" data-job-edit="">
            {conflict && (
              <ConflictBanner
                className="mx-6 mt-4"
                items={[...new Set(conflict.conflicts.map(c => jobFieldLabel(c.field)))]}
                onReload={reloadAfterConflict}
              />
            )}
            <div className="px-4 md:px-8 py-6 flex flex-col gap-5">
              <div className="grid gap-5 xl:grid-cols-2 items-start">

                {/* ── The job: its status, dates, patient and who ordered it ── */}
                <SectionCard title={t('jobEdit.jobTitle')} subtitle={t('jobEdit.jobSub')}>
                  {/* Status: a flow job's is its flow's (read only, Edit flow on the job page);
                      any other job keeps its buttons. Nothing while the steps are being read. */}
                  {job && !copying && hasFlow === true ? (
                    <JobFlowNow
                      job={job}
                      onEditFlow={openEditFlow}
                      editFlowBlocked={flowBlocked}
                      addedItems={addedItems(kase, caseStart.current.kase).length}
                      barChanged={barChanges(caseStart.current.kase, kase).some(c => c.kind === 'changed')}
                    />
                  ) : (!job || copying || hasFlow === false) ? (
                    <div>
                      <label className="label">{t('jobDetail.status')}</label>
                      <div className="flex flex-wrap gap-1.5">
                        {stages.map(s => (
                          <button
                            key={s.key}
                            type="button"
                            onClick={() => setForm(f => ({
                              ...f,
                              status: s.key as StageKey,
                              // Fill the completion date the moment the job lands on
                              // the done stage, so it is visible and correctable here
                              // rather than being stamped invisibly on save. Never
                              // cleared on the way back out — a date that was true
                              // once does not stop being true because someone
                              // reopened the job.
                              valmis_kuupaev: s.key === doneStageKey && !f.valmis_kuupaev
                                ? new Date().toISOString().slice(0, 10)
                                : f.valmis_kuupaev,
                            }))}
                            // Selected state comes from the stage's hex, so a recoloured
                            // stage reads the same here as on the board and in the pills.
                            style={form.status === s.key ? stageChipStyle(s.hex) : undefined}
                            className={`px-3 py-1.5 rounded-lg text-sm font-medium border-2 transition-all duration-100 ${
                              form.status === s.key
                                ? 'border-current'
                                : 'bg-bg-sidebar text-ink-muted border-transparent hover:border-ink-faint/40'
                            }`}
                          >
                            {s.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  ) : null}

                  {/* Kiirtöö + Mudel toggles */}
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => set('kiirtoo', !form.kiirtoo)}
                      className={`flex items-center gap-2 px-4 py-2 rounded-lg border-2 text-sm font-semibold transition-all duration-150 ${
                        form.kiirtoo
                          ? 'bg-orange-50 border-orange-400 text-orange-700'
                          : 'bg-bg-sidebar border-ink-faint/30 text-ink-muted hover:border-ink-faint/60'
                      }`}
                    >
                      <Zap size={14} className={form.kiirtoo ? 'text-orange-500 fill-orange-400' : ''} />
                      {/* The multiplier is configurable (Seaded → Hinnad). A fixed
                          "2×" here contradicted the price the same panel shows. */}
                      {form.kiirtoo ? t('jobDetail.rushPrice', { kiirtooKordaja: settings.kiirtooKordaja }) : t('jobDetail.rush')}
                    </button>
                    <button
                      type="button"
                      onClick={() => set('mudel', !form.mudel)}
                      className={`flex items-center gap-2 px-4 py-2 rounded-lg border-2 text-sm font-semibold transition-all duration-150 ${
                        form.mudel
                          ? 'bg-amber-50 border-amber-400 text-amber-700'
                          : 'bg-bg-sidebar border-ink-faint/30 text-ink-muted hover:border-ink-faint/60'
                      }`}
                    >
                      <Cpu size={14} className={form.mudel ? 'text-amber-500' : ''} />
                      {form.mudel ? `${t('jobDetail.model')}${settings.mudeliHind > 0 ? ` — ${settings.mudeliHind}€` : ''}` : t('jobDetail.model')}
                    </button>
                  </div>

                  {/* Mudel ID — right under the toggle that creates it: the model is a
                      separate print with its own job number, and it only exists while Mudel is on. */}
                  {form.mudel && (
                    <div>
                      <label className="label">{t('jobDetail.modelID')}</label>
                      <input
                        type="text"
                        value={form.mudel_id ?? ''}
                        onChange={e => set('mudel_id', e.target.value)}
                        placeholder={t('jobDetail.modelJobNo')}
                        className="input font-mono"
                      />
                    </div>
                  )}

                  {/* Kuupäev + Tähtaeg + Kellaaeg */}
                  <div className="grid grid-cols-[1fr_1fr_auto] gap-2">
                    <div>
                      <label className="label">{t('jobDetail.date')}</label>
                      <input
                        type="date"
                        value={form.kuupaev}
                        onChange={e => set('kuupaev', e.target.value)}
                        required
                        className="input"
                      />
                    </div>
                    <div>
                      <label className="label">{t('jobDetail.dueDate')}</label>
                      <input
                        type="date"
                        value={(form.valmis_aeg ?? '').split('T')[0] || ''}
                        onChange={e => {
                          const time = (form.valmis_aeg ?? '').split('T')[1] || '12:00'
                          set('valmis_aeg', e.target.value ? `${e.target.value}T${time}` : '')
                        }}
                        className="input"
                      />
                    </div>
                    <div>
                      <label className="label">{t('jobDetail.time')}</label>
                      {/* A native time input can only produce a complete HH:MM or
                          nothing: a half-typed "…T1" in valmis_aeg broke every
                          view that formatted the job. */}
                      <TimeInput
                        value={(form.valmis_aeg ?? '').split('T')[1]?.slice(0, 5) || ''}
                        onChange={e => {
                          const date = (form.valmis_aeg ?? '').split('T')[0]
                          if (!date) return
                          set('valmis_aeg', `${date}T${e.target.value || '12:00'}`)
                        }}
                        className="input w-[110px]"
                      />
                    </div>
                  </div>

                  {/* Patsient */}
                  <PatientPicker
                    name={form.patsient}
                    patientId={form.patient_id}
                    onChange={(nimi, pid) => setForm(f => ({ ...f, patsient: nimi, patient_id: pid }))}
                    required
                  />

                  {/* Who ordered it. The customer is the paying party — the patient
                      is who the work is for. A lab bills the practice, not the
                      person in the chair, so these are two different questions. */}
                  <div className="grid grid-cols-2 gap-3">
                    <CustomerSelect
                      value={form.customer_id}
                      onChange={id => set('customer_id', id)}
                    />
                    <div>
                      <label className="label">{t('jobDetail.clientReference')}</label>
                      <input
                        value={form.customer_ref ?? ''}
                        onChange={e => set('customer_ref', e.target.value || null)}
                        placeholder={t('jobDetail.eGA2291')}
                        className="input"
                      />
                      <p className="text-[10px] text-ink-faint mt-1">
                        {t('jobDetail.theClinicSOwnCaseNumber')}
                      </p>
                    </div>
                  </div>

                  {/* Everything that only exists once the bench is finished: the
                      completion date payroll pays on, and where the work physically is. */}
                  {form.status === doneStageKey && (
                    <div className="rounded-xl border border-ink-faint/25 bg-bg-sidebar/40 p-3 space-y-3">
                      <p className="text-xs font-semibold text-ink-soft">{t('jobDetail.done')}</p>
                      <div>
                        <label className="label">{t('jobDetail.completionDate')}</label>
                        <input
                          type="date"
                          value={form.valmis_kuupaev ?? ''}
                          onChange={e => set('valmis_kuupaev', e.target.value || null)}
                          className="input w-auto"
                        />
                        <p className="text-[10px] text-ink-faint mt-1">
                          {t('jobDetail.whenTheJobWasActuallyFinished')}
                        </p>
                      </div>
                      <div>
                        <label className="label">{t('jobDetail.delivery')}</label>
                        <div className="flex items-center gap-1 bg-bg-sidebar rounded-lg p-0.5 w-fit">
                          {(['labor', 'teel', 'yle_antud'] as const).map(d => (
                            <button
                              key={d}
                              type="button"
                              onClick={() => setForm(f => ({
                                ...f,
                                delivery_status: d,
                                // Stamped when it leaves, cleared if that is undone —
                                // a handover date on work still at the lab is a lie.
                                delivered_at: d === 'yle_antud'
                                  ? (f.delivered_at ?? new Date().toISOString())
                                  : null,
                              }))}
                              className={`text-xs font-medium px-3 py-1 rounded-md transition-colors ${
                                form.delivery_status === d ? 'chip-active' : 'text-ink-muted hover:text-ink'
                              }`}
                            >
                              {DELIVERY_LABEL[d]}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                  )}
                </SectionCard>

                {/* ── Who makes it, and the job's own references ── */}
                <SectionCard title={t('jobEdit.whoTitle')} subtitle={t('jobEdit.whoSub')}>
                  {/* Teostaja + Disainija — what worker pay is calculated from.
                      Disainija is ONE field or one PER WORK ITEM, never both. */}
                  <div className="grid grid-cols-2 gap-4">
                    <WorkerSelect
                      label={t('jobDetail.doneBy')}
                      value={form.assigned_to}
                      onChange={v => set('assigned_to', v)}
                    />
                    {!designerPerItem && (
                      <WorkerSelect
                        label={t('jobDetail.designer2')}
                        value={form.designed_by}
                        onChange={v => {
                          set('designed_by', v)
                          // One field governs, so no item may quietly override it.
                          setCase(k => k.items.some(i => i.designed_by !== undefined)
                            ? { ...k, items: k.items.map(({ designed_by: _drop, ...i }) => i) }
                            : k)
                        }}
                      />
                    )}
                  </div>

                  {/* Disainija, tööosa kaupa: each row carries the answer for its own item. */}
                  {designerPerItem && (
                    <div>
                      <label className="label flex items-center gap-1.5">
                        <UserRound size={11} /> {t('jobDetail.designer2')}
                        <span className="text-ink-faint font-normal ml-1">— {t('jobDetail.perWorkItem')}</span>
                      </label>
                      <div className="space-y-1.5">
                        {kase.items.map((item, idx) => (
                          <div key={item.id} className="flex items-center gap-2">
                            <span className="flex items-center gap-1.5 text-xs font-medium w-[150px] flex-shrink-0 min-w-0">
                              <span className="w-2.5 h-2.5 rounded-full flex-shrink-0" style={{ backgroundColor: ITEM_COLORS[idx % ITEM_COLORS.length] }} />
                              <span className="text-ink break-words">
                                {restorationLabel(item.restoration ?? 'other')} {teethLabel(teethOf(item))}
                              </span>
                            </span>
                            <select
                              // The EFFECTIVE designer, so a row never shows "—"
                              // for an item that is in fact inheriting a name.
                              value={workItemDesigner(item as WorkItem, form.designed_by) ?? ''}
                              onChange={e => {
                                // Always explicit — null for nobody.
                                const v = e.target.value || null
                                setCase(k => updateItem(k, item.id, { designed_by: v }))
                              }}
                              className="input text-xs flex-1 min-w-0"
                            >
                              <option value="">—</option>
                              {clinicWorkers.map(w => (
                                <option key={w.id} value={w.id}>{w.full_name || t('jobDetail.unnamed')}</option>
                              ))}
                            </select>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Which teeth the designer did, when not all of them (Add Job's step 3). */}
                  <DesignSplit
                    state={{ ...caseWiz, designer: form.designed_by }}
                    patch={patchCase}
                    toothTypes={jobRules(caseWiz.jobTypes, wt.types).toothTypes}
                  />

                  {/* Capsules used. Not a correction to a computed number — it IS the number. */}
                  {kapsel && (
                    <div>
                      <label className="label flex items-center gap-1.5">
                        <Cpu size={11} /> {t('jobDetail.capsules')}
                        {kapselPuudu && <span className="text-amber-600" title={t('jobDetail.requiredOnAFinishedJob')}>*</span>}
                      </label>
                      <div className="flex items-center gap-2">
                        <input
                          type="number" min={0} step={1}
                          value={form.materjali_yhikud ?? ''}
                          onChange={e => set(
                            'materjali_yhikud',
                            e.target.value === '' ? null : Math.max(0, parseInt(e.target.value, 10) || 0),
                          )}
                          placeholder="—"
                          className={`input w-24 ${kapselPuudu ? 'border-amber-400 bg-amber-50' : ''}`}
                        />
                        <span className="text-xs text-ink-muted tabular-nums">
                          × {kapsel.tykihind.toFixed(2)} € ={' '}
                          <strong className="text-ink">{kapsel.summa.toFixed(2)} €</strong>
                        </span>
                        {form.materjali_yhikud != null && (
                          <button
                            type="button"
                            onClick={() => set('materjali_yhikud', null)}
                            className="text-[11px] text-ink-faint hover:text-ink"
                          >
                            {t('jobDetail.clear2')}
                          </button>
                        )}
                      </div>
                      <p className={`text-[10px] mt-1 ${kapselPuudu ? 'text-amber-700' : 'text-ink-faint'}`}>
                        {kapselPuudu
                          ? t('jobDetail.theCapsuleCountIsRequiredOn')
                          : t('jobDetail.leftEmptyItIsCountedBy', { hammasteJargi: kapsel.hammasteJargi.toFixed(2) })}
                      </p>
                    </div>
                  )}

                  {/* Print ID + Disain ID */}
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="label">{t('common.printId')}</label>
                      <input
                        type="text"
                        value={form.print_id ?? ''}
                        onChange={e => set('print_id', e.target.value)}
                        placeholder={t('jobDetail.sprintRayJobNo')}
                        className="input"
                      />
                    </div>
                    <div>
                      <label className="label">{t('jobDetail.designID')}</label>
                      <input
                        type="text"
                        value={form.disain_id ?? ''}
                        onChange={e => set('disain_id', e.target.value)}
                        placeholder={t('jobDetail.designReference')}
                        className="input"
                      />
                    </div>
                  </div>

                  {/* Kirjeldus */}
                  <div>
                    <label className="label">{t('jobDetail.description')}</label>
                    <textarea
                      value={form.kirjeldus ?? ''}
                      onChange={e => set('kirjeldus', e.target.value)}
                      placeholder={t('jobDetail.jobDescription')}
                      rows={3}
                      className="input resize-none"
                    />
                  </div>
                </SectionCard>
              </div>

              {/* ── The work: Add Job's case editor ── */}
              <h3 className="type-card text-page-ink">{t('jobEdit.workTitle')}</h3>
              {/* A bar an older build left wrong (docs/PLAN-FRAMEWORK.md §9.3): shown, mended only by Fix the bar. */}
              {job && !copying && <OldBuildNotice kase={kase} onFix={() => setCase(k => settleFrameworks(k))} />}
              {/* Items carrying the framework option (docs/PLAN-FRAMEWORK.md §10): proposed here, saved only with Save. */}
              {job && !copying && (
                <MakeOneBarOffer kase={kase} offers={oneBarOffers(kase, wt.types, settings.tooValikud)} where="edit"
                  onMake={o => setCase(k => proposeOneBar(k, o).state)} />
              )}
              <JobCaseEditor
                key={editKey}
                state={caseWiz}
                patch={patchCase}
                book={money ? priceBook : undefined}
                lockedTypes={lockedTypes}
                patientId={form.patient_id ?? null}
                jobId={job?.id ?? null}
                jobFinish={{
                  value: { dieShade: form.kondivarv || null, glaze: null, texture: null },
                  onChange: p => { if ('dieShade' in p) set('kondivarv', p.dieShade ?? '') },
                  only: ['dieShade'],
                }}
              />

              <div className="grid gap-5 xl:grid-cols-2 items-start">
                <div className="flex flex-col gap-5">
                  {/* Extra services picker */}
                  {settings.lisateenused.length > 0 && (
                    <div className="card p-5">
                      <label className="label">{t('jobDetail.extraServices')}</label>
                      <div className="flex flex-wrap gap-1.5 mb-2">
                        {settings.lisateenused.map(svc => {
                          const added = (form.extras ?? []).find(e => e.id === svc.id)
                          return (
                            <button
                              key={svc.id}
                              type="button"
                              onClick={() => {
                                if (added) {
                                  setForm(f => ({ ...f, extras: (f.extras ?? []).filter(e => e.id !== svc.id) }))
                                } else {
                                  setForm(f => ({ ...f, extras: [...(f.extras ?? []), { id: svc.id, nimi: svc.nimi, hind: svc.hind }] }))
                                }
                              }}
                              className={`text-xs px-2.5 py-1.5 rounded-lg border-2 font-medium transition-all ${
                                added
                                  ? 'border-accent bg-accent/10 text-accent'
                                  : 'border-ink-faint/25 text-ink-muted hover:border-accent/40'
                              }`}
                            >
                              {svc.nimi} · {svc.hind.toFixed(0)}€
                            </button>
                          )
                        })}
                      </div>
                      {(form.extras ?? []).length > 0 && (
                        <div className="space-y-1 mb-2">
                          {(form.extras ?? []).map(ext => (
                            <div key={ext.id} className="flex items-center gap-2 text-xs">
                              <span className="text-ink flex-1">{ext.nimi}</span>
                              <div className="relative w-20">
                                <input
                                  type="number"
                                  step="0.01"
                                  value={ext.hind}
                                  onChange={e => {
                                    const v = parseFloat(e.target.value) || 0
                                    setForm(f => ({ ...f, extras: (f.extras ?? []).map(x => x.id === ext.id ? { ...x, hind: v } : x) }))
                                  }}
                                  className="input py-1 text-xs pr-6 text-right"
                                />
                                <span className="absolute right-2 top-1/2 -translate-y-1/2 text-[10px] text-ink-faint">€</span>
                              </div>
                            </div>
                          ))}
                          <p className="text-[11px] text-ink-muted">
                            {t('jobDetail.extraServicesTotal')} <strong className="tabular-nums">{(form.extras ?? []).reduce((s, e) => s + e.hind, 0).toFixed(2)} €</strong>
                          </p>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Price and payment: payments.read only (sql/102); hidden, the values are kept as they are. */}
                  {money && <PricingBlock
                    form={liveForm} set={set} settings={settings} jobId={job?.id} onOpenPlan={onOpenPatient}
                    smallCount={smallCount} largeCount={largeCount}
                    prodPrice={prodPrice} hasCalc={hasCalc}
                    onHindChange={v => { hindAutoRef.current = false; set('hind', v) }}
                    useDiscount={useDiscount} onDiscountChange={setUseDiscount}
                    onRequestMarkPaid={job ? () => setPaidDialog(true) : undefined}
                    paidSoFar={job ? jobPayments.filter(p => p.job_id === job.id)
                      .reduce((s, p) => s + Number(p.amount), 0) : 0}
                    allRates={workerRates}
                  />}
                  {/* The bar's price line (§8.3): offered, never applied by itself; on an invoice, the usual extra or credit. */}
                  {money && job && !copying && !hindAutoRef.current && (
                    <BarPriceLine
                      changes={barPriceChanges(caseStart.current.kase, kase, priceBookOf(settings), { rush: form.kiirtoo, useDiscount })}
                      invoiceNumber={jobInvoice(allInvoices, job.id)?.number ?? null}
                      onUse={diff => set('hind', Math.round(((form.hind ?? 0) + diff) * 100) / 100)}
                      onBill={() => {
                        const changes = barPriceChanges(caseStart.current.kase, kase, priceBookOf(settings), { rush: form.kiirtoo, useDiscount })
                        const rev = differenceRevision(changes, {
                          id: crypto.randomUUID(), ts: new Date().toISOString(), today: new Date().toISOString().slice(0, 10), doneStageKey,
                        })
                        setForm(f => ({ ...f, revisions: [...(f.revisions ?? []), rev] }))
                      }}
                    />
                  )}
                </div>

                {/* Muudatused */}
                <div className="card p-5">
                  <RevisionBlock
                    value={form.revisions}
                    autoExpandId={activeRevId ?? highlightRevisionId}
                    autoEditId={editingRevId}
                    onAutoEditDone={() => setEditingRevId(null)}
                    onChange={revs => set('revisions', revs)}
                    jobAssignedTo={form.assigned_to}
                    jobDesignedBy={form.designed_by}
                    jobMasina={liveForm.masina}
                    jobId={job?.id ?? null}
                    job={job ?? null}
                    money={money}
                  />
                </div>
              </div>
            </div>
          </form>
          )}

          {/* A bar whose own steps are done (§8.2), and the old bar after "Make a new bar". */}
          {doneAsk && (
            <DoneBarDialog ask={doneAsk} onAnswer={a => { void answerDoneBar(a) }}
              stepName={k => flowLabels.stage(k).label}
              personName={id => (id ? flowLabels.person(id)?.name ?? null : null)} />
          )}
          {oldBarLeft && (
            <OldBarLeftDialog onAnswer={a => {
              const id = oldBarLeft
              setOldBarLeft(null)
              if (a === 'remove') setCase(k => removeBar(k, id))
            }} />
          )}

          {/* Footer */}
          {/* Save error shown at the top of the form */}
          {saveError && (
            <div className="px-6 py-2 bg-red-50 border-b border-red-200 flex-shrink-0">
              <p className="text-xs text-red-600">{saveError}</p>
            </div>
          )}
        </motion.aside>

        {/* Revision overlay — add or edit from read view without entering edit mode */}
        {quickRevisionId && job && (() => {
          const isNew = quickRevisionId === '__new__'
          const existingRev = isNew ? null : (job.revisions ?? []).find(r => r.id === quickRevisionId)
          // "Remake the bar" (docs/PLAN-FRAMEWORK.md §8.2): the remake form on the bar as it is now.
          const revision = existingRev ?? (isNew && revisionSeed ? revisionSeed : null)
            ?? { id: crypto.randomUUID(), ts: new Date().toISOString(), note: '', status: stages[0]?.key ?? 'disain' } as Revision
          return (
            <RevisionEditFullscreen
              revision={revision}
              job={job}
              number={isNew ? (job.revisions ?? []).length + 1 : (job.revisions ?? []).findIndex(r => r.id === revision.id) + 1}
              jobAssignedTo={job.assigned_to}
              jobDesignedBy={job.designed_by}
              jobMasina={job.masina}
              jobId={job.id}
              isNew={isNew}
              money={money}
              onSave={async rev => {
                if (!rev.note.trim()) return
                try {
                  const updatedRevisions = isNew
                    ? [...(job.revisions ?? []), rev]
                    : (job.revisions ?? []).map(r => r.id === rev.id ? rev : r)
                  // Only the revisions, over the job as shown: another person's
                  // revision added meanwhile is merged in, never overwritten (2.2.3).
                  await updateJob.mutateAsync({ id: job.id, base: job, revisions: updatedRevisions })
                  setActiveRevId(rev.id)
                  setQuickRevisionId(null)
                  setRevisionSeed(null)
                } catch (err) {
                  console.error('Revision save failed:', err)
                  setSaveError(describeError(err))
                }
              }}
              onCancel={() => { setQuickRevisionId(null); setRevisionSeed(null) }}
              saving={saving || updateJob.isPending}
            />
          )
        })()}

        {/* Marking paid always records HOW — never a bare boolean flip. */}
        {paidDialog && job && (() => {
          // Through jobTotalValue and paidForJob, never summed by hand. Summed by
          // hand it ADDED the revision prices, which are the lab's own cost and
          // have never been on the client's bill — so the read view said 6800 €
          // owed and this dialog opened at 7048 €, on the same screen. It also
          // dropped `extras`, so an Ülesehitus went uncharged in the other
          // direction. One function, one answer.
          const { total, paid: already } = jobPaymentState(job, jobPayments, allInvoices)
          return (
            <MarkPaidDialog
              title={`${t('jobDetail.markAsPaid')} · ${job.too ?? t('jobDetail.job')}`}
              amount={total}
              alreadyPaid={already}
              busy={markPaid.isPending}
              onClose={() => setPaidDialog(false)}
              onConfirm={async details => {
                const paying = details.amount ?? Math.max(0, total - already)
                await markPaid.mutateAsync({
                  jobs: [{ id: job.id, amount: paying, total: Math.max(0, total - already) }],
                  method: details.method,
                  paid_at: details.paid_at,
                  reference: details.reference,
                })
                if (paying >= Math.max(0, total - already) - 0.005) {
                  set('makstud', true)
                  set('makse_kuupaev', details.paid_at)
                }
                setPaidDialog(false)
              }}
              onConfirmMulti={async detailsList => {
                const owed = Math.max(0, total - already)
                let totalPaying = 0
                for (const details of detailsList) {
                  const paying = details.amount ?? 0
                  totalPaying += paying
                  await markPaid.mutateAsync({
                    jobs: [{ id: job.id, amount: paying, total: owed }],
                    method: details.method,
                    paid_at: details.paid_at,
                    reference: details.reference,
                  })
                }
                if (totalPaying >= owed - 0.005) {
                  set('makstud', true)
                  set('makse_kuupaev', detailsList[0]?.paid_at ?? '')
                }
                setPaidDialog(false)
              }}
            />
          )
        })()}
      </AnimatePresence>
    </Layer>
  )
}
