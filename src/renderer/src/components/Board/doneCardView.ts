/**
 * How the Done column shows its cards (Kevin, 2026-12-10), chosen per person
 * on this device like the job page's tab (no migration, nothing stored in the
 * database):
 *
 *   full     the card as it is (the default: nobody's view changes unasked)
 *   compact  one line: patient · work (teeth), the job number and the finish
 *            date in small text
 *   custom   the fields the person ticks, always in the same order, one line
 *            each, so the cards stay aligned
 *
 * A click on any card opens the job as before. The pure parts are here
 * (tested); the card and the chooser are DoneCard.tsx.
 */
import { useCallback, useSyncExternalStore } from 'react'

export const DONE_VIEWS = ['full', 'compact', 'custom'] as const
export type DoneView = (typeof DONE_VIEWS)[number]

/** Every field a done card may show, in the one order they are always shown in. */
export const DONE_FIELDS = ['patient', 'client', 'work', 'teeth', 'jobCode', 'finished', 'doer', 'material', 'shade', 'price'] as const
export type DoneField = (typeof DONE_FIELDS)[number]

/** What Custom starts with. */
export const DEFAULT_CUSTOM: readonly DoneField[] = ['patient', 'work', 'teeth', 'jobCode', 'finished']

export interface DoneCardChoice { view: DoneView; fields: readonly DoneField[] }

export const DEFAULT_CHOICE: DoneCardChoice = { view: 'full', fields: DEFAULT_CUSTOM }

const isView = (v: unknown): v is DoneView => (DONE_VIEWS as readonly unknown[]).includes(v)
const isField = (v: unknown): v is DoneField => (DONE_FIELDS as readonly unknown[]).includes(v)

/** Fields in the fixed order, each once, unknown ones dropped. */
export function inOrder(fields: readonly unknown[]): DoneField[] {
  return DONE_FIELDS.filter(f => fields.includes(f))
}

/** A stored choice read back: anything unreadable is the default (Full). */
export function parseChoice(raw: string | null): DoneCardChoice {
  if (!raw) return DEFAULT_CHOICE
  try {
    const o = JSON.parse(raw) as { view?: unknown; fields?: unknown }
    const view = isView(o?.view) ? o.view : 'full'
    const fields = Array.isArray(o?.fields) ? inOrder(o.fields.filter(isField)) : [...DEFAULT_CUSTOM]
    return { view, fields }
  } catch {
    return DEFAULT_CHOICE
  }
}

/** A field ticked or unticked; the order stays the fixed one. */
export function toggleField(fields: readonly DoneField[], f: DoneField, on: boolean): DoneField[] {
  return inOrder(on ? [...fields, f] : fields.filter(x => x !== f))
}

export const doneCardKey = (user: string) => `wivo.doneCards:${user}`

const listeners = new Set<() => void>()
const cache = new Map<string, { raw: string | null; choice: DoneCardChoice }>()
function read(key: string): DoneCardChoice {
  let raw: string | null = null
  try { raw = localStorage.getItem(key) } catch { /* private window: the default */ }
  const hit = cache.get(key)
  if (hit && hit.raw === raw) return hit.choice
  const choice = parseChoice(raw)
  cache.set(key, { raw, choice })
  return choice
}

/** This person's choice on this device, and a setter that keeps it. */
export function useDoneCardChoice(userId: string | null | undefined): [DoneCardChoice, (c: DoneCardChoice) => void] {
  const key = doneCardKey(userId ?? 'anon')
  const choice = useSyncExternalStore(cb => { listeners.add(cb); return () => listeners.delete(cb) }, () => read(key), () => read(key))
  const set = useCallback((c: DoneCardChoice) => {
    try { localStorage.setItem(key, JSON.stringify({ view: c.view, fields: inOrder(c.fields) })) } catch { /* private window: kept for this screen only */ }
    listeners.forEach(l => l())
  }, [key])
  return [choice, set]
}

/** What one card shows for each field ('' when the job has nothing there). The caller resolves names and formats. */
export interface DoneValues {
  patient: string
  client: string
  work: string
  teeth: string
  jobCode: string
  finished: string
  doer: string
  material: string
  shade: string
  /** '' also when the person may not see prices (payments.read). */
  price: string
}

/** Custom: one line per ticked field, in the fixed order, '—' for an empty one (so the lines line up across cards). */
export function customLines(v: DoneValues, fields: readonly DoneField[]): { field: DoneField; text: string }[] {
  return inOrder(fields).map(field => ({ field, text: v[field] || '—' }))
}

/** Compact: "patient · work (teeth)" and, small, "job number · finish date". */
export function compactLine(v: DoneValues): { main: string; small: string } {
  const work = [v.work, v.teeth ? `(${v.teeth})` : ''].filter(Boolean).join(' ')
  return {
    main: [v.patient || '—', work].filter(Boolean).join(' · '),
    small: [v.jobCode, v.finished].filter(Boolean).join(' · '),
  }
}

const bare = (s: string): string => s.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '')

/**
 * The Done column's own search (Gary, 2026-12-10): a done job matches by its
 * patient, its client (the name, or the client's own case number), its job
 * number ("26 0042", "TAL260042" and "tal-26-0042" alike) or a work type of any
 * of its items. Case does not matter; an empty search matches everything.
 */
export function doneMatches(
  job: { patsient?: string | null; job_code?: string | null; customer_ref?: string | null; too?: string | null; work_items?: readonly { too?: string | null }[] | null },
  query: string,
  clientName: string,
): boolean {
  const q = query.trim().toLowerCase()
  if (!q) return true
  const has = (s: string | null | undefined) => !!s && s.toLowerCase().includes(q)
  const code = bare(q)
  return has(job.patsient) || has(clientName) || has(job.customer_ref)
    || (!!code && bare(job.job_code ?? '').includes(code))
    || has(job.too) || (job.work_items ?? []).some(i => has(i.too))
}
