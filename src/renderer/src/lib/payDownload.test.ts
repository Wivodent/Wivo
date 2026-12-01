/**
 * Payroll's "Download pay" (the board PayExport, Kevin 2026-12-01): who,
 * period, what, format; job codes instead of patient names unless switched
 * off, in every pay file; the totals; the audit log first.
 */
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { toXlsx, columnName, sheetXml } from '@shared/export/xlsx'
import type { WorkerPayout } from '../hooks/useWorkerPay'
import { accountantRows, choosePayouts, jobLabel, payPdfHtml, payTotals, slipLines, summaryRows, type PayJob } from './payDownload'

const line = (id: string, job_id: string | null, amount: number, description = 'Kroon · Mari Maasikas 21') =>
  ({ id, payout_id: 'x', job_id, revision_id: null, work_hours_id: null, kind: 'hammas', description, qty: 1, rate: amount, amount, line_key: job_id ? `job:${job_id}` : 'hours:1' })
const payout = (id: string, profile_id: string, period_start: string, period_end: string, lines: ReturnType<typeof line>[], status: 'kinnitatud' | 'makstud' = 'makstud'): WorkerPayout =>
  ({ id, clinic_id: 'c', profile_id, period_start, period_end, total: lines.reduce((s, l) => s + l.amount, 0), status, paid_at: null, note: null, created_by: null, created_at: '', lines })
const jobs: PayJob[] = [{ id: 'j1', job_code: 'TF-FO-261001-004', patsient: 'Mari Maasikas', work_items: [{ id: 'w', too: 'Sild', hambad: '11,12' }], too: 'Sild', hambad: '11,12', kuupaev: '2026-10-01', valmis_kuupaev: '2026-10-03' } as PayJob]
const payouts = [
  payout('p1', 'tehnik', '2026-10-01', '2026-10-31', [line('l1', 'j1', 180), line('l2', null, 40, 'Hours 4 h')]),
  payout('p2', 'mari', '2026-10-01', '2026-10-31', [line('l3', 'j1', 10)], 'kinnitatud'),
  payout('p3', 'tehnik', '2026-11-01', '2026-11-30', [line('l4', 'j1', 15)]),
]
const nameOf = (id: string) => ({ tehnik: 'Tehnik', mari: 'Mari-Liis' } as Record<string, string>)[id] ?? id

describe('the choice', () => {
  it('who and period: a month, one payout, from–to (overlapping)', () => {
    expect(choosePayouts(payouts, { kind: 'everyone' }, { kind: 'month', month: '2026-10' }).map(p => p.id)).toEqual(['p1', 'p2'])
    expect(choosePayouts(payouts, { kind: 'one', profileId: 'tehnik' }, { kind: 'month', month: '2026-10' }).map(p => p.id)).toEqual(['p1'])
    expect(choosePayouts(payouts, { kind: 'everyone' }, { kind: 'payout', payoutId: 'p3' }).map(p => p.id)).toEqual(['p3'])
    expect(choosePayouts(payouts, { kind: 'one', profileId: 'tehnik' }, { kind: 'range', from: '2026-10-15', to: '2026-11-10' }).map(p => p.id)).toEqual(['p1', 'p3'])
  })
  it('the totals line', () => {
    expect(payTotals(payouts.slice(0, 2))).toEqual({ people: 2, lines: 3, total: 230 })
  })
})

describe('job codes instead of patient names (on unless switched off)', () => {
  it('a job\'s line: its code and work, never the line\'s description (it names the patient); hours keep theirs', () => {
    const [job, hours] = slipLines([payouts[0]], jobs, nameOf, true)
    expect(job).toMatchObject({ job: 'TF-FO-261001-004', work: 'Sild', date: '2026-10-03', amount: 180, person: 'Tehnik' })
    expect(JSON.stringify(job)).not.toContain('Maasikas')
    expect(hours.work).toBe('Hours 4 h')
  })
  it('switched off: the patient\'s name in the job column', () => {
    expect(slipLines([payouts[0]], jobs, nameOf, false)[0].job).toBe('Mari Maasikas')
    expect(jobLabel(undefined, true)).toBe('')
  })
  it('every pay file: the PDF with codes has no patient name; the Lines CSV follows the switch', () => {
    const html = payPdfHtml('en', { what: 'slips', clinic: 'Wivo Clinic', periodLabel: 'October 2026', slips: slipLines(payouts, jobs, nameOf, true) })
    expect(html).not.toContain('Maasikas')
    const exportsSrc = readFileSync(join(__dirname, 'exports.ts'), 'utf8')
    expect(exportsSrc).toContain('const codes = opts.codes ?? true')
    expect(exportsSrc).toContain("if (!line.job_id || !codes) return line.description")
    const view = readFileSync(join(__dirname, '../components/Workers/PayrollView.tsx'), 'utf8')
    expect(view).toContain('const [payCodes, setPayCodes] = useState(true)')
    expect(view).toContain('payoutLineColumns(nameOf, { jobs, codes: payCodes })')
    const dialog = readFileSync(join(__dirname, '../components/Workers/PayDownloadDialog.tsx'), 'utf8')
    expect(dialog).toContain('const [codes, setCodes] = useState(true)')
  })
})

describe('what each file holds', () => {
  it('pay slips: a page per person, every line, the total and signature lines', () => {
    const html = payPdfHtml('en', { what: 'slips', clinic: 'Wivo Clinic', periodLabel: 'October 2026', slips: slipLines(payouts.slice(0, 2), jobs, nameOf, true) })
    expect(html.match(/<section class="page">/g)).toHaveLength(2)
    expect(html.match(/Worker&#39;s signature|Worker's signature/g)?.length).toBe(2)
    expect(html).toContain('220.00 €')
  })
  it('summary per person: total, paid, unpaid', () => {
    expect(summaryRows(payouts.slice(0, 2), nameOf)).toEqual([
      { profileId: 'mari', person: 'Mari-Liis', lines: 1, total: 10, paid: 0, unpaid: 10 },
      { profileId: 'tehnik', person: 'Tehnik', lines: 2, total: 220, paid: 220, unpaid: 0 },
    ])
  })
  it('for the accountant: totals per person and period, nothing about a job', () => {
    const rows = accountantRows(payouts, nameOf, id => id === 'mari')
    expect(rows.map(r => [r.person, r.from, r.total, r.contractor])).toEqual([['Mari-Liis', '2026-10-01', 10, true], ['Tehnik', '2026-10-01', 220, false], ['Tehnik', '2026-11-01', 15, false]])
    const html = payPdfHtml('en', { what: 'accountant', clinic: 'Wivo Clinic', periodLabel: 'October 2026', accountant: rows })
    expect(html).not.toMatch(/TF-FO|Sild|Maasikas/)
  })
})

describe('the audit log first, then the file', () => {
  it('the entry (pay_lines for slips, pay_people for the summaries) before any file is made', () => {
    const dialog = readFileSync(join(__dirname, '../components/Workers/PayDownloadDialog.tsx'), 'utf8')
    const at = dialog.indexOf('await recordExport(')
    expect(at).toBeGreaterThan(0)
    for (const make of ['payPdfHtml(', 'toXlsx(']) expect(dialog.indexOf(make, dialog.indexOf('async function download'))).toBeGreaterThan(at)
    // A CSV goes through auditedCsvExport, as every CSV in the app (lib/exportAudit.test).
    expect(dialog).toContain('await auditedCsvExport(kind, base, slips, slipColumns(uiLang), filters, fail)')
    expect(dialog).not.toContain('exportCsv(')
    expect(dialog).toContain("const kind = what === 'slips' ? 'pay_lines' : 'pay_people'")
  })
})

describe('.xlsx', () => {
  it('column names, numbers as numbers, text as inline strings (never a formula)', () => {
    expect([0, 25, 26, 27, 701].map(columnName)).toEqual(['A', 'Z', 'AA', 'AB', 'ZZ'])
    const xml = sheetXml([{ a: '=1+1', b: 12.5 }], [{ header: 'A', value: (r: { a: string }) => r.a }, { header: 'B', value: (r: { b: number }) => r.b }])
    expect(xml).toContain('<c r="A2" t="inlineStr"><is><t xml:space="preserve">=1+1</t></is></c>')
    expect(xml).toContain('<c r="B2"><v>12.5</v></c>')
    expect(xml).not.toContain('<f>')
  })
  it('a ZIP with the workbook parts', () => {
    const data = toXlsx([{ a: 'x' }], [{ header: 'A', value: (r: { a: string }) => r.a }], 'Pay')
    const text = new TextDecoder('latin1').decode(data)
    expect(data[0]).toBe(0x50)
    expect(data[1]).toBe(0x4b)
    for (const part of ['[Content_Types].xml', 'xl/workbook.xml', 'xl/worksheets/sheet1.xml', 'xl/styles.xml', '_rels/.rels']) expect(text).toContain(part)
  })
})
