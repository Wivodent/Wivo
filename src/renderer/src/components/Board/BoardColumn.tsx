import { useRef, useState } from 'react'
import { playSound } from '../../lib/sound'
import { AnimatePresence } from 'framer-motion'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import type { Job, StageKey } from '../../types/job'
import type { PipelineStage } from '../../config/pipeline'
import type { BoardEntry } from './Board'
import { usePipeline } from '../../context/PipelineContext'
import { JobCard } from './JobCard'
import type { FlowRow } from '@shared/workflow/flow'
import { RevisionBoardCard } from './RevisionBoardCard'
import { MergedValmisCard } from './MergedValmisCard'
import { DoneCardList, DoneSearchField, DoneViewChooser, useDoneChoice, useDoneSearch } from './DoneCard'
import { t } from '@/lib/i18n'
import { StageDot } from '../ui/StageDot'

/**
 * What a drop on a column moves, from the dragged card's data; null: nothing.
 * A revision moves itself (falling back to the job would put the parent in a
 * stage nobody asked for and leave the card where it was). A job moves only
 * into a column that is not closed to it, and only when it may be moved by
 * hand: never a step-by-step (flow) job, whose steps are marked done on its
 * page (sql/159). Pure.
 */
export function dropAction(
  get: (key: 'jobId' | 'revId') => string, closed: boolean, movable: (jobId: string) => boolean,
): { jobId: string; revId?: string } | null {
  const jobId = get('jobId')
  const revId = get('revId')
  if (!jobId) return null
  if (revId) return { jobId, revId }
  if (closed || !movable(jobId)) return null
  return { jobId }
}

interface BoardColumnProps {
  stage: PipelineStage
  entries: BoardEntry[]
  onJobClick: (job: Job) => void
  /** Absent: read only — cards do not drag and nothing drops here. */
  onStageChange?: (jobId: string, stage: StageKey) => void
  onRevisionStageChange?: (jobId: string, revId: string, stage: StageKey) => void
  onRevisionClick?: (job: Job, revId: string) => void
  /** A job card was picked up (its id) or put down (null): the board greys the stages it may not go to. */
  onJobDrag?: (jobId: string | null) => void
  /** The job being dragged has this stage switched off: greyed, and nothing drops here. */
  closed?: boolean
  /** The stages each job has switched off: its card's arrows step over them. */
  skipped?: ReadonlyMap<string, ReadonlySet<string>>
  /** The flow jobs (sql/159) with their step rows: their cards are not dragged. */
  flows?: ReadonlyMap<string, FlowRow[]>
  /** May this job's card be moved by hand (arrows, drag, drop)? Absent: every job but a flow job (lib/jobFlow movableOnBoard). */
  movable?: (jobId: string) => boolean
  /** Days after the due date each job will probably be ready (sql/186; owners and admins): the card's amber warning. */
  lateDays?: ReadonlyMap<string, number>
  /** The current step's due date of each job (sql/190): on its card. */
  stepDues?: ReadonlyMap<string, { stageKey: string; at: string }>
  wide?: boolean
  /** The Done view (JobsHeader): the Done column alone, the page's whole width. */
  full?: boolean
  totalCount?: number
  // Valmis week navigation
  weekLabel?: string
  isCurrentWeek?: boolean
  onPrevWeek?: () => void
  onNextWeek?: () => void
  onThisWeek?: () => void
}

export function BoardColumn({
  stage, entries, onJobClick, onStageChange,
  onRevisionStageChange, onRevisionClick, onJobDrag, closed = false, skipped, flows, movable: movableProp, lateDays, stepDues,
  wide, full = false, totalCount, weekLabel, isCurrentWeek, onPrevWeek, onNextWeek, onThisWeek,
}: BoardColumnProps) {
  const { doneStageKey } = usePipeline()
  const [isDragOver, setIsDragOver] = useState(false)
  const [draggingId, setDraggingId] = useState<string | null>(null)
  // The Done column's own search (patient, client, job number, work type); not kept.
  const [doneQuery, setDoneQuery] = useState('')
  const columnRef = useRef<HTMLDivElement>(null)
  // A step-by-step job's card has no arrows, does not drag and is not taken by a drop.
  const movable = (jobId: string) => !!onStageChange && !flows?.has(jobId) && (movableProp ? movableProp(jobId) : true)

  /**
   * `revId` is what makes a revision card draggable in its own right.
   *
   * Every card used to put only the JOB's id on the drag, including revision
   * cards — so dropping a revision moved its parent job between stages. The
   * board places a revision card by `rev.status` and the job card by
   * `job.status`, so the card then stayed exactly where it was while a hidden
   * job silently changed stage somewhere else. Nothing errored and nothing
   * moved, which is precisely what "the card will not drop" looked like.
   */
  const handleDragStart = (e: React.DragEvent, jobId: string, revId?: string) => {
    e.dataTransfer.setData('jobId', jobId)
    if (revId) e.dataTransfer.setData('revId', revId)
    e.dataTransfer.effectAllowed = 'move'
    setDraggingId(jobId)
    // A revision moves by its own stage, which no job stage switches off.
    if (!revId) onJobDrag?.(jobId)
    playSound('ui-pickup')
  }
  const handleDragEnd = () => { setDraggingId(null); onJobDrag?.(null) }
  // A closed column does not accept the drop: without preventDefault the
  // browser shows "no drop" and never fires drop here.
  const handleDragOver  = (e: React.DragEvent) => { if (!onStageChange || closed) return; e.preventDefault(); e.dataTransfer.dropEffect = 'move'; setIsDragOver(true) }
  const handleDragLeave = (e: React.DragEvent) => { if (!columnRef.current?.contains(e.relatedTarget as Node)) setIsDragOver(false) }
  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault()
    setIsDragOver(false)
    // The card moves to another column and unmounts, so its own dragend may
    // never come: the board stops greying here.
    onJobDrag?.(null)
    const drop = dropAction(k => e.dataTransfer.getData(k), closed, movable)
    if (!drop) return
    playSound('ui-drop')
    if (drop.revId) onRevisionStageChange?.(drop.jobId, drop.revId, stage.key)
    else onStageChange?.(drop.jobId, stage.key)
  }

  const jobCount = entries.filter(e => e.type === 'job').length
  // No cards: the header and a quiet line, not a tall box.
  const empty = entries.length === 0

  // The board's own cards: every column, and the Done column in its Full view.
  const cardsOf = (list: readonly BoardEntry[]) => (
    <AnimatePresence mode="popLayout">
      {list.map(entry => {
        if (entry.type === 'rev') {
          return (
            <div
              key={`rev-${entry.job.id}-${entry.rev.id}`}
              draggable={!!onRevisionStageChange}
              onDragStart={e => handleDragStart(e, entry.job.id, entry.rev.id)}
              onDragEnd={handleDragEnd}
            >
              <RevisionBoardCard
                job={entry.job}
                revision={entry.rev}
                revIndex={entry.revNum}
                onClick={() => onRevisionClick?.(entry.job, entry.rev.id)}
                onRevisionStageChange={onRevisionStageChange
                  ? (j, revId, s) => onRevisionStageChange(j.id, revId, s)
                  : undefined}
                isDragging={draggingId === entry.job.id}
              />
            </div>
          )
        }

        // 'job' entry in wide (done) column → check for completed revisions
        if (wide) {
          const hasCompletedRevs = (entry.job.revisions ?? []).some(r => r.status === doneStageKey)
          if (hasCompletedRevs) {
            return (
              <div
                key={entry.job.id}
                className="col-span-2"
                draggable={movable(entry.job.id)}
                onDragStart={e => handleDragStart(e, entry.job.id)}
                onDragEnd={handleDragEnd}
              >
                <MergedValmisCard job={entry.job} onClick={() => onJobClick(entry.job)} />
              </div>
            )
          }
        }

        // Normal job card
        return (
          <div
            key={entry.job.id}
            draggable={movable(entry.job.id)}
            onDragStart={e => handleDragStart(e, entry.job.id)}
            onDragEnd={handleDragEnd}
          >
            <JobCard
              job={entry.job}
              onClick={onJobClick}
              flow={flows?.get(entry.job.id)}
              onStageChange={onStageChange && movable(entry.job.id) ? (j, s) => onStageChange(j.id, s) : undefined}
              skippedStages={skipped?.get(entry.job.id)}
              lateDays={lateDays?.get(entry.job.id)}
              stepDue={stepDues?.get(entry.job.id) ?? null}
              isDragging={draggingId === entry.job.id}
            />
          </div>
        )
      })}
    </AnimatePresence>
  )

  return (
    // The 2026 look: one rounded column (the theme's column colour) holds its
    // header and its cards; the drop zone is the column's lower part. A
    // column is 240 px at least; when the columns fit they grow to fill the
    // row (its min-w-full), and when they don't the board scrolls.
    <div ref={columnRef} onDragOver={handleDragOver} onDragLeave={handleDragLeave} onDrop={handleDrop}
      className={`board-col flex flex-col flex-shrink-0 rounded-panel bg-column p-2 transition-opacity ${closed ? 'opacity-40 grayscale' : ''} ${full ? 'w-full' : wide ? 'min-w-[500px] w-[500px]' : 'w-[240px] flex-grow'}`}
      aria-disabled={closed || undefined} data-board-column={stage.key}>
      {/* ── Column header ── */}
      {/* The stage's dot from stage.hex, not a Tailwind class — a user-picked
          colour can never be a class, so it stays right when a stage is
          recoloured in Settings. */}
      <div className={`board-col-head flex items-center justify-between gap-2 px-2 pt-1.5 ${empty ? 'pb-1' : 'pb-2.5'}`}>
        <div className="flex items-center gap-2 min-w-0">
          <StageDot hex={stage.hex} />
          <div className="flex flex-col leading-tight min-w-0">
            <span className="font-bold text-[17px] text-ink truncate">{stage.label}</span>
            {totalCount !== undefined && (
              <span className="text-[11px] text-ink-soft font-normal">{t('board.thisWeekTotal', { totalCount })}</span>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1 flex-shrink-0">
          {/* How done cards look (Full, Compact, Custom): this person's choice on this device. */}
          {wide && <DoneViewChooser sample={entries.find(e => e.type === 'job')?.job ?? null} />}
          {/* Week navigation (Valmis only) */}
          {weekLabel && (
            <>
              <button onClick={onPrevWeek} className="p-0.5 rounded hover:bg-bg-card text-ink-muted hover:text-ink transition-colors" aria-label={t('calendarView.previousWeek')}>
                <ChevronLeft size={14} />
              </button>
              <button
                onClick={!isCurrentWeek ? onThisWeek : undefined}
                className={`text-[11px] font-mono px-1.5 py-0.5 rounded transition-colors ${
                  isCurrentWeek
                    ? 'text-ink-soft cursor-default'
                    : 'text-accent-dark hover:bg-bg-card cursor-pointer'
                }`}
              >
                {weekLabel}
              </button>
              <button onClick={onNextWeek} className="p-0.5 rounded hover:bg-bg-card text-ink-muted hover:text-ink transition-colors" aria-label={t('calendarView.nextWeek')}>
                <ChevronRight size={14} />
              </button>
            </>
          )}

          <span className="inline-flex h-6 min-w-6 items-center justify-center rounded-full bg-bg-card px-1.5 text-xs font-bold text-ink-soft tabular-nums ml-1">
            {jobCount}
          </span>
        </div>
      </div>

      {/* The Done column's search, part of its header. */}
      {wide && (
        <div className="board-col-search px-1 pb-2">
          <DoneSearchField value={doneQuery} onChange={setDoneQuery} />
        </div>
      )}

      {/* ── Cards. The whole column takes a drop, so an empty one can stay short. ── */}
      <div
        className={`board-col-zone flex-1 ${empty ? (isDragOver ? 'min-h-[72px]' : '') : 'min-h-[200px]'} rounded-card transition-colors duration-150
          ${wide ? 'flex flex-col' : full ? 'grid gap-2.5 content-start grid-cols-[repeat(auto-fill,minmax(236px,1fr))]' : 'flex flex-col gap-2.5'}
          ${closed ? 'cursor-not-allowed' : isDragOver ? 'bg-accent-light ring-2 ring-accent/30' : ''}`}
      >
        {closed && (
          <p className={`board-col-empty rounded-lg border border-dashed border-ink-faint/40 px-2 py-3 text-center text-xs font-medium text-ink-soft ${wide ? 'col-span-2' : ''}`}>
            {t('workflow.offForThisJob')}
          </p>
        )}
        {wide
          ? <DoneEntries entries={entries} query={doneQuery} onJobClick={onJobClick} cardsOf={cardsOf} full={full}
              draggable={job => movable(job.id)}
              onDragStart={(e, job) => handleDragStart(e, job.id)} onDragEnd={handleDragEnd} />
          : cardsOf(entries)}

        {empty && !isDragOver && !closed && (
          <p className="board-col-empty px-2 pb-1.5 text-xs text-ink-soft" data-board-column-empty>{t('board.empty')}</p>
        )}
      </div>
    </div>
  )
}

/**
 * The Done column's cards: the board's own (Full, the default) or the
 * person's Compact or Custom view (DoneCard.tsx). A click opens the job either
 * way, and a card drags back as before.
 */
function DoneEntries({ entries, query, onJobClick, cardsOf, draggable, onDragStart, onDragEnd, full = false }: {
  entries: BoardEntry[]
  full?: boolean
  query: string
  onJobClick: (job: Job) => void
  cardsOf: (list: readonly BoardEntry[]) => React.ReactNode
  draggable: (job: Job) => boolean
  onDragStart: (e: React.DragEvent, job: Job) => void
  onDragEnd: () => void
}) {
  const [choice] = useDoneChoice()
  const shown = useDoneSearch(entries, query)
  if (query.trim() && shown.length === 0) {
    return <p className="board-col-empty py-6 text-center text-xs text-ink-soft" data-done-no-match>{t('doneCards.noMatch')}</p>
  }
  if (choice.view === 'full') return <div className={`grid gap-2.5 content-start ${full ? 'grid-cols-[repeat(auto-fill,minmax(236px,1fr))]' : 'grid-cols-2'}`} data-done-list="full">{cardsOf(shown)}</div>
  return <DoneCardList choice={choice} jobs={shown.filter(e => e.type === 'job').map(e => e.job)} onJobClick={onJobClick}
    draggable={draggable} onDragStart={onDragStart} onDragEnd={onDragEnd} />
}
