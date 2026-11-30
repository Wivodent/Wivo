/**
 * A case order as its client sent it (Kevin, 2026-11-30): the mouth map, read
 * only, in the items' colours, and each item with its kind, teeth, work type,
 * options, pontics, implants, shade, material and note. Only what the client
 * itself sent: never the clinic's steps, who does them or what is paid
 * (client_order_detail gives none of it).
 */
import { useMemo } from 'react'
import { ITEM_COLORS, chartTeeth, implantsOf, ponticsOf, restorationLabel, teethLabel, teethOf } from '@shared/case'
import type { CatalogueItem, WivoOrderV3 } from '@shared/network/order'
import { CaseChart } from '../../components/NewJobWizard/case/CaseChart'
import { WivoIcon } from '../../components/icons/WivoIcon'
import { RESTORATION_ICON } from '../../components/NewJobWizard/case/restorationIcons'
import { chosenOptionLabels, orderCase } from '../../lib/orderView'
import { t } from '@/lib/i18n'

export function ClientCaseView({ order, catalog }: { order: WivoOrderV3; catalog: readonly CatalogueItem[] }) {
  const kase = useMemo(() => orderCase(order), [order])
  const colors = useMemo(() => new Map(kase.items.map((i, n) => [i.id, ITEM_COLORS[n % ITEM_COLORS.length] as string])), [kase])
  const chart = chartTeeth(catalog.some(c => c.tooth_chart === 32) ? 32 : 28, kase)
  const none = () => {}
  return (
    <section className="card space-y-3 rounded-2xl p-4" aria-label={t('networkCase.yourCase')}>
      <p className="text-sm font-bold">{t('networkCase.yourCase')}</p>
      <CaseChart kase={kase} colors={colors} selection={[]} anchor={null} activeId={null} mirror={false} readOnly
        minWidth={600} chart={chart} onTooth={none} onSweep={none} onMenu={none} />
      <ul className="space-y-2">
        {kase.items.map((item, n) => {
          const cat = catalog.find(c => c.name === item.too)
          const options = chosenOptionLabels(item.valikud ?? {}, (key, id) => cat?.groups.find(g => g.key === key)?.options.find(o => o.id === id)?.name)
          const src = order.items[n]
          const details = [
            ponticsOf(item).length > 0 ? t('caseDetails.pontics', { teeth: teethLabel(ponticsOf(item)) }) : null,
            implantsOf(item).length > 0 ? t('caseDetails.implants', { teeth: teethLabel(implantsOf(item)) }) : null,
            src?.shade ? t('caseDetails.shade', { shade: src.shade }) : null,
            src?.material || null,
            ...options,
          ].filter(Boolean)
          return (
            <li key={item.id} className="flex gap-2">
              <span className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-lg text-white" style={{ background: colors.get(item.id) }} aria-hidden="true">
                <WivoIcon name={RESTORATION_ICON[item.restoration ?? 'other']} size={18} />
              </span>
              <div className="min-w-0">
                <p className="text-base font-bold">
                  {restorationLabel(item.restoration ?? 'other')} <span className="font-semibold text-ink-muted">· {teethLabel(teethOf(item))}</span>
                </p>
                <p className="text-sm text-ink-soft">{item.too}</p>
                {details.length > 0 && <p className="text-sm text-ink-muted">{details.join(' · ')}</p>}
                {src?.note && <p className="text-sm italic text-ink-soft">{src.note}</p>}
              </div>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
