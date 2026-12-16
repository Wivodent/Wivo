/**
 * Glass light (lib/glassLight): the Reduce transparency switch, the frame
 * guard on simulated frames, and no GPU. The CSS half (every backdrop-filter
 * gone under data-glass="solid") is checked here as a rule and in a real
 * browser by dev/glassLight.browser.test.ts.
 */
import { describe, it, expect, beforeEach } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import {
  GLASS_LIGHT_KEY, framesAreSlow, glassLightForSmallDevice, glassLightOn, glassLightState, resetGlassLightForTests, setGpuOff,
  setReduceTransparency, startGlassGuard, dismissGlassNotice, type GuardDeps,
} from './glassLight'

const mem = new Map<string, string>()
;(globalThis as Record<string, unknown>).localStorage = {
  getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => { mem.set(k, v) }, removeItem: (k: string) => { mem.delete(k) },
}
const root = { dataset: {} as Record<string, string | undefined> }
;(globalThis as Record<string, unknown>).document = { documentElement: root }

/** A frame clock that draws a frame every `gap` ms, run to the end by hand. */
function clock(gap: number, theme = 'glass') {
  let queued: ((t: number) => void) | null = null
  let now = 1000
  const deps: GuardDeps = {
    raf: cb => { queued = cb; return 1 },
    cancel: () => { queued = null },
    theme: () => theme,
    hidden: () => false,
  }
  const run = () => {
    for (let i = 0; i < 1000 && queued; i++) {
      const cb = queued
      queued = null
      cb(now)
      now += gap
    }
  }
  return { deps, run }
}

beforeEach(() => {
  mem.clear()
  delete root.dataset.glass
  resetGlassLightForTests()
})

describe('the frame guard', () => {
  it('frames 40 ms apart for 3 s: Glass light on here, marked automatic, a notice pending, remembered', () => {
    const c = clock(40)
    startGlassGuard(c.deps)
    c.run()
    const s = glassLightState()
    expect(s).toMatchObject({ reduce: true, auto: true, chosen: false, noticeSeen: false })
    expect(root.dataset.glass).toBe('solid')
    expect(JSON.parse(mem.get(GLASS_LIGHT_KEY)!)).toMatchObject({ reduce: true, auto: true, noticeSeen: false })
    dismissGlassNotice()
    expect(glassLightState().noticeSeen).toBe(true)
    expect(glassLightState().reduce).toBe(true)
  })

  it('frames 16 ms apart: nothing changes', () => {
    const c = clock(16)
    startGlassGuard(c.deps)
    c.run()
    expect(glassLightState().reduce).toBe(false)
    expect(root.dataset.glass).toBeUndefined()
    expect(mem.has(GLASS_LIGHT_KEY)).toBe(false)
  })

  it('does not run outside Wivo Glass, nor once the person chose, nor when it is already on', () => {
    const other = clock(40, 'wivo')
    startGlassGuard(other.deps)
    other.run()
    expect(glassLightState().reduce).toBe(false)

    setReduceTransparency(false) // the person turned it off on purpose
    const after = clock(40)
    startGlassGuard(after.deps)
    after.run()
    expect(glassLightState().reduce).toBe(false)
  })

  it('stopped before the end: no verdict', () => {
    const c = clock(40)
    const stop = startGlassGuard(c.deps)
    stop()
    c.run()
    expect(glassLightState().reduce).toBe(false)
  })

  it('the verdict: enough frames and their median over 25 ms; hidden-window gaps do not count', () => {
    expect(framesAreSlow(Array(30).fill(40))).toBe(true)
    expect(framesAreSlow(Array(30).fill(16.7))).toBe(false)
    expect(framesAreSlow(Array(10).fill(40))).toBe(false)
    // A few long hitches among smooth frames: not slow.
    expect(framesAreSlow([...Array(40).fill(16), 120, 200, 300])).toBe(false)
    expect(framesAreSlow([...Array(30).fill(16), 5000, 5000, 5000, 5000])).toBe(false)
  })
})

describe('Reduce transparency and no GPU', () => {
  it('the switch turns Glass light on and off, and is remembered on this computer', () => {
    setReduceTransparency(true)
    expect(root.dataset.glass).toBe('solid')
    expect(glassLightState()).toMatchObject({ reduce: true, auto: false, chosen: true, noticeSeen: true })
    resetGlassLightForTests()
    expect(glassLightState().reduce).toBe(true)
    setReduceTransparency(false)
    expect(root.dataset.glass).toBeUndefined()
    expect(glassLightOn()).toBe(false)
  })

  it('turning off what the guard turned on is respected', () => {
    const c = clock(40)
    startGlassGuard(c.deps)
    c.run()
    setReduceTransparency(false)
    const again = clock(40)
    startGlassGuard(again.deps)
    again.run()
    expect(glassLightState()).toMatchObject({ reduce: false, chosen: true })
  })

  it('no GPU: Glass light whatever the switch says', () => {
    setGpuOff(true)
    expect(root.dataset.glass).toBe('solid')
    setReduceTransparency(false)
    expect(root.dataset.glass).toBe('solid')
    setGpuOff(false)
    expect(root.dataset.glass).toBeUndefined()
  })

  it('the CSS: under data-glass="solid" every element and pseudo-element loses its backdrop-filter', () => {
    const css = readFileSync(join(__dirname, '..', 'styles', 'index.css'), 'utf8')
    expect(css).toMatch(/:root\[data-glass='solid'\] \*,\s*:root\[data-glass='solid'\] \*::before,\s*:root\[data-glass='solid'\] \*::after\s*\{[^}]*-webkit-backdrop-filter: none !important;[^}]*backdrop-filter: none !important;/)
  })

  it('the phone app has the same guard, the GPU check and the switch', () => {
    const read = (p: string) => readFileSync(join(__dirname, '..', 'mobile', p), 'utf8')
    const glass = read('PhoneGlass.tsx')
    expect(glass).toContain('markGlassSupport()')
    expect(glass).toContain('startGlassGuard()')
    expect(read('MobileApp.tsx')).toContain('<PhoneGlass />')
    expect(read('MobileSettings.tsx')).toContain('<ReduceTransparencySection phone />')
  })

  it('a small phone (2 GB or less) starts on Glass light; a larger or unknown one is left to the guard', () => {
    glassLightForSmallDevice(undefined, 'glass')
    glassLightForSmallDevice(4, 'glass')
    glassLightForSmallDevice(2, 'wivo')
    expect(glassLightState().reduce).toBe(false)
    glassLightForSmallDevice(2, 'glass')
    expect(glassLightState()).toMatchObject({ reduce: true, auto: true, noticeSeen: false })
    // The person's own choice wins from then on.
    setReduceTransparency(false)
    glassLightForSmallDevice(1, 'glass')
    expect(glassLightState()).toMatchObject({ reduce: false, chosen: true })
  })
})
