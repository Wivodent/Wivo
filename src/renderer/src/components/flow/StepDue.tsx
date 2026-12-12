/**
 * A step's due date (sql/190) as the flow, the board card and the phone show
 * it: "Due Tue 9 Dec 13:00", and in red "Overdue · Tue 9 Dec 13:00" when it
 * has passed and the step is not done. A done or skipped step shows none.
 * The words carry the state, not the colour alone.
 */
import { format } from 'date-fns'
import { CalendarClock, AlertTriangle } from 'lucide-react'
import { stepDueState } from '@shared/schedule/stepDue'
import type { FlowNode } from '@shared/workflow/flow'
import { toDate } from '@/lib/dates'
import { t, dateLocale } from '@/lib/i18n'

/** "Tue 9 Dec 13:00". */
export function stepDueDate(at: string): string {
  const d = toDate(at)
  return d ? format(d, 'EEE d MMM HH:mm', { locale: dateLocale }) : ''
}

/** "3 Dec 15:00": short enough for a node of the drawing. */
export function stepDueShort(at: string): string {
  const d = toDate(at)
  return d ? format(d, 'd MMM HH:mm', { locale: dateLocale }) : ''
}

/** The line in words: "Due …" or "Overdue · …"; empty when the step shows no date. */
export function stepDueText(n: Pick<FlowNode, 'dueAt' | 'doneAt' | 'skipped'>, now: Date, short = false): string {
  const state = stepDueState(n, now)
  if (!state) return ''
  return t(state === 'overdue' ? 'stepDue.overdue' : 'stepDue.due', { date: (short ? stepDueShort : stepDueDate)(n.dueAt!) })
}

export function StepDueLine({ node, now, size = 'sm' }: {
  node: Pick<FlowNode, 'dueAt' | 'doneAt' | 'skipped' | 'dueManual'>
  now: Date
  /** sm: a node of the drawing; md: the phone's list. */
  size?: 'sm' | 'md'
}) {
  const state = stepDueState(node, now)
  if (!state) return null
  const over = state === 'overdue'
  const Icon = over ? AlertTriangle : CalendarClock
  return (
    <span data-step-due={state} title={[stepDueText(node, now), node.dueManual ? t('stepDue.byHand') : null].filter(Boolean).join('. ')}
      className={`flex ${size === 'md' ? 'items-start' : 'items-center'} gap-1 min-w-0 ${size === 'md' ? 'text-sm' : 'text-[11px]'} ${over ? 'font-bold text-red-700' : 'text-ink-soft'}`}>
      <Icon size={size === 'md' ? 14 : 11} aria-hidden="true" className={`flex-shrink-0 ${size === 'md' ? 'mt-0.5' : ''}`} />
      {/* The drawing's node: one line; the phone: it may wrap (two side by side are narrow). */}
      <span className={size === 'md' ? 'min-w-0 break-words' : 'truncate'}>{stepDueText(node, now, true)}</span>
    </span>
  )
}

/**
 * A board card's or a phone row's step date: "Milling · Tue 9 Dec 13:00", in
 * red "Milling overdue · …". The step names it, the words say overdue.
 */
export function StepDueChip({ step, at, now }: { step: string; at: string; now: Date }) {
  const state = stepDueState({ dueAt: at, doneAt: null, skipped: false }, now)
  if (!state) return null
  const over = state === 'overdue'
  const text = t(over ? 'stepDue.cardOverdue' : 'stepDue.card', { step, date: stepDueDate(at) })
  const Icon = over ? AlertTriangle : CalendarClock
  return (
    <span data-step-due={state} title={text}
      className={`inline-flex max-w-full items-center gap-1 text-xs px-2 py-0.5 rounded-full font-medium border ${over
        ? 'bg-red-100 text-red-700 border-red-200' : 'bg-bg-sidebar text-ink-soft border-ink-faint/30'}`}>
      <Icon size={10} aria-hidden="true" className="flex-shrink-0" />
      <span className="truncate">{text}</span>
    </span>
  )
}
