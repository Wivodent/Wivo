/**
 * A work type's options as choices, with no store behind them (pure): what a
 * type offers, group by group, and what pressing one option does. The item
 * editor's buttons (OptionGroupButtons) and the tooth menu's toggles both use
 * these. Kept apart from the buttons so the Wivo Network's tooth menu does not
 * bring in the clinic's settings.
 */
import type { WorkOption, WorkOptionGroup } from '@shared/pricing/workOptions'
import type { WorkType } from '@shared/pricing/workTypes'

/** What a type offers, group by group: each group, what is chosen in it, and its options. */
export type OfferedOptions = { group: WorkOptionGroup; chosen: string[]; options: WorkOption[] }[]

/** A group's choice after pressing one of its options: pick-any toggles it; pick-one takes it, or, pressed again, none. */
export function pressOption(value: Record<string, string[]> | null | undefined, g: Pick<WorkOptionGroup, 'key' | 'mitu'>, id: string): Record<string, string[]> {
  const chosen = value?.[g.key] ?? []
  const on = chosen.includes(id)
  const ids = g.mitu ? (on ? chosen.filter(x => x !== id) : [...chosen, id]) : (on ? [] : [id])
  const forType = { ...(value ?? {}) }
  if (ids.length > 0) forType[g.key] = ids
  else delete forType[g.key]
  return forType
}

/** The options a type offers, group by group, from the clinic's library: an archived one only when already chosen. */
export function offeredOptions(type: WorkType | undefined, library: ReadonlyMap<string, WorkOption>, value: Record<string, string[]> | null | undefined): OfferedOptions {
  return (type?.valikuGrupid ?? []).filter(g => g.valikud.length > 0).map(g => {
    const chosen = value?.[g.key] ?? []
    const options = g.valikud
      .map(id => library.get(id))
      .filter((o): o is WorkOption => !!o && (!o.arhiivis || chosen.includes(o.id)))
    return { group: g, chosen, options }
  }).filter(x => x.options.length > 0)
}
