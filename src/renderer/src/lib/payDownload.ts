/**
 * Payroll → Payouts → "Download pay" (the canvas board PayExport, Kevin
 * 2026-12-01). Pure: what the dialog picks, the rows each file holds, and the
 * PDF pages. The dialog records the export in the audit log first, then
 * makes the file.
 *
 * - Who: everyone, or one person.
 * - Period: a month (this month or another), one payout, or from–to (every
 *   payout whose period overlaps it).
 * - What:
 *   - "slips": a pay slip with every line, one page per person, with
 *     signature lines;
 *   - "summary": one line per person, with total, paid and unpaid;
 *   - "accountant": totals per person and period, no job details.
 * - Job codes instead of patient names: ON unless switched off. A payout
 *   line's own description names the patient, so with codes a job's line
 *   shows its code and work, never that description.
 */
import { translate, type Lang, type MessageKey } from '@shared/i18n'
import type { CsvColumn } from '@shared/export/csv'
import type { Job } from '../types/job'
import { jobWorkItems } from '../types/job'
import type { WorkerPayout } from '../hooks/useWorkerPay'
import { categoryOf, type PayCategory } from './payExport'

export type PayWho = { kind: 'everyone' } | { kind: 'one'; profileId: string }
export type PayPeriod = { kind: 'month'; month: string } | { kind: 'payout'; payoutId: string } | { kind: 'range'; from: string; to: string }
export type PayWhat = 'slips' | 'summary' | 'accountant'
export type PayFormat = 'pdf' | 'xlsx' | 'csv'
export type PayJob = Pick<Job, 'id' | 'job_code' | 'patsient' | 'work_items' | 'too' | 'hambad' | 'kuupaev' | 'valmis_kuupaev'>

const round2 = (n: number) => Math.round(n * 100) / 100

/** The payouts the choice covers, oldest first. */
export function choosePayouts(payouts: readonly WorkerPayout[], who: PayWho, period: PayPeriod): WorkerPayout[] {
  return payouts
    .filter(p => who.kind === 'everyone' || p.profile_id === who.profileId)
    .filter(p => period.kind === 'month' ? p.period_start.slice(0, 7) === period.month
      : period.kind === 'payout' ? p.id === period.payoutId
      : (!period.from || p.period_end >= period.from) && (!period.to || p.period_start <= period.to))
    .sort((a, b) => a.period_start.localeCompare(b.period_start) || a.id.localeCompare(b.id))
}

/** What a job is called in a pay file: its code, or (codes off) the patient's name. */
export function jobLabel(job: PayJob | undefined, codes: boolean): string {
  if (!job) return ''
  const code = job.job_code ?? job.id.slice(0, 8)
  return codes ? code : (job.patsient?.trim() || code)
}

const workOf = (job: PayJob): string => [...new Set(jobWorkItems(job as Job).map(i => i.too).filter(Boolean))].join(' + ') || job.too || ''

export interface SlipLine {
  profileId: string
  person: string
  payoutId: string
  date: string
  job: string
  work: string
  category: PayCategory
  qty: number
  rate: number
  amount: number
}

/** Every line of the payouts, as a pay slip lists it. */
export function slipLines(payouts: readonly WorkerPayout[], jobs: readonly PayJob[], nameOf: (id: string) => string, codes: boolean): SlipLine[] {
  const byId = new Map(jobs.map(j => [j.id, j]))
  return payouts.flatMap(p => p.lines.map(l => {
    const job = l.job_id ? byId.get(l.job_id) : undefined
    return {
      profileId: p.profile_id, person: nameOf(p.profile_id), payoutId: p.id,
      date: job?.valmis_kuupaev ?? job?.kuupaev ?? p.period_end,
      job: jobLabel(job, codes),
      // A job's line: its work, never its description (that names the patient). Hours, a salary: the description.
      work: l.job_id ? (job ? workOf(job) : '') : l.description,
      category: categoryOf(l), qty: Number(l.qty), rate: Number(l.rate), amount: Number(l.amount),
    }
  }))
}

export interface PersonSummary { profileId: string; person: string; lines: number; total: number; paid: number; unpaid: number }

/** One line per person: their total, what has been paid and what not. */
export function summaryRows(payouts: readonly WorkerPayout[], nameOf: (id: string) => string): PersonSummary[] {
  const by = new Map<string, PersonSummary>()
  for (const p of payouts) {
    const r = by.get(p.profile_id) ?? { profileId: p.profile_id, person: nameOf(p.profile_id), lines: 0, total: 0, paid: 0, unpaid: 0 }
    r.lines += p.lines.length
    r.total = round2(r.total + Number(p.total))
    if (p.status === 'makstud') r.paid = round2(r.paid + Number(p.total))
    else r.unpaid = round2(r.unpaid + Number(p.total))
    by.set(p.profile_id, r)
  }
  return [...by.values()].sort((a, b) => a.person.localeCompare(b.person))
}

export interface AccountantRow { profileId: string; person: string; contractor: boolean; from: string; to: string; total: number }

/** Totals per person and payout period; nothing about a job. */
export function accountantRows(payouts: readonly WorkerPayout[], nameOf: (id: string) => string, contractor: (id: string) => boolean): AccountantRow[] {
  return payouts.map(p => ({ profileId: p.profile_id, person: nameOf(p.profile_id), contractor: contractor(p.profile_id), from: p.period_start, to: p.period_end, total: round2(Number(p.total)) }))
    .sort((a, b) => a.person.localeCompare(b.person) || a.from.localeCompare(b.from))
}

/** The line under the choices: how many lines, how much, for how many people. */
export function payTotals(payouts: readonly WorkerPayout[]): { people: number; lines: number; total: number } {
  return {
    people: new Set(payouts.map(p => p.profile_id)).size,
    lines: payouts.reduce((s, p) => s + p.lines.length, 0),
    total: round2(payouts.reduce((s, p) => s + Number(p.total), 0)),
  }
}

const CATEGORY_KEY: Record<PayCategory, MessageKey> = {
  jobs: 'payExport.jobs', design: 'payExport.design', models: 'payExport.models', revisions: 'payExport.revisions',
  extras: 'payExport.extras', hours: 'payExport.hoursPay', salary: 'payExport.salary', other: 'payExport.other',
}
const day = (iso: string) => (iso ? iso.slice(0, 10).split('-').reverse().join('.') : '')
const money = (n: number) => n.toFixed(2)

export function slipColumns(lang: Lang): CsvColumn<SlipLine>[] {
  const L = (k: MessageKey) => translate(lang, k)
  return [
    { header: L('payExport.person'), value: r => r.person },
    { header: L('payDownload.date'), value: r => day(r.date) },
    { header: L('payDownload.job'), value: r => r.job },
    { header: L('payExport.work'), value: r => r.work },
    { header: L('payExport.kindOfPay'), value: r => L(CATEGORY_KEY[r.category]) },
    { header: L('payExport.quantity'), value: r => r.qty },
    { header: L('payExport.rate'), value: r => r.rate },
    { header: L('payExport.amount'), value: r => r.amount },
  ]
}
export function summaryColumns(lang: Lang): CsvColumn<PersonSummary>[] {
  const L = (k: MessageKey) => translate(lang, k)
  return [
    { header: L('payExport.person'), value: r => r.person },
    { header: L('payDownload.lines'), value: r => r.lines },
    { header: L('payDownload.total'), value: r => r.total },
    { header: L('payDownload.paid'), value: r => r.paid },
    { header: L('payDownload.unpaid'), value: r => r.unpaid },
  ]
}
export function accountantColumns(lang: Lang): CsvColumn<AccountantRow>[] {
  const L = (k: MessageKey) => translate(lang, k)
  return [
    { header: L('payExport.person'), value: r => r.person },
    { header: L('payExport.engagement'), value: r => L(r.contractor ? 'payExport.contractor' : 'payExport.employee') },
    { header: L('payDownload.from'), value: r => day(r.from) },
    { header: L('payDownload.to'), value: r => day(r.to) },
    { header: L('payExport.totalGross'), value: r => r.total },
  ]
}

const esc = (s: unknown): string =>
  String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)

const STYLE = `body{font-family:Inter,system-ui,sans-serif;font-size:10pt;color:#111;margin:22px}
  h1{font-size:15pt;margin:0} .muted{color:#555} table{border-collapse:collapse;width:100%;margin-top:12px}
  th,td{border-bottom:1px solid #ddd;padding:4px 6px;text-align:left;font-size:9pt;vertical-align:top} thead th{background:#f3f4f6}
  .num{text-align:right;white-space:nowrap} .mono{font-family:ui-monospace,monospace;font-size:8.5pt} .total{border-top:2px solid #111;font-weight:700}
  .sign{display:grid;grid-template-columns:1fr 1fr;gap:28px;margin-top:40px} .sign span{border-top:1px solid #888;padding-top:4px;color:#555;font-size:9pt}
  .page{page-break-after:always} .page:last-child{page-break-after:auto}`

/** The PDF's HTML: pay slips (a page per person, every line, signature lines), or one table. */
export function payPdfHtml(lang: Lang, o: {
  what: PayWhat; clinic: string; periodLabel: string
  slips?: SlipLine[]; summary?: PersonSummary[]; accountant?: AccountantRow[]
}): string {
  const L = (k: MessageKey, p?: Record<string, unknown>) => esc(translate(lang, k, p))
  const head = `<!doctype html><html><head><meta charset="utf-8"><style>${STYLE}</style></head><body>`
  if (o.what === 'slips') {
    const people = new Map<string, SlipLine[]>()
    for (const l of o.slips ?? []) people.set(l.profileId, [...(people.get(l.profileId) ?? []), l])
    const pages = [...people.values()].map(lines => {
      const total = round2(lines.reduce((s, l) => s + l.amount, 0))
      return `<section class="page"><h1>${L('payDownload.slipTitle', { period: o.periodLabel })}</h1>
        <p class="muted">${esc(lines[0].person)} · ${esc(o.clinic)}</p>
        <table><thead><tr><th>${L('payDownload.date')}</th><th>${L('payDownload.job')}</th><th>${L('payExport.work')}</th><th>${L('payExport.kindOfPay')}</th>
        <th class="num">${L('payExport.quantity')}</th><th class="num">${L('payExport.rate')}</th><th class="num">${L('payExport.amount')}</th></tr></thead><tbody>`
        + lines.map(l => `<tr><td>${esc(day(l.date))}</td><td class="mono">${esc(l.job)}</td><td>${esc(l.work)}</td><td>${L(CATEGORY_KEY[l.category])}</td>`
          + `<td class="num">${esc(l.qty)}</td><td class="num">${money(l.rate)}</td><td class="num">${money(l.amount)}</td></tr>`).join('')
        + `<tr class="total"><td colspan="6">${L('payDownload.totalLines', { n: lines.length })}</td><td class="num">${money(total)} €</td></tr></tbody></table>
        <div class="sign"><span>${L('payDownload.signWorker')}</span><span>${L('payDownload.signClinic')}</span></div></section>`
    })
    return head + pages.join('') + '</body></html>'
  }
  const title = `<h1>${L(o.what === 'summary' ? 'payDownload.summaryTitle' : 'payDownload.accountantTitle', { period: o.periodLabel })}</h1><p class="muted">${esc(o.clinic)}</p>`
  if (o.what === 'summary') {
    const rows = o.summary ?? []
    return head + title + `<table><thead><tr><th>${L('payExport.person')}</th><th class="num">${L('payDownload.lines')}</th><th class="num">${L('payDownload.total')}</th>`
      + `<th class="num">${L('payDownload.paid')}</th><th class="num">${L('payDownload.unpaid')}</th></tr></thead><tbody>`
      + rows.map(r => `<tr><td>${esc(r.person)}</td><td class="num">${r.lines}</td><td class="num">${money(r.total)}</td><td class="num">${money(r.paid)}</td><td class="num">${money(r.unpaid)}</td></tr>`).join('')
      + `<tr class="total"><td colspan="2"></td><td class="num">${money(rows.reduce((s, r) => s + r.total, 0))} €</td><td></td><td></td></tr></tbody></table></body></html>`
  }
  const rows = o.accountant ?? []
  return head + title + `<table><thead><tr><th>${L('payExport.person')}</th><th>${L('payExport.engagement')}</th><th>${L('payDownload.from')}</th><th>${L('payDownload.to')}</th>`
    + `<th class="num">${L('payExport.totalGross')}</th></tr></thead><tbody>`
    + rows.map(r => `<tr><td>${esc(r.person)}</td><td>${L(r.contractor ? 'payExport.contractor' : 'payExport.employee')}</td><td>${esc(day(r.from))}</td><td>${esc(day(r.to))}</td><td class="num">${money(r.total)}</td></tr>`).join('')
    + `<tr class="total"><td colspan="4"></td><td class="num">${money(rows.reduce((s, r) => s + r.total, 0))} €</td></tr></tbody></table></body></html>`
}
