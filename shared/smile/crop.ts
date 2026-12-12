/**
 * The smile picture's framing (Kevin, 2026-12-09): no eyes. Every smile
 * picture (the builder, Present mode, the second screen, the PDF) shows the
 * lower face only, from about the middle of the nose to just below the chin,
 * landscape, about 4:3.
 *
 * Like the calibration, the frame is relative to each face's own mouth box, so
 * one setting fits every face (all in % of the mouth's width):
 *
 *   width   the frame's width
 *   top     from the mouth's centre up to the frame's top edge
 *   bottom  from the mouth's centre down to the frame's bottom edge
 *
 * The frame is centred on the mouth sideways. A face whose mouth sits near the
 * picture's edge gets the frame moved inside it, never cut. Set on the dev-only
 * calibration screen and kept in faces.json (config/smileCalibrate.ts).
 */
export interface SmileCrop { top: number; bottom: number; width: number }

export const DEFAULT_CROP: Readonly<SmileCrop> = { top: 75, bottom: 70, width: 190 }

/** The sliders' ranges; a value outside is clamped, one that is not a number is the default. */
export const CROP_LIMITS: Readonly<Record<keyof SmileCrop, readonly [number, number]>> = {
  top: [40, 140], bottom: [40, 140], width: [120, 300],
}

export function cropOf(v: unknown): SmileCrop {
  const o = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>
  const one = (k: keyof SmileCrop): number => {
    const raw = o[k]
    const n = typeof raw === 'number' && Number.isFinite(raw) ? raw : DEFAULT_CROP[k]
    const [lo, hi] = CROP_LIMITS[k]
    return Math.round(Math.min(hi, Math.max(lo, n)) * 10) / 10
  }
  return { top: one('top'), bottom: one('bottom'), width: one('width') }
}

export const sameCrop = (a: SmileCrop, b: SmileCrop): boolean => a.top === b.top && a.bottom === b.bottom && a.width === b.width

/** The frame's width over its height (4:3 is 1.33). */
export const cropAspect = (c: SmileCrop): number => c.width / (c.top + c.bottom)

export interface CropBox { x: number; y: number; w: number; h: number }

/**
 * The frame in the picture's own pixels (the faces are `size` wide and high):
 * by the face's mouth box, kept inside the picture (shrunk, with its shape, only
 * if it is larger than the picture).
 */
export function cropBox(mouth: { left: number; right: number; top: number; bottom: number }, crop: SmileCrop, size: number): CropBox {
  const mw = mouth.right - mouth.left
  let w = (crop.width / 100) * mw
  let h = ((crop.top + crop.bottom) / 100) * mw
  const fit = Math.min(1, size / w, size / h)
  w *= fit
  h *= fit
  const cx = (mouth.left + mouth.right) / 2
  const cy = (mouth.top + mouth.bottom) / 2
  const x = Math.min(size - w, Math.max(0, cx - w / 2))
  const y = Math.min(size - h, Math.max(0, cy - (crop.top / 100) * mw * fit))
  return { x, y, w, h }
}
