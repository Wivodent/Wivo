/**
 * The case flow drawn (docs/WORK-STEPS-PLAN.md §13; canvas board JobFlow):
 * nodes in columns, joined by a line per item in the item's colour (grey
 * where several items run together), solid where reached and dashed where
 * not. Add Job draws the plan (no states: every line solid); the job page
 * draws its progress, with Done on the current nodes.
 *
 * Presentational: what a step and a person are called comes in as functions
 * (useFlowLabels), so the preview page and the tests draw it without a
 * database.
 */
import { Check } from 'lucide-react'
import { layoutFlow, type FlowNode, type NodeState } from '@shared/workflow/flow'
import { WivoIcon, type IconKey } from '@/components/icons/WivoIcon'
import { initials } from '@/lib/stageAssign'
import { t } from '@/lib/i18n'

export interface FlowItemInfo { id: string; color: string; label: string }
export interface FlowStageInfo { label: string; icon: IconKey | null }
export interface FlowPersonInfo { name: string; named: boolean }

export interface FlowLabels {
  stage: (key: string) => FlowStageInfo
  person: (id: string) => FlowPersonInfo | null
}

export const NODE_W = 184
export const NODE_H = 100
const GAP_X = 36
const GAP_Y = 24
const PAD = 12
const SHARED = '#94a3b8'

/** The items a node covers, in words: "All items" when it covers every one of several. */
export function itemsLine(node: Pick<FlowNode, 'itemIds'>, items: readonly FlowItemInfo[]): string {
  if (items.length > 1 && items.every(i => node.itemIds.includes(i.id))) return t('flow.allItems')
  return items.filter(i => node.itemIds.includes(i.id)).map(i => i.label).join(', ')
}

/** Who does a node, in words: the first name and "+N". */
export function doerLine(node: Pick<FlowNode, 'people'>, labels: FlowLabels): { text: string; first: FlowPersonInfo | null } {
  const known = node.people.map(labels.person).filter((p): p is FlowPersonInfo => !!p)
  if (known.length === 0) return { text: t('flow.nobody'), first: null }
  return { text: known.length > 1 ? `${known[0].name} +${known.length - 1}` : known[0].name, first: known[0] }
}

const STATE_KEY = { done: 'flow.state.done', now: 'flow.state.now', waiting: 'flow.state.waiting', skipped: 'flow.state.skipped' } as const

export function FlowGraph({
  nodes, items, labels, states, onNode, onDone, canDone, busyId, selectedId, ariaLabel,
}: {
  nodes: readonly FlowNode[]
  items: readonly FlowItemInfo[]
  labels: FlowLabels
  /** The job page: each node's state. Absent: a plan (Add Job, the review). */
  states?: ReadonlyMap<string, NodeState>
  /** Edit: a node is a button that opens its editor. */
  onNode?: (node: FlowNode, at: DOMRect) => void
  /** Done on a current node. */
  onDone?: (node: FlowNode) => void
  canDone?: (node: FlowNode) => boolean
  busyId?: string | null
  selectedId?: string | null
  ariaLabel?: string
}) {
  const order = items.map(i => i.id)
  const layout = layoutFlow(nodes, order)
  // With Done on the current nodes, every node is a little taller: the button runs full width under the doer.
  const nodeH = onDone && states ? NODE_H + 34 : NODE_H
  const colorOf = (id: string) => items.find(i => i.id === id)?.color ?? SHARED
  const height = Math.max(1, layout.rows) * (nodeH + GAP_Y) - GAP_Y + PAD * 2
  const width = Math.max(1, layout.columns) * (NODE_W + GAP_X) - GAP_X + PAD * 2
  const perCol = new Map<number, number>()
  for (const n of nodes) { const c = layout.at.get(n.id)!.col; perCol.set(c, (perCol.get(c) ?? 0) + 1) }
  const pos = (n: FlowNode) => {
    const { col, row } = layout.at.get(n.id)!
    const k = perCol.get(col) ?? 1
    const top = PAD + ((layout.rows - k) * (nodeH + GAP_Y)) / 2
    return { x: PAD + col * (NODE_W + GAP_X), y: top + row * (nodeH + GAP_Y) }
  }
  const byId = new Map(nodes.map(n => [n.id, n]))
  const reached = (n: FlowNode) => !states || states.get(n.id) === 'done' || states.get(n.id) === 'skipped'

  return (
    <div className="overflow-x-auto" role="group" aria-label={ariaLabel ?? t('flow.title')}>
      <div className="relative" style={{ width, height, minWidth: width }}>
        <svg aria-hidden="true" width={width} height={height} className="absolute inset-0">
          {layout.edges.map(e => {
            const a = byId.get(e.from)!, b = byId.get(e.to)!
            const pa = pos(a), pb = pos(b)
            const sx = pa.x + NODE_W, sy = pa.y + nodeH / 2, tx = pb.x - 4, ty = pb.y + nodeH / 2
            const mx = (sx + tx) / 2
            const color = e.itemIds.length > 1 ? SHARED : colorOf(e.itemIds[0])
            return (
              <g key={`${e.from}>${e.to}`} data-edge={`${a.stageKey}>${b.stageKey}`}>
                <path d={`M${sx} ${sy} C${mx} ${sy} ${mx} ${ty} ${tx} ${ty}`} fill="none" stroke={color} strokeWidth={2.5}
                  strokeLinecap="round" strokeDasharray={reached(a) ? undefined : '5 5'} />
                <path d={`M${tx - 6} ${ty - 5} L${tx} ${ty} L${tx - 6} ${ty + 5}`} fill="none" stroke={color} strokeWidth={2.5}
                  strokeLinecap="round" strokeLinejoin="round" />
              </g>
            )
          })}
        </svg>
        {nodes.map(n => {
          const p = pos(n)
          const state = states?.get(n.id) ?? (n.skipped ? 'skipped' : null)
          const stage = labels.stage(n.stageKey)
          const doer = doerLine(n, labels)
          const dots = items.filter(i => n.itemIds.includes(i.id))
          const done = state === 'done'
          const now = state === 'now'
          const tone = done
            ? 'border border-emerald-300 bg-emerald-50 text-ink'
            : now ? 'border-2 border-accent bg-bg-card shadow-panel'
              : state === 'skipped' ? 'border border-dashed border-ink-faint/50 bg-bg-card opacity-70'
                : 'border border-ink-faint/30 bg-bg-card'
          // Done sits in the footer, in place of the state (it says what it does: "Mark done").
          const doneBtn = !onNode && now && onDone && canDone?.(n) ? (
            <button type="button" disabled={busyId === n.id} onClick={() => onDone(n)}
              aria-label={t('flow.doneOn', { step: stage.label, items: itemsLine(n, items) })}
              className="w-full min-h-[30px] px-2 rounded-lg bg-accent text-white text-xs font-bold truncate disabled:opacity-50">
              {t('flow.done')}
            </button>
          ) : null
          const body = (
            <>
              <span className="flex items-center gap-2 min-w-0">
                {stage.icon && <WivoIcon name={stage.icon} size={18} className={done ? 'text-emerald-700' : now ? 'text-accent' : 'text-ink-soft'} />}
                <span className={`truncate text-[14px] font-bold ${state === 'skipped' ? 'line-through text-ink-muted' : 'text-ink'}`}>{stage.label}</span>
              </span>
              <span className="flex items-center gap-1.5 text-xs text-ink-soft min-w-0">
                <span className="flex flex-shrink-0">
                  {dots.map((d, i) => (
                    <span key={d.id} aria-hidden="true" className="w-2.5 h-2.5 rounded-full border border-bg-card" style={{ background: d.color, marginLeft: i ? -4 : 0 }} />
                  ))}
                </span>
                <span className="truncate">{itemsLine(n, items)}</span>
              </span>
              <span className="flex items-center justify-between gap-1.5 min-w-0">
                <span className="flex items-center gap-1.5 min-w-0">
                  <span aria-hidden="true" className="w-[22px] h-[22px] flex-shrink-0 rounded-full bg-bg-sidebar text-ink-soft text-[10px] font-bold flex items-center justify-center">
                    {doer.first?.named ? initials(doer.first.name) : '·'}
                  </span>
                  <span className="truncate text-[12.5px] text-ink">{doer.text}</span>
                </span>
                {state && !doneBtn && (
                  <span className={`flex-shrink-0 text-xs font-bold ${done ? 'text-emerald-700' : now ? 'text-accent' : 'text-ink-muted'}`}>
                    {done && <Check size={12} className="inline -mt-0.5 mr-0.5" aria-hidden="true" />}{t(STATE_KEY[state])}
                  </span>
                )}
              </span>
              {doneBtn}
            </>
          )
          const box = { left: p.x, top: p.y, width: NODE_W, height: nodeH }
          const cls = `absolute rounded-2xl px-3 py-2.5 flex flex-col ${nodeH > NODE_H ? 'gap-2.5' : 'justify-between'} text-left ${tone} ${selectedId === n.id ? 'ring-2 ring-accent ring-offset-2' : ''}`
          if (onNode) {
            return (
              <button key={n.id} type="button" data-node={n.stageKey} style={box} aria-haspopup="dialog" aria-expanded={selectedId === n.id}
                aria-label={t('flow.editNode', { step: stage.label, items: itemsLine(n, items) })}
                className={`${cls} hover:border-accent focus:outline-none focus-visible:ring-2 focus-visible:ring-accent`}
                onClick={e => onNode(n, e.currentTarget.getBoundingClientRect())}>
                {body}
              </button>
            )
          }
          return (
            <div key={n.id} data-node={n.stageKey} style={box} className={cls}>
              {body}
            </div>
          )
        })}
      </div>
    </div>
  )
}

/** The flow as a list, top to bottom: the phone. Nodes of one column stand side by side. */
export function FlowList({
  nodes, items, labels, states, onDone, canDone, busyId, onNode,
}: {
  nodes: readonly FlowNode[]
  items: readonly FlowItemInfo[]
  labels: FlowLabels
  states?: ReadonlyMap<string, NodeState>
  onDone?: (node: FlowNode) => void
  canDone?: (node: FlowNode) => boolean
  busyId?: string | null
  onNode?: (node: FlowNode, at: DOMRect) => void
}) {
  const layout = layoutFlow(nodes, items.map(i => i.id))
  const cols: FlowNode[][] = []
  for (const n of nodes) {
    const c = layout.at.get(n.id)!.col
    ;(cols[c] ??= []).push(n)
  }
  return (
    <ol className="flex flex-col gap-2" aria-label={t('flow.title')}>
      {cols.map((col, ci) => (
        <li key={ci} className="flex flex-col gap-2">
          {ci > 0 && <span aria-hidden="true" className="self-center text-ink-faint leading-none">↓</span>}
          <div className={`grid gap-2 ${col.length > 1 ? 'grid-cols-2' : 'grid-cols-1'}`}>
            {col.map(n => {
              const state = states?.get(n.id) ?? (n.skipped ? 'skipped' : null)
              const stage = labels.stage(n.stageKey)
              const now = state === 'now'
              const dots = items.filter(i => n.itemIds.includes(i.id))
              const inner = (
                <>
                  <span className="flex items-center gap-2">
                    {stage.icon && <WivoIcon name={stage.icon} size={18} />}
                    <span className={`font-bold text-[15px] ${state === 'skipped' ? 'line-through text-ink-muted' : 'text-ink'}`}>{stage.label}</span>
                    {state && <span className={`ml-auto text-xs font-bold ${state === 'done' ? 'text-emerald-700' : now ? 'text-accent' : 'text-ink-muted'}`}>{t(STATE_KEY[state])}</span>}
                  </span>
                  <span className="flex items-center gap-1.5 text-sm text-ink-soft">
                    {dots.map(d => <span key={d.id} aria-hidden="true" className="w-2.5 h-2.5 rounded-full" style={{ background: d.color }} />)}
                    <span className="truncate">{itemsLine(n, items)}</span>
                  </span>
                  <span className="text-sm text-ink">{doerLine(n, labels).text}</span>
                </>
              )
              const cls = `rounded-xl p-3 flex flex-col gap-1 text-left ${state === 'done' ? 'border border-emerald-300 bg-emerald-50'
                : now ? 'border-2 border-accent bg-bg-card' : 'border border-ink-faint/30 bg-bg-card'}`
              return onNode ? (
                <button key={n.id} type="button" className={`${cls} min-h-[44px]`} onClick={e => onNode(n, e.currentTarget.getBoundingClientRect())}>{inner}</button>
              ) : (
                <div key={n.id} className={cls}>
                  {inner}
                  {now && onDone && canDone?.(n) && (
                    <button type="button" disabled={busyId === n.id} onClick={() => onDone(n)}
                      className="mt-1 min-h-[44px] rounded-lg bg-accent text-white text-sm font-bold disabled:opacity-50">
                      {t('flow.done')}
                    </button>
                  )}
                </div>
              )
            })}
          </div>
        </li>
      ))}
    </ol>
  )
}
