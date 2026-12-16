/**
 * New orders put aside before they are sent ("Save draft"). They are kept in
 * this browser only, per account: nothing goes to the Network or a clinic
 * until Send. Files cannot be kept; they are chosen again.
 */
import type { OrderDraft } from '../../lib/clientOrderView'

export interface SavedDraft {
  id: string
  clinicId: string
  clinicName: string
  savedAt: string
  draft: OrderDraft
}

const keyOf = (accountId: string) => `wivo.network.drafts.${accountId}`
/** More than anyone puts aside; keeps the browser's small storage from filling. */
const MAX = 30

function storage(): Storage | null {
  try { return typeof localStorage === 'undefined' ? null : localStorage } catch { return null }
}

export function listDrafts(accountId: string): SavedDraft[] {
  try {
    const raw = storage()?.getItem(keyOf(accountId))
    const list: unknown = raw ? JSON.parse(raw) : []
    if (!Array.isArray(list)) return []
    return (list as Partial<SavedDraft>[])
      .filter((d): d is SavedDraft => !!d && typeof d.id === 'string' && typeof d.clinicId === 'string' && !!d.draft && typeof d.draft === 'object' && !!d.draft.order)
      .map(d => ({ ...d, draft: { ...d.draft, files: [] } }))
  } catch { return [] }
}

function write(accountId: string, list: SavedDraft[]): boolean {
  try {
    const s = storage()
    if (!s) return false
    s.setItem(keyOf(accountId), JSON.stringify(list.slice(0, MAX)))
    return true
  } catch { return false }
}

/** Keeps the draft, over the one with `id` when it was opened from a draft. Its id, or null when the browser refused. */
export function keepDraft(accountId: string, clinic: { id: string; name: string }, draft: OrderDraft, id?: string, now = new Date()): string | null {
  const made: SavedDraft = {
    id: id ?? `${now.getTime().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
    clinicId: clinic.id, clinicName: clinic.name, savedAt: now.toISOString(), draft: { ...draft, files: [] },
  }
  return write(accountId, [made, ...listDrafts(accountId).filter(d => d.id !== made.id)]) ? made.id : null
}

export function dropDraft(accountId: string, id: string): void {
  write(accountId, listDrafts(accountId).filter(d => d.id !== id))
}
