/**
 * The app's colour tokens, read from the stylesheet itself
 * (src/renderer/src/styles/index.css), for what cannot read CSS: the
 * Network app's manifest, its theme-color and its icons
 * (vite.mobile.config.ts, scripts/network-icons.mjs). One source: change a
 * token there and these follow.
 */
import { readFileSync } from 'fs'
import { resolve } from 'path'

const CSS = resolve('src/renderer/src/styles/index.css')

/** A token's "r g b" in a theme's own block (`:root[data-theme='<theme>'] { … }`), as #rrggbb. */
export function themeTokenHex(theme, token, css = readFileSync(CSS, 'utf8')) {
  const block = css.match(new RegExp(`:root\\[data-theme='${theme}'\\]\\s*\\{([^}]*)\\}`))
  if (!block) throw new Error(`no :root[data-theme='${theme}'] block`)
  const m = block[1].match(new RegExp(`${token}:\\s*(\\d+)\\s+(\\d+)\\s+(\\d+)`))
  if (!m) throw new Error(`no ${token} in the ${theme} theme`)
  return '#' + m.slice(1, 4).map(n => Number(n).toString(16).padStart(2, '0')).join('')
}

/** app.wivodent.com's page colour: the Contrast theme's page (navy). */
export const networkPageHex = (css) => themeTokenHex('contrast', '--c-bg', css)
