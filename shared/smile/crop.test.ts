/**
 * The smile picture's framing (Kevin, 2026-12-09): the lower face, no eyes,
 * relative to each face's mouth box, landscape about 4:3, never cut by the
 * picture's edge.
 */
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { CROP_LIMITS, DEFAULT_CROP, cropAspect, cropBox, cropOf, sameCrop } from './crop'

const FACES = (JSON.parse(readFileSync(join(__dirname, '..', '..', 'src/renderer/src/assets/smile/faces/faces.json'), 'utf8')) as {
  size: number; crop: unknown; faces: Record<string, { mouth: { left: number; right: number; top: number; bottom: number } }>
})

describe('the smile framing', () => {
  it('starts at 1.9 x the mouth width wide, 0.75 above and 0.7 below the mouth centre', () => {
    expect(DEFAULT_CROP).toEqual({ top: 75, bottom: 70, width: 190 })
    const mouth = { left: 100, right: 300, top: 250, bottom: 310 } // width 200, centre (200, 280)
    const b = cropBox(mouth, DEFAULT_CROP, 512)
    expect(b.w).toBeCloseTo(380)
    expect(b.h).toBeCloseTo(290)
    expect(b.x).toBeCloseTo(10)
    expect(b.y).toBeCloseTo(280 - 150)
    expect(cropAspect(DEFAULT_CROP)).toBeCloseTo(1.31, 2)
  })

  it('every one of the 36 faces: the frame is landscape about 4:3, inside the picture, and has the whole mouth and no eyes', () => {
    expect(Object.keys(FACES.faces)).toHaveLength(36)
    for (const [name, f] of Object.entries(FACES.faces)) {
      const b = cropBox(f.mouth, cropOf(FACES.crop), FACES.size)
      const mw = f.mouth.right - f.mouth.left
      expect(b.w / b.h, name).toBeGreaterThan(1.25)
      expect(b.w / b.h, name).toBeLessThan(1.4)
      expect(b.x, name).toBeGreaterThanOrEqual(0)
      expect(b.y, name).toBeGreaterThanOrEqual(0)
      expect(b.x + b.w, name).toBeLessThanOrEqual(FACES.size + 1e-6)
      expect(b.y + b.h, name).toBeLessThanOrEqual(FACES.size + 1e-6)
      expect(b.w, name).toBeCloseTo(1.9 * mw, 5)
      // The mouth is inside, with room on every side.
      expect(b.x, name).toBeLessThan(f.mouth.left)
      expect(b.x + b.w, name).toBeGreaterThan(f.mouth.right)
      expect(b.y, name).toBeLessThan(f.mouth.top)
      expect(b.y + b.h, name).toBeGreaterThan(f.mouth.bottom)
    }
  })

  it('a mouth near the picture\'s edge: the frame moves inside, keeping its size; a frame larger than the picture shrinks with its shape', () => {
    const edge = cropBox({ left: 0, right: 100, top: 20, bottom: 50 }, DEFAULT_CROP, 512)
    expect(edge.x).toBe(0)
    expect(edge.y).toBe(0)
    expect(edge.w).toBeCloseTo(190)
    const huge = cropBox({ left: 10, right: 410, top: 200, bottom: 260 }, DEFAULT_CROP, 512)
    expect(huge.w).toBeLessThanOrEqual(512)
    expect(huge.h).toBeLessThanOrEqual(512)
    expect(huge.w / huge.h).toBeCloseTo(cropAspect(DEFAULT_CROP), 5)
  })

  it('a saved framing is read back clamped; anything else is the default', () => {
    expect(cropOf(undefined)).toEqual(DEFAULT_CROP)
    expect(cropOf('x')).toEqual(DEFAULT_CROP)
    expect(cropOf({ top: 1000, bottom: -5, width: 'wide' })).toEqual({ top: CROP_LIMITS.top[1], bottom: CROP_LIMITS.bottom[0], width: DEFAULT_CROP.width })
    expect(cropOf({ top: 70.04, bottom: 65, width: 180 }).top).toBe(70)
    expect(sameCrop(cropOf(DEFAULT_CROP), DEFAULT_CROP)).toBe(true)
  })
})
