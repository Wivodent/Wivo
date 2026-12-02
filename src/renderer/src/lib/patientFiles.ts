/**
 * Files of the patient, not of a job (sql/183, docs/PLAN-PATIENT-CARD.md
 * "What needs a migration" 5): an OPG, an X-ray, a photo, a signed consent.
 *
 * - Listed from `patient_files` (patients.read; the database shows nothing
 *   else), only the patient's own (by id), only finished and not deleted.
 * - Added through the upload queue (enqueuePatientUpload: cleaned like a
 *   job's file, `register_patient_file` names it, `confirm_patient_file`).
 * - Opened and saved only through file-link ({ patientFileId }): the rights
 *   and the audit entry in the database, a 60-second link signed by the
 *   server (lib/fileLink).
 * - Deleted by marking (delete_patient_file): the file is kept, as a job's.
 *
 * A database without sql/183 has no table: `supported` is false and the card
 * shows only the files of the patient's jobs.
 */
import { supabase } from './supabase'

export const PATIENT_FILE_KINDS = ['xray', 'opg', 'photo', 'consent', 'other'] as const
export type PatientFileKind = (typeof PATIENT_FILE_KINDS)[number]

export interface PatientFile {
  id: string
  patient_id: string
  kind: PatientFileKind
  teeth: number[]
  /** The day it was taken or signed (YYYY-MM-DD), when known. */
  taken_on: string | null
  file_name: string
  size: number
  mime_type: string | null
  uploaded_at: string
  uploaded_by: string | null
}

/** Never the storage path, the hash or who deleted it: the card needs none of them. */
export const PATIENT_FILE_COLUMNS = 'id, patient_id, kind, teeth, taken_on, file_name, size, mime_type, uploaded_at, uploaded_by'

export interface PatientFilesRead {
  /** The database has sql/183. */
  supported: boolean
  /** The patient's stored files, newest first. */
  files: PatientFile[]
}

/** sql/183 is not in this database. */
export const patientFilesMissing = (e: { code?: string } | null | undefined): boolean =>
  e?.code === 'PGRST205' || e?.code === '42P01'

/** The day a file shows on a timeline: when it was taken, else when it was added. */
export const fileDay = (f: Pick<PatientFile, 'taken_on' | 'uploaded_at'>): string => (f.taken_on ?? f.uploaded_at).slice(0, 10)

/** Newest first: by its day, then when it was added. */
export function byNewestFile(a: PatientFile, b: PatientFile): number {
  return fileDay(b).localeCompare(fileDay(a)) || b.uploaded_at.localeCompare(a.uploaded_at) || b.id.localeCompare(a.id)
}

/** The patient's own stored files, only theirs (by id), newest first. */
export async function fetchPatientFiles(patientId: string): Promise<PatientFilesRead> {
  const { data, error } = await supabase.from('patient_files').select(PATIENT_FILE_COLUMNS)
    .eq('patient_id', patientId).is('deleted_at', null).not('completed_at', 'is', null)
  if (error) {
    if (patientFilesMissing(error)) return { supported: false, files: [] }
    throw error
  }
  const rows = ((data ?? []) as PatientFile[]).filter(f => f.patient_id === patientId)
  return { supported: true, files: rows.map(f => ({ ...f, teeth: [...(f.teeth ?? [])] })).sort(byNewestFile) }
}

/** The patient's files that show this tooth. */
export const filesOnTooth = (files: readonly PatientFile[], tooth: number): PatientFile[] =>
  files.filter(f => (f.teeth ?? []).includes(tooth))

/** Marks the file deleted (patients.write; the file itself is kept, sql/183). */
export async function deletePatientFile(fileId: string): Promise<void> {
  const { error } = await supabase.rpc('delete_patient_file', { p_file: fileId })
  if (error) throw error
}
