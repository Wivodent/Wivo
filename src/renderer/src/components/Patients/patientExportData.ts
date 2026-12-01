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
 * In the copy: personal data, jobs (date, references, work, teeth, material,
 * shade, status, made by, price), visits with their notes, consents, health
 * notes, the patient's general notes (the dated ones and the free text,
 * Kevin 2026-12-01), invoices and payments, files. Never: pay, costs (lab
 * cost, partner price, extra costs), a job's own notes or step threads (the
 * team's working notes), or who in the clinic did the work. A separate
 * internal note that stays out of the copy is planned
 * (docs/PLAN-PATIENT-CARD.md, "Later").
 */
import { format } from 'date-fns'
import { teethLabel, parseTeeth } from '@shared/case'
import { translate, type Lang, type MessageKey } from '@shared/i18n'
import type { Job, WorkItem } from '../../types/job'
import type { Patient } from '../../types/patient'
import { CONSENT_KEY } from '../../types/patient'
import type { Visit, VisitStatus } from '../../types/visit'
import type { InvoiceFull, InvoiceStatus, Payment, PaymentMethod } from '../../types/invoice'
import { paidAmount, outstanding } from '../../types/invoice'
import { jobTotalValue } from '../../lib/jobPayments'

export interface ExportFile { file_id: string; job_id: string; file_name: string }
/** A job made by a partner lab (job_share): its name, never its price. */
export interface ExportShare { job_id: string; partner_name: string }

export interface ExportRecords {
  jobs: Job[]
  visits: Visit[]
  invoices: InvoiceFull[]
  /** Payments straight on a job (an invoice's own payments are in `invoices`). */
  payments: Payment[]
  files: ExportFile[]
  shares: ExportShare[]
}

/** Only this patient's records, by id; everything else dropped, whatever the caller passed. */
export function ownRecords(patientId: string, raw: ExportRecords): ExportRecords {
  if (!patientId) return { jobs: [], visits: [], invoices: [], payments: [], files: [], shares: [] }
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
  now?: Date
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
  const health: [MessageKey, string | null][] = [
    ['patientExport.treatmentNotes', patient.ravikaart], ['patientExport.allergies', patient.allergiad],
    ['patientExport.materialPrefs', patient.eelistused], ['patientExport.shadePrefs', patient.varvi_eelistus],
    ['patientExport.occlusion', patient.lougad], ['patientExport.tmj', patient.lougaliiges],
  ]
  const consent = patient.turundusnousolek ?? 'kysimata'
  const visits = [...r.visits].sort((a, b) => b.algus.localeCompare(a.algus))
  const ownFile = new Map(r.jobs.map(j => [j.id, [refs.get(j.id), j.job_code].filter(Boolean).join(' · ')]))

  return `<!doctype html><html><head><meta charset="utf-8"><style>
    body{font-family:Inter,system-ui,sans-serif;font-size:10.5pt;color:#111;margin:24px}
    h1{font-size:18pt;margin:0 0 4px} h2{font-size:12pt;margin:22px 0 6px}
    table{border-collapse:collapse;width:100%} th,td{border-bottom:1px solid #ddd;padding:5px 6px;text-align:left;vertical-align:top;font-size:9.5pt}
    thead th{background:#f3f4f6;font-weight:600} th{font-weight:600;white-space:nowrap}
    .nw{white-space:nowrap} .num{text-align:right;white-space:nowrap} .muted{color:#666}</style></head><body>
    <h1>${esc(patient.nimi)}</h1>
    <p class="muted">${tr('patientExport.madeBy', { clinic: o.clinicName, date: format(o.now ?? new Date(), 'dd.MM.yyyy') })}</p>

    <h2>${tr('patientExport.details')}</h2>
    <table>${row('patientExport.dateOfBirth', patient.synniaeg ? format(new Date(patient.synniaeg), 'dd.MM.yyyy') : null)}
    ${row('patientExport.phone', patient.telefon)}${row('patientExport.email', patient.email)}
    ${row('patientExport.referringDoctor', patient.arst)}${row('patientExport.clinic', patient.kliinik)}</table>

    <h2>${tr('patientExport.jobs')}</h2>
    ${jobs.length ? `<table><thead><tr><th>${tr('patientExport.received')}</th><th>${tr('patientExport.ref')}</th><th>${tr('patientExport.work')}</th>`
      + `<th>${tr('patientExport.teeth')}</th><th>${tr('patientExport.material')}</th><th>${tr('patientExport.shade')}</th><th>${tr('patientExport.status')}</th>`
      + `<th>${tr('patientExport.madeByCol')}</th>${o.money ? `<th class="num">${tr('patientExport.price')}</th>` : ''}</tr></thead><tbody>${jobRows}</tbody></table>` : none}

    <h2>${tr('patientExport.visits')}</h2>
    ${visits.length ? `<table><thead><tr><th>${tr('patientExport.visitDate')}</th><th>${tr('patientExport.visitType')}</th><th>${tr('patientExport.visitDoctor')}</th>`
      + `<th>${tr('patientExport.visitLength')}</th><th>${tr('patientExport.status')}</th><th>${tr('patientExport.visitNote')}</th></tr></thead><tbody>`
      + visits.map(v => `<tr><td class="nw">${date(v.algus, 'dd.MM.yyyy HH:mm')}</td><td>${esc(v.tyyp ?? '—')}</td><td>${esc(v.arst ?? '—')}</td>`
        + `<td class="nw">${tr('patientExport.minutes', { n: v.kestus_min })}</td><td>${tr(VISIT_KEY[v.staatus] ?? 'visit.scheduled')}</td><td>${esc(v.markus ?? '')}</td></tr>`).join('')
      + '</tbody></table>' : none}

    <h2>${tr('patientExport.treatmentPlans')}</h2>
    ${none}

    <h2>${tr('patientExport.consents')}</h2>
    <table><tr><th>${tr('patientExport.marketing')}</th><td>${tr(CONSENT_KEY[consent])}${patient.nousoleku_aeg ? ` (${date(patient.nousoleku_aeg)})` : ''}</td></tr></table>

    <h2>${tr('patientExport.health')}</h2>
    <p class="muted">${tr('patientExport.healthNote')}</p>
    <table>${health.map(([k, v]) => row(k, v)).join('')}</table>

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

    <h2>${tr('patientExport.files')}</h2>
    ${r.files.length ? `<table><tbody>${r.files.map(f => `<tr><td>${esc(f.file_name)}</td><td class="nw muted">${esc(ownFile.get(f.job_id) ?? '')}</td></tr>`).join('')}</tbody></table>` : none}
    </body></html>`
}
