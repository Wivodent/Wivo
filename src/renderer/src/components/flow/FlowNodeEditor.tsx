/**
 * One node of the case flow, edited in place (docs/WORK-STEPS-PLAN.md §13.3):
 * who does it, skip it or take the skip back, add a step after it, do it
 * together with another node of the same step, or split it into one node per
 * item. A small dialog by the node; Escape or a press outside closes it.
 *
 * It only says what was asked (`onChange` with the new steps); the caller
 * keeps them (Add Job: the wizard; the job page: Edit flow, saved together).
 *
 * The step's due date (sql/190), when `due` is given: a date and an optional
 * time (17:00 when none, as the job's due date). A date typed here is set by
 * hand: it stays when the job's due date moves. "Use the proposed date" gives
 * it back to the proposal. `due.only`: the editor holds the date alone (Add
 * Job's step 3, where the flow is otherwise read only).
 */
import { useEffect, useId, useRef, useState } from 'react'
import { X } from 'lucide-react'
import {
  setNodePeople, setNodeSkipped, setNodeDue, addStepAfter, mergeNodes, splitNode, mergeCandidates,
  type FlowNode, type FlowSteps,
} from '@shared/workflow/flow'
import { WIZARD_INPUT, FOCUS_RING } from '@/components/NewJobWizard/wizardTheme'
import { TimeInput } from '@/components/ui/TimeInput'
import { toLocalInput, fromLocalInput } from '@/lib/dates'
import { t } from '@/lib/i18n'
import { itemsLine, doerLine, type FlowItemInfo, type FlowLabels } from './FlowGraph'
import { stepDueDate } from './StepDue'
import { Layer } from '../ui/Layer'

/** What the editor knows of the step's due date. */
export interface NodeDueInfo {
  /** The date the proposal gives this step (the job's due date set), else null. */
  proposed: string | null
  /** Only the date is edited here. */
  only?: boolean
}

/** The date and time fields of a due date: a moment from "YYYY-MM-DD" and "HH:MM" (17:00 when none). */
export function dueFromFields(date: string, time: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null
  return fromLocalInput(`${date}T${/^\d{2}:\d{2}$/.test(time) ? time : '17:00'}`)
}

function DueFields({ node, steps, due, onChange }: {
  node: FlowNode; steps: FlowSteps; due: NodeDueInfo; onChange: (steps: FlowSteps) => void
}) {
  const dateId = useId()
  const timeId = useId()
  const local = toLocalInput(node.dueAt ?? null)
  const date = local.slice(0, 10)
  const time = local.slice(11, 16)
  const set = (d: string, tm: string) => onChange(setNodeDue(steps, node, dueFromFields(d, tm), true))
  return (
    <fieldset className="flex flex-col gap-1" data-due-editor>
      <legend className="text-sm font-semibold text-ink-soft mb-1">{t('stepDue.label')}</legend>
      <div className="flex gap-2">
        <label htmlFor={dateId} className="sr-only">{t('stepDue.date')}</label>
        <input id={dateId} type="date" className={WIZARD_INPUT} value={date}
          onChange={e => set(e.target.value, time)} />
        <label htmlFor={timeId} className="sr-only">{t('stepDue.time')}</label>
        <TimeInput id={timeId} className={`${WIZARD_INPUT} max-w-[90px]`} value={time} placeholder="17:00"
          onChange={e => set(date, e.target.value)} />
      </div>
      <span className="text-xs text-ink-muted">
        {node.dueManual ? t('stepDue.byHand') : due.proposed ? t('stepDue.proposed') : t('stepDue.noJobDue')}
      </span>
      {node.dueManual && due.proposed && (
        <button type="button" className={`${BTN} self-start`} onClick={() => onChange(setNodeDue(steps, node, null, false))}>
          {t('stepDue.useProposed', { date: stepDueDate(due.proposed) })}
        </button>
      )}
    </fieldset>
  )
}

/** The team with a step's possible people first (sql/212), each list in its own order. */
export function possibleFirst<P extends { id: string }>(people: readonly P[], candidates: readonly string[] | undefined): P[] {
  if (!candidates?.length) return [...people]
  return [...people.filter(p => candidates.includes(p.id)), ...people.filter(p => !candidates.includes(p.id))]
}

const BTN = `min-h-[38px] px-3 rounded-lg border border-ink-faint/40 bg-bg-card text-sm text-ink hover:border-accent ${FOCUS_RING}`

export function FlowNodeEditor({
  node, nodes, steps, items, labels, people, stageKeys, defaultPeople, at, onChange, onClose, due,
}: {
  node: FlowNode
  nodes: readonly FlowNode[]
  steps: FlowSteps
  items: readonly FlowItemInfo[]
  labels: FlowLabels
  /** Everyone who can be put on a step. */
  people: readonly { id: string; name: string }[]
  /** The clinic's steps, in order: what "Add a step after" offers. */
  stageKeys: readonly string[]
  /** Who a step added here gets: the clinic's default people for it. */
  defaultPeople?: (stageKey: string) => string[]
  /** Where the node is on screen. */
  at: DOMRect | null
  onChange: (steps: FlowSteps) => void
  onClose: () => void
  /** The step's due date can be set here (sql/190). */
  due?: NodeDueInfo
}) {
  const ref = useRef<HTMLDivElement>(null)
  const titleId = useId()
  const addId = useId()
  const [adding, setAdding] = useState('')
  const stage = labels.stage(node.stageKey)
  const candidates = mergeCandidates(nodes, node)
  // A step every one of the node's items has already cannot be added after it.
  const addable = stageKeys.filter(k => node.itemIds.some(id => !steps[id]?.steps.some(s => s.key === k)))
  const locked = !!node.doneAt

  useEffect(() => {
    ref.current?.querySelector<HTMLElement>('input, button, select')?.focus()
    const away = (e: PointerEvent) => { if (!ref.current?.contains(e.target as Node)) onClose() }
    window.addEventListener('pointerdown', away)
    return () => window.removeEventListener('pointerdown', away)
  }, [onClose])

  const W = 300
  const vw = typeof window === 'undefined' ? 1280 : window.innerWidth
  const vh = typeof window === 'undefined' ? 800 : window.innerHeight
  const left = at ? Math.max(8, Math.min(at.left, vw - W - 8)) : 8
  const top = at ? Math.max(8, Math.min(at.bottom + 6, vh - 460)) : 8
  const apply = (next: FlowSteps) => { onChange(next); onClose() }

  return (
    <Layer>
      <div ref={ref} role="dialog" aria-modal="false" aria-labelledby={titleId}
        className="fixed z-modal card p-4 shadow-panel flex flex-col gap-3 max-h-[80vh] overflow-y-auto" style={{ left, top, width: W }}
        onKeyDown={e => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); onClose() } }}>
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h3 id={titleId} className="text-base font-bold text-ink">{stage.label}</h3>
            <p className="text-sm text-ink-muted truncate">{itemsLine(node, items)}</p>
          </div>
          <button type="button" onClick={onClose} aria-label={t('flow.close')} className={`min-h-[32px] px-1.5 rounded-lg text-ink-muted hover:text-ink ${FOCUS_RING}`}>
            <X size={18} />
          </button>
        </div>

        {locked ? (
          <p className="text-sm text-ink-soft">{t('flow.doneLocked')}</p>
        ) : due?.only ? (
          node.skipped ? <p className="text-sm text-ink-soft">{t('stepDue.skippedNone')}</p>
            : <DueFields node={node} steps={steps} due={due} onChange={onChange} />
        ) : (
          <>
            <fieldset className="flex flex-col gap-1">
              <legend className="text-sm font-semibold text-ink-soft mb-1">{t('flow.doer')}</legend>
              <div className="flex flex-col max-h-44 overflow-y-auto rounded-lg border border-ink-faint/25 p-1">
                {/* One doer (sql/212): choosing a person replaces the one before; the template's possible people come first. */}
                {possibleFirst(people, node.candidates).map(p => {
                  const on = node.people.includes(p.id)
                  return (
                    <label key={p.id} className="flex items-center gap-2 min-h-[34px] px-2 rounded-md text-sm text-ink hover:bg-bg-sidebar cursor-pointer">
                      <input type="checkbox" className="h-4 w-4" checked={on}
                        onChange={() => onChange(setNodePeople(steps, node, on ? [] : [p.id]))} />
                      <span className="flex-1 truncate">{p.name}</span>
                      {node.candidates?.includes(p.id) && <span className="text-xs text-ink-muted">{t('flow.possibleDoer')}</span>}
                    </label>
                  )
                })}
              </div>
              <span className="text-xs text-ink-muted">{t('flow.doerNow', { who: doerLine(node, labels).text })}</span>
            </fieldset>

            {due && !node.skipped && <DueFields node={node} steps={steps} due={due} onChange={onChange} />}

            <div className="flex flex-wrap gap-2">
              <button type="button" className={BTN} onClick={() => apply(setNodeSkipped(steps, node, !node.skipped))}>
                {node.skipped ? t('flow.unskip') : t('flow.skip')}
              </button>
              {node.itemIds.length > 1 && (
                <button type="button" className={BTN} onClick={() => apply(splitNode(steps, node))}>{t('flow.split')}</button>
              )}
            </div>

            {candidates.length > 0 && (
              <div className="flex flex-col gap-1">
                <span className="text-sm font-semibold text-ink-soft">{t('flow.together')}</span>
                {candidates.map(c => (
                  <button key={c.id} type="button" className={`${BTN} text-left`} onClick={() => apply(mergeNodes(steps, node, c))}>
                    {itemsLine(c, items)} · {doerLine(c, labels).text}
                  </button>
                ))}
              </div>
            )}

            {addable.length > 0 && (
              <div className="flex flex-col gap-1">
                <label htmlFor={addId} className="text-sm font-semibold text-ink-soft">{t('flow.addAfter')}</label>
                <div className="flex gap-2">
                  <select id={addId} className={WIZARD_INPUT} value={adding} onChange={e => setAdding(e.target.value)}>
                    <option value="">{t('flow.chooseStep')}</option>
                    {addable.map(k => <option key={k} value={k}>{labels.stage(k).label}</option>)}
                  </select>
                  <button type="button" className={BTN} disabled={!adding}
                    onClick={() => apply(addStepAfter(steps, node, adding, defaultPeople?.(adding) ?? []))}>
                    {t('flow.add')}
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </Layer>
  )
}
