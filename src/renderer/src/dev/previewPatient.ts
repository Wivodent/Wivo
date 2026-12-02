/**
 * DEV ONLY: the patient card's data hooks for the chart preview, made up and
 * with no database (vite.chart-preview.config.ts puts this file in place of
 * hooks/usePermissions, hooks/usePatientTeeth, hooks/useInvoices and
 * Files/JobFiles). The patient-* states draw the real Mouth & history tab.
 */
import type { Job } from '../types/job'
import type { PatientTooth } from '../types/teeth'
import type { Visit } from '../types/visit'
import type { ToothHistoryRow } from '../lib/toothHistory'
import type { PatientFile } from '../lib/patientFiles'
import { t } from '@/lib/i18n'

export const PREVIEW_PATIENT_ID = 'preview-patient'

export function usePermissions() {
  return { can: (_p: string) => true, isOwner: true, loading: false }
}

const MARKS: PatientTooth[] = [
  { patient_id: PREVIEW_PATIENT_ID, fdi: 14, staatus: 'ravi', markus: 'Filling, made elsewhere', updated_at: '2026-11-12T10:00:00Z' },
  { patient_id: PREVIEW_PATIENT_ID, fdi: 47, staatus: 'puudub', markus: null, updated_at: '2026-11-12T10:00:00Z' },
]
export function usePatientTeeth() { return { data: MARKS, isError: false, error: null } }
export function useSetToothStatus() { return { mutate: () => {}, mutateAsync: async () => {} } }
export function useClearToothStatus() { return { mutate: () => {}, mutateAsync: async () => {} } }

export function usePayments() { return { data: [] } }
export function useInvoices() { return { data: [] } }

let n = 0
const job = (kuupaev: string, items: Record<string, unknown>[], extra: Partial<Job> = {}): Job => ({
  id: `pj${++n}`, kuupaev, created_at: `${kuupaev}T09:00:00Z`, updated_at: `${kuupaev}T09:00:00Z`, status: 'valmis', delivery_status: 'yle_antud',
  fitted_at: null, patient_id: PREVIEW_PATIENT_ID, patsient: 'Anna Sample', too: String(items[0]?.too ?? ''), hambad: items.map(i => i.hambad).join(','),
  materjal: (items[0]?.materjal as string) ?? null, varv: 'A2', hind: 0, kiirtoo: false, revisions: [], markused: [], extras: [], extra_costs: [],
  case_meta: null, work_items: items.map((i, k) => ({ id: `i${k}`, ...i })),
  ...extra,
}) as unknown as Job

/** Anna's jobs: a 2019 crown on 21, crowns 16 and 46, an implant on 26, a bridge 35–37, a veneer on 11, and today's job in production. */
export const PREVIEW_JOBS: Job[] = [
  job('2019-06-03', [{ too: 'Kroon', restoration: 'crown', hambad: '21', materjal: 'Metal-ceramic' }]),
  job('2024-01-05', [{ too: 'Kroon', restoration: 'crown', hambad: '16,46', materjal: 'Zirconia' }]),
  job('2025-03-18', [{ too: 'Implantaadikroon', restoration: 'implant_crown', hambad: '26', implantaadid: '26', materjal: 'Zirconia' }]),
  job('2026-09-02', [{ too: 'Sild', restoration: 'bridge', hambad: '35,36,37', pontics: '36', materjal: 'Zirconia' }]),
  job('2026-10-14', [{ too: 'Laminaat', restoration: 'veneer', hambad: '11', materjal: 'e.max' }]),
  job('2026-12-01', [
    { too: 'Kroon', restoration: 'crown', hambad: '13', materjal: 'Zirconia', shade: { base: 'A2' } },
    { too: 'Implantaadisild', restoration: 'implant_bridge', hambad: '12,11,21', pontics: '11', implantaadid: '12,21', materjal: 'Zirconia', shade: { base: 'A2' } },
  ], { status: 'disain', delivery_status: 'labor' }),
]

/** Anna's visits (sql/182): two name tooth 21, one 36, one no teeth. */
export const PREVIEW_VISITS: Visit[] = [
  { id: 'v1', patient_id: PREVIEW_PATIENT_ID, patsient: 'Anna Sample', arst: 'Dr. Meeme Luks', tyyp: 'Consultation', algus: '2026-11-03T09:00:00Z', kestus_min: 30, markus: null, staatus: 'toimunud', teeth: [21, 22], created_at: '', updated_at: '' },
  { id: 'v2', patient_id: PREVIEW_PATIENT_ID, patsient: 'Anna Sample', arst: 'Dr. Meeme Luks', tyyp: 'Scan', algus: '2026-11-20T10:30:00Z', kestus_min: 45, markus: null, staatus: 'toimunud', teeth: [12, 11, 21], created_at: '', updated_at: '' },
  { id: 'v3', patient_id: PREVIEW_PATIENT_ID, patsient: 'Anna Sample', arst: 'Dr. Meeme Luks', tyyp: 'Crown fit', algus: '2026-12-15T09:00:00Z', kestus_min: 60, markus: null, staatus: 'planeeritud', teeth: [12, 11, 21], created_at: '', updated_at: '' },
  { id: 'v4', patient_id: PREVIEW_PATIENT_ID, patsient: 'Anna Sample', arst: 'Dr. Liis Kask', tyyp: 'Check-up', algus: '2026-08-01T09:00:00Z', kestus_min: 30, markus: null, staatus: 'toimunud', teeth: [36], created_at: '', updated_at: '' },
]

const FILES: Record<string, { id: string; type: string; file_name: string; is_active: boolean }[]> = {
  pj1: [{ id: 'f1', type: 'xray', file_name: 'xray_21_2019.jpg', is_active: true }],
  pj6: [{ id: 'f2', type: 'scan', file_name: 'scan_upper.stl', is_active: true }, { id: 'f3', type: 'xray', file_name: 'xray_21_nov.jpg', is_active: true }],
}

export function jobFileListQuery(jobId: string) {
  return { queryKey: ['job_files', jobId], queryFn: async () => FILES[jobId] ?? [], initialData: FILES[jobId] ?? [] }
}
export const fileTypeLabel = (type: string): string => ({
  scan: t('files.typeScan'), photo: t('files.typePhoto'), xray: t('files.typeXray'), print: t('files.typePrint'),
  design: t('files.typeDesign'), other: t('files.typeOther'), ct: t('files.typeCt'), project: t('files.typeProject'),
} as Record<string, string>)[type] ?? type
export type JobFileRow = (typeof FILES)[string][number]

/** Anna's tooth history (sql/184): an imported crown on 46, on 21 an imported crown (2019), a note corrected once, a struck entry. */
export const PREVIEW_TOOTH_HISTORY: ToothHistoryRow[] = [
  { id: 'th1', patient_id: PREVIEW_PATIENT_ID, fdi: 46, happened_on: '2016-01-01', date_precision: 'year', source: 'imported', state: 'crown', material: 'Metal-ceramic',
    body: 'From the previous clinic card.', amends: null, struck: false, created_at: '2026-11-02T09:00:00Z', created_by: 'd1', created_by_name: 'Dr. Meeme Luks' },
  { id: 'th2', patient_id: PREVIEW_PATIENT_ID, fdi: 21, happened_on: '2012-01-01', date_precision: 'year', source: 'imported', state: 'treated', material: null,
    body: 'Root canal treatment, as the patient remembers it.', amends: null, struck: false, created_at: '2026-11-02T09:01:00Z', created_by: 'd1', created_by_name: 'Dr. Meeme Luks' },
  { id: 'th3', patient_id: PREVIEW_PATIENT_ID, fdi: 21, happened_on: '2026-11-20', date_precision: 'day', source: 'note', state: null, material: null,
    body: 'Sensitive to cold.', amends: null, struck: false, created_at: '2026-11-20T10:40:00Z', created_by: 'd1', created_by_name: 'Dr. Meeme Luks' },
  { id: 'th4', patient_id: PREVIEW_PATIENT_ID, fdi: 21, happened_on: '2026-11-20', date_precision: 'day', source: 'note', state: null, material: null,
    body: 'Sensitive to cold and to biting; the patient asked to wait with the bridge.', amends: 'th3', struck: false, created_at: '2026-11-21T08:15:00Z', created_by: 'd2', created_by_name: 'Dr. Liis Kask' },
  { id: 'th5', patient_id: PREVIEW_PATIENT_ID, fdi: 21, happened_on: '2024-05-01', date_precision: 'month', source: 'imported', state: 'missing', material: null,
    body: '', amends: null, struck: false, created_at: '2026-11-02T09:02:00Z', created_by: 'd1', created_by_name: 'Dr. Meeme Luks' },
  { id: 'th6', patient_id: PREVIEW_PATIENT_ID, fdi: 21, happened_on: '2024-05-01', date_precision: 'month', source: 'imported', state: null, material: null,
    body: '', amends: 'th5', struck: true, created_at: '2026-11-02T09:03:00Z', created_by: 'd1', created_by_name: 'Dr. Meeme Luks' },
]

/** Anna's own files (sql/183): an OPG, an X-ray of 21-22, a signed consent. */
export const PREVIEW_PATIENT_FILES: PatientFile[] = [
  { id: 'pf1', patient_id: PREVIEW_PATIENT_ID, kind: 'opg', teeth: [], taken_on: '2026-11-03', file_name: 'opg_2026-11-03_7c1e09aa.jpg', size: 2400000, mime_type: 'image/jpeg', uploaded_at: '2026-11-03T09:30:00Z', uploaded_by: 'd1' },
  { id: 'pf2', patient_id: PREVIEW_PATIENT_ID, kind: 'xray', teeth: [21, 22], taken_on: '2026-11-20', file_name: 'xray_2026-11-20_51b0d2f3.jpg', size: 380000, mime_type: 'image/jpeg', uploaded_at: '2026-11-20T10:45:00Z', uploaded_by: 'd1' },
  { id: 'pf3', patient_id: PREVIEW_PATIENT_ID, kind: 'consent', teeth: [], taken_on: '2026-10-01', file_name: 'consent_2026-10-01_0f9e3b21.pdf', size: 120000, mime_type: 'application/pdf', uploaded_at: '2026-10-01T09:06:00Z', uploaded_by: 'f1' },
]
