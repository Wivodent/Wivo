/**
 * A case order (Wivo order v3) as it was sent: the mouth map, read only, in
 * the items' colours, and each item with its kind, teeth, work type, options,
 * pontics, implants, shade, material and note, and its price where one is
 * known. The same view on both sides (the canvas boards NetworkClient and
 * NetworkInbox, 2026-11-30): the client's order page and the clinic's inbox.
 *
 * Only what the order itself says: never the clinic's steps, who does them or
 * what is paid. Imported by app.wivodent.com: every key it uses is in all four
 * Network languages (shared/i18n/networkLanguages).
 */
import { useMemo } from 'react'
import { ITEM_COLORS, chartTeeth, implantsOf, ponticsOf, restorationLabel, teethLabel, teethOf } from '@shared/case'
import type { OrderItemV3, WivoOrderV3 } from '@shared/network/order'
import { CaseChart } from '../NewJobWizard/case/CaseChart'
import { WivoIcon } from '../icons/WivoIcon'
import { RESTORATION_ICON } from '../NewJobWizard/case/restorationIcons'
import { orderCase, priceAmount } from '../../lib/orderView'
import { t } from '@/lib/i18n'

export function CaseOrderView({ order, toothChart, optionNames, prices, title, footer }: {
  order: WivoOrderV3
  toothChart: 28 | 32
  /** The names of an item's chosen options, in whoever's words reads it. */
  optionNames: (item: OrderItemV3) => string[]
  /** Each item's price, in the items' order, or null when they are not known one by one. */
  prices?: readonly (number | null)[] | null
  title?: string
  /** Under the items: the total, a discount line (the clinic). */
  footer?: React.ReactNode
}) {
  const kase = useMemo(() => orderCase(order), [order])
  const colors = useMemo(() => new Map(kase.items.map((i, n) => [i.id, ITEM_COLORS[n % ITEM_COLORS.length] as string])), [kase])
  const chart = chartTeeth(toothChart, kase)
  const none = () => {}
  return (
    <section className="card space-y-3 rounded-2xl p-4" aria-label={title ?? t('networkCase.yourCase')}>
      <p className="text-sm font-bold">{title ?? t('networkCase.yourCase')}</p>
      <div className="lg:grid lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)] lg:items-start lg:gap-4">
        <div className="overflow-x-auto">
          <CaseChart kase={kase} colors={colors} selection={[]} anchor={null} activeId={null} mirror={false} readOnly
            minWidth={320} chart={chart} onTooth={none} onSweep={none} onMenu={none} />
        </div>
        <ul className="mt-3 space-y-2 lg:mt-0">
          {kase.items.map((item, n) => {
            const src = order.items[n]
            const price = prices?.[n]
            const details = [
              ponticsOf(item).length > 0 ? t('caseDetails.pontics', { teeth: teethLabel(ponticsOf(item)) }) : null,
              implantsOf(item).length > 0 ? t('caseDetails.implants', { teeth: teethLabel(implantsOf(item)) }) : null,
              src?.shade ? t('caseDetails.shade', { shade: src.shade }) : null,
              src?.material || null,
              ...(src ? optionNames(src) : []),
            ].filter(Boolean)
            return (
              <li key={item.id} className="flex gap-2 rounded-xl border border-ink-faint/20 p-2.5">
                <span className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-lg text-white" style={{ background: colors.get(item.id) }} aria-hidden="true">
                  <WivoIcon name={RESTORATION_ICON[item.restoration ?? 'other']} size={18} />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="flex items-start justify-between gap-2 text-base font-bold">
                    <span className="min-w-0">{restorationLabel(item.restoration ?? 'other')} <span className="font-semibold text-ink-muted">· {teethLabel(teethOf(item))}</span></span>
                    {price != null && <span className="shrink-0 tabular-nums">{priceAmount(price)} €</span>}
                  </p>
                  <p className="text-sm text-ink-soft">{item.too}</p>
                  {details.length > 0 && <p className="text-sm text-ink-muted">{details.join(' · ')}</p>}
                  {src?.note && <p className="text-sm italic text-ink-soft">{src.note}</p>}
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
