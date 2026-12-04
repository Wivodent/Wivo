/**
 * A face's hand calibration (S2, Kevin 2026-12-04), set on the dev-only
 * calibration screen (npm run smile:calibrate) and kept in faces.json:
 *
 *   scale  the teeth's size, times the size the mouth's width gives
 *   x      the teeth left or right, in pixels of the 512 picture
 *   lip    the upper lip's line, up or down, in pixels: the teeth hang from it
 *          and its shadow starts there
 *   y      the teeth up or down from the lip line, in pixels
 */
export interface FaceTune { scale: number; x: number; y: number; lip: number }

export const NO_TUNE: Readonly<FaceTune> = { scale: 1, x: 0, y: 0, lip: 0 }

/** The sliders' ranges; a value outside is clamped, one that is not a number is none. */
export const TUNE_LIMITS: Readonly<Record<keyof FaceTune, readonly [number, number]>> = {
  scale: [0.75, 1.3], x: [-40, 40], y: [-40, 40], lip: [-30, 30],
}

/** A tune as read or sent: numbers in range (two decimals at most), anything else the default. */
export function tuneOf(v: unknown): FaceTune {
  const o = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>
  const one = (k: keyof FaceTune): number => {
    const raw = o[k]
    const n = typeof raw === 'number' && Number.isFinite(raw) ? raw : NO_TUNE[k]
    const [lo, hi] = TUNE_LIMITS[k]
    return Math.round(Math.min(hi, Math.max(lo, n)) * 100) / 100
  }
  return { scale: one('scale'), x: one('x'), y: one('y'), lip: one('lip') }
}
