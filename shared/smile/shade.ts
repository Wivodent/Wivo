/**
 * Smile preview v1 (Kevin, 2026-12-04): a VITA shade's colour for the
 * illustration. APPROXIMATE, for an illustration only: a VITA shade is a
 * physical tab, published CIELAB values differ between studies by several
 * Delta E, and screens and paper are not calibrated. The picture carries the
 * label "not a shade match" for that reason (docs/PLAN-SMILE-PREVIEW.md 8.1).
 *
 * The values Kevin gave (L*, a*, b*): A1 80/0.5/13, A2 77/1.5/17, A3 74/2.5/21,
 * A3.5 71/3/24, B1 81/-0.5/9. The rest are filled in by eye around them,
 * following VITA classical's families (Kevin, 2026-12-04; the ladder test in
 * smile.test.ts holds each family to its description):
 *
 *   0M  bleached (0M1-0M3, the VITA 3D-MASTER bleached shades that extend the
 *       classical guide): near-neutral snow white, 0M1 the brightest, each
 *       step a little less bright and slightly greyer, almost no yellow. A
 *       family of its own, first, apart from B, so a lab order never mixes
 *       them up.
 *   A   reddish-brownish: a warm white getting darker and more yellow-brown.
 *   B   reddish-yellowish: B1 the lightest classical shade, B2-B4 clearly
 *       more yellow.
 *   C   greyish: lower chroma and darker (older, worn teeth).
 *   D   reddish-grey.
 *
 * Within a family the lightness falls with the number. A2.5 is not a VITA
 * classical tab and is not offered; the old BL1-BL4 (a first bleach scale)
 * are read as the nearest 0M (shadeCode), so a saved one still draws.
 *
 * Nothing here reads a colour from anything: the shade is what the doctor
 * set on an item or on the patient's mouth record.
 */

export interface Lab { L: number; a: number; b: number }

export type ShadeFamily = '0M' | 'A' | 'B' | 'C' | 'D'

/** The families in the order a picker and the ladder show them: bleached first. */
export const SHADE_FAMILIES: ReadonlyArray<{ family: ShadeFamily; shades: readonly string[] }> = [
  { family: '0M', shades: ['0M1', '0M2', '0M3'] },
  { family: 'A', shades: ['A1', 'A2', 'A3', 'A3.5', 'A4'] },
  { family: 'B', shades: ['B1', 'B2', 'B3', 'B4'] },
  { family: 'C', shades: ['C1', 'C2', 'C3', 'C4'] },
  { family: 'D', shades: ['D2', 'D3', 'D4'] },
]

export const SHADE_LAB: Readonly<Record<string, Lab>> = {
  '0M1': { L: 92, a: -0.6, b: 2.5 },
  '0M2': { L: 90, a: -0.5, b: 3 },
  '0M3': { L: 88, a: -0.4, b: 3.5 },
  A1: { L: 80, a: 0.5, b: 13 },
  A2: { L: 77, a: 1.5, b: 17 },
  A3: { L: 74, a: 2.5, b: 21 },
  'A3.5': { L: 71, a: 3, b: 24 },
  A4: { L: 67, a: 3.5, b: 26 },
  B1: { L: 81, a: -0.5, b: 9 },
  B2: { L: 78, a: 0, b: 14 },
  B3: { L: 74, a: 1.5, b: 22 },
  B4: { L: 72, a: 2, b: 25 },
  C1: { L: 75, a: 0, b: 12 },
  C2: { L: 71, a: 0.5, b: 15 },
  C3: { L: 68, a: 0.5, b: 16 },
  C4: { L: 63, a: 1.5, b: 18 },
  D2: { L: 74, a: 1, b: 13 },
  D3: { L: 71, a: 1.5, b: 17 },
  D4: { L: 70, a: 2, b: 19 },
}

/** The 19 codes the illustration knows, in the ladder's order (0M1 first, D4 last). */
export const SMILE_SHADES: readonly string[] = SHADE_FAMILIES.flatMap(f => f.shades)

/** A code's family; null for one the table does not have. */
export function shadeFamilyOf(code: string): ShadeFamily | null {
  return SHADE_FAMILIES.find(f => f.shades.includes(code))?.family ?? null
}

/** The natural shade when the mouth record has none (Kevin: A3). */
export const DEFAULT_NATURAL_SHADE = 'A3'

/** The first bleach scale, as the nearest bleached 0M: still drawn when saved, never offered. */
const OLD_BLEACH: Readonly<Record<string, string>> = { BL: '0M2', BL1: '0M1', BL2: '0M2', BL3: '0M3', BL4: '0M3' }

/**
 * A shade as the doctor typed or picked it, as the table's code: " a3,5 " is
 * A3.5, "om1" is 0M1 (a letter O for the zero), "BL2" is 0M2. Anything else: null.
 */
export function shadeCode(raw: string | null | undefined): string | null {
  if (!raw) return null
  const s = raw.trim().toUpperCase().replace(',', '.').replace(/\s+/g, '').replace(/^OM/, '0M')
  if (s in OLD_BLEACH) return OLD_BLEACH[s]
  return s in SHADE_LAB ? s : null
}

const D65 = { x: 0.95047, y: 1, z: 1.08883 }

/** CIELAB (D65) to linear-light sRGB, each 0..1 (clamped). */
export function labToLinear({ L, a, b }: Lab): [number, number, number] {
  const fy = (L + 16) / 116
  const fx = fy + a / 500
  const fz = fy - b / 200
  const inv = (t: number) => (t ** 3 > 0.008856 ? t ** 3 : (t - 16 / 116) / 7.787)
  const X = D65.x * inv(fx)
  const Y = D65.y * inv(fy)
  const Z = D65.z * inv(fz)
  const r = 3.2404542 * X - 1.5371385 * Y - 0.4985314 * Z
  const g = -0.969266 * X + 1.8760108 * Y + 0.041556 * Z
  const bl = 0.0556434 * X - 0.2040259 * Y + 1.0572252 * Z
  const c = (v: number) => Math.min(1, Math.max(0, v))
  return [c(r), c(g), c(bl)]
}

/** Linear light to an sRGB byte. */
export function toSrgbByte(v: number): number {
  const s = v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055
  return Math.round(Math.min(1, Math.max(0, s)) * 255)
}

/**
 * How the measured table is shown on a screen (Kevin, 2026-12-04): ONE
 * transform, the same for the chips and the picture, so they always match.
 *
 * The table above stays the measured VITA values. A screen shows them too
 * dark (0M1 looked like A1 should), so every shade is lifted toward white by
 * the same share of its distance to white, and its chroma scaled by the same
 * gentle factor; the hue is kept. Every shade is moved alike, so the order
 * and the families stay as the ladder test wants (it runs on the shown
 * values too).
 *
 *   lift  % of each shade's distance to white taken away (L* only):
 *         L' = L + lift/100 * (100 - L). 40 puts A1 at L* 88 and 0M1 at 95.2.
 *
 * Set by eye on the dev calibration screen ("Display brightness"), kept in
 * faces.json next to the calibration (`display`).
 */
export interface ShadeDisplay { lift: number }

export const DEFAULT_DISPLAY: Readonly<ShadeDisplay> = { lift: 40 }
/** The slider's range. */
export const DISPLAY_LIMITS: Readonly<Record<keyof ShadeDisplay, readonly [number, number]>> = { lift: [0, 70] }
/** The chroma's scaling per unit of lift: at a lift of 40, chroma x 0.9. */
export const CHROMA_PER_LIFT = 0.25

/** A display setting as read or sent: in range (one decimal); anything else the default. */
export function displayOf(v: unknown): ShadeDisplay {
  const raw = v && typeof v === 'object' ? (v as Record<string, unknown>).lift : undefined
  const n = typeof raw === 'number' && Number.isFinite(raw) ? raw : DEFAULT_DISPLAY.lift
  const [lo, hi] = DISPLAY_LIMITS.lift
  return { lift: Math.round(Math.min(hi, Math.max(lo, n)) * 10) / 10 }
}

/** A measured colour as shown: lifted toward white, its chroma scaled, its hue kept. */
export function displayLab(l: Lab, d: ShadeDisplay = DEFAULT_DISPLAY): Lab {
  const k = d.lift / 100
  const c = 1 - CHROMA_PER_LIFT * k
  return { L: l.L + k * (100 - l.L), a: l.a * c, b: l.b * c }
}

/** A shade as shown (chip and picture); an unknown one is the default natural shade. */
export function shadeDisplayLab(code: string | null | undefined, d: ShadeDisplay = DEFAULT_DISPLAY): Lab {
  return displayLab(SHADE_LAB[shadeCode(code) ?? DEFAULT_NATURAL_SHADE], d)
}

/** A shade's linear-light colour as shown: the one Lab to sRGB conversion (the renderer's output encodes it once). */
export function shadeLinear(code: string | null | undefined, d: ShadeDisplay = DEFAULT_DISPLAY): [number, number, number] {
  return labToLinear(shadeDisplayLab(code, d))
}

/** "#e9dcc0": a shade's sRGB colour as shown, for a chip. */
export function shadeHex(code: string | null | undefined, d: ShadeDisplay = DEFAULT_DISPLAY): string {
  return '#' + shadeLinear(code, d).map(v => toSrgbByte(v).toString(16).padStart(2, '0')).join('')
}

/** The incisal third without its own shade: the base a little darker, greyer and bluer (translucent enamel). */
export const incisalOf = (l: Lab): Lab => ({ L: l.L - 6, a: l.a - 1, b: l.b - 8 })
/** The cervical third without its own shade: the base a little darker, warmer and more saturated. */
export const cervicalOf = (l: Lab): Lab => ({ L: l.L - 3, a: l.a + 1.5, b: l.b + 5 })
