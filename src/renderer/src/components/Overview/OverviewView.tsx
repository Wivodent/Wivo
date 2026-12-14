import { useEffect, useMemo, useState } from 'react'
import {
  ArrowRight, ArrowUp, ArrowDown, Cpu, Euro, FileText, Activity, Clock,
  Package, Smile, CalendarCheck
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import {
  format, parseISO, isValid, isSameDay, isBefore, subDays, isAfter, startOfDay
} from 'date-fns'
import { PieChart, Pie, Cell, ResponsiveContainer } from 'recharts'
import type { Job } from '../../types/job'
import type { ViewMode } from '../../types/view'
import { usePipeline } from '../../context/PipelineContext'
import { usePatients } from '../../hooks/usePatients'
import { useVisits } from '../../hooks/useVisits'
import { useSettings } from '../../stores/useSettings'
import { usePayments, useInvoices } from '../../hooks/useInvoices'
import { jobPaymentState, jobsPaymentTotals } from '../../lib/jobPayments'
import { openDeadlines } from '../../lib/deadlines'
import { useAuth } from '../../context/AuthContext'
import { usePermissions } from '../../hooks/usePermissions'
import { stageChipStyle } from '../../config/pipeline'
import { DayTimeline } from './DayTimeline'
import { PageHeader } from '../ui/PageHeader'
import { StatTile } from '../ui/StatTile'
import { StageDot } from '../ui/StageDot'
import { periodMetrics, unitSplitLabel, teethSplitLabel } from '../../lib/periodMetrics'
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

export function OverviewView({ jobs, searchActive = false, loading, onJobClick, onNewJob, onNavigate }: OverviewViewProps) {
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
      wip: stages.map(s => ({
        name: s.label,
        hex: s.hex,
        count: jobs.filter(j => j.status === s.key).length
      })),
      inProduction: jobs.filter(j => j.status !== doneStageKey).length
    }
  }, [jobs, stages, doneStageKey, now, allPayments, allInvoices])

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

  return (
    <div className="flex-1 overflow-y-auto px-7 pt-6 pb-7 space-y-5">
      {/* ─── Greeting: the page's header (the 2026 look, 04) ───────────────── */}
      {/* page-ink inside PageHeader, not ink: this sits on the page surface. */}
      <PageHeader
        title={`${greeting(now.getHours())}${name ? `, ${name}` : ''}!`}
        subtitle={<span className="block first-letter:uppercase">{format(now, t('overview.eEEEDMMMMYyyy'), { locale: dateLocale })}</span>}
      />

      {/* ─── KPI row ──────────────────────────────────────────────────────── */}
      <div className={`grid grid-cols-2 ${money ? 'xl:grid-cols-4' : 'xl:grid-cols-3'} gap-4`} data-overview-kpis>
        <Kpi
          label={t('overview.jobsTotal')} scope={scopeLabel}
          value={String(allTime.yksused)} icon={FileText}
          note={unitSplitLabel(allTime)}
          delta={stats.totalDelta} deltaLabel={t('overview.comparedWithLastWeek')}
        />
        <Kpi
          label={t('overview.dueToday')} value={String(stats.dueToday.length)} icon={CalendarCheck}
          note={
            stats.overdue.length > 0
              ? t('overview.overdueJobIsJobsAre', { stats, overdueCount: stats.overdue.length })
              : stats.dueToday.length === 0
                ? t('overview.goodWorkEveryDueDateHas')
                : undefined
          }
          noteDanger={stats.overdue.length > 0}
        />
        <Kpi
          label={t('overview.teethProduced')} scope={scopeLabel}
          value={String(allTime.hambad)} icon={Smile}
          note={teethSplitLabel(allTime)}
          delta={stats.teethDelta} deltaLabel={t('overview.comparedWithLastWeek')}
        />
        {/* "Maksete seis" said nothing about which way the € pointed, so a big
            red number read as turnover. It is a DEBT: what clients still owe.
            Money: payments.read only (sql/102). */}
        {money && <Kpi
          label={t('overview.outstanding')} scope={scopeLabel}
          value={`${stats.unpaidTotal.toFixed(2)} €`} icon={Euro}
          tint="rgb(var(--c-late-ink))"
          sub={t('overview.ofTotalValueReceived', { billedTotal: stats.billedTotal.toFixed(2), paidTotal: stats.paidTotal.toFixed(2) })}
          note={t('overview.paidPartlyUnpaid', { paidCount: stats.paidCount, partialCount: stats.partialCount, untouchedCount: stats.untouchedCount })}
          noteDanger={stats.untouchedCount + stats.partialCount > 0}
        />}
      </div>

      {/* ─── Hero ─────────────────────────────────────────────────────────── */}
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

      {/* ─── Three cards ──────────────────────────────────────────────────── */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4 items-stretch">
        <Panel title={t('overviewPage.jobStatus')} onMore={linkTo('board')} moreLabel={t('overview.seeAllJobs')}>
          {loading ? (
            <p className="text-sm text-ink-muted">{t('overview.loading')}</p>
          ) : (
            <div className="flex items-center gap-4">
              <div className="relative w-[130px] h-[130px] flex-shrink-0">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={stats.wip.filter(w => w.count > 0)}
                      dataKey="count"
                      innerRadius={44}
                      outerRadius={62}
                      paddingAngle={2}
                      stroke="none"
                    >
                      {stats.wip.filter(w => w.count > 0).map(w => (
                        <Cell key={w.name} fill={w.hex} />
                      ))}
                    </Pie>
                  </PieChart>
                </ResponsiveContainer>
                <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                  <span className="text-xl font-bold text-ink leading-none">{stats.total}</span>
                  <span className="text-[10px] text-ink-muted">{t('overview.jobJobs2', { stats })}</span>
                </div>
              </div>
              <ul className="flex-1 min-w-0 space-y-1">
                {stats.wip.map(w => (
                  <li key={w.name} className="flex items-center gap-2 text-xs">
                    <span className="w-2 h-2 rounded-full flex-shrink-0" style={{ backgroundColor: w.hex }} />
                    <span className="text-ink-muted truncate">{w.name}</span>
                    <span className="ml-auto font-semibold text-ink tabular-nums">{w.count}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </Panel>

        <Panel title={t('overviewPage.dueToday')} onMore={linkTo('table')} moreLabel={t('overview.seeAllJobs')}>
          {/* What the tile counts, earliest first (lib/deadlines: one definition); one already late in red. */}
          {stats.dueToday.length === 0 ? (
            <p className="text-sm text-ink-muted">{t('overview.noJobsDueToday')}</p>
          ) : (
            <ul className="divide-y divide-line" data-due-today="">
              {stats.dueToday.slice(0, 4).map(row => {
                const j = row.job
                const d = parseISO(row.at)
                const late = stats.overdue.includes(row)
                return (
                  <li key={row.key}>
                    {/* A row of the 2026 look (04): who and the code, the step with its dot, the time. */}
                    <button
                      onClick={() => onJobClick(j, row.rev?.id)}
                      className="w-full text-left flex items-center gap-3 hover:bg-bg-sidebar rounded-lg -mx-1.5 px-1.5 py-1.5 transition-colors"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="text-[15px] font-semibold text-ink truncate">{row.label}</p>
                        <p className="text-xs text-ink-muted truncate">
                          {[j.job_code, j.patsient !== row.label ? j.patsient : null, j.materjal].filter(Boolean).join(' · ')}
                        </p>
                      </div>
                      <span className="flex min-w-0 max-w-[40%] items-center gap-1.5 text-[13px] font-semibold text-ink">
                        <StageDot hex={stageMap[row.status]?.hex} />
                        <span className="truncate">{stageMap[row.status]?.label ?? row.status}</span>
                      </span>
                      <span className={`w-12 flex-shrink-0 text-right text-sm font-bold tabular-nums ${late ? 'text-late-ink' : 'text-ink'}`}>
                        {d && isValid(d) ? format(d, 'HH:mm') : '—'}
                      </span>
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
        </Panel>

        <Panel title={t('overviewPage.activity')} onMore={linkTo('table')} moreLabel={t('overview.seeAllJobs')}>
          {activity.length === 0 ? (
            <p className="text-sm text-ink-muted">{t('overview.noActivity')}</p>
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
                      <span className="w-8 h-8 rounded-lg border border-line bg-bg-card flex items-center justify-center flex-shrink-0">
                        <Icon size={14} className="text-accent" aria-hidden="true" />
                      </span>
                      <span className="text-sm text-ink truncate flex-1">{text}</span>
                      <span className="text-xs text-ink-muted flex-shrink-0 tabular-nums">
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

      {/* ─── Bottom status bar ────────────────────────────────────────────── */}
      <div className="card rounded-panel px-6 py-4 grid grid-cols-2 md:grid-cols-4 gap-4 divide-x divide-line">
        <Status
          icon={Cpu} label={t('overview.machines')}
          value={machines.length > 0
            ? machines.map(([m, n]) => `${m} (${n})`).join(' · ')
            : t('overview.noMachineAssigned')}
          sub={t('overview.jobsInProgressPerMachine')}
        />
        <Status
          icon={Package} label={t('overview.materials')}
          value={t('overview.materialMaterials', { settings, keysCount: Object.keys(settings.materialPrices).length })}
          sub={t('overview.inThePriceListSettingsPrices')}
        />
        <Status
          icon={Activity} label={t('overview.inProduction')}
          value={t('overview.inProgressJobJobs', { stats, inProduction: stats.inProduction })}
          sub={t('overview.done', { value: stats.total - stats.inProduction })}
        />
        <Status
          icon={CalendarCheck} label={t('overview.todaySDueDates')}
          value={t('overview.jobJobs3', { stats, dueTodayCount: stats.dueToday.length })}
          sub={`Wivo v${__APP_VERSION__}`}
        />
      </div>
    </div>
  )
}

// ─── Small building blocks ─────────────────────────────────────────────────
/**
 * Overview's KPI: the shared tile (ui/StatTile, the 2026 look), with this
 * page's own lines under the number: the week's change and a warning.
 */
function Kpi({ label, value, icon, tint, delta, deltaLabel, note, noteDanger, scope, sub }: {
  label: string
  value: string
  icon: LucideIcon
  /** The icon's colour (a CSS colour); the theme's accent when not given. */
  tint?: string
  delta?: number
  deltaLabel?: string
  note?: string
  noteDanger?: boolean
  /** "kogu aeg", "see kuu"… An unlabelled total is a total nobody can check. */
  scope?: string
  /** The denominator. A money figure with nothing to divide by cannot be checked
   *  against any other screen, which is exactly how "45 285 €" turned into a
   *  half-hour of trying to reconcile it with Rahandus. */
  sub?: string
}) {
  return (
    <StatTile icon={icon} label={label} value={value} accent={tint} scope={scope} sub={sub}>
      {delta !== undefined && deltaLabel && (
        <p className="flex items-center gap-1 text-[12px]">
          {delta === 0 ? (
            <span className="text-ink-muted truncate">{t('overview.noChange')} {deltaLabel}</span>
          ) : (
            <>
              {delta > 0
                ? <ArrowUp size={11} className="text-ok flex-shrink-0" aria-hidden="true" />
                : <ArrowDown size={11} className="text-late-ink flex-shrink-0" aria-hidden="true" />}
              <span className={`font-semibold ${delta > 0 ? 'text-ok' : 'text-late-ink'}`}>
                {Math.abs(delta)}
              </span>
              <span className="text-ink-muted truncate">{deltaLabel}</span>
            </>
          )}
        </p>
      )}
      {note && (
        <p className={`text-[12px] ${noteDanger ? 'text-orange-700 font-medium' : 'text-ink-muted'}`}>
          {note}
        </p>
      )}
    </StatTile>
  )
}

function Panel({ title, children, onMore, moreLabel }: {
  title: string
  children: React.ReactNode
  onMore?: () => void
  moreLabel?: string
}) {
  return (
    // A card of the 2026 look (04): the title in sentence case, its link on the right.
    <section className="card rounded-panel px-6 py-5 flex flex-col h-full">
      <div className="mb-2 flex items-center justify-between gap-3">
        <h3 className="text-[17px] font-bold text-ink">{title}</h3>
        {onMore && (
          <button
            onClick={onMore}
            className="flex items-center gap-1 text-[13px] font-semibold text-accent hover:gap-1.5 transition-all"
          >
            {moreLabel}
            <ArrowRight size={13} aria-hidden="true" />
          </button>
        )}
      </div>
      <div className="flex-1">{children}</div>
    </section>
  )
}

function Status({ icon: Icon, label, value, sub }: {
  icon: LucideIcon; label: string; value: string; sub: string
}) {
  return (
    <div className="flex items-start gap-2.5 px-1 first:pl-0 min-w-0">
      <Icon size={16} className="text-ink-faint flex-shrink-0 mt-0.5" />
      <div className="min-w-0">
        <p className="text-[11px] font-semibold text-ink-muted uppercase tracking-[0.08em]">{label}</p>
        <p className="text-sm font-semibold text-ink truncate" title={value}>{value}</p>
        <p className="text-[11px] text-ink-muted truncate">{sub}</p>
      </div>
    </div>
  )
}
