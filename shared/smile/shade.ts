/**
 * Smile preview v1 (Kevin, 2026-12-04): a VITA shade's colour for the
 * illustration. APPROXIMATE, for an illustration only: a VITA shade is a
 * physical tab, published CIELAB values differ between studies by several
 * Delta E, and screens and paper are not calibrated. The picture carries the
 * label "not a shade match" for that reason (docs/PLAN-SMILE-PREVIEW.md 8.1).
 *
 * The values Kevin gave (L*, a*, b*): A1 80/0.5/13, A2 77/1.5/17, A3 74/2.5/21,
 * A3.5 71/3/24, B1 81/-0.5/9, BL 88/-0.5/4. The rest of VITA classical and
 * the BL steps are filled in by eye around them (each group's lightness
 * falling and its chroma rising with the number).
 *
 * Nothing here reads a colour from anything: the shade is what the doctor
 * set on an item or on the patient's mouth record.
 */

export interface Lab { L: number; a: number; b: number }

export const SHADE_LAB: Readonly<Record<string, Lab>> = {
  A1: { L: 80, a: 0.5, b: 13 },
  A2: { L: 77, a: 1.5, b: 17 },
  A3: { L: 74, a: 2.5, b: 21 },
  'A3.5': { L: 71, a: 3, b: 24 },
  A4: { L: 67, a: 3.5, b: 26 },
  B1: { L: 81, a: -0.5, b: 9 },
  B2: { L: 78, a: 0, b: 14 },
  B3: { L: 74, a: 1.5, b: 21 },
  B4: { L: 72, a: 2, b: 23 },
  C1: { L: 75, a: 0, b: 12 },
  C2: { L: 71, a: 0.5, b: 15 },
  C3: { L: 68, a: 0.5, b: 16 },
  C4: { L: 63, a: 1.5, b: 18 },
  D2: { L: 74, a: 1, b: 13 },
  D3: { L: 71, a: 1.5, b: 17 },
  D4: { L: 70, a: 1, b: 19 },
  BL1: { L: 90, a: -0.5, b: 3 },
  BL2: { L: 88, a: -0.5, b: 4 },
  BL3: { L: 86, a: -0.3, b: 6 },
  BL4: { L: 84, a: 0, b: 7 },
}

/** The codes the illustration knows, in the order a picker shows them. */
export const SMILE_SHADES = Object.keys(SHADE_LAB) as readonly string[]

/** The natural shade when the mouth record has none (Kevin: A3). */
export const DEFAULT_NATURAL_SHADE = 'A3'

/**
 * A shade as the doctor typed or picked it, as the table's code: " a3,5 " is
 * A3.5, "BL" is BL2 (Kevin's one bleach value). Anything else: null.
 */
export function shadeCode(raw: string | null | undefined): string | null {
  if (!raw) return null
  const s = raw.trim().toUpperCase().replace(',', '.').replace(/\s+/g, '')
  if (s === 'BL') return 'BL2'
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

/** A known shade's linear-light colour; an unknown one gets the default natural shade's. */
export function shadeLinear(code: string | null | undefined): [number, number, number] {
  return labToLinear(SHADE_LAB[shadeCode(code) ?? DEFAULT_NATURAL_SHADE])
}

/** "#e9dcc0": a shade's approximate sRGB colour, for a swatch. */
export function shadeHex(code: string | null | undefined): string {
  return '#' + shadeLinear(code).map(v => toSrgbByte(v).toString(16).padStart(2, '0')).join('')
}

/** A face picture's sclera (the white of the eye), CIELAB D65: measured once per face (scripts/smile-face-data.py). */
export interface Sclera { L: number; a: number; b: number }

/**
 * S1 (Kevin, 2026-12-04): each face is calibrated by its sclera, the whitest
 * thing in the photo. A1 is drawn a little below the sclera's lightness, in
 * the photo's white balance; every other shade keeps its own distance from
 * A1 (its Delta L*, a*, b* in the table). So A1 looks as white as the photo
 * allows, and A4 as much darker than A1 as the tabs are.
 */
export const A1_BELOW_SCLERA = 2
/** A healthy sclera under neutral light: a little pink and warm. The photo's cast is its sclera less this. */
export const NEUTRAL_SCLERA: Readonly<Sclera> = { L: 85, a: 4, b: 8 }
/** A face whose eyes could not be measured: the faces' typical sclera. */
export const DEFAULT_SCLERA: Readonly<Sclera> = { L: 72, a: 8.5, b: 10 }
/** The white balance moves a shade at most this far in a* and b*. */
const MAX_CAST = 6

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))

/** A shade as drawn on a face: A1 just below the sclera's lightness, the photo's cast added, the table's distances kept. */
export function faceShadeLab(code: string | null | undefined, sclera?: Sclera | null): Lab {
  const s = sclera ?? DEFAULT_SCLERA
  const tab = SHADE_LAB[shadeCode(code) ?? DEFAULT_NATURAL_SHADE]
  const dL = s.L - A1_BELOW_SCLERA - SHADE_LAB.A1.L
  const da = clamp(s.a - NEUTRAL_SCLERA.a, -MAX_CAST, MAX_CAST)
  const db = clamp(s.b - NEUTRAL_SCLERA.b, -MAX_CAST, MAX_CAST)
  return { L: clamp(tab.L + dL, 5, 98), a: tab.a + da, b: tab.b + db }
}

/** The incisal third without its own shade: the base a little darker, greyer and bluer (translucent enamel). */
export const incisalOf = (l: Lab): Lab => ({ L: l.L - 6, a: l.a - 1, b: l.b - 8 })
/** The cervical third without its own shade: the base a little darker, warmer and more saturated. */
export const cervicalOf = (l: Lab): Lab => ({ L: l.L - 3, a: l.a + 1.5, b: l.b + 5 })
