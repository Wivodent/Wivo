/**
 * DEV ONLY: a made-up patient's history for the case editor (caseHistory):
 * the chart preview's case-history states and caseHistory's tests. No
 * database.
 *
 * Anna Sample (by id): a crown on 13 (e.max, 14 Oct 2026, TF-26-0003), an
 * implant crown on 26 (Straumann BLX RC, Ti base, TF-25-0010), 36 recorded
 * missing (TF-26-0007, which also made a crown on 46), and a history entry
 * from before Wivo on 21. Beside her: another patient's job (by id) and a
 * job that only names her (no id): neither may ever show.
 */
import type { Job } from '../types/job'
import type { ToothHistoryRow } from '../lib/toothHistory'

export const HISTORY_PATIENT_ID = 'p-anna'
export const OTHER_PATIENT_ID = 'p-other'

const job = (id: string, code: string, kuupaev: string, patientId: string | null, items: Record<string, unknown>[], extra: Partial<Job> = {}): Job => ({
  id, job_code: code, kuupaev, created_at: `${kuupaev}T09:00:00Z`, updated_at: `${kuupaev}T09:00:00Z`, status: 'valmis', delivery_status: 'yle_antud',
  fitted_at: null, patient_id: patientId, patsient: 'Anna Sample', too: String(items[0]?.too ?? ''), hambad: items.map(i => i.hambad).join(','),
  materjal: (items[0]?.materjal as string) ?? null, varv: 'A2', hind: 0, kiirtoo: false, revisions: [], markused: [], extras: [], extra_costs: [],
  case_meta: null, work_items: items.map((i, k) => ({ id: `i${k + 1}`, ...i })),
  ...extra,
}) as unknown as Job

export const HISTORY_JOBS: Job[] = [
  job('j-crown13', 'TF-26-0003', '2026-10-14', HISTORY_PATIENT_ID, [{ too: 'Kroon', restoration: 'crown', hambad: '13', materjal: 'e.max' }]),
  job('j-implant26', 'TF-25-0010', '2025-03-18', HISTORY_PATIENT_ID, [{
    too: 'Implantaadikroon', restoration: 'implant_crown', hambad: '26', implantaadid: '26', materjal: 'Zirconia',
    implantSpecs: { 26: { manufacturer: 'Straumann', line: 'BLX', platform: 'RC', connection: 'ti_base' } },
  }]),
  job('j-missing36', 'TF-26-0007', '2026-11-02', HISTORY_PATIENT_ID, [{ too: 'Kroon', restoration: 'crown', hambad: '46', materjal: 'Zirconia' }],
    { case_meta: { missing: [36] } } as Partial<Job>),
  // Another patient: never shown on Anna's case.
  job('j-other', 'TF-26-0011', '2026-09-01', OTHER_PATIENT_ID, [{ too: 'Kroon', restoration: 'crown', hambad: '11', materjal: 'Metal-ceramic' }]),
  // Anna's name only, no patient id: never matched by name.
  job('j-nameonly', 'TF-26-0012', '2026-08-01', null, [{ too: 'Kroon', restoration: 'crown', hambad: '21', materjal: 'Gold' }]),
]

/** Anna's history from before Wivo (sql/184): an imported crown on 21, 2016. */
export const HISTORY_TOOTH_ROWS: ToothHistoryRow[] = [
  { id: 'th-21', patient_id: HISTORY_PATIENT_ID, fdi: 21, happened_on: '2016-01-01', date_precision: 'year', source: 'imported', state: 'crown', material: 'Metal-ceramic',
    body: 'From the previous clinic card.', amends: null, struck: false, created_at: '2026-11-02T09:00:00Z', created_by: 'd1', created_by_name: 'Dr. Meeme Luks' },
]
