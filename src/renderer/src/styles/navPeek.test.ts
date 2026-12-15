/**
 * The icon sidebar's menu, open over the page (.nav-peek, Kevin 2026-12-15):
 * the menu's colour at 80 % with a blur, on a layer 140 px wider than the menu
 * that fades out to the right. The page shows through, so its text is
 * measured over the worst a page can be: the menu's colour at 80 % over
 * white and over black. Item names, group names and icons hold 4.5:1 in every
 * theme. In Glass the menu itself is navy glass at 85 % over the wave, held
 * the same way. Without blur both turn solid, never less readable.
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
const peek = ruleBody(/\.nav-surface\.nav-peek::before/)
const PEEK_ALPHA = Number(peek.match(/var\(--peek-alpha,\s*([\d.]+)\)/)?.[1])
/** The group names' colour while open: a navy menu's, else a light menu's. */
const NAVY_PEEK = css.match(/:root:is\(([^)]*)\)\s*\.nav-surface\.nav-peek\s*\{([^}]*)\}/)
const navyThemes = [...(NAVY_PEEK?.[1] ?? '').matchAll(/data-theme='([\w-]+)'/g)].map(m => m[1])
const navyMuted = rgb(NAVY_PEEK?.[2].match(/--c-nav-muted:\s*([^;]+);/)?.[1].trim(), 'the navy menu\'s nav-muted')
const lightMuted = rgb(ruleBody(/\n\s*\.nav-surface\.nav-peek/).match(/--c-nav-muted:\s*([^;]+);/)?.[1].trim(), 'the light menu\'s nav-muted')

/** A theme's sidebar tokens: the theme's own, then its .app-sidebar block. */
const sidebar = (theme: string) => ({ ...varsOf(':root'), ...varsOf(`:root[data-theme='${theme}']`), ...varsOf(`:root[data-theme='${theme}'] .app-sidebar`) })

describe('the open icon menu (.nav-peek)', () => {
  it('is the menu\'s colour at about 80 % with about a 24 px blur, 140 px wider, fading from just after the names', () => {
    expect(PEEK_ALPHA).toBeGreaterThanOrEqual(0.75)
    expect(PEEK_ALPHA).toBeLessThanOrEqual(0.85)
    expect(peek).toMatch(/background:\s*rgb\(var\(--c-nav-bg\)/)
    expect(Number(peek.match(/backdrop-filter:\s*var\(--peek-blur,\s*blur\((\d+)px\)/)?.[1])).toBe(24)
    expect(peek).toMatch(/width:\s*calc\(100% \+ 140px\)/)
    // One mask over tint and blur: solid to 248 - 12 px (the badges end 14 px inside the menu), then to nothing.
    expect(peek).toMatch(/(?<!-webkit-)mask-image:\s*linear-gradient\(to right, #000 0, #000 calc\(100% - 152px\), transparent 100%\)/)
    expect(peek).toMatch(/pointer-events:\s*none/)
    expect(peek).not.toMatch(/box-shadow/)
  })

  it('every theme: item names and group names hold 4.5:1 on it, whatever page is behind', () => {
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

  it('without motion it simply appears', () => {
    expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\)\s*\{\s*\.nav-surface\.nav-peek::before\s*\{\s*animation:\s*none;/)
  })
})

describe('Glass: the menu as navy glass over the wave', () => {
  const s = sidebar('glass')
  const alpha = Number(s['--nav-surface']?.match(/var\(--nav-glass-alpha,\s*([\d.]+)\)/)?.[1])

  it('navy at about 85 %, blurred', () => {
    expect(s['--nav-surface']).toMatch(/^rgb\(30 36 82 \/ var\(--nav-glass-alpha, 0\.85\)\)$/)
    expect(alpha).toBe(0.85)
    expect(css).toMatch(/:root\[data-theme='glass'\] \.app-sidebar \.nav-surface:not\(\.nav-peek\)\s*\{[^}]*backdrop-filter:\s*var\(--peek-blur/)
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

describe('without blur: solid, the same fade', () => {
  it('no backdrop-filter, the GPU off and reduced transparency each make the menus solid', () => {
    const solid = /--peek-alpha:\s*1;\s*--peek-blur:\s*none;\s*--nav-glass-alpha:\s*1;/g
    expect(css.match(solid)?.length).toBe(3)
    expect(css).toMatch(/@supports not \(\(backdrop-filter: blur\(1px\)\) or \(-webkit-backdrop-filter: blur\(1px\)\)\)\s*\{[^}]*\}\s*:root\s*\{\s*--peek-alpha:\s*1;/)
    expect(css).toMatch(/:root\[data-glass='solid'\]\s*\{\s*--peek-alpha:\s*1;/)
    expect(css).toMatch(/@media \(prefers-reduced-transparency: reduce\)\s*\{[^}]*\}\s*:root\s*\{\s*--peek-alpha:\s*1;/)
  })
})
