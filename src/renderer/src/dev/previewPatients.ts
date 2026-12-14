/**
 * DEV ONLY: the Patients preview's made-up patients (?page=patients, the 2026
 * look's 06): the preview board's patients (dev/previewBoard) and a few more,
 * each with a referring dentist and a clinic. The board's jobs are linked to
 * them by name (jobsOfPatients), so the list shows their jobs and teeth.
 */
import type { Job } from '../types/job'
import { BOARD_JOBS } from './previewBoard'

const DENTISTS = ['Dr. Ozola', 'Dr. Berzins', 'Dr. Kask']
const CLINICS = ['Dentiks', 'Klinika Liepa', null]
const names = [...new Set([...BOARD_JOBS.map(j => j.patsient), 'Anna Kalnina', 'Janis Ozols', 'Marta Zarina', 'Oskars Lapa'])]

export const PREVIEW_PATIENTS = names.map((nimi, i) => ({
  id: `pat-${i + 1}`, nimi, synniaeg: null, telefon: null, email: null,
  arst: DENTISTS[i % DENTISTS.length], kliinik: CLINICS[i % CLINICS.length],
  turundusnousolek: i % 3 === 0 ? 'jah' : 'kysimata', nousoleku_aeg: null,
  clinic_id: 'preview-clinic', created_at: '2026-10-01T09:00:00Z', updated_at: '2026-10-01T09:00:00Z',
}))

/** The board's jobs, each linked to its patient (by name). */
export function jobsOfPatients(jobs: readonly Job[]): Job[] {
  return jobs.map(j => ({ ...j, patient_id: PREVIEW_PATIENTS.find(p => p.nimi === j.patsient)?.id ?? null }))
}
