/**
 * A case shown, never edited: the mouth map, read only, in the items' colours
 * (bridges and pontics, implants, missing teeth), and each item with its kind,
 * teeth, work type, details, note and price where one is known. One view
 * wherever a case is only looked at: a Network order on both sides
 * (CaseOrderView) and the job page's Mouth map (JobMouthMap).
 *
 * Imported by app.wivodent.com: every key it uses is in all four Network
 * languages (shared/i18n/networkLanguages).
 */
import { useMemo, type ReactNode } from 'react'
import { ITEM_COLORS, chartTeeth, restorationLabel, teethLabel, teethOf, type CaseItem, type CaseState } from '@shared/case'
import { CaseChart } from '../NewJobWizard/case/CaseChart'
import { WivoIcon } from '../icons/WivoIcon'
import { RESTORATION_ICON } from '../NewJobWizard/case/restorationIcons'
import { priceAmount } from '../../lib/orderView'
import { t } from '@/lib/i18n'

/** What an item's line says besides its kind and teeth. */
export interface CaseMapRow {
  /** The work type. */
  type?: string | null
  /** Pontics, implants, shade, material, options …, joined with " · ". */
  details: string[]
  note?: string | null
  price?: number | null
}

export function CaseMapView({ kase, toothChart, row, title, footer, card = true, noGroupLegend = false, fill = false, stacked = false }: {
  kase: CaseState
  toothChart: 28 | 32
  row: (item: CaseItem, n: number) => CaseMapRow
  title: string
  /** Under the items: the total, a discount line (the clinic). */
  footer?: ReactNode
  /** In a card of its own (an order page); false inside a dialog that is one. */
  card?: boolean
  /** No incisor / canine legend under the map: the items beside it are the legend (the job page, as the patient card). */
  noGroupLegend?: boolean
  /**
   * Fills a dialog of fixed height (the job page's Mouth map, Kevin
   * 2026-12-02): on a wide screen the map takes about 60% of the width and
   * all of the height, the items beside it scroll on their own; on a phone
   * the map is full width and the items under it.
   */
  fill?: boolean
  /** The items under the map at any width: the view stands in a column too narrow for both side by side (Wivo Network). */
  stacked?: boolean
}) {
  const colors = useMemo(() => new Map(kase.items.map((i, n) => [i.id, ITEM_COLORS[n % ITEM_COLORS.length] as string])), [kase])
  const chart = chartTeeth(toothChart, kase)
  const none = () => {}
  return (
    <section className={`${card ? 'card rounded-2xl p-4 ' : ''}space-y-3${fill ? ' lg:flex lg:min-h-0 lg:flex-1 lg:flex-col' : ''}`} aria-label={title}>
      <p className="text-sm font-bold">{title}</p>
      <div className={fill
        ? 'lg:grid lg:min-h-0 lg:flex-1 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] lg:grid-rows-[minmax(0,1fr)] lg:gap-6'
        : stacked ? 'space-y-3' : 'lg:grid lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)] lg:items-start lg:gap-4'}>
        {/* No overflow here: an overflow-x of auto makes overflow-y auto too, and
            the map (MouthMap useAvailableHeight) would fit itself to this box,
            which is only as tall as the map: it shrank to its 380 px floor,
            ~280 px wide (2026-12-02). The square chart scrolls sideways itself. */}
        <div className="min-w-0">
          <CaseChart kase={kase} colors={colors} selection={[]} anchor={null} activeId={null} mirror={false} readOnly
            minWidth={320} chart={chart} onTooth={none} onSweep={none} onMenu={none} noGroupLegend={noGroupLegend} />
        </div>
        <ul className={`mt-3 space-y-2${stacked ? '' : ' lg:mt-0'}${fill ? ' lg:overflow-y-auto lg:pr-1' : ''}`}>
          {kase.items.map((item, n) => {
            const r = row(item, n)
            const details = r.details.filter(Boolean)
            return (
              <li key={item.id} className="flex gap-2 rounded-xl border border-ink-faint/20 p-2.5">
                <span className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-lg text-white" style={{ background: colors.get(item.id) }} aria-hidden="true">
                  <WivoIcon name={RESTORATION_ICON[item.restoration ?? 'other']} size={18} />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="flex items-start justify-between gap-2 text-base font-bold">
                    <span className="min-w-0">{restorationLabel(item.restoration ?? 'other')} <span className="font-semibold text-ink-muted">· {teethLabel(teethOf(item))}</span></span>
                    {r.price != null && <span className="shrink-0 tabular-nums">{priceAmount(r.price)} €</span>}
                  </p>
                  {r.type && <p className="text-sm text-ink-soft">{r.type}</p>}
                  {details.length > 0 && <p className="text-sm text-ink-muted">{details.join(' · ')}</p>}
                  {r.note && <p className="text-sm italic text-ink-soft">{r.note}</p>}
                </div>
              </li>
            )
          })}
        </ul>
      </div>
      {footer}
    </section>
  )
}
