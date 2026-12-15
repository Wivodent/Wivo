import { useEffect, useMemo, useState, type CSSProperties } from 'react'
import {
  Cpu, Euro, FileText, Activity, Clock, Package, CalendarCheck, CalendarClock, Briefcase, Zap, AlertTriangle,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { format, parseISO, isValid, isSameDay, subDays, isAfter, startOfDay } from 'date-fns'
import type { Job } from '../../types/job'
import type { ViewMode } from '../../types/view'
import { usePipeline } from '../../context/PipelineContext'
import { usePatients } from '../../hooks/usePatients'
import { useVisits } from '../../hooks/useVisits'
import { useSettings } from '../../stores/useSettings'
import { usePayments, useInvoices } from '../../hooks/useInvoices'
import { jobPaymentState, jobsPaymentTotals } from '../../lib/jobPayments'
import { openDeadlines, type Deadline } from '../../lib/deadlines'
import { useAuth } from '../../context/AuthContext'
import { usePermissions } from '../../hooks/usePermissions'
import { DayTimeline } from './DayTimeline'
import { PageHeader } from '../ui/PageHeader'
import { StageDot } from '../ui/StageDot'
import { WivoIcon } from '../icons/WivoIcon'
import { periodMetrics, unitSplitLabel, teethSplitLabel } from '../../lib/periodMetrics'
import { weeklyJobs, weeklyOutstanding, productionPipeline, hasSignal } from '../../lib/overviewSeries'
import {
  AllClear, Illustration, KpiTile, MiniBars, MiniLine, Panel, ProductionCard, SplitBar, StripPart, Trend,
} from './OverviewParts'
import { t, dateLocale } from '@/lib/i18n'

interface OverviewViewProps {
  /**
   * The jobs to describe. This is the SEARCH-FILTERED list — typing in the
   * global search narrows every number on this page, which is why `searchActive`
   * exists: a card headed "kogu aeg" while showing four matching rows is a
   * total nobody can check, and the scope label is the only thing that can say
   * so. Every job in the clinic when the box is empty.
   */
  jobs: Job[]
  /** True while the global search box has text in it. */
  searchActive?: boolean
  loading: boolean
  onJobClick: (job: Job, revisionId?: string) => void
  onNewJob?: () => void
  onNavigate: (v: ViewMode) => void
  /**
   * A step of the Production card was clicked: the Jobs board, filtered to it
   * (the done step: the Done view). Absent where the board is not this
   * person's or clinic's.
   */
  onOpenStage?: (stageKey: string) => void
}

const toothCount = (s: string | null | undefined) =>
  s ? s.split(',').filter(part => part.trim()).length : 0

// Revision teeth, including the legacy rev_hambad field on imported rows
const revTeeth = (j: Job) => {
  const revs = j.revisions ?? []
  return revs.length === 0
    ? toothCount(j.rev_hambad)
    : revs.reduce((n, r) => n + toothCount(r.hambad), 0)
}

function greeting(h: number): string {
  if (h < 5) return t('overview.hello')
  if (h < 11) return t('overview.goodMorning')
  if (h < 17) return t('overview.goodAfternoon')
  return t('overview.goodEvening')
}

/** Teeth produced: the app's own crown outline (Lucide has no tooth). */
const ToothIcon = ({ size, style }: { size?: number; style?: CSSProperties }) => <WivoIcon name="crown" size={size} style={style} />

/** The KPI tiles' icon colours: the theme's teal, a calm blue, the tooth's green, money owed in the late colour. */
const TINT = {
  jobs: 'rgb(var(--c-badge))',
  due: '#3b82f6',
  teeth: '#16a37f',
  money: 'rgb(var(--c-late-ink))',
}

/**
 * Overview v2 (Kevin 2026-12-15, docs/design/2026-look/overview-v2): the
 * greeting, the four KPI tiles with their small pictures, the Production
 * pipeline, Today's plan, Due today beside Recent activity, the bottom strip.
 * Every number and picture is real data; where there is none, there is none.
 */
export function OverviewView({ jobs, searchActive = false, loading, onJobClick, onNavigate, onOpenStage }: OverviewViewProps) {
  // What the numbers below actually cover. No date filter anywhere on this page
  // — "kogu aeg" is the literal truth — but the search box silently reduces the
  // set, and a card that keeps claiming "kogu aeg" while it does is lying.
  const scopeLabel = searchActive ? t('overview.searchResults') : t('overview.allTime')
  const perms = usePermissions()
  const money = perms.can('payments.read')
  // A link to a page this clinic or person cannot open is not shown at all.
  const linkTo = (place: 'calendar' | 'board' | 'table') =>
    perms.sees(place) && (place === 'calendar' || settings.laboriRezhiim) ? () => onNavigate(place) : undefined
  const { stages, stageMap, doneStageKey } = usePipeline()
  const { data: patients = [] } = usePatients()
  const { settings } = useSettings()
  // Only in WivoDental / WivoX. A laboratory books no patients, so in WivoLab
  // the rail stays exactly what it was: job deadlines and nothing else.
  const { data: allVisits = [] } = useVisits()
  const visits = settings.kliinilineRezhiim ? allVisits : []

  // Ticks once a minute so the current-time indicator actually moves
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 60_000)
    return () => clearInterval(timer)
  }, [])

  const [day, setDay] = useState(() => startOfDay(new Date()))
  const { data: allPayments = [] } = usePayments()
  // Money reaches a job two ways — straight onto it, or through an invoice it
  // is a line on. Without the invoices this total counts only the first.
  const { data: allInvoices = [] } = useInvoices()

  // Ülevaade is deliberately ALL-TIME: it is the front door, not a report.
  // It used to compute `jobs.length` inline with no filter and no label, so its
  // 46 tööd read as a third opinion about "this month" next to Tootmine's 15.
  // Same aggregator, range: null, and the scope is now printed on the tiles.
  const allTime = useMemo(
    () => periodMetrics({ jobs, range: null },
      { dateAnchor: 'too', includeChanges: true, moneyConcept: 'kaive' }),
    [jobs],
  )

  const stats = useMemo(() => {
    const weekAgo = subDays(now, 7)
    const twoWeeks = subDays(now, 14)
    const inWindow = (j: Job, from: Date, to: Date) => {
      if (!j.kuupaev) return false
      const d = parseISO(j.kuupaev)
      return isValid(d) && isAfter(d, from) && !isAfter(d, to)
    }

    const thisWeek = jobs.filter(j => inWindow(j, weekAgo, now))
    const lastWeek = jobs.filter(j => inWindow(j, twoWeeks, weekAgo))
    const teethOf = (list: Job[]) =>
      list.reduce((n, j) => n + toothCount(j.hambad) + revTeeth(j), 0)

    // Remakes too, through the same function the rail reads — the panel used to
    // say "Täna tähtajaga töid ei ole" while the timeline beside it drew two.
    const { dueToday, overdue } = openDeadlines(jobs, now, doneStageKey)
    // Through jobsPaymentTotals — the same function the patient page and the
    // job list read. The card used to sum the FULL list price of every job whose
    // legacy `makstud` flag was false, which meant a job with 6800 € owed and
    // 6000 € already received still contributed 6800 €. Money that is in the
    // bank was being reported as money still owed.
    //
    // It also mixed two definitions of "paid" on one card: the € figure went by
    // the flag, the counts underneath by the actual payment rows. So the same
    // eight jobs appeared as "8 osaliselt" AND at full value inside the total.
    const pay = jobsPaymentTotals(jobs, allPayments, allInvoices)

    return {
      total: jobs.length,
      totalDelta: thisWeek.length - lastWeek.length,
      dueToday,
      overdue,
      teeth: teethOf(jobs),
      teethDelta: teethOf(thisWeek) - teethOf(lastWeek),
      // What is genuinely still owed: every job's client total, less what has
      // actually come in against it.
      unpaidTotal: pay.outstanding,
      // The denominator, so the card can be reconciled instead of guessed at.
      // Rahandus answers a narrower question — finished jobs, one period, price
      // only — so the two will never match unless both are stated in full.
      billedTotal: pay.total,
      paidTotal: pay.paid,
      paidCount: jobs.filter(j => jobPaymentState(j, allPayments, allInvoices).settled).length,
      partialCount: pay.partialCount,
      // `unpaidCount` counts every job with anything outstanding, part payments
      // included. The card wants the three groups to be disjoint, so the ones
      // nothing has been received against are what is left after the partials.
      untouchedCount: pay.unpaidCount - pay.partialCount,
      inProduction: jobs.filter(j => j.status !== doneStageKey).length
    }
  }, [jobs, doneStageKey, now, allPayments, allInvoices])

  // The tiles' small pictures and the Production card (lib/overviewSeries: real data only).
  const jobsPerWeek = useMemo(() => weeklyJobs(jobs, now), [jobs, now])
  const owedPerWeek = useMemo(() => (money ? weeklyOutstanding(jobs, allPayments, allInvoices, now) : []), [money, jobs, allPayments, allInvoices, now])
  const pipeline = useMemo(() => productionPipeline(jobs, stages, doneStageKey, now), [jobs, stages, doneStageKey, now])

  // Recent activity, derived from the timestamps we actually have. There is no
  // audit-log table, so this is every event that can be shown truthfully.
  const activity = useMemo(() => {
    type Item = { id: string; ts: string; text: string; icon: LucideIcon; job: Job }
    const items: Item[] = []
    for (const j of jobs) {
      for (const r of j.revisions ?? []) {
        items.push({
          id: `${j.id}:r:${r.id}`, ts: r.ts, job: j, icon: Activity,
          text: t('overview.revisionAdded', { value: j.too ?? j.patsient })
        })
      }
      for (const n of j.markused ?? []) {
        items.push({
          id: `${j.id}:n:${n.id}`, ts: n.ts, job: j, icon: FileText,
          text: t('overview.noteAdded', { value: j.too ?? j.patsient })
        })
      }
      items.push({
        id: `${j.id}:u`, ts: j.updated_at, job: j,
        icon: j.status === doneStageKey ? CalendarCheck : Clock,
        text: j.status === doneStageKey
          ? t('overview.markedDone', { value: j.too ?? j.patsient })
          : `${j.too ?? j.patsient} — ${stageMap[j.status]?.label ?? j.status}`
      })
    }
    return items
      .filter(i => i.ts)
      .sort((a, b) => b.ts.localeCompare(a.ts))
      .slice(0, 6)
  }, [jobs, doneStageKey, stageMap])

  // Machine load — real counts of open jobs per printer. Wivo has no printer
  // connection, so there is no online state or resin level to report.
  const machines = useMemo(() => {
    const counts = new Map<string, number>()
    jobs.filter(j => j.status !== doneStageKey).forEach(j => {
      const m = j.masina?.trim()
      if (m) counts.set(m, (counts.get(m) ?? 0) + 1)
    })
    return [...counts.entries()].sort((a, b) => b[1] - a[1])
  }, [jobs, doneStageKey])

  const { displayName } = useAuth()
  const name = displayName.split(/\s+/)[0]

  // Due today: today's due work; with none due today but some overdue, the overdue
  // instead; the illustration only when nothing is due or overdue (Overview v2, 16).
  const earlierLate = stats.overdue.filter(d => !stats.dueToday.includes(d))
  const dueRows: Deadline[] = stats.dueToday.length > 0 ? stats.dueToday : stats.overdue
  const showingLate = stats.dueToday.length === 0 && stats.overdue.length > 0
  const openStep = onOpenStage && perms.sees('board') && settings.laboriRezhiim ? onOpenStage : undefined

  return (
    <div className="flex-1 overflow-y-auto px-7 pt-6 pb-7 space-y-5">
      {/* ─── Greeting: the page's header (Overview v2, 11) ─────────────────── */}
      {/* page-ink inside PageHeader, not ink: this sits on the page surface. */}
      <PageHeader
        title={`${greeting(now.getHours())}${name ? `, ${name}` : ''}!`}
        subtitle={<span className="block first-letter:uppercase">{format(now, t('overview.eEEEDMMMMYyyy'), { locale: dateLocale })}</span>}
      />

      {/* ─── KPI row (Overview v2, 10) ───────────────────────────────────── */}
      <div className={`grid grid-cols-2 ${money ? 'xl:grid-cols-4' : 'xl:grid-cols-3'} gap-4`} data-overview-kpis>
        <KpiTile
          icon={Briefcase} tint={TINT.jobs}
          label={t('overview.jobsTotal')} scope={scopeLabel}
          value={String(allTime.yksused)}
          visual={hasSignal(jobsPerWeek) ? <MiniBars values={jobsPerWeek.map(p => p.value)} label={t('overview.jobsPerWeek', { n: jobsPerWeek.length })} /> : undefined}
        >
          <Trend delta={stats.totalDelta} label={t('overview.comparedWithLastWeek')} />
          <p className="type-sub text-ink-muted truncate">{unitSplitLabel(allTime)}</p>
        </KpiTile>
        <KpiTile
          icon={CalendarClock} tint={TINT.due}
          label={t('overview.dueToday')}
          value={String(stats.dueToday.length)}
          visual={<Illustration name="calendar" className="ml-auto h-14 w-auto opacity-90" />}
        >
          {stats.overdue.length > 0
            ? <p className="type-sub flex items-center gap-1 font-semibold text-late"><AlertTriangle size={12} aria-hidden="true" />{t('overview.overdueJobIsJobsAre', { stats, overdueCount: stats.overdue.length })}</p>
            : <AllClear />}
        </KpiTile>
        <KpiTile
          icon={ToothIcon} tint={TINT.teeth}
          label={t('overview.teethProduced')} scope={scopeLabel}
          value={String(allTime.hambad)}
          visual={<Illustration name="tooth" className="ml-auto h-14 w-auto" />}
        >
          <Trend delta={stats.teethDelta} label={t('overview.comparedWithLastWeek')} />
          <p className="type-sub text-ink-muted truncate">{teethSplitLabel(allTime)}</p>
        </KpiTile>
        {/* "Maksete seis" said nothing about which way the € pointed, so a big
            red number read as turnover. It is a DEBT: what clients still owe.
            Money: payments.read only (sql/102). */}
        {money && (
          <KpiTile
            icon={Euro} tint={TINT.money}
            label={t('overview.outstanding')} scope={scopeLabel}
            value={`${stats.unpaidTotal.toFixed(2)} €`}
            visual={hasSignal(owedPerWeek) ? <MiniLine values={owedPerWeek.map(p => p.value)} label={t('overview.owedPerWeek', { n: owedPerWeek.length })} /> : undefined}
          >
            <p className="type-sub text-ink-muted">{t('overview.ofTotalValueReceived', { billedTotal: stats.billedTotal.toFixed(2), paidTotal: stats.paidTotal.toFixed(2) })}</p>
            <p className={`type-sub ${stats.untouchedCount + stats.partialCount > 0 ? 'font-semibold text-late' : 'text-ink-muted'}`}>
              {t('overview.paidPartlyUnpaid', { paidCount: stats.paidCount, partialCount: stats.partialCount, untouchedCount: stats.untouchedCount })}
            </p>
          </KpiTile>
        )}
      </div>

      {/* ─── Production: the clinic's steps, right under the tiles ───────── */}
      {loading
        ? <section className="card rounded-panel px-6 py-5"><p className="type-sub text-ink-muted">{t('overview.loading')}</p></section>
        : <ProductionCard pipeline={pipeline}
            onOpenStep={openStep}
            onOpenDone={openStep ? () => openStep(doneStageKey) : undefined}
            onMore={linkTo('board')} />}

      {/* ─── Today's plan (Overview v2, 14) ─────────────────────────────────── */}
      <DayTimeline
        jobs={jobs}
        patients={patients}
        visits={visits}
        day={day}
        onDayChange={setDay}
        now={now}
        onJobClick={onJobClick}
        onOpenCalendar={linkTo('calendar')}
      />

      {/* ─── Due today and Recent activity share the row ───────────────────── */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4 items-stretch">
        <Panel title={t('overviewPage.dueToday')} icon={CalendarCheck} onMore={linkTo('table')} moreLabel={t('overview.seeAllJobs')} data="due">
          {/* What the tile counts, earliest first (lib/deadlines: one definition); one already late in red. */}
          {dueRows.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-3 text-center" data-due-empty>
              <Illustration name="calendar" className="mb-2 h-24 w-auto" />
              <p className="text-[16px] font-bold text-ink">{t('overview.noJobsDueToday')}</p>
              <p className="type-sub text-ink-muted">{t('overview.enjoyYourDay')}</p>
            </div>
          ) : (
            <>
              {showingLate && (
                <p className="type-meta mb-1 flex items-center gap-1 font-semibold text-late" data-due-late-heading>
                  <AlertTriangle size={12} aria-hidden="true" />{t('overview.noneDueTodayOverdue', { n: stats.overdue.length })}
                </p>
              )}
              <ul className="divide-y divide-line" data-due-today="">
                {dueRows.slice(0, 5).map(row => {
                  const j = row.job
                  const d = parseISO(row.at)
                  const late = stats.overdue.includes(row)
                  return (
                    <li key={row.key}>
                      {/* A row: who and the code, the step with its dot, the time (a date too, when it is not today). */}
                      <button
                        onClick={() => onJobClick(j, row.rev?.id)}
                        className="w-full text-left flex items-center gap-3 hover:bg-bg-sidebar rounded-lg -mx-1.5 px-1.5 py-1.5 transition-colors"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="text-[14px] font-semibold text-ink truncate">{row.label}</p>
                          <p className="type-meta font-normal text-ink-muted truncate">
                            {[j.job_code, j.patsient !== row.label ? j.patsient : null, j.materjal].filter(Boolean).join(' · ')}
                          </p>
                        </div>
                        <span className="flex min-w-0 max-w-[40%] items-center gap-1.5 text-[13px] font-semibold text-ink">
                          <StageDot hex={stageMap[row.status]?.hex} />
                          <span className="truncate">{stageMap[row.status]?.label ?? row.status}</span>
                        </span>
                        <span className={`flex-shrink-0 text-right text-sm font-bold tabular-nums ${showingLate ? 'w-[88px]' : 'w-12'} ${late ? 'text-late' : 'text-ink'}`}>
                          {d && isValid(d) ? (isSameDay(d, now) ? format(d, 'HH:mm') : format(d, 'dd.MM HH:mm')) : '—'}
                        </span>
                      </button>
                    </li>
                  )
                })}
              </ul>
              {/* Late from earlier days, while today's list is shown: said, not hidden. */}
              {!showingLate && earlierLate.length > 0 && (
                <p className="type-meta mt-2 flex items-center gap-1 font-semibold text-late" data-due-earlier-late>
                  <AlertTriangle size={12} aria-hidden="true" />{t('overview.overdueEarlier', { n: earlierLate.length })}
                </p>
              )}
            </>
          )}
        </Panel>

        <Panel title={t('overviewPage.activity')} icon={Zap} onMore={linkTo('table')} moreLabel={t('overview.seeAllJobs')} data="activity">
          {activity.length === 0 ? (
            <p className="type-sub text-ink-muted">{t('overview.noActivity')}</p>
          ) : (
            <ul className="divide-y divide-line">
              {activity.map(({ id, ts, text, icon: Icon, job }) => {
                const d = ts ? parseISO(ts) : null
                return (
                  <li key={id}>
                    <button
                      onClick={() => onJobClick(job)}
                      className="w-full text-left flex items-center gap-3 hover:bg-bg-sidebar rounded-lg -mx-1.5 px-1.5 py-2 transition-colors"
                    >
                      <span className="w-8 h-8 rounded-full bg-accent-light flex items-center justify-center flex-shrink-0">
                        <Icon size={14} className="text-accent-dark" aria-hidden="true" />
                      </span>
                      <span className="text-[14px] text-ink truncate flex-1">{text}</span>
                      <span className="type-meta text-ink-muted flex-shrink-0 tabular-nums">
                        {d && isValid(d)
                          ? isSameDay(d, now) ? t('overview.todayHHMm', { format, d }) : format(d, 'dd.MM HH:mm')
                          : '—'}
                      </span>
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
        </Panel>
      </div>

      {/* ─── The bottom strip (Overview v2, 17) ────────────────────────────── */}
      <div className="card rounded-panel px-6 py-4 grid grid-cols-2 md:grid-cols-4 gap-y-4 md:divide-x md:divide-line" data-overview-strip>
        <StripPart
          icon={Cpu} label={t('overview.machines')}
          value={machines.length > 0
            ? machines.map(([m, n]) => `${m} (${n})`).join(' · ')
            : t('overview.noMachineAssigned')}
          sub={t('overview.jobsInProgressPerMachine')}
        />
        <StripPart
          icon={Package} label={t('overview.materials')}
          value={t('overview.materialMaterials', { settings, keysCount: Object.keys(settings.materialPrices).length })}
          sub={t('overview.inThePriceListSettingsPrices')}
        />
        <StripPart
          icon={Activity} label={t('overview.inProduction')}
          value={t('overview.inProgressJobJobs', { stats, inProduction: stats.inProduction })}
          sub={t('overview.done', { value: stats.total - stats.inProduction })}
        >
          <SplitBar a={stats.inProduction} b={stats.total - stats.inProduction}
            label={t('overview.inProgressVsDone', { a: stats.inProduction, b: stats.total - stats.inProduction })} />
        </StripPart>
        <StripPart
          icon={CalendarCheck} label={t('overview.todaySDueDates')}
          value={t('overview.jobJobs3', { stats, dueTodayCount: stats.dueToday.length })}
          sub={`Wivo v${__APP_VERSION__}`}
        />
      </div>
    </div>
  )
}
