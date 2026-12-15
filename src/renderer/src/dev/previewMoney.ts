/**
 * DEV ONLY: the Invoices page's made-up invoices (?page=invoices, the 2026
 * look 07). Sent, paid, two late and two drafts, to clients made up for the
 * preview; names in plain letters (noEstonianStrings).
 */
const inv = (
  id: string, number: string, to: string, kind: 'customer' | 'patient', issue: string, due: string | null,
  gross: number, status: 'mustand' | 'saadetud' | 'makstud', paidOn: string | null = null,
) => ({
  id, clinic_id: 'preview-clinic', number, patient_id: null, patsient: to, customer_id: kind === 'customer' ? `cust-${id}` : null, bill_to_kind: kind,
  period_start: null, period_end: null, status, issue_date: issue, due_date: due,
  vat_rate: 0, net_total: gross, vat_total: 0, gross_total: gross, note: null, payment_plan_id: null, instalment_no: null,
  sent_at: status === 'mustand' ? null : `${issue}T10:00:00Z`, send_error: null, created_by: null, created_at: `${issue}T09:00:00Z`, updated_at: `${issue}T09:00:00Z`,
  lines: [{ id: `${id}-l1`, invoice_id: id, job_id: null, revision_id: null, description: 'Dental work', unit_price: gross, qty: 1, sort_order: 0 }],
  payments: paidOn ? [{ id: `${id}-p1`, clinic_id: 'preview-clinic', invoice_id: id, job_id: null, amount: gross, method: 'ulekanne', paid_at: paidOn, reference: null, note: null, recorded_by: null, created_at: `${paidOn}T12:00:00Z` }] : [],
})

export const PREVIEW_INVOICES = [
  inv('i418', 'DEN-INV-0418', 'Klinika Liepa', 'customer', '2026-12-01', '2026-12-31', 2480, 'saadetud'),
  inv('i417', 'DEN-INV-0417', 'Dr. Ozola', 'customer', '2026-12-01', '2026-12-31', 3920, 'saadetud'),
  inv('i416', 'DEN-INV-0416', 'Studija Dzintars', 'customer', '2026-11-28', '2026-12-12', 640, 'saadetud'),
  inv('i415', 'DEN-INV-0415', 'Jurmala Dental', 'customer', '2026-12-01', '2026-12-15', 1860, 'makstud', '2026-12-09'),
  inv('i414', 'DEN-INV-0414', 'Dentes Nord', 'customer', '2026-11-26', '2026-12-10', 510, 'saadetud'),
  inv('i413', 'DEN-INV-0413', 'Klinika Liepa', 'customer', '2026-11-01', '2026-11-15', 2140, 'makstud', '2026-11-14'),
  inv('i412', 'DEN-INV-0412', 'Ortho Daugava', 'customer', '2026-11-24', '2026-12-08', 1240, 'makstud', '2026-12-05'),
  inv('id1', 'draft:id1', 'Dr. Ozola', 'customer', '2026-12-10', null, 180, 'mustand'),
  inv('id2', 'draft:id2', 'Mari Tamm', 'patient', '2026-12-11', null, 960, 'mustand'),
]

/** Payroll's made-up pay rules (?page=payroll, 08): per tooth, a design rate, a monthly salary; one person without rules. */
const rate = (id: string, profile: string, kind: string, applies: string, amount: number) => ({
  id, clinic_id: 'preview-clinic', profile_id: profile, kind, applies_to: applies, amount, work_type: null, priority: 0, additive: false, label: null,
  option_key: null, pay_revisions: false, auto_hours: false, hours_per_day: null, work_days: '12345', active_from: '2026-01-01', active_to: null, note: null,
  created_at: '2026-01-01T09:00:00Z', updated_at: '2026-01-01T09:00:00Z',
})
export const PREVIEW_RATES = [
  rate('r1', 'p3', 'hammas', 'too', 35),
  rate('r2', 'p1', 'hammas', 'disain', 25),
  rate('r3', 'p2', 'hammas', 'too', 30),
  rate('r4', 'p4', 'kuu', 'too', 1000),
]

/**
 * Pay rates' made-up step rates (?page=payroll, 2.6.1): a clinic table with a
 * few paid work types, and individual rates for two people. With the rules
 * above, Mari-Liis's design rule and Tehnik's per-tooth rule need review.
 */
const stepRate = (id: string, stage_key: string, work_type: string | null, profile_id: string | null, unit: string, amount: number) =>
  ({ id, stage_key, work_type, profile_id, unit, amount })
export const PREVIEW_STEP_RATES = [
  stepRate('s1', 'disain', null, null, 'tooth', 8),
  stepRate('s2', 'disain', 'Kroon', null, 'tooth', 10),
  stepRate('s3', 'print', 'Kroon', null, 'tooth', 4),
  stepRate('s4', 'disain', 'Implantkroon', null, 'job', 12),
  stepRate('s5', 'poleeri', 'Sild', null, 'tooth', 6),
  stepRate('s6', 'varvi', null, null, 'tooth', 3),
  stepRate('s7', 'disain', null, 'p5', 'tooth', 10),
  stepRate('s8', 'print', null, 'p5', 'job', 5),
  stepRate('s9', 'poleeri', 'Kroon', 'p6', 'tooth', 9),
]

/** Stock's made-up lots (?page=stock, 09): implants, abutments, bone and membranes; one consignment lot due soon, one expiring. */
const lot = (id: string, category: string, manufacturer: string, system: string | null, size: string | null, product: string | null,
  lotNo: string, expiry: string, qty: number, consignment: string | null = null) => ({
  id, owner_org: 'preview-clinic', owner_supplier: consignment ? manufacturer : null, category, manufacturer, system, size, product,
  product_key: `${manufacturer}|${system}|${size}|${product}`, lot: lotNo, expiry_date: expiry, consignment_due: consignment, archived_at: null,
  created_at: '2026-09-01T09:00:00Z', qty,
})
export const PREVIEW_STOCK = [
  lot('k1', 'implant', 'Straumann', 'BLT', '4.1x10', 'RC', 'LT-2311A', '2028-03-01', 4),
  lot('k2', 'implant', 'Straumann', 'BLT', '4.1x12', 'RC', 'LT-2311B', '2028-03-01', 11),
  lot('k3', 'implant', 'Nobel', 'Active', '4.3x11.5', 'NP', 'NA-0921', '2027-06-01', 6, '2027-01-10'),
  lot('k4', 'abutment', 'Straumann', 'Variobase', 'RC', null, 'VB-44', '2029-01-01', 3),
  lot('k5', 'abutment', 'Medentika', 'Ti-base', 'GH 1.0', null, 'TB-102', '2028-11-01', 14),
  lot('k6', 'bone', 'Geistlich', 'Bio-Oss', '0.5 g', null, 'BO-7781', '2027-01-02', 5),
  lot('k7', 'membrane', 'Geistlich', 'Bio-Gide', '25x25', null, 'BG-5520', '2027-09-01', 7),
  lot('k8', 'other', 'Elos', 'Scan body', null, null, 'EA-310', '2029-06-01', 22),
]
export const PREVIEW_PRODUCTS = PREVIEW_STOCK.map(r => ({
  product_key: r.product_key, category: r.category, manufacturer: r.manufacturer, system: r.system, size: r.size, product: r.product,
  qty: r.qty, lots: 1, min_qty: r.id === 'k1' ? 6 : r.id === 'k4' ? 4 : 2,
}))
