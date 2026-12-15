/**
 * The icon sidebar's menu open over the page (.nav-peek), and Glass's fixed
 * menu (Kevin 2026-12-15): a frosted panel exactly the menu's width, the
 * menu's colour at about 75 % (Glass's menu 85 %) over a 40 px blur, a 1 px
 * hairline and a soft shadow on its right edge. The page shows through as
 * soft colour, so the menu's text is measured over the worst a page can be:
 * the menu's colour over white and over black. Names, group names and icons
 * hold 4.5:1 in every theme. Without blur it is solid, never less readable.
 */
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

type RGB = [number, number, number]
const lin = (c: number): number => { const v = c / 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4 }
const lum = ([r, g, b]: RGB): number => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b)
const ratio = (a: RGB, b: RGB): number => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05) }
const over = (fg: RGB, bg: RGB, alpha: number): RGB => fg.map((v, i) => v * alpha + bg[i] * (1 - alpha)) as RGB
const WHITE: RGB = [255, 255, 255]
const BLACK: RGB = [0, 0, 0]

const css = readFileSync(join(__dirname, 'index.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
/** The custom properties of every block with exactly this selector, in order (a later one wins). */
const varsOf = (selector: string): Record<string, string> => {
  const out: Record<string, string> = {}
  for (const b of css.matchAll(new RegExp(`(?:^|[}\\s])${esc(selector)}\\s*\\{([^}]*)\\}`, 'g'))) {
    for (const m of b[1].matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)) out[m[1]] = m[2].trim()
  }
  return out
}
const rgb = (v: string | undefined, what: string): RGB => {
  const n = v?.match(/^(\d+)\s+(\d+)\s+(\d+)$/)
  if (!n) throw new Error(`no ${what}`)
  return [Number(n[1]), Number(n[2]), Number(n[3])]
}

const THEMES = [...new Set([...css.matchAll(/:root\[data-theme='([\w-]+)'\]\s*\{/g)].map(m => m[1]))]
const ruleBody = (selector: RegExp): string => css.match(new RegExp(`${selector.source}\\s*\\{([^}]*)\\}`))?.[1] ?? ''
/** The frosted panel: the open menu's and Glass's menu's ::before (one rule). */
const panel = ruleBody(/\.nav-surface\.nav-peek::before,\s*:root\[data-theme='glass'\] \.app-sidebar \.nav-surface:not\(\.nav-peek\)::before/)
const PEEK_ALPHA = Number(panel.match(/var\(--peek-alpha,\s*([\d.]+)\)/)?.[1])
const lightPeek = ruleBody(/\n\s*\.nav-surface\.nav-peek/)
/** A navy menu's own rule: its group names and its edge. */
const NAVY_PEEK = css.match(/:root:is\(([^)]*)\)\s*\.nav-surface\.nav-peek\s*\{([^}]*--c-nav-muted[^}]*)\}/)
const navyThemes = [...(NAVY_PEEK?.[1] ?? '').matchAll(/data-theme='([\w-]+)'/g)].map(m => m[1])
const navyMuted = rgb(NAVY_PEEK?.[2].match(/--c-nav-muted:\s*([^;]+);/)?.[1].trim(), 'the navy menu\'s nav-muted')
const lightMuted = rgb(lightPeek.match(/--c-nav-muted:\s*([^;]+);/)?.[1].trim(), 'the light menu\'s nav-muted')

/** A theme's sidebar tokens: the theme's own, then its .app-sidebar block. */
const sidebar = (theme: string) => ({ ...varsOf(':root'), ...varsOf(`:root[data-theme='${theme}']`), ...varsOf(`:root[data-theme='${theme}'] .app-sidebar`) })

describe('the open icon menu (.nav-peek): a frosted panel', () => {
  it('exactly the menu\'s width: no wider layer, no fade, no mask', () => {
    expect(panel).toMatch(/inset:\s*0;/)
    expect(panel).not.toMatch(/width:/)
    expect(css).not.toMatch(/mask-image/)
    expect(css).not.toMatch(/--peek-fade/)
  })

  it('the menu\'s colour at about 75 %, a 40 px blur with a slight saturate', () => {
    expect(PEEK_ALPHA).toBeGreaterThanOrEqual(0.7)
    expect(PEEK_ALPHA).toBeLessThanOrEqual(0.8)
    expect(panel).toMatch(/background:\s*rgb\(var\(--c-nav-bg\)/)
    expect(Number(panel.match(/(?<!-webkit-)backdrop-filter:\s*var\(--peek-blur,\s*blur\((\d+)px\)/)?.[1])).toBe(40)
    expect(panel).toMatch(/saturate\(1\.\d+\)/)
    expect(panel).toMatch(/pointer-events:\s*none/)
  })

  it('its right edge: a 1 px hairline (white 10 % on navy, navy 8 % on light) and a soft shadow', () => {
    expect(panel).toMatch(/box-shadow:\s*inset -1px 0 0 var\(--frost-edge\),\s*\d+px 0 \d+px -\d+px rgb\(/)
    expect(lightPeek).toMatch(/--frost-edge:\s*rgb\(30 36 82 \/ 0\.08\);/)
    expect(NAVY_PEEK?.[2]).toMatch(/--frost-edge:\s*rgb\(255 255 255 \/ 0\.1\);/)
  })

  it('every theme: names and group names hold 4.5:1 on it, over a white and over a black page', () => {
    expect(THEMES.length).toBeGreaterThanOrEqual(8)
    for (const theme of THEMES) {
      const s = sidebar(theme)
      const bg = rgb(s['--c-nav-bg'], `${theme} nav-bg`)
      const nav = rgb(s['--c-nav'], `${theme} nav`)
      const muted = navyThemes.includes(theme) ? navyMuted : lightMuted
      for (const page of [WHITE, BLACK]) {
        const under = over(bg, page, PEEK_ALPHA)
        expect(ratio(nav, under), `${theme} names`).toBeGreaterThanOrEqual(4.5)
        expect(ratio(muted, under), `${theme} group names`).toBeGreaterThanOrEqual(4.5)
      }
    }
  })

  it('a navy menu is listed as navy (its light group names need a dark menu)', () => {
    for (const theme of THEMES) {
      const dark = lum(rgb(sidebar(theme)['--c-nav-bg'], `${theme} nav-bg`)) < 0.18
      expect(navyThemes.includes(theme), theme).toBe(dark)
    }
  })

  it('no animation of its own (the menu\'s width transition, off with reduced motion)', () => {
    expect(panel).not.toMatch(/animation/)
    expect(css).not.toMatch(/nav-peek-in/)
  })
})

describe('Glass: the fixed menu, the same frosted panel at about 85 %', () => {
  const s = sidebar('glass')
  const glassPanel = css.match(/:root\[data-theme='glass'\] \.app-sidebar \.nav-surface:not\(\.nav-peek\)::before\s*\{([^}]*--nav-glass-alpha[^}]*)\}/)?.[1] ?? ''
  const alpha = Number(glassPanel.match(/var\(--nav-glass-alpha,\s*([\d.]+)\)/)?.[1])

  it('navy at 85 %, the menu itself transparent (the panel draws it)', () => {
    expect(alpha).toBe(0.85)
    expect(css).toMatch(/:root\[data-theme='glass'\] \.app-sidebar \.nav-surface:not\(\.nav-peek\)\s*\{[^}]*background:\s*transparent/)
  })

  it('its names and group names hold 4.5:1 over white and black behind it', () => {
    const bg = rgb(s['--c-nav-bg'], 'glass nav-bg')
    for (const page of [WHITE, BLACK]) {
      const under = over(bg, page, alpha)
      expect(ratio(rgb(s['--c-nav'], 'nav'), under)).toBeGreaterThanOrEqual(4.5)
      expect(ratio(rgb(s['--c-nav-muted'], 'nav-muted'), under)).toBeGreaterThanOrEqual(4.5)
    }
  })
})

describe('without blur: solid, the same edge', () => {
  it('no backdrop-filter, the GPU off and reduced transparency each make the menus solid', () => {
    const solid = /--peek-alpha:\s*1;\s*--peek-blur:\s*none;\s*--nav-glass-alpha:\s*1;/g
    expect(css.match(solid)?.length).toBe(3)
    expect(css).toMatch(/@supports not \(\(backdrop-filter: blur\(1px\)\) or \(-webkit-backdrop-filter: blur\(1px\)\)\)\s*\{[^}]*\}\s*:root\s*\{\s*--peek-alpha:\s*1;/)
    expect(css).toMatch(/:root\[data-glass='solid'\]\s*\{\s*--peek-alpha:\s*1;/)
    expect(css).toMatch(/@media \(prefers-reduced-transparency: reduce\)\s*\{[^}]*\}\s*:root\s*\{\s*--peek-alpha:\s*1;/)
  })
})
