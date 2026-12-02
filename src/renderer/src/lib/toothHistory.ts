/**
 * A tooth's history (sql/184, docs/PLAN-PATIENT-CARD.md "What needs a
 * migration" 7): dated entries per tooth, "+ Note on 21" from the tooth's
 * card, and the history from before Wivo ("Crown, metal-ceramic · 2019 ·
 * imported").
 *
 * `tooth_history` is append-only: who wrote an entry and when is the
 * database's, and nobody changes or deletes one. A correction is a new entry
 * whose `amends` names the chain's first entry; `struck` marks the entry as
 * entered in error. `toothChains` folds the rows into what the card shows:
 * each chain's newest version, with its earlier ones kept for "Earlier
 * versions".
 *
 * Read with patients.read, written with patients.write (the database checks
 * both). Not the clinical visit note by tooth (ROADMAP-2.5 T1); nothing here
 * suggests a treatment: it records what was there.
 *
 * A database without sql/184 has no table: `supported` is false and the card
 * offers no "+ Note".
 */
import { supabase, getActiveClinicId } from './supabase'
import type { MouthKind } from '../components/Patients/mouthToday'

/** What the tooth had then: the mouth map's kinds, and healthy (a tooth with nothing on it). */
export const TOOTH_STATES = ['crown', 'veneer', 'inlay', 'implant', 'bridge', 'denture', 'treated', 'missing', 'healthy'] as const
export type ToothState = (typeof TOOTH_STATES)[number]
export type DatePrecision = 'day' | 'month' | 'year'
export type HistorySource = 'note' | 'imported'

export interface ToothHistoryRow {
  id: string
  patient_id: string
  fdi: number
  /** YYYY-MM-DD; for a year, its first day. */
  happened_on: string
  date_precision: DatePrecision
  source: HistorySource
  state: ToothState | null
  material: string | null
  body: string
  /** The chain's first entry, when this one corrects it. */
  amends: string | null
  /** This correction says the entry was made in error. */
  struck: boolean
  created_at: string
  created_by: string | null
  created_by_name: string | null
}

export const TOOTH_HISTORY_COLUMNS =
  'id, patient_id, fdi, happened_on, date_precision, source, state, material, body, amends, struck, created_at, created_by, created_by_name'

/** One entry as the card shows it: its newest version, and what it replaced. */
export interface ToothChain {
  /** The first entry's id (what a correction names). */
  id: string
  fdi: number
  /** The newest version (the first entry when never corrected). */
  current: ToothHistoryRow
  /** Every version, oldest first (the first entry included). */
  versions: ToothHistoryRow[]
  corrected: boolean
  /** The newest version says it was entered in error. */
  struck: boolean
}

export interface ToothHistoryRead {
  /** The database has sql/184. */
  supported: boolean
  rows: ToothHistoryRow[]
}

export const toothHistoryMissing = (e: { code?: string } | null | undefined): boolean =>
  e?.code === 'PGRST205' || e?.code === '42P01'

/** The patient's history, every tooth, only theirs (by id). */
export async function fetchToothHistory(patientId: string): Promise<ToothHistoryRead> {
  const { data, error } = await supabase.from('tooth_history').select(TOOTH_HISTORY_COLUMNS).eq('patient_id', patientId)
  if (error) {
    if (toothHistoryMissing(error)) return { supported: false, rows: [] }
    throw error
  }
  return { supported: true, rows: ((data ?? []) as ToothHistoryRow[]).filter(r => r.patient_id === patientId) }
}

const byWritten = (a: ToothHistoryRow, b: ToothHistoryRow): number =>
  a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id)

/** Newest first: by the day it happened, then when it was written. */
export const byNewestChain = (a: ToothChain, b: ToothChain): number =>
  b.current.happened_on.localeCompare(a.current.happened_on) || b.versions[0].created_at.localeCompare(a.versions[0].created_at) || b.id.localeCompare(a.id)

/**
 * The rows folded into chains: a first entry and its corrections, the newest
 * version current. A correction whose first entry is not among the rows (it
 * cannot happen: the database keeps every entry) stands as its own chain.
 */
export function toothChains(rows: readonly ToothHistoryRow[]): ToothChain[] {
  const roots = new Map<string, ToothHistoryRow[]>()
  const ids = new Set(rows.map(r => r.id))
  for (const r of [...rows].sort(byWritten)) {
    const root = r.amends && ids.has(r.amends) ? r.amends : r.id
    roots.set(root, [...(roots.get(root) ?? []), r])
  }
  return [...roots].map(([id, versions]) => {
    const current = versions[versions.length - 1]
    return { id, fdi: versions[0].fdi, current, versions, corrected: versions.length > 1, struck: current.struck }
  }).sort(byNewestChain)
}

/** One tooth's chains, newest first. */
export const chainsOnTooth = (chains: readonly ToothChain[], tooth: number): ToothChain[] =>
  chains.filter(c => c.fdi === tooth)

/** What a struck entry showed: the last version before it was struck. */
export function shownVersion(c: ToothChain): ToothHistoryRow {
  if (!c.struck) return c.current
  return [...c.versions].reverse().find(v => !v.struck) ?? c.versions[0]
}

/** "2019", "06.2019" or "03.06.2019", by the entry's precision. */
export function historyDate(r: Pick<ToothHistoryRow, 'happened_on' | 'date_precision'>): string {
  const [y, m, d] = r.happened_on.slice(0, 10).split('-')
  if (r.date_precision === 'year') return y
  if (r.date_precision === 'month') return `${m}.${y}`
  return `${d}.${m}.${y}`
}

/** The kind the mouth map draws for a state; healthy and missing are not drawn as work. */
export function stateKind(s: ToothState): Exclude<MouthKind, 'planned' | 'missing'> | null {
  return s === 'missing' || s === 'healthy' ? null : s
}

/** The entry's day as stored: a year is its first day, a month its first day. */
export function storedDay(input: { day: string; precision: DatePrecision }): string {
  const [y, m = '01', d = '01'] = input.day.split('-')
  if (input.precision === 'year') return `${y}-01-01`
  if (input.precision === 'month') return `${y}-${m}-01`
  return `${y}-${m}-${d}`
}

export interface NewToothEntry {
  patientId: string
  fdi: number
  day: string
  precision: DatePrecision
  source: HistorySource
  state: ToothState | null
  material: string | null
  body: string
  /** The chain this corrects (its first entry). */
  amends?: string | null
  struck?: boolean
}

/** Writes one entry. Who and when are the database's; the clinic is the patient's. */
export async function addToothEntry(input: NewToothEntry): Promise<void> {
  const { error } = await supabase.from('tooth_history').insert({
    patient_id: input.patientId, org_id: getActiveClinicId(), fdi: input.fdi,
    happened_on: storedDay({ day: input.day, precision: input.precision }), date_precision: input.precision,
    source: input.source, state: input.state, material: input.material?.trim() || null, body: input.body.trim(),
    amends: input.amends ?? null, struck: !!input.struck,
  })
  if (error) throw error
}
