/**
 * An option's items as the smile illustration reads them (shared/smile
 * smileTeeth): the teeth, the mark and kind of restoration from the price
 * list's service (the item's own case item first), the shade unless it is
 * "Decide later", and whether the service is ticked "Whitening".
 */
import type { PublicService } from '@shared/portal/publicService'
import type { SmileItem } from '@shared/smile'
import type { OptionDraft } from '../planDraft'

export function smileItemsOf(option: OptionDraft | undefined, services: readonly PublicService[] | ReadonlyMap<string, PublicService>): SmileItem[] {
  const byId = services instanceof Map ? services : new Map((services as readonly PublicService[]).map(s => [s.id, s]))
  return (option?.items ?? []).map(item => {
    const plan = byId.get(item.service_id)?.raviplaan
    return {
      teeth: item.teeth,
      arch: item.arch,
      mark: plan?.marks ?? 'restoration',
      restoration: item.case_item?.restoration ?? plan?.restoration ?? null,
      shade: item.shade_later ? null : item.shade,
      // The incisal and cervical thirds (sql/204), when the doctor gave them.
      incisal: item.shade_later ? null : item.shade_incisal ?? null,
      cervical: item.shade_later ? null : item.shade_cervical ?? null,
      whitening: !!plan?.valgendus,
    }
  })
}
