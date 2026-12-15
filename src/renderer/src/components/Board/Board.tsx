import { useMemo, useState } from 'react'
import { FreeStepsBoard, FreeStepsFilters, FreeStepsOpen, type FreeStepsFilterState } from '../flow/FreeSteps'
import { Loader2 } from 'lucide-react'
import { JobsHeader, type JobsMode } from './JobsHeader'
import { CardPeople } from './JobCard'
import { FilterChip } from '../ui/FilterChip'
import { useClinicProfiles } from '../../hooks/useClinicProfiles'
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
  /** The Jobs page's view (JobsHeader): the board, Free steps, or the Done column alone. */
  mode: Exclude<JobsMode, 'table'>
  /** The views offered in the header, and a pick (App: 'table' opens the table). */
  modes: readonly JobsMode[]
  onMode: (mode: JobsMode) => void
  onJobClick: (job: Job) => void
  /** Absent: the jobs are read only here (no Edit jobs) — nothing drags, no stage arrows. */
  onStageChange?: (jobId: string, stage: StageKey) => void
  onRevisionStageChange?: (jobId: string, revId: string, stage: StageKey) => void
  onRevisionClick?: (job: Job, revId: string) => void
  /** One step only (Overview's Production card): its column alone, and a chip to show every step again. */
  stageFilter?: string | null
  onStageFilter?: (key: string | null) => void
}

export function Board({
  jobs: allJobs, loading, mode, modes, onMode, onJobClick, onStageChange, onRevisionStageChange, onRevisionClick,
  stageFilter = null, onStageFilter,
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
  const freeMode = mode === 'free'
  const [freeJob, setFreeJob] = useState<string | null>(null)
  const [freeFilters, setFreeFilters] = useState<FreeStepsFilterState>({ filter: 'all', onlyMyRate: false })
  const openFree = (jobId: string | null) => { setFreeJob(jobId); onMode('free') }
  // The cards' avatars: the clinic's people, read once for all the cards.
  const { data: profiles = [] } = useClinicProfiles()
  const people = useMemo(() => new Map(profiles.map(p => [p.id, p.full_name?.trim() || p.username?.trim() || ''] as const)), [profiles])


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

  const pickMode = (m: JobsMode) => { if (m !== 'free') setFreeJob(null); onMode(m) }
  // The header's chips: Free steps' filters, or the treatment plans' jobs that need setting up.
  const focused = mode === 'board' && stageFilter ? stages.find(s => s.key === stageFilter && s.key !== doneStageKey) : undefined
  const actions = focused ? (
    <span className="flex items-center gap-2" data-board-stage-filter={focused.key}>
      <FilterChip pressed onClick={() => onStageFilter?.(null)} data="stage">{t('board.stageFilter', { label: focused.label })}</FilterChip>
      <FilterChip pressed={false} onClick={() => onStageFilter?.(null)}>{t('board.stageFilterOff')}</FilterChip>
    </span>
  ) : freeMode ? (
    <FreeStepsFilters value={freeFilters} onChange={setFreeFilters} jobId={freeJob} jobs={allJobs} onClearJob={() => setFreeJob(null)} />
  ) : (needSetup.length > 0 || planOnly) ? (
    <span className="flex items-center gap-2" data-board-plan-filter>
      <FilterChip pressed={planOnly} onClick={() => setPlanOnly(v => !v)} data="plan-jobs">
        <span data-board-plan-jobs>{t('board.planJobsFilter')} · {needSetup.length}</span>
      </FilterChip>
      {planOnly && <FilterChip pressed={false} onClick={() => setPlanOnly(false)}>{t('board.planJobsFilterOff')}</FilterChip>}
    </span>
  ) : undefined
  const doneStage = stages.find(s => s.key === doneStageKey)
  // The 2026 look (docs/design/2026-look/01): Done is a view of its own; the
  // board shows the open steps. A card's last arrow still finishes its job.
  const shownStages = mode === 'done' ? (doneStage ? [doneStage] : [])
    : focused ? [focused]
    : stages.filter(s => s.key !== doneStageKey)

  return (
    <div className="flex h-full flex-col">
      <JobsHeader mode={mode} modes={modes} onMode={pickMode} actions={actions} />
      {loading ? (
        <div className="flex flex-1 items-center justify-center">
          <Loader2 className="animate-spin text-page-ink" size={32} />
        </div>
      ) : (
      // The board scrolls; each column is as tall as its own cards (the 2026 look).
      <div className="min-h-0 flex-1 overflow-auto px-7 pb-6" data-board-top>
      {freeMode ? (
        <FreeStepsBoard jobs={allJobs} jobId={freeJob} filters={freeFilters}
          onOpenJob={id => { const j = allJobs.find(x => x.id === id); if (j) onJobClick(j) }} />
      ) : (
      <FreeStepsOpen.Provider value={openFree}>
      <CardPeople.Provider value={people}>
      <div className={`flex items-start gap-3.5 ${mode === 'done' || focused ? '' : 'w-max min-w-full'}`} data-board-row>
      {shownStages.map((stage) => (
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
          // The Done view, or one step shown alone (Overview's Production card): the page's width, cards in a grid.
          full={mode === 'done' || !!focused}
          totalCount={stage.key === doneStageKey ? totalDone : undefined}
          weekLabel={stage.key === doneStageKey ? weekLabel : undefined}
          isCurrentWeek={stage.key === doneStageKey ? isCurrentWeek : undefined}
          onPrevWeek={stage.key === doneStageKey ? () => setWeekOffset(o => o - 1) : undefined}
          onNextWeek={stage.key === doneStageKey ? () => setWeekOffset(o => o + 1) : undefined}
          onThisWeek={stage.key === doneStageKey ? () => setWeekOffset(0) : undefined}
        />
      ))}
      </div>
      </CardPeople.Provider>
      </FreeStepsOpen.Provider>
      )}
      </div>
      )}
    </div>
  )
}
