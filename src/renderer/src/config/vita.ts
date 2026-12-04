/**
 * The shades a picker offers (Kevin, 2026-12-04): VITA classical's families,
 * the bleached 0M1-0M3 first and apart from B, so a lab order never mixes
 * them up. One table for the pickers and the smile illustration
 * (shared/smile/shade.ts): the swatch is the illustration's colour, through
 * the same display brightness (faces.json `display`).
 *
 * A2.5 is not a VITA classical tab and is no longer offered; an order that
 * has it still shows it, as typed (a custom shade).
 */
import { SHADE_FAMILIES, shadeHex, type ShadeFamily } from '@shared/smile'
import { t } from '@/lib/i18n'
import { SHADE_DISPLAY } from '@/components/TreatmentPlan/smile/faceData'

export interface VitaShade {
  code: string
  group: ShadeFamily
  /** Approximate tooth colour for the swatch chip. */
  hex: string
}

export const VITA_GROUPS: readonly ShadeFamily[] = SHADE_FAMILIES.map(f => f.family)

export const VITA_SHADES: VitaShade[] = SHADE_FAMILIES.flatMap(f => f.shades.map(code => ({ code, group: f.family, hex: shadeHex(code, SHADE_DISPLAY) })))

/** A group's name on a tab or a list: "Bleached 0M", "Group A". */
export function shadeGroupLabel(g: ShadeFamily): string {
  return g === '0M' ? t('wizard.bleachedGroup') : `${t('wizard.group')} ${g}`
}
