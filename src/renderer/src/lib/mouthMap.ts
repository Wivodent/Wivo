/**
 * The mouth map's artwork (scripts/mouth-map.py cuts it from docs/design/):
 * the gum (gum/32: every socket; gum/28: the wisdom teeth's sockets filled)
 * and every tooth (teeth/<fdi>, the same in both) as transparent PNGs, @1x
 * and @2x, and
 * layout.json, which says where each tooth sits on the map (centred on its
 * socket in the gum), its outline (for the hit area and the drawn outlines),
 * its socket, where its FDI number goes (on the arch's outward normal), and
 * where neighbouring teeth meet (bridge connectors).
 *
 * Two layouts: 28 (no wisdom teeth) and 32 (shared/case/teeth chartTeeth).
 * 28 is 32 without 18, 28, 38, 48: every other tooth is where it is in 32,
 * the same size, so showing the wisdom teeth moves nothing.
 */
import layoutJson from '../assets/mouthmap/layout.json'

const urls = import.meta.glob('../assets/mouthmap/*/*.png', { eager: true, query: '?url', import: 'default' }) as Record<string, string>

export interface MapTooth {
  x: number; y: number; w: number; h: number
  /** Its centre: on its socket's centre (the script moves every tooth there). */
  cx: number; cy: number
  /** The outline in the tooth's own box, 0–1. */
  poly: [number, number][]
  /** Its socket in the gum, found in the picture: centre and radius. */
  sx: number; sy: number; sr: number
  /** The arch's outward normal at the tooth (unit). */
  nx: number; ny: number
  /** Where its number goes: on that normal, outside the tooth. */
  lx: number; ly: number
}

export interface MapLayout {
  /** The canvas: the artwork with a margin round it for the numbers. */
  size: number
  /** Where the gum goes: [x, y, w, h]. */
  gum: [number, number, number, number]
  teeth: Record<string, MapTooth>
  /** "a-b" (a < b) → where those two teeth meet. */
  contacts: Record<string, [number, number]>
}

export const MAP_LAYOUTS = layoutJson as unknown as Record<'28' | '32', MapLayout>

const url = (layout: 28 | 32, name: string, scale: 1 | 2): string =>
  urls[name === 'gum' ? `../assets/mouthmap/gum/${layout}@${scale}x.png` : `../assets/mouthmap/teeth/${name}@${scale}x.png`] ?? ''

/** A picture of the layout's gum or a tooth, with its @2x for sharp screens. */
export function mapImage(layout: 28 | 32, name: string): { src: string; srcSet: string } {
  const one = url(layout, name, 1)
  const two = url(layout, name, 2)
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
