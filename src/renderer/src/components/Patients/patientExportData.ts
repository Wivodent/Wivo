/**
 * "Export for the patient": the patient's access copy (GDPR Art. 15).
 *
 * Privacy bug (test copy, 2026-12-01): the PDF listed the clinic's WHOLE job
 * list, about 135 jobs of other patients, because the patient card handed the
 * export every job (`jobs={jobs}`) and the document printed whatever it was
 * given. Now:
 * - the export fetches its own records from the server, filtered by the
 *   patient's id (`patient_id = <id>`);
 * - `ownRecords` filters them again here, by id only, never by name or
 *   reference;
 * - the document is built only from what `ownRecords` returns.
 *
 * A job, visit or invoice that is not linked to the patient by id (an old row
 * that only carries the name) is left out. Another patient with the same name
 * must never be in someone's copy.
 *
 * In the copy: personal data (sex, language and the preferred doctor too,
 * sql/181), jobs (date, references, work, teeth, material,
 * shade, status, made by, price), visits with their notes and teeth (sql/182),
 * consents (marketing, and the whole consent history of sql/180: the day,
 * the consent, given or withdrawn, how, and when it was recorded; never who
 * recorded it, the clinic's), health
 * notes (from patient_health, for someone with patients.health, sql/179;
 * otherwise the copy says they are left out), the patient's general notes (the dated ones and the free text,
 * Kevin 2026-12-01), invoices and payments, files (the jobs' and, sql/183, the patient's own: an
 * OPG, an X-ray, a signed consent), the tooth history (sql/184: every entry, its day, tooth, what and
 * text, imported or not, corrected or struck, with its earlier versions; never who wrote it). Never: pay, costs (lab
 * cost, partner price, extra costs), a job's own notes or step threads (the
 * team's working notes), or who in the clinic did the work. A separate
 * internal note that stays out of the copy is planned
 * (docs/PLAN-PATIENT-CARD.md, "Later").
 */
import { format } from 'date-fns'
import { teethLabel, parseTeeth } from '@shared/case'
import { translate, type Lang, type MessageKey } from '@shared/i18n'
import type { Job, WorkItem } from '../../types/job'
import type { Patient, PatientHealth, PatientSex } from '../../types/patient'
import { ALL_HEALTH_FIELDS, CONSENT_KEY } from '../../types/patient'
import { byNewest, type ConsentKind, type ConsentMethod, type PatientConsent } from '../../lib/patientConsents'
import type { Visit, VisitStatus } from '../../types/visit'
import type { InvoiceFull, InvoiceStatus, Payment, PaymentMethod } from '../../types/invoice'
import { paidAmount, outstanding } from '../../types/invoice'
import { jobTotalValue } from '../../lib/jobPayments'
import { patientOptions, type PlanLang } from '@shared/plan'
import { historyDate, shownVersion, toothChains, type ToothHistoryRow, type ToothState } from '../../lib/toothHistory'
import type { PatientFileKind } from '../../lib/patientFiles'

export interface ExportFile { file_id: string; job_id: string; file_name: string }
/** A file of the patient, not of a job (sql/183): what it is, the teeth, the day; never where it is stored. */
export interface ExportPatientFile { id: string; patient_id: string; kind: PatientFileKind; teeth: number[]; taken_on: string | null; file_name: string; uploaded_at: string }
/** A job made by a partner lab (job_share): its name, never its price. */
export interface ExportShare { job_id: string; partner_name: string }

// ── Treatment plans (docs/PLAN-TREATMENT-PLAN.md 10) ─────────────────────────
// What the copy holds of a plan: the version, status, dates, the doctor, each
// option's lines and total, the chosen option, the visits and the payment
// schedule (release 3), and each snapshot's date and hash. Drafts are in it,
// marked. Never who makes the work (no partner, no "made by a partner lab"),
// no lab price, no lab note: the shapes below have no field for them, and
// `ownRecords` copies only these fields whatever the caller passed.

export interface ExportPlan {
  id: string
  patient_id: string
  version: number
  status: 'draft' | 'presented' | 'accepted' | 'replaced' | 'declined' | 'cancelled'
  title: string | null
  /** The plan's doctor, by name. */
  doctor_name: string | null
  prices_valid_until: string | null
  chosen_option_id: string | null
  deposit: number | string | null
  accepted_at: string | null
  note: string | null
  created_at: string
}
export interface ExportPlanOption {
  id: string; plan_id: string; label: string; title: string | null; subtitle: string | null
  doctor_recommends: boolean; discount_pct: number | string | null; discount_amount: number | string | null; sort: number
}
export interface ExportPlanItem {
  id: string; plan_id: string; option_id: string; service_id: string; names: Record<string, string> | null
  teeth: number[]; arch: 'upper' | 'lower' | 'both' | null; material_key: string | null; material_names: Record<string, string> | null
  shade: string | null; shade_later: boolean; unit_price: number | string; qty: number | string; price_override: number | string | null; sort: number
}
/** A visit of the chosen option (sql/177, release 3). */
export interface ExportPlanVisit { id: string; plan_id: string; seq: number; kind: string | null; day: string | null; start: string | null; chair_min: number | null }
/** A row of the payment schedule (sql/177, release 3). */
export interface ExportPlanPayment { id: string; plan_id: string; seq: number; kind: string; due: string | null; amount: number | string }
/** What the patient was given, and what was accepted: the date and the hash. */
export interface ExportPlanSnapshot { id: string; plan_id: string; kind: 'presented' | 'accepted'; sha256: string; created_at: string }

export interface ExportPlans {
  plans: ExportPlan[]
  options: ExportPlanOption[]
  items: ExportPlanItem[]
  visits: ExportPlanVisit[]
  payments: ExportPlanPayment[]
  snapshots: ExportPlanSnapshot[]
}
export const NO_PLANS: ExportPlans = { plans: [], options: [], items: [], visits: [], payments: [], snapshots: [] }

export interface ExportRecords {
  jobs: Job[]
  visits: Visit[]
  invoices: InvoiceFull[]
  /** Payments straight on a job (an invoice's own payments are in `invoices`). */
  payments: Payment[]
  files: ExportFile[]
  shares: ExportShare[]
  plans: ExportPlans
  /** The health notes (patient_health, sql/179): only for someone with patients.health. */
  health?: PatientHealth | null
  /** The consent history (sql/180); none on a database without it. */
  consents?: PatientConsent[]
  /** The patient's own files (sql/183); none on a database without them. */
  patientFiles?: ExportPatientFile[]
  /** The tooth history (sql/184), every row; none on a database without it. */
  toothHistory?: ToothHistoryRow[]
}

/** A plan's rows, only the patient's plans, and only the fields the copy may hold. */
function ownPlans(patientId: string, raw: ExportPlans | undefined): ExportPlans {
  const r = raw ?? NO_PLANS
  const plans = r.plans.filter(p => p.patient_id === patientId).map(p => ({
    id: p.id, patient_id: p.patient_id, version: p.version, status: p.status, title: p.title, doctor_name: p.doctor_name,
    prices_valid_until: p.prices_valid_until, chosen_option_id: p.chosen_option_id, deposit: p.deposit, accepted_at: p.accepted_at,
    note: p.note, created_at: p.created_at,
  }))
  const ids = new Set(plans.map(p => p.id))
  const options = r.options.filter(o => ids.has(o.plan_id)).map(o => ({
    id: o.id, plan_id: o.plan_id, label: o.label, title: o.title, subtitle: o.subtitle, doctor_recommends: o.doctor_recommends,
    discount_pct: o.discount_pct, discount_amount: o.discount_amount, sort: o.sort,
  }))
  const optionPlan = new Map(options.map(o => [o.id, o.plan_id]))
  return {
    plans,
    options,
    items: r.items.filter(i => ids.has(i.plan_id) && optionPlan.get(i.option_id) === i.plan_id).map(i => ({
      id: i.id, plan_id: i.plan_id, option_id: i.option_id, service_id: i.service_id, names: i.names, teeth: [...(i.teeth ?? [])], arch: i.arch,
      material_key: i.material_key, material_names: i.material_names, shade: i.shade, shade_later: i.shade_later,
      unit_price: i.unit_price, qty: i.qty, price_override: i.price_override, sort: i.sort,
    })),
    visits: r.visits.filter(v => ids.has(v.plan_id)).map(v => ({ id: v.id, plan_id: v.plan_id, seq: v.seq, kind: v.kind, day: v.day, start: v.start, chair_min: v.chair_min })),
    payments: r.payments.filter(x => ids.has(x.plan_id)).map(x => ({ id: x.id, plan_id: x.plan_id, seq: x.seq, kind: x.kind, due: x.due, amount: x.amount })),
    snapshots: r.snapshots.filter(x => ids.has(x.plan_id)).map(x => ({ id: x.id, plan_id: x.plan_id, kind: x.kind, sha256: x.sha256, created_at: x.created_at })),
  }
}

/** Only this patient's records, by id; everything else dropped, whatever the caller passed. */
export function ownRecords(patientId: string, raw: ExportRecords): ExportRecords {
  if (!patientId) return { jobs: [], visits: [], invoices: [], payments: [], files: [], shares: [], plans: NO_PLANS, health: null, consents: [], patientFiles: [], toothHistory: [] }
  const jobs = raw.jobs.filter(j => j.patient_id === patientId)
  const jobIds = new Set(jobs.map(j => j.id))
  const invoices = raw.invoices.filter(i => i.patient_id === patientId)
  const invoiceIds = new Set(invoices.map(i => i.id))
  return {
    jobs,
    visits: raw.visits.filter(v => v.patient_id === patientId),
    invoices: invoices.map(i => ({ ...i, payments: (i.payments ?? []).filter(p => p.invoice_id === i.id) })),
    // Only a job's own payments; one on an invoice is shown with that invoice.
    payments: raw.payments.filter(p => !!p.job_id && jobIds.has(p.job_id) && !(p.invoice_id && invoiceIds.has(p.invoice_id))),
    files: raw.files.filter(f => jobIds.has(f.job_id)),
    shares: raw.shares.filter(s => jobIds.has(s.job_id)),
    plans: ownPlans(patientId, raw.plans),
    // The notes (the six, anticoagulants and smoker) and when they were checked; never who checked (the clinic's).
    health: raw.health && raw.health.patient_id === patientId
      ? { ...Object.fromEntries(ALL_HEALTH_FIELDS.map(f => [f, raw.health![f] ?? null])) as Record<(typeof ALL_HEALTH_FIELDS)[number], string | null>,
          patient_id: patientId, checked_at: raw.health.checked_at ?? null, checked_by: null }
      : null,
    // The patient's consents, by id: the day, which, given or withdrawn, how, when recorded; never who recorded it.
    consents: (raw.consents ?? []).filter(c => c.patient_id === patientId).map(c => ({
      id: c.id, patient_id: c.patient_id, kind: c.kind, state: c.state, signed_on: c.signed_on, method: c.method,
      recorded_at: c.recorded_at, recorded_by: null, recorded_by_name: null,
    })).sort(byNewest),
    // The patient's own files, by id: what, which teeth, the day, the name it is saved as.
    patientFiles: (raw.patientFiles ?? []).filter(f => f.patient_id === patientId).map(f => ({
      id: f.id, patient_id: f.patient_id, kind: f.kind, teeth: [...(f.teeth ?? [])], taken_on: f.taken_on, file_name: f.file_name, uploaded_at: f.uploaded_at,
    })),
    // The tooth history, by id: every entry and correction; never who wrote it (the clinic's).
    toothHistory: (raw.toothHistory ?? []).filter(h => h.patient_id === patientId).map(h => ({
      id: h.id, patient_id: h.patient_id, fdi: h.fdi, happened_on: h.happened_on, date_precision: h.date_precision, source: h.source,
      state: h.state, material: h.material, body: h.body, amends: h.amends, struck: h.struck, created_at: h.created_at,
      created_by: null, created_by_name: null,
    })),
  }
}

/** "AA-2026-01": the patient's nth job in that year (as the patient card numbers them). */
export function exportRefs(patient: Pick<Patient, 'nimi'>, jobs: readonly Job[]): Map<string, string> {
  const parts = patient.nimi.trim().split(/\s+/).filter(Boolean)
  const ini = parts.length ? parts.slice(0, 2).map(w => w[0].toUpperCase()).join('') : '??'
  const byYear = new Map<string, Job[]>()
  for (const j of jobs) {
    const y = (j.kuupaev ?? '').slice(0, 4)
    if (y.length === 4) byYear.set(y, [...(byYear.get(y) ?? []), j])
  }
  const out = new Map<string, string>()
  for (const [y, list] of byYear) {
    list.sort((a, b) => a.kuupaev.localeCompare(b.kuupaev) || (a.created_at ?? '').localeCompare(b.created_at ?? '') || a.id.localeCompare(b.id))
    list.forEach((j, i) => out.set(j.id, `${ini}-${y}-${String(i + 1).padStart(2, '0')}`))
  }
  return out
}

const esc = (s: unknown): string =>
  String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)

const items = (j: Job): WorkItem[] =>
  Array.isArray(j.work_items) && j.work_items.length ? j.work_items : [{ id: 'job', too: j.too ?? '', hambad: j.hambad ?? '', materjal: j.materjal ?? undefined } as WorkItem]

const unique = (xs: (string | null | undefined)[]): string[] => [...new Set(xs.map(x => (x ?? '').trim()).filter(Boolean))]

/** One shade cell: the tooth shade(s), and the stump shade labelled when there is one. */
export function shadeCell(lang: Lang, j: Job): string {
  const tooth = unique([j.varv, ...items(j).map(i => (i as { shade?: { base?: string } }).shade?.base)])
  const stump = unique([j.kondivarv])
  if (!stump.length) return tooth.join(', ')
  if (!tooth.length) return translate(lang, 'patientExport.shadeStump', { shade: stump.join(', ') })
  return `${translate(lang, 'patientExport.shadeTooth', { shade: tooth.join(', ') })} · ${translate(lang, 'patientExport.shadeStump', { shade: stump.join(', ') })}`
}

const VISIT_KEY: Record<VisitStatus, MessageKey> = {
  planeeritud: 'visit.scheduled', saabunud: 'visit.arrived', toimunud: 'visit.completed', ei_tulnud: 'visit.noShow', tuhistatud: 'visit.cancelled',
}
const INVOICE_KEY: Record<InvoiceStatus, MessageKey> = { mustand: 'invoice.draft', saadetud: 'invoice.sent', makstud: 'invoice.paid', tuhistatud: 'invoice.cancelled' }
const METHOD_KEY: Record<PaymentMethod, MessageKey> = { ulekanne: 'invoice.bankTransfer', sularaha: 'invoice.cash', kaart: 'invoice.card', muu: 'invoice.other' }

export interface ExportOptions {
  lang: Lang
  clinicName: string
  /** Prices, invoices and payments: only for someone with payments.read. */
  money: boolean
  /** The step's name, as the clinic calls it. */
  stageLabel: (key: string) => string
  /** The treatment plans: only for someone with treatment_plans.read (else the copy says they are left out). */
  plans?: boolean
  /** The health notes: only for someone with patients.health (else the copy says they are left out). */
  health?: boolean
  /** The preferred doctor's name (sql/181), when the patient has one. */
  preferredDoctorName?: string | null
  now?: Date
}

const SEX_KEY: Record<PatientSex, MessageKey> = { female: 'patients.sexFemale', male: 'patients.sexMale', other: 'patients.sexOther' }
const LANGUAGE_KEY: Record<string, MessageKey> = {
  et: 'patients.langEt', lv: 'patients.langLv', lt: 'patients.langLt', ru: 'patients.langRu',
  en: 'patients.langEn', fi: 'patients.langFi', de: 'patients.langDe', uk: 'patients.langUk',
}
const CONSENT_KIND_KEY: Record<ConsentKind, MessageKey> = {
  data_processing: 'patients.consentDataProcessing', sms_reminders: 'patients.consentSms', recording: 'patients.consentRecording',
}
const CONSENT_METHOD_KEY: Record<ConsentMethod, MessageKey> = {
  paper: 'patients.consentMethodPaper', verbal: 'patients.consentMethodVerbal', electronic: 'patients.consentMethodElectronic',
}
const ANSWER_KEY: Record<string, MessageKey> = { yes: 'patients.answerYes', no: 'patients.answerNo', former: 'patients.smokerFormer' }
const FILE_KIND_KEY: Record<PatientFileKind, MessageKey> = {
  xray: 'patients.fileKindXray', opg: 'patients.fileKindOpg', photo: 'patients.fileKindPhoto', consent: 'patients.fileKindConsent', other: 'patients.fileKindOther',
}
const STATE_KEY: Record<ToothState, MessageKey> = {
  crown: 'patients.kindCrown', veneer: 'patients.kindVeneer', inlay: 'patients.kindInlay', implant: 'patients.kindImplant',
  bridge: 'patients.kindBridge', denture: 'patients.kindDenture', treated: 'patients.kindTreated', missing: 'patients.kindMissing',
  healthy: 'patients.stateHealthy',
}

/** The tooth history: each entry as it stands, newest first, its earlier versions under it. */
function historySection(rows: readonly ToothHistoryRow[], lang: Lang, tr: (k: MessageKey, p?: Record<string, unknown>) => string): string {
  const chains = toothChains(rows)
  if (!chains.length) return `<p class="muted">${tr('patientExport.none')}</p>`
  const what = (v: ToothHistoryRow) => [v.state ? translate(lang, STATE_KEY[v.state]) : null, v.material?.trim() || null].filter(Boolean).join(' · ')
  const stamp = (d: string) => esc(format(new Date(d), 'dd.MM.yyyy'))
  return `<table><thead><tr><th>${tr('patientExport.historyDate')}</th><th>${tr('patientExport.tooth')}</th><th>${tr('patientExport.historyWhat')}</th>`
    + `<th>${tr('patientExport.historyNote')}</th><th>${tr('patientExport.historyEntry')}</th></tr></thead><tbody>`
    + chains.map(c => {
      const v = shownVersion(c)
      const marks = [
        v.source === 'imported' ? tr('patientExport.historyImported') : tr('patientExport.historyWritten', { date: stamp(c.versions[0].created_at) }),
        c.struck ? tr('patientExport.historyStruck', { date: stamp(c.current.created_at) })
          : c.corrected ? tr('patientExport.historyCorrected', { date: stamp(c.current.created_at) }) : null,
      ].filter(Boolean).join('<br>')
      const earlier = c.versions.filter(x => x.id !== v.id && !x.struck)
      return `<tr><td class="nw">${esc(historyDate(v))}</td><td class="nw">${c.fdi}</td><td>${esc(what(v) || '—')}</td>`
        + `<td style="white-space:pre-wrap">${esc(v.body)}${earlier.length ? `<br><span class="muted">${tr('patientExport.historyEarlier')}: `
          + earlier.map(e => esc([historyDate(e), what(e), e.body.trim()].filter(Boolean).join(' · '))).join('; ') + '</span>' : ''}</td>`
        + `<td>${marks}</td></tr>`
    }).join('') + '</tbody></table>'
}

const PLAN_STATUS_KEY: Record<ExportPlan['status'], MessageKey> = {
  draft: 'patientExport.planDraft', presented: 'patientExport.planPresented', accepted: 'patientExport.planAccepted',
  replaced: 'patientExport.planReplaced', declined: 'patientExport.planDeclined', cancelled: 'patientExport.planCancelled',
}

/** The plans section: each plan with its options (lines and totals), visits, schedule and snapshots. */
function plansSection(r: ExportPlans, o: ExportOptions, tr: (k: MessageKey, p?: Record<string, unknown>) => string): string {
  const none = `<p class="muted">${tr('patientExport.none')}</p>`
  if (o.plans === false) return `<p class="muted">${tr('patientExport.plansLeftOut')}</p>`
  if (!r.plans.length) return none
  const lang: PlanLang = o.lang
  const date = (d: string | null | undefined, f = 'dd.MM.yyyy') => (d ? esc(format(new Date(d), f)) : '—')
  const money = (n: number) => `${n.toFixed(2)} €`
  const num = (v: number | string | null | undefined): number | null => (v === null || v === undefined || v === '' ? null : Number(v))
  const plans = [...r.plans].sort((a, b) => b.created_at.localeCompare(a.created_at) || b.version - a.version)
  return plans.map(p => {
    const options = r.options.filter(x => x.plan_id === p.id).sort((a, b) => a.sort - b.sort || a.label.localeCompare(b.label))
      .map(x => ({
        id: x.id, label: x.label, title: x.title, subtitle: x.subtitle, doctor_recommends: x.doctor_recommends,
        discount_pct: num(x.discount_pct), discount_amount: num(x.discount_amount),
        items: r.items.filter(i => i.option_id === x.id).sort((a, b) => a.sort - b.sort).map(i => ({
          id: i.id, service_id: i.service_id, names: i.names ?? {}, teeth: i.teeth, arch: i.arch, material_key: i.material_key,
          material_names: i.material_names, lab_days: 0, extra_days: 0, unit_price: num(i.unit_price) ?? 0, qty: num(i.qty) ?? 0,
          price_override: num(i.price_override),
        })),
      }))
    // The lines in the copy's language from the words copied onto each item; no instalment offer, no recommendation text.
    const views = patientOptions(options, { lang, services: [], settings: { planInstalments: null, planPayAllDiscountPct: 0 }, deposit: 0, doctorName: null })
    const visits = r.visits.filter(v => v.plan_id === p.id).sort((a, b) => a.seq - b.seq)
    const payments = r.payments.filter(v => v.plan_id === p.id).sort((a, b) => a.seq - b.seq)
    const snaps = r.snapshots.filter(v => v.plan_id === p.id).sort((a, b) => a.created_at.localeCompare(b.created_at))
    const head = [p.title?.trim() ? esc(p.title.trim()) : tr('patientExport.treatmentPlan'), tr('patientExport.planVersion', { n: p.version }), tr(PLAN_STATUS_KEY[p.status] ?? 'patientExport.planDraft')]
    const deposit = num(p.deposit)
    return `<h3>${head.join(' · ')}</h3>
    <table>
      <tr><th>${tr('patientExport.planMade')}</th><td>${date(p.created_at)}</td></tr>
      <tr><th>${tr('patientExport.visitDoctor')}</th><td>${esc(p.doctor_name ?? '—')}</td></tr>
      ${p.prices_valid_until ? `<tr><th>${tr('patientExport.planValidUntil')}</th><td>${date(p.prices_valid_until)}</td></tr>` : ''}
      ${p.accepted_at ? `<tr><th>${tr('patientExport.planAcceptedOn')}</th><td>${date(p.accepted_at)}</td></tr>` : ''}
      ${deposit !== null && deposit > 0 ? `<tr><th>${tr('patientExport.planDeposit')}</th><td>${money(deposit)}</td></tr>` : ''}
      ${p.note?.trim() ? `<tr><th>${tr('patientExport.planNote')}</th><td style="white-space:pre-wrap">${esc(p.note)}</td></tr>` : ''}
    </table>
    ${views.length ? `<table><thead><tr><th>${tr('patientExport.planOption')}</th><th>${tr('patientExport.work')}</th><th class="num">${tr('patientExport.total')}</th></tr></thead><tbody>`
      + views.map(v => `<tr><td>${esc(v.heading)}${v.subtitle ? `<br><span class="muted">${esc(v.subtitle)}</span>` : ''}`
        + `${p.chosen_option_id === v.id ? `<br><strong>${tr('patientExport.planChosen')}</strong>` : ''}${options.find(x => x.id === v.id)?.doctor_recommends ? `<br>${tr('patientExport.planRecommended')}` : ''}</td>`
        + `<td>${v.lines.map(esc).join('<br>') || '—'}</td><td class="num">${money(v.total)}${v.discount > 0 ? `<br><span class="muted">−${money(v.discount)}</span>` : ''}</td></tr>`).join('')
      + '</tbody></table>' : none}
    ${visits.length ? `<p><strong>${tr('patientExport.planVisits')}</strong></p><table><tbody>`
      + visits.map(v => `<tr><td class="nw">${v.seq}</td><td class="nw">${v.start ? date(v.start, 'dd.MM.yyyy HH:mm') : date(v.day)}</td><td>${esc(v.kind ?? '')}</td><td class="nw">${v.chair_min ? tr('patientExport.minutes', { n: v.chair_min }) : ''}</td></tr>`).join('')
      + '</tbody></table>' : ''}
    ${payments.length ? `<p><strong>${tr('patientExport.planPayments')}</strong></p><table><tbody>`
      + payments.map(x => `<tr><td class="nw">${date(x.due)}</td><td>${esc(x.kind)}</td><td class="num">${money(Number(x.amount))}</td></tr>`).join('')
      + '</tbody></table>' : ''}
    ${snaps.length ? `<p><strong>${tr('patientExport.planSnapshots')}</strong></p><table><tbody>`
      + snaps.map(x => `<tr><td class="nw">${date(x.created_at, 'dd.MM.yyyy HH:mm')}</td><td>${tr(x.kind === 'accepted' ? 'patientExport.planSnapshotAccepted' : 'patientExport.planSnapshotPresented')}</td><td class="mono">SHA-256 ${esc(x.sha256)}</td></tr>`).join('')
      + '</tbody></table>' : ''}`
  }).join('')
}

/** The access copy as HTML (printed to PDF). Built from `ownRecords` only. */
export function exportDocument(patient: Patient, records: ExportRecords, o: ExportOptions): string {
  const r = ownRecords(patient.id, records)
  const tr = (k: MessageKey, p?: Record<string, unknown>) => esc(translate(o.lang, k, p))
  const date = (d: string | null | undefined, f = 'dd.MM.yyyy') => (d ? esc(format(new Date(d), f)) : '—')
  const money = (n: number) => `${n.toFixed(2)} €`
  const none = `<p class="muted">${tr('patientExport.none')}</p>`
  const refs = exportRefs(patient, r.jobs)
  const partnerOf = new Map(r.shares.map(s => [s.job_id, s.partner_name]))
  const jobs = [...r.jobs].sort((a, b) => (b.kuupaev ?? '').localeCompare(a.kuupaev ?? ''))
  const status = (j: Job): string =>
    j.fitted_at ? tr('patientExport.statusFitted') : j.delivery_status === 'yle_antud' ? tr('patientExport.statusHandedOver') : esc(o.stageLabel(j.status))
  const lines = (xs: string[]) => xs.map(esc).join('<br>')

  const jobRows = jobs.map(j => {
    const its = items(j)
    const ref = [refs.get(j.id), j.job_code].filter(Boolean).join(' · ')
    return `<tr><td class="nw">${date(j.kuupaev)}</td><td class="nw">${esc(ref)}</td>`
      + `<td>${lines(its.map(i => i.too || '—'))}</td>`
      + `<td>${lines(its.map(i => teethLabel(parseTeeth(i.hambad)) || '—'))}</td>`
      + `<td>${lines(its.map(i => i.materjal || j.materjal || '—'))}</td>`
      + `<td>${esc(shadeCell(o.lang, j))}</td><td>${status(j)}</td><td>${esc(partnerOf.get(j.id) ?? o.clinicName)}</td>`
      + (o.money ? `<td class="num">${money(jobTotalValue(j))}</td>` : '') + '</tr>'
  }).join('')

  const row = (k: MessageKey, v: string | null | undefined) => `<tr><th>${tr(k)}</th><td>${v?.trim() ? esc(v) : '—'}</td></tr>`
  const h = r.health
  const health: [MessageKey, string | null][] = [
    ['patientExport.treatmentNotes', h?.ravikaart ?? null], ['patientExport.allergies', h?.allergiad ?? null],
    ['patientExport.materialPrefs', h?.eelistused ?? null], ['patientExport.shadePrefs', h?.varvi_eelistus ?? null],
    ['patientExport.occlusion', h?.lougad ?? null], ['patientExport.tmj', h?.lougaliiges ?? null],
    ['patientExport.anticoagulants', [h?.anticoagulants && ANSWER_KEY[h.anticoagulants] ? translate(o.lang, ANSWER_KEY[h.anticoagulants]) : h?.anticoagulants,
      h?.anticoagulants_note?.trim()].filter(Boolean).join(' · ') || null],
    ['patientExport.smoker', h?.smoker ? (ANSWER_KEY[h.smoker] ? translate(o.lang, ANSWER_KEY[h.smoker]) : h.smoker) : null],
  ]
  const consent = patient.turundusnousolek ?? 'kysimata'
  const visits = [...r.visits].sort((a, b) => b.algus.localeCompare(a.algus))
  const ownFile = new Map(r.jobs.map(j => [j.id, [refs.get(j.id), j.job_code].filter(Boolean).join(' · ')]))

  return `<!doctype html><html><head><meta charset="utf-8"><style>
    body{font-family:Inter,system-ui,sans-serif;font-size:10.5pt;color:#111;margin:24px}
    h1{font-size:18pt;margin:0 0 4px} h2{font-size:12pt;margin:22px 0 6px}
    table{border-collapse:collapse;width:100%} th,td{border-bottom:1px solid #ddd;padding:5px 6px;text-align:left;vertical-align:top;font-size:9.5pt}
    thead th{background:#f3f4f6;font-weight:600} th{font-weight:600;white-space:nowrap}
    .nw{white-space:nowrap} .num{text-align:right;white-space:nowrap} .muted{color:#666}
    h3{font-size:10.5pt;margin:14px 0 4px} .mono{font-family:ui-monospace,monospace;font-size:8pt;word-break:break-all}</style></head><body>
    <h1>${esc(patient.nimi)}</h1>
    <p class="muted">${tr('patientExport.madeBy', { clinic: o.clinicName, date: format(o.now ?? new Date(), 'dd.MM.yyyy') })}</p>

    <h2>${tr('patientExport.details')}</h2>
    <table>${row('patientExport.dateOfBirth', patient.synniaeg ? format(new Date(patient.synniaeg), 'dd.MM.yyyy') : null)}
    ${row('patientExport.phone', patient.telefon)}${row('patientExport.email', patient.email)}
    ${patient.sex !== undefined ? row('patientExport.sex', patient.sex ? translate(o.lang, SEX_KEY[patient.sex]) : null) : ''}
    ${patient.language !== undefined ? row('patientExport.language', patient.language ? (LANGUAGE_KEY[patient.language] ? translate(o.lang, LANGUAGE_KEY[patient.language]) : patient.language) : null) : ''}
    ${patient.natural_shade !== undefined ? row('smile.naturalShade', patient.natural_shade ?? null) : ''}
    ${patient.preferred_doctor_id !== undefined ? row('patientExport.preferredDoctor', patient.preferred_doctor_id ? o.preferredDoctorName ?? null : null) : ''}
    ${row('patientExport.referringDoctor', patient.arst)}${row('patientExport.clinic', patient.kliinik)}</table>

    <h2>${tr('patientExport.jobs')}</h2>
    ${jobs.length ? `<table><thead><tr><th>${tr('patientExport.received')}</th><th>${tr('patientExport.ref')}</th><th>${tr('patientExport.work')}</th>`
      + `<th>${tr('patientExport.teeth')}</th><th>${tr('patientExport.material')}</th><th>${tr('patientExport.shade')}</th><th>${tr('patientExport.status')}</th>`
      + `<th>${tr('patientExport.madeByCol')}</th>${o.money ? `<th class="num">${tr('patientExport.price')}</th>` : ''}</tr></thead><tbody>${jobRows}</tbody></table>` : none}

    <h2>${tr('patientExport.visits')}</h2>
    ${visits.length ? `<table><thead><tr><th>${tr('patientExport.visitDate')}</th><th>${tr('patientExport.visitType')}</th><th>${tr('patientExport.visitDoctor')}</th>`
      + `<th>${tr('patientExport.visitLength')}</th><th>${tr('patientExport.status')}</th><th>${tr('patientExport.teeth')}</th><th>${tr('patientExport.visitNote')}</th></tr></thead><tbody>`
      + visits.map(v => `<tr><td class="nw">${date(v.algus, 'dd.MM.yyyy HH:mm')}</td><td>${esc(v.tyyp ?? '—')}</td><td>${esc(v.arst ?? '—')}</td>`
        + `<td class="nw">${tr('patientExport.minutes', { n: v.kestus_min })}</td><td>${tr(VISIT_KEY[v.staatus] ?? 'visit.scheduled')}</td>`
        + `<td>${esc(teethLabel(v.teeth ?? []) || '—')}</td><td>${esc(v.markus ?? '')}</td></tr>`).join('')
      + '</tbody></table>' : none}

    <h2>${tr('patientExport.treatmentPlans')}</h2>
    ${plansSection(r.plans, o, tr)}

    <h2>${tr('patientExport.consents')}</h2>
    <table><tr><th>${tr('patientExport.marketing')}</th><td>${tr(CONSENT_KEY[consent])}${patient.nousoleku_aeg ? ` (${date(patient.nousoleku_aeg)})` : ''}</td></tr></table>
    ${(r.consents ?? []).length ? `<h3>${tr('patientExport.consentHistory')}</h3><table><thead><tr><th>${tr('patients.consentDate')}</th>`
      + `<th>${tr('patientExport.consentWhat')}</th><th>${tr('patientExport.consentState')}</th><th>${tr('patients.consentMethod')}</th><th>${tr('patientExport.consentRecorded')}</th></tr></thead><tbody>`
      + (r.consents ?? []).map(c => `<tr><td class="nw">${date(c.signed_on)}</td><td>${tr(CONSENT_KIND_KEY[c.kind])}</td>`
        + `<td>${tr(c.state === 'given' ? 'patients.consentGiven' : 'patients.consentWithdrawn')}</td>`
        + `<td>${c.method ? tr(CONSENT_METHOD_KEY[c.method]) : '—'}</td><td class="nw">${date(c.recorded_at, 'dd.MM.yyyy HH:mm')}</td></tr>`).join('')
      + '</tbody></table>' : ''}

    <h2>${tr('patientExport.health')}</h2>
    ${o.health === false ? `<p class="muted">${tr('patientExport.healthLeftOut')}</p>` : `<p class="muted">${tr('patientExport.healthNote')}</p>
    <table>${health.map(([k, v]) => row(k, v)).join('')}</table>
    ${h?.checked_at ? `<p class="muted">${tr('patients.healthLastCheckedNoName', { date: format(new Date(h.checked_at), 'dd.MM.yyyy') })}</p>` : ''}`}

    <h2>${tr('patientExport.notes')}</h2>
    ${(() => {
      // The dated notes (date and text: who wrote one is the clinic's, not the patient's) and the free text.
      const dated = [...(patient.markused ?? [])].filter(n => n.tekst?.trim()).sort((a, b) => (b.ts ?? '').localeCompare(a.ts ?? ''))
      const free = patient.markmed?.trim()
      if (!dated.length && !free) return none
      return `<table>${free ? `<tr><th>${tr('patientExport.generalNote')}</th><td style="white-space:pre-wrap">${esc(free)}</td></tr>` : ''}`
        + dated.map(n => `<tr><th>${date(n.ts)}</th><td style="white-space:pre-wrap">${esc(n.tekst)}</td></tr>`).join('') + '</table>'
    })()}

    ${o.money ? `<h2>${tr('patientExport.invoices')}</h2>
    ${r.invoices.length ? `<table><thead><tr><th>${tr('patientExport.invoiceNo')}</th><th>${tr('patientExport.issued')}</th><th>${tr('patientExport.status')}</th>`
      + `<th class="num">${tr('patientExport.total')}</th><th class="num">${tr('patientExport.paid')}</th><th class="num">${tr('patientExport.open')}</th></tr></thead><tbody>`
      + r.invoices.map(i => `<tr><td class="nw">${esc(i.number)}</td><td class="nw">${date(i.issue_date)}</td><td>${tr(INVOICE_KEY[i.status] ?? 'invoice.sent')}</td>`
        + `<td class="num">${money(Number(i.gross_total))}</td><td class="num">${money(paidAmount(i))}</td><td class="num">${money(outstanding(i))}</td></tr>`).join('')
      + '</tbody></table>' : none}
    <h2>${tr('patientExport.payments')}</h2>
    ${(() => {
      const all = [...r.invoices.flatMap(i => i.payments.map(p => ({ p, what: i.number }))), ...r.payments.map(p => ({ p, what: ownFile.get(p.job_id ?? '') ?? '' }))]
        .sort((a, b) => b.p.paid_at.localeCompare(a.p.paid_at))
      return all.length ? `<table><thead><tr><th>${tr('patientExport.paidOn')}</th><th>${tr('patientExport.for')}</th><th>${tr('patientExport.method')}</th><th class="num">${tr('patientExport.amount')}</th></tr></thead><tbody>`
        + all.map(({ p, what }) => `<tr><td class="nw">${date(p.paid_at)}</td><td class="nw">${esc(what)}</td><td>${tr(METHOD_KEY[p.method] ?? 'invoice.other')}</td><td class="num">${money(Number(p.amount))}</td></tr>`).join('')
        + '</tbody></table>' : none
    })()}` : `<p class="muted">${tr('patientExport.moneyLeftOut')}</p>`}

    <h2>${tr('patientExport.toothHistory')}</h2>
    ${historySection(r.toothHistory ?? [], o.lang, tr)}

    <h2>${tr('patientExport.files')}</h2>
    ${r.files.length || (r.patientFiles ?? []).length ? `<table><tbody>`
      + (r.patientFiles ?? []).map(f => `<tr><td>${esc(`patient/${f.file_name}`)}</td><td class="nw muted">${[tr(FILE_KIND_KEY[f.kind] ?? 'patients.fileKindOther'),
        date(f.taken_on ?? f.uploaded_at), f.teeth.length ? esc(teethLabel(f.teeth)) : ''].filter(Boolean).join(' · ')}</td></tr>`).join('')
      + r.files.map(f => `<tr><td>${esc(f.file_name)}</td><td class="nw muted">${esc(ownFile.get(f.job_id) ?? '')}</td></tr>`).join('')
      + '</tbody></table>' : none}
    </body></html>`
}
