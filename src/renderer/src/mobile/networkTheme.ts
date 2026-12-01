/**
 * app.wivodent.com looks like the desktop's Contrast theme, always (Kevin,
 * 2026-12-01: the old cyan is gone): the navy page, white cards, navy
 * buttons, the same tokens and fonts (styles/index.css). Nothing on it
 * chooses another theme. The manifest, the theme-color and the icons take
 * the same navy from the tokens (config/themeTokens.mjs).
 */
export const NETWORK_THEME = 'contrast'

export function applyNetworkTheme(root: HTMLElement = document.documentElement): void {
  root.dataset.theme = NETWORK_THEME
}

/**
 * A colour token's value as "rgb(r, g, b)", for what cannot take a CSS
 * variable (the tooth picker's 3D teeth, a dot's inline colour): read from
 * the page, so it is the theme's own. `fallback` before the page has styles.
 */
export function tokenColor(token: `--c-${string}`, fallback = 'rgb(35, 40, 92)'): string {
  if (typeof document === 'undefined') return fallback
  const v = getComputedStyle(document.documentElement).getPropertyValue(token).trim().split(/\s+/).map(Number)
  return v.length === 3 && v.every(n => Number.isFinite(n)) ? `rgb(${v.join(', ')})` : fallback
}
