/**
 * Payroll → Payouts → "Download pay" (the canvas board PayExport, Kevin
 * 2026-12-01): who, period, what and format; "Show job codes instead of
 * patient names" on to start with; the totals said before the download.
 * The export is written to the audit log first (sql/106: pay_lines for pay
 * slips, pay_people for the summaries); if that fails, no file is made.
 */
import { useMemo, useState } from 'react'
import { format } from 'date-fns'
import { Download, X } from 'lucide-react'
import type { WorkerPayout } from '../../hooks/useWorkerPay'
import { auditedCsvExport, recordExport } from '../../lib/exportAudit'
import { downloadFile } from '../../lib/exports'
import { describeError } from '../Patients/errors'
import { toXlsx } from '@shared/export/xlsx'
import { csvFileName } from '@shared/export/csv'
import {
  accountantColumns, accountantRows, choosePayouts, payPdfHtml, payTotals, slipColumns, slipLines, summaryColumns, summaryRows,
  type PayFormat, type PayJob, type PayPeriod, type PayWhat, type PayWho,
} from '../../lib/payDownload'
import { t, lang as uiLang, dateLocale } from '@/lib/i18n'
import { Layer } from '../ui/Layer'

type PeriodKind = PayPeriod['kind'] | 'thisMonth'

const CHIP = (on: boolean) => `min-h-[36px] rounded-full px-3 text-sm ${on ? 'border-2 border-accent bg-accent/10 font-bold text-ink' : 'border border-ink-faint/40 bg-bg-card text-ink-soft hover:text-ink'}`
const day = (iso: string) => iso.slice(0, 10).split('-').reverse().join('.')

export function PayDownloadDialog({ payouts, jobs, nameOf, contractor, clinicName, onClose, now = new Date() }: {
  payouts: WorkerPayout[]
  jobs: PayJob[]
  nameOf: (id: string) => string
  /** A contractor invoices the clinic (profiles.toosuhe 'ettevote'). */
  contractor: (id: string) => boolean
  clinicName: string
  onClose: () => void
  now?: Date
}) {
  const thisMonth = format(now, 'yyyy-MM')
  const people = useMemo(() => [...new Set(payouts.map(p => p.profile_id))].map(id => ({ id, name: nameOf(id) })).sort((a, b) => a.name.localeCompare(b.name)), [payouts, nameOf])
  const [who, setWho] = useState<PayWho>({ kind: 'everyone' })
  const [periodKind, setPeriodKind] = useState<PeriodKind>('thisMonth')
  const [month, setMonth] = useState(thisMonth)
  const [payoutId, setPayoutId] = useState('')
  const [from, setFrom] = useState(`${thisMonth}-01`)
  const [to, setTo] = useState(format(now, 'yyyy-MM-dd'))
  const [what, setWhat] = useState<PayWhat>('slips')
  const [fmt, setFmt] = useState<PayFormat>('pdf')
  const [codes, setCodes] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const period: PayPeriod = periodKind === 'thisMonth' ? { kind: 'month', month: thisMonth }
    : periodKind === 'month' ? { kind: 'month', month }
    : periodKind === 'payout' ? { kind: 'payout', payoutId }
    : { kind: 'range', from, to }
  const chosen = useMemo(() => choosePayouts(payouts, who, period), [payouts, who, periodKind, month, payoutId, from, to]) // eslint-disable-line react-hooks/exhaustive-deps
  const totals = payTotals(chosen)
  const whoLabel = who.kind === 'everyone' ? t('payDownload.everyone') : nameOf(who.profileId)
  const pick = chosen[0]
  const periodLabel = period.kind === 'month' ? format(new Date(`${period.month}-01T12:00:00`), 'LLLL yyyy', { locale: dateLocale })
    : period.kind === 'payout' ? (pick ? `${day(pick.period_start)} – ${day(pick.period_end)}` : '—')
    : `${day(from)} – ${day(to)}`
  const forPayoutPicker = payouts.filter(p => who.kind === 'everyone' || p.profile_id === who.profileId)
    .sort((a, b) => b.period_start.localeCompare(a.period_start))

  async function download() {
    setBusy(true); setError(null)
    try {
      const slips = what === 'slips' ? slipLines(chosen, jobs, nameOf, codes) : []
      const summary = what === 'summary' ? summaryRows(chosen, nameOf) : []
      const accountant = what === 'accountant' ? accountantRows(chosen, nameOf, contractor) : []
      const rows = what === 'slips' ? slips.length : what === 'summary' ? summary.length : accountant.length
      const kind = what === 'slips' ? 'pay_lines' : 'pay_people'
      const filters = {
        what, format: fmt, who: who.kind, period: period.kind === 'month' ? period.month : period.kind === 'payout' ? 'payout' : `${from}..${to}`,
        names: !codes,
      }
      const base = `${t('payDownload.fileBase')}-${period.kind === 'month' ? period.month : period.kind === 'payout' ? (pick?.period_start.slice(0, 7) ?? 'payout') : `${from}_${to}`}`
      // A CSV as every CSV in the app: auditedCsvExport writes the audit entry, then the file.
      if (fmt === 'csv') {
        const fail = (m: string) => setError(m)
        const ok = what === 'slips' ? await auditedCsvExport(kind, base, slips, slipColumns(uiLang), filters, fail)
          : what === 'summary' ? await auditedCsvExport(kind, base, summary, summaryColumns(uiLang), filters, fail)
          : await auditedCsvExport(kind, base, accountant, accountantColumns(uiLang), filters, fail)
        if (ok) onClose()
        return
      }
      // A PDF or an Excel file: the audit entry first (which export, how many rows, the choices, never a name).
      await recordExport(kind, rows, filters)
      if (fmt === 'pdf') {
        const html = payPdfHtml(uiLang, { what, clinic: clinicName, periodLabel, slips, summary, accountant })
        const pdf = await window.wivo?.htmlToPdf?.(html)
        if (pdf) downloadFile(`${base}.pdf`, pdf, 'application/pdf')
        else downloadFile(`${base}.html`, new TextEncoder().encode(html), 'text/html')  // no Electron (dev in a browser)
      } else if (fmt === 'xlsx') {
        const data = what === 'slips' ? toXlsx(slips, slipColumns(uiLang), t('payDownload.sheet'))
          : what === 'summary' ? toXlsx(summary, summaryColumns(uiLang), t('payDownload.sheet'))
          : toXlsx(accountant, accountantColumns(uiLang), t('payDownload.sheet'))
        downloadFile(csvFileName(base, new Date()).replace(/\.csv$/, '.xlsx'), data, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
      }
      onClose()
    } catch (e) {
      setError(describeError(e))
    } finally { setBusy(false) }
  }

  const label = (k: string) => <span className="text-xs font-bold uppercase tracking-wider text-ink-muted">{k}</span>
  const whatOption = (k: PayWhat, title: string, help: string) => (
    <label key={k} className={`flex cursor-pointer items-start gap-3 rounded-xl p-3 ${what === k ? 'border-2 border-accent bg-accent/5' : 'border border-ink-faint/30'}`}>
      <input type="radio" name="pay-what" className="mt-1" checked={what === k} onChange={() => setWhat(k)} />
      <span><b className="block text-sm text-ink">{title}</b><span className="text-xs text-ink-muted">{help}</span></span>
    </label>
  )

  return (
    <Layer>
      <div role="dialog" aria-modal="true" aria-labelledby="pay-dl-h" className="fixed inset-0 z-modal flex items-center justify-center bg-black/40 p-4" onMouseDown={e => { if (e.target === e.currentTarget) onClose() }} data-pay-download>
        <div className="card flex max-h-[92vh] w-full max-w-xl flex-col gap-4 overflow-y-auto p-6">
          <div className="flex items-center gap-2">
            <h2 id="pay-dl-h" className="flex-1 text-xl font-bold text-ink">{t('payDownload.title')}</h2>
            <button type="button" onClick={onClose} aria-label={t('payDownload.close')} className="rounded-lg p-1.5 text-ink-muted hover:bg-bg-sidebar"><X size={18} aria-hidden="true" /></button>
          </div>

          <div className="space-y-2">
            {label(t('payDownload.who'))}
            <div className="flex flex-wrap gap-1.5" role="group" aria-label={t('payDownload.who')}>
              <button type="button" aria-pressed={who.kind === 'everyone'} onClick={() => setWho({ kind: 'everyone' })} className={CHIP(who.kind === 'everyone')}>{t('payDownload.everyone')}</button>
              {people.map(p => {
                const on = who.kind === 'one' && who.profileId === p.id
                return <button key={p.id} type="button" aria-pressed={on} onClick={() => setWho({ kind: 'one', profileId: p.id })} className={CHIP(on)}>{p.name}</button>
              })}
            </div>
          </div>

          <div className="space-y-2">
            {label(t('payDownload.period'))}
            <div className="flex flex-wrap gap-1.5" role="group" aria-label={t('payDownload.period')}>
              {([['thisMonth', t('payDownload.thisMonth')], ['month', t('payDownload.pickMonth')], ['payout', t('payDownload.onePayout')], ['range', t('payDownload.fromTo')]] as [PeriodKind, string][]).map(([k, l]) => (
                <button key={k} type="button" aria-pressed={periodKind === k} onClick={() => setPeriodKind(k)} className={CHIP(periodKind === k)}>{l}</button>
              ))}
            </div>
            {periodKind === 'month' && <input type="month" className="input h-10 max-w-[12rem] text-sm" value={month} onChange={e => setMonth(e.target.value)} aria-label={t('payDownload.pickMonth')} />}
            {periodKind === 'payout' && (
              <select className="input h-10 text-sm" value={payoutId} onChange={e => setPayoutId(e.target.value)} aria-label={t('payDownload.onePayout')}>
                <option value="">—</option>
                {forPayoutPicker.map(p => <option key={p.id} value={p.id}>{t('payDownload.payoutLabel', { person: nameOf(p.profile_id), from: day(p.period_start), to: day(p.period_end), total: Number(p.total).toFixed(2) })}</option>)}
              </select>
            )}
            {periodKind === 'range' && (
              <div className="flex flex-wrap items-center gap-2">
                <input type="date" className="input h-10 w-auto text-sm" value={from} onChange={e => setFrom(e.target.value)} aria-label={t('payDownload.from')} />
                <span className="text-ink-muted">–</span>
                <input type="date" className="input h-10 w-auto text-sm" value={to} onChange={e => setTo(e.target.value)} aria-label={t('payDownload.to')} />
              </div>
            )}
          </div>

          <div className="space-y-2" role="radiogroup" aria-label={t('payDownload.what')}>
            {label(t('payDownload.what'))}
            {whatOption('slips', t('payDownload.slips'), t('payDownload.slipsHelp'))}
            {whatOption('summary', t('payDownload.summary'), t('payDownload.summaryHelp'))}
            {whatOption('accountant', t('payDownload.accountant'), t('payDownload.accountantHelp'))}
          </div>

          <div className="space-y-2">
            {label(t('payDownload.format'))}
            <div className="flex flex-wrap gap-1.5" role="group" aria-label={t('payDownload.format')}>
              {([['pdf', 'PDF'], ['xlsx', t('payDownload.xlsx')], ['csv', 'CSV']] as [PayFormat, string][]).map(([k, l]) => (
                <button key={k} type="button" aria-pressed={fmt === k} onClick={() => setFmt(k)} className={CHIP(fmt === k)}>{l}</button>
              ))}
            </div>
          </div>

          <label className="flex items-start gap-2 text-sm">
            <input type="checkbox" className="mt-0.5 h-4 w-4" checked={codes} onChange={e => setCodes(e.target.checked)} data-codes />
            <span className="text-ink">{t('payDownload.codes')}<span className="block text-xs text-ink-muted">{t('payDownload.codesHelp')}</span></span>
          </label>

          {error && <p className="text-sm text-rose-600" role="alert">{error}</p>}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-ink-faint/15 pt-4">
            <span className="text-sm text-ink-soft" data-totals>
              {chosen.length === 0 ? t('payDownload.nothing')
                : t('payDownload.totalsLine', { who: whoLabel, period: periodLabel, n: totals.lines, total: totals.total.toFixed(2) })}
            </span>
            <button type="button" disabled={busy || chosen.length === 0} onClick={() => void download()} className="btn-primary min-h-[44px] px-5 disabled:opacity-50">
              <Download size={16} aria-hidden="true" /> {t('payDownload.download', { format: fmt === 'pdf' ? 'PDF' : fmt === 'xlsx' ? 'Excel' : 'CSV' })}
            </button>
          </div>
        </div>
      </div>
    </Layer>
  )
}
