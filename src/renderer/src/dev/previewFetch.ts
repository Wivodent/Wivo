/**
 * DEV ONLY: the job page preview's made-up database. The preview's Supabase
 * address is https://preview.invalid (vite.job-preview.config.ts), a name that
 * never resolves; this shim answers every request to it from the rows below
 * before anything is sent, so no project is ever asked. Tables by name,
 * filtered by `col=eq.x` and `col=in.(a,b)`; RPCs by name; anything else
 * answers empty.
 */
const ORIGIN = 'https://preview.invalid'
const day = (d: number, h = 10, m = 30) => new Date(Date.UTC(2026, 10, 24 + d, h - 2, m)).toISOString()

export const PREVIEW_JOB_ID = 'job-tf-001'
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

const ROWS: Record<string, Record<string, unknown>[]> = {
  jobs: [JOB],
  client_order: [{ id: ORDER_ID, job_id: PREVIEW_JOB_ID, client_id: 'client-oz', patient_ref: 'OZ-2041', status: 'arrived', created_at: day(0) }],
  network_client: [
    { id: 'client-oz', display_name: 'Dr. Ilze Ozola', company_name: 'Ozola Dental', state: 'confirmed', requested_at: day(-30) },
    { id: 'client-new', display_name: 'Dr. Anna Lepp', company_name: null, state: 'requested', requested_at: day(6) },
    { id: 'client-new2', display_name: 'Lab Nord', company_name: 'Lab Nord', state: 'requested', requested_at: day(6) },
  ],
  profiles: ['Kevin', 'Mari-Liis', 'Jaan', 'Tehnik', 'Anna', 'Luks', 'Kristi'].map((n, i) => ({
    id: i === 0 ? 'preview-user' : `p${i}`, full_name: n, nimi: n, role: i === 0 ? 'owner' : 'worker', clinic_id: 'preview-clinic', created_at: day(-200),
  })),
  stock_levels: [
    { id: 's1', category: 'Zirconia', manufacturer: 'Ivoclar', product: 'IPS e.max ZirCAD', lot: 'L-2201', qty: 3, expiry_date: '2026-12-20', consignment_due: null, archived_at: null, product_key: 'zr', owner_org: 'preview-clinic', owner_supplier: null, system: null, size: null, created_at: day(-60) },
    { id: 's2', category: 'Resin', manufacturer: 'SprintRay', product: 'Crown', lot: 'C-17', qty: 1, expiry_date: '2026-12-15', consignment_due: null, archived_at: null, product_key: 'rs', owner_org: 'preview-clinic', owner_supplier: null, system: null, size: null, created_at: day(-60) },
  ],
  stock_product_levels: [],
  client_order_message: [
    { id: 'm1', order_id: ORDER_ID, from_client: true, body: 'Please keep the contact on 14 light; the patient is sensitive there.', created_at: day(0, 9, 12), author_id: null },
    { id: 'm2', order_id: ORDER_ID, from_client: false, body: 'Noted. The design is ready, please approve the bridge shape.', created_at: day(2, 14, 3), author_id: 'preview-user', needs_review: true },
    { id: 'm3', order_id: ORDER_ID, from_client: true, body: 'Approved, thank you!', created_at: day(2, 15, 40), author_id: null, review_of: 'm2', review_state: 'approved' },
    { id: 'm4', order_id: ORDER_ID, from_client: false, body: 'Sent today with the courier.', created_at: day(5, 11, 0), author_id: 'preview-user' },
    { id: 'm5', order_id: ORDER_ID, from_client: true, body: '✓', created_at: day(6, 9, 20), author_id: null, delivery_state: 'received' },
    { id: 'm6', order_id: ORDER_ID, from_client: true, body: 'Fits well, the patient is happy.', created_at: day(6, 16, 5), author_id: null, fit_state: 'fitted' },
  ],
  client_order_file: [],
  job_stage: [],
  job_share: [],
  payments: [],
  invoices: [],
  patients: [],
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

const RPC: Record<string, unknown> = {
  job_thread: [
    { id: 't1', job_id: PREVIEW_JOB_ID, author_id: 'u-mari', author_name: 'Mari-Liis', mine: false, body: 'Design done; bridge 12–21 ready for milling.', created_at: day(2, 12, 0), kind: 'comment', job_stage_id: null, is_question: false, mentions: [] },
    { id: 't2', job_id: PREVIEW_JOB_ID, author_id: 'preview-user', author_name: 'Kevin', mine: true, body: 'Thanks, milling tonight.', created_at: day(2, 12, 20), kind: 'comment', job_stage_id: null, is_question: false, mentions: [] },
  ],
  job_files: [],
}

function rowsFor(table: string, params: URLSearchParams): Record<string, unknown>[] {
  let rows = ROWS[table] ?? []
  for (const [col, v] of params) {
    if (['select', 'order', 'limit', 'offset', 'or', 'and'].includes(col)) continue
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
