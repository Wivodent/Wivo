/**
 * Glass (Overview v2, Kevin 2026-12-15): large surfaces are frosted glass,
 * white at 55-70 % with a 16-24 px blur, over a wavy light-blue background.
 * Text on every glass surface holds 4.5:1, computed over the background's
 * darkest blue (#7cc3e2: assets/illustrations/glass-bg.webp blurred, the last
 * colour of the theme's --app-bg), the worst a surface can sit on. Without
 * blur (no backdrop-filter, the GPU off, reduced transparency) the surfaces
 * turn near-opaque, never less readable.
 */
import { describe, expect, it } from 'vitest'
import { existsSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'

type RGB = [number, number, number]
const lin = (c: number): number => { const v = c / 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4 }
const lum = ([r, g, b]: RGB): number => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b)
const ratio = (a: RGB, b: RGB): number => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05) }
const over = (fg: RGB, bg: RGB, alpha: number): RGB => fg.map((v, i) => v * alpha + bg[i] * (1 - alpha)) as RGB
const hex = (h: string): RGB => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)) as RGB

const css = readFileSync(join(__dirname, 'index.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
const block = css.match(/:root\[data-theme='glass'\]\s*\{([^}]*)\}/)?.[1] ?? ''
const vars: Record<string, string> = {}
for (const m of block.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)) vars[m[1]] = m[2].trim()
const token = (k: string): RGB => {
  const n = vars[k]?.match(/^(\d+)\s+(\d+)\s+(\d+)$/)
  if (!n) throw new Error(`no ${k}`)
  return [Number(n[1]), Number(n[2]), Number(n[3])]
}
const alphaOf = (v: string | undefined): number => Number(v?.match(/\/\s*([\d.]+)\)/)?.[1] ?? NaN)
const bgColours = [...(vars['--app-bg'] ?? '').matchAll(/#[0-9a-f]{6}/gi)].map(m => hex(m[0]))
const darkest = bgColours.reduce((a, b) => (lum(b) < lum(a) ? b : a), [255, 255, 255] as RGB)
const WHITE: RGB = [255, 255, 255]

describe('Glass: the frosted surfaces', () => {
  it('white at 55-70 %, a 16-24 px blur with a slight saturate, a light edge and a soft shadow', () => {
    const fill = alphaOf(vars['--glass-fill'])
    expect(fill).toBeGreaterThanOrEqual(0.55)
    expect(fill).toBeLessThanOrEqual(0.7)
    const blur = Number(vars['--glass-blur']?.match(/blur\((\d+)px\)/)?.[1])
    expect(blur).toBeGreaterThanOrEqual(16)
    expect(blur).toBeLessThanOrEqual(24)
    expect(vars['--glass-blur']).toMatch(/saturate\(/)
    expect(vars['--glass-edge']).toMatch(/^rgb\(255 255 255/)
    expect(vars['--glass-shadow']).toBeTruthy()
    expect(alphaOf(vars['--glass-solid'])).toBeGreaterThanOrEqual(0.9)
  })

  it('the background\'s darkest blue is the one measured from the image', () => {
    expect(darkest).toEqual(hex('#7cc3e2'))
  })

  it('text on glass holds 4.5:1 over the darkest blue: ink, muted, faint, links, late, ok', () => {
    const glass = over(WHITE, darkest, alphaOf(vars['--glass-fill']))
    for (const k of ['--c-ink', '--c-ink-soft', '--c-ink-muted', '--c-ink-faint', '--c-accent', '--c-late-ink', '--c-ok-ink', '--c-page-ink']) {
      expect(ratio(token(k), glass), k).toBeGreaterThanOrEqual(4.5)
    }
  })

  it('text straight on the page holds 4.5:1 everywhere on the wave; a chip\'s edge 3:1', () => {
    for (const p of bgColours) {
      expect(ratio(token('--c-page-ink'), p)).toBeGreaterThanOrEqual(4.5)
      expect(ratio(token('--c-page-ink-muted'), p)).toBeGreaterThanOrEqual(4.5)
      expect(ratio(token('--c-control-edge'), p)).toBeGreaterThanOrEqual(3)
    }
  })

  it('without blur the surfaces get more opaque, never less: no support, the GPU off, reduced transparency', () => {
    const solid = [...css.matchAll(/--glass-fill:\s*rgb\(255 255 255 \/ ([\d.]+)\);\s*--glass-blur:\s*none/g)].map(m => Number(m[1]))
    expect(solid.length).toBe(3)
    for (const a of solid) expect(a).toBeGreaterThan(alphaOf(vars['--glass-fill']))
    expect(css).toMatch(/@supports not \(\(backdrop-filter: blur\(1px\)\) or \(-webkit-backdrop-filter: blur\(1px\)\)\)/)
    expect(css).toMatch(/:root\[data-theme='glass'\]\[data-glass='solid'\]/)
    expect(css).toMatch(/@media \(prefers-reduced-transparency: reduce\)/)
  })

  it('the background is one fixed layer of its own, the image under 400 KB', () => {
    expect(css).toMatch(/:root\[data-theme='glass'\] \.app-surface::before\s*\{[^}]*position: fixed;[^}]*will-change: transform;/)
    const img = join(__dirname, '..', 'assets', 'illustrations', 'glass-bg.webp')
    expect(existsSync(img)).toBe(true)
    expect(statSync(img).size).toBeLessThan(400_000)
  })

  it('small repeated things inside a surface carry no blur of their own', () => {
    expect(css).toMatch(/\.board-col, \[role='dialog'\][^{]*\)\) \.card \{[^}]*backdrop-filter: none;/)
  })
})
