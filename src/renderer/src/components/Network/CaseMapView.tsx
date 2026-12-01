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

export function CaseMapView({ kase, toothChart, row, title, footer, card = true, noGroupLegend = false }: {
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
}) {
  const colors = useMemo(() => new Map(kase.items.map((i, n) => [i.id, ITEM_COLORS[n % ITEM_COLORS.length] as string])), [kase])
  const chart = chartTeeth(toothChart, kase)
  const none = () => {}
  return (
    <section className={`${card ? 'card rounded-2xl p-4 ' : ''}space-y-3`} aria-label={title}>
      <p className="text-sm font-bold">{title}</p>
      <div className="lg:grid lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)] lg:items-start lg:gap-4">
        <div className="overflow-x-auto">
          <CaseChart kase={kase} colors={colors} selection={[]} anchor={null} activeId={null} mirror={false} readOnly
            minWidth={320} chart={chart} onTooth={none} onSweep={none} onMenu={none} noGroupLegend={noGroupLegend} />
        </div>
        <ul className="mt-3 space-y-2 lg:mt-0">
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
