/**
 * The case flow drawn (docs/WORK-STEPS-PLAN.md §13; canvas board JobFlow):
 * each item in its own lane, a node per step, joined by a line in the item's
 * colour (grey where several items run together), solid where reached and
 * dashed where not. Add Job draws the plan (no states: every line solid); the
 * job page draws its progress, with "Mark done" on the current nodes.
 *
 * Colours: a node for one item is tinted with that item's colour (its lane);
 * a node for several is neutral with a thin strip of their colours. The step
 * icon has the step's own colour. Done: a green tick; now: the accent border
 * and a shadow; waiting: plain; skipped: a light red with a dashed red border
 * and "Skipped" in red. All text stays dark on the light tints (≥ 4.5:1 in
 * Light and Contrast: the flow sits on a white card in both).
 *
 * Nodes of the same step side by side with the same doer offer "Do together"
 * (a small link between them); a shared node offers "Split".
 *
 * It fits the width it has: compact nodes, and scaled down when still too
 * wide (to 60 %; below that it scrolls sideways).
 *
 * Presentational: what a step and a person are called comes in as functions
 * (useFlowLabels), so the preview page and the tests draw it without a
 * database.
 */
import { useLayoutEffect, useRef, useState } from 'react'
import { Check, Link2, MessageCircle, Unlink } from 'lucide-react'
import { layoutFlow, offerTogether, type FlowNode, type NodeState } from '@shared/workflow/flow'
import { WivoIcon, type IconKey } from '@/components/icons/WivoIcon'
import { initials } from '@/lib/stageAssign'
import { t } from '@/lib/i18n'
import { stepDueState } from '@shared/schedule/stepDue'
import { StepDueLine } from './StepDue'

export interface FlowItemInfo { id: string; color: string; label: string }
export interface FlowStageInfo { label: string; icon: IconKey | null; /** The step's own colour (its icon). */ hex?: string }
export interface FlowPersonInfo { name: string; named: boolean }

export interface FlowLabels {
  stage: (key: string) => FlowStageInfo
  person: (id: string) => FlowPersonInfo | null
}

// Room for a step's name and a person's name on two lines each: nothing is cut (2026-11-30).
export const NODE_W = 176
export const NODE_H = 112
/** Extra height for the buttons under the doer: Mark done alone, or Start above Mark done. */
export const BUTTON_ROWS_1 = 36
export const BUTTON_ROWS_2 = 68
/** Extra height for a step's due date (sql/190), when any node shows one. */
export const DUE_ROW = 17
const GAP_X = 30
const GAP_Y = 30
const PAD = 14
const SHARED = '#94a3b8'
const MIN_SCALE = 0.6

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

/** A light tint of an item's colour, for its lane (#rrggbb → about 12 %). */
export const tint = (hex: string): string => (/^#[0-9a-f]{6}$/i.test(hex) ? `${hex}1f` : 'transparent')

/** How a node looks in its state: border, background and the state's words. Pure, shared by the graph and the list. */
export function nodeLook(state: NodeState | null, color: string | null) {
  const skipped = state === 'skipped'
  return {
    border: skipped ? 'border-[1.5px] border-dashed border-red-500'
      : state === 'now' ? 'border-2 border-accent shadow-panel'
        : 'border border-ink-faint/35',
    background: skipped ? 'rgba(239, 68, 68, 0.08)' : color ? tint(color) : undefined,
    label: skipped ? 'text-red-700' : state === 'done' ? 'text-emerald-800' : state === 'now' ? 'text-accent-dark' : 'text-ink-muted',
  }
}

/** A node's items as small dots in their colours (the step chips in Conversation and Files). Decoration. */
export function ItemDots({ node, items }: { node: Pick<FlowNode, 'itemIds'>; items: readonly FlowItemInfo[] }) {
  return (
    <span className="flex" aria-hidden="true">
      {items.filter(i => node.itemIds.includes(i.id)).map((i, k) => (
        <span key={i.id} className="h-2 w-2 rounded-full" style={{ background: i.color, marginLeft: k ? -3 : 0 }} />
      ))}
    </span>
  )
}

/** The colours of a shared node's items, as a thin strip along its top. */
function Strip({ colors }: { colors: string[] }) {
  return (
    <span aria-hidden="true" className="absolute inset-x-0 top-0 h-[4px] flex rounded-t-[11px] overflow-hidden">
      {colors.map((c, i) => <span key={i} className="flex-1" style={{ background: c }} />)}
    </span>
  )
}

/** A node's messages (its step thread): a speech bubble with their count. Decoration: the count is in the node's name. */
function Bubble({ n }: { n: number }) {
  return (
    <span aria-hidden="true" className={`absolute right-1.5 top-1.5 z-[2] flex items-center gap-0.5 rounded-full px-1.5 h-5 text-[10px] font-bold ${n > 0 ? 'bg-accent text-white' : 'bg-bg-card/90 text-ink-muted border border-ink-faint/30'}`}>
      <MessageCircle size={11} aria-hidden="true" />{n}
    </span>
  )
}

/** "Started by Mari" on a node someone pressed Start on; null when nobody has. */
export function startedLine(n: FlowNode, labels: FlowLabels): string | null {
  if (!n.startedAt) return null
  const name = n.startedBy ? labels.person(n.startedBy)?.name : null
  return name ? t('flow.startedBy', { name }) : t('flow.started')
}

/** The green tick on a done node. */
function DoneTick() {
  return (
    <span aria-hidden="true" className="absolute -top-2 -right-2 w-5 h-5 rounded-full bg-emerald-600 text-white flex items-center justify-center shadow-card">
      <Check size={12} strokeWidth={3} />
    </span>
  )
}

const PILL = 'flex items-center gap-1 h-6 px-2 rounded-full border border-ink-faint/50 bg-bg-card text-[11px] font-semibold text-ink shadow-card hover:border-accent hover:text-accent-dark focus:outline-none focus-visible:ring-2 focus-visible:ring-accent'

export function FlowGraph({
  nodes, items, labels, states, onNode, onDone, canDone, onStart, canStart, onUndo, canUndo, onMerge, onSplit, onOpenThread, counts, busyId, selectedId, ariaLabel, now: nowProp,
}: {
  nodes: readonly FlowNode[]
  items: readonly FlowItemInfo[]
  labels: FlowLabels
  /** The job page: each node's state. Absent: a plan (Add Job, the review). */
  states?: ReadonlyMap<string, NodeState>
  /** Edit: a node is a button that opens its editor. */
  onNode?: (node: FlowNode, at: DOMRect) => void
  /** "Mark done" on a current node. */
  onDone?: (node: FlowNode) => void
  canDone?: (node: FlowNode) => boolean
  /** "Start" on a current node not yet started (who started is what step pay falls back on). */
  onStart?: (node: FlowNode) => void
  canStart?: (node: FlowNode) => boolean
  /** "Undo done" on a done node. */
  onUndo?: (node: FlowNode) => void
  canUndo?: (node: FlowNode) => boolean
  /** Edit: "Do together" between two nodes of the same step with the same doer. */
  onMerge?: (a: FlowNode, b: FlowNode) => void
  /** Edit: "Split" on a node for several items. */
  onSplit?: (node: FlowNode) => void
  /** The job page: a node opens its step thread. */
  onOpenThread?: (node: FlowNode) => void
  /** Messages per node (row id): a speech bubble on each. */
  counts?: ReadonlyMap<string, number>
  busyId?: string | null
  selectedId?: string | null
  ariaLabel?: string
  /** What "overdue" is measured against (the tests and the preview fix it); now when absent. */
  now?: Date
}) {
  const now = nowProp ?? new Date()
  const outer = useRef<HTMLDivElement>(null)
  const [avail, setAvail] = useState<number | null>(null)
  useLayoutEffect(() => {
    const el = outer.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(([e]) => setAvail(e.contentRect.width))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const order = items.map(i => i.id)
  const layout = layoutFlow(nodes, order)
  const colorOf = (id: string) => items.find(i => i.id === id)?.color ?? SHARED
  // With "Mark done" on the current nodes, every node is a little taller: the button runs full width under the doer.
  // Start and Mark done together stack, each full width and never cut ("Mark d…", test copy 2026-12-01): taller again.
  const both = !!onDone && !!states && !!onStart
    && nodes.some(n => states.get(n.id) === 'now' && !n.startedAt && !!canStart?.(n) && !!canDone?.(n))
  const dueRow = nodes.some(n => stepDueState(n, now) !== null) ? DUE_ROW : 0
  const nodeH = (onDone && states ? NODE_H + (both ? BUTTON_ROWS_2 : BUTTON_ROWS_1) : NODE_H) + dueRow
  const height = Math.max(1, layout.rows) * (nodeH + GAP_Y) - GAP_Y + PAD * 2
  const width = Math.max(1, layout.columns) * (NODE_W + GAP_X) - GAP_X + PAD * 2
  const scale = avail ? Math.max(MIN_SCALE, Math.min(1, avail / width)) : 1
  const pos = (n: FlowNode) => {
    const { col, row } = layout.at.get(n.id)!
    return { x: PAD + col * (NODE_W + GAP_X), y: PAD + row * (nodeH + GAP_Y) }
  }
  const byId = new Map(nodes.map(n => [n.id, n]))
  const reached = (n: FlowNode) => !states || states.get(n.id) === 'done' || states.get(n.id) === 'skipped'

  // "Do together": two nodes of one column, one right under the other, that the flow offers to put together.
  const pairs: [FlowNode, FlowNode][] = []
  if (onMerge) {
    const cols = new Map<number, FlowNode[]>()
    for (const n of nodes) { const c = layout.at.get(n.id)!.col; cols.set(c, [...(cols.get(c) ?? []), n]) }
    for (const list of cols.values()) {
      const sorted = [...list].sort((a, b) => layout.at.get(a.id)!.row - layout.at.get(b.id)!.row)
      for (let i = 1; i < sorted.length; i++) if (offerTogether(sorted[i - 1], sorted[i])) pairs.push([sorted[i - 1], sorted[i]])
    }
  }

  return (
    <div ref={outer} className={avail && width * MIN_SCALE > avail ? 'overflow-x-auto' : ''} role="group" aria-label={ariaLabel ?? t('flow.title')}>
      <div style={{ width: width * scale, height: height * scale }}>
        <div className="relative" style={{ width, height, transform: scale < 1 ? `scale(${scale})` : undefined, transformOrigin: '0 0' }}>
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
            const colors = items.filter(i => n.itemIds.includes(i.id)).map(i => i.color)
            const single = colors.length === 1 ? colors[0] : null
            const look = nodeLook(state, single)
            const done = state === 'done'
            const current = state === 'now'
            // "Start" and "Mark done" sit under the doer, in place of the state.
            const mayStart = !onNode && current && !n.startedAt && !!onStart && !!canStart?.(n)
            const mayDone = !onNode && current && !!onDone && !!canDone?.(n)
            const mayUndo = !onNode && done && !!onUndo && !!canUndo?.(n)
            const started = startedLine(n, labels)
            const doneBtn = mayStart || mayDone ? (
              <span className="flex flex-col gap-1">
                {mayStart && (
                  <button type="button" disabled={busyId === n.id} onClick={() => onStart!(n)}
                    aria-label={t('flow.startOn', { step: stage.label, items: itemsLine(n, items) })}
                    className="relative z-[2] pointer-events-auto w-full min-h-[28px] px-2 py-0.5 rounded-lg border border-accent bg-bg-card text-accent-dark text-xs font-bold leading-tight break-words disabled:opacity-50">
                    {t('flow.start')}
                  </button>
                )}
                {mayDone && (
                  <button type="button" disabled={busyId === n.id} onClick={() => onDone!(n)} title={started ?? undefined}
                    aria-label={[t('flow.doneOn', { step: stage.label, items: itemsLine(n, items) }), started].filter(Boolean).join('. ')}
                    className="relative z-[2] pointer-events-auto w-full min-h-[28px] px-2 py-0.5 rounded-lg bg-accent text-white text-xs font-bold leading-tight break-words disabled:opacity-50">
                    {t('flow.done')}
                  </button>
                )}
              </span>
            ) : null
            const body = (
              <>
                {!single && colors.length > 1 && <Strip colors={colors} />}
                {/* The step's name and the doer's may take two lines each: never cut off. */}
                <span className={`flex items-start gap-1.5 min-w-0 ${counts ? 'pr-9' : ''}`}>
                  {stage.icon && <WivoIcon name={stage.icon} size={16} style={{ color: stage.hex ?? undefined }} className="mt-0.5 flex-shrink-0" />}
                  <span className="line-clamp-2 break-words text-[13px] font-bold leading-tight text-ink" title={stage.label}>{stage.label}</span>
                </span>
                <span className="truncate text-[11.5px] text-ink-soft" title={itemsLine(n, items)}>{itemsLine(n, items)}</span>
                <span className="flex items-start gap-1 min-w-0">
                  <span aria-hidden="true" className="w-5 h-5 flex-shrink-0 rounded-full bg-bg-card/80 border border-ink-faint/30 text-ink-soft text-[9px] font-bold flex items-center justify-center">
                    {doer.first?.named ? initials(doer.first.name) : '·'}
                  </span>
                  <span className="line-clamp-2 break-words text-[12px] leading-tight text-ink" title={doer.text}>{doer.text}</span>
                </span>
                <StepDueLine node={n} now={now} />
                {state && !doneBtn && (
                  <span className="mt-auto flex items-center justify-between gap-1">
                    <span className={`text-[11px] font-bold ${look.label}`} title={current ? started ?? undefined : undefined}>{t(STATE_KEY[state])}</span>
                    {mayUndo && (
                      <button type="button" disabled={busyId === n.id} onClick={() => onUndo!(n)}
                        aria-label={t('flow.undoOn', { step: stage.label, items: itemsLine(n, items) })}
                        className="relative z-[2] pointer-events-auto min-h-[24px] px-1.5 rounded-md text-[11px] font-semibold text-ink-soft underline hover:text-ink disabled:opacity-50">
                        {t('flow.undo')}
                      </button>
                    )}
                  </span>
                )}
                {doneBtn && <span className="mt-auto">{doneBtn}</span>}
                {done && <DoneTick />}
                {counts && <Bubble n={counts.get(n.rowId ?? n.id) ?? 0} />}
              </>
            )
            const box = { left: p.x, top: p.y, width: NODE_W, height: nodeH, background: look.background }
            const cls = `absolute rounded-xl px-2.5 pt-2 pb-1.5 flex flex-col gap-1 text-left ${look.border} ${!single && state !== 'skipped' ? 'bg-bg-card' : ''} ${selectedId === n.id ? 'ring-2 ring-accent ring-offset-2' : ''}`
            const node = onNode ? (
              <button key={n.id} type="button" data-node={n.stageKey} style={box} aria-haspopup="dialog" aria-expanded={selectedId === n.id}
                aria-label={t('flow.editNode', { step: stage.label, items: itemsLine(n, items) })}
                className={`${cls} hover:border-accent focus:outline-none focus-visible:ring-2 focus-visible:ring-accent`}
                onClick={e => onNode(n, e.currentTarget.getBoundingClientRect())}>
                {body}
              </button>
            ) : (
              <div key={n.id} data-node={n.stageKey} style={box} className={cls}>
                {/* The whole node opens its step thread; Mark done sits above it. */}
                {onOpenThread && (
                  <button type="button" className="absolute inset-0 z-[1] rounded-xl focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                    aria-label={t('chat.openThread', { step: stage.label, items: itemsLine(n, items), n: counts?.get(n.rowId ?? n.id) ?? 0 })}
                    onClick={() => onOpenThread(n)} />
                )}
                <span className={onOpenThread ? 'contents pointer-events-none' : 'contents'}>{body}</span>
              </div>
            )
            if (!(onSplit && n.itemIds.length > 1 && !n.doneAt)) return node
            return [
              node,
              <button key={`${n.id}-split`} type="button" className={`absolute ${PILL}`} style={{ left: p.x + NODE_W - 62, top: p.y - 12 }}
                title={t('flow.splitNode', { step: stage.label })} aria-label={t('flow.splitNode', { step: stage.label })}
                onClick={() => onSplit(n)}>
                <Unlink size={12} aria-hidden="true" /> {t('flow.splitShort')}
              </button>,
            ]
          })}
          {pairs.map(([a, b]) => {
            const pa = pos(a), pb = pos(b)
            const label = t('flow.doTogether', { step: labels.stage(a.stageKey).label })
            return (
              <button key={`${a.id}+${b.id}`} type="button" data-together={a.stageKey} className={`absolute ${PILL}`}
                style={{ left: pa.x + NODE_W / 2 - 22, top: (pa.y + nodeH + pb.y) / 2 - 12 }}
                title={label} aria-label={label} onClick={() => onMerge?.(a, b)}>
                <Link2 size={12} aria-hidden="true" />+
              </button>
            )
          })}
        </div>
      </div>
    </div>
  )
}

/** The flow as a list, top to bottom: the phone. Nodes of one column stand side by side, in lane order. */
export function FlowList({
  nodes, items, labels, states, onDone, canDone, onStart, canStart, onUndo, canUndo, busyId, onNode, onMerge, onSplit, onOpenThread, counts, now: nowProp,
}: {
  nodes: readonly FlowNode[]
  items: readonly FlowItemInfo[]
  labels: FlowLabels
  states?: ReadonlyMap<string, NodeState>
  onDone?: (node: FlowNode) => void
  canDone?: (node: FlowNode) => boolean
  onStart?: (node: FlowNode) => void
  canStart?: (node: FlowNode) => boolean
  onUndo?: (node: FlowNode) => void
  canUndo?: (node: FlowNode) => boolean
  busyId?: string | null
  onNode?: (node: FlowNode, at: DOMRect) => void
  onMerge?: (a: FlowNode, b: FlowNode) => void
  onSplit?: (node: FlowNode) => void
  onOpenThread?: (node: FlowNode) => void
  counts?: ReadonlyMap<string, number>
  now?: Date
}) {
  const now = nowProp ?? new Date()
  const layout = layoutFlow(nodes, items.map(i => i.id))
  const cols: FlowNode[][] = []
  for (const n of nodes) {
    const c = layout.at.get(n.id)!.col
    ;(cols[c] ??= []).push(n)
  }
  for (const c of cols) c?.sort((a, b) => layout.at.get(a.id)!.row - layout.at.get(b.id)!.row)
  return (
    <ol className="flex flex-col gap-2" aria-label={t('flow.title')}>
      {cols.map((col, ci) => (
        <li key={ci} className="flex flex-col gap-2">
          {ci > 0 && <span aria-hidden="true" className="self-center text-ink-faint leading-none">↓</span>}
          <div className={`grid gap-2 ${col.length >= 3 ? 'grid-cols-3' : col.length === 2 ? 'grid-cols-2' : 'grid-cols-1'}`}>
            {col.map(n => {
              const state = states?.get(n.id) ?? (n.skipped ? 'skipped' : null)
              const stage = labels.stage(n.stageKey)
              const current = state === 'now'
              const colors = items.filter(i => n.itemIds.includes(i.id)).map(i => i.color)
              const single = colors.length === 1 ? colors[0] : null
              const look = nodeLook(state, single)
              const inner = (
                <>
                  {!single && colors.length > 1 && <Strip colors={colors} />}
                  <span className="flex items-center gap-2">
                    {stage.icon && <WivoIcon name={stage.icon} size={18} style={{ color: stage.hex ?? undefined }} />}
                    <span className="font-bold text-[15px] text-ink">{stage.label}</span>
                    {state && <span className={`ml-auto text-xs font-bold ${look.label}`}>{t(STATE_KEY[state])}</span>}
                    {counts && (
                      <span aria-hidden="true" className={`flex items-center gap-0.5 rounded-full px-1.5 h-5 text-[11px] font-bold ${state ? '' : 'ml-auto'} ${(counts.get(n.rowId ?? n.id) ?? 0) > 0 ? 'bg-accent text-white' : 'border border-ink-faint/30 text-ink-muted'}`}>
                        <MessageCircle size={12} aria-hidden="true" />{counts.get(n.rowId ?? n.id) ?? 0}
                      </span>
                    )}
                  </span>
                  <span className="truncate text-sm text-ink-soft">{itemsLine(n, items)}</span>
                  <span className="text-sm text-ink">{doerLine(n, labels).text}</span>
                  <StepDueLine node={n} now={now} size="md" />
                  {current && startedLine(n, labels) && <span className="text-xs text-ink-soft">{startedLine(n, labels)}</span>}
                  {state === 'done' && <DoneTick />}
                </>
              )
              const cls = `relative overflow-visible rounded-xl p-3 pt-3.5 flex flex-col gap-1 text-left ${look.border} ${!single && state !== 'skipped' ? 'bg-bg-card' : ''}`
              return (
                <div key={n.id} className="flex flex-col gap-1.5">
                  {onNode ? (
                    <button type="button" className={`${cls} min-h-[44px]`} style={{ background: look.background }}
                      onClick={e => onNode(n, e.currentTarget.getBoundingClientRect())}>{inner}</button>
                  ) : (
                    <div className={cls} style={{ background: look.background }}>
                      {onOpenThread && (
                        <button type="button" className="absolute inset-0 z-[1] rounded-xl focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                          aria-label={t('chat.openThread', { step: stage.label, items: itemsLine(n, items), n: counts?.get(n.rowId ?? n.id) ?? 0 })}
                          onClick={() => onOpenThread(n)} />
                      )}
                      <span className={onOpenThread ? 'contents pointer-events-none' : 'contents'}>{inner}</span>
                      {current && ((onStart && canStart?.(n) && !n.startedAt) || (onDone && canDone?.(n))) && (
                        <span className="relative z-[2] mt-1 flex gap-2">
                          {onStart && canStart?.(n) && !n.startedAt && (
                            <button type="button" disabled={busyId === n.id} onClick={() => onStart(n)}
                              aria-label={t('flow.startOn', { step: stage.label, items: itemsLine(n, items) })}
                              className="flex-1 min-h-[44px] px-2 rounded-lg border border-accent bg-bg-card text-accent-dark text-sm font-bold leading-tight disabled:opacity-50">
                              {t('flow.start')}
                            </button>
                          )}
                          {onDone && canDone?.(n) && (
                            <button type="button" disabled={busyId === n.id} onClick={() => onDone(n)}
                              aria-label={t('flow.doneOn', { step: stage.label, items: itemsLine(n, items) })}
                              className="flex-1 min-h-[44px] px-2 rounded-lg bg-accent text-white text-sm font-bold leading-tight disabled:opacity-50">
                              {t('flow.done')}
                            </button>
                          )}
                        </span>
                      )}
                      {state === 'done' && onUndo && canUndo?.(n) && (
                        <button type="button" disabled={busyId === n.id} onClick={() => onUndo(n)}
                          aria-label={t('flow.undoOn', { step: stage.label, items: itemsLine(n, items) })}
                          className="relative z-[2] mt-1 self-start min-h-[44px] px-3 rounded-lg border border-ink-faint/40 text-sm font-semibold text-ink disabled:opacity-50">
                          {t('flow.undo')}
                        </button>
                      )}
                    </div>
                  )}
                  {onSplit && n.itemIds.length > 1 && !n.doneAt && (
                    <button type="button" className={`${PILL} self-start h-9`} onClick={() => onSplit(n)}>
                      <Unlink size={14} aria-hidden="true" /> {t('flow.splitNode', { step: stage.label })}
                    </button>
                  )}
                </div>
              )
            })}
          </div>
          {onMerge && col.slice(1).map((b, i) => offerTogether(col[i], b) && (
            <button key={`${col[i].id}+${b.id}`} type="button" className={`${PILL} self-center h-9`} onClick={() => onMerge(col[i], b)}>
              <Link2 size={14} aria-hidden="true" /> {t('flow.doTogether', { step: labels.stage(b.stageKey).label })}
            </button>
          ))}
        </li>
      ))}
    </ol>
  )
}
