/**
 * A job's steps on the phone: one line, top to bottom, each step with the work
 * items it covers and who does it. JobSteps draws it (renderList) with its own
 * rules and dialogs; the step the big button stands for has no buttons here.
 */
import { format } from 'date-fns'
import { Check, MessageCircle, Minus, Play } from 'lucide-react'
import type { FlowNode, NodeState } from '@shared/workflow/flow'
import type { StepListProps } from '../components/JobDetail/JobSteps'
import { doerLine, itemsLine, startedLine } from '../components/flow/FlowGraph'
import { StepDueChip } from '../components/flow/StepDue'
import { t, dateLocale } from '@/lib/i18n'

/** The steps an item filter leaves, in the order they are done. */
export function timelineNodes(nodes: readonly FlowNode[], itemId: string | null): FlowNode[] {
  return nodes
    .filter(n => !itemId || n.itemIds.includes(itemId))
    .slice()
    .sort((a, b) => a.position - b.position)
}

function Dot({ state, started }: { state: NodeState | null; started: boolean }) {
  const base = 'relative z-[1] flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-full'
  if (state === 'done') return <span aria-hidden="true" className={`${base} bg-emerald-600 text-white`}><Check size={20} strokeWidth={3} /></span>
  if (state === 'skipped') return <span aria-hidden="true" className={`${base} border-2 border-dashed border-red-500 bg-bg-card text-red-700`}><Minus size={18} /></span>
  if (state === 'now') {
    return (
      <span aria-hidden="true" className={`${base} ${started ? 'bg-accent text-white ring-4 ring-accent/20' : 'border-2 border-accent bg-bg-card text-accent'}`}>
        <Play size={15} fill="currentColor" strokeWidth={0} />
      </span>
    )
  }
  return <span aria-hidden="true" className={`${base} border-2 border-ink-faint/40 bg-bg-card`} />
}

function stateLine(n: FlowNode, state: NodeState | null): { text: string; cls: string } | null {
  if (state === 'done') {
    return { text: n.doneAt ? t('phone.step.doneAt', { date: format(new Date(n.doneAt), 'd MMM HH:mm', { locale: dateLocale }) }) : t('phone.step.done'), cls: 'text-emerald-800' }
  }
  if (state === 'skipped') return { text: t('phone.step.skipped'), cls: 'text-red-700' }
  if (state === 'now') return { text: t(n.startedAt ? 'phone.step.inProgress' : 'phone.step.ready'), cls: 'text-accent-dark' }
  if (state === 'waiting') return { text: t('phone.step.waiting'), cls: 'text-ink-muted' }
  return null
}

export function FlowTimeline({
  nodes, items, labels, states, onDone, canDone, onStart, canStart, onUndo, canUndo, busyId, onOpenThread, counts, now: nowProp, extra,
  itemId, buttonIds,
}: StepListProps & {
  /** The switch at the top: one work item, or null for all. */
  itemId: string | null
  /** The steps the job's big button works: their Start and Mark done are there. */
  buttonIds: ReadonlySet<string>
}) {
  const now = nowProp ?? new Date()
  const list = timelineNodes(nodes, itemId)
  if (list.length === 0) return <p className="py-4 text-center text-sm text-ink-muted">{t('phone.job.noSteps')}</p>
  return (
    <ol aria-label={t('flow.title')} data-phone-timeline>
      {list.map((n, i) => {
        const state = states?.get(n.id) ?? (n.skipped ? 'skipped' : null)
        const stage = labels.stage(n.stageKey)
        const current = state === 'now'
        const line = stateLine(n, state)
        const covered = itemsLine(n, items)
        const count = counts?.get(n.rowId ?? n.id) ?? 0
        const own = extra ? extra(n) : null
        const here = !buttonIds.has(n.id)
        const startHere = current && here && !!onStart && canStart?.(n) && !n.startedAt
        const doneHere = current && here && !!onDone && canDone?.(n)
        return (
          <li key={n.id} data-phone-node={state ?? 'none'} className="relative flex gap-3">
            {i < list.length - 1 && (
              <span aria-hidden="true" className={`absolute bottom-0 left-[17px] top-9 w-0.5 ${state === 'done' ? 'bg-emerald-600/60' : 'bg-ink-faint/25'}`} />
            )}
            <Dot state={state} started={!!n.startedAt} />
            <div className={`min-w-0 flex-1 ${i < list.length - 1 ? 'pb-4' : ''}`}>
              <div className={`rounded-2xl border py-2 pl-3.5 pr-2 ${current ? 'border-accent bg-bg-card' : state === 'done' ? 'border-emerald-600/15 bg-emerald-50' : 'border-ink-faint/15 bg-bg-card'}`}>
                <div className="flex items-start gap-2">
                  <div className="min-w-0 flex-1">
                    <div className={`break-words text-[16px] font-bold leading-tight ${state === 'skipped' ? 'text-ink-muted line-through' : 'text-ink'}`}>{stage.label}</div>
                    {line && <div className={`mt-0.5 text-[12px] font-semibold ${line.cls}`}>{line.text}</div>}
                    {covered && <div className="mt-0.5 text-[13px] text-ink-soft">{covered}</div>}
                    <div className="mt-0.5 text-[13px] text-ink-soft">
                      {doerLine(n, labels).text}
                      {current && startedLine(n, labels) ? ` · ${startedLine(n, labels)}` : ''}
                    </div>
                    {n.dueAt && !n.doneAt && !n.skipped && (
                      <div className="mt-1"><StepDueChip step={stage.label} at={n.dueAt} now={now} /></div>
                    )}
                  </div>
                  {onOpenThread && (
                    <button type="button" onClick={() => onOpenThread(n)}
                      aria-label={t('chat.openThread', { step: stage.label, items: covered, n: count })}
                      className={`flex h-11 min-w-[44px] flex-shrink-0 items-center justify-center gap-1 rounded-full px-2 text-[12px] font-bold focus:outline-none focus-visible:ring-2 focus-visible:ring-accent ${count > 0 ? 'bg-accent text-white' : 'text-ink-muted'}`}>
                      <MessageCircle size={18} aria-hidden="true" />{count > 0 ? count : null}
                    </button>
                  )}
                </div>
                {(startHere || doneHere) && (
                  <div className="mt-2 flex gap-2">
                    {startHere && (
                      <button type="button" disabled={busyId === n.id} onClick={() => onStart!(n)}
                        aria-label={t('flow.startOn', { step: stage.label, items: covered })}
                        className="min-h-[44px] flex-1 rounded-xl border border-seg bg-bg-card px-2 text-sm font-bold text-ink disabled:opacity-50">
                        {t('flow.start')}
                      </button>
                    )}
                    {doneHere && (
                      <button type="button" disabled={busyId === n.id} onClick={() => onDone!(n)}
                        aria-label={t('flow.doneOn', { step: stage.label, items: covered })}
                        className="min-h-[44px] flex-1 rounded-xl bg-seg px-2 text-sm font-bold text-seg-ink disabled:opacity-50">
                        {t('flow.done')}
                      </button>
                    )}
                  </div>
                )}
                {state === 'done' && onUndo && canUndo?.(n) && (
                  <button type="button" disabled={busyId === n.id} onClick={() => onUndo(n)}
                    aria-label={t('flow.undoOn', { step: stage.label, items: covered })}
                    className="mt-1 min-h-[44px] rounded-xl border border-ink-faint/40 px-3 text-sm font-semibold text-ink disabled:opacity-50">
                    {t('flow.undo')}
                  </button>
                )}
                {own && <div className="mt-2 flex flex-col gap-1.5" data-node-own={n.stageKey}>{own}</div>}
              </div>
            </div>
          </li>
        )
      })}
    </ol>
  )
}
