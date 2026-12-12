/**
 * The clinic's week for booking a plan's visit (Kevin, 2026-12-04; S5).
 * Opened by picking a visit's day or time (or "Clinic's week"):
 *
 *   - red: the visits already in the calendar, with their type and length
 *     only. Never who the patient is or anything about the visit: the
 *     patient may be looking at this screen (the calendar is not even asked
 *     for names, PlanVisitsStep);
 *   - green: where this visit fits (inside the clinic's hours, a chair free,
 *     not on another visit of this plan); picking one sets the day and time;
 *   - outlined: this plan's visits; grey: outside the hours, or closed.
 *
 * shared/plan/booking.ts does the arithmetic; this only draws it.
 */
import { useMemo } from 'react'
import { ChevronLeft, ChevronRight, Loader2 } from 'lucide-react'
import { format, parseISO } from 'date-fns'
import { clockOf, minutesOf, plusDays, weekGrid, type BusyBlock, type OpeningHours, type PlanSlot } from '@shared/plan'
import { t, dateLocale } from '@/lib/i18n'

/** Pixels per minute: a ten-hour day is 420 px tall. */
const PX = 0.7

export interface PlanWeekCalendarProps {
  /** This visit: its number, day, time and length. `day`: a day of the week shown. */
  visit: { seq: number; day: string; time: string | null; minutes: number }
  day: string
  busy: readonly BusyBlock[]
  loading: boolean
  hours: OpeningHours | null
  /** The plan's other visits that have a time. */
  plan: readonly PlanSlot[]
  onWeek: (day: string) => void
  onPick: (day: string, time: string) => void
}

/** Side by side when they overlap: each block's lane and the day's lanes. */
function lanes(blocks: readonly BusyBlock[]): { lane: number; of: number }[] {
  const ends: number[] = []
  const lane = blocks.map(b => {
    let i = ends.findIndex(e => e <= b.start)
    if (i < 0) { i = ends.length; ends.push(b.end) } else ends[i] = b.end
    return i
  })
  return lane.map(l => ({ lane: l, of: Math.max(1, ends.length) }))
}

export function PlanWeekCalendar(p: PlanWeekCalendarProps) {
  const g = useMemo(() => weekGrid({ day: p.day, minutes: p.visit.minutes, busy: p.busy, hours: p.hours, plan: p.plan }), [p.day, p.visit.minutes, p.busy, p.hours, p.plan])
  const height = (g.to - g.from) * PX
  const y = (m: number) => (m - g.from) * PX
  const hoursLines = Array.from({ length: (g.to - g.from) / 60 + 1 }, (_, i) => g.from + i * 60)
  const dayName = (d: string) => format(parseISO(d), 'EEE d.M', { locale: dateLocale })
  const len = Math.max(g.step, p.visit.minutes)
  const mine = p.visit.time ? { start: minutesOf(p.visit.time), day: p.visit.day } : null

  return (
    <div className="mt-2 rounded-lg border border-ink-faint/25 p-2" data-plan-week>
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <button type="button" onClick={() => p.onWeek(plusDays(g.days[0].day, -7))} className="btn-ghost p-1" aria-label={t('plan.weekPrev')} title={t('plan.weekPrev')} data-plan-week-prev>
          <ChevronLeft size={16} />
        </button>
        <p className="text-sm font-semibold text-ink">
          {t('plan.weekTitle', { from: format(parseISO(g.days[0].day), 'd MMM', { locale: dateLocale }), to: format(parseISO(g.days[6].day), 'd MMM yyyy', { locale: dateLocale }) })}
        </p>
        <button type="button" onClick={() => p.onWeek(plusDays(g.days[0].day, 7))} className="btn-ghost p-1" aria-label={t('plan.weekNext')} title={t('plan.weekNext')} data-plan-week-next>
          <ChevronRight size={16} />
        </button>
        {p.loading && <span className="flex items-center gap-1 text-xs text-ink-muted"><Loader2 size={12} className="animate-spin" /> {t('plan.weekLoading')}</span>}
      </div>
      <div className="flex flex-wrap gap-3 text-[11px] text-ink-soft" aria-hidden="true">
        <span className="flex items-center gap-1"><span className="inline-block h-3 w-3 rounded-sm bg-red-600" /> {t('plan.weekBookedKey')}</span>
        <span className="flex items-center gap-1"><span className="inline-block h-3 w-3 rounded-sm border border-emerald-600 bg-emerald-500/30" /> {t('plan.weekFreeKey', { min: len })}</span>
        <span className="flex items-center gap-1"><span className="inline-block h-3 w-3 rounded-sm border-2 border-dashed border-accent" /> {t('plan.weekPlanKey')}</span>
      </div>
      {!p.hours?.tooajad && <p className="mt-1 text-xs text-amber-800 dark:text-amber-200" data-plan-hours-unknown>{t('plan.hoursUnknown')}</p>}
      <p className="mt-1 text-[11px] text-ink-muted">{t('plan.slotNoDoctor')}</p>

      <div className="mt-2 overflow-x-auto">
        <div className="grid min-w-[640px] grid-cols-[3rem_repeat(7,minmax(0,1fr))] gap-x-1 pb-2 pt-1">
          <div />
          {g.days.map(d => (
            <div key={d.day} className={`pb-1 text-center text-xs font-semibold ${d.day === p.visit.day ? 'text-accent' : 'text-ink-soft'}`}>{dayName(d.day)}</div>
          ))}
          <div className="relative" style={{ height }}>
            {hoursLines.map(m => (
              <span key={m} className="absolute right-1 -translate-y-1/2 text-[10px] tabular-nums text-ink-muted" style={{ top: y(m) }}>{clockOf(m)}</span>
            ))}
          </div>
          {g.days.map(d => {
            const ln = lanes(d.busy)
            return (
              <div key={d.day} className="relative overflow-hidden rounded bg-ink-faint/15" style={{ height }} data-plan-week-day={d.day}>
                {hoursLines.map(m => <div key={m} className="absolute inset-x-0 border-t border-ink-faint/20" style={{ top: y(m) }} />)}
                {d.windows.map((w, i) => (
                  <div key={i} className="absolute inset-x-0 bg-bg-card" style={{ top: y(w.start), height: (w.end - w.start) * PX }} />
                ))}
                {d.closed && <p className="absolute inset-x-0 top-2 text-center text-[11px] font-semibold text-ink-muted">{t('plan.weekClosed')}</p>}
                {d.free.map(m => (
                  <button key={m} type="button" onClick={() => p.onPick(d.day, clockOf(m))}
                    className="absolute inset-x-0.5 rounded-sm border border-emerald-600/60 bg-emerald-500/25 hover:bg-emerald-500/50 focus:z-20 focus:outline focus:outline-2 focus:outline-accent"
                    style={{ top: y(m) + 0.5, height: g.step * PX - 1 }}
                    aria-label={t('plan.weekFreeAt', { day: dayName(d.day), time: clockOf(m) })} title={t('plan.weekFreeAt', { day: dayName(d.day), time: clockOf(m) })}
                    data-plan-week-free={`${d.day} ${clockOf(m)}`} />
                ))}
                {d.busy.map((b, i) => {
                  const label = t('plan.weekBooked', { type: b.type || t('plan.weekVisit'), min: b.minutes })
                  return (
                    <div key={i} className="absolute z-10 overflow-hidden rounded-sm bg-red-600 px-0.5 text-[10px] leading-tight text-white"
                      style={{ top: y(b.start), height: Math.max(8, (b.end - b.start) * PX), left: `${(ln[i].lane / ln[i].of) * 100}%`, width: `${100 / ln[i].of}%` }}
                      title={label} data-plan-week-busy>
                      {label}
                    </div>
                  )
                })}
                {p.plan.filter(x => x.day === d.day).map(x => (
                  <div key={x.seq} className="absolute inset-x-0 z-10 rounded-sm border-2 border-dashed border-accent bg-accent/10 px-0.5 text-[10px] font-semibold text-ink"
                    style={{ top: y(x.start), height: Math.max(8, Math.max(1, x.minutes) * PX) }} data-plan-week-own={x.seq}>
                    {t('plan.weekPlanVisit', { n: x.seq })}
                  </div>
                ))}
                {mine && mine.day === d.day && mine.start >= 0 && (
                  <div className="pointer-events-none absolute inset-x-0 z-20 rounded-sm border-2 border-accent bg-accent/25 px-0.5 text-[10px] font-bold text-ink"
                    style={{ top: y(mine.start), height: Math.max(8, len * PX) }} data-plan-week-this>
                    {t('plan.weekPlanVisit', { n: p.visit.seq })}
                  </div>
                )}
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}
