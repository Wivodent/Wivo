import { useState } from 'react'
import { FreeStepsBoard, FreeStepsModeButton, FreeStepsOpen } from '../flow/FreeSteps'
import { Loader2, ChevronLeft, ChevronRight } from 'lucide-react'
import { startOfWeek, endOfWeek, addWeeks, parseISO, isWithinInterval, format } from 'date-fns'
import type { Job, StageKey, Revision } from '../../types/job'
import { jobPeriodDate } from '../../types/job'
import { revisionPeriodDate } from '../../lib/periodMetrics'
import { usePipeline } from '../../context/PipelineContext'
import { BoardColumn } from './BoardColumn'
import { t, dateLocale } from '@/lib/i18n'
import { useJobActivityLive } from '../../hooks/useJobActivity'
import { closedStagesFor, useSkippedStages } from '../../lib/jobStages'
import { useBoardFlows, movableOnBoard } from '../../lib/jobFlow'
import { useOldJobDues, jobStepDue } from '../../lib/stepDues'
import { useReadyEstimates } from '../../lib/stepTimes'
import { lateDaysOf } from '@shared/schedule/readyEstimate'
import { usePermissions } from '../../hooks/usePermissions'
import { usePlanJobs } from '../../hooks/useTreatmentPlans'
import { planJobNeedsSetup } from '@shared/plan'

// ── Discriminated union for board entries ─────────────────────────────────────
export type BoardEntry =
  | { type: 'job'; job: Job }
  | { type: 'rev'; job: Job; rev: Revision; revNum: number }

interface BoardProps {
  jobs: Job[]
  loading: boolean
  onJobClick: (job: Job) => void
  /** Absent: the jobs are read only here (no Edit jobs) — nothing drags, no stage arrows. */
  onStageChange?: (jobId: string, stage: StageKey) => void
  onRevisionStageChange?: (jobId: string, revId: string, stage: StageKey) => void
  onRevisionClick?: (job: Job, revId: string) => void
}

export function Board({
  jobs: allJobs, loading, onJobClick, onStageChange, onRevisionStageChange, onRevisionClick,
}: BoardProps) {
  // The cards' "new activity" marks, refreshed from every computer (sql/136).
  useJobActivityLive()
  const [weekOffset, setWeekOffset] = useState(0)
  const { stages, doneStageKey } = usePipeline()
  // T5 (sql/200): "From treatment plans · needs setup": a plan's open job with no person, due date or shade yet.
  const planLinks = usePlanJobs()
  const needSetup = allJobs.filter(j => j.status !== doneStageKey && planLinks.data?.has(j.id) && planJobNeedsSetup(j))
  const [planOnly, setPlanOnly] = useState(false)
  const jobs = planOnly ? needSetup : allJobs
  const [draggingId, setDraggingId] = useState<string | null>(null)
  // Free steps mode (sql/213, 2.5.0): a column per kind of step, a card per free step; a job's chip opens it for that job.
  const [freeMode, setFreeMode] = useState(false)
  const [freeJob, setFreeJob] = useState<string | null>(null)
  const openFree = (jobId: string | null) => { setFreeJob(jobId); setFreeMode(true) }


  const baseDate  = addWeeks(new Date(), weekOffset)
  const weekStart = startOfWeek(baseDate, { weekStartsOn: 1 })
  const weekEnd   = endOfWeek(baseDate,   { weekStartsOn: 1 })
  const weekFmt   = t('board.dMMM')
  const weekLabel = `${format(weekStart, weekFmt, { locale: dateLocale })} – ${format(weekEnd, weekFmt, { locale: dateLocale })}`
  const isCurrentWeek = weekOffset === 0

  // ── Build per-stage entry lists ─────────────────────────────────────────────
  const byStage: Record<StageKey, BoardEntry[]> =
    Object.fromEntries(stages.map(s => [s.key, []])) as Record<StageKey, BoardEntry[]>

  const totalDone = jobs.filter(j => j.status === doneStageKey).length

  jobs.forEach(job => {
    const revs = job.revisions ?? []

    // Active revisions (not yet in done stage) → each gets its own card
    revs.forEach((rev, i) => {
      const revStage = rev.status ?? stages[0]?.key ?? doneStageKey
      if (revStage !== doneStageKey && byStage[revStage]) {
        byStage[revStage].push({ type: 'rev', job, rev, revNum: i + 1 })
      }
    })

    // Original job card — skip if any active (non-done) revision is shown,
    // because the revision card already represents this job on the board.
    const hasActiveRevCard = revs.some(r => (r.status ?? stages[0]?.key ?? doneStageKey) !== doneStageKey)
    if (hasActiveRevCard) return

    if (job.status === doneStageKey) {
      // Week filter: show if the job OR any completed revision was FINISHED in
      // this week.
      //
      // Was `job.kuupaev` — the day the case ARRIVED. Dragging a job into
      // Valmis therefore made it vanish: it was stamped finished today, but
      // filtered on a date from whenever it came in, which for anything older
      // than a week is not this week. The column says "see nädal" and the badge
      // counts it, so the card simply disappeared with the count going up.
      //
      // jobPeriodDate is the same completion anchor payroll and Rahandus use —
      // valmis_kuupaev, falling back to the deadline, then to arrival.
      const inWeek = (dateStr: string) => {
        try { return isWithinInterval(parseISO(dateStr), { start: weekStart, end: weekEnd }) }
        catch { return false }
      }
      const doneRevDates = revs
        .filter(r => r.status === doneStageKey)
        .map(revisionPeriodDate)
      const appearsThisWeek = inWeek(jobPeriodDate(job)) || doneRevDates.some(inWeek)
      if (byStage[doneStageKey] && appearsThisWeek) {
        byStage[doneStageKey].push({ type: 'job', job })
      }
    } else if (byStage[job.status]) {
      byStage[job.status].push({ type: 'job', job })
    }
  })

  // Sort entries within each stage by deadline (earliest first)
  for (const key of Object.keys(byStage)) {
    byStage[key].sort((a, b) => {
      const da = a.job.valmis_aeg ?? a.job.kuupaev ?? ''
      const db = b.job.valmis_aeg ?? b.job.kuupaev ?? ''
      return da.localeCompare(db)
    })
  }

  // The stages each card's job has switched off, for all the cards at once
  // (one query, live: lib/jobStages useSkippedStages). The arrows step over
  // them, and while a card is dragged they are greyed and take no drop. Not
  // read for someone who moves nothing here.
  const cardJobIds = Object.values(byStage).flatMap(list => list.flatMap(e => e.type === 'job' ? [e.job.id] : []))
  const { data: skipped } = useSkippedStages(onStageChange ? cardJobIds : [])
  // Flow jobs (sql/159): their card names its current steps and is not moved
  // by hand (its nodes are marked done): no arrows, no drag, no drop. A card
  // whose job is not known yet is not moved either (lib/jobFlow movableOnBoard).
  const { data: boardFlows, isError: flowsFailed } = useBoardFlows(cardJobIds)
  const flows = boardFlows?.rows
  const movable = (jobId: string) => movableOnBoard(jobId, boardFlows, flowsFailed)
  // The current step's due date on each open card (sql/190): a flow job's from its rows, an older job's from its dated rows.
  const { data: oldDues } = useOldJobDues(cardJobIds)
  const stepDues = new Map(jobs.filter(j => j.status !== doneStageKey).flatMap(j => {
    const d = jobStepDue(j.status, flows?.get(j.id), oldDues?.get(j.id))
    return d ? [[j.id, d] as const] : []
  }))
  // The ready-date estimate's warning (docs/PLAN-STATS.md part 2, sql/186): owners and admins only,
  // the open jobs' cards (not the done column), in one call.
  const { isOwner, isOrgAdmin } = usePermissions()
  const openCardIds = Object.entries(byStage).filter(([key]) => key !== doneStageKey)
    .flatMap(([, list]) => list.flatMap(e => e.type === 'job' ? [e.job.id] : []))
  const { data: estimates } = useReadyEstimates(openCardIds, isOwner || isOrgAdmin)
  const lateDays = new Map([...(estimates ?? new Map()).entries()].map(([id, e]) => [id, lateDaysOf(e)] as const).filter(([, n]) => n > 0))
  const draggingJob = draggingId ? jobs.find(j => j.id === draggingId) : undefined
  const closed = draggingJob ? closedStagesFor(skipped?.get(draggingJob.id), draggingJob.status) : new Set<string>()

  if (loading) {
    return (
      <div className="flex items-center justify-center h-full">
        <Loader2 className="animate-spin text-page-ink" size={32} />
      </div>
    )
  }

  return (
    // The board scrolls; the row inside it is as tall as its tallest column (at
    // least the window), and every column stretches to that row: a column's
    // background reaches the bottom of its cards (Contrast, 2026-11-30: it
    // stopped at the window's height while the cards went on below it).
    <div className="h-full overflow-auto pb-4 px-4 pt-2">
      <div className="mb-2 flex items-center gap-2 empty:hidden" data-board-top>
        {/* Open steps I may take (sql/213), with my pay for each: the board's Free steps mode. */}
        <FreeStepsModeButton on={freeMode} onToggle={() => { setFreeJob(null); setFreeMode(m => !m) }} />
        {!freeMode && (needSetup.length > 0 || planOnly) && (
          <div className="flex items-center gap-2" data-board-plan-filter>
            <button type="button" aria-pressed={planOnly} onClick={() => setPlanOnly(v => !v)}
              className={planOnly ? 'btn-page-primary py-1.5' : 'btn-on-page py-1.5'} data-board-plan-jobs>
              {t('board.planJobsFilter')} · {needSetup.length}
            </button>
            {planOnly && (
              <button type="button" onClick={() => setPlanOnly(false)} className="btn-on-page py-1.5">{t('board.planJobsFilterOff')}</button>
            )}
          </div>
        )}
      </div>
      {freeMode ? (
        <FreeStepsBoard jobs={allJobs} jobId={freeJob} onClearJob={() => setFreeJob(null)}
          onOpenJob={id => { const j = allJobs.find(x => x.id === id); if (j) onJobClick(j) }} />
      ) : (
      <FreeStepsOpen.Provider value={openFree}>
      <div className="flex gap-3 min-h-full w-max min-w-full" data-board-row>
      {stages.map((stage) => (
        <BoardColumn
          key={stage.key}
          stage={stage}
          entries={byStage[stage.key] ?? []}
          onJobClick={onJobClick}
          onStageChange={onStageChange}
          onRevisionStageChange={onRevisionStageChange}
          onRevisionClick={onRevisionClick}
          onJobDrag={onStageChange ? setDraggingId : undefined}
          skipped={skipped}
          flows={flows}
          movable={movable}
          lateDays={lateDays}
          stepDues={stepDues}
          closed={closed.has(stage.key)}
          wide={stage.key === doneStageKey}
          totalCount={stage.key === doneStageKey ? totalDone : undefined}
          weekLabel={stage.key === doneStageKey ? weekLabel : undefined}
          isCurrentWeek={stage.key === doneStageKey ? isCurrentWeek : undefined}
          onPrevWeek={stage.key === doneStageKey ? () => setWeekOffset(o => o - 1) : undefined}
          onNextWeek={stage.key === doneStageKey ? () => setWeekOffset(o => o + 1) : undefined}
          onThisWeek={stage.key === doneStageKey ? () => setWeekOffset(0) : undefined}
        />
      ))}
      </div>
      </FreeStepsOpen.Provider>
      )}
    </div>
  )
}
