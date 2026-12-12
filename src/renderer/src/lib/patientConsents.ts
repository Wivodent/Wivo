/**
 * The patient's consents (sql/180, docs/PLAN-PATIENT-CARD.md "What needs a
 * migration" 2): data processing, SMS reminders and recording consultations.
 *
 * `patient_consents` is a HISTORY, one row per event (given / withdrawn),
 * that nobody changes or deletes, so a consent can be proven: when the
 * patient gave it (`signed_on`), how, and who recorded it when (the
 * database's clock and the signed-in person, whatever the app sends). The
 * current state is derived here (`currentConsents`), never stored.
 *
 * Read with patients.read, recorded with patients.write (the database checks
 * both). Marketing stays on `patients` (turundusnousolek, sql/053), where every
 * build reads it; the card shows it beside these.
 *
 * A database without sql/180 has no table: `supported` is false and the card
 * says the three are not available yet.
 */
import { supabase, getActiveClinicId } from './supabase'

export const CONSENT_KINDS = ['data_processing', 'sms_reminders', 'recording'] as const
export type ConsentKind = (typeof CONSENT_KINDS)[number]
export type ConsentState = 'given' | 'withdrawn'
export const CONSENT_METHODS = ['paper', 'verbal', 'electronic'] as const
export type ConsentMethod = (typeof CONSENT_METHODS)[number]

export interface PatientConsent {
  id: string
  patient_id: string
  kind: ConsentKind
  state: ConsentState
  /** The day the patient gave or withdrew it (YYYY-MM-DD). */
  signed_on: string
  method: ConsentMethod | null
  /** When it was written down: the database's clock. */
  recorded_at: string
  recorded_by: string | null
  /** Who wrote it down, as they were named then (kept when their account is gone). */
  recorded_by_name: string | null
}

export const CONSENT_COLUMNS = 'id, patient_id, kind, state, signed_on, method, recorded_at, recorded_by, recorded_by_name'

export interface ConsentRead {
  /** The database has sql/180. */
  supported: boolean
  /** Every event, newest first. */
  history: PatientConsent[]
}

/** sql/180 is not in this database. */
export const consentsTableMissing = (e: { code?: string } | null | undefined): boolean =>
  e?.code === 'PGRST205' || e?.code === '42P01'

/** Newest first: by the day it was given, then by when it was written down. */
export function byNewest(a: PatientConsent, b: PatientConsent): number {
  return b.signed_on.localeCompare(a.signed_on) || b.recorded_at.localeCompare(a.recorded_at) || b.id.localeCompare(a.id)
}

/** The patient's consent history, only theirs (by id), newest first. */
export async function fetchPatientConsents(patientId: string): Promise<ConsentRead> {
  const { data, error } = await supabase.from('patient_consents').select(CONSENT_COLUMNS).eq('patient_id', patientId)
  if (error) {
    if (consentsTableMissing(error)) return { supported: false, history: [] }
    throw error
  }
  const rows = ((data ?? []) as PatientConsent[]).filter(r => r.patient_id === patientId)
  return { supported: true, history: [...rows].sort(byNewest) }
}

/** Each kind's current state: its latest event, or null when none was ever recorded. */
export function currentConsents(history: readonly PatientConsent[]): Record<ConsentKind, PatientConsent | null> {
  const out = { data_processing: null, sms_reminders: null, recording: null } as Record<ConsentKind, PatientConsent | null>
  for (const r of [...history].sort(byNewest)) if (CONSENT_KINDS.includes(r.kind) && !out[r.kind]) out[r.kind] = r
  return out
}

/** Today as the clinic's computer sees it (YYYY-MM-DD), the default day of a consent. */
export function todayLocal(now = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0')
  return `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}`
}

/** Records one event. Who and when are the database's; the clinic is the patient's. */
export async function recordConsent(input: {
  patientId: string; kind: ConsentKind; state: ConsentState; signedOn: string; method: ConsentMethod | null
}): Promise<void> {
  const { error } = await supabase.from('patient_consents').insert({
    patient_id: input.patientId, org_id: getActiveClinicId(), kind: input.kind, state: input.state,
    signed_on: input.signedOn, method: input.method,
  })
  if (error) throw error
}
