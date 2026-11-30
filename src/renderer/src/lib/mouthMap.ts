/**
 * The mouth map's artwork (scripts/mouth-map.py cuts it from docs/design/):
 * every tooth (teeth/<fdi>) at its own size and place in the designer's
 * arches, each arch's smooth gum (gum/upper, gum/lower) fitted under its
 * teeth, as transparent PNGs, @1x and @2x, and layout.json: where each tooth
 * and each gum goes on the map, each tooth's outline (for the hit area and
 * the drawn outlines), where its FDI number goes (on the arch's outward
 * normal), and where neighbouring teeth meet (bridge connectors).
 *
 * Two layouts: 28 (no wisdom teeth) and 32 (shared/case/teeth chartTeeth).
 * 28 is 32 without 18, 28, 38, 48: every other tooth and both gums are where
 * they are in 32, so showing the wisdom teeth moves nothing.
 */
import layoutJson from '../assets/mouthmap/layout.json'

const urls = import.meta.glob('../assets/mouthmap/*/*.png', { eager: true, query: '?url', import: 'default' }) as Record<string, string>

export interface MapTooth {
  x: number; y: number; w: number; h: number
  /** Its centre. */
  cx: number; cy: number
  /** The outline in the tooth's own box, 0–1. */
  poly: [number, number][]
  /** The arch's outward normal at the tooth (unit). */
  nx: number; ny: number
  /** Where its number goes: on that normal, outside the tooth. */
  lx: number; ly: number
}

export type Arch = 'upper' | 'lower'

export interface MapLayout {
  /** The map: gums, teeth and numbers with a margin round them. */
  width: number
  height: number
  /** Where each arch's gum goes: [x, y, w, h]. */
  gums: Record<Arch, [number, number, number, number]>
  /** Each gum's ridge centre line as fitted (the preview's debug view, the tests). */
  ridge: Record<Arch, [number, number][]>
  teeth: Record<string, MapTooth>
  /** "a-b" (a < b) → where those two teeth meet. */
  contacts: Record<string, [number, number]>
}

export const MAP_LAYOUTS = layoutJson as unknown as Record<'28' | '32', MapLayout>

/** "gum-upper", "gum-lower" or a tooth's number. */
const url = (name: string, scale: 1 | 2): string =>
  urls[name.startsWith('gum-') ? `../assets/mouthmap/gum/${name.slice(4)}@${scale}x.png` : `../assets/mouthmap/teeth/${name}@${scale}x.png`] ?? ''

/** A picture of a gum ("gum-upper", "gum-lower") or a tooth ("11"), with its @2x for sharp screens. */
export function mapImage(name: string): { src: string; srcSet: string } {
  const one = url(name, 1)
  const two = url(name, 2)
  return { src: two || one, srcSet: one && two ? `${one} 1x, ${two} 2x` : '' }
}

/** A tooth's group, for the colour of its number: incisors, canines, premolars, molars. */
export type ToothGroup = 'incisor' | 'canine' | 'premolar' | 'molar'
export function toothGroup(fdi: number): ToothGroup {
  const n = fdi % 10
  return n <= 2 ? 'incisor' : n === 3 ? 'canine' : n <= 5 ? 'premolar' : 'molar'
}

/** Readable on the map's light surface in Light and Contrast alike (≥ 4.5:1 on white). */
export const GROUP_COLOR: Record<ToothGroup, string> = {
  incisor: '#1d4ed8', canine: '#b45309', premolar: '#047857', molar: '#6d28d9',
}
