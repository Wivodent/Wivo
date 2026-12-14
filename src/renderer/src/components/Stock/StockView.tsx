/**
 * Stock (spec, Phase 2): the clinic's goods, consignment included, an
 * inventory count, and — for a partner — its own goods on other clinics'
 * shelves (`partner_stock`, totals only).
 *
 * Every number on screen comes from movements (sql/093); every action here
 * is a movement through an RPC. Red: consignment due within a month, or
 * goods expiring within a month (lib/stockWarnings).
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import { format, parseISO } from 'date-fns'
import { Search, AlertTriangle } from 'lucide-react'
import { useStockLevels, useStockProducts, usePartnerStock } from '@/hooks/useStock'
import { usePermissions } from '@/hooks/usePermissions'
import { lotWarnings, isLow, isRed, stockItemLabel, type StockLevel, type StockCategory } from '../../lib/stockWarnings'
import { describeError } from '../Patients/errors'
import type { Job } from '../../types/job'
import { AddStockItem } from './AddStockItem'
import { StockItemPanel } from './StockItemPanel'
import { InventoryTab } from './InventoryTab'
import { PartnerStockTab } from './PartnerStockTab'
import { InventoryBanner } from './InventoryBanner'
import { t, dateLocale } from '@/lib/i18n'
import { PageHeader } from '../ui/PageHeader'
import { Segmented } from '../ui/Segmented'

export const CATEGORIES: StockCategory[] = ['implant', 'abutment', 'bone', 'membrane', 'other']

export const categoryLabel = (c: StockCategory): string => ({
  implant: t('stock.categoryImplant'), abutment: t('stock.categoryAbutment'),
  bone: t('stock.categoryBone'), membrane: t('stock.categoryMembrane'), other: t('stock.categoryOther'),
})[c]

export const shortDate = (d: string | null): string => (d ? format(parseISO(d), 'd MMM yyyy', { locale: dateLocale }) : '—')

type Tab = 'items' | 'inventory' | 'partner'

export function StockView({ jobs, addSignal = 0 }: {
  jobs: Job[]
  /** Add goods, pressed in the top bar (the 2026 look, 09): each press opens the form on the list. */
  addSignal?: number
}) {
  const { can } = usePermissions()
  const { data: rows = [], isLoading, error } = useStockLevels()
  const { data: products = [] } = useStockProducts()
  const { data: partnerRows = [] } = usePartnerStock()
  const [tab, setTab] = useState<Tab>('items')
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState<StockLevel['category'] | 'all'>('all')
  const [showEmpty, setShowEmpty] = useState(false)
  const [adding, setAdding] = useState(false)
  const [openId, setOpenId] = useState<string | null>(null)
  const today = new Date()
  const low = useMemo(() => products.filter(isLow), [products])
  const lowKeys = useMemo(() => new Set(low.map(p => p.product_key)), [low])

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase()
    return rows
      // A lot at zero leaves the list (its product's low warning stays, above).
      .filter(r => showEmpty || (!r.archived_at && r.qty > 0))
      .filter(r => category === 'all' || r.category === category)
      .filter(r => !q || [stockItemLabel(r), r.lot, r.owner_supplier].some(s => s?.toLowerCase().includes(q)))
  }, [rows, query, category, showEmpty])
  const open = rows.find(r => r.id === openId) ?? null
  // Add goods in the top bar: a press after the page opened (App shows it only with Edit stock).
  const seenSignal = useRef(addSignal)
  useEffect(() => {
    if (addSignal === seenSignal.current) return
    seenSignal.current = addSignal
    if (!can('stock.write')) return
    setTab('items')
    setAdding(true)
  }, [addSignal, can])

  const tabs: { key: Tab; label: string }[] = [
    { key: 'items', label: t('stock.tabItems') },
    { key: 'inventory', label: t('stock.tabInventory') },
    ...(partnerRows.length > 0 ? [{ key: 'partner' as const, label: t('stock.tabPartner') }] : []),
  ]

  return (
    <div className="h-full flex overflow-hidden">
      {/* The 2026 look (09): the title with its views beside it; the list in one white card with its
          search and filters. Add goods is in the top bar. */}
      <div className="flex-1 flex flex-col overflow-y-auto px-7 pt-6 pb-7 gap-4">
        <PageHeader
          title={t('stock.stock')}
          views={<Segmented label={t('stock.stock')} value={tab} onChange={setTab} items={tabs.map(x => ({ key: x.key, label: x.label }))} />}
        />
        <InventoryBanner onOpen={() => setTab('inventory')} />

        {tab === 'inventory' && <InventoryTab rows={rows} />}
        {tab === 'partner' && <PartnerStockTab rows={partnerRows} />}
        {tab === 'items' && (
          <>
            {low.length > 0 && (
              <div role="status" className="rounded-panel border border-amber-500/40 bg-amber-500/10 px-5 py-3 text-sm">
                <p className="flex items-center gap-1.5 font-bold text-amber-700">
                  <AlertTriangle size={15} aria-hidden="true" /> {t('stock.runningLow')}
                </p>
                <ul className="mt-1 space-y-0.5 text-ink">
                  {low.map(p => (
                    <li key={p.product_key}>
                      {stockItemLabel(p)} <span className="text-ink-muted">· {categoryLabel(p.category)}</span>
                      {' — '}{t('stock.lowLine', { qty: p.qty, min: p.min_qty ?? 0 })}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div className="card rounded-panel overflow-hidden" data-stock-list>
              <div className="flex flex-wrap items-center gap-3 px-5 py-4">
                <label className="relative w-full max-w-xs">
                  <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted" aria-hidden="true" />
                  <input value={query} onChange={e => setQuery(e.target.value)} placeholder={t('stock.search')} aria-label={t('stock.search')}
                    className="input h-11 rounded-xl pl-9" />
                </label>
                <select value={category} onChange={e => setCategory(e.target.value as typeof category)} aria-label={t('stock.category')} className="input h-11 w-48 rounded-xl">
                  <option value="all">{t('stock.allCategories')}</option>
                  {CATEGORIES.map(c => <option key={c} value={c}>{categoryLabel(c)}</option>)}
                </select>
                <label className="flex items-center gap-2 text-sm font-medium text-ink">
                  <input type="checkbox" checked={showEmpty} onChange={e => setShowEmpty(e.target.checked)} />
                  {t('stock.showEmpty')}
                </label>
              </div>

              {error ? (
                <p role="alert" className="mx-5 mb-5 rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-700">{describeError(error)}</p>
              ) : isLoading ? (
                <p className="px-5 pb-6 text-sm text-ink-muted">{t('stock.loading')}</p>
              ) : shown.length === 0 ? (
                <p className="px-5 pb-6 text-sm text-ink-muted">{rows.length === 0 ? t('stock.empty') : t('stock.noMatches')}</p>
              ) : (
                <table className="w-full text-sm">
                  <thead>
                    <tr className="tbl-head text-left">
                      <th className="px-5 py-2.5">{t('stock.item')}</th>
                      <th className="px-3 py-2.5">{t('stock.category')}</th>
                      <th className="px-3 py-2.5">{t('stock.lot')}</th>
                      <th className="px-3 py-2.5">{t('stock.expiry')}</th>
                      <th className="px-3 py-2.5">{t('stock.owner')}</th>
                      <th className="px-5 py-2.5 text-right">{t('stock.inStock')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {shown.map(r => {
                      const warnings = lotWarnings(r, today)
                      const red = isRed(r, today)
                      return (
                        <tr key={r.id} onClick={() => setOpenId(r.id)}
                          className={`tbl-row cursor-pointer ${red ? 'bg-rose-500/10 text-rose-600' : 'text-ink'} ${r.id === openId ? 'outline outline-1 outline-accent' : ''}`}>
                          <td className="px-5 py-3.5 font-semibold">
                            {stockItemLabel(r)}
                            {r.archived_at && <span className="ml-2 text-xs font-normal text-ink-muted">{t('stock.archived')}</span>}
                          </td>
                          <td className="px-3 py-3.5">{categoryLabel(r.category)}</td>
                          <td className="px-3 py-3.5 font-mono text-xs">{r.lot}</td>
                          <td className={`px-3 py-3.5 ${warnings.includes('expiry') ? 'font-semibold' : ''}`}>{shortDate(r.expiry_date)}</td>
                          <td className="px-3 py-3.5">
                            {r.consignment_due ? (
                              <span className={warnings.includes('consignment') ? 'font-semibold' : ''}>
                                {t('stock.consignmentUntil', { date: shortDate(r.consignment_due) })}
                              </span>
                            ) : t('stock.ownGoods')}
                          </td>
                          <td className="px-5 py-3.5 text-right tabular-nums">
                            {lowKeys.has(r.product_key) && (
                              <AlertTriangle size={13} className="inline mr-1 text-amber-500" aria-label={t('stock.lowStock')} />
                            )}
                            <span className="font-bold">{r.qty}</span>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              )}
            </div>
          </>
        )}
      </div>

      {tab === 'items' && open && (
        <StockItemPanel item={open} product={products.find(p => p.product_key === open.product_key) ?? null} jobs={jobs} onClose={() => setOpenId(null)} />
      )}
      {adding && <AddStockItem onClose={() => setAdding(false)} onAdded={id => { setAdding(false); setOpenId(id) }} />}
    </div>
  )
}
