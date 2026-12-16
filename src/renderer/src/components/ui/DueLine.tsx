/**
 * A job's due day on a card (the 2026 look): "Due Thu 17 Dec" with a
 * calendar, muted; past it and not done, "Overdue · Fri 11 Dec" in the
 * theme's late colour with a warning sign, and the step that is late too
 * when one is named ("Overdue · Fri 11 Dec · Milling"). Today: the time too.
 */
import { format, isPast, isToday } from 'date-fns'
import { AlertTriangle, CalendarDays } from 'lucide-react'
import { toDate } from '../../lib/dates'
import { t, dateLocale } from '@/lib/i18n'

export function dueDay(date: Date): string {
  return isToday(date) ? t('ui.today', { time: format(date, 'HH:mm') }) : format(date, 'EEE d MMM', { locale: dateLocale })
}

export function DueLine({ deadline, isDone = false, lateStep = null, className = '' }: {
  deadline: string | null | undefined
  isDone?: boolean
  /** The overdue step behind an overdue job: named on the same line. */
  lateStep?: string | null
  className?: string
}) {
  const date = toDate(deadline ?? null)
  if (!date) return null
  const overdue = !isDone && isPast(date)
  const day = dueDay(date)
  return overdue ? (
    <p className={`flex items-center gap-1.5 text-[13px] font-semibold text-late ${className}`} data-due="overdue">
      <AlertTriangle size={14} aria-hidden="true" className="flex-shrink-0" />
      <span className="min-w-0 break-words">{lateStep ? t('jobCard.overdueStep', { date: day, step: lateStep }) : t('jobCard.overdue', { date: day })}</span>
    </p>
  ) : (
    <p className={`flex items-center gap-1.5 text-[13px] text-ink-muted ${className}`} data-due>
      <CalendarDays size={14} aria-hidden="true" className="flex-shrink-0" />{t('jobCard.due', { date: day })}
    </p>
  )
}
