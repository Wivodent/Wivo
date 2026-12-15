import { useEffect, useId, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react'
import { ChevronLeft, ChevronRight, CalendarDays, BarChart3 } from 'lucide-react'
import { format, parseISO, isValid, isSameDay, addDays, addWeeks, addMonths, startOfDay } from 'date-fns'
import type { Job } from '../../types/job'
import type { Patient } from '../../types/patient'
import type { Visit } from '../../types/visit'
import { usePipeline } from '../../context/PipelineContext'
import { useSettings, useWorkTypes, useVisitTypes } from '../../stores/useSettings'
import { deadlinesOn, dueOn, isOverdue, type Deadline } from '../../lib/deadlines'
import { planSeries, planRange, plannedVisit, planHour, placeLabels, type PlanScale } from '../../lib/overviewSeries'
import { Segmented } from '../ui/Segmented'
import { smoothPath } from './OverviewParts'
import { t, dateLocale } from '@/lib/i18n'
import { Floating, type VirtualAnchor } from '../ui/Layer'

// Rail hours come from Seaded → Kalender; they used to be constants here.

interface DayTimelineProps {
  jobs: Job[]
  patients: Patient[]
  /** Empty in WivoLab — a laboratory books no patients. A cancelled one is left out (lib/overviewSeries plannedVisit). */
  visits: Visit[]
  day: Date
  onDayChange: (d: Date) => void
  now: Date
  onJobClick: (job: Job, revisionId?: string) => void
  /** Absent when the calendar is not this clinic's (module, mode or permission). */
  onOpenCalendar?: () => void
}

// A slot is one point on the day's rail. Two kinds share it:
//
//   'job'   — a DEADLINE: when work is due off the bench. Jobs AND remakes —
//             a revision carries its own date and its own stage, and used to
//             be missing here entirely.
//   'visit' — an APPOINTMENT (visits.algus): when a person is in the chair.
//
// They are deliberately not merged into one list of "events". A deadline that
// has passed with the work unfinished is a problem; an appointment that has
// passed is simply over. Colouring them the same would make the rail lie.
interface Slot {
  key: string
  kind: 'job' | 'visit'
  /** Work-type colour for a job, visit-type colour for a visit. */
  hex: string
  minutes: number      // minutes past midnight
  label: string        // HH:mm
  arst: string
  jobs: Job[]
  /** The deadlines in this slot — a job's own, or a remake's. */
  rows: Deadline[]
  visit?: Visit
  overdue: boolean     // job only: past its deadline and not in the done stage
  done: boolean        // every job in the slot is finished
}

/** The chart's own units: 1000 wide, the curve between TOP and BASE. */
const W = 1000
const TOP = 10
const BASE = 92

/**
 * A dot's colour says what it is, the same in every theme (the plan sits on a
 * light card in all of them), and the legend names them: a visit, a job due,
 * a job late, and finished work or a visit that took place. Each 3:1 or more
 * on white, with the dot's white ring.
 */
const DOT = {
  visit: '#0e7c80',
  due: '#2563eb',
  overdue: 'rgb(var(--c-late-ink))',
  done: '#a8b4be',
} as const
type DotKind = keyof typeof DOT
const dotOf = (s: Slot): DotKind => (s.overdue ? 'overdue' : s.done ? 'done' : s.kind === 'visit' ? 'visit' : 'due')

/** A label above a bump: short, and its width guessed from its letters (11 px text). */
const shortLabel = (text: string): string => (text.length > 24 ? `${text.slice(0, 23)}…` : text)
const labelWidth = (text: string): number => Math.min(160, Math.round(text.length * 6.4 + 16))

/** One line of a card: the dot's colour, the time, then who (a visit) or which job (a due date). */
function PlanRow({ s }: { s: Slot }) {
  return (
    <span className="flex items-start gap-2" data-plan-row={s.kind}>
      <span className="mt-[5px] h-2 w-2 flex-shrink-0 rounded-full" style={{ backgroundColor: DOT[dotOf(s)] }} />
      <span className="w-10 flex-shrink-0 text-[12px] font-semibold tabular-nums text-ink">{s.label}</span>
      <span className="min-w-0 flex-1">
        {s.kind === 'visit' ? (
          <>
            <span className="block truncate text-[12px] font-semibold text-ink">{s.visit?.patsient || t('overview.unnamed')}</span>
            {s.visit?.arst?.trim() && <span className="block truncate text-[11px] text-ink-muted">{s.visit.arst}</span>}
          </>
        ) : s.rows.map(r => (
          <span key={r.key} className="block">
            <span className="block truncate font-mono text-[11.5px] font-semibold text-ink">{r.job.job_code}</span>
            <span className="block truncate text-[11px] text-ink-muted">{r.label}</span>
          </span>
        ))}
      </span>
    </span>
  )
}

/**
 * The small card a dot, a bump or a day opens on hover: its heading, its rows,
 * and what a click does. It stands above its point on the chart (x across it
 * in %, y down from its top in px), drawn at the body's level (ui/Layer) so no
 * card below or beside the chart covers it; near an edge it leans inwards.
 */
function PlanCard({ chart, x, y, gap = 10, heading, children, foot }: {
  chart: RefObject<HTMLDivElement | null>; x: number; y: number; gap?: number
  heading?: string; children: ReactNode; foot?: string
}) {
  const point: VirtualAnchor = {
    getBoundingClientRect: () => {
      const r = chart.current?.getBoundingClientRect()
      const left = (r?.left ?? 0) + ((r?.width ?? 0) * x) / 100
      const top = (r?.top ?? 0) + y
      return { top, bottom: top, left, right: left, width: 0, height: 0 }
    },
  }
  return (
    <Floating anchor={point} open placement={x < 14 ? 'top-start' : x > 86 ? 'top-end' : 'top'} offset={gap} role="tooltip" data="plan-card"
      // Opaque in every theme (not .card, which Glass frosts): the curve must not show through.
      className="pointer-events-none block w-[240px] space-y-1.5 rounded-xl border border-line bg-bg-card p-3 text-left shadow-[0_10px_30px_-12px_rgba(27,33,64,0.35)]">
      {heading && <span className="type-meta block text-ink-muted tabular-nums">{heading}</span>}
      {children}
      {foot && <span className="block border-t border-line pt-1.5 text-[10.5px] text-ink-muted">{foot}</span>}
    </Floating>
  )
}

/**
 * Today's plan (Overview v2, 14): Day, Week or Month, and Open calendar. The
 * curve is real data (lib/overviewSeries planSeries): due dates and visits
 * per hour of the day, or per day of the week or month. With nothing in the
 * range it is a flat baseline and "Nothing on this day", never a decorative
 * wave. On a day, each due date and visit is a dot on the baseline: its card
 * on hover or focus, the job (or the calendar) on a click; on a week or a
 * month, a click on a day opens that day.
 */
export function DayTimeline({
  jobs, visits, day, onDayChange, now, onJobClick, onOpenCalendar
}: DayTimelineProps) {
  const { doneStageKey } = usePipeline()
  const [openKey, setOpenKey] = useState<string | null>(null)
  /** The bump (a day's hour) or the day (a week's, a month's) the pointer is on. */
  const [bump, setBump] = useState<number | null>(null)
  const [scale, setScale] = useState<PlanScale>('day')
  // The chart's width in pixels: which bumps have room for a label.
  const chartRef = useRef<HTMLDivElement>(null)
  const [chartPx, setChartPx] = useState(0)
  useEffect(() => {
    const el = chartRef.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(([e]) => setChartPx(e.contentRect.width))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  const { settings } = useSettings()
  const wt = useWorkTypes()
  const vt = useVisitTypes()
  const gradId = useId().replace(/:/g, '')
  const START_HOUR = settings.ajajoonAlgus
  const END_HOUR = Math.max(settings.ajajoonAlgus + 1, settings.ajajoonLopp)
  const SPAN = (END_HOUR - START_HOUR) * 60
  const pct = (minutes: number) =>
    Math.min(100, Math.max(0, ((minutes - START_HOUR * 60) / SPAN) * 100))

  const slots = useMemo<Slot[]>(() => {
    const map = new Map<string, Slot>()
    for (const row of deadlinesOn(jobs, day)) {
      const d = parseISO(row.at)
      const minutes = d.getHours() * 60 + d.getMinutes()
      const label = format(d, 'HH:mm')
      const arst = `${row.job.patsient} · ${row.label}`
      const slot = map.get(row.key) ?? {
        key: row.key, kind: 'job' as const, hex: wt.hex(row.too), minutes, label, arst,
        jobs: [], rows: [], overdue: false, done: false,
      }
      slot.jobs.push(row.job)
      slot.rows.push(row)
      map.set(row.key, slot)
    }

    // One node per visit, never grouped: two people in the chair at 10:00 is a
    // double-booking, and collapsing them into one node would hide it. A
    // cancelled visit is not on the plan: not in the curve, so not a dot.
    for (const v of visits) {
      const d = parseISO(v.algus)
      if (!isValid(d) || !isSameDay(d, day) || !plannedVisit(v)) continue
      const label = format(d, 'HH:mm')
      map.set(`visit|${v.id}`, {
        key: `visit|${v.id}`,
        kind: 'visit',
        hex: vt.hex(v.tyyp),
        minutes: d.getHours() * 60 + d.getMinutes(),
        label,
        arst: v.patsient || t('overview.unnamed'),
        jobs: [],
        rows: [],
        visit: v,
        overdue: false,
        done: v.staatus === 'toimunud',
      })
    }

    return [...map.values()]
      .map(s => s.kind === 'visit' ? s : {
        ...s,
        // The ROW's status, never the job's: a finished job can carry a remake
        // that is still on the bench, and reading job.status would draw it as
        // done on the day it is actually due.
        done: s.rows.every(r => r.status === doneStageKey),
        // Overdue as everywhere (lib/deadlines): not done and due before now.
        overdue: s.rows.some(r => isOverdue(r, now, doneStageKey))
      })
      .sort((a, b) => a.minutes - b.minutes)
  }, [jobs, visits, day, doneStageKey, now, wt, vt])

  const nowMinutes = now.getHours() * 60 + now.getMinutes()
  const showNow = scale === 'day' && isSameDay(day, now) && nowMinutes >= START_HOUR * 60 && nowMinutes <= END_HOUR * 60
  const hours = Array.from({ length: END_HOUR - START_HOUR + 1 }, (_, i) => START_HOUR + i)

  // "n jobs due" counts what the Due today tile counts (lib/deadlines: not
  // done, due that day), over the day, week or month shown.
  const { from, to } = planRange(scale, day)
  const fromMs = from.getTime(), toMs = to.getTime()
  const totalJobs = useMemo(() => {
    let n = 0
    for (let d = new Date(fromMs); d.getTime() <= toMs; d = addDays(d, 1)) n += dueOn(jobs, d, doneStageKey).length
    return n
  }, [jobs, fromMs, toMs, doneStageKey])
  const totalVisits = useMemo(() => visits.filter(v => {
    const d = parseISO(v.algus)
    return isValid(d) && plannedVisit(v) && d.getTime() >= fromMs && d.getTime() < addDays(new Date(toMs), 1).getTime()
  }).length, [visits, fromMs, toMs])
  // "4 visits · 1 due": what the dots show (a visit dot each; due and late dots are the jobs due).
  // Without visits (a laboratory) the plain "3 jobs due", as the Due today tile says it.
  const countLine = totalVisits > 0
    ? `${t('overview.visitVisits', { totalVisits })} · ${t('overview.planDue', { n: totalJobs })}`
    : t('overview.dueJobJobs', { totalJobs })

  // ─── The curve ──────────────────────────────────────────────────────────
  const buckets = useMemo(
    () => planSeries(jobs, visits, scale, day, START_HOUR, END_HOUR),
    [jobs, visits, scale, day, START_HOUR, END_HOUR],
  )
  const values = buckets.map(b => b.jobs + b.visits)
  const empty = values.every(v => v === 0)
  const maxV = Math.max(1, ...values)
  // x of a bucket's middle, in % of the width.
  const xOf = (i: number) => scale === 'day'
    ? pct((START_HOUR + i) * 60 + 30)
    : ((i + 0.5) / buckets.length) * 100
  const yOf = (v: number) => BASE - (v / maxV) * (BASE - TOP)
  const pts: [number, number][] = empty ? [] : [
    [0, yOf(values[0])],
    ...values.map((v, i) => [xOf(i) * (W / 100), yOf(v)] as [number, number]),
    [W, yOf(values[values.length - 1])],
  ]
  const line = smoothPath(pts)
  const nowX = showNow ? pct(nowMinutes) * (W / 100) : null

  // ─── What each bump is ──────────────────────────────────────────────────
  // A day: the dots in each hour, counted as the curve counts them (lib/overviewSeries planHour).
  const hourSlots = useMemo(
    () => buckets.map((_, i) => (scale === 'day' ? slots.filter(s => planHour(s.minutes, START_HOUR, END_HOUR) === i) : [])),
    [buckets, slots, scale, START_HOUR, END_HOUR],
  )
  const countsText = (v: number, j: number) => [
    v > 0 ? t('overview.visitVisits', { totalVisits: v }) : null,
    j > 0 ? t('overview.planDue', { n: j }) : null,
  ].filter(Boolean).join(' · ')
  /** A bump's short label: one visit its patient, one due date its work, more their counts. */
  const bumpText = (i: number): string => {
    if (scale === 'day') {
      const items = hourSlots[i]
      if (items.length === 0) return ''
      if (items.length === 1) {
        const s = items[0]
        return shortLabel(s.kind === 'visit' ? s.visit?.patsient || t('overview.unnamed') : s.rows[0]?.label ?? '')
      }
      return countsText(items.filter(s => s.kind === 'visit').length, items.filter(s => s.kind === 'job').length)
    }
    return scale === 'week' ? countsText(buckets[i].visits, buckets[i].jobs) : ''
  }
  // Labels only where there is room (a month's days are too narrow): never over another, nor over now's time.
  const labels = (() => {
    if (empty || chartPx === 0 || scale === 'month') return buckets.map(() => null)
    const nowPx = nowX === null ? null : (nowX / W) * chartPx
    const want = buckets.map((_, i) => {
      const text = values[i] > 0 ? bumpText(i) : ''
      const x = (xOf(i) / 100) * chartPx
      const w = text ? labelWidth(text) : 0
      const clear = nowPx === null || Math.abs(x - nowPx) > w / 2 + 28
      return { text, x, w: clear ? w : 0 }
    })
    const fits = placeLabels(want, chartPx)
    return want.map((l, i) => (fits[i] ? l.text : null))
  })()

  const title = scale === 'day'
    ? `${isSameDay(day, now) ? t('overview.todaySPlan') : t('overview.dayPlan')} — ${format(day, t('overview.dMMMMYyyy'), { locale: dateLocale })}`
    : scale === 'week'
      ? t('overview.weekPlanTitle', { from: format(from, 'd MMM', { locale: dateLocale }), to: format(to, 'd MMM yyyy', { locale: dateLocale }) })
      : t('overview.monthPlanTitle', { month: format(day, 'LLLL yyyy', { locale: dateLocale }) })
  const nothing = scale === 'day' ? t('overview.nothingOnThisDay') : scale === 'week' ? t('overview.nothingThisWeek') : t('overview.nothingThisMonth')
  const prevLabel = scale === 'day' ? t('overview.previousDay') : scale === 'week' ? t('overview.previousWeek') : t('overview.previousMonth')
  const nextLabel = scale === 'day' ? t('overview.nextDay') : scale === 'week' ? t('overview.nextWeek') : t('overview.nextMonth')
  const step = (n: number) => onDayChange(startOfDay(scale === 'day' ? addDays(day, n) : scale === 'week' ? addWeeks(day, n) : addMonths(day, n)))
  const bucketLabel = (b: { at: Date; jobs: number; visits: number }) => [
    format(b.at, 'EEE d MMM', { locale: dateLocale }),
    t('overview.dueJobJobs', { totalJobs: b.jobs }),
    b.visits > 0 ? t('overview.visitVisits', { totalVisits: b.visits }) : null,
  ].filter(Boolean).join(' · ')
  const arrow = 'w-8 h-8 rounded-full border border-line bg-bg-card shadow-card flex items-center justify-center text-ink-muted hover:text-accent transition-colors flex-shrink-0'

  return (
    // A card of Overview v2 (14): its title, Day / Week / Month and Open calendar.
    <section className="card rounded-panel px-6 py-5" data-day-plan={scale}>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-start gap-2.5">
          <BarChart3 size={19} className="mt-1 flex-shrink-0 text-ink-soft" aria-hidden="true" />
          <div className="min-w-0">
            <h2 className="type-card text-ink">{title}</h2>
            <div className="mt-0.5 flex flex-wrap items-center gap-x-4 gap-y-1">
              <p className="type-sub text-ink-muted" data-day-plan-count="">
                {scale === 'day' && slots.length === 0 ? t('overview.noDueDatesOrVisitsOn') : countLine}
              </p>
              {/* What the dots are: the colours on this day only. */}
              {scale === 'day' && slots.length > 0 && (
                <ul className="flex flex-wrap items-center gap-x-3 gap-y-1" aria-label={t('overview.planLegend')} data-plan-legend>
                  {(['visit', 'due', 'overdue', 'done'] as DotKind[])
                    .filter(k => slots.some(s => dotOf(s) === k))
                    .map(k => (
                      <li key={k} className="type-meta flex items-center gap-1.5 text-ink-muted" data-plan-legend-item={k}>
                        <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: DOT[k] }} aria-hidden="true" />
                        {t(k === 'visit' ? 'overview.planLegendVisit' : k === 'due' ? 'overview.planLegendDue' : k === 'overdue' ? 'overview.planLegendOverdue' : 'overview.planLegendDone')}
                      </li>
                    ))}
                </ul>
              )}
            </div>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Segmented size="sm" label={t('overview.planScale')} value={scale} onChange={k => { setScale(k); setOpenKey(null) }}
            items={[
              { key: 'day', label: t('overview.planDay') },
              { key: 'week', label: t('overview.planWeek') },
              { key: 'month', label: t('overview.planMonth') },
            ]} />
          {onOpenCalendar && (
            <button onClick={onOpenCalendar} className="btn-secondary h-[42px] rounded-full px-4">
              <CalendarDays size={15} aria-hidden="true" />
              {t('overview.openCalendar')}
            </button>
          )}
        </div>
      </div>

      <div className="flex items-center gap-2">
        <button onClick={() => step(-1)} className={arrow} title={prevLabel} aria-label={prevLabel}>
          <ChevronLeft size={15} />
        </button>

        {/* ─── The chart ──────────────────────────────────────────────────── */}
        <div className="flex-1 min-w-0">
          <div ref={chartRef} className="relative h-[128px]" data-plan-chart={empty ? 'empty' : 'data'}
            onMouseLeave={() => setBump(null)}>
            <svg viewBox={`0 0 ${W} 100`} preserveAspectRatio="none" className="absolute inset-x-0 top-0 h-[100px] w-full overflow-visible" aria-hidden="true">
              <defs>
                <linearGradient id={`${gradId}a`} x1="0" x2="0" y1="0" y2="1">
                  <stop offset="0%" stopColor="rgb(var(--c-progress))" stopOpacity="0.22" />
                  <stop offset="100%" stopColor="rgb(var(--c-progress))" stopOpacity="0" />
                </linearGradient>
                {nowX !== null && (
                  <>
                    <clipPath id={`${gradId}past`}><rect x="0" y="-10" width={nowX} height="120" /></clipPath>
                    <clipPath id={`${gradId}ahead`}><rect x={nowX} y="-10" width={W - nowX} height="120" /></clipPath>
                  </>
                )}
              </defs>
              {/* Grid: a line per hour (a day) or per day (a week, a month). */}
              {(scale === 'day' ? hours.map(h => pct(h * 60)) : buckets.map((_, i) => (i / buckets.length) * 100)).map((x, i) => (
                <line key={i} x1={x * 10} x2={x * 10} y1={TOP} y2={BASE} stroke="rgb(var(--c-line))" strokeWidth={1} vectorEffect="non-scaling-stroke" />
              ))}
              {/* The baseline: the whole picture when there is nothing in the range. */}
              <line x1={0} x2={W} y1={BASE} y2={BASE} stroke="rgb(var(--c-ink) / 0.18)" strokeWidth={1.5} vectorEffect="non-scaling-stroke" />
              {!empty && (
                <>
                  <path d={`${line} L${W},${BASE} L0,${BASE} Z`} fill={`url(#${gradId}a)`} />
                  {nowX === null ? (
                    <path d={line} fill="none" stroke="rgb(var(--c-progress))" strokeWidth={2.5} vectorEffect="non-scaling-stroke" strokeLinecap="round" />
                  ) : (
                    <>
                      {/* Solid up to now, dashed ahead: the day reads as spent and to come. */}
                      <path d={line} clipPath={`url(#${gradId}past)`} fill="none" stroke="rgb(var(--c-progress))" strokeWidth={2.5} vectorEffect="non-scaling-stroke" strokeLinecap="round" />
                      <path d={line} clipPath={`url(#${gradId}ahead)`} fill="none" stroke="rgb(var(--c-progress))" strokeWidth={2} strokeDasharray="6 5" vectorEffect="non-scaling-stroke" />
                    </>
                  )}
                </>
              )}
              {nowX !== null && (
                <line x1={nowX} x2={nowX} y1={TOP - 4} y2={BASE} stroke="rgb(var(--c-progress))" strokeWidth={1.5} strokeDasharray="2 3" vectorEffect="non-scaling-stroke" />
              )}
            </svg>

            {/* Now: its time above the line. */}
            {nowX !== null && (
              <span className="absolute -top-2.5 -translate-x-1/2 rounded-full bg-progress px-1.5 py-0.5 text-[10px] font-semibold text-white tabular-nums" style={{ left: `${pct(nowMinutes)}%` }}>
                {format(now, 'HH:mm')}
              </span>
            )}

            {/* A short label above each bump that has room for one. */}
            {labels.map((text, i) => text && (
              <span key={`l${i}`} aria-hidden="true" data-plan-label
                className="type-meta pointer-events-none absolute z-[3] -translate-x-1/2 whitespace-nowrap rounded-full bg-bg-card/90 px-1.5 text-ink-soft"
                style={{ left: `${xOf(i)}%`, top: `${Math.max(-8, yOf(values[i]) - 21)}px` }}>
                {text}
              </span>
            ))}

            {/* A day: the pointer on a bump shows what is in that hour (the dots below do the same, one by one). */}
            {scale === 'day' && !empty && buckets.map((_, i) => hourSlots[i].length > 0 && (
              <div key={`b${i}`} aria-hidden="true" className="absolute top-0 z-[2] h-[80px]"
                style={{ left: `${pct((START_HOUR + i) * 60)}%`, width: `${100 / buckets.length}%` }}
                onMouseEnter={() => { setBump(i); setOpenKey(null) }}
                onMouseLeave={() => setBump(b => (b === i ? null : b))} data-plan-bump={i} />
            ))}
            {scale === 'day' && bump !== null && hourSlots[bump]?.length > 0 && (
              <PlanCard
                heading={`${String(START_HOUR + bump).padStart(2, '0')}:00–${String(START_HOUR + bump + 1).padStart(2, '0')}:00`}
                chart={chartRef} x={xOf(bump)} y={yOf(values[bump])}>
                {hourSlots[bump].slice(0, 5).map(s => <PlanRow key={s.key} s={s} />)}
                {hourSlots[bump].length > 5 && (
                  <span className="block text-[11px] text-ink-muted">{t('overview.planMore', { n: hourSlots[bump].length - 5 })}</span>
                )}
              </PlanCard>
            )}

            {/* Nothing in the range: the words, on the flat baseline. */}
            {empty && (
              <p className="type-sub absolute left-1/2 top-[40px] -translate-x-1/2 rounded-full border border-line bg-bg-card px-3 py-1 text-ink-muted shadow-card whitespace-nowrap" data-plan-nothing>
                {nothing}
              </p>
            )}

            {/* A week or a month: a column per day, its numbers on hover; a click opens that day. */}
            {scale !== 'day' && buckets.map((b, i) => (
              <button key={i} type="button" aria-label={bucketLabel(b)}
                onMouseEnter={() => setBump(i)} onMouseLeave={() => setBump(x => (x === i ? null : x))}
                onFocus={() => setBump(i)} onBlur={() => setBump(x => (x === i ? null : x))}
                onClick={() => { onDayChange(startOfDay(b.at)); setScale('day'); setBump(null) }}
                className={`absolute top-0 h-[100px] rounded-lg hover:bg-ink/[0.04] focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent ${isSameDay(b.at, now) ? 'bg-accent/[0.07]' : ''}`}
                style={{ left: `${(i / buckets.length) * 100}%`, width: `${100 / buckets.length}%` }} />
            ))}
            {scale !== 'day' && bump !== null && buckets[bump] && (
              <PlanCard heading={format(buckets[bump].at, 'EEEE d MMMM', { locale: dateLocale })} foot={t('overview.planOpenDay')}
                chart={chartRef} x={xOf(bump)} y={Math.min(yOf(values[bump]), 70)}>
                <span className="block text-[12px] font-semibold text-ink">
                  {countsText(buckets[bump].visits, buckets[bump].jobs) || t('overview.nothingOnThisDay')}
                </span>
              </PlanCard>
            )}

            {/* A day: each due date and visit a dot on the baseline; its card on hover or focus. */}
            {scale === 'day' && slots.map(s => (
              <button key={s.key}
                onMouseEnter={() => { setOpenKey(s.key); setBump(null) }}
                onMouseLeave={() => setOpenKey(k => (k === s.key ? null : k))}
                onFocus={() => setOpenKey(s.key)}
                onBlur={() => setOpenKey(k => (k === s.key ? null : k))}
                onClick={() => s.kind === 'visit'
                  ? onOpenCalendar?.()
                  : s.rows[0] && onJobClick(s.rows[0].job, s.rows[0].rev?.id)}
                aria-label={s.kind === 'visit'
                  ? [s.label, s.visit?.patsient || t('overview.unnamed'), s.visit?.arst?.trim()].filter(Boolean).join(' · ')
                  : [s.label, ...s.rows.map(r => `${r.job.job_code} ${r.label}`)].join(' · ')}
                className="absolute top-[84px] h-4 w-4 -translate-x-1/2 rounded-full focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent"
                style={{ left: `${pct(s.minutes)}%`, zIndex: openKey === s.key ? 30 : 6 }}
                data-plan-slot={s.kind} data-plan-dot={dotOf(s)}
              >
                <span className="absolute inset-[2px] rounded-full border-2 border-bg-card" style={{ backgroundColor: DOT[dotOf(s)] }} />
              </button>
            ))}
            {scale === 'day' && openKey && (() => {
              const s = slots.find(x => x.key === openKey)
              if (!s) return null
              return (
                <PlanCard chart={chartRef} x={pct(s.minutes)} y={84} gap={8}
                  foot={s.kind === 'visit' ? t('overview.clickToOpenTheCalendar') : s.rows[0]?.rev ? t('overview.clickToOpenTheRevision') : t('overview.clickToOpenTheFirstJob')}>
                  <PlanRow s={s} />
                </PlanCard>
              )
            })()}

            {/* The axis: hours (a day), days (a week), every third day (a month). */}
            <div className="absolute inset-x-0 top-[106px] h-4" aria-hidden="true">
              {scale === 'day'
                ? hours.map(h => (
                    <span key={h} className="type-meta absolute -translate-x-1/2 text-ink-muted tabular-nums" style={{ left: `${pct(h * 60)}%` }}>
                      {String(h).padStart(2, '0')}:00
                    </span>
                  ))
                : buckets.map((b, i) => (scale === 'week' || i % 3 === 0 || i === buckets.length - 1) && (
                    <span key={i} className={`type-meta absolute -translate-x-1/2 tabular-nums whitespace-nowrap ${isSameDay(b.at, now) ? 'font-bold text-ink' : 'text-ink-muted'}`} style={{ left: `${xOf(i)}%` }}>
                      {scale === 'week' ? format(b.at, 'EEE d', { locale: dateLocale }) : format(b.at, 'd')}
                    </span>
                  ))}
            </div>
          </div>
        </div>

        <button onClick={() => step(1)} className={arrow} title={nextLabel} aria-label={nextLabel}>
          <ChevronRight size={15} />
        </button>
      </div>
    </section>
  )
}
