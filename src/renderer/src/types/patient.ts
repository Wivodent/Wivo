import { t } from '@shared/i18n' // not @/lib/i18n: that touches `document` on load, and node tests import this
import type { MessageKey } from '@shared/i18n'

// A single dated note on the patient card. Mirrors the Revision shape on jobs
// (types/job.ts:5-17) — same id/ts/free-text idiom, stored as JSONB.
export interface PatientNote {
  id: string      // crypto.randomUUID()
  ts: string      // ISO datetime
  autor: string   // author name, from useSettings().kasutajaNimi
  tekst: string
}

// The patient record: the Supabase `patients` table (migrations 001 + 003),
// without the health notes. Those are in `patient_health` (sql/179), read only
// with patients.health (lib/patientHealth): the old columns on `patients` no
// longer hold them, and the app never reads them from there (PATIENT_COLUMNS).
export interface Patient {
  id: string
  // --- Identity ---
  nimi: string                 // Nimi — full name (required)
  synniaeg: string | null      // Sünniaeg — date of birth (YYYY-MM-DD)
  // --- Contact ---
  telefon: string | null       // Telefon
  email: string | null         // E-post
  // --- Referrer ---
  arst: string | null          // Saatev arst
  kliinik: string | null       // Kliinik
  // --- Turundus (sql/053) ---
  /**
   * Whether this person may be sent marketing.
   *
   * `kysimata` is NOT `ei`. Every patient predating this column is `kysimata`,
   * because nobody has asked them — and a refusal has to stay distinguishable
   * from "we never got round to it", or the first data tidy-up erases it.
   * A default of `jah` would be consent nobody gave.
   */
  turundusnousolek: 'jah' | 'ei' | 'kysimata'
  /** When it was given or withdrawn. Consent without a time is not provable. */
  nousoleku_aeg: string | null
  // --- Free-form ---
  markmed: string | null       // Üldised märkmed (non-clinical)
  markused: PatientNote[]      // Märkused — timestamped notes (JSONB)
  // --- Metadata ---
  created_at: string
  updated_at: string
}

// Partial type for create/edit forms (id and timestamps are server-generated)
export type PatientInput = Omit<Patient, 'id' | 'created_at' | 'updated_at'>

export const EMPTY_PATIENT: PatientInput = {
  nimi: '',
  synniaeg: null,
  telefon: null,
  email: null,
  arst: null,
  kliinik: null,
  // Not 'jah'. A new patient has not been asked, and a default that says
  // otherwise is consent nobody gave.
  turundusnousolek: 'kysimata',
  nousoleku_aeg: null,
  markmed: null,
  markused: []
}

export const CONSENT_LABEL: Record<Patient['turundusnousolek'], string> = {
  jah:      t('patient.allowed'),
  ei:       t('patient.declined'),
  kysimata: t('patient.notAsked'),
}

/** Always Estonian, for the CSV export: its language is the recipient's, not the UI's. */
/**
 * The message key for each consent value — not the words.
 *
 * It was a map of Estonian text, used in one place: the marketing export. An
 * English interface exported English column headings over Estonian values,
 * which is a worse file than either language alone. The stored value (`jah`,
 * `ei`, `kysimata`) does not change; only what a person is shown does.
 */
export const CONSENT_KEY: Record<Patient['turundusnousolek'], MessageKey> = {
  jah:      'exports.consentYes',
  ei:       'exports.consentNo',
  kysimata: 'exports.consentUnasked',
}

export const CONSENT_HEX: Record<Patient['turundusnousolek'], string> = {
  jah:      '#22C55E',
  ei:       '#EF4444',
  kysimata: '#94A3B8',
}

/** May this person be sent marketing? The one place that question is answered. */
export const mayMarket = (p: Pick<Patient, 'turundusnousolek' | 'email'>): boolean =>
  p.turundusnousolek === 'jah' && !!p.email?.trim()

/**
 * The columns the app reads from `patients`: never `*`, never a health note
 * (sql/179). patientHealth.test.ts fails for code that reads them from there.
 */
export const PATIENT_COLUMNS =
  'id, clinic_id, nimi, synniaeg, telefon, email, arst, kliinik, turundusnousolek, nousoleku_aeg, markmed, markused, created_at, updated_at'

// The health notes (GDPR Art. 9): patient_health, with patients.health (sql/179).
//   ravikaart       treatment notes        allergiad    allergies
//   eelistused      material preferences   varvi_eelistus  shade preferences (VITA)
//   lougad          occlusion (bite)       lougaliiges  jaw joint (TMJ)
export const HEALTH_FIELDS = ['ravikaart', 'allergiad', 'eelistused', 'varvi_eelistus', 'lougad', 'lougaliiges'] as const
export type HealthField = (typeof HEALTH_FIELDS)[number]
export type HealthNotes = Record<HealthField, string | null>

export const EMPTY_HEALTH: HealthNotes = {
  ravikaart: null, allergiad: null, eelistused: null, varvi_eelistus: null, lougad: null, lougaliiges: null,
}

/** A patient's health notes, and who last checked them and when (the database's clock). */
export interface PatientHealth extends HealthNotes {
  patient_id: string
  checked_at: string | null
  checked_by: string | null
}
