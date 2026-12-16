/**
 * DEV ONLY: the job page preview's made-up database. The preview's Supabase
 * address is https://preview.invalid (vite.job-preview.config.ts), a name that
 * never resolves; this shim answers every request to it from the rows below
 * before anything is sent, so no project is ever asked. Tables by name,
 * filtered by `col=eq.x` and `col=in.(a,b)`; RPCs by name; anything else
 * answers empty.
 */
import { EDIT_JOBS, EDIT_JOB_STAGES, FRAMEWORK_JOB_STAGES, frameworkVariant } from './previewEditJobs'
import { PREVIEW_STEP_DUES, PREVIEW_PLAN_HOURS } from './previewStepDues'
import { BOARD_FREE_STEPS, BOARD_JOBS } from './previewBoard'
import { CALENDAR_VISITS } from './previewCalendar'
import { PREVIEW_PATIENTS } from './previewPatients'
import { PREVIEW_INVOICES, PREVIEW_RATES, PREVIEW_STEP_RATES, PREVIEW_STOCK, PREVIEW_PRODUCTS } from './previewMoney'
import { PREVIEW_ORDERS, PREVIEW_CLIENTS } from './previewOrders'

const ORIGIN = 'https://preview.invalid'
const day = (d: number, h = 10, m = 30) => new Date(Date.UTC(2026, 10, 24 + d, h - 2, m)).toISOString()

import { M2, M2_JOBS, M2_STAGES } from './previewPhone'

export const PREVIEW_JOB_ID = 'job-tf-001'
/** ?page=phone: the phone app opens a job by a real id (mobile/route), so the made-up job has one there too. */
export const PREVIEW_PHONE_JOB_ID = '7d3e9a10-4b2c-4f6e-9a1d-2c3b4a5d6e7f'
/** The preview's own installation (Settings -> Devices marks it "This device"). */
export const PREVIEW_DEVICE_ID = '6f1c2a9e-5b7d-4e2a-9c1f-0a1b2c3d4e5f'
const ORDER_ID = 'order-tf-001'

const JOB = {
  id: PREVIEW_JOB_ID, job_code: 'TF-FO-261201-001', status: 'valmis', kuupaev: '2026-11-24', created_at: day(0), updated_at: day(6),
  patsient: 'OZ-2041', patient_id: null, customer_id: 'cust-oz', customer_ref: 'OZ-2041', order_source: 'person', ordered_by: null, order_doctor: null,
  delivery_status: 'yle_antud', delivered_at: day(5), sent_at: day(5), received_at: day(6), received_via: 'client', fitted_at: day(6, 16),
  too: 'Kroon', kirjeldus: null, materjal: 'Zirconia', masina: 'Ceramill Motion 2', print_id: null, disain_id: null, varv: 'A2', kondivarv: 'ND3',
  hambad: '13,12,11,21', valmis_aeg: day(4, 16, 0), valmis_kuupaev: '2026-11-28', kiirtoo: false, mudel: false, hind: 640, disain_hind: 0,
  makstud: false, makse_kuupaev: null, assigned_to: null, designed_by: null, revisions: [], markused: [], extras: [], extra_costs: [],
  // 2.4.2: 11 marked missing (the bridge's pontic replaces it), typed values under "Other...".
  case_meta: { missing: [11] }, template_id: null,
  work_items: [
    { id: 'w1', too: 'Kroon', hambad: '13', restoration: 'crown', materjal: 'Zirconia', methodOther: 'Sintered', shade: { base: 'A2' } },
    { id: 'w2', too: 'Implantaadisild', hambad: '12,11,21', restoration: 'implant_bridge', pontics: '11', implantaadid: '12,21', materjal: 'Zolid Gen-X', shade: { base: 'A2' },
      implantSpecs: { 12: { manufacturer: 'Bredent', platform: '4.0', connectionOther: 'Conical hybrid', scanBody: 'Bredent SB' }, 21: { manufacturer: 'Bredent', platform: '4.0' } } },
  ],
}

/** ?bar=damaged|unticked: the framework job as an older build left it, or saved with its items changed (dev/previewEditJobs). */
const BAR = typeof location === 'undefined' ? null : new URLSearchParams(location.search).get('bar')
/**
 * ?take=1: the flow job's free steps (sql/213) in its step boxes: the crown's
 * printing free (my pay 40 EUR), the implant crown's printing mine and not
 * started (Give back), the crown's polishing asked for by me, and Done mine
 * too (never Give back).
 */
const TAKE = typeof location === 'undefined' ? false : new URLSearchParams(location.search).get('take') === '1'
const TAKE_STAGES = [
  { id: 'st-3', job_stage_person: [] },
  { id: 'st-4', job_stage_person: [{ profile_id: 'preview-user' }] },
  { id: 'st-5', job_stage_person: [{ profile_id: 'preview-user' }] },
]
const TAKE_POLISH = {
  id: 'st-3b', job_id: 'job-flow', stage_key: 'poleeri', position: 3.5, task: null, skipped_at: null, started_at: null, started_by: null,
  done_at: null, done_by: null, job_stage_person: [], work_item_ids: ['it-f1'],
}
const takeRows = (rows: Record<string, unknown>[]) => !TAKE ? rows : [
  ...rows.map(r => ({ ...r, ...TAKE_STAGES.find(x => x.id === r.id) })).flatMap(r => (r.id === 'st-4' ? [r, { ...TAKE_POLISH, due_at: null, due_manual: false }] : [r])),
]
/** ?page=board, and the phone's Home (?page=phone): the Jobs page's made-up free steps (dev/previewBoard). */
const BOARD = typeof location === 'undefined' ? false : ['board', 'phone'].includes(new URLSearchParams(location.search).get('page') ?? '')
const FREE_STEPS = BOARD ? BOARD_FREE_STEPS : !TAKE ? [] : [
  { stage_id: 'st-3', job_id: 'job-flow', job_code: 'TF-FO-261124-015', stage_key: 'printimine', teeth: 1, ready: true, my_pay: '40.00', requested_by: null, to_answer: false, stage_position: 2, item_ids: ['it-f1'] },
  { stage_id: 'st-3b', job_id: 'job-flow', job_code: 'TF-FO-261124-015', stage_key: 'poleeri', teeth: 1, ready: false, my_pay: '12.50', requested_by: 'preview-user', to_answer: false, stage_position: 3, item_ids: ['it-f1'] },
]

/** ?page=patients: the Patients page's made-up patients. */
const PATIENTS_PAGE = typeof location === 'undefined' ? false : new URLSearchParams(location.search).get('page') === 'patients'

/** The page shown (?page=): its own made-up rows. */
const PAGE = typeof location === 'undefined' ? null : new URLSearchParams(location.search).get('page')
/** Orders, on the desktop (?page=orders) or the phone (?page=phone&at=/orders). */
const ORDERS = PAGE === 'orders' || (PAGE === 'phone' && (new URLSearchParams(location.search).get('at') ?? '').startsWith('/orders'))

/** ?invoiced=1: the framework job is on an invoice (Edit job's "Bill the difference"). */
const INVOICED = typeof location === 'undefined' ? false : new URLSearchParams(location.search).get('invoiced') === '1'

const ROWS: Record<string, Record<string, unknown>[]> = {
  // Edit job's jobs of every kind (dev/previewEditJobs; ?job=<kind>).
  jobs: [JOB, ...Object.values({ ...EDIT_JOBS, framework: frameworkVariant(BAR) }),
    // ?page=phone: the board's jobs for Home.
    ...(PAGE === 'phone' ? [...(M2 ? M2_JOBS : []), ...BOARD_JOBS] : [])] as unknown as Record<string, unknown>[],
  // ?page=orders: made-up orders and clients (dev/previewOrders).
  client_order: ORDERS ? PREVIEW_ORDERS : [{ id: ORDER_ID, job_id: PREVIEW_JOB_ID, client_id: 'client-oz', patient_ref: 'OZ-2041', status: 'arrived', created_at: day(0) }],
  network_client: ORDERS ? PREVIEW_CLIENTS : [
    { id: 'client-oz', display_name: 'Dr. Ilze Ozola', company_name: 'Ozola Dental', state: 'confirmed', requested_at: day(-30) },
    { id: 'client-new', display_name: 'Dr. Anna Lepp', company_name: null, state: 'requested', requested_at: day(6) },
    { id: 'client-new2', display_name: 'Lab Nord', company_name: 'Lab Nord', state: 'requested', requested_at: day(6) },
  ],
  profiles: ['Kevin', 'Mari-Liis', 'Jaan', 'Tehnik', 'Anna', 'Luks', 'Kristi'].map((n, i) => ({
    id: i === 0 ? 'preview-user' : `p${i}`, full_name: n, nimi: n, role: i === 0 ? 'owner' : 'worker', clinic_id: 'preview-clinic', created_at: day(-200),
  })),
  // ?page=stock: made-up lots (dev/previewMoney).
  stock_levels: PAGE === 'stock' ? PREVIEW_STOCK : [
    { id: 's1', category: 'Zirconia', manufacturer: 'Ivoclar', product: 'IPS e.max ZirCAD', lot: 'L-2201', qty: 3, expiry_date: '2026-12-20', consignment_due: null, archived_at: null, product_key: 'zr', owner_org: 'preview-clinic', owner_supplier: null, system: null, size: null, created_at: day(-60) },
    { id: 's2', category: 'Resin', manufacturer: 'SprintRay', product: 'Crown', lot: 'C-17', qty: 1, expiry_date: '2026-12-15', consignment_due: null, archived_at: null, product_key: 'rs', owner_org: 'preview-clinic', owner_supplier: null, system: null, size: null, created_at: day(-60) },
  ],
  stock_product_levels: PAGE === 'stock' ? PREVIEW_PRODUCTS : [],
  client_order_message: [
    { id: 'm1', order_id: ORDER_ID, from_client: true, body: 'Please keep the contact on 14 light; the patient is sensitive there.', created_at: day(0, 9, 12), author_id: null },
    { id: 'm2', order_id: ORDER_ID, from_client: false, body: 'Noted. The design is ready, please approve the bridge shape.', created_at: day(2, 14, 3), author_id: 'preview-user', needs_review: true },
    { id: 'm3', order_id: ORDER_ID, from_client: true, body: 'Approved, thank you!', created_at: day(2, 15, 40), author_id: null, review_of: 'm2', review_state: 'approved' },
    { id: 'm4', order_id: ORDER_ID, from_client: false, body: 'Sent today with the courier.', created_at: day(5, 11, 0), author_id: 'preview-user' },
    { id: 'm5', order_id: ORDER_ID, from_client: true, body: '✓', created_at: day(6, 9, 20), author_id: null, delivery_state: 'received' },
    { id: 'm6', order_id: ORDER_ID, from_client: true, body: 'Fits well, the patient is happy.', created_at: day(6, 16, 5), author_id: null, fit_state: 'fitted' },
  ],
  client_order_file: [],
  // The flow job's steps with their due dates (sql/190): one overdue, one set by hand for tomorrow.
  job_stage: [...takeRows([...EDIT_JOB_STAGES, ...FRAMEWORK_JOB_STAGES].map(r => ({ ...r, ...(PREVIEW_STEP_DUES[r.id] ?? { due_at: null, due_manual: false }) }))), ...(M2 ? M2_STAGES : [])],
  job_share: [],
  payments: [],
  // ?page=payroll: made-up pay rules (dev/previewMoney).
  worker_rates: PAGE === 'payroll' ? PREVIEW_RATES : [],
  step_rate: PAGE === 'payroll' ? PREVIEW_STEP_RATES : [],
  invoices: PAGE === 'invoices' ? PREVIEW_INVOICES : INVOICED ? [{
    id: 'inv-41', clinic_id: 'preview-clinic', number: '2026-041', patient_id: null, patsient: 'Ozola Dental', customer_id: 'cust-oz', bill_to_kind: 'customer',
    period_start: null, period_end: null, status: 'saadetud', issue_date: '2026-12-01', due_date: '2026-12-15', payments: [],
    lines: [{ id: 'il-1', invoice_id: 'inv-41', job_id: 'job-framework', revision_id: null, description: 'Titanium bar · teeth 15–11', unit_price: 720, qty: 1 }],
  }] : [],
  // ?page=patients: made-up patients (dev/previewPatients); none elsewhere, as before.
  patients: PATIENTS_PAGE ? PREVIEW_PATIENTS : [],
  // ?page=calendar: this week's made-up visits (dev/previewCalendar).
  visits: CALENDAR_VISITS,
  customers: [{ id: 'cust-oz', nimi: 'Ozola Dental' }],
  // Settings -> Devices (sql/169): made up, newest seen first; d-reception is "This device" (dev/jobPreview).
  app_device_seen: [
    { id: PREVIEW_DEVICE_ID, kind: 'desktop', version: '2.4.1', build: 'dentiks', update_source: 'github.com/Wivodent/wivo-dentiks-releases', platform: 'win32', name: 'Reception PC', first_seen_at: day(-40, 8, 2), last_seen_at: day(8, 9, 41) },
    { id: 'd-gary-phone', kind: 'phone', version: '2.4.1', build: 'web', update_source: null, platform: 'ios', name: null, first_seen_at: day(-30, 19, 5), last_seen_at: day(8, 9, 12) },
    { id: 'd-milling', kind: 'desktop', version: '2.4.1', build: 'dentiks', update_source: 'github.com/Wivodent/wivo-dentiks-releases', platform: 'win32', name: 'Milling room', first_seen_at: day(-40, 8, 30), last_seen_at: day(8, 7, 55) },
    { id: 'd-design', kind: 'desktop', version: '2.4.0', build: 'dentiks', update_source: 'github.com/Wivodent/wivo-dentiks-releases', platform: 'win32', name: null, first_seen_at: day(-38, 10, 0), last_seen_at: day(5, 17, 20) },
    { id: 'd-tech-phone', kind: 'phone', version: '2.3.2', build: 'web', update_source: null, platform: 'android', name: null, first_seen_at: day(-20, 12, 0), last_seen_at: day(1, 15, 3) },
  ],
}

/** The flow job's estimate: Monday 7 Dec, at the latest Wednesday 9 Dec, its due date Friday 4 Dec. */
const FLOW_ESTIMATE = {
  job_id: 'job-flow', estimate_at: '2026-12-07T12:00:00.000Z', latest_at: '2026-12-09T09:00:00.000Z',
  due_at: EDIT_JOBS.flow.valmis_aeg, open_steps: 3, from_work: 2, from_lead: 0, from_usual: 1, unknown_steps: 0, calendar_hours: false,
  // sql/190: the crown's printing is past its due date.
  from_due: 0, overdue_steps: 1,
}

const RPC: Record<string, unknown> = {
  job_thread: [
    { id: 't1', job_id: PREVIEW_JOB_ID, author_id: 'u-mari', author_name: 'Mari-Liis', mine: false, body: 'Design done; bridge 12–21 ready for milling.', created_at: day(2, 12, 0), kind: 'comment', job_stage_id: null, is_question: false, mentions: [] },
    { id: 't2', job_id: PREVIEW_JOB_ID, author_id: 'preview-user', author_name: 'Kevin', mine: true, body: 'Thanks, milling tonight.', created_at: day(2, 12, 20), kind: 'comment', job_stage_id: null, is_question: false, mentions: [] },
  ],
  job_files: [],
  // Edit flow is offered on the flow job (sql/155).
  may_edit_job_stages: true,
  // Reports -> Step times and the ready-date estimate (sql/185, 186), made up.
  step_durations: previewStepDurations(),
  waiting_steps: [
    { node_id: 'w1', job_id: 'job-flow', job_code: 'TF-FO-261124-015', stage_key: 'printimine', kind: 'Crown', item_count: 1, people: ['p3'], became_now: day(-2, 9), waiting_hours: 14.5, started: false, due_at: day(3, 16), calendar_hours: false },
    { node_id: 'w2', job_id: 'job-w2', job_code: 'TF-FO-261126-004', stage_key: 'disain', kind: 'Veneer', item_count: 4, people: ['p1'], became_now: day(-1, 13), waiting_hours: 6, started: true, due_at: day(4, 16), calendar_hours: false },
    { node_id: 'w3', job_id: 'job-w3', job_code: 'TF-FO-261127-002', stage_key: 'valmis', kind: 'Implant bridge', item_count: 1, people: [], became_now: day(0, 10), waiting_hours: 2.5, started: false, due_at: day(2, 12), calendar_hours: false },
  ],
  // The flow job (?job=flow): estimated a weekend after its due date.
  job_ready_estimate: [FLOW_ESTIMATE],
  ready_estimates: [FLOW_ESTIMATE],
  // The lab's typical step times for the proposal (sql/190).
  step_plan_hours: PREVIEW_PLAN_HOURS,
  // ?take=1: the flow job's free steps (sql/213).
  free_job_steps: FREE_STEPS,
}

/** Step times: about sixty done steps over three months (Design, Printing, Polishing, Valmis), a few longer than usual. */
function previewStepDurations(): Record<string, unknown>[] {
  const out: Record<string, unknown>[] = []
  const steps: [string, string, number, number][] = [['disain', 'Crown', 1.5, 0.6], ['disain', 'Veneer', 3, 1], ['printimine', 'Crown', 0.8, 2], ['poleeri', 'Crown', 0.5, 1.5], ['valmis', 'Crown', 0.2, 3]]
  let n = 0
  for (let i = 0; i < 60; i++) {
    const [stage, kind, work, wait] = steps[i % steps.length]
    const k = 1 + ((i * 7) % 5) / 4
    const started = i % 6 !== 0
    const long = i === 13 || i === 41
    const w = Math.round(work * k * (long ? 9 : 1) * 10) / 10
    const x = Math.round(wait * (2 - k / 2) * 10) / 10
    out.push({
      node_id: `sd${++n}`, job_id: `job-${i}`, job_code: `TF-FO-2611${String(10 + (i % 18)).padStart(2, '0')}-0${String(i % 30).padStart(2, '0')}`,
      stage_key: stage, kind, item_count: kind === 'Veneer' && i % 2 ? 4 : 1, teeth: kind === 'Veneer' ? 4 : 1,
      person: ['p1', 'p2', 'p3'][i % 3], done_at: day(-(i % 50), 10 + (i % 6)), started, redone: i === 22,
      work_hours: started ? w : null, wait_hours: x, lead_hours: Math.round(((started ? w : work * k) + x) * 10) / 10,
      work_outlier: long, wait_outlier: false, lead_outlier: long, calendar_hours: false,
    })
  }
  return out
}

/** ?page=phone: the job its real id stands for (&job=<kind>, dev/previewEditJobs; else the job page's job). */
const PHONE_JOB = (() => {
  if (M2) return PREVIEW_PHONE_JOB_ID
  const kind = typeof location === 'undefined' ? null : new URLSearchParams(location.search).get('job')
  return kind && kind in EDIT_JOBS ? EDIT_JOBS[kind as keyof typeof EDIT_JOBS].id : PREVIEW_JOB_ID
})()

function rowsFor(table: string, params: URLSearchParams): Record<string, unknown>[] {
  let rows = ROWS[table] ?? []
  for (const [col, raw] of params) {
    const v = raw.split(PREVIEW_PHONE_JOB_ID).join(PHONE_JOB)
    if (['select', 'order', 'limit', 'offset', 'or', 'and'].includes(col)) continue
    // A filter on an embedded table (job_stage.pay_role) narrows the embedded rows, never the rows themselves.
    if (col.includes('.')) continue
    if (v.startsWith('eq.')) rows = rows.filter(r => String(r[col]) === v.slice(3))
    else if (v.startsWith('in.(')) { const set = new Set(v.slice(4, -1).split(',').map(x => x.replace(/^"|"$/g, ''))); rows = rows.filter(r => set.has(String(r[col]))) }
    else if (v === 'not.is.null') rows = rows.filter(r => r[col] != null)
  }
  return rows
}

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

export function installPreviewFetch(): void {
  const real = window.fetch.bind(window)
  window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(typeof input === 'string' ? input : input instanceof URL ? input.href : input.url)
    if (url.origin !== ORIGIN) return real(input, init)
    const headers = new Headers(init?.headers ?? (input instanceof Request ? input.headers : undefined))
    const one = (headers.get('Accept') ?? '').includes('vnd.pgrst.object')
    const m = url.pathname.match(/^\/rest\/v1\/(rpc\/)?([\w]+)$/)
    if (!m) return json({ message: 'preview: not here' }, 404)
    if (m[1]) return json(RPC[m[2]] ?? [])
    if ((init?.method ?? 'GET') !== 'GET' && (init?.method ?? 'GET') !== 'HEAD') return json([])
    const rows = rowsFor(m[2], url.searchParams)
    return one ? (rows[0] ? json(rows[0]) : json({ code: 'PGRST116', message: 'none' }, 406)) : json(rows)
  }
}
