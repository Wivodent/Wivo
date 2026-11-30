/**
 * Add Job, below the chart: the case flow (docs/WORK-STEPS-PLAN.md §13.1 A3).
 * Built from the items as they are added (useCaseFlow); a node opens its
 * editor (doer, skip, add a step after, do together with…, split). Read only
 * in the review (A4). The phone draws it as a list.
 */
import { useCallback, useState } from 'react'
import type { CaseItem } from '@shared/case'
import type { FlowNode, FlowSteps } from '@shared/workflow/flow'
import { FlowGraph, FlowList } from '@/components/flow/FlowGraph'
import { FlowNodeEditor } from '@/components/flow/FlowNodeEditor'
import { useFlowLabels, flowItemsOf } from '@/components/flow/useFlowLabels'
import { t } from '@/lib/i18n'

export function CaseFlow({
  items, nodes, steps, onSteps, defaultPeople, readOnly, list,
}: {
  items: readonly CaseItem[]
  nodes: readonly FlowNode[]
  steps: FlowSteps
  onSteps?: (steps: FlowSteps) => void
  defaultPeople?: (stageKey: string) => string[]
  readOnly?: boolean
  /** The phone: top to bottom. */
  list?: boolean
}) {
  const { labels, people, stageKeys } = useFlowLabels()
  const [open, setOpen] = useState<{ id: string; at: DOMRect } | null>(null)
  const close = useCallback(() => setOpen(null), [])
  const flowItems = flowItemsOf(items)
  if (items.length === 0) return <p className="text-base text-ink-muted">{t('flow.empty')}</p>
  if (nodes.length === 0) return <p className="text-base text-ink-muted">{t('flow.noSteps')}</p>
  const edit = readOnly || !onSteps ? undefined : (n: FlowNode, at: DOMRect) => setOpen(o => (o?.id === n.id ? null : { id: n.id, at }))
  const node = open ? nodes.find(n => n.id === open.id) ?? null : null

  return (
    <div className="flex flex-col gap-3">
      {list
        ? <FlowList nodes={nodes} items={flowItems} labels={labels} onNode={edit} />
        : <FlowGraph nodes={nodes} items={flowItems} labels={labels} onNode={edit} selectedId={open?.id ?? null} />}
      {!readOnly && <p className="text-sm text-ink-muted">{t('flow.howSet')}</p>}
      {node && onSteps && (
        <FlowNodeEditor node={node} nodes={nodes} steps={steps} items={flowItems} labels={labels} people={people}
          stageKeys={stageKeys} defaultPeople={defaultPeople} at={open!.at} onChange={onSteps} onClose={close} />
      )}
    </div>
  )
}
