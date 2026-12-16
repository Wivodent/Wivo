/**
 * DEV ONLY: the phone app's new look, made up (dev/jobPreview ?page=phone&m2=1;
 * docs/job-preview/m2-*.png). One job with two work items whose printing is in
 * the preview person's hands, and a few more for Today and My jobs. Dates are
 * counted from today.
 */
import type { Job } from '@/types/job'

export const M2 = typeof location !== 'undefined' && new URLSearchParams(location.search).get('m2') === '1'

/** The same id as dev/previewFetch PREVIEW_PHONE_JOB_ID: the route needs a real one. */
const HERO = '7d3e9a10-4b2c-4f6e-9a1d-2c3b4a5d6e7f'
const ME = 'preview-user'
/** &fresh=1: the two printings not started yet (the button reads Start). */
const STARTED = typeof location === 'undefined' || new URLSearchParams(location.search).get('fresh') !== '1'

const at = (days: number, h: number, m = 0): string => {
  const x = new Date()
  x.setDate(x.getDate() + days)
  x.setHours(h, m, 0, 0)
  return x.toISOString()
}

const base = {
  kuupaev: '2026-12-10', created_at: at(-6, 9), updated_at: at(-1, 12),
  patient_id: null, customer_id: null, customer_ref: null, order_source: 'own' as const, ordered_by: null, order_doctor: null,
  delivery_status: 'labor' as const, delivered_at: null, kirjeldus: null, print_id: null, disain_id: null, kondivarv: null,
  valmis_kuupaev: null, kiirtoo: false, mudel: false, mudel_id: null, printed_model: false,
  hind: null, disain_hind: null, makstud: false, makse_kuupaev: null, designed_by: null, masina: null, assigned_to: ME,
  revisions: [], markused: [], extras: [], extra_costs: [], kulu_yle: {}, case_meta: null, template_id: null,
}

const job = (id: string, code: string, status: string, patsient: string, items: [string, string, string][], due: string): Job => ({
  ...base, id, job_code: code, status, patsient, valmis_aeg: due,
  too: items[0][1], hambad: items.map(i => i[2]).join(','), varv: 'A2', materjal: 'Zirconia',
  work_items: items.map(([wid, too, hambad]) => ({ id: wid, too, hambad, shade: { base: 'A2' } })),
} as unknown as Job)

export const M2_JOBS: Job[] = [
  job(HERO, 'TF-FO-261214-001', 'print', 'Ilmar Mets', [['m2-crown', 'Kroon', '21'], ['m2-implant', 'Implantkroon', '36']], at(-1, 16, 15)),
  job('m2-margit', 'TF-FO-261214-002', 'poleeri', 'Margit Saar', [['m2-m1', 'Kroon', '24']], at(0, 23, 30)),
  job('m2-paul', 'TF-FO-261211-007', 'disain', 'Paul Erik Sepp', [['m2-p1', 'Sild', '44,45,46']], at(0, 23, 45)),
  job('m2-ilona', 'TF-FO-261215-003', 'puhasta', 'Ilona Kask', [['m2-i1', 'Viniir', '11']], at(2, 16)),
]

interface N { key: string; items: string[]; people: string[]; started?: boolean; done?: string }
const rows = (jobId: string, nodes: N[]) => nodes.map((n, i) => ({
  id: `${jobId}-s${i}`, job_id: jobId, stage_key: n.key, position: i, task: null, skipped_at: null,
  started_at: n.started || n.done ? at(-1, 9, 40) : null, started_by: n.started || n.done ? ME : null,
  done_at: n.done ?? null, done_by: n.done ? (n.people[0] ?? null) : null,
  job_stage_person: n.people.map(p => ({ profile_id: p })), work_item_ids: n.items,
  step_pay: null, due_at: null, due_manual: false,
}))

const BOTH = ['m2-crown', 'm2-implant']
export const M2_STAGES = [
  ...rows(HERO, [
    { key: 'disain', items: BOTH, people: ['p1'], done: at(-1, 10, 24) },
    { key: 'print', items: ['m2-crown'], people: [ME], started: STARTED },
    { key: 'print', items: ['m2-implant'], people: [ME], started: STARTED },
    { key: 'poleeri', items: ['m2-crown'], people: [ME] },
    { key: 'poleeri', items: ['m2-implant'], people: ['p2'] },
    { key: 'valmis', items: BOTH, people: [] },
  ]),
  ...rows('m2-margit', [
    { key: 'disain', items: ['m2-m1'], people: ['p1'], done: at(-2, 11) },
    { key: 'poleeri', items: ['m2-m1'], people: [ME] },
    { key: 'valmis', items: ['m2-m1'], people: [] },
  ]),
  ...rows('m2-paul', [
    { key: 'disain', items: ['m2-p1'], people: ['p1'] },
    { key: 'varvi', items: ['m2-p1'], people: [ME] },
    { key: 'valmis', items: ['m2-p1'], people: [] },
  ]),
  ...rows('m2-ilona', [
    { key: 'print', items: ['m2-i1'], people: [ME], done: at(0, 0, 5) },
    { key: 'puhasta', items: ['m2-i1'], people: ['p3'] },
    { key: 'valmis', items: ['m2-i1'], people: [] },
  ]),
]

/** The menu's "Recent", as if these had been opened on this phone. */
export const M2_RECENT = [HERO, 'm2-margit', 'm2-paul', 'm2-ilona']
