/**
 * A case order as its client sent it (Kevin, 2026-11-30): the shared view
 * (components/Network/CaseOrderView) in the client's words, with the client's
 * catalogue naming the options and giving the clinic's tooth chart. Each
 * item's price only where the order's price is the catalogue's
 * (lib/clientOrderView itemEstimates). Never the clinic's steps, who does them
 * or what is paid (client_order_detail gives none of it).
 */
import type { CatalogueItem, WivoOrderV3, WivoOrderV4 } from '@shared/network/order'
import { CaseOrderView } from '../../components/Network/CaseOrderView'
import { chosenOptionLabels } from '../../lib/orderView'

export function ClientCaseView({ order, catalog, prices }: { order: WivoOrderV3 | WivoOrderV4; catalog: readonly CatalogueItem[]; prices?: readonly number[] | null }) {
  return (
    <CaseOrderView order={order} stacked toothChart={catalog.some(c => c.tooth_chart === 32) ? 32 : 28} prices={prices}
      optionNames={src => {
        const cat = catalog.find(c => c.name === src.work_type)
        return chosenOptionLabels(src.options ?? {}, (key, id) => cat?.groups.find(g => g.key === key)?.options.find(o => o.id === id)?.name)
      }} />
  )
}
