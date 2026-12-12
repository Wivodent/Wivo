import { motion } from 'framer-motion'
import { MessageSquare, ChevronLeft, ChevronRight, Zap, HelpCircle, Check, CalendarClock } from 'lucide-react'
import type { Job, StageKey } from '../../types/job'
import { jobImplantTeeth } from '../../types/job'
import { jobWorkItems } from '../../types/job'
import { usePipeline } from '../../context/PipelineContext'
import { useWorkTypes } from '../../stores/useSettings'
import { usePayments, useInvoices } from '../../hooks/useInvoices'
import { usePermissions } from '../../hooks/usePermissions'
import { jobPaymentState } from '../../lib/jobPayments'
import { DeadlineChip } from '../ui/DeadlineChip'
import { ShadeChip } from '../ui/ShadeChip'
import { ToothBadges } from '../ui/ToothBadges'
import { OptionDoers } from '../JobDetail/OptionDoers'
import { FreeStepsChip } from '../flow/FreeSteps'
import { useOpenQuestions } from '../../hooks/usePartners'
import { useJobActivity } from '../../hooks/useJobActivity'
import { JobActivityBadge } from '../ui/JobActivityBadge'
import { cardNeighbours } from '../../lib/jobStages'
import { flowCardSteps, groupedChips } from '../../lib/jobFlow'
import type { FlowRow } from '@shared/workflow/flow'
import { stepDueState } from '@shared/schedule/stepDue'
import { StepDueChip } from '../flow/StepDue'
import { t } from '@/lib/i18n'

interface JobCardProps {
  job: Job
  onClick: (job: Job) => void
  onStageChange?: (job: Job, stage: StageKey) => void
  /** Stages switched off on this job: the arrows step over them (the board reads them for every card at once). */
  skippedStages?: ReadonlySet<string>
  /** A flow job's step rows (sql/159): the card names its current steps ("Milling 1/2"). */
  flow?: readonly FlowRow[]
  /** Days after the due date the job will probably be ready (sql/186, owners and admins); the amber warning when above 0. */
  lateDays?: number
  /** The current step's due date (sql/190): a chip by the job's, red when it has passed. */
  stepDue?: { stageKey: string; at: string } | null
  isDragging?: boolean
}

export function JobCard({ job, onClick, onStageChange, skippedStages, flow, lateDays = 0, stepDue = null, isDragging }: JobCardProps) {
  // Price and payment: payments.read only (sql/102).
  const money = usePermissions().can('payments.read')
  const { data: questions } = useOpenQuestions()
  const openQuestions = questions?.get(job.id) ?? 0
  // Something someone else did since I last opened it (sql/136).
  const activity = useJobActivity().get(job.id)
  const { stages, stageMap } = usePipeline()
  const wt = useWorkTypes()
  const { data: allPayments = [] } = usePayments()
  // Invoices too: a job settled through an invoice has no payment row of its
  // own, and without them the card shows a paid job as unpaid forever.
  const { data: invoices = [] } = useInvoices()
  const pay = jobPaymentState(job, allPayments, invoices)
  const hasRevision = (job.revisions?.length ?? 0) > 0 || !!job.muudatused
  // Every job is a LIST of work items, one of them included: `jobWorkItems`
  // builds a single legacy item from `too`/`hambad` when a job has none. The
  // card used to branch on the count and render one-item jobs as plain grey
  // text, so two cards showing the same kind of thing looked like two kinds of
  // card. Colour is the fastest thing on a board to scan and the one-item job
  // was the only one not getting it.
  const workItems = jobWorkItems(job).filter(i => i.too?.trim())

  // The clinic's stages around the job's, stepping over those switched off on it.
  const { prev: prevStage, next: nextStage } = cardNeighbours(stages, job.status, skippedStages)

  return (
    <motion.div
      layout
      layoutId={job.id}
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.95 }}
      whileHover={{ y: -2 }}
      transition={{ duration: 0.15 }}
      className={`card cursor-pointer select-none relative overflow-hidden hover:shadow-card-hover transition-all duration-150 ${
        isDragging ? 'opacity-50 rotate-1 shadow-panel' : ''
      }`}
      onClick={() => onClick(job)}
    >
      {/* Color strip — absolute, clips to card's border-radius via overflow-hidden */}
      <div className="absolute left-0 top-0 bottom-0 w-[4px] flex flex-col">
        {workItems.length > 0 ? (
          workItems.map(item => (
            <span key={item.id} className="flex-1" style={{ backgroundColor: wt.hex(item.too) }} />
          ))
        ) : (
          // Nothing named at all — a job can exist before anyone says what it is.
          <span className="flex-1" style={{ backgroundColor: wt.hex(job.too) }} />
        )}
        {job.mudel && <span className="flex-1" style={{ backgroundColor: '#F59E0B' }} />}
      </div>
      <div className="p-3.5 pl-[18px]">
      {/* Header */}
      <div className="flex items-start justify-between gap-2 mb-2">
        <div className="min-w-0">
          <p className="font-semibold text-sm text-ink leading-tight">{job.patsient}</p>
          {job.job_code && <p className="font-mono text-[10px] text-ink-muted mt-0.5">{job.job_code}</p>}
        </div>
        <div className="flex items-center gap-1 flex-shrink-0">
          {/* Its open steps I may take (sql/213): an orange chip just left of the "new" count, which opens Free steps for this job; nothing when there is none. */}
          <FreeStepsChip jobId={job.id} />
          <JobActivityBadge activity={activity} />
          {/* Spec: a question is a FLAG on the card, not a column — the job
              stays where it is in the flow while someone waits for an answer. */}
          {openQuestions > 0 && (
            <span title={t('partners.openQuestionsCount', { n: openQuestions })}
              className="flex items-center gap-0.5 text-[9px] font-bold bg-amber-400/20 text-amber-600 px-1 py-0.5 rounded">
              <HelpCircle size={11} aria-hidden="true" />{openQuestions}
            </span>
          )}
          {job.mudel && (
            <span title={t('board.model')} className="text-[9px] font-bold bg-amber-100 text-amber-700 px-1 py-0.5 rounded">
              M
            </span>
          )}
          {job.fitted_at && (
            <span title={t('feedback.fitted')} aria-label={t('feedback.fitted')}>
              <Check size={13} className="text-emerald-600" strokeWidth={3} />
            </span>
          )}
          {job.kiirtoo && (
            <span title={t('board.rushJob')}>
              <Zap size={13} className="text-orange-500" />
            </span>
          )}
          {hasRevision && (
            <span title={t('board.revisions')}>
              <MessageSquare size={13} className="text-amber-500" />
            </span>
          )}
          {money && job.hind != null && (
            <span title={pay.settled ? t('board.paid', { hind: job.hind }) : pay.partial ? `${pay.paid.toFixed(0)}/${job.hind} €` : t('board.unpaid', { hind: job.hind })}
              className={`text-[9px] font-bold px-1 py-0.5 rounded ${
                pay.settled
                  ? 'bg-emerald-100 text-emerald-700'
                  : pay.partial
                    ? 'bg-orange-100 text-orange-700'
                    : 'bg-red-100 text-red-600'
              }`}
            >
              {pay.settled ? <span className="inline-flex items-center gap-0.5">€ <Check size={9} aria-hidden="true" /></span> : pay.partial ? `€ ${Math.round(pay.paid / (job.hind || 1) * 100)}%` : '€'}
            </span>
          )}
        </div>
      </div>

      {/* Work types: one chip per kind, with a count ("Laminaat ×2 · Kroon"). */}
      {workItems.length > 0 && (
        <div className="flex items-center gap-1 flex-wrap mb-2">
          {groupedChips(workItems, t('board.bridge')).map(c => (
            <span key={c.label} className="text-[10px] font-medium px-1.5 py-0.5 rounded-md" style={{ backgroundColor: `${wt.hex(c.too)}20`, color: wt.hex(c.too) }}>
              {c.label}{c.n > 1 ? ` ×${c.n}` : ''}
            </span>
          ))}
        </div>
      )}

      {/* A flow job: the steps running now, with how many of each step's nodes are done. */}
      {flow && flow.length > 0 && (
        <p className="text-[11px] font-semibold text-ink-soft mb-2">
          {flowCardSteps(flow).map(s => `${stageMap[s.stageKey]?.label ?? s.stageKey}${s.total > 1 ? ` ${s.done}/${s.total}` : ''}`).join(' · ')}
        </p>
      )}

      {/* The chosen options and who makes each (sql/130). */}
      <OptionDoers job={job} compact className="mb-2" />

      {/* Tooth badges */}
      {job.hambad && (
        <div className="mb-2">
          <ToothBadges hambad={job.hambad} max={5} implantaadid={jobImplantTeeth(job)} />
        </div>
      )}

      {/* Shade + Material row */}
      <div className="flex items-center gap-1.5 flex-wrap mb-2">
        {job.varv && <ShadeChip shade={job.varv} />}
        {job.materjal && (
          <span className="text-xs text-ink-muted bg-bg-sidebar px-2 py-0.5 rounded-full truncate max-w-[120px]">
            {job.materjal}
          </span>
        )}
      </div>

      {/* The current step's due date (sql/190). */}
      {stepDue && stepDueState({ dueAt: stepDue.at, doneAt: null, skipped: false }, new Date()) && (
        <div className="mb-1.5">
          <StepDueChip step={stageMap[stepDue.stageKey]?.label ?? stepDue.stageKey} at={stepDue.at} now={new Date()} />
        </div>
      )}
      {/* Deadline, and the estimate's amber warning when it will probably be ready after it (sql/186). */}
      {(job.valmis_aeg || lateDays > 0) && (
        <div className="flex items-center gap-1.5 flex-wrap">
          {job.valmis_aeg && <DeadlineChip deadline={job.valmis_aeg} compact isDone={job.status === stages[stages.length - 1]?.key} />}
          {lateDays > 0 && (
            <span title={t('readyEstimate.late', { n: lateDays })} aria-label={t('readyEstimate.late', { n: lateDays })} data-ready-late
              className="inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-full font-medium bg-amber-50 text-amber-700 border border-amber-200">
              <CalendarClock size={10} aria-hidden="true" />{t('readyEstimate.lateShort', { n: lateDays })}
            </span>
          )}
        </div>
      )}

      {/* Stage nav */}
      {onStageChange && (prevStage || nextStage) && (
        <div className="flex items-center mt-2.5 pt-2 border-t border-ink-faint/10 gap-1">
          {prevStage ? (
            <button
              type="button"
              onClick={e => { e.stopPropagation(); onStageChange(job, prevStage.key) }}
              className="flex items-center gap-0.5 text-[10px] text-ink-faint hover:text-ink font-medium px-1.5 py-1 rounded-md hover:bg-bg-sidebar transition-colors"
            >
              <ChevronLeft size={11} />
              {prevStage.label}
            </button>
          ) : <div className="flex-1" />}

          {nextStage && (
            <button
              type="button"
              onClick={e => { e.stopPropagation(); onStageChange(job, nextStage.key) }}
              className="flex items-center gap-0.5 text-[10px] font-semibold px-2 py-1 rounded-md ml-auto transition-all hover:opacity-80"
              style={{ color: nextStage.hex, background: `${nextStage.hex}18` }}
            >
              {nextStage.label}
              <ChevronRight size={11} />
            </button>
          )}
        </div>
      )}
      </div>
    </motion.div>
  )
}
