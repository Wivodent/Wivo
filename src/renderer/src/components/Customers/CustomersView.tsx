/**
 * Kliendid — the dental practices this lab sells to.
 *
 * Not to be confused with the clinic in Seaded, which is the lab's own company
 * profile. `sql/035` explains the naming collision; the UI keeps them apart by
 * calling this one "Kliendid" and never "Kliinikud".
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence } from 'framer-motion'
import { Plus, Search, Building2, Archive, ArchiveRestore, Pencil, Trash2, Loader2, X, Download, FileText } from 'lucide-react'
import { InvoiceForm } from '../Invoices/InvoiceForm'
import { ClientAutoInvoiceFields } from './ClientAutoInvoice'
import { ClientPricesFields } from './ClientPricesFields'
import { billedKeys, unbilledCandidates } from '../../lib/invoiceCandidates'
import { priceBookOf, useSettings } from '../../stores/useSettings'
import type { Customer, CustomerInput } from '../../types/customer'
import { BILLING_MODE_LABEL, BILLING_MODE_HINT, EMPTY_CUSTOMER } from '../../types/customer'
import {
  useCustomers, useCreateCustomer, useUpdateCustomer, useArchiveCustomer, useDeleteCustomer,
} from '../../hooks/useCustomers'
import { useJobs } from '../../hooks/useJobs'
import { useAuth } from '../../context/AuthContext'
import { clinicCountry, fieldExamples, invoicesAvailable } from '../../lib/country'
import { useInvoices } from '../../hooks/useInvoices'
import { usePermissions } from '../../hooks/usePermissions'
import { describeError } from '../Patients/errors'
import { CUSTOMER_COLUMNS } from '../../lib/exports'
import { auditedCsvExport, isSet } from '../../lib/exportAudit'
import { t } from '@/lib/i18n'
import { Layer } from '../ui/Layer'

export function CustomersView({ focus }: { focus?: { customerId?: string; n: number } } = {}) {
  const { data: customers = [], isLoading } = useCustomers()
  const { data: jobs = [] } = useJobs()
  const { data: invoices = [] } = useInvoices()
  const { can } = usePermissions()
  // sql/102: invoice counts are money (payments.read); adding or changing a
  // customer needs jobs.write.
  const money = can('payments.read')
  const canEdit = can('jobs.write')
  const { clinic } = useAuth()
  const { settings } = useSettings()
  // "Invoice unbilled work": the invoice form, addressed to this client (as on Invoices).
  const canInvoice = can('payments.write') && invoicesAvailable(clinicCountry(clinic))
  const [invoicing, setInvoicing] = useState<string | null>(null)
  const billed = useMemo(() => billedKeys(invoices), [invoices])
  const unbilled = useMemo(() => {
    const m = new Map<string, number>()
    if (!canInvoice) return m
    const book = priceBookOf(settings)
    for (const id of new Set(jobs.map(j => j.customer_id).filter((x): x is string => !!x))) {
      m.set(id, unbilledCandidates(jobs, { billTo: 'customer', customerId: id, patientId: null, patientName: '' }, billed, book, settings.tooValikud).length)
    }
    return m
  }, [jobs, billed, settings, canInvoice])
  const [query, setQuery] = useState('')
  const [showArchived, setShowArchived] = useState(false)
  const [editing, setEditing] = useState<Customer | 'new' | null>(null)
  // An invoice's "Add e-mail" opens this client's card (sql/151–152).
  const [focusEmail, setFocusEmail] = useState(false)
  const handledFocus = useRef(0)
  useEffect(() => {
    if (!focus?.customerId || focus.n === handledFocus.current) return
    const c = customers.find(x => x.id === focus.customerId)
    if (!c) return   // the list is still loading: tried again when it arrives
    handledFocus.current = focus.n
    setEditing(c); setFocusEmail(true)
  }, [focus, customers])

  // What each customer has behind them. Drives both the list columns and the
  // "can this be deleted" answer — a customer with history is archived, never
  // deleted, because both FKs are `on delete set null`.
  const stats = useMemo(() => {
    const m = new Map<string, { jobs: number; invoices: number }>()
    const bump = (id: string | null, key: 'jobs' | 'invoices') => {
      if (!id) return
      const cur = m.get(id) ?? { jobs: 0, invoices: 0 }
      cur[key]++
      m.set(id, cur)
    }
    for (const j of jobs) bump(j.customer_id, 'jobs')
    for (const i of invoices) bump(i.customer_id ?? null, 'invoices')
    return m
  }, [jobs, invoices])

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase()
    return customers
      .filter(c => showArchived ? true : !c.archived_at)
      .filter(c => !q
        || c.name.toLowerCase().includes(q)
        || (c.contact_name ?? '').toLowerCase().includes(q)
        || (c.email ?? '').toLowerCase().includes(q))
  }, [customers, query, showArchived])

  const archivedCount = customers.filter(c => c.archived_at).length

  return (
    <div className="flex flex-col h-full overflow-hidden">
      {/* The toolbar and the list in one card (every theme; in Wivo Glass no white sheet over the page). */}
      <div className="card mx-7 my-6 flex min-h-0 flex-1 flex-col overflow-hidden">
      <div className="flex items-center gap-3 px-5 py-3 border-b border-ink-faint/15 flex-shrink-0">
        <div className="relative flex-1 max-w-md">
          <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-faint pointer-events-none" />
          <input
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder={t('customers.searchClients')}
            className="input pl-8 py-1.5 text-sm"
          />
        </div>
        {archivedCount > 0 && (
          <button
            onClick={() => setShowArchived(v => !v)}
            className={`text-xs px-2.5 py-1 rounded-lg font-medium transition-colors ${
              showArchived ? 'chip-active' : 'text-ink-muted hover:text-ink bg-bg-sidebar'
            }`}
          >
            <Archive size={12} />
            {t('customers.archive')} ({archivedCount})
          </button>
        )}
        <button
          onClick={() => void auditedCsvExport('customers', 'kliendid', shown, CUSTOMER_COLUMNS, { search: isSet(query), archived: showArchived })}
          disabled={shown.length === 0}
          className="btn-ghost text-sm border border-ink-faint/25 ml-auto flex-shrink-0 disabled:opacity-40"
          title={t('customers.exportToCSVClientClients', { shown, shownCount: shown.length })}
        >
          <Download size={14} /> CSV
        </button>
        {canEdit && (
          <button onClick={() => setEditing('new')} className="btn-primary flex-shrink-0">
            <Plus size={15} /> {t('customers.newClient')}
          </button>
        )}
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto"
        // Scrolled: the sticky header covers the rows passing under it (index.css .sticky-col).
        onScroll={e => { const el = e.currentTarget; if (el.scrollTop > 0) el.dataset.scrolled = ''; else delete el.dataset.scrolled }}>
        {isLoading ? (
          <p className="text-sm text-ink-faint p-6">{t('customers.loading')}</p>
        ) : shown.length === 0 ? (
          <div className="p-10 text-center">
            <Building2 size={32} className="mx-auto text-ink-faint/50 mb-3" />
            <p className="text-sm text-ink-muted">
              {query ? t('customers.noMatchesFound') : t('customers.noClientsAddedYet')}
            </p>
            {!query && (
              <p className="text-xs text-ink-faint mt-1 max-w-sm mx-auto">
                {t('customers.aClientIsADentalPractice')}
              </p>
            )}
          </div>
        ) : (
          <table className="w-full text-sm">
            <thead className="sticky top-0 sticky-col">
              <tr className="border-b border-ink-faint/15 text-xs font-semibold text-ink-muted uppercase tracking-wide">
                <th className="px-4 py-3 text-left">{t('customers.client')}</th>
                <th className="px-4 py-3 text-left">{t('customers.contact')}</th>
                <th className="px-4 py-3 text-left">{t('customers.billing')}</th>
                <th className="px-4 py-3 text-right">{t('customers.jobs')}</th>
                {money && <th className="px-4 py-3 text-right">{t('customers.invoices')}</th>}
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody>
              {shown.map(c => {
                const s = stats.get(c.id) ?? { jobs: 0, invoices: 0 }
                return (
                  <tr
                    key={c.id}
                    onClick={canEdit ? () => setEditing(c) : undefined}
                    className={`border-b border-ink-faint/10 ${canEdit ? 'cursor-pointer hover:bg-bg-sidebar/50' : ''} transition-colors ${
                      c.archived_at ? 'opacity-50' : ''
                    }`}
                  >
                    <td className="px-4 py-2.5">
                      <p className="font-medium text-ink">{c.name}</p>
                      {c.reg_code && <p className="text-xs text-ink-faint">{c.reg_code}</p>}
                    </td>
                    <td className="px-4 py-2.5 text-ink-muted text-xs">
                      {c.contact_name && <p>{c.contact_name}</p>}
                      {c.email && <p className="text-ink-faint">{c.email}</p>}
                      {!c.contact_name && !c.email && <span className="text-ink-faint">—</span>}
                    </td>
                    <td className="px-4 py-2.5 text-xs text-ink-muted">
                      {BILLING_MODE_LABEL[c.billing_mode]}
                      <span className="text-ink-faint"> · {c.payment_terms_days} {t('customers.d')}</span>
                    </td>
                    <td className="px-4 py-2.5 text-right tabular-nums text-ink-muted">{s.jobs || '—'}</td>
                    {money && <td className="px-4 py-2.5 text-right tabular-nums text-ink-muted">{s.invoices || '—'}</td>}
                    <td className="px-4 py-2.5 text-right whitespace-nowrap">
                      {canInvoice && (unbilled.get(c.id) ?? 0) > 0 && (
                        <button type="button" onClick={e => { e.stopPropagation(); setInvoicing(c.id) }}
                          className="btn-ghost mr-2 text-xs border border-ink-faint/25" title={t('customers.invoiceUnbilledHint')}>
                          <FileText size={12} /> {t('customers.invoiceUnbilled', { n: unbilled.get(c.id) ?? 0 })}
                        </button>
                      )}
                      {canEdit && <Pencil size={13} className="text-ink-faint inline" />}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        )}
      </div>
      </div>

      <AnimatePresence>
        {invoicing && <InvoiceForm jobs={jobs} initialCustomerId={invoicing} onClose={() => setInvoicing(null)} />}
      </AnimatePresence>

      {editing && (
        <CustomerForm
          customer={editing === 'new' ? null : editing}
          history={editing === 'new' ? { jobs: 0, invoices: 0 } : (stats.get(editing.id) ?? { jobs: 0, invoices: 0 })}
          onClose={() => { setEditing(null); setFocusEmail(false) }}
          focusEmail={focusEmail}
        />
      )}
    </div>
  )
}

// ─── Form ─────────────────────────────────────────────────────────────────────

function CustomerForm({ customer, history, onClose, focusEmail = false }: {
  customer: Customer | null
  /** Opened from an invoice's "Add e-mail" (sql/151): the cursor in the invoice e-mail. */
  focusEmail?: boolean
  history: { jobs: number; invoices: number }
  onClose: () => void
}) {
  const examples = fieldExamples(clinicCountry(useAuth().clinic))
  const create = useCreateCustomer()
  const update = useUpdateCustomer()
  const archive = useArchiveCustomer()
  const del = useDeleteCustomer()
  const [form, setForm] = useState<CustomerInput>(() =>
    customer ? { ...customer } : { ...EMPTY_CUSTOMER })
  const [error, setError] = useState<string | null>(null)
  const [confirmDelete, setConfirmDelete] = useState(false)

  const set = <K extends keyof CustomerInput>(k: K, v: CustomerInput[K]) =>
    setForm(f => ({ ...f, [k]: v }))

  // A customer that has produced work or documents is history. Deleting them
  // would null the link on every one of those rows and leave them unattributed.
  const hasHistory = history.jobs > 0 || history.invoices > 0
  const saving = create.isPending || update.isPending

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    if (!form.name.trim()) { setError(t('customers.nameIsRequired')); return }
    try {
      const patch = { ...form, name: form.name.trim() }
      if (customer) await update.mutateAsync({ id: customer.id, patch })
      else await create.mutateAsync(patch)
      onClose()
    } catch (err) {
      setError(describeError(err))
    }
  }

  return (
    <Layer>
      <div className="fixed inset-0 bg-black/20 backdrop-blur-sm z-modal flex items-center justify-center p-6"
        onClick={onClose}
      >
        <form
          onSubmit={handleSubmit}
          onClick={e => e.stopPropagation()}
          className="card w-full max-w-lg max-h-[85vh] overflow-y-auto"
        >
          <div className="flex items-center justify-between px-5 py-4 border-b border-ink-faint/15">
            <h2 className="text-base font-semibold text-ink">
              {customer ? form.name || t('customers.client') : t('customers.newClient')}
            </h2>
            <button type="button" onClick={onClose} className="text-ink-faint hover:text-ink">
              <X size={16} />
            </button>
          </div>

          <div className="p-5 space-y-4">
            <div>
              <label className="label">{t('customers.name')}</label>
              <input
                autoFocus
                value={form.name}
                onChange={e => set('name', e.target.value)}
                placeholder={examples.company}
                className="input"
              />
            </div>

            {/* A clinic, or a dentist / technician on their own (sql/128): the
                new-job form lists them under different answers. */}
            <div>
              <label className="label">{t('customers.kind')}</label>
              <div className="flex items-center gap-1 bg-bg-sidebar rounded-lg p-0.5 w-fit">
                {(['clinic', 'person'] as const).map(k => (
                  <button
                    key={k}
                    type="button"
                    aria-pressed={(form.kind ?? 'clinic') === k}
                    onClick={() => set('kind', k)}
                    className={`text-xs font-medium px-3 py-1 rounded-md transition-colors ${
                      (form.kind ?? 'clinic') === k ? 'chip-active' : 'text-ink-muted hover:text-ink'
                    }`}
                  >
                    {k === 'clinic' ? t('customers.kindClinic') : t('customers.kindPerson')}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="label">{t('customers.registryCode')}</label>
                <input value={form.reg_code ?? ''} onChange={e => set('reg_code', e.target.value || null)} className="input" />
              </div>
              <div>
                <label className="label">{t('customers.vATNumber')}</label>
                <input value={form.vat_number ?? ''} onChange={e => set('vat_number', e.target.value || null)} className="input" />
              </div>
            </div>

            <div>
              <label className="label">{t('customers.address')}</label>
              <input value={form.address ?? ''} onChange={e => set('address', e.target.value || null)} className="input" />
            </div>

            {/* sql/149: the language of this client's invoices, and its country (a client abroad is offered English). */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="label">{t('customers.invoiceLanguage')}</label>
                <select value={form.invoice_language ?? ''} onChange={e => set('invoice_language', (e.target.value || null) as CustomerInput['invoice_language'])} className="input">
                  <option value="">{t('customers.invoiceLanguageDefault')}</option>
                  <option value="et">{t('invoiceSettings.langEt')}</option>
                  <option value="lv">{t('invoiceSettings.langLv')}</option>
                  <option value="en">{t('invoiceSettings.langEn')}</option>
                </select>
              </div>
              <div>
                <label className="label">{t('customers.country')}</label>
                <input value={form.country ?? ''} maxLength={2}
                  onChange={e => set('country', e.target.value.replace(/[^a-z]/gi, '').toUpperCase().slice(0, 2) || null)} className="input uppercase" />
              </div>
            </div>

            {/* sql/151: this client's automatic invoicing, over the clinic's. */}
            <ClientAutoInvoiceFields value={form} onChange={patch => setForm(f => ({ ...f, ...patch }))} />

            {/* sql/153: this client's own prices: a discount and/or its own price per work type. */}
            <ClientPricesFields discount={form.discount_pct} prices={form.client_prices} onChange={patch => setForm(f => ({ ...f, ...patch }))} />

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="label">{t('customers.contactPerson')}</label>
                <input value={form.contact_name ?? ''} onChange={e => set('contact_name', e.target.value || null)} className="input" />
              </div>
              <div>
                <label className="label">{t('customers.phone')}</label>
                <input value={form.phone ?? ''} onChange={e => set('phone', e.target.value || null)} className="input" />
              </div>
            </div>

            {/* sql/152: an invoice goes to the billing e-mail, else the invoice e-mail, else the Network account's. */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="label">{t('customers.invoiceEmail')}</label>
                <input
                  type="email"
                  value={form.email ?? ''}
                  onChange={e => set('email', e.target.value || null)}
                  className="input"
                  autoFocus={focusEmail}
                />
              </div>
              <div>
                <label className="label">{t('customers.billingEmail')}</label>
                <input type="email" value={form.billing_email ?? ''} onChange={e => set('billing_email', e.target.value.trim() || null)} className="input" />
              </div>
            </div>
            <p className="-mt-2 text-[11px] text-ink-faint">{t('customers.billingEmailHint')}</p>

            <div>
              <label className="label">{t('customers.billing')}</label>
              <div className="flex items-center gap-1 bg-bg-sidebar rounded-lg p-0.5 w-fit">
                {(['per_job', 'monthly'] as const).map(m => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => set('billing_mode', m)}
                    className={`text-xs font-medium px-3 py-1 rounded-md transition-colors ${
                      form.billing_mode === m ? 'chip-active' : 'text-ink-muted hover:text-ink'
                    }`}
                  >
                    {BILLING_MODE_LABEL[m]}
                  </button>
                ))}
              </div>
              <p className="text-[11px] text-ink-faint mt-1.5">
                {BILLING_MODE_HINT[form.billing_mode]}
              </p>
            </div>

            <div>
              <label className="label">{t('customers.paymentTermsDays')}</label>
              <input
                type="number"
                min={0}
                max={180}
                value={form.payment_terms_days}
                onChange={e => set('payment_terms_days', Number(e.target.value) || 0)}
                className="input w-28"
              />
            </div>

            <div>
              <label className="label">{t('customers.note')}</label>
              <textarea
                value={form.note ?? ''}
                onChange={e => set('note', e.target.value || null)}
                rows={2}
                className="input resize-none"
              />
            </div>

            {error && <p className="text-xs text-red-600">{error}</p>}
          </div>

          <div className="flex items-center gap-2 px-5 py-4 border-t border-ink-faint/15">
            {customer && (
              <>
                <button
                  type="button"
                  onClick={() => archive.mutate(
                    { id: customer.id, archived: !customer.archived_at },
                    { onSuccess: onClose }
                  )}
                  className="btn-ghost text-xs border border-ink-faint/25"
                >
                  {customer.archived_at
                    ? <><ArchiveRestore size={12} /> {t('customers.restore')}</>
                    : <><Archive size={12} /> {t('customers.archive2')}</>}
                </button>
                {/* Delete only for a customer nobody has traded with yet — the
                    "typed the wrong name" case. Anything with history is archived,
                    or its jobs and invoices lose the name they were ordered under. */}
                {!hasHistory && (
                  confirmDelete ? (
                    <button
                      type="button"
                      onClick={() => del.mutate(customer.id, { onSuccess: onClose })}
                      className="btn-ghost text-xs text-red-500 border border-red-500/30"
                    >
                      <Trash2 size={12} /> {t('customers.confirmDelete')}
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(true)}
                      className="text-xs text-ink-faint hover:text-red-500 transition-colors px-2"
                    >
                      {t('customers.delete')}
                    </button>
                  )
                )}
                {hasHistory && (
                  <span className="text-[11px] text-ink-faint">
                    {t('customers.canTBeDeletedJobJobs', { history, jobs: history.jobs, invoices: history.invoices })}
                  </span>
                )}
              </>
            )}
            <button type="button" onClick={onClose} className="btn-ghost text-sm ml-auto">
              {t('customers.cancel')}
            </button>
            <button type="submit" disabled={saving} className="btn-primary disabled:opacity-50">
              {saving ? <Loader2 size={14} className="animate-spin" /> : null}
              {t('customers.save')}
            </button>
          </div>
        </form>
      </div>
    </Layer>
  )
}
