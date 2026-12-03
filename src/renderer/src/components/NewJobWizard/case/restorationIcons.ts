/** Each kind of restoration's icon (components/icons). Its own module: the Network form draws it without the clinic's panels. */
import type { Restoration } from '@shared/case'
import type { IconKey } from '@/components/icons/WivoIcon'

export const RESTORATION_ICON: Record<Restoration, IconKey> = {
  crown: 'crown', partial_crown: 'partial_crown', inlay: 'inlay', onlay: 'onlay', veneer: 'veneer', temporary: 'temporary',
  bridge: 'bridge', implant_crown: 'implant_crown', implant_bridge: 'bridge', bar: 'bar', framework: 'bar', night_guard: 'guard', splint: 'guard',
  surgical_guide: 'surgical_guide', tray: 'tray', denture_full: 'denture_full', denture_partial: 'denture_partial',
  wax_up: 'wax_up', smile_design: 'veneer', other: 'crown',
}
