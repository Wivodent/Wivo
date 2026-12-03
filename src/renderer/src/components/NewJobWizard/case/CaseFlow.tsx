/**
 * Add Job, below the chart: the case flow (docs/WORK-STEPS-PLAN.md §13.1 A3).
 * Built from the items as they are added (useCaseFlow); a node opens its
 * editor (doer, skip, add a step after, do together with…, split). Read only
 * in the review (A4). The phone draws it as a list.
 *
 * Each step's due date (sql/190): proposed from the job's due date and shown
 * on the node; the editor sets one by hand. `dueOnly`: step 3, where the flow
 * is otherwise read only, a node opens the date alone.
 */
import { useCallback, useId, useState } from 'react'
import type { CaseItem } from '@shared/case'
import { mergeNodes, splitNode, type FlowNode, type FlowSteps, type LostEdit } from '@shared/workflow/flow'
import type { FlowRebuildOffer } from './useCaseFlow'
import { FlowGraph, FlowList } from '@/components/flow/FlowGraph'
import { FlowNodeEditor } from '@/components/flow/FlowNodeEditor'
import { useFlowLabels, flowItemsOf } from '@/components/flow/useFlowLabels'
import { t } from '@/lib/i18n'

export function CaseFlow({
  items, nodes, steps, onSteps, defaultPeople, readOnly, list, rebuild, proposed, dueOnly, now,
}: {
  items: readonly CaseItem[]
  nodes: readonly FlowNode[]
  steps: FlowSteps
  onSteps?: (steps: FlowSteps) => void
  defaultPeople?: (stageKey: string) => string[]
  readOnly?: boolean
  /** The phone: top to bottom. */
  list?: boolean
  /** A rebuild that would drop edits made by hand: asked here (useCaseFlow). */
  rebuild?: FlowRebuildOffer | null
  /** What the proposal gives each step (useCaseFlow): the editor offers the date. */
  proposed?: ReadonlyMap<string, string | null>
  /** Only the dates can be changed here. */
  dueOnly?: boolean
  now?: Date
}) {
  const { labels, people, stageKeys } = useFlowLabels()
  const [open, setOpen] = useState<{ id: string; at: DOMRect } | null>(null)
  const close = useCallback(() => setOpen(null), [])
  const offerId = useId()
  const flowItems = flowItemsOf(items)
  if (items.length === 0) return <p className="text-base text-ink-muted">{t('flow.empty')}</p>
  if (nodes.length === 0) return <p className="text-base text-ink-muted">{t('flow.noSteps')}</p>
  const edit = (readOnly && !dueOnly) || !onSteps ? undefined : (n: FlowNode, at: DOMRect) => setOpen(o => (o?.id === n.id ? null : { id: n.id, at }))
  const node = open ? nodes.find(n => n.id === open.id) ?? null : null
  const merge = edit && onSteps && !dueOnly ? (a: FlowNode, b: FlowNode) => onSteps(mergeNodes(steps, a, b)) : undefined
  const split = edit && onSteps && !dueOnly ? (n: FlowNode) => onSteps(splitNode(steps, n)) : undefined

  const offer = rebuild && rebuild.lost.length > 0 ? rebuild : null
  const lostLine = (l: LostEdit) => {
    const step = labels.stage(l.key).label
    const item = flowItems.find(i => i.id === l.itemId)?.label ?? ''
    const what = l.change === 'people'
      ? (l.people ?? []).map(id => labels.person(id)?.name).filter(Boolean).join(', ') || t('flow.nobody')
      : t(l.change === 'skipped' ? 'flow.lost.skipped' : l.change === 'unskipped' ? 'flow.lost.unskipped' : 'flow.lost.together')
    return `${step} · ${item}: ${what}`
  }

  return (
    <div className="flex flex-col gap-3">
      {offer && (
        <div role="alertdialog" aria-labelledby={`${offerId}-t`} aria-describedby={`${offerId}-b`}
          className="rounded-xl border border-amber-400/70 bg-amber-500/10 p-4 flex flex-col gap-2">
          <p id={`${offerId}-t`} className="text-base font-bold text-ink">{t('flow.rebuild.title')}</p>
          <p id={`${offerId}-b`} className="text-sm text-ink-soft">{t('flow.rebuild.body')}</p>
          <ul className="text-sm text-ink list-disc pl-5 space-y-0.5">
            {offer.lost.map((l, i) => <li key={`${l.itemId}-${l.key}-${l.change}-${i}`}>{lostLine(l)}</li>)}
          </ul>
          <div className="flex flex-wrap gap-2 pt-1">
            <button type="button" onClick={offer.keep}
              className="min-h-[40px] px-4 rounded-xl bg-accent text-white text-sm font-bold focus:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2">
              {t('flow.rebuild.keep')}
            </button>
            <button type="button" onClick={offer.rebuild}
              className="min-h-[40px] px-4 rounded-xl border border-ink-faint/40 bg-bg-card text-sm font-semibold text-ink hover:border-accent focus:outline-none focus-visible:ring-2 focus-visible:ring-accent">
              {t('flow.rebuild.rebuild')}
            </button>
          </div>
          <p className="text-xs text-ink-muted">{t('flow.rebuild.keepMeans')}</p>
        </div>
      )}
      {list
        ? <FlowList nodes={nodes} items={flowItems} labels={labels} onNode={edit} onMerge={merge} onSplit={split} now={now} />
        : <FlowGraph nodes={nodes} items={flowItems} labels={labels} onNode={edit} onMerge={merge} onSplit={split} selectedId={open?.id ?? null} now={now} />}
      {!readOnly && <p className="text-sm text-ink-muted">{t('flow.howSet')}</p>}
      {dueOnly && proposed && proposed.size > 0 && <p className="text-sm text-ink-muted">{t('stepDue.wizardHelp')}</p>}
      {node && onSteps && (
        <FlowNodeEditor node={node} nodes={nodes} steps={steps} items={flowItems} labels={labels} people={people}
          stageKeys={stageKeys} defaultPeople={defaultPeople} at={open!.at} onChange={onSteps} onClose={close}
          due={{ proposed: proposed?.get(node.id) ?? null, only: dueOnly }} />
      )}
    </div>
  )
}
