import { createContext, useContext } from 'react'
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
import { isPast } from 'date-fns'
import { toDate } from '../../lib/dates'
import { DueLine } from '../ui/DueLine'
import { ShadeChip } from '../ui/ShadeChip'
import { ToothBadges } from '../ui/ToothBadges'
import { WorkTypeChip } from '../ui/WorkTypeChip'
import { Avatar } from '../ui/Avatar'
import { ProgressBar } from '../ui/ProgressBar'
import { OptionDoers } from '../JobDetail/OptionDoers'
import { FreeStepsChip } from '../flow/FreeSteps'
import { useOpenQuestions } from '../../hooks/usePartners'
import { useJobActivity } from '../../hooks/useJobActivity'
import { JobActivityBadge } from '../ui/JobActivityBadge'
import { cardNeighbours } from '../../lib/jobStages'
import { groupedChips } from '../../lib/jobFlow'
import { cardProgress } from '../../lib/cardProgress'
import type { FlowRow } from '@shared/workflow/flow'
import { stepDueState } from '@shared/schedule/stepDue'
import { StepDueChip } from '../flow/StepDue'
import { t } from '@/lib/i18n'

/**
 * People's names for the cards' avatars, given once by the board (one read
 * of the clinic's people for all the cards). Absent: initials of nobody.
 */
export const CardPeople = createContext<ReadonlyMap<string, string>>(new Map())

/**
 * The one warning a card shows (2.6.1): the job past its due day, else its
 * current step past its date, else the ready-date estimate. They are the same
 * lateness said three ways, so never two of them. Pure.
 */
export function cardWarning(
  { isDone, jobDue, stepDueAt, lateDays }: { isDone: boolean; jobDue: string | null | undefined; stepDueAt: string | null | undefined; lateDays: number },
  now: Date,
): 'job' | 'jobStep' | 'step' | 'estimate' | null {
  if (isDone) return null
  const stepLate = !!stepDueAt && stepDueState({ dueAt: stepDueAt, doneAt: null, skipped: false }, now) === 'overdue'
  const due = toDate(jobDue ?? null)
  if (due && isPast(due)) return stepLate ? 'jobStep' : 'job'
  if (stepLate) return 'step'
  return lateDays > 0 ? 'estimate' : null
}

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
  const names = useContext(CardPeople)
  const wt = useWorkTypes()
  const { data: allPayments = [] } = usePayments()
  // Invoices too: a job settled through an invoice has no payment row of its
  // own, and without them the card shows a paid job as unpaid forever.
  const { data: invoices = [] } = useInvoices()
  const pay = jobPaymentState(job, allPayments, invoices)
  const hasRevision = (job.revisions?.length ?? 0) > 0 || !!job.muudatused
  // Every job is a LIST of work items, one of them included: `jobWorkItems`
  // builds a single legacy item from `too`/`hambad` when a job has none, so a
  // one-item job gets its coloured chip like any other.
  const workItems = jobWorkItems(job).filter(i => i.too?.trim())

  // The clinic's stages around the job's, stepping over those switched off on it.
  const { prev: prevStage, next: nextStage } = cardNeighbours(stages, job.status, skippedStages)
  // The foot: who has it, and how many of its steps are done (lib/cardProgress).
  const progress = cardProgress(stages, job, skippedStages, flow)
  const who = progress.people[0] ? names.get(progress.people[0]) ?? null : null
  const stepsText = t('jobCard.steps', { done: progress.done, total: progress.total })
  const stepsTitle = t('jobCard.stepsTitle', { done: progress.done, total: progress.total })
  const isDone = job.status === stages[stages.length - 1]?.key
  const now = new Date()
  const warning = cardWarning({ isDone, jobDue: job.valmis_aeg, stepDueAt: stepDue?.at, lateDays }, now)
  const stepName = stepDue ? stageMap[stepDue.stageKey]?.label ?? stepDue.stageKey : null

  return (
    <motion.div
      layout
      layoutId={job.id}
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.95 }}
      whileHover={{ y: -2 }}
      transition={{ duration: 0.15 }}
      className={`card rounded-[14px] group cursor-pointer select-none relative p-3.5 hover:shadow-card-hover transition-all duration-150 ${
        isDragging ? 'opacity-50 rotate-1 shadow-panel' : ''
      }`}
      onClick={() => onClick(job)}
      data-job-card={job.id}
    >
      {/* The name, then the job code; top right the hand chip, then the news count. */}
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="font-bold text-[15px] text-ink leading-snug truncate" title={job.patsient ?? undefined}>{job.patsient}</p>
          {job.job_code && <p className="font-mono text-[11px] tracking-wide text-ink-muted mt-0.5">{job.job_code}</p>}
        </div>
        <div className="flex items-center gap-1 flex-shrink-0">
          {/* Its open steps I may take (sql/213): an orange chip just left of the "new" count, which opens Free steps for this job; nothing when there is none. */}
          <FreeStepsChip jobId={job.id} />
          <JobActivityBadge activity={activity} />
        </div>
      </div>

      {/* The work type (one chip per kind, with a count), a remake's tag, and the job's marks. */}
      {(workItems.length > 0 || openQuestions > 0 || job.mudel || job.fitted_at || job.kiirtoo || hasRevision || (money && job.hind != null)) && (
        <div className="flex items-center gap-1.5 flex-wrap mt-2.5">
          {groupedChips(workItems, t('board.bridge')).map(c => (
            <WorkTypeChip key={c.label} label={`${c.label}${c.n > 1 ? ` ×${c.n}` : ''}`} hex={wt.hex(c.too)} />
          ))}
          {/* Spec: a question is a FLAG on the card, not a column — the job
              stays where it is in the flow while someone waits for an answer. */}
          {openQuestions > 0 && (
            <span title={t('partners.openQuestionsCount', { n: openQuestions })}
              className="flex items-center gap-0.5 text-[10px] font-bold bg-amber-400/20 text-amber-600 px-1 py-0.5 rounded">
              <HelpCircle size={11} aria-hidden="true" />{openQuestions}
            </span>
          )}
          {job.mudel && (
            <span title={t('board.model')} className="text-[10px] font-bold bg-amber-100 text-amber-700 px-1 py-0.5 rounded">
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
              className={`text-[10px] font-bold px-1 py-0.5 rounded ${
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
      )}

      {/* The chosen options and who makes each (sql/130). */}
      <OptionDoers job={job} compact className="mt-2" />

      {/* The teeth, then the shade (the 2026 look: the material is on the job page). */}
      {(job.hambad || job.varv) && (
        <div className="flex items-center gap-x-2.5 gap-y-1.5 flex-wrap mt-2.5">
          {job.hambad && <ToothBadges hambad={job.hambad} max={5} implantaadid={jobImplantTeeth(job)} />}
          {job.varv && <ShadeChip shade={job.varv} />}
        </div>
      )}

      {/* The current step's due date (sql/190); when the job's own line names the late step, that line says it. */}
      {stepDue && warning !== 'jobStep' && stepDueState({ dueAt: stepDue.at, doneAt: null, skipped: false }, now) && (
        <div className="mt-2">
          <StepDueChip step={stepName!} at={stepDue.at} now={now} />
        </div>
      )}
      {/* The due day (red with a warning sign once passed), or else the estimate's amber warning (sql/186): one warning a card. */}
      {job.valmis_aeg && <DueLine deadline={job.valmis_aeg} isDone={isDone} lateStep={warning === 'jobStep' ? stepName : null} className="mt-2.5" />}
      {warning === 'estimate' && (
        <span title={t('readyEstimate.late', { n: lateDays })} aria-label={t('readyEstimate.late', { n: lateDays })} data-ready-late
          className="mt-1.5 inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-full font-medium bg-amber-50 text-amber-700 border border-amber-200">
          <CalendarClock size={10} aria-hidden="true" />{t('readyEstimate.lateShort', { n: lateDays })}
        </span>
      )}

      {/* A line, then who has it, the progress and "3 of 7"; the stage arrows on hover or focus,
          and always on a touch screen (pointer: coarse), where there is no hover. */}
      <div className="flex items-center gap-2 mt-3 pt-3 border-t border-line" data-card-foot>
        <Avatar name={who} title={who ?? t('jobCard.nobody')} />
        <ProgressBar done={progress.done} total={progress.total} label={stepsTitle} className="flex-1 min-w-[40px]" />
        <span className="text-[12px] text-ink-muted tabular-nums flex-shrink-0" title={stepsTitle}>{stepsText}</span>
        {onStageChange && (prevStage || nextStage) && (
          <span className="flex items-center gap-0.5 flex-shrink-0 opacity-0 group-hover:opacity-100 focus-within:opacity-100 [@media(pointer:coarse)]:opacity-100 transition-opacity" data-stage-arrows>
            {prevStage && (
              <button type="button" title={prevStage.label} aria-label={prevStage.label}
                onClick={e => { e.stopPropagation(); onStageChange(job, prevStage.key) }}
                className="flex h-6 w-6 items-center justify-center rounded-md text-ink-muted hover:text-ink hover:bg-bg-sidebar">
                <ChevronLeft size={14} aria-hidden="true" />
              </button>
            )}
            {nextStage && (
              <button type="button" title={nextStage.label} aria-label={nextStage.label}
                onClick={e => { e.stopPropagation(); onStageChange(job, nextStage.key) }}
                className="flex h-6 w-6 items-center justify-center rounded-md text-ink hover:bg-bg-sidebar">
                <ChevronRight size={14} aria-hidden="true" />
              </button>
            )}
          </span>
        )}
      </div>
    </motion.div>
  )
}
