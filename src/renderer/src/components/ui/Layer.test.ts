import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { placeFloating } from './Layer'

const view = { width: 1000, height: 800 }
const anchor = (left: number, top: number, width = 40, height = 30) =>
  ({ left, top, width, right: left + width, bottom: top + height })

describe('placeFloating: where a dropdown goes by its button', () => {
  it('below the button, lined up with its left edge', () => {
    expect(placeFloating(anchor(100, 100), { width: 200, height: 150 }, 'bottom-start', 8, view)).toEqual({ top: 138, left: 100 })
  })

  it('lined up with the right edge for bottom-end, centred for bottom', () => {
    expect(placeFloating(anchor(500, 100), { width: 200, height: 150 }, 'bottom-end', 8, view).left).toBe(340)
    expect(placeFloating(anchor(500, 100), { width: 200, height: 150 }, 'bottom', 8, view).left).toBe(420)
  })

  it('above the button when there is no room below', () => {
    expect(placeFloating(anchor(100, 700), { width: 200, height: 150 }, 'bottom-start', 8, view).top).toBe(700 - 8 - 150)
  })

  it('below the button when it asked for above and there is no room above', () => {
    expect(placeFloating(anchor(100, 20), { width: 200, height: 150 }, 'top-start', 8, view).top).toBe(58)
  })

  it('above when asked and there is room', () => {
    expect(placeFloating(anchor(100, 400), { width: 200, height: 150 }, 'top-start', 8, view).top).toBe(242)
  })

  it('held inside the window, 8 px from its edges', () => {
    const right = placeFloating(anchor(950, 100), { width: 200, height: 150 }, 'bottom-start', 8, view)
    expect(right.left).toBe(1000 - 200 - 8)
    const left = placeFloating(anchor(10, 100), { width: 200, height: 150 }, 'bottom-end', 8, view)
    expect(left.left).toBe(8)
    const tall = placeFloating(anchor(100, 400), { width: 200, height: 900 }, 'bottom-start', 8, view)
    expect(tall.top).toBe(8)
  })
})

describe('the layers: one z-index scale', () => {
  const css = readFileSync(join(__dirname, '../../styles/index.css'), 'utf8')
  const z = (name: string) => Number(new RegExp(`--z-${name}:\\s*(\\d+);`).exec(css)?.[1])

  it('page < top bar < icon menu < popover < dialog < dropdown in a dialog < toast', () => {
    const order = ['page', 'topbar', 'peek', 'popover', 'modal', 'modal-popover', 'toast'].map(z)
    expect(order.every(n => Number.isFinite(n))).toBe(true)
    expect([...order].sort((a, b) => a - b)).toEqual(order)
    expect(new Set(order).size).toBe(order.length)
  })

  it('room for dialogs opened from dialogs (one step each) below the dropdowns in a dialog', () => {
    expect(z('modal-popover') - z('modal')).toBeGreaterThanOrEqual(50)
  })

  it('the top bar sits on its own layer', () => {
    expect(css).toMatch(/\[data-top-bar\]\s*\{[^}]*z-index:\s*var\(--z-topbar\)/)
  })

  it('Tailwind names every layer', () => {
    const tw = readFileSync(join(__dirname, '../../../../../tailwind.config.js'), 'utf8')
    for (const name of ['page', 'topbar', 'peek', 'popover', 'modal', 'modal-popover', 'toast']) {
      expect(tw).toContain(`var(--z-${name})`)
    }
  })
})
