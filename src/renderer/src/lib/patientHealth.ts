/**
 * The patient's health notes (GDPR Art. 9): treatment notes, allergies,
 * material and shade preferences, occlusion and TMJ, and who last checked
 * them (sql/179, docs/PLAN-PATIENT-CARD.md).
 *
 * They live in `patient_health`, which the DATABASE gives only to
 * patients.health (owners and admins always; the doctor preset), and lets
 * write only with patients.write too. The card hides them without it, but
 * the hiding is not what protects them: the rows never reach the app.
 *
 * A database without sql/179 (the table is missing) still has the notes on
 * `patients`, readable to patients.read as before: there they are read and
 * written as before (`legacy`), and nothing can be marked checked. Once 179
 * is in, the old columns hold only a "moved" text and are never read.
 */
import { supabase, getActiveClinicId } from './supabase'
import type { PermissionKey } from '@shared/permissions'
import { ALL_HEALTH_FIELDS, HEALTH_EXTRA_FIELDS, HEALTH_FIELDS, EMPTY_HEALTH, type HealthNotes, type PatientHealth } from '../types/patient'

export const HEALTH_COLUMNS = `patient_id, ${HEALTH_FIELDS.join(', ')}, checked_at, checked_by`
/** sql/181's two notes (anticoagulants, smoker), read where the database has them. */
export const HEALTH_EXTRA_COLUMNS = HEALTH_EXTRA_FIELDS.join(', ')

/** A column this database does not have yet (sql/181 not run): read again without it. */
export function columnMissing(e: { code?: string } | null | undefined): boolean {
  return e?.code === '42703' || e?.code === 'PGRST204'
}

/** sql/179 is not in this database: the notes are still on `patients`. */
export function healthTableMissing(e: { code?: string } | null | undefined): boolean {
  const c = e?.code
  return c === 'PGRST205' || c === '42P01' || c === 'PGRST200'
}

export interface HealthRead {
  /** The database has no patient_health yet (before sql/179). */
  legacy: boolean
  /** Null: no notes yet, or not this person's to read (the database said nothing). */
  health: PatientHealth | null
  /** The database has sql/181's anticoagulants and smoker (false before it, and before 179). */
  extras: boolean
}

/** The notes of one patient from patient_health, with sql/181's two where they exist. */
export async function readHealthRow(patientId: string): Promise<{ data: PatientHealth | null; extras: boolean; error: { code?: string; message: string } | null }> {
  const full = await supabase.from('patient_health').select(`${HEALTH_COLUMNS}, ${HEALTH_EXTRA_COLUMNS}`).eq('patient_id', patientId).maybeSingle()
  if (!full.error || !columnMissing(full.error)) return { data: (full.data as PatientHealth | null) ?? null, extras: !full.error, error: full.error }
  const six = await supabase.from('patient_health').select(HEALTH_COLUMNS).eq('patient_id', patientId).maybeSingle()
  return { data: (six.data as PatientHealth | null) ?? null, extras: false, error: six.error }
}

/** The patient's notes: from patient_health, or, before sql/179, from patients as before. */
export async function fetchPatientHealth(patientId: string): Promise<HealthRead> {
  const { data, extras, error } = await readHealthRow(patientId)
  if (!error) return { legacy: false, health: data, extras }
  if (!healthTableMissing(error)) throw error
  const old = await supabase.from('patients').select(`id, ${HEALTH_FIELDS.join(', ')}`).eq('id', patientId).maybeSingle()
  if (old.error) throw old.error
  if (!old.data) return { legacy: true, health: null, extras: false }
  const row = old.data as unknown as HealthNotes & { id: string }
  const notes = Object.fromEntries(HEALTH_FIELDS.map(f => [f, row[f] ?? null])) as Omit<HealthNotes, (typeof HEALTH_EXTRA_FIELDS)[number]>
  return { legacy: true, health: { ...notes, patient_id: row.id, checked_at: null, checked_by: null }, extras: false }
}

/** Who sees and changes the notes. Before sql/179 the database knows only patients.read and .write. */
export function healthAccess(can: (p: PermissionKey) => boolean, legacy: boolean): { see: boolean; edit: boolean; check: boolean } {
  const see = legacy ? can('patients.read') : can('patients.health')
  const edit = see && can('patients.write')
  return { see, edit, check: edit && !legacy }
}

/** The notes as typed (the six, and sql/181's anticoagulants and smoker): blank is nothing. */
export function healthNotesOf(h: Partial<HealthNotes> | null | undefined): HealthNotes {
  return Object.fromEntries(ALL_HEALTH_FIELDS.map(f => [f, h?.[f]?.trim() ? h[f]! : null])) as HealthNotes
}

export function healthChanged(a: Partial<HealthNotes> | null | undefined, b: Partial<HealthNotes> | null | undefined): boolean {
  return ALL_HEALTH_FIELDS.some(f => (a?.[f] ?? '') !== (b?.[f] ?? ''))
}

/**
 * Saves the notes (the clinic is the patient's: the database sets it). Before
 * sql/179 only the six, on patients; before sql/181 (`extras` false) without
 * anticoagulants and smoker, which that database has no column for.
 */
export async function savePatientHealth(patientId: string, legacy: boolean, notes: HealthNotes, extras = false): Promise<void> {
  const all = healthNotesOf(notes)
  const fields: readonly (keyof HealthNotes)[] = legacy || !extras ? HEALTH_FIELDS : ALL_HEALTH_FIELDS
  const values = Object.fromEntries(fields.map(f => [f, all[f]]))
  const { error } = legacy
    ? await supabase.from('patients').update({ ...values, updated_at: new Date().toISOString() }).eq('id', patientId)
    : await supabase.from('patient_health').upsert({ patient_id: patientId, org_id: getActiveClinicId(), ...values }, { onConflict: 'patient_id' })
  if (error) throw error
}

/** "Mark checked": the database writes now and who is signed in, whatever is sent. */
export async function markHealthChecked(patientId: string): Promise<void> {
  const { error } = await supabase.from('patient_health')
    .upsert({ patient_id: patientId, org_id: getActiveClinicId(), checked_at: new Date().toISOString() }, { onConflict: 'patient_id' })
  if (error) throw error
}

export { EMPTY_HEALTH }
