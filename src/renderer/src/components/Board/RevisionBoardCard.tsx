/**
 * RevisionBoardCard — shown alongside the original job card in non-Valmis columns
 * when a job has one or more active revisions.
 */
import { useContext } from 'react'
import { motion } from 'framer-motion'
import { CornerDownLeft, ChevronLeft, ChevronRight, Zap, Check } from 'lucide-react'
import type { Job, StageKey, Revision } from '../../types/job'
import { jobWorkItems } from '../../types/job'
import { usePipeline } from '../../context/PipelineContext'
import { usePermissions } from '../../hooks/usePermissions'
import { useWorkTypes, useSettings } from '../../stores/useSettings'
import { DueLine } from '../ui/DueLine'
import { WorkTypeChip } from '../ui/WorkTypeChip'
import { Avatar } from '../ui/Avatar'
import { ProgressBar } from '../ui/ProgressBar'
import { cardProgress } from '../../lib/cardProgress'
import { CardPeople } from './JobCard'
import { t } from '@/lib/i18n'

interface RevisionBoardCardProps {
  job: Job
  revision: Revision
  revIndex: number        // 1-based display number
  onClick: () => void
  onRevisionStageChange?: (job: Job, revId: string, stage: StageKey) => void
  isDragging?: boolean
}

/** A remake on the board, in the job card's shell (the 2026 look): its tag before the work type, its note, its due day. */
export function RevisionBoardCard({
  job, revision, revIndex, onClick, onRevisionStageChange, isDragging,
}: RevisionBoardCardProps) {
  const { stages, doneStageKey } = usePipeline()
  const names = useContext(CardPeople)
  const wt = useWorkTypes()
  const { settings } = useSettings()
  // Price and payment: payments.read only (sql/102).
  const money = usePermissions().can('payments.read')
  // What was REDONE, chipped the same way the job card chips what was made. A
  // remake that names its own work items is about those; one that names none is
  // about the job's, which is the same fallback the pay engine uses.
  const revItems = (revision.work_items ?? []).filter(i => i.too?.trim())
  const workItems = revItems.length > 0
    ? revItems
    : jobWorkItems(job).filter(i => i.too?.trim())
  const revStage  = revision.status ?? stages[0]?.key ?? 'disain'
  const stageIdx  = stages.findIndex(s => s.key === revStage)
  const prevStage = stageIdx > 0 ? stages[stageIdx - 1] : null
  const nextStage = stageIdx < stages.length - 1 ? stages[stageIdx + 1] : null
  const progress = cardProgress(stages, { status: revStage, assigned_to: job.assigned_to })
  const who = progress.people[0] ? names.get(progress.people[0]) ?? null : null
  const stepsTitle = t('jobCard.stepsTitle', { done: progress.done, total: progress.total })

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.95 }}
      whileHover={{ y: -2 }}
      transition={{ duration: 0.15 }}
      onClick={onClick}
      className={`card rounded-[14px] group cursor-pointer select-none relative p-3.5
        hover:shadow-card-hover transition-all duration-150
        ${isDragging ? 'opacity-50 rotate-1 shadow-panel' : ''}`}
      data-revision-card={revision.id}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="font-bold text-[15px] text-ink leading-snug truncate">{job.patsient}</p>
          {job.job_code && <p className="font-mono text-[11px] tracking-wide text-ink-muted mt-0.5">{job.job_code}</p>}
        </div>
        {money && job.hind != null && (
          <span className={`flex-shrink-0 text-[10px] font-bold px-1 py-0.5 rounded ${
            job.makstud ? 'bg-emerald-100 text-emerald-700' : 'bg-red-100 text-red-600'
          }`}>
            {job.makstud ? <span className="inline-flex items-center gap-0.5">€ <Check size={9} aria-hidden="true" /></span> : `${job.hind} €`}
          </span>
        )}
      </div>

      {/* The remake's tag, then what was redone, and its marks. */}
      <div className="flex items-center gap-1.5 flex-wrap mt-2.5">
        <span className="inline-flex items-center gap-1 rounded-md bg-ink px-1.5 py-0.5 text-[11px] font-bold text-bg-card" data-revision-tag>
          <CornerDownLeft size={11} aria-hidden="true" />
          {t('board.revision')} #{revIndex}
        </span>
        {workItems.map(item => (
          <WorkTypeChip key={item.id} label={`${item.too}${item.bridge ? t('board.bridge') : ''}`} hex={wt.hex(item.too)} />
        ))}
        {(revision.mudel || job.mudel) && (
          <span className="text-[10px] font-bold bg-amber-100 text-amber-700 px-1 py-0.5 rounded">M</span>
        )}
        {revision.taspidev === false && (
          <span className="text-[10px] font-bold bg-red-100 text-red-600 px-1 py-0.5 rounded">{t('board.unpaid2')}</span>
        )}
        {revision.kiirtoo && (
          <span className="inline-flex items-center gap-0.5 text-[10px] font-bold px-1.5 py-0.5 rounded
            bg-orange-500/20 text-orange-400">
            <Zap size={8} /> {settings.kiirtooKordaja}×
          </span>
        )}
      </div>

      {/* Revision note */}
      {revision.note && <p className="text-xs text-ink-muted italic line-clamp-2 mt-2 leading-snug">{revision.note}</p>}

      {revision.deadline && <DueLine deadline={revision.deadline} isDone={revStage === doneStageKey} className="mt-2.5" />}

      {/* The foot, as on a job card; the stage arrows on hover or focus. */}
      <div className="flex items-center gap-2 mt-3 pt-3 border-t border-line" data-card-foot>
        <Avatar name={who} title={who ?? t('jobCard.nobody')} />
        <ProgressBar done={progress.done} total={progress.total} label={stepsTitle} className="flex-1 min-w-[40px]" />
        <span className="text-[12px] text-ink-muted tabular-nums flex-shrink-0" title={stepsTitle}>
          {t('jobCard.steps', { done: progress.done, total: progress.total })}
        </span>
        {onRevisionStageChange && (prevStage || nextStage) && (
          <span className="flex items-center gap-0.5 flex-shrink-0 opacity-0 group-hover:opacity-100 focus-within:opacity-100 [@media(pointer:coarse)]:opacity-100 transition-opacity" data-stage-arrows>
            {prevStage && (
              <button type="button" title={prevStage.label} aria-label={prevStage.label}
                onClick={e => { e.stopPropagation(); onRevisionStageChange(job, revision.id, prevStage.key) }}
                className="flex h-6 w-6 items-center justify-center rounded-md text-ink-muted hover:text-ink hover:bg-bg-sidebar">
                <ChevronLeft size={14} aria-hidden="true" />
              </button>
            )}
            {nextStage && (
              <button type="button" title={nextStage.label} aria-label={nextStage.label}
                onClick={e => { e.stopPropagation(); onRevisionStageChange(job, revision.id, nextStage.key) }}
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
