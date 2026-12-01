/**
 * The Messages tab (Kevin, 2026-12-01): the client's orders that have a
 * conversation, the latest written to first, by the clinic's message notices
 * (sql/142) where it gives them, else by when the order was made. What is
 * unread is the unread message notices. Tapping one opens its conversation.
 */
export interface TalkInput {
  o: { messages: number; created_at: string }
  /** `<clinic id>:<order id>`, as the notices are matched. */
  key: string
  open: () => void
  /** Opens the order's conversation; the row's `open` becomes this. */
  talk?: () => void
}

export interface TalkNotice {
  kind: string
  order_id: string | null
  created_at: string
  read_at: string | null
  conn: { clinic_id: string }
}

export type Talk<R extends TalkInput> = R & { at: string; unread: number }

export function conversationsOf<R extends TalkInput>(rows: R[], notices: TalkNotice[]): Talk<R>[] {
  const last = new Map<string, string>()
  const unread = new Map<string, number>()
  for (const n of notices) {
    if (n.kind !== 'message' || !n.order_id) continue
    const k = `${n.conn.clinic_id}:${n.order_id}`
    if (!last.has(k) || last.get(k)! < n.created_at) last.set(k, n.created_at)
    if (!n.read_at) unread.set(k, (unread.get(k) ?? 0) + 1)
  }
  return rows
    .filter(r => r.o.messages > 0 || unread.has(r.key))
    .map(r => ({ ...r, open: r.talk ?? r.open, at: last.get(r.key) ?? r.o.created_at, unread: unread.get(r.key) ?? 0 }))
    .sort((x, y) => y.at.localeCompare(x.at))
}
