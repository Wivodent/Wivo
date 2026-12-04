/**
 * Case details (must-have 6): every item with its teeth, kind, material,
 * shade, implants, its own stump shade / glaze / texture, the steps that will follow and its price from the client's
 * price list. In the wizard each row has Edit, "Copy from…" and Remove; on
 * the job page and in the review it is read only.
 *
 * "Copy from…" lists the case's other items of the same shape (shared/case
 * canCopySettings): the one chosen gives this item its settings, and this
 * item keeps its own teeth (copyItemSettings). The row says what it copied.
 */
import { useEffect, useRef, useState } from 'react'
import { Pencil, Trash2, Copy, History } from 'lucide-react'
import {
  teethOf, ponticsOf, implantsOf, teethLabel, canCopySettings, restorationLabel, materialOf, isFramework, barIds,
  type CaseCatalog, type CaseItem,
} from '@shared/case'
import { quoteJob, quoteItemOf } from '@shared/pricing/quote'
import type { PriceBook } from '@shared/pricing/priceBook'
import { WivoIcon } from '@/components/icons/WivoIcon'
import { FOCUS_RING } from '../wizardTheme'
import { intlLocale, t } from '@/lib/i18n'
import { RESTORATION_ICON } from './restorationIcons'
import { itemSpecParts, itemMissing } from './itemSpec'
import { finishLabel } from '../steps/StepMaterial'
import type { PlanStep } from './usePlanSteps'

const money = (n: number) => new Intl.NumberFormat(intlLocale, { style: 'currency', currency: 'EUR' }).format(n)

/** One item's price from this book (no rush, no model: those are the job's). Null: the book has none. `items`: the case's, for a bar priced per implant. */
export function itemPrice(item: CaseItem, book: PriceBook, items?: readonly CaseItem[]): number | null {
  const q = quoteJob({ items: [quoteItemOf(item, items)] }, book)
  return q.unpriced.length === 0 ? q.production : null
}

/** The earlier work an item replaces, on the teeth it still has (a tooth taken out of the item leaves its link). */
export function replacedOf(item: CaseItem): NonNullable<CaseItem['replaces']> {
  const own = new Set(teethOf(item))
  return (Array.isArray(item.replaces) ? item.replaces : [])
    .map(r => ({ ...r, teeth: (Array.isArray(r.teeth) ? r.teeth : []).filter(t => own.has(t)) }))
    .filter(r => r.teeth.length > 0 && typeof r.jobId === 'string')
}

export function CaseDetails({
  items, missing, colorOf, catalog, book, steps, stepsOf, activeId, readOnly, onEdit, onCopyFrom, onRemove, onEditBar,
}: {
  items: CaseItem[]
  missing: number[]
  colorOf: (id: string) => string
  catalog?: CaseCatalog
  book?: PriceBook
  steps?: PlanStep[]
  /** Each item's own steps (the case flow); wins over `steps`. */
  stepsOf?: (itemId: string) => PlanStep[]
  activeId?: string | null
  readOnly?: boolean
  onEdit?: (id: string) => void
  /** "Copy from…": item `id` takes the settings of item `sourceId`, keeping its own teeth. One Undo step. */
  onCopyFrom?: (id: string, sourceId: string) => void
  onRemove?: (id: string) => void
  /** "Edit bar" on a bar's row (docs/PLAN-FRAMEWORK.md §5.5). Absent: no such button. */
  onEditBar?: (barId: string) => void
}) {
  const [copyFor, setCopyFor] = useState<string | null>(null)
  /** What the last copy did, said on its row ("Copied from 21 · Crown") for a few seconds. */
  const [copied, setCopied] = useState<{ id: string; text: string } | null>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  // The open menu closes on a press anywhere else.
  useEffect(() => {
    if (!copyFor) return
    const away = (e: PointerEvent) => { if (!menuRef.current?.contains(e.target as Node)) setCopyFor(null) }
    window.addEventListener('pointerdown', away)
    return () => window.removeEventListener('pointerdown', away)
  }, [copyFor])
  useEffect(() => {
    if (!copied) return
    const timer = setTimeout(() => setCopied(null), 5000)
    return () => clearTimeout(timer)
  }, [copied])
  if (items.length === 0 && missing.length === 0) {
    return <p className="text-base text-ink-muted">{t('caseDetails.empty')}</p>
  }
  const total = book ? items.reduce<number | null>((s, i) => { const p = itemPrice(i, book, items); return s == null || p == null ? null : s + p }, 0) : null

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
          const price = book ? itemPrice(item, book, items) : null
          const material = catalog ? materialOf(catalog, item.materialId) : null
          const sources = items.filter(o => canCopySettings(item, o))
          // A bar's items, and the bar an item is on (docs/PLAN-FRAMEWORK.md §5.5).
          const bar = isFramework(item)
          const under = bar ? items.filter(o => o.id !== item.id && !isFramework(o) && barIds(item).includes(o.id)) : []
          const onBar = bar ? null : items.find(b => b.id !== item.id && isFramework(b) && barIds(b).includes(item.id)) ?? null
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
                    {[item.too || t('caseDetails.noType'), item.materjal?.trim() || (material ? '' : t('caseDetails.noMaterial')), item.masina?.trim() || null]
                      .filter(Boolean).join(' · ')}
                  </p>
                  <p className="text-sm text-ink-soft">
                    {[
                      item.shade?.base ? t('caseDetails.shade', { shade: [item.shade.base, item.shade.incisal, item.shade.cervical].filter(Boolean).join(' / ') }) : null,
                      pontics.length ? t('caseDetails.pontics', { teeth: teethLabel(pontics) }) : null,
                      implants.length ? t('caseDetails.implants', { teeth: teethLabel(implants) }) : null,
                      // Method, implant system, connection, Ti base, scan body, design mode: typed ones as typed (2.4.2).
                      ...itemSpecParts(item),
                      item.cantilever ? t('caseEditor.cantilever') : null,
                      // Its own stump shade, glaze and texture (the item editor's More, "Same for all items" off).
                      item.finish?.dieShade ? t('caseDetails.stump', { shade: item.finish.dieShade }) : null,
                      item.finish?.glaze ? finishLabel(item.finish.glaze) : null,
                      item.finish?.texture ? finishLabel(item.finish.texture) : null,
                    ].filter(Boolean).join(' · ')}
                  </p>
                  {itemMissing(item, missing).length > 0 && (
                    <p className="text-sm font-semibold text-amber-700 flex items-center gap-1.5">
                      <WivoIcon name="missing" size={16} /> {t('caseDetails.itemMissing', { teeth: teethLabel(itemMissing(item, missing)) })}
                    </p>
                  )}
                  {/* The earlier work this item replaces, as the person confirmed it (caseHistory). */}
                  {replacedOf(item).map(r => (
                    <p key={`${r.jobId}:${r.itemId}`} className="text-sm text-ink-soft flex items-center gap-1.5" data-replaces={r.jobId}>
                      <History size={14} className="flex-shrink-0 text-ink-muted" aria-hidden="true" />
                      {t('caseHistory.replaces', { what: restorationLabel(r.restoration).toLocaleLowerCase(), job: r.jobCode || t('caseHistory.anEarlierJob'), teeth: teethLabel(r.teeth) })}
                    </p>
                  ))}
                  {bar && (
                    <p className={`text-sm ${under.length ? 'text-ink-soft' : 'font-semibold text-amber-700'}`} data-bar-under={item.id}>
                      {under.length
                        ? t('framework.under', { items: under.map(o => `${restorationLabel(o.restoration ?? 'other')} ${teethLabel(teethOf(o))}`).join(', ') })
                        : t('framework.onNoItem')}
                    </p>
                  )}
                  {onBar && (
                    <p className="text-sm text-ink-soft flex items-center gap-1.5" data-on-bar={onBar.id}>
                      <span className="w-4 h-1.5 rounded-full flex-shrink-0" style={{ background: colorOf(onBar.id) }} aria-hidden="true" />
                      {t('framework.onBar', { teeth: teethLabel(teethOf(onBar)) })}
                    </p>
                  )}
                  {item.note && <p className="text-sm text-ink-soft italic">{item.note}</p>}
                </div>
                {book && (
                  <span className="text-base font-bold tabular-nums text-ink whitespace-nowrap">{price != null ? money(price) : '—'}</span>
                )}
              </div>
              {(stepsOf?.(item.id) ?? steps ?? []).length > 0 && (
                <ol className="flex flex-wrap items-center gap-1" aria-label={t('caseDetails.steps')}>
                  {(stepsOf?.(item.id) ?? steps ?? []).map((s, i) => (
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
                  {bar && onEditBar && (
                    <button type="button" onClick={() => onEditBar(item.id)} data-edit-bar={item.id}
                      className={`min-h-[36px] px-3 rounded-lg border border-ink-faint/40 text-sm text-ink hover:border-accent flex items-center gap-1.5 ${FOCUS_RING}`}>
                      <WivoIcon name="bar" size={14} /> {t('framework.editBar')}
                    </button>
                  )}
                  {sources.length > 0 && (
                    <div className="relative" ref={copyFor === item.id ? menuRef : undefined}>
                      {/* "Copy", the whole "Copy from…" as its name and tooltip: "Kopeeri tööst…" read as cut off (Kevin, 2026-12-01). */}
                      <button type="button" aria-haspopup="menu" aria-expanded={copyFor === item.id} onClick={() => setCopyFor(s => (s === item.id ? null : item.id))}
                        aria-label={t('caseChart.copyFrom')} title={t('caseChart.copyFrom')}
                        className={`min-h-[36px] px-3 rounded-lg border border-ink-faint/40 text-sm text-ink hover:border-accent flex items-center gap-1.5 ${FOCUS_RING}`}>
                        <Copy size={14} aria-hidden="true" /> {t('caseChart.copy')}
                      </button>
                      {copyFor === item.id && (
                        <div role="menu" aria-label={t('caseChart.copyFrom')} className="absolute z-30 mt-1 card p-1.5 min-w-[240px] shadow-panel"
                          onKeyDown={e => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); setCopyFor(null) } }}>
                          {sources.map(o => {
                            const what = `${teethLabel(teethOf(o)) || '—'} · ${restorationLabel(o.restoration ?? 'other')}`
                            return (
                              <button key={o.id} type="button" role="menuitem" data-copy-from={o.id}
                                onClick={() => {
                                  onCopyFrom?.(item.id, o.id)
                                  setCopyFor(null)
                                  setCopied({ id: item.id, text: t('caseDetails.copied', { from: what }) })
                                }}
                                className="w-full min-h-[36px] px-3 flex items-center gap-2 rounded-lg text-left text-sm text-ink hover:bg-bg-sidebar focus:bg-bg-sidebar outline-none">
                                <span className="w-2.5 h-2.5 rounded-full flex-shrink-0" style={{ background: colorOf(o.id) }} aria-hidden="true" />
                                <span className="tabular-nums font-semibold">{teethLabel(teethOf(o)) || '—'}</span>
                                <span className="min-w-0 break-words text-ink-muted">{restorationLabel(o.restoration ?? 'other')}{o.materjal ? `, ${o.materjal}` : ''}</span>
                              </button>
                            )
                          })}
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
              {!readOnly && (
                <p role="status" aria-live="polite" className="text-sm font-semibold text-emerald-700 empty:hidden">
                  {copied?.id === item.id ? copied.text : ''}
                </p>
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
