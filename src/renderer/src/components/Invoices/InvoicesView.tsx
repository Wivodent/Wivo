import { useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence } from 'framer-motion'
import {
  FileText, Plus, Loader2, AlertTriangle, Euro, Clock, CheckCircle2,
  Trash2, X, Search, Printer, Building2, User, Download, Mail, Settings } from 'lucide-react'
import { format, parseISO, isValid } from 'date-fns'
import { t, dateLocale } from '@/lib/i18n'
import type { Job } from '../../types/job'
import {
  INVOICE_STATUS_LABEL, INVOICE_STATUS_HEX, PAYMENT_METHOD_LABEL,
  outstanding, paidAmount, isOverdue, lineTotal,
  type InvoiceFull, type InvoiceStatus, type PaymentMethod, invoiceNumberText, isDraftNumber } from '../../types/invoice'
import {
  useInvoices, useUpdateInvoice, useAddPayment, useDeletePayment
} from '../../hooks/useInvoices'
import { usePermissions } from '../../hooks/usePermissions'
import { useSettings } from '../../stores/useSettings'
import { useAuth } from '../../context/AuthContext'
import { clinicCountry, invoicesAvailable } from '../../lib/country'
import { stageChipStyle } from '../../config/pipeline'
import { describeError } from '../Patients/errors'
import { InvoiceForm } from './InvoiceForm'
import { SendInvoiceDialog, InvoiceSendHistory, sendErrorText } from './SendInvoiceDialog'
import { AutoInvoiceNote } from './AutoInvoiceNote'
import { InvoiceLifecycle } from './InvoiceLifecycle'
import { classifySmtpError } from '@shared/billing/smtpError'
import { useClinicProfiles } from '../../hooks/useClinicProfiles'
import { PaymentPlansPanel } from './PaymentPlansPanel'
import { InvoicePrintView } from './InvoicePrintView'
import { INVOICE_COLUMNS } from '../../lib/exports'
import { auditedCsvExport, isSet } from '../../lib/exportAudit'
import { PageHeader } from '../ui/PageHeader'
import { Segmented } from '../ui/Segmented'
import { StatTile } from '../ui/StatTile'

interface InvoicesViewProps {
  jobs: Job[]
  /** Settings → Invoices (the header's gear). */
  onOpenSettings?: () => void
  /** Open this invoice (a bell's "Invoice ready to check", sql/151). */
  focus?: { invoiceId?: string; n: number }
  /** A client's card (an automatic invoice's "Add e-mail", sql/152). */
  onOpenCustomer?: (customerId: string) => void
  /** New invoice, pressed in the top bar (the 2026 look, 07): each press opens the form. */
  newInvoiceSignal?: number
}

const STATUS_FILTERS: { key: InvoiceStatus | 'koik' | 'tasumata'; label: string }[] = [
  { key: 'koik', label: t('invoices.all') },
  { key: 'tasumata', label: t('invoices.unpaid') },
  { key: 'mustand', label: t('invoices.drafts') },
  { key: 'saadetud', label: t('invoices.sent') },
  { key: 'makstud', label: t('invoices.paid') },
]

export function InvoicesView({ jobs, onOpenSettings, focus, onOpenCustomer, newInvoiceSignal = 0 }: InvoicesViewProps) {
  const { data: invoices = [], isLoading, isError, error } = useInvoices()
  const { can } = usePermissions()
  const auth = useAuth()
  const updateInvoice = useUpdateInvoice()

  const [filter, setFilter] = useState<InvoiceStatus | 'koik' | 'tasumata'>('koik')
  const [search, setSearch] = useState('')
  const [showForm, setShowForm] = useState(false)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [printing, setPrinting] = useState<InvoiceFull | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)

  // Wivo's invoice is an Estonian document (lib/country). Elsewhere none is made
  // here until that country's invoice exists: the clinic invoices from its own software.
  const invoicesHere = invoicesAvailable(clinicCountry(auth.clinic))
  const canWrite = can('payments.write') && invoicesHere

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return invoices.filter(inv => {
      if (filter === 'tasumata') {
        if (outstanding(inv) <= 0) return false
      } else if (filter !== 'koik' && inv.status !== filter) {
        return false
      }
      if (q && !invoiceNumberText(inv.number, t('invoices.draftLabel')).toLowerCase().includes(q) && !inv.patsient.toLowerCase().includes(q)) {
        return false
      }
      return true
    })
  }, [invoices, filter, search])

  // Each status view's count, over every invoice (the views beside the title).
  const counts = useMemo(() => {
    const c: Record<string, number> = {}
    for (const f of STATUS_FILTERS) {
      c[f.key] = f.key === 'koik' ? invoices.length
        : f.key === 'tasumata' ? invoices.filter(inv => outstanding(inv) > 0).length
        : invoices.filter(inv => inv.status === f.key).length
    }
    return c
  }, [invoices])

  // Totals over what is on screen, not over everything — a filtered list whose
  // summary described a different set would be worse than no summary.
  const totals = useMemo(() => {
    let billed = 0, paid = 0, due = 0, overdue = 0
    for (const inv of filtered) {
      if (inv.status === 'tuhistatud') continue
      billed += Number(inv.gross_total)
      paid += paidAmount(inv)
      due += outstanding(inv)
      if (isOverdue(inv)) overdue += outstanding(inv)
    }
    return { billed, paid, due, overdue }
  }, [filtered])

  const selected = selectedId ? invoices.find(i => i.id === selectedId) ?? null : null
  // New invoice in the top bar: a press after the page opened (App shows it only to those who may).
  const seenSignal = useRef(newInvoiceSignal)
  useEffect(() => {
    if (newInvoiceSignal === seenSignal.current) return
    seenSignal.current = newInvoiceSignal
    if (canWrite) setShowForm(true)
  }, [newInvoiceSignal, canWrite])
  // A bell's "Invoice ready to check" (sql/151) opens that invoice.
  useEffect(() => { if (focus?.invoiceId) setSelectedId(focus.invoiceId) }, [focus])

  async function setStatus(inv: InvoiceFull, status: InvoiceStatus) {
    setActionError(null)
    try { await updateInvoice.mutateAsync({ id: inv.id, status }) }
    catch (err) { setActionError(describeError(err)) }
  }



  if (isError) {
    return (
      <div className="flex-1 overflow-y-auto px-6 py-6">
        <div className="card p-4 flex items-start gap-2 max-w-2xl">
          <AlertTriangle size={15} className="text-orange-500 flex-shrink-0 mt-0.5" />
          <div>
            <p className="text-sm font-semibold text-ink">{t('invoices.couldNotLoad')}</p>
            <p className="text-xs text-ink-muted">{t('app.contactSupport')}</p>
            <p className="text-[10px] text-ink-faint mt-1">{(error as Error)?.message}</p>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="flex-1 flex overflow-hidden">
      {/* The 2026 look (07): the title with the status views beside it, Export and Settings on the right,
          the totals as tiles, the list in one white card with its search. New invoice is in the top bar. */}
      <div className="flex-1 min-w-0 overflow-y-auto px-7 pt-6 pb-7 space-y-5">
        <PageHeader
          title={t('invoices.invoices')}
          views={
            <Segmented label={t('invoices.status')} value={filter} onChange={setFilter}
              items={STATUS_FILTERS.map(f => ({ key: f.key, label: f.label, count: f.key === 'koik' ? undefined : counts[f.key] }))} />
          }
          actions={
            <>
              <button
                onClick={() => void auditedCsvExport('invoices', 'arved', filtered, INVOICE_COLUMNS, { status: filter === 'koik' ? null : filter, search: isSet(search) })}
                disabled={filtered.length === 0}
                title={t('invoices.exportToCSVInvoiceInvoices', { filtered, filteredCount: filtered.length })}
                className="btn-on-page h-11 rounded-xl px-4 disabled:opacity-40"
              >
                <Download size={15} aria-hidden="true" /> {t('page.export')}
              </button>
              {onOpenSettings && (
                <button type="button" onClick={onOpenSettings} className="btn-on-page h-11 rounded-xl px-4" title={t('invoices.settings')}>
                  <Settings size={15} aria-hidden="true" /> {t('settingsPage.settings')}
                </button>
              )}
            </>
          }
        />

        {!invoicesHere && (
          <p className="text-xs text-ink-muted bg-bg-sidebar/60 border border-ink-faint/15 rounded-lg px-3 py-2 max-w-3xl">
            {t('invoices.notAvailableInCountry')}
          </p>
        )}

        {/* ── Summary: over what is on screen ── */}
        <div className="grid grid-cols-2 xl:grid-cols-4 gap-4">
          <StatTile icon={FileText} label={t('invoices.invoiced')} value={totals.billed} money />
          <StatTile icon={CheckCircle2} label={t('invoices.received')} value={totals.paid} money accent="rgb(var(--c-ok-ink))" valueClass="text-ok" />
          <StatTile icon={Clock} label={t('invoices.unpaid')} value={totals.due} money accent="rgb(var(--c-hand-ink))" />
          <StatTile icon={AlertTriangle} label={t('invoices.overdue')} value={totals.overdue} money accent="rgb(var(--c-late-ink))"
            valueClass={totals.overdue > 0 ? 'text-late' : 'text-ink'} />
        </div>

        {/* ── Payment plans ── */}
        {/* Above the list, not inside it: a plan's five instalments are five
            ordinary rows in there, and nothing in that list says they are one
            agreement. Renders nothing at all when no plan exists. */}
        <PaymentPlansPanel
          invoices={invoices}
          canWrite={canWrite}
          onOpenInvoice={setSelectedId}
        />

        {actionError && (
          <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
            {actionError}
          </p>
        )}

        {/* ── List ── */}
        <div className="card rounded-panel overflow-hidden" data-invoice-list>
          <div className="flex items-center gap-3 px-5 py-4">
            <label className="relative w-full max-w-sm">
              <span className="sr-only">{t('invoices.searchByNumberOrName')}</span>
              <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-faint pointer-events-none" aria-hidden="true" />
              <input
                value={search}
                onChange={e => setSearch(e.target.value)}
                placeholder={t('invoices.searchByNumberOrName')}
                className="input h-11 rounded-xl pl-9 text-sm"
              />
            </label>
          </div>
          {isLoading ? (
            <div className="flex items-center justify-center py-16">
              <Loader2 className="animate-spin text-ink-muted" size={28} />
            </div>
          ) : filtered.length === 0 ? (
            <div className="px-5 pb-10 pt-4 text-center">
              <FileText size={28} className="text-ink-faint mx-auto mb-2" />
              <p className="text-sm text-ink-muted">
                {invoices.length === 0 ? t('invoices.noInvoicesYet') : t('invoices.noInvoicesMatchTheFilter')}
              </p>
            </div>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="tbl-head text-left">
                  <th className="px-5 py-2.5">{t('common.number')}</th>
                  <th className="px-3 py-2.5">{t('invoices.billTo')}</th>
                  <th className="px-3 py-2.5">{t('invoices.date')}</th>
                  <th className="px-3 py-2.5">{t('invoices.dueDate')}</th>
                  <th className="px-3 py-2.5 text-right">{t('invoices.amount')}</th>
                  <th className="px-3 py-2.5 text-right">{t('invoices.unpaid')}</th>
                  <th className="px-5 py-2.5">{t('invoices.status')}</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map(inv => {
                  const due = outstanding(inv)
                  const late = isOverdue(inv)
                  return (
                    <tr
                      key={inv.id}
                      onClick={() => setSelectedId(inv.id)}
                      className={`tbl-row cursor-pointer transition-colors ${selectedId === inv.id ? 'bg-accent/10' : ''}`}
                    >
                      <td className="px-5 py-3.5 font-mono text-[13px] font-bold text-ink tabular-nums">{invoiceNumberText(inv.number, t('invoices.draftLabel'))}</td>
                      {/* Which KIND of addressee, not just the name: a list
                          sorted by name puts practices and patients side by
                          side and they read identically without this. */}
                      <td className="px-3 py-3.5 text-ink truncate max-w-[260px]">
                        <span className="inline-flex items-center gap-1.5 font-semibold">
                          {inv.bill_to_kind === 'customer'
                            ? <Building2 size={12} className="text-ink-muted flex-shrink-0" />
                            : <User size={12} className="text-ink-muted flex-shrink-0" />}
                          <span className="truncate">{inv.patsient}</span>
                        </span>
                      </td>
                      <td className="px-3 py-3.5 text-ink-soft tabular-nums">{fmtDate(inv.issue_date)}</td>
                      <td className={`px-3 py-3.5 tabular-nums ${late ? 'text-late font-semibold' : 'text-ink'}`}>
                        {fmtDate(inv.due_date)}
                      </td>
                      <td className="px-3 py-3.5 text-right tabular-nums font-semibold text-ink">
                        {Number(inv.gross_total).toFixed(2)} €
                      </td>
                      <td className={`px-3 py-3.5 text-right tabular-nums font-semibold ${due > 0 ? 'text-ink' : 'text-ok'}`}>
                        {due.toFixed(2)} €
                      </td>
                      <td className="px-5 py-3.5">
                        <span
                          className="text-[11px] font-semibold rounded-full px-2 py-0.5"
                          style={stageChipStyle(late ? '#EF4444' : INVOICE_STATUS_HEX[inv.status])}
                        >
                          {late ? t('invoices.overdue') : INVOICE_STATUS_LABEL[inv.status]}
                        </span>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* ── Detail panel ── */}
      {selected && (
        <InvoiceDetail
          invoice={selected}
          canWrite={canWrite}
          onOpenCustomer={onOpenCustomer}
          onClose={() => setSelectedId(null)}
          onStatus={setStatus}
          all={invoices}
          onDeleted={() => setSelectedId(null)}
          onOpen={id => setSelectedId(id)}
          onPrint={() => setPrinting(selected)}
        />
      )}

      <AnimatePresence>
        {showForm && invoicesHere && (
          <InvoiceForm
            jobs={jobs}
            onClose={() => setShowForm(false)}
            onCreated={id => setSelectedId(id)}
          />
        )}
      </AnimatePresence>

      {printing && (
        <InvoicePrintView
          invoice={printing}
          clinic={auth.clinic}
          onClose={() => setPrinting(null)}
        />
      )}
    </div>
  )
}

// ─── Detail panel ─────────────────────────────────────────────────────────────

function InvoiceDetail({ invoice, canWrite, onClose, onStatus, all, onDeleted, onOpen, onPrint, onOpenCustomer }: {
  invoice: InvoiceFull
  canWrite: boolean
  onOpenCustomer?: (customerId: string) => void
  onClose: () => void
  onStatus: (inv: InvoiceFull, s: InvoiceStatus) => void
  /** Every invoice (a credit note and the invoice it credits name each other). */
  all: readonly InvoiceFull[]
  onDeleted: () => void
  onOpen: (id: string) => void
  onPrint: () => void
}) {
  const addPayment = useAddPayment()
  const deletePayment = useDeletePayment()
  const [amount, setAmount] = useState('')
  const [method, setMethod] = useState<PaymentMethod>('ulekanne')
  const [paidAt, setPaidAt] = useState(() => format(new Date(), 'yyyy-MM-dd'))
  const [reference, setReference] = useState('')
  const [error, setError] = useState<string | null>(null)
  const { settings } = useSettings()
  // What the hourly sender would do with this one (shared/billing/sendGuard.ts).
  const autoEmail = settings.epost.saatmineLubatud && settings.epost.lubaArved
    && !invoice.sent_at && invoice.status !== 'tuhistatud' && invoice.status !== 'makstud'

  const due = outstanding(invoice)
  const paid = paidAmount(invoice)
  // "Send by e-mail" (sql/148): by hand, now, from the clinic's mailbox.
  const [sending, setSending] = useState(false)
  const people = useClinicProfiles().data ?? []
  const nameOf = (id: string | null) => people.find(p => p.id === id)?.full_name || t('workers.noNameYet')

  async function submitPayment(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    const value = parseFloat(amount)
    if (!Number.isFinite(value) || value <= 0) {
      setError(t('invoices.enterAnAmountGreaterThanZero'))
      return
    }
    try {
      await addPayment.mutateAsync({
        invoice_id: invoice.id,
        job_id: null,
        amount: value,
        method,
        paid_at: paidAt,
        reference: reference.trim() || null,
        note: null,
        recorded_by: null,
      })
      setAmount('')
      setReference('')
      // Fully settled → mark it paid, so the list and the status agree without
      // the user having to do it in two places.
      if (value >= due && invoice.status !== 'makstud') onStatus(invoice, 'makstud')
    } catch (err) {
      setError(describeError(err))
    }
  }

  return (
    <aside className="invoice-panel w-[380px] flex-shrink-0 border-l border-ink-faint/15 bg-bg-card overflow-y-auto">
      <div className="p-4 space-y-4">
        {/* The number and the addressee take what is left; the buttons keep one line (a long draft hint squeezed them before). */}
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <p className="text-[11px] text-ink-muted">{t('invoices.invoice2')}</p>
            <h2 className="text-lg font-bold text-ink tabular-nums">{invoiceNumberText(invoice.number, t('invoices.draftLabel'))}</h2>
            {/* sql/149: a draft has no number until it is issued (marked Sent, or e-mailed). */}
            {isDraftNumber(invoice.number) && <p className="text-[11px] text-ink-muted">{t('invoices.draftNumberHint')}</p>}
            {/* sql/151: made automatically, and why a draft. */}
            <div className="mt-1"><AutoInvoiceNote invoice={invoice} onAddEmail={onOpenCustomer} /></div>
            <p className="text-sm text-ink-muted flex items-center gap-1.5">
              {invoice.bill_to_kind === 'customer'
                ? <Building2 size={12} className="text-ink-faint" />
                : <User size={12} className="text-ink-faint" />}
              {invoice.patsient}
            </p>
          </div>
          <div className="flex flex-shrink-0 items-center gap-1">
            {canWrite && invoice.status !== 'tuhistatud' && (
              <button onClick={() => setSending(true)} className="btn-ghost whitespace-nowrap text-xs border border-ink-faint/25"
                title={t('sendInvoice.button')} aria-label={t('sendInvoice.button')}>
                <Mail size={13} aria-hidden="true" /> <span className="invoice-send-label">{t('sendInvoice.button')}</span>
              </button>
            )}
            <button onClick={onPrint} className="btn-ghost p-1.5" title={t('invoices.printSavePDF')}>
              <Printer size={14} />
            </button>
            <button onClick={onClose} className="btn-ghost p-1.5" title={t('invoices.close')}><X size={14} /></button>
          </div>
        </div>

        {/* Lines */}
        <section className="space-y-1.5">
          <h3 className="text-[11px] font-semibold text-ink-muted uppercase tracking-wider">
            {t('invoices.lines')} ({invoice.lines.length})
          </h3>
          {invoice.lines.map(l => (
            <div key={l.id} className="flex items-start justify-between gap-2 text-xs">
              <span className="text-ink-muted flex-1">
                {l.description}
                {l.qty !== 1 && <span className="text-ink-faint"> × {l.qty}</span>}
              </span>
              <span className="tabular-nums font-medium text-ink flex-shrink-0">
                {lineTotal(l).toFixed(2)} €
              </span>
            </div>
          ))}
          <div className="border-t border-ink-faint/15 pt-1.5 space-y-0.5 text-xs">
            <Row label={t('invoices.net')} value={`${Number(invoice.net_total).toFixed(2)} €`} />
            <Row label={t('invoices.vAT3', { vat_rate: Number(invoice.vat_rate) })} value={`${Number(invoice.vat_total).toFixed(2)} €`} />
            <Row label={t('invoices.total')} value={`${Number(invoice.gross_total).toFixed(2)} €`} bold />
            <Row label={t('invoices.received')} value={`${paid.toFixed(2)} €`} tone="text-emerald-600" />
            <Row label={t('invoices.unpaid')} value={`${due.toFixed(2)} €`} bold tone={due > 0 ? 'text-ink' : 'text-emerald-600'} />
          </div>
        </section>

        {invoice.note && (
          <p className="text-xs text-ink-muted italic bg-bg-sidebar rounded-lg px-2.5 py-2">{invoice.note}</p>
        )}

        {invoice.send_error && (
          <p className="text-[11px] text-red-700 bg-red-50 border border-red-200 rounded-lg px-2.5 py-1.5">
            {t('sendInvoice.lastError', { error: sendErrorText(classifySmtpError(invoice.send_error)) })}
          </p>
        )}
        <InvoiceSendHistory invoiceId={invoice.id} nameOf={nameOf} />
        {sending && <SendInvoiceDialog invoice={invoice} onClose={() => setSending(false)} />}

        {/* Status */}
        {canWrite && invoice.status !== 'tuhistatud' && (
          <section className="space-y-2">
            <h3 className="text-[11px] font-semibold text-ink-muted uppercase tracking-wider">{t('invoices.status')}</h3>
            <div className="flex flex-wrap gap-1">
              {(Object.keys(INVOICE_STATUS_LABEL) as InvoiceStatus[]).filter(s => s !== 'tuhistatud').map(s => (
                <button
                  key={s}
                  onClick={() => onStatus(invoice, s)}
                  disabled={invoice.status === s}
                  className="text-[11px] font-medium rounded-lg px-2 py-1 border transition-colors disabled:opacity-100 disabled:bg-accent/10"
                  style={{ color: INVOICE_STATUS_HEX[s], borderColor: `${INVOICE_STATUS_HEX[s]}59` }}
                >
                  {INVOICE_STATUS_LABEL[s]}
                </button>
              ))}
            </div>
            {autoEmail && (
              <p className="text-[11px] text-ink-muted leading-relaxed">
                {invoice.payment_plan_id ? t('invoices.autoEmailPlanInstalment') : t('invoices.autoEmailOnlySent')}
              </p>
            )}
          </section>
        )}

        {/* Payments */}
        <section className="space-y-2">
          <h3 className="text-[11px] font-semibold text-ink-muted uppercase tracking-wider">
            {t('invoices.payments')} ({invoice.payments.length})
          </h3>
          {invoice.payments.length === 0 ? (
            <p className="text-xs text-ink-faint">{t('invoices.noPayments')}</p>
          ) : invoice.payments.map(p => (
            <div key={p.id} className="flex items-center gap-2 text-xs rounded-lg border border-ink-faint/20 px-2.5 py-1.5">
              <div className="flex-1 min-w-0">
                <p className="font-semibold text-ink tabular-nums">{Number(p.amount).toFixed(2)} €</p>
                <p className="text-[11px] text-ink-faint">
                  {fmtDate(p.paid_at)} · {PAYMENT_METHOD_LABEL[p.method]}
                  {p.reference ? ` · ${p.reference}` : ''}
                </p>
              </div>
              {canWrite && (
                <button
                  onClick={() => deletePayment.mutate(p.id)}
                  className="p-1 rounded text-ink-faint hover:text-red-500 transition-colors"
                  title={t('invoices.deletePayment')}
                >
                  <Trash2 size={11} />
                </button>
              )}
            </div>
          ))}

          {canWrite && due > 0 && (
            <form onSubmit={submitPayment} className="space-y-2 pt-1">
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="number" step="0.01" min="0" value={amount}
                  onChange={e => setAmount(e.target.value)}
                  placeholder={due.toFixed(2)}
                  className="input py-1.5 text-sm text-right"
                />
                <select
                  value={method}
                  onChange={e => setMethod(e.target.value as PaymentMethod)}
                  className="input py-1.5 text-sm"
                >
                  {(Object.keys(PAYMENT_METHOD_LABEL) as PaymentMethod[]).map(m => (
                    <option key={m} value={m}>{PAYMENT_METHOD_LABEL[m]}</option>
                  ))}
                </select>
                <input
                  type="date" value={paidAt}
                  onChange={e => setPaidAt(e.target.value)}
                  className="input py-1.5 text-sm"
                />
                <input
                  value={reference} onChange={e => setReference(e.target.value)}
                  placeholder={t('invoices.reference')} className="input py-1.5 text-sm"
                />
              </div>
              {error && <p className="text-[11px] text-red-600">{error}</p>}
              <button
                type="submit"
                disabled={addPayment.isPending}
                className="w-full btn-ghost justify-center border border-ink-faint/25 disabled:opacity-50"
              >
                <Euro size={13} /> {t('invoices.addPayment')}
              </button>
            </form>
          )}
        </section>

        {/* Delete a draft; cancel or credit an issued invoice (sql/149). */}
        <InvoiceLifecycle invoice={invoice} all={all} canWrite={canWrite} onDeleted={onDeleted} onOpen={onOpen} />
      </div>
    </aside>
  )
}

// ─── Small pieces ─────────────────────────────────────────────────────────────

function Row({ label, value, bold, tone }: {
  label: string; value: string; bold?: boolean; tone?: string
}) {
  return (
    <div className="flex items-center justify-between">
      <span className={bold ? 'font-semibold text-ink' : 'text-ink-muted'}>{label}</span>
      <span className={`tabular-nums ${bold ? 'font-bold' : 'font-medium'} ${tone ?? 'text-ink'}`}>
        {value}
      </span>
    </div>
  )
}

function fmtDate(d: string | null): string {
  if (!d) return '—'
  const parsed = parseISO(d)
  return isValid(parsed) ? format(parsed, 'dd.MM.yyyy', { locale: dateLocale }) : '—'
}
