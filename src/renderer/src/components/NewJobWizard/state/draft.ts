/**
 * The half-filled jobs, kept in localStorage: one draft per case (2.4.2).
 *
 * localStorage and not the database on purpose: there is no draft status in the
 * pipeline, and inventing one would put unfinished work on every board. A draft
 * is therefore local to this machine — which is what "Salvesta mustand" means
 * here, and what the wizard must say.
 *
 * Until 2.4.2 there was ONE draft for the whole computer (`wivo_newjob_draft_v1`).
 * Every Add Job opened it, so the next case was built on top of the last one's
 * (two cases in one draft), and creating that job, or Start over, deleted it (a
 * draft gone). Now every case is its own entry, with its own id: Add Job lists
 * them first ("Continue: …" / "Start new"), a wizard writes and deletes only its
 * own, and the old single draft is moved into the list, never dropped.
 *
 * Every access is wrapped: localStorage throws on a quota error and on a
 * hardened profile. A write that fails returns false, and the wizard says so:
 * a draft is never reported saved when it is not.
 */
import type { NewJobState } from '@shared/wizard'

/** The single draft of 2.4.1 and before: read once, moved into the list. */
export const LEGACY_DRAFT_KEY = 'wivo_newjob_draft_v1'
export const DRAFTS_KEY = 'wivo_newjob_drafts_v2'
// v2 added `modelId`, v3 added `dieShade`, v4 split `priority` into `rush` and `model`.
// A draft of another shape is kept in storage but not offered (it cannot be
// trusted field by field); it is never deleted without the person's word.
export const DRAFT_VERSION = 4 as const

export interface NewJobDraft {
  /** This case's draft, for good: the wizard that continues it writes here and nowhere else. */
  id: string
  v: number
  /** ISO timestamp of the last write — shown as "Salvestatud HH:mm". */
  savedAt: string
  state: NewJobState
}

interface Stored { drafts: NewJobDraft[] }

export const newDraftId = (): string =>
  (typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `d-${Date.now()}-${Math.random().toString(36).slice(2)}`)

function readStored(): NewJobDraft[] {
  try {
    const raw = localStorage.getItem(DRAFTS_KEY)
    const parsed = raw ? (JSON.parse(raw) as Partial<Stored>) : null
    const list = Array.isArray(parsed?.drafts) ? parsed!.drafts.filter(d => d && typeof d.id === 'string' && d.state) : []
    return migrateLegacy(list)
  } catch {
    return []
  }
}

/** The 2.4.1 single draft, moved into the list (and only then removed from its old place). */
function migrateLegacy(list: NewJobDraft[]): NewJobDraft[] {
  try {
    const raw = localStorage.getItem(LEGACY_DRAFT_KEY)
    if (!raw) return list
    const old = JSON.parse(raw) as { v?: number; savedAt?: string; state?: NewJobState }
    if (!old?.state) return list
    const savedAt = old.savedAt ?? new Date(0).toISOString()
    const id = `legacy-${savedAt}`
    const next = list.some(d => d.id === id) ? list : [...list, { id, v: old.v ?? 0, savedAt, state: old.state }]
    localStorage.setItem(DRAFTS_KEY, JSON.stringify({ drafts: next } satisfies Stored))
    localStorage.removeItem(LEGACY_DRAFT_KEY)
    return next
  } catch {
    return list
  }
}

/** The drafts this build can continue, the latest first. */
export function listDrafts(): NewJobDraft[] {
  return readStored()
    .filter(d => d.v === DRAFT_VERSION)
    .sort((a, b) => (b.savedAt || '').localeCompare(a.savedAt || ''))
}

export function readDraft(id: string): NewJobDraft | null {
  return listDrafts().find(d => d.id === id) ?? null
}

/** A treatment plan job's own draft (its seed key), to resume it: never another case's. */
export function draftOfSeed(seedKey: string): NewJobDraft | null {
  return listDrafts().find(d => d.state.seedKey === seedKey) ?? null
}

/** Save this case's draft (its own entry only). true when it reached localStorage. */
export function writeDraft(id: string, state: NewJobState): boolean {
  try {
    const all = readStored()
    const entry: NewJobDraft = { id, v: DRAFT_VERSION, savedAt: new Date().toISOString(), state }
    const i = all.findIndex(d => d.id === id)
    const next = i >= 0 ? all.map(d => (d.id === id ? entry : d)) : [...all, entry]
    localStorage.setItem(DRAFTS_KEY, JSON.stringify({ drafts: next } satisfies Stored))
    return true
  } catch {
    // Quota or a blocked store — the wizard keeps working from memory, but the
    // caller must not tell the user their draft is safe when it is not.
    return false
  }
}

/** Delete this case's draft: after its job is created, or when the person deletes it. Never another's. */
export function clearDraft(id: string): void {
  try {
    const all = readStored()
    if (!all.some(d => d.id === id)) return
    localStorage.setItem(DRAFTS_KEY, JSON.stringify({ drafts: all.filter(d => d.id !== id) } satisfies Stored))
  } catch {
    /* nothing to do — see writeDraft */
  }
}

/** What the list says of a draft: the patient, and how many teeth. */
export function draftSummary(d: Pick<NewJobDraft, 'state'>): { patient: string; teeth: number } {
  const s = d.state
  const teeth = new Set<number>()
  for (const item of s.case?.items ?? []) {
    for (const x of String(item.hambad ?? '').split(',')) { const n = Number(x.trim()); if (Number.isInteger(n) && n > 0) teeth.add(n) }
  }
  if (teeth.size === 0) for (const list of Object.values(s.selectedTeeth ?? {})) for (const n of list) teeth.add(n)
  return { patient: s.patient?.name?.trim() ?? '', teeth: teeth.size }
}
