/**
 * One node of the case flow, edited in place (docs/WORK-STEPS-PLAN.md §13.3):
 * who does it, skip it or take the skip back, add a step after it, do it
 * together with another node of the same step, or split it into one node per
 * item. A small dialog by the node; Escape or a press outside closes it.
 *
 * It only says what was asked (`onChange` with the new steps); the caller
 * keeps them (Add Job: the wizard; the job page: Edit flow, saved together).
 */
import { useEffect, useId, useRef, useState } from 'react'
import { X } from 'lucide-react'
import {
  setNodePeople, setNodeSkipped, addStepAfter, mergeNodes, splitNode, mergeCandidates,
  type FlowNode, type FlowSteps,
} from '@shared/workflow/flow'
import { WIZARD_INPUT, FOCUS_RING } from '@/components/NewJobWizard/wizardTheme'
import { t } from '@/lib/i18n'
import { itemsLine, doerLine, type FlowItemInfo, type FlowLabels } from './FlowGraph'

const BTN = `min-h-[38px] px-3 rounded-lg border border-ink-faint/40 bg-bg-card text-sm text-ink hover:border-accent ${FOCUS_RING}`

export function FlowNodeEditor({
  node, nodes, steps, items, labels, people, stageKeys, defaultPeople, at, onChange, onClose,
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
    <div ref={ref} role="dialog" aria-modal="false" aria-labelledby={titleId}
      className="fixed z-[80] card p-4 shadow-panel flex flex-col gap-3 max-h-[80vh] overflow-y-auto" style={{ left, top, width: W }}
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
      ) : (
        <>
          <fieldset className="flex flex-col gap-1">
            <legend className="text-sm font-semibold text-ink-soft mb-1">{t('flow.doer')}</legend>
            <div className="flex flex-col max-h-44 overflow-y-auto rounded-lg border border-ink-faint/25 p-1">
              {people.map(p => {
                const on = node.people.includes(p.id)
                return (
                  <label key={p.id} className="flex items-center gap-2 min-h-[34px] px-2 rounded-md text-sm text-ink hover:bg-bg-sidebar cursor-pointer">
                    <input type="checkbox" className="h-4 w-4" checked={on}
                      onChange={() => onChange(setNodePeople(steps, node, on ? node.people.filter(x => x !== p.id) : [...node.people, p.id]))} />
                    {p.name}
                  </label>
                )
              })}
            </div>
            <span className="text-xs text-ink-muted">{t('flow.doerNow', { who: doerLine(node, labels).text })}</span>
          </fieldset>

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
  )
}
