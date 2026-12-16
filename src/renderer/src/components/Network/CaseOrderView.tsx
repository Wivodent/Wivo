/**
 * A case order (Wivo order v3, or v4 with a shared bar) as it was sent: the mouth map, read only, in
 * the items' colours, and each item with its kind, teeth, work type, options,
 * pontics, implants, shade, material and note, and its price where one is
 * known. The same view on both sides (the canvas boards NetworkClient and
 * NetworkInbox, 2026-11-30): the client's order page and the clinic's inbox;
 * drawn by CaseMapView, as the job page's Mouth map is.
 *
 * Only what the order itself says: never the clinic's steps, who does them or
 * what is paid. Imported by app.wivodent.com: every key it uses is in all four
 * Network languages (shared/i18n/networkLanguages).
 */
import { useMemo } from 'react'
import { implantsOf, ponticsOf, teethLabel } from '@shared/case'
import type { OrderItemV3, WivoOrderV3, WivoOrderV4 } from '@shared/network/order'
import { orderCase } from '../../lib/orderView'
import { barRead, barReadText } from '../JobDetail/frameworkRead'
import { CaseMapView } from './CaseMapView'
import { t } from '@/lib/i18n'

export function CaseOrderView({ order, toothChart, optionNames, prices, title, footer, stacked }: {
  /** The items under the map at any width (CaseMapView). */
  stacked?: boolean
  order: WivoOrderV3 | WivoOrderV4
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
  return (
    <CaseMapView kase={kase} toothChart={toothChart} stacked={stacked} title={title ?? t('networkCase.yourCase')} footer={footer}
      row={(item, n) => {
        const src = order.items[n]
        return {
          type: item.too,
          details: [
            // A shared bar (v4, sql/191): its span and what it is under; an item on one: "On the bar 15–11".
            (() => { const r = barRead(kase.items, item); return r ? barReadText(r) : '' })(),
            ponticsOf(item).length > 0 ? t('caseDetails.pontics', { teeth: teethLabel(ponticsOf(item)) }) : '',
            implantsOf(item).length > 0 ? t('caseDetails.implants', { teeth: teethLabel(implantsOf(item)) }) : '',
            src?.shade ? t('caseDetails.shade', { shade: src.shade }) : '',
            src?.material || '',
            ...(src ? optionNames(src) : []),
          ],
          note: src?.note,
          price: prices?.[n] ?? null,
        }
      }} />
  )
}
