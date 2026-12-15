/**
 * H (Kevin, 2026-12-04), then the 2026 look (Kevin, 2026-12-14,
 * docs/design/2026-look), then Glass as the default for 2.6.0 (Kevin,
 * 2026-12-16): Wivo Glass is the default for everyone, and everyone is moved
 * to it once (the same marker: the target changed, not a second reset). The
 * phone app keeps Wivo. A theme chosen before the 2026 look (on this computer, on
 * the profile, or as the clinic's default) is read as never chosen; a choice
 * made after it carries the look's marker and is kept. Navy, Foam, Lagoon and
 * Light stay as colour choices; each person picks their own (on their
 * profile, as since 2.3.2); the owner can set the clinic's default
 * (clinic_settings features.default_theme, no migration).
 */
import { describe, it, expect, beforeAll, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

const mem = new Map<string, string>()
;(globalThis as Record<string, unknown>).localStorage = {
  getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => { mem.set(k, v) }, removeItem: (k: string) => { mem.delete(k) },
}
const html = { dataset: {} as Record<string, string>, style: { setProperty() {} } }
;(globalThis as Record<string, unknown>).document = { documentElement: html }

type Store = typeof import('./useSettings')
let S: Store
const sent: Record<string, unknown>[] = []
const LOOK = 2026

beforeAll(async () => {
  // This computer remembers Foam, chosen before the 2026 look, and the clinic's Lagoon with it.
  mem.set('wivo_settings_v2', JSON.stringify({ teema: 'foam', kliinikuTeema: 'lagoon', tekstiSuurus: 1 }))
  S = await import('./useSettings')
  S.setClinicPusher(patch => { sent.push(patch as Record<string, unknown>) })
})

describe('the themes', () => {
  it('Wivo Glass first, then Wivo, Navy, Foam, Lagoon and Light; the older ones stay', () => {
    expect(S.MAIN_THEMES).toEqual(['glass', 'wivo', 'contrast', 'foam', 'lagoon', 'hele'])
    expect(S.DEFAULT_THEME).toBe('glass')
    expect(S.THEMES[0].key).toBe('glass')
    expect(S.THEMES[0].label).toBe('Wivo Glass')
    expect(S.THEMES[1].key).toBe('wivo')
    expect(S.THEMES[1].label).toBe('Wivo')
    for (const k of ['wivo', 'glass', 'hele', 'contrast', 'foam', 'lagoon', 'navy-cloud', 'cloudy-navy', 'oma']) expect(S.isThemeKey(k), k).toBe(true)
  })

  it('once: a theme saved on this computer before the 2026 look becomes Wivo Glass, and stays marked', () => {
    expect(S.getSettingsSnapshot().teema).toBe('glass')
    expect(S.getSettingsSnapshot().kliinikuTeema).toBeUndefined()
    expect(S.getSettingsSnapshot().teemaLook).toBe(LOOK)
  })

  it('once: a theme on the profile chosen before the 2026 look reads as never chosen; one chosen after it is kept', async () => {
    const { themePrefOf } = await import('./useUiPrefs')
    expect(themePrefOf({ theme: 'foam' })).toBeNull()
    expect(themePrefOf({ theme: 'foam', themeLook: 2025 })).toBeNull()
    expect(themePrefOf({ theme: 'foam', themeLook: LOOK })).toBe('foam')
    expect(themePrefOf(null)).toBeNull()
  })

  it('once: a clinic default set before the 2026 look moves nobody; one set after it does', () => {
    expect(S.clinicDefaultTheme({ default_theme: 'foam' })).toBeUndefined()
    expect(S.clinicDefaultTheme({ default_theme: 'foam', default_theme_look: LOOK })).toBe('foam')
    expect(S.clinicDefaultTheme({ default_theme: 'nonsense', default_theme_look: LOOK })).toBeUndefined()
    S.applyThemeFromProfile(null)
    S.applyClinicRow({ features: { clinical: true, default_theme: 'foam' } as never })
    expect(S.getSettingsSnapshot().teema).toBe('glass')
  })

  it('someone who never chose gets Wivo Glass, in a clinic with no default', () => {
    S.applyThemeFromProfile(null)
    S.applyClinicRow({ features: { clinical: true } as never })
    expect(S.getSettingsSnapshot().teema).toBe('glass')
    expect(html.dataset.theme).toBe('glass')
  })

  it('someone who never chose follows the default the owner set, also when the owner changes it or removes it', () => {
    S.applyThemeFromProfile(null)
    S.applyClinicRow({ features: { clinical: true, default_theme: 'foam', default_theme_look: LOOK } as never })
    expect(S.getSettingsSnapshot().teema).toBe('foam')
    expect(html.dataset.theme).toBe('foam')
    S.applyClinicRow({ features: { clinical: true, default_theme: 'lagoon', default_theme_look: LOOK } as never })
    expect(S.getSettingsSnapshot().teema).toBe('lagoon')
    S.applyClinicRow({ features: { clinical: true } as never })
    expect(S.getSettingsSnapshot().teema).toBe('glass')
  })

  it('someone who chose keeps their own, whatever the clinic\'s default', () => {
    S.applyThemeFromProfile('lagoon')
    S.applyClinicRow({ features: { clinical: true, default_theme: 'foam', default_theme_look: LOOK } as never })
    expect(S.getSettingsSnapshot().teema).toBe('lagoon')
  })

  it('the clinic\'s default is written to the features column with the look\'s marker', async () => {
    const { toRow } = await import('../lib/clinicSettings')
    expect(toRow({ ...S.getSettingsSnapshot(), kliinikuTeema: 'foam' }, []).features).toMatchObject({ default_theme: 'foam', default_theme_look: LOOK })
    expect(readFileSync(join(__dirname, 'useSettings.ts'), 'utf8')).toContain("}), ['features'])")
  })

  it('a choice saved on the profile carries the look\'s marker; the profile\'s choice is read through it', () => {
    const prefs = readFileSync(join(__dirname, 'useUiPrefs.ts'), 'utf8')
    expect(prefs).toContain('commit({ ...snapshot, theme, themeLook: THEME_LOOK })')
    const sync = readFileSync(join(__dirname, '..', 'components', 'UiPrefsSync.tsx'), 'utf8')
    expect(sync).toContain('applyThemeFromProfile(themePrefOf(profile.ui_prefs))')
  })
})

describe('the reset happens once', () => {
  it('a choice made after the reset (it carries the marker) is kept on the next start, Wivo included', async () => {
    for (const theme of ['wivo', 'foam'] as const) {
      mem.set('wivo_settings_v2', JSON.stringify({ teema: theme, teemaLook: LOOK, tekstiSuurus: 1 }))
      vi.resetModules()
      const again: Store = await import('./useSettings')
      expect(again.getSettingsSnapshot().teema, theme).toBe(theme)
    }
  })

  it('a new install starts on Wivo Glass; the phone app on Wivo', async () => {
    mem.clear()
    vi.resetModules()
    expect((await import('./useSettings')).getSettingsSnapshot().teema).toBe('glass')
    const phone = { ...html, classList: { contains: (c: string) => c === 'mobile' } }
    ;(globalThis as Record<string, unknown>).document = { documentElement: phone }
    try {
      mem.clear()
      vi.resetModules()
      const S2: Store = await import('./useSettings')
      expect(S2.getSettingsSnapshot().teema).toBe('wivo')
      expect(S2.defaultTheme()).toBe('wivo')
    } finally {
      ;(globalThis as Record<string, unknown>).document = { documentElement: html }
    }
  })
})

describe('Settings → Appearance and the PDF', () => {
  it('each theme has a small preview (a header, a filled button, a chip); the owner or an admin sets the clinic\'s default', () => {
    const page = readFileSync(join(__dirname, '..', 'components', 'SettingsPage.tsx'), 'utf8')
    expect(page).toContain('<ThemeMiniPreview tokens={THEME_TOKENS[theme.key]} />')
    expect(page).toContain("t('settingsPage.themePreviewButton')")
    expect(page).toContain("t('settingsPage.themePreviewChip')")
    expect(page).toMatch(/\(isOwner \|\| orgAdmin\) && \(\s*<div[^>]*data-clinic-theme/)
    // Navy can be the clinic's default too: "not set" is no longer Navy.
    expect(page).toContain("THEMES.filter(theme => theme.key !== 'oma').map(theme =>")
  })

  it('the PDF: the theme\'s bg for the headings, warm for the cards, the page white; a colour that is not #rrggbb is never written', async () => {
    const { planPdfHtml } = await import('../components/TreatmentPlan/planPdf')
    const { THEME_TOKENS } = await import('../lib/themeTokens')
    const base = { lang: 'en' as const, clinicName: '', patientName: 'A', doctorName: null, today: '2026-12-11', version: 1, title: null, note: null,
      validUntil: null, deposit: 0, vat: 'included' as const, options: [], maps: [] }
    const foam = planPdfHtml({ ...base, theme: THEME_TOKENS.foam })
    expect(foam).toContain(`h1{font-size:18pt;margin:0;color:${THEME_TOKENS.foam.bg}}`)
    expect(foam).toContain(`background:${THEME_TOKENS.foam.warm}`)
    expect(foam).not.toMatch(/body\{[^}]*background/)
    const bad = planPdfHtml({ ...base, theme: { ...THEME_TOKENS.foam, bg: 'red}body{display:none' } })
    expect(bad).not.toContain('display:none')
    expect(bad).toContain(`color:${THEME_TOKENS.contrast.bg}`)
  })

  it('the PDF in Light and the older themes: exactly as before H (no theme colours)', async () => {
    const { planPdfHtml } = await import('../components/TreatmentPlan/planPdf')
    const { pageTokensOf } = await import('../lib/themeTokens')
    expect(pageTokensOf('hele')).toBeUndefined()
    expect(pageTokensOf('navy-cloud')).toBeUndefined()
    const base = { lang: 'en' as const, clinicName: '', patientName: 'A', doctorName: null, today: '2026-12-11', version: 1, title: null, note: null,
      validUntil: null, deposit: 0, vat: 'included' as const, options: [], maps: [] }
    const light = planPdfHtml({ ...base, theme: pageTokensOf('hele') })
    expect(light).toContain('border-bottom:2px solid #111;')
    expect(light).toContain('h1{font-size:18pt;margin:0}')
    expect(light).toContain('.opt{border:1px solid #cbd5e1;border-radius:8px;padding:10px;break-inside:avoid}')
    expect(light).toContain('.opt.rec{border:2px solid #0f766e}')
    expect(light).toContain('background:#ccfbf1;color:#134e4a')
  })

  it('Present mode: the option cards are warm, their headings the theme\'s bg; its rules in Light as before H', () => {
    const options = readFileSync(join(__dirname, '..', 'components', 'TreatmentPlan', 'PlanOptions.tsx'), 'utf8')
    expect(options).toContain('surface-warm flex flex-col')
    expect(options).toContain('text-xl font-bold text-heading')
    expect(options).not.toContain('border-page-line')
    const css = readFileSync(join(__dirname, '..', 'styles', 'index.css'), 'utf8')
    expect(css).toContain(':root .border-page-rule { border-color: rgb(var(--c-page-ink-muted) / 0.3); }')
  })
})
