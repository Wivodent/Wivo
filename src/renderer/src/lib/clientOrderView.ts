/**
 * What the Network client's phone screens show of an order (canvas boards
 * NetworkClient and NetworkPhone, 2026-11-30), as pure functions: the status
 * bar, the events in the conversation, the order list's search and tabs, an
 * order's short title, and "Order again".
 *
 * Only what Wivo has: the clinic's own steps, who does them and what they are
 * paid never reach the client (client_order_detail gives none of it). A date
 * is shown only where Wivo keeps one: the order's own, a notice the clinic's
 * database sent (accepted, ready, sent) or the client's own answer.
 *
 * No text here: the screens translate the keys (shared/i18n/networkLanguages
 * checks every key they use).
 */
import type { ClientOrderStatus, OrderItemV3, WivoOrder, WivoOrderV1 } from '@shared/network/order'
import { isCaseOrder, orderItems } from '@shared/network/order'
import type { CaseState } from '@shared/case'
import { catalogueEstimate, orderCase } from './orderView'
import type { CatalogueItem } from '@shared/network/order'

// ── The status bar ──────────────────────────────────────────────────────────

/** The steps an order goes through as its client sees them. */
export type TimelineKey = 'sent' | 'accepted' | 'production' | 'shipped' | 'received' | 'fitted'
export type TimelineState = 'done' | 'current' | 'todo' | 'problem'
export interface TimelineStep { key: TimelineKey; state: TimelineState; at: string | null }

/** A notice of the clinic's database about this order (sql/142): its kind and when. */
export interface OrderEventNotice { kind: string; order_id: string | null; created_at: string }

const newest = (notices: readonly OrderEventNotice[], kind: string): string | null =>
  notices.filter(n => n.kind === kind).map(n => n.created_at).sort().at(-1) ?? null

/**
 * The order's steps: Sent (by the client), Accepted, In production, Shipped,
 * Received, Fitted. `compact` (the phone's bar, five steps): Received is
 * folded into Shipped; a delivery problem then shows on Shipped.
 * Rejected and cancelled orders have no steps (the screen says why instead).
 */
export function orderTimeline(o: {
  status: ClientOrderStatus
  created_at: string
  notices?: readonly OrderEventNotice[]
  received_at?: string | null
  fit?: { decision: 'fitted' | 'adjust'; created_at: string } | null
}, compact = false): TimelineStep[] {
  if (o.status === 'rejected' || o.status === 'cancelled') return []
  const notices = o.notices ?? []
  // How far the order is: the index of the first step not done.
  const at = o.status === 'received' ? 1 : o.status === 'in_progress' ? 2 : o.status === 'ready' ? 3
    : o.status === 'sent' || o.status === 'problem' ? 4 : o.fit?.decision === 'fitted' ? 6 : 5
  const dates: Record<TimelineKey, string | null> = {
    sent: o.created_at,
    accepted: newest(notices, 'accepted'),
    production: newest(notices, 'ready'),
    shipped: newest(notices, 'sent'),
    received: o.received_at ?? null,
    fitted: o.fit?.decision === 'fitted' ? o.fit.created_at : null,
  }
  const keys: TimelineKey[] = ['sent', 'accepted', 'production', 'shipped', 'received', 'fitted']
  const steps = keys.map((key, i): TimelineStep => ({
    key,
    state: i < at ? 'done' : i === at ? (o.status === 'problem' && key === 'received' ? 'problem' : 'current') : 'todo',
    at: i < at ? dates[key] : null,
  }))
  if (!compact) return steps
  const received = steps[4]
  return steps.filter(s => s.key !== 'received').map(s => s.key === 'shipped' && received.state === 'problem' ? { ...s, state: 'problem' } : s)
}

// ── Events in the conversation ──────────────────────────────────────────────

/** What happened to the order, as a line in its conversation (the board's "Order accepted · 798 €"). */
export type OrderEventKind = 'sent' | 'accepted' | 'quoted' | 'ready' | 'shipped' | 'rejected' | 'cancelled' | 'reinstated' | 'resolved'
export interface OrderEvent { kind: OrderEventKind; created_at: string; reason: string | null }

const EVENT_OF: Record<string, OrderEventKind> = {
  accepted: 'accepted', quoted: 'quoted', ready: 'ready', sent: 'shipped', rejected: 'rejected',
  cancelled: 'cancelled', reinstated: 'reinstated', problem_resolved: 'resolved',
}

/**
 * The order's events, oldest first: its sending, then every notice about it
 * that says a change of state (not a message, a reminder or a connection).
 * The client's own answers (received, fitted, a problem) are messages already.
 */
export function orderEvents(orderId: string, createdAt: string, notices: readonly (OrderEventNotice & { reason?: string | null })[]): OrderEvent[] {
  const out: OrderEvent[] = [{ kind: 'sent', created_at: createdAt, reason: null }]
  for (const n of notices) {
    const kind = n.order_id === orderId ? EVENT_OF[n.kind] : undefined
    if (kind) out.push({ kind, created_at: n.created_at, reason: n.reason ?? null })
  }
  return out.sort((a, b) => a.created_at.localeCompare(b.created_at))
}

/** Messages and events in one thread, by time; an event at the same moment as a message comes first. */
export function withEvents<M extends { created_at: string }>(messages: readonly M[], events: readonly OrderEvent[]): ({ type: 'message'; message: M } | { type: 'event'; event: OrderEvent })[] {
  const rows = [
    ...events.map(event => ({ type: 'event' as const, event, at: event.created_at, order: 0 })),
    ...messages.map(message => ({ type: 'message' as const, message, at: message.created_at, order: 1 })),
  ]
  rows.sort((a, b) => a.at.localeCompare(b.at) || a.order - b.order)
  return rows.map(r => (r.type === 'event' ? { type: 'event', event: r.event } : { type: 'message', message: r.message }))
}

// ── The order list ──────────────────────────────────────────────────────────

/** Open: the clinic or the post still has it, or something is wrong. Done: received, rejected, cancelled. */
export const OPEN_STATUSES: readonly ClientOrderStatus[] = ['received', 'in_progress', 'ready', 'sent', 'problem']
export type ListTab = 'open' | 'done'
export const listTabOf = (s: ClientOrderStatus): ListTab => (OPEN_STATUSES.includes(s) ? 'open' : 'done')

/** Whether an order matches what was typed: its reference, its work or its clinic, any case, every word. */
export function orderMatches(o: { patient_ref: string; work_type: string }, clinic: string, query: string): boolean {
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean)
  if (words.length === 0) return true
  const hay = `${o.patient_ref} ${o.work_type} ${clinic}`.toLowerCase()
  return words.every(w => hay.includes(w))
}

/**
 * An order's short title from its items, as the board writes it: each kind
 * with its count of teeth, or its one tooth ("Veneer ×3 · Crown 21"); an item
 * with no teeth by its name only. `label` names an item (its kind, else its
 * work type).
 */
export function orderTitle(items: readonly OrderItemV3[], label: (item: OrderItemV3) => string): string {
  return items.map(it => {
    const teeth = (it.teeth ?? '').split(',').map(s => s.trim()).filter(Boolean)
    const name = label(it)
    return teeth.length > 1 ? `${name} ×${teeth.length}` : teeth.length === 1 ? `${name} ${teeth[0]}` : name
  }).join(' · ')
}

// ── Order again ─────────────────────────────────────────────────────────────

/** What a new order starts with when it repeats an earlier one. */
export interface OrderDraft {
  /** The one-work form (order v1 / v2). The patient reference is left empty: the clinic fills its next one in. */
  order: WivoOrderV1
  implants: number[]
  abutmentAll: string
  abutmentTeeth: Record<string, string>
  custom: boolean
  /** The case (order v3). */
  kase: CaseState
  /** Files chosen so far: kept when the clinic is changed on the way, never copied by "Order again". */
  files?: File[]
  /** "Order again": the form says so, and that the patient reference is a new one. */
  again?: boolean
}

/**
 * "Order again" (the board NetworkClient): the same case for a new patient.
 * The work, its teeth, options, implants, screws / abutments, kinds, pontics,
 * shades, materials and notes on each item, and the order's shade, are
 * copied; never the patient reference, the due date, the order's notes (a
 * custom request's, which say what is wanted, excepted) or its files, which
 * belong to the earlier patient. Works from any version: a v1 /
 * v2 order fills the one-work form and, as one item, the case, so it can go
 * to a clinic on either form.
 */
export function againDraft(o: WivoOrder): OrderDraft {
  const items = orderItems(o)
  const first = items[0]
  const kase = orderCase({ items })
  kase.items = kase.items.map((item, n) => {
    const a = items[n]?.abutment
    if (!a) return item
    return { ...item, ...(a.all ? { kruvi: a.all } : {}), ...(Object.keys(a.teeth ?? {}).length ? { kruvid: { ...a.teeth } } : {}) }
  })
  const single = !isCaseOrder(o)
  return {
    order: {
      format: o.format, version: 1,
      work_type: single ? first.work_type : '', teeth: single ? first.teeth : '', options: single ? { ...(first.options ?? {}) } : {},
      // A custom request's notes ARE the request (sql/153): they are copied; any other order's are not.
      shade: o.shade, due: null, patient_ref: '', notes: o.version === 2 && o.custom ? o.notes : null,
    },
    implants: single ? (first.implants ?? '').split(',').map(Number).filter(n => Number.isInteger(n) && n > 0) : [],
    abutmentAll: single ? first.abutment?.all ?? '' : '',
    abutmentTeeth: single ? { ...(first.abutment?.teeth ?? {}) } : {},
    custom: o.version === 2 && !!o.custom,
    kase,
    again: true,
  }
}

// ── Prices per item ─────────────────────────────────────────────────────────

/**
 * Each item's price as the client's catalogue gives it, only when they add up
 * to the order's price (the clinic accepted the order at the prices shown).
 * Otherwise null: the order's own price is then the only one shown, as the
 * clinic set it. An item "from" a price, or with none, gives null too.
 */
export function itemEstimates(catalog: readonly CatalogueItem[], items: readonly OrderItemV3[], price: number | null | undefined): number[] | null {
  if (price == null || items.length === 0) return null
  const out: number[] = []
  for (const it of items) {
    const e = catalogueEstimate(catalog.find(c => c.name === it.work_type), it.teeth, it.options)
    if (!e || e.from) return null
    out.push(e.amount)
  }
  const sum = Math.round(out.reduce((a, b) => a + b, 0) * 100) / 100
  return Math.abs(sum - price) < 0.005 ? out : null
}
