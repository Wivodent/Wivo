import { describe, expect, it } from 'vitest'
import { smoothPath } from './OverviewParts'

/** Every y in the path (points and control points). */
const ys = (d: string) => [...d.matchAll(/[\d.-]+,([\d.-]+)/g)].map(m => Number(m[1]))

describe('smoothPath', () => {
  it('never goes below the baseline or above a peak (monotone, no overshoot)', () => {
    // y grows downwards: 92 is the baseline (a count of 0), 10 the highest count.
    const pts: [number, number][] = [[0, 92], [100, 92], [200, 10], [300, 92], [400, 92], [500, 60], [600, 61], [700, 92]]
    const all = ys(smoothPath(pts))
    expect(Math.max(...all)).toBeLessThanOrEqual(92)
    expect(Math.min(...all)).toBeGreaterThanOrEqual(10)
  })

  it('runs through every point', () => {
    const pts: [number, number][] = [[0, 50], [10, 20], [20, 80]]
    const d = smoothPath(pts)
    expect(d.startsWith('M0,50')).toBe(true)
    expect(d).toContain(' 10,20')
    expect(d.endsWith(' 20,80')).toBe(true)
  })

  it('handles no point and one point', () => {
    expect(smoothPath([])).toBe('')
    expect(smoothPath([[5, 5]])).toBe('M5,5')
  })
})
