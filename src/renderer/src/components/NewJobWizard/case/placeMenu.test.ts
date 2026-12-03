/**
 * The tooth menu always fits the window (2.4.2): it used to be kept above
 * `window height - 420` while it is up to twice that tall, so near the bottom
 * its lower half (Missing included) was off the screen.
 */
import { describe, expect, it } from 'vitest'
import { placeMenu } from './ToothMenu'

const fits = (p: { top: number; maxHeight: number }, height: number, vh: number) =>
  p.top >= 8 && p.top + Math.min(height, p.maxHeight) <= vh - 8

describe('placeMenu', () => {
  it('below and right of the point when it fits', () => {
    expect(placeMenu({ x: 100, y: 100, width: 260, height: 400, vw: 1280, vh: 800 })).toEqual({ left: 100, top: 100, maxHeight: 784 })
  })

  it('a right-click near the bottom flips the menu up, wholly on screen', () => {
    const p = placeMenu({ x: 100, y: 760, width: 260, height: 500, vw: 1280, vh: 800 })
    expect(p.top).toBe(260)
    expect(fits(p, 500, 800)).toBe(true)
  })

  it('too tall for either side: against the edge, and never taller than the window (it scrolls)', () => {
    const p = placeMenu({ x: 100, y: 400, width: 260, height: 1400, vw: 1280, vh: 800 })
    expect(p.maxHeight).toBe(784)
    expect(p.top).toBe(8)
    expect(fits(p, 1400, 800)).toBe(true)
  })

  it('the old clamp is gone: a 760 px menu clicked at 700 px on an 800 px window fits', () => {
    for (const y of [10, 300, 500, 700, 795]) expect(fits(placeMenu({ x: 0, y, width: 260, height: 760, vw: 1280, vh: 800 }), 760, 800)).toBe(true)
  })

  it('near the right edge it opens to the left', () => {
    expect(placeMenu({ x: 1200, y: 100, width: 260, height: 300, vw: 1280, vh: 800 }).left).toBe(940)
  })

  it('under the text size zoom (125 %) it works in the menu\'s own pixels', () => {
    // Window 1000 x 800 screen px = 800 x 640 menu px; the click at 790 screen px is 632.
    const p = placeMenu({ x: 100, y: 790, width: 260, height: 500, vw: 1000, vh: 800, zoom: 1.25 })
    expect(p.top).toBe(132)
    expect(p.maxHeight).toBe(624)
    expect(fits(p, 500, 640)).toBe(true)
  })
})
