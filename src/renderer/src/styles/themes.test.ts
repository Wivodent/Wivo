/**
 * H (Kevin, 2026-12-04): Navy, Foam and Lagoon. Each theme's tokens are in
 * its own block of the stylesheet; lib/themeTokens.ts (the PDF, the
 * previews) must say the same. Every theme passes WCAG AA (4.5:1 for text):
 * white on bg, bg on soft, m1 and m2 on bg; the highlight and the board's
 * raised chip are checked too. The rules the three themes share read the
 * tokens, never a colour of their own; treatment and status colours are the
 * same in every theme.
 */
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { PAGE_THEMES, THEME_TOKENS, contrastRatio } from '../lib/themeTokens'

const css = readFileSync(join(__dirname, 'index.css'), 'utf8')
const ROOT = join(__dirname, '..', '..', '..', '..')

async function tokenHex(theme: string, token: string): Promise<string> {
  const { themeTokenHex } = await import(join(ROOT, 'config', 'themeTokens.mjs'))
  return themeTokenHex(theme, token, css)
}

describe('the three page themes', () => {
  it('the token table is the stylesheet\'s, token by token', async () => {
    for (const th of PAGE_THEMES) {
      for (const [k, v] of Object.entries(THEME_TOKENS[th])) expect(await tokenHex(th, `--t-${k}`), `${th} ${k}`).toBe(v)
      // The page and the filled buttons are the theme's bg.
      expect(await tokenHex(th, '--c-bg'), th).toBe(THEME_TOKENS[th].bg)
      expect(await tokenHex(th, '--c-accent'), th).toBe(THEME_TOKENS[th].bg)
      expect(await tokenHex(th, '--c-page-ink-muted'), th).toBe(THEME_TOKENS[th].m1)
    }
  })

  it('WCAG AA in every theme: white on bg, bg on soft and soft2, m1 and m2 on bg, the highlight on bg', () => {
    for (const th of PAGE_THEMES) {
      const t = THEME_TOKENS[th]
      const pairs: [string, string, string][] = [
        ['white on bg', '#ffffff', t.bg], ['bg on soft', t.bg, t.soft], ['bg on soft2', t.bg, t.soft2],
        ['m1 on bg', t.m1, t.bg], ['m2 on bg', t.m2, t.bg], ['hl on bg', t.hl, t.bg], ['bg on warm', t.bg, t.warm],
      ]
      for (const [what, fg, bg] of pairs) expect(contrastRatio(fg, bg), `${th}: ${what}`).toBeGreaterThanOrEqual(4.5)
    }
  })

  it('the board\'s raised chip keeps m1 readable (4.5:1)', async () => {
    for (const th of PAGE_THEMES) {
      const raised = await tokenHex(th, '--t-raised')
      expect(contrastRatio(THEME_TOKENS[th].m1, raised), th).toBeGreaterThanOrEqual(4.5)
    }
  })

  it('the shared rules are written once for the three, and read tokens rather than navy\'s numbers', () => {
    expect(css).not.toMatch(/:root\[data-theme='contrast'\] (?!\{)/)
    const own = /:root\[data-theme='(contrast|foam|lagoon)'\] \{[^}]*\}/g
    const shared = css.replace(own, '')
    for (const navy of ['35 40 92', '201 205 234', '232 234 245', '244 245 250', '66 72 130']) expect(shared, navy).not.toContain(navy)
    expect(css).toContain(":root:is([data-theme='contrast'], [data-theme='foam'], [data-theme='lagoon']) .btn-page-primary")
  })

  it('treatment and status colours are no theme\'s: no theme block sets them', () => {
    const blocks = css.match(/:root\[data-theme='(contrast|foam|lagoon)'\] \{[^}]*\}/g) ?? []
    expect(blocks).toHaveLength(3)
    for (const b of blocks) expect(b).not.toMatch(/--c-map-|--stage-|crown|implant|extraction|overdue|unpaid/)
    const mouth = readFileSync(join(__dirname, '..', 'components', 'Patients', 'mouthToday.ts'), 'utf8')
    expect(mouth).toContain("crown: '#b8580f'")
  })

  it('no Pantone names, in the app or the themes', () => {
    expect(css).not.toMatch(/pantone/i)
    for (const f of ['../lib/themeTokens.ts', '../stores/useSettings.ts']) expect(readFileSync(join(__dirname, f), 'utf8'), f).not.toMatch(/pantone/i)
    for (const l of ['en', 'et', 'ru']) expect(readFileSync(join(ROOT, 'shared', 'i18n', `${l}.ts`), 'utf8'), l).not.toMatch(/pantone/i)
  })
})
