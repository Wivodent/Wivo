/**
 * Case details (must-have 6): every item with its teeth, kind, material,
 * shade, implants, the steps that will follow and its price from the client's
 * price list. In the wizard each row has Edit, "Same as tooth…" and Remove;
 * on the job page and in the review it is read only.
 */
import { useState } from 'react'
import { Pencil, Trash2, Copy } from 'lucide-react'
import {
  teethOf, ponticsOf, implantsOf, teethLabel, restorationLabel, methodLabel, connectionLabel, materialOf,
  type CaseCatalog, type CaseItem,
} from '@shared/case'
import { quoteJob } from '@shared/pricing/quote'
import type { PriceBook } from '@shared/pricing/priceBook'
import { WivoIcon } from '@/components/icons/WivoIcon'
import { FOCUS_RING } from '../wizardTheme'
import { intlLocale, t } from '@/lib/i18n'
import { RESTORATION_ICON } from './restorationIcons'
import { designModeLabel } from './ItemFields'
import type { PlanStep } from './usePlanSteps'

const money = (n: number) => new Intl.NumberFormat(intlLocale, { style: 'currency', currency: 'EUR' }).format(n)

/** One item's price from this book (no rush, no model: those are the job's). Null: the book has none. */
export function itemPrice(item: CaseItem, book: PriceBook): number | null {
  const q = quoteJob({ items: [{ too: item.too, hambad: item.hambad, materjal: item.materjal ?? null, valikud: item.valikud ?? null }] }, book)
  return q.unpriced.length === 0 ? q.production : null
}

export function CaseDetails({
  items, missing, colorOf, catalog, book, steps, activeId, readOnly, onEdit, onSameAs, onRemove,
}: {
  items: CaseItem[]
  missing: number[]
  colorOf: (id: string) => string
  catalog?: CaseCatalog
  book?: PriceBook
  steps?: PlanStep[]
  activeId?: string | null
  readOnly?: boolean
  onEdit?: (id: string) => void
  onSameAs?: (id: string, sourceTooth: number) => void
  onRemove?: (id: string) => void
}) {
  const [sameFor, setSameFor] = useState<string | null>(null)
  if (items.length === 0 && missing.length === 0) {
    return <p className="text-base text-ink-muted">{t('caseDetails.empty')}</p>
  }
  const total = book ? items.reduce<number | null>((s, i) => { const p = itemPrice(i, book); return s == null || p == null ? null : s + p }, 0) : null

  return (
    <div className="flex flex-col gap-2">
      <ul className="flex flex-col gap-2" aria-label={t('caseDetails.title')}>
        {items.map(item => {
          const r = item.restoration ?? 'other'
          const teeth = teethOf(item)
          const pontics = ponticsOf(item)
          const implants = implantsOf(item)
          const editing = item.id === activeId
          const color = colorOf(item.id)
          const price = book ? itemPrice(item, book) : null
          const material = catalog ? materialOf(catalog, item.materialId) : null
          const firstImplant = implants.length ? item.implantSpecs?.[String(implants[0])] : undefined
          const others = items.filter(o => o.id !== item.id && teethOf(o).length > 0)
          return (
            <li key={item.id}
              className={`rounded-xl border bg-bg-card p-3 flex flex-col gap-2 ${editing ? 'border-2' : 'border-ink-faint/30'}`}
              style={editing ? { borderColor: color } : undefined}>
              <div className="flex items-start gap-3">
                <span className="w-9 h-9 rounded-lg flex items-center justify-center text-white flex-shrink-0" style={{ background: color }} aria-hidden="true">
                  <WivoIcon name={RESTORATION_ICON[r]} size={20} />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-base font-bold text-ink">
                    {restorationLabel(r)} <span className="tabular-nums font-semibold text-ink-soft">· {teethLabel(teeth) || '—'}</span>
                  </p>
                  <p className="text-sm text-ink-muted">
                    {[item.too || t('caseDetails.noType'), item.materjal || (material ? '' : t('caseDetails.noMaterial')), item.method ? methodLabel(item.method) : null, item.masina || null]
                      .filter(Boolean).join(' · ')}
                  </p>
                  <p className="text-sm text-ink-soft">
                    {[
                      item.shade?.base ? t('caseDetails.shade', { shade: [item.shade.base, item.shade.incisal, item.shade.cervical].filter(Boolean).join(' / ') }) : null,
                      pontics.length ? t('caseDetails.pontics', { teeth: teethLabel(pontics) }) : null,
                      implants.length ? t('caseDetails.implants', { teeth: teethLabel(implants) }) : null,
                      firstImplant && (firstImplant.manufacturer || firstImplant.line)
                        ? [firstImplant.manufacturer, firstImplant.line, firstImplant.platform].filter(Boolean).join(' ') : null,
                      firstImplant?.connection ? connectionLabel(firstImplant.connection) : null,
                      item.designMode ? designModeLabel(item.designMode) : null,
                      item.cantilever ? t('caseEditor.cantilever') : null,
                    ].filter(Boolean).join(' · ')}
                  </p>
                  {item.note && <p className="text-sm text-ink-soft italic">{item.note}</p>}
                </div>
                {book && (
                  <span className="text-base font-bold tabular-nums text-ink whitespace-nowrap">{price != null ? money(price) : '—'}</span>
                )}
              </div>
              {steps && steps.length > 0 && (
                <ol className="flex flex-wrap items-center gap-1" aria-label={t('caseDetails.steps')}>
                  {steps.map((s, i) => (
                    <li key={s.key} className="flex items-center gap-1 text-xs text-ink-soft">
                      {i > 0 && <span aria-hidden="true" className="text-ink-faint">›</span>}
                      <span className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 border border-ink-faint/25" title={s.machine ? `${s.label}: ${s.machine}` : s.label}>
                        {s.icon && <WivoIcon name={s.icon} size={14} style={{ color: s.hex }} />}
                        {s.label}{s.machine ? ` (${s.machine})` : ''}
                      </span>
                    </li>
                  ))}
                </ol>
              )}
              {!readOnly && (
                <div className="flex flex-wrap gap-2">
                  <button type="button" onClick={() => onEdit?.(item.id)} aria-pressed={editing}
                    className={`min-h-[36px] px-3 rounded-lg border border-ink-faint/40 text-sm text-ink hover:border-accent flex items-center gap-1.5 ${FOCUS_RING}`}>
                    <Pencil size={14} aria-hidden="true" /> {t('caseDetails.edit')}
                  </button>
                  {others.length > 0 && (
                    <div className="relative">
                      <button type="button" aria-expanded={sameFor === item.id} onClick={() => setSameFor(s => (s === item.id ? null : item.id))}
                        className={`min-h-[36px] px-3 rounded-lg border border-ink-faint/40 text-sm text-ink hover:border-accent flex items-center gap-1.5 ${FOCUS_RING}`}>
                        <Copy size={14} aria-hidden="true" /> {t('caseChart.sameAsTooth')}
                      </button>
                      {sameFor === item.id && (
                        <div role="menu" className="absolute z-30 mt-1 card p-1.5 min-w-[240px] shadow-panel"
                          onKeyDown={e => { if (e.key === 'Escape') setSameFor(null) }}>
                          {others.map(o => (
                            <button key={o.id} type="button" role="menuitem"
                              onClick={() => { onSameAs?.(item.id, teethOf(o)[0]); setSameFor(null) }}
                              className="w-full min-h-[36px] px-3 flex items-center gap-2 rounded-lg text-left text-sm text-ink hover:bg-bg-sidebar focus:bg-bg-sidebar outline-none">
                              <span className="w-2.5 h-2.5 rounded-full" style={{ background: colorOf(o.id) }} aria-hidden="true" />
                              <span className="tabular-nums font-semibold">{teethLabel(teethOf(o))}</span>
                              <span className="truncate text-ink-muted">{restorationLabel(o.restoration ?? 'other')}{o.materjal ? `, ${o.materjal}` : ''}</span>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                  <button type="button" onClick={() => onRemove?.(item.id)}
                    className={`min-h-[36px] px-3 rounded-lg border border-ink-faint/40 text-sm text-red-700 hover:border-red-400 flex items-center gap-1.5 ${FOCUS_RING}`}>
                    <Trash2 size={14} aria-hidden="true" /> {t('caseDetails.remove')}
                  </button>
                </div>
              )}
            </li>
          )
        })}
      </ul>
      {missing.length > 0 && (
        <p className="text-sm text-ink-soft flex items-center gap-1.5">
          <WivoIcon name="missing" size={16} /> {t('caseDetails.missing', { teeth: teethLabel(missing) })}
        </p>
      )}
      {book && items.length > 1 && (
        <p className="text-base font-bold text-ink text-right tabular-nums">
          {t('caseDetails.total')}: {total != null ? money(total) : '—'}
        </p>
      )}
    </div>
  )
}
