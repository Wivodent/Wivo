/**
 * The ready-date estimate on the job page (docs/PLAN-STATS.md part 2, sql/186):
 * under the due date, "Estimated ready: Thu 4 Dec", "at the latest Mon 8 Dec"
 * when later, and in amber "2 days after the due date". Next to the due date,
 * never in its place. Owners and admins only for now (the plan's decision 3);
 * never on a client's or partner's screen. Dates only, never a treatment.
 */
import { format } from 'date-fns'
import { AlertTriangle, CalendarClock } from 'lucide-react'
import { estimateView, type ReadyEstimate } from '@shared/schedule/readyEstimate'
import { useReadyEstimate } from '../../lib/stepTimes'
import { usePermissions } from '../../hooks/usePermissions'
import { t, dateLocale } from '@/lib/i18n'

const day = (d: Date) => format(d, 'EEE d MMM', { locale: dateLocale })

/** The line itself, from an estimate (the job page asks for it; the preview and tests hand one in). */
export function ReadyEstimateText({ estimate }: { estimate: ReadyEstimate | null | undefined }) {
  const v = estimateView(estimate)
  if (v.kind === 'none') return null
  if (v.kind === 'unknown') {
    return (
      <div className="mt-1 text-xs leading-snug">
        <p className="text-ink-muted" data-ready-estimate="unknown">
          <CalendarClock size={12} aria-hidden="true" className="inline -mt-0.5 mr-1" />{t('readyEstimate.notEnough')}
        </p>
        <OverdueSteps n={v.overdue} />
      </div>
    )
  }
  const basis = [
    v.basis.work ? t('readyEstimate.fromWork', { n: v.basis.work }) : null,
    v.basis.lead ? t('readyEstimate.fromLead', { n: v.basis.lead }) : null,
    v.basis.usual ? t('readyEstimate.fromUsual', { n: v.basis.usual }) : null,
    v.basis.due ? t('readyEstimate.fromDue', { n: v.basis.due }) : null,
  ].filter(Boolean).join(' · ')
  const title = [t('readyEstimate.basis', { list: basis }), v.calendarHours ? t('readyEstimate.calendarHours') : null].filter(Boolean).join('. ')
  return (
    <div className="mt-1 text-xs leading-snug" data-ready-estimate="date" title={title}>
      <p className="text-ink-soft">
        <CalendarClock size={12} aria-hidden="true" className="inline -mt-0.5 mr-1 text-ink-muted" />
        {t('readyEstimate.line', { date: day(v.date) })}
        {v.latest && <span className="text-ink-muted">{', '}{t('readyEstimate.latest', { date: day(v.latest) })}</span>}
      </p>
      {/* What it rests on: how many steps had a Start (the plan's "Limits to say out loud"). */}
      <p className="text-[11px] text-ink-muted mt-0.5" data-ready-basis>{title}</p>
      <OverdueSteps n={v.overdue} />
      {v.lateDays > 0 && (
        <p className="mt-1 w-fit rounded-md px-1.5 py-0.5 font-medium bg-amber-50 text-amber-700 border border-amber-200" data-ready-late>
          {t('readyEstimate.late', { n: v.lateDays })}
        </p>
      )}
    </div>
  )
}

/** Steps past their own due date (sql/190): red, and the words say it. */
function OverdueSteps({ n }: { n: number }) {
  if (n <= 0) return null
  return (
    <p className="mt-1 w-fit rounded-md px-1.5 py-0.5 font-semibold bg-red-50 text-red-700 border border-red-200" data-ready-overdue>
      <AlertTriangle size={11} aria-hidden="true" className="inline -mt-0.5 mr-1" />{t('readyEstimate.overdue', { n })}
    </p>
  )
}

/** Under the due date: asked for only by owners and admins. */
export function ReadyEstimateLine({ jobId }: { jobId: string }) {
  const { isOwner, isOrgAdmin } = usePermissions()
  const allowed = isOwner || isOrgAdmin
  const { data } = useReadyEstimate(jobId, allowed)
  if (!allowed) return null
  return <ReadyEstimateText estimate={data} />
}
