/**
 * DEV ONLY: the Jobs page preview's made-up jobs and free steps
 * (dev/jobPreview.tsx ?page=board, the 2026 look: docs/design/2026-look/01
 * and 02). Patients are made-up codes, the people are the preview's
 * (dev/previewFetch profiles). Due dates are counted from today, so two of
 * them are always overdue.
 */
import type { Job } from '@/types/job'

const dayFromToday = (d: number, h = 16): string => {
  const x = new Date()
  x.setDate(x.getDate() + d)
  x.setHours(h, 0, 0, 0)
  return x.toISOString()
}

const base = {
  kuupaev: '2026-12-01', created_at: dayFromToday(-10), updated_at: dayFromToday(-1),
  patient_id: null, customer_id: 'cust-oz', customer_ref: null, order_source: 'person' as const, ordered_by: null, order_doctor: null,
  delivery_status: 'labor' as const, delivered_at: null, kirjeldus: null, print_id: null, disain_id: null, kondivarv: null,
  valmis_kuupaev: null, kiirtoo: false, mudel: false, mudel_id: null, printed_model: false,
  // No price on most, so the payment mark shows on one card only (Kadri Lepp's, unpaid).
  hind: null, disain_hind: null, makstud: false, makse_kuupaev: null, designed_by: null, masina: null,
  revisions: [], markused: [], extras: [], extra_costs: [], kulu_yle: {}, case_meta: null, template_id: null, work_items: [],
}

const job = (n: number, status: string, patsient: string, too: string, hambad: string, varv: string, due: number, who: string | null, more: Partial<Job> = {}): Job => ({
  ...base, id: `board-${n}`, job_code: `TF-FO-2612${String(1 + (n % 12)).padStart(2, '0')}-0${String(10 + n)}`,
  status, patsient, too, hambad, varv, materjal: too === 'Viniir' ? 'IPS e.max Press' : 'Zirconia', valmis_aeg: dayFromToday(due), assigned_to: who,
  // One item, so a free step knows its work and teeth (lib/freeSteps freeStepView).
  work_items: [{ id: `it-${n}`, too, hambad, shade: { base: varv } }],
  ...more,
} as unknown as Job)

export const BOARD_JOBS: Job[] = [
  job(1, 'disain', 'Mari Tamm', 'Kroon', '11', 'A2', 3, 'p1'),
  job(2, 'disain', 'Jaan Kask', 'Sild', '14,15,16', 'A3', -1, 'p1'),
  job(3, 'disain', 'Liis Mets', 'Viniir', '12,11,21,22', 'BL2', 6, null),
  job(4, 'print', 'Peeter Saar', 'Implantkroon', '36', 'A3', 2, 'p3'),
  job(5, 'print', 'Kadri Lepp', 'Kroon', '24', 'B1', 4, 'p3', { kiirtoo: true, hind: 320 } as Partial<Job>),
  job(6, 'print', 'Andres Ilves', 'Implantaadisild', '34,35,36,37', 'A2', 8, 'p2'),
  job(7, 'poleeri', 'Tiina Rebane', 'Kroon', '46', 'A3.5', 1, 'p2'),
  job(8, 'poleeri', 'Margus Kuusk', 'Sild', '24,25,26', 'A2', -3, 'p4'),
  job(9, 'puhasta', 'Eva Lill', 'Inlay', '16', 'A2', 5, 'p5'),
  job(10, 'varvi', 'Rein Org', 'Kroon', '21', 'A1', 2, 'p6'),
  job(11, 'varvi', 'Helen Rand', 'Viniir', '13,12', 'BL3', 3, 'p1'),
  job(12, 'valmis', 'Ott Tamm', 'Kroon', '26', 'A3', 0, 'p3'),
  job(13, 'valmis', 'Kaia Lepik', 'Sild', '44,45,46', 'A2', 1, 'p2'),
]

/**
 * Many jobs for measuring the board (&many=150 in dev/jobPreview): the jobs above
 * repeated over the stages, each with its own id and code, due dates spread over
 * three weeks (some overdue), so every column scrolls.
 */
export const manyBoardJobs = (n: number): Job[] => {
  const stages = ['disain', 'print', 'poleeri', 'puhasta', 'varvi', 'valmis']
  return Array.from({ length: n }, (_, i) => {
    const from = BOARD_JOBS[i % BOARD_JOBS.length]
    return { ...from, id: `many-${i}`, job_code: `TF-FO-${String(260000 + i)}`, status: stages[i % stages.length],
      valmis_aeg: dayFromToday((i % 21) - 4), work_items: from.work_items.map(w => ({ ...w, id: `many-it-${i}` })) } as Job
  })
}

/** Free steps (sql/213) of three of the jobs above: two ready, one later, one asked for. */
export const BOARD_FREE_STEPS = [
  { stage_id: 'fs-1', job_id: 'board-4', job_code: BOARD_JOBS[3].job_code, stage_key: 'poleeri', teeth: 1, ready: false, my_pay: '12.50', requested_by: null, to_answer: false, stage_position: 3, item_ids: ['it-4'] },
  { stage_id: 'fs-2', job_id: 'board-7', job_code: BOARD_JOBS[6].job_code, stage_key: 'puhasta', teeth: 1, ready: true, my_pay: '8.00', requested_by: null, to_answer: false, stage_position: 4, item_ids: ['it-7'] },
  { stage_id: 'fs-3', job_id: 'board-8', job_code: BOARD_JOBS[7].job_code, stage_key: 'puhasta', teeth: 3, ready: true, my_pay: '24.00', requested_by: null, to_answer: false, stage_position: 4, item_ids: ['it-8'] },
  { stage_id: 'fs-4', job_id: 'board-8', job_code: BOARD_JOBS[7].job_code, stage_key: 'varvi', teeth: 3, ready: false, my_pay: null, requested_by: 'preview-user', to_answer: false, stage_position: 5, item_ids: ['it-8'] },
  { stage_id: 'fs-5', job_id: 'board-1', job_code: BOARD_JOBS[0].job_code, stage_key: 'print', teeth: 1, ready: false, my_pay: '15.00', requested_by: null, to_answer: false, stage_position: 2, item_ids: ['it-1'] },
]
