import { useId, useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight, CalendarDays, Clock, User, Stethoscope, BarChart3 } from 'lucide-react'
import { format, parseISO, isValid, isSameDay, addDays, addWeeks, addMonths, startOfDay } from 'date-fns'
import type { Job } from '../../types/job'
import type { Patient } from '../../types/patient'
import type { Visit } from '../../types/visit'
import { VISIT_STATUS_LABEL, VISIT_STATUS_HEX } from '../../types/visit'
import { usePipeline } from '../../context/PipelineContext'
import { useSettings, useWorkTypes, useVisitTypes } from '../../stores/useSettings'
import { stageChipStyle } from '../../config/pipeline'
import { deadlinesOn, dueOn, isOverdue, type Deadline } from '../../lib/deadlines'
import { planSeries, planRange, type PlanScale } from '../../lib/overviewSeries'
import { Segmented } from '../ui/Segmented'
import { smoothPath } from './OverviewParts'
import { t, dateLocale } from '@/lib/i18n'

// Rail hours come from Seaded → Kalender; they used to be constants here.

interface DayTimelineProps {
  jobs: Job[]
  patients: Patient[]
  /** Empty in WivoLab — a laboratory books no patients. */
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
 * Today's plan (Overview v2, 14): Day, Week or Month, and Open calendar. The
 * curve is real data (lib/overviewSeries planSeries): due dates and visits
 * per hour of the day, or per day of the week or month. With nothing in the
 * range it is a flat baseline and "Nothing on this day", never a decorative
 * wave. On a day, each due date and visit is a dot on the baseline: its card
 * on hover or focus, the job (or the calendar) on a click; on a week or a
 * month, a click on a day opens that day.
 */
export function DayTimeline({
  jobs, patients, visits, day, onDayChange, now, onJobClick, onOpenCalendar
}: DayTimelineProps) {
  const { stageMap, doneStageKey } = usePipeline()
  const [openKey, setOpenKey] = useState<string | null>(null)
  const [scale, setScale] = useState<PlanScale>('day')
  const { settings } = useSettings()
  const wt = useWorkTypes()
  const vt = useVisitTypes()
  const gradId = useId().replace(/:/g, '')
  const START_HOUR = settings.ajajoonAlgus
  const END_HOUR = Math.max(settings.ajajoonAlgus + 1, settings.ajajoonLopp)
  const SPAN = (END_HOUR - START_HOUR) * 60
  const pct = (minutes: number) =>
    Math.min(100, Math.max(0, ((minutes - START_HOUR * 60) / SPAN) * 100))

  // The job's patient → their referring doctor, by id only (Kevin, 2026-12-01).
  const doctorOf = useMemo(() => {
    const byId = new Map(patients.map(p => [p.id, p]))
    return (job: Job): string => {
      const p = job.patient_id ? byId.get(job.patient_id) : undefined
      return p?.arst?.trim() || p?.kliinik?.trim() || t('overview.noDentistSet')
    }
  }, [patients])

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
    // double-booking, and collapsing them into one node would hide it.
    for (const v of visits) {
      const d = parseISO(v.algus)
      if (!isValid(d) || !isSameDay(d, day)) continue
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
        done: v.staatus === 'toimunud' || v.staatus === 'tuhistatud',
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
  }, [jobs, visits, day, doctorOf, doneStageKey, now, wt, vt])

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
    return isValid(d) && d.getTime() >= fromMs && d.getTime() < addDays(new Date(toMs), 1).getTime()
  }).length, [visits, fromMs, toMs])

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
            <p className="type-sub text-ink-muted mt-0.5" data-day-plan-count="">
              {scale === 'day' && slots.length === 0
                ? t('overview.noDueDatesOrVisitsOn')
                : [
                    totalJobs > 0 || totalVisits === 0 ? t('overview.dueJobJobs', { totalJobs }) : null,
                    totalVisits > 0 ? t('overview.visitVisits', { totalVisits }) : null,
                  ].filter(Boolean).join(' · ')}
            </p>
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
          <div className="relative h-[128px]" data-plan-chart={empty ? 'empty' : 'data'}>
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

            {/* Nothing in the range: the words, on the flat baseline. */}
            {empty && (
              <p className="type-sub absolute left-1/2 top-[40px] -translate-x-1/2 rounded-full border border-line bg-bg-card px-3 py-1 text-ink-muted shadow-card whitespace-nowrap" data-plan-nothing>
                {nothing}
              </p>
            )}

            {/* A week or a month: a column per day, its numbers on hover; a click opens that day. */}
            {scale !== 'day' && buckets.map((b, i) => (
              <button key={i} type="button" title={bucketLabel(b)} aria-label={bucketLabel(b)}
                onClick={() => { onDayChange(startOfDay(b.at)); setScale('day') }}
                className={`absolute top-0 h-[100px] rounded-lg hover:bg-ink/[0.04] focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent ${isSameDay(b.at, now) ? 'bg-accent/[0.07]' : ''}`}
                style={{ left: `${(i / buckets.length) * 100}%`, width: `${100 / buckets.length}%` }} />
            ))}

            {/* A day: each due date and visit a dot on the baseline; its card on hover or focus. */}
            {scale === 'day' && slots.map(s => (
              <button key={s.key}
                onMouseEnter={() => setOpenKey(s.key)}
                onMouseLeave={() => setOpenKey(k => (k === s.key ? null : k))}
                onFocus={() => setOpenKey(s.key)}
                onBlur={() => setOpenKey(k => (k === s.key ? null : k))}
                onClick={() => s.kind === 'visit'
                  ? onOpenCalendar?.()
                  : s.rows[0] && onJobClick(s.rows[0].job, s.rows[0].rev?.id)}
                aria-label={`${s.label} · ${s.arst}`}
                className="absolute top-[84px] h-4 w-4 -translate-x-1/2 rounded-full focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent"
                style={{ left: `${pct(s.minutes)}%`, zIndex: openKey === s.key ? 30 : 6 }}
                data-plan-slot={s.kind}
              >
                <span className="absolute inset-[2px] rounded-full border-2 border-bg-card"
                  style={{
                    // The category colour — work type for a job, visit type for a visit.
                    // Overdue overrides it; finished things go grey and stop competing.
                    backgroundColor: s.overdue ? 'rgb(var(--c-late-ink))' : s.done ? '#A8B4BE' : s.hex,
                  }} />

                {/* Hover detail: who, what, which stage */}
                {openKey === s.key && s.kind === 'visit' && (
                  <span className="absolute left-1/2 -translate-x-1/2 bottom-full mb-1.5 w-[230px] card p-2.5 space-y-1.5 block text-left z-40">
                    <span className="flex items-center gap-1 text-[11px] font-medium text-ink">
                      <User size={9} className="text-ink-faint" />
                      {s.visit!.patsient || t('overview.unnamed')}
                    </span>
                    {s.visit!.arst?.trim() && (
                      <span className="flex items-center gap-1 text-[10px] text-ink-muted pl-3.5">
                        <Stethoscope size={9} className="text-ink-faint" />
                        {s.visit!.arst}
                      </span>
                    )}
                    <span className="block text-[10px] text-ink-muted pl-3.5">
                      <span className="font-medium" style={{ color: s.hex }}>
                        {s.visit!.tyyp ?? t('overview.unspecifiedType')}
                      </span>
                      {' · '}{s.label} · {s.visit!.kestus_min} {t('common.minutesShort')}
                    </span>
                    <span className="block text-[10px] pl-3.5">
                      <span style={{ color: VISIT_STATUS_HEX[s.visit!.staatus] }}>
                        {VISIT_STATUS_LABEL[s.visit!.staatus]}
                      </span>
                    </span>
                    {s.visit!.markus?.trim() && (
                      <span className="block text-[10px] text-ink-faint pl-3.5">{s.visit!.markus}</span>
                    )}
                    <span className="block text-[10px] text-ink-faint pt-0.5 border-t border-ink-faint/15">
                      {t('overview.clickToOpenTheCalendar')}
                    </span>
                  </span>
                )}

                {openKey === s.key && s.kind === 'job' && (
                  <span className="absolute left-1/2 -translate-x-1/2 bottom-full mb-1.5 w-[230px] card p-2.5 space-y-1.5 block text-left z-40">
                    <span className="flex items-center gap-1 text-[11px] font-semibold text-ink tabular-nums">
                      <Clock size={9} className="text-ink-faint" />{s.label}
                    </span>
                    {s.rows.map(r => (
                      <span key={r.key} className="block">
                        <span className="flex items-center gap-1 text-[11px] font-medium text-ink">
                          <User size={9} className="text-ink-faint" />
                          {r.job.patsient}
                        </span>
                        <span className="flex items-center gap-1.5 pl-3.5">
                          <span className="text-[10px] text-ink-muted truncate">
                            {r.label}
                          </span>
                          <span
                            className="text-[9px] font-medium rounded-full px-1.5 flex-shrink-0"
                            // Live stage colour + label, so a recoloured or
                            // renamed stage reads correctly here too. The
                            // ROW's stage — a remake has its own.
                            style={stageChipStyle(stageMap[r.status]?.hex ?? '#A8B4BE')}
                          >
                            {stageMap[r.status]?.label ?? r.status}
                          </span>
                        </span>
                      </span>
                    ))}
                    <span className="block text-[10px] text-ink-faint pt-0.5 border-t border-ink-faint/15">
                      {s.rows[0]?.rev ? t('overview.clickToOpenTheRevision') : t('overview.clickToOpenTheFirstJob')}
                    </span>
                  </span>
                )}
              </button>
            ))}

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
