/**
 * Wivo Network is in Wivo Glass, always (docs/NETWORK-V2.md): the same tokens,
 * cards and Glass light as the clinic's app (styles/index.css, lib/glassLight).
 * Nothing on it chooses another theme. The manifest and the theme-color take
 * Glass's page colour from the tokens (config/themeTokens.mjs).
 */
import { applyGlassMode } from '../lib/glassLight'

export const NETWORK_THEME = 'glass'

export function applyNetworkTheme(root: HTMLElement = document.documentElement): void {
  root.dataset.theme = NETWORK_THEME
  if (typeof document !== 'undefined' && root === document.documentElement) applyGlassMode(document)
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
