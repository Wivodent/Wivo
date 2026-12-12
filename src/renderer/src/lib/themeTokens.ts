/**
 * The three page themes' tokens (H, Kevin 2026-12-04), for what cannot read
 * the stylesheet: the plan PDF (a window with no app CSS) and the previews in
 * Settings → Appearance. The stylesheet (styles/index.css, each theme's
 * --t-* block) is the source; styles/themes.test.ts fails when these differ.
 *
 * bg: the page and filled primary buttons; soft / soft2: selected and soft
 * surfaces; m1 / m2: muted text on bg; line: lines and connectors on bg;
 * warm: the mouth map and what the patient sees; hl: highlights only, never
 * body text. Treatment and status colours are not here: they are the same in
 * every theme, so the mouth map always means the same.
 *
 * 'contrast' is Navy's key (stored on profiles since 2.3.2, so it stays).
 */
export const PAGE_THEMES = ['contrast', 'foam', 'lagoon'] as const
export type PageTheme = (typeof PAGE_THEMES)[number]

export interface ThemeTokens {
  bg: string
  soft: string
  soft2: string
  m1: string
  m2: string
  line: string
  warm: string
  hl: string
}

export const THEME_TOKENS: Readonly<Record<PageTheme, ThemeTokens>> = {
  contrast: { bg: '#23285c', soft: '#eef0fb', soft2: '#f3f4fb', m1: '#c9cde6', m2: '#9ea4cc', line: '#5b618f', warm: '#fbf8f5', hl: '#16c2da' },
  foam: { bg: '#2c4636', soft: '#eef3e7', soft2: '#f1f5ec', m1: '#cfdac7', m2: '#a3b59a', line: '#b3c69b', warm: '#f6f1e7', hl: '#b3c69b' },
  lagoon: { bg: '#24506a', soft: '#e6f5f5', soft2: '#eef8f8', m1: '#cbe0ea', m2: '#a9c6d5', line: '#83ced0', warm: '#f6f1e7', hl: '#83ced0' },
}

export const isPageTheme = (v: unknown): v is PageTheme => (PAGE_THEMES as readonly unknown[]).includes(v)

/** A theme's tokens; a light or older theme gets Navy's (the PDF's headings). */
export const tokensOf = (theme: string | null | undefined): ThemeTokens => THEME_TOKENS[isPageTheme(theme) ? theme : 'contrast']

/** A page theme's tokens, or none for Light and the older themes (their PDF stays as it was before H). */
export const pageTokensOf = (theme: string | null | undefined): ThemeTokens | undefined => (isPageTheme(theme) ? THEME_TOKENS[theme] : undefined)

/** The theme in use on this screen (<html data-theme>), for the PDF. */
export function currentTheme(): string | null {
  return typeof document !== 'undefined' ? document.documentElement.dataset.theme ?? null : null
}

/** WCAG 2.x contrast ratio of two #rrggbb colours. */
export function contrastRatio(a: string, b: string): number {
  const lum = (hex: string) => {
    const [r, g, bl] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255)
      .map(v => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl
  }
  const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m)
  return (x + 0.05) / (y + 0.05)
}
