/**
 * "Export for the patient" holds ONLY that patient's records (privacy bug,
 * test copy 2026-12-01: about 135 jobs of other patients, FUL-26-0001…0137,
 * in one patient's PDF, because the export was handed the clinic's whole job
 * list). These fail if any other patient's job, visit, file, invoice or
 * payment can reach the copy, by id, by name or by reference.
 */
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { Job } from '../../types/job'
import type { Patient } from '../../types/patient'
import type { Visit } from '../../types/visit'
import type { InvoiceFull, Payment } from '../../types/invoice'
import { NO_PLANS, exportDocument, ownRecords, shadeCell, type ExportPlans, type ExportRecords } from './patientExportData'

const ME = 'p-anna'
const patient = {
  id: ME, nimi: 'Anna Aavik', synniaeg: '1984-04-12', telefon: '+372 5555 0001', email: 'anna@example.com', arst: 'Dr. Kask', kliinik: null,
  turundusnousolek: 'jah', nousoleku_aeg: '2026-10-14T10:00:00Z', markmed: 'Prefers morning visits', markused: [{ id: 'n', ts: '2026-11-12T10:00:00Z', autor: 'NOTE-AUTHOR', tekst: 'Called about the crown, all fine' }],
  created_at: '', updated_at: '',
} as Patient

const job = (id: string, patient_id: string | null, code: string, extra: Partial<Job> = {}): Job => ({
  id, patient_id, patsient: patient_id === ME ? 'Anna Aavik' : 'Someone Else', job_code: code, kuupaev: '2026-11-01', created_at: '2026-11-01', status: 'valmis',
  delivery_status: 'yle_antud', fitted_at: null, too: 'Kroon', hambad: '21', materjal: 'Zirconia', varv: 'A2', kondivarv: null, hind: 300, disain_hind: 40,
  extras: [], extra_costs: [{ nimi: 'LAB-COST-SCREW', summa: 55 }], kulu_yle: { tehnik: 999 }, assigned_to: 'worker-1', designed_by: 'worker-2',
  markused: [{ id: 'm', ts: '', autor: 'Tech', tekst: 'INTERNAL STEP NOTE' }], revisions: [], work_items: [{ id: 'i', too: 'Kroon', hambad: '21', materjal: 'Zirconia' }],
  ...extra,
}) as unknown as Job

// Anna's two jobs, and 135 of other patients (one of them with her name but not linked, one linked to nobody).
const mine = [job('j1', ME, 'FUL-26-0136', { kuupaev: '2026-11-01' }), job('j2', ME, 'FUL-26-0137', { kuupaev: '2026-11-20', status: 'disain', delivery_status: 'labor' })]
const others = Array.from({ length: 135 }, (_, i) => job(`o${i}`, `p-other-${i % 7}`, `FUL-26-${String(i + 1).padStart(4, '0')}`))
others.push(job('same-name', null, 'FUL-26-9001', { patsient: 'Anna Aavik' }), job('nobody', null, 'FUL-26-9002'))

const visit = (id: string, patient_id: string | null, note: string): Visit =>
  ({ id, patient_id, patsient: '', arst: 'Dr. Kask', tyyp: 'Check-up', algus: '2026-11-12T10:00:00Z', kestus_min: 30, markus: note, staatus: 'toimunud', created_at: '', updated_at: '' })
const invoice = (id: string, patient_id: string | null, number: string, payments: Payment[] = []): InvoiceFull =>
  ({ id, patient_id, number, patsient: 'Anna Aavik', status: 'saadetud', issue_date: '2026-11-21', gross_total: 340, lines: [], payments } as unknown as InvoiceFull)
const payment = (id: string, job_id: string | null, invoice_id: string | null, amount: number): Payment =>
  ({ id, job_id, invoice_id, amount, method: 'kaart', paid_at: '2026-11-22', clinic_id: 'c', reference: null, note: 'INTERNAL payment note', recorded_by: null, created_at: '' })

const raw: ExportRecords = {
  jobs: [...others.slice(0, 70), ...mine, ...others.slice(70)],
  visits: [visit('v1', ME, 'Mine: crown loose'), visit('v2', 'p-other-1', 'OTHER-VISIT-NOTE'), visit('v3', null, 'UNLINKED-VISIT-NOTE')],
  invoices: [invoice('inv1', ME, 'A-0001', [payment('pay1', null, 'inv1', 100)]), invoice('inv2', 'p-other-2', 'B-OTHER'), invoice('inv3', null, 'C-NAME-ONLY')],
  payments: [payment('pay2', 'j2', null, 50), payment('pay3', 'o5', null, 777.77), payment('pay1', null, 'inv1', 100)],
  files: [{ file_id: 'f1', job_id: 'j1', file_name: 'mine_xray.jpg' }, { file_id: 'f2', job_id: 'o3', file_name: 'OTHER-FILE.stl' }],
  shares: [{ job_id: 'j2', partner_name: 'Dentiks Lab' }, { job_id: 'o4', partner_name: 'OTHER-PARTNER' }],
  plans: NO_PLANS,
  // sql/179: the notes come from patient_health, never from the patient row.
  health: { patient_id: ME, ravikaart: 'Sensitive on 14', allergiad: 'Latex', eelistused: null, varvi_eelistus: null, lougad: null, lougaliiges: null,
    checked_at: '2026-11-30T09:00:00Z', checked_by: 'CHECKER-ID' },
}
const opts = { lang: 'en' as const, clinicName: 'Wivo Clinic', money: true, stageLabel: (k: string) => (k === 'disain' ? 'Design' : k), now: new Date('2026-12-01') }

describe('only the patient\'s own records', () => {
  it('ownRecords keeps her two jobs, her visit, her invoice, her payments and files; nothing of anyone else, by name or unlinked', () => {
    const r = ownRecords(ME, raw)
    expect(r.jobs.map(j => j.id).sort()).toEqual(['j1', 'j2'])
    expect(r.visits.map(v => v.id)).toEqual(['v1'])
    expect(r.invoices.map(i => i.id)).toEqual(['inv1'])
    expect(r.payments.map(p => p.id)).toEqual(['pay2'])
    expect(r.files.map(f => f.file_id)).toEqual(['f1'])
    expect(r.shares.map(s => s.job_id)).toEqual(['j2'])
    expect(ownRecords('', raw).jobs).toEqual([])
  })

  it('the document names none of the other 137 jobs, visits, invoices, payments, files or partners', () => {
    const html = exportDocument(patient, raw, opts)
    for (const j of others) expect(html, j.job_code ?? '').not.toContain(j.job_code!)
    for (const s of ['OTHER-VISIT-NOTE', 'UNLINKED-VISIT-NOTE', 'B-OTHER', 'C-NAME-ONLY', '777.77', 'OTHER-FILE.stl', 'OTHER-PARTNER', 'Someone Else']) expect(html).not.toContain(s)
    expect(html).toContain('FUL-26-0136')
    expect(html).toContain('FUL-26-0137')
    // Her two jobs, each with both references on one line.
    const jobsTable = html.slice(html.indexOf('<tbody>'), html.indexOf('</tbody>'))
    expect(jobsTable.match(/<tr>/g)).toHaveLength(2)
    expect(jobsTable).toContain('<td class="nw">AA-2026-02 · FUL-26-0137</td>')
    expect(jobsTable).toContain('<td class="nw">AA-2026-01 · FUL-26-0136</td>')
  })

  it('even when the caller passes the clinic\'s whole list, as the patient card did', () => {
    const src = readFileSync(join(__dirname, 'PatientExport.tsx'), 'utf8')
    expect(src).toContain('export function PatientExport({ patient }: { patient: Patient })')
    expect(src).toContain("supabase.from('jobs').select('*').eq('patient_id', patientId)")
    expect(src).toContain("supabase.from('visits').select('*').eq('patient_id', patientId)")
    expect(src).toContain("payments(*)').eq('patient_id', patientId)")
    expect(src).toContain('ownRecords(patient.id, {')
    // Never matched by name: no jobsForPatient, no patsient comparison.
    expect(src).not.toMatch(/jobsForPatient|patsient|toLowerCase/)
    const profile = readFileSync(join(__dirname, 'PatientProfile.tsx'), 'utf8')
    expect(profile).toContain('<PatientExport patient={patient} />')
    expect(profile).not.toMatch(/<PatientExport[^>]*jobs=/)
  })
})

describe('what the copy holds', () => {
  const html = exportDocument(patient, raw, opts)

  it('personal data, consents, health notes, visits, invoices and payments, files', () => {
    for (const s of ['Anna Aavik', '12.04.1984', '+372 5555 0001', 'anna@example.com', 'Dr. Kask', 'Sensitive on 14', 'Latex',
      'Mine: crown loose', 'A-0001', 'mine_xray.jpg', 'Dentiks Lab', 'Wivo Clinic', 'Design', 'Handed over', '340.00 €', '50.00 €', '100.00 €']) expect(html, s).toContain(s)
    expect(html).toContain('14.10.2026')
  })

  it('never pay, costs, internal notes or who did the work inside the clinic', () => {
    for (const s of ['LAB-COST-SCREW', '55.00', '999', 'worker-1', 'worker-2', 'INTERNAL']) expect(html, s).not.toContain(s)
  })

  // Kevin's decision 5, 2026-12-01: the patient's own general notes are theirs too (a job's notes stay out).
  it("the patient's general notes: the free text and the dated notes, with their date, not who wrote them", () => {
    expect(html).toContain('Prefers morning visits')
    expect(html).toContain('Called about the crown, all fine')
    expect(html).toContain('12.11.2026')
    expect(html).not.toContain('NOTE-AUTHOR')
    expect(html).not.toContain('INTERNAL STEP NOTE')
  })

  it('the health notes from patient_health, when they were checked, never who checked; without patients.health left out, and it says so', () => {
    expect(html).toContain('Last checked on 30.11.2026')
    expect(html).not.toContain('CHECKER-ID')
    const without = exportDocument(patient, raw, { ...opts, health: false })
    for (const s of ['Sensitive on 14', 'Latex', 'Last checked']) expect(without, s).not.toContain(s)
    expect(without).toContain('Health notes are left out')
    // Another patient's notes never reach the copy, and the old columns on the row are never read.
    const theirs = exportDocument({ ...patient, allergiad: 'OLD-COLUMN' } as Patient, { ...raw, health: { ...raw.health!, patient_id: 'p-other-1', allergiad: 'OTHER-ALLERGY' } }, opts)
    for (const s of ['OTHER-ALLERGY', 'OLD-COLUMN']) expect(theirs, s).not.toContain(s)
    expect(ownRecords(ME, { ...raw, health: { ...raw.health!, patient_id: 'p-other-1' } }).health).toBeNull()
    const src = readFileSync(join(__dirname, 'PatientExport.tsx'), 'utf8')
    // By the patient's id, through lib/patientHealth (with sql/181's two notes where they exist).
    expect(src).toContain('await readHealthRow(patientId)')
    const lib = readFileSync(join(__dirname, '..', '..', 'lib', 'patientHealth.ts'), 'utf8')
    expect(lib).toMatch(/from\('patient_health'\)\.select\(`\$\{HEALTH_COLUMNS\}, \$\{HEALTH_EXTRA_COLUMNS\}`\)\.eq\('patient_id', patientId\)/)
    expect(lib).toMatch(/from\('patient_health'\)\.select\(HEALTH_COLUMNS\)\.eq\('patient_id', patientId\)/)
    expect(src).toContain('health: health.allowed')
  })

  it('anticoagulants and smoker (sql/181) with the health notes, and left out with them', () => {
    const withExtras: ExportRecords = { ...raw, health: { ...raw.health!, anticoagulants: 'yes', anticoagulants_note: 'Warfarin 5 mg', smoker: 'former' } }
    const doc = exportDocument(patient, withExtras, opts)
    expect(doc).toContain('Anticoagulants')
    expect(doc).toContain('Yes · Warfarin 5 mg')
    expect(doc).toContain('Former smoker')
    const without = exportDocument(patient, withExtras, { ...opts, health: false })
    for (const s of ['Warfarin', 'Former smoker']) expect(without, s).not.toContain(s)
  })

  it('sex, language and the preferred doctor (sql/181) in the details; none of the three on a database without them', () => {
    const doc = exportDocument({ ...patient, sex: 'female', language: 'lv', preferred_doctor_id: 'doc-1' }, raw, { ...opts, preferredDoctorName: 'Dr. Meeme Luks' })
    expect(doc).toContain('<th>Sex</th><td>Female</td>')
    expect(doc).toContain('<th>Language</th><td>Latvian</td>')
    expect(doc).toContain('<th>Preferred doctor</th><td>Dr. Meeme Luks</td>')
    expect(doc).not.toContain('doc-1')
    const before = exportDocument(patient, raw, opts)
    for (const s of ['<th>Sex</th>', '<th>Language</th>', '<th>Preferred doctor</th>']) expect(before, s).not.toContain(s)
  })

  it('each visit\'s teeth (sql/182)', () => {
    const doc = exportDocument(patient, { ...raw, visits: [{ ...raw.visits[0], teeth: [21, 22, 11] }] }, opts)
    expect(doc).toContain('<td>11–22</td>')
  })

  it('the consent history (sql/180): hers only, newest first, the day, which, given or withdrawn, how, recorded; never who recorded it', () => {
    const c = (id: string, patient_id: string, kind: 'data_processing' | 'sms_reminders' | 'recording', state: 'given' | 'withdrawn', signed_on: string) =>
      ({ id, patient_id, kind, state, signed_on, method: 'paper' as const, recorded_at: `${signed_on}T12:00:00Z`, recorded_by: 'RECORDER-ID', recorded_by_name: 'RECORDER-NAME' })
    const consents = [c('c1', ME, 'data_processing', 'given', '2026-10-01'), c('c2', ME, 'sms_reminders', 'withdrawn', '2026-11-15'),
      c('c3', 'p-other-1', 'recording', 'given', '2026-11-20')]
    const r = ownRecords(ME, { ...raw, consents })
    expect(r.consents!.map(x => x.id)).toEqual(['c2', 'c1'])
    expect(r.consents!.every(x => x.recorded_by === null && x.recorded_by_name === null)).toBe(true)
    const doc = exportDocument(patient, { ...raw, consents }, opts)
    expect(doc).toContain('Consent history')
    expect(doc).toContain('SMS reminders')
    expect(doc).toContain('Withdrawn')
    expect(doc).toContain('Data processing')
    expect(doc).toContain('On paper')
    for (const s of ['RECORDER-ID', 'RECORDER-NAME', 'Recording consultations']) expect(doc, s).not.toContain(s)
    expect(doc.indexOf('15.11.2026')).toBeLessThan(doc.indexOf('01.10.2026'))
    const src = readFileSync(join(__dirname, 'PatientExport.tsx'), 'utf8')
    expect(src).toContain(`from('patient_consents').select(CONSENT_COLUMNS).eq('patient_id', patientId)`)
  })

  it('without payments.read: no prices, invoices or payments, and it says so', () => {
    const plain = exportDocument(patient, raw, { ...opts, money: false })
    for (const s of ['340.00', 'A-0001', '100.00', '€']) expect(plain, s).not.toContain(s)
    expect(plain).toContain('Prices, invoices and payments are left out')
  })

  it('one shade column, each shade labelled when there are two', () => {
    expect(shadeCell('en', mine[0])).toBe('A2')
    expect(shadeCell('en', { ...mine[0], kondivarv: 'ND3' })).toBe('A2 (tooth) · ND3 (stump)')
    expect(shadeCell('en', { ...mine[0], varv: null, work_items: [], kondivarv: 'ND3' })).toBe('ND3 (stump)')
  })
})

/**
 * Treatment plans in the copy (docs/PLAN-TREATMENT-PLAN.md 10): her plans,
 * drafts marked, each option's lines and total, the chosen one, the visits
 * and the schedule when there are any, every snapshot's date and hash.
 * Never who makes the work, a lab price or a lab note, and never another
 * patient's plan.
 */
describe('treatment plans in the copy', () => {
  const PARTNER_ORG = 'org-PARTNER-ID'
  const item = (id: string, plan_id: string, option_id: string, more: Record<string, unknown> = {}) => ({
    id, plan_id, option_id, service_id: 'emax', names: { nimi: 'e.max crown', en: 'Crown' }, teeth: [21, 22], arch: null,
    material_key: 'emax', material_names: { nimi: 'e.max layered', en: 'pressed ceramic' }, shade: 'A2', shade_later: false,
    unit_price: 420, qty: 2, price_override: null, sort: 0,
    // What the copy must never hold, passed in anyway (a caller that selected *).
    made_by: 'partner', partner_org: PARTNER_ORG, lab_note: 'LAB-NOTE-CONTACT-LIGHT', lab_days: 5, extra_days: 4,
    case_item: { restoration: 'crown', materjal: 'PARTNER-CASE' }, ...more,
  })
  const plans = {
    plans: [
      { id: 'pl1', patient_id: ME, version: 2, status: 'presented', title: 'Lower left and front', doctor_name: 'Dr. Kask', prices_valid_until: '2027-01-10',
        chosen_option_id: 'opA', deposit: 500, accepted_at: null, note: 'Bring the X-ray', created_at: '2026-12-10T10:00:00Z' },
      { id: 'pl0', patient_id: ME, version: 1, status: 'draft', title: 'First idea', doctor_name: 'Dr. Kask', prices_valid_until: null,
        chosen_option_id: null, deposit: null, accepted_at: null, note: null, created_at: '2026-12-01T10:00:00Z' },
      { id: 'plX', patient_id: 'p-other-1', version: 1, status: 'accepted', title: 'OTHER-PATIENT-PLAN', doctor_name: 'Dr. Other', prices_valid_until: null,
        chosen_option_id: null, deposit: null, accepted_at: null, note: 'OTHER-NOTE', created_at: '2026-12-02T10:00:00Z' },
    ],
    options: [
      { id: 'opA', plan_id: 'pl1', label: 'A', title: 'Bridge', subtitle: 'Fewer visits', doctor_recommends: true, discount_pct: 5, discount_amount: null, sort: 0 },
      { id: 'opB', plan_id: 'pl1', label: 'B', title: null, subtitle: null, doctor_recommends: false, discount_pct: null, discount_amount: null, sort: 1 },
      { id: 'op0', plan_id: 'pl0', label: 'A', title: null, subtitle: null, doctor_recommends: false, discount_pct: null, discount_amount: null, sort: 0 },
      { id: 'opX', plan_id: 'plX', label: 'A', title: 'OTHER-OPTION', subtitle: null, doctor_recommends: false, discount_pct: null, discount_amount: null, sort: 0 },
    ],
    items: [
      item('i1', 'pl1', 'opA'),
      item('i2', 'pl1', 'opB', { service_id: 'ext', names: { nimi: 'Extraction' }, teeth: [47], material_key: null, material_names: null, unit_price: 90, qty: 1, price_override: 75 }),
      item('i0', 'pl0', 'op0', { names: { nimi: 'Draft crown' }, unit_price: 300, qty: 1 }),
      item('iX', 'plX', 'opX', { names: { nimi: 'OTHER-ITEM' } }),
      // An item claiming her plan but sitting in another patient's option: dropped.
      item('iY', 'pl1', 'opX', { names: { nimi: 'CROSSED-ITEM' } }),
    ],
    visits: [{ id: 'v1', plan_id: 'pl1', seq: 1, kind: 'surgery', day: '2026-12-15', start: '2026-12-15T09:00:00Z', chair_min: 90 },
      { id: 'vX', plan_id: 'plX', seq: 1, kind: 'OTHER-VISIT-KIND', day: '2026-12-16', start: null, chair_min: 30 }],
    payments: [{ id: 'pp1', plan_id: 'pl1', seq: 1, kind: 'deposit', due: '2026-12-10', amount: 500 },
      { id: 'ppX', plan_id: 'plX', seq: 1, kind: 'deposit', due: '2026-12-10', amount: 4321.09 }],
    snapshots: [{ id: 's1', plan_id: 'pl1', kind: 'presented', sha256: 'a'.repeat(64), created_at: '2026-12-10T10:05:00Z' },
      { id: 'sX', plan_id: 'plX', kind: 'accepted', sha256: 'f'.repeat(64), created_at: '2026-12-02T10:05:00Z' }],
  } as unknown as ExportPlans
  const withPlans = { ...raw, plans }
  const html = exportDocument(patient, withPlans, opts)

  it('ownRecords keeps her two plans with their own rows only, and only the fields the copy may hold', () => {
    const r = ownRecords(ME, withPlans).plans
    expect(r.plans.map(p => p.id).sort()).toEqual(['pl0', 'pl1'])
    expect(r.options.map(o => o.id).sort()).toEqual(['op0', 'opA', 'opB'])
    expect(r.items.map(i => i.id).sort()).toEqual(['i0', 'i1', 'i2'])
    expect(r.visits.map(v => v.id)).toEqual(['v1'])
    expect(r.payments.map(v => v.id)).toEqual(['pp1'])
    expect(r.snapshots.map(v => v.id)).toEqual(['s1'])
    const text = JSON.stringify(r)
    for (const s of [PARTNER_ORG, 'LAB-NOTE', 'PARTNER-CASE', 'made_by', 'lab_days', 'extra_days', 'partner']) expect(text, s).not.toContain(s)
  })

  it('her plans: version, status (the draft marked), lines in the copy\'s language, totals, the chosen option, visits, schedule and the snapshot\'s hash', () => {
    for (const s of ['Lower left and front', 'version 2', 'Given to you', 'First idea', 'Draft', 'Dr. Kask', 'Bring the X-ray',
      'Crown 21, 22, pressed ceramic', 'Extraction 47', 'Bridge', 'Fewer visits', 'Chosen', 'The doctor recommended this option',
      '798.00 €', '−42.00 €', '75.00 €', '10.01.2027', '500.00 €', 'Payment schedule', 'Visits', `SHA-256 ${'a'.repeat(64)}`, '10.12.2026']) expect(html, s).toContain(s)
  })

  it('never who makes the work, a lab note, a changed-price marker, or another patient\'s plan', () => {
    for (const s of [PARTNER_ORG, 'LAB-NOTE', 'PARTNER-CASE', 'Partner', 'partner', 'In-house', 'Price changed', 'e.max layered',
      'OTHER-PATIENT-PLAN', 'OTHER-NOTE', 'OTHER-OPTION', 'OTHER-ITEM', 'CROSSED-ITEM', 'OTHER-VISIT-KIND', '4321.09', 'f'.repeat(64), 'Dr. Other']) {
      expect(html, s).not.toContain(s)
    }
  })

  it('no plans: "None."; without treatment_plans.read: left out, and it says so', () => {
    expect(exportDocument(patient, raw, opts)).toMatch(/Treatment plans<\/h2>\s*<p class="muted">None\.<\/p>/)
    const without = exportDocument(patient, withPlans, { ...opts, plans: false })
    expect(without).toContain('Treatment plans are left out')
    expect(without).not.toContain('Lower left and front')
  })

  it('the export reads the plans by the patient\'s id, and the items without who makes them or the lab\'s note', () => {
    const src = readFileSync(join(__dirname, 'PatientExport.tsx'), 'utf8')
    expect(src).toMatch(/from\('treatment_plans'\)\s*\.select\([^)]*\)\s*\.eq\('patient_id', patientId\)/)
    const cols = src.match(/PLAN_ITEM_EXPORT_COLUMNS = '([^']+)'/)![1]
    for (const c of ['partner_org', 'made_by', 'lab_note', 'lab_days', 'extra_days', 'case_item', 'lab_cost']) expect(cols, c).not.toContain(c)
    expect(src).toContain("can('treatment_plans.read')")
  })
})

describe('the patient\'s own files and the tooth history in the copy (step 6c, sql/183, 184)', () => {
  const pf = (id: string, patient_id: string, kind: 'opg' | 'xray' | 'consent', file_name: string, teeth: number[] = []) =>
    ({ id, patient_id, kind, teeth, taken_on: '2026-11-30', file_name, uploaded_at: '2026-12-01T09:00:00Z' })
  const th = (id: string, patient_id: string, fields: Record<string, unknown>) => ({
    id, patient_id, fdi: 21, happened_on: '2026-11-20', date_precision: 'day' as const, source: 'note' as const, state: null, material: null, body: '',
    amends: null, struck: false, created_at: '2026-11-20T10:00:00Z', created_by: 'WRITER-ID', created_by_name: 'WRITER-NAME', ...fields,
  })
  const withMore: ExportRecords = {
    ...raw,
    patientFiles: [pf('pf1', ME, 'opg', 'opg_2026-11-30_aaaa1111.jpg'), pf('pf2', ME, 'xray', 'xray_2026-11-30_bbbb2222.jpg', [21, 22]),
      pf('pf3', 'p-other-1', 'consent', 'OTHER-PATIENT-FILE.pdf')],
    toothHistory: [
      th('h1', ME, { happened_on: '2019-01-01', date_precision: 'year', source: 'imported', state: 'crown', material: 'metal-ceramic' }),
      th('h2', ME, { body: 'Sensitive to cold' }),
      th('h3', ME, { body: 'Sensitive to cold and heat', amends: 'h2', created_at: '2026-11-25T10:00:00Z' }),
      th('h4', ME, { fdi: 36, body: 'WRONG ENTRY', happened_on: '2020-02-02' }),
      th('h5', ME, { fdi: 36, amends: 'h4', struck: true, happened_on: '2020-02-02', created_at: '2026-11-26T10:00:00Z' }),
      th('h9', 'p-other-2', { body: 'OTHER-PATIENT-HISTORY' }),
    ],
  }

  it('ownRecords keeps only hers, by id; never who wrote an entry', () => {
    const r = ownRecords(ME, withMore)
    expect(r.patientFiles!.map(f => f.id)).toEqual(['pf1', 'pf2'])
    expect(r.toothHistory!.map(h => h.id)).toEqual(['h1', 'h2', 'h3', 'h4', 'h5'])
    expect(r.toothHistory!.every(h => h.created_by === null && h.created_by_name === null)).toBe(true)
    expect(ownRecords('', withMore).patientFiles).toEqual([])
  })

  it('the document lists her files (what, day, teeth) and every history entry: imported, corrected with the earlier version, struck', () => {
    const html = exportDocument(patient, withMore, opts)
    for (const s of ['patient/opg_2026-11-30_aaaa1111.jpg', 'patient/xray_2026-11-30_bbbb2222.jpg', 'OPG', 'X-ray', '21, 22',
      'Tooth history', 'From before Wivo', 'Crown · metal-ceramic', '>2019<', 'Sensitive to cold and heat', 'Corrected 25.11.2026',
      'Before the correction', 'Sensitive to cold', 'WRONG ENTRY', 'Marked as entered in error 26.11.2026', 'mine_xray.jpg']) expect(html, s).toContain(s)
    for (const s of ['OTHER-PATIENT-FILE', 'OTHER-PATIENT-HISTORY', 'WRITER-NAME', 'WRITER-ID']) expect(html, s).not.toContain(s)
  })

  it('none: "None." for the history; the files section as before', () => {
    const html = exportDocument(patient, raw, opts)
    expect(html).toMatch(/Tooth history<\/h2>\s*<p class="muted">None\.<\/p>/)
    expect(html).toContain('mine_xray.jpg')
  })

  it('the export reads both by the patient\'s id, and fetches each file of hers through file-link (an audit entry each)', () => {
    const src = readFileSync(join(__dirname, 'PatientExport.tsx'), 'utf8')
    expect(src).toMatch(/from\('patient_files'\)\.select\('id, patient_id, kind, teeth, taken_on, file_name, uploaded_at'\)\s*\.eq\('patient_id', patientId\)/)
    expect(src).toMatch(/from\('tooth_history'\)\.select\(TOOTH_HISTORY_COLUMNS\)\.eq\('patient_id', patientId\)/)
    expect(src).toContain('await fetch(await patientFileUrl(f.id))')
    expect(src).toContain('`files/patient/${f.file_name}`')
    expect(src).not.toMatch(/storage_path|storage\.from/)
    // The audit row of the export itself comes first (patient_export), before any file is fetched.
    expect(src.indexOf("supabase.rpc('patient_export'")).toBeLessThan(src.indexOf('fetchPatientFiles(patient.id)'))
  })
})
