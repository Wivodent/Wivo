/**
 * H (Kevin, 2026-12-04): Navy, Foam and Lagoon in Settings → Appearance.
 * Navy is the default; each person picks their own (kept on their profile, as
 * since 2.3.2); the owner can set the clinic's default (clinic_settings
 * features.default_theme, no migration), which applies to everyone who never
 * chose one. The PDF takes the theme's colours on a white page.
 */
import { describe, it, expect, beforeAll } from 'vitest'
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

beforeAll(async () => {
  S = await import('./useSettings')
  S.setClinicPusher(patch => { sent.push(patch as Record<string, unknown>) })
})

describe('the three themes', () => {
  it('Navy, Foam and Lagoon are offered first; Navy is the default; the older ones stay', () => {
    expect(S.MAIN_THEMES).toEqual(['contrast', 'foam', 'lagoon'])
    expect(S.THEMES.filter(t => S.MAIN_THEMES.includes(t.key)).map(t => t.label)).toEqual(['Navy', 'Foam', 'Lagoon'])
    expect(S.DEFAULT_THEME).toBe('contrast')
    expect(S.getSettingsSnapshot().teema).toBe('contrast')
    for (const k of ['hele', 'navy-cloud', 'cloudy-navy', 'oma']) expect(S.isThemeKey(k), k).toBe(true)
  })

  it('someone who never chose follows the clinic\'s default, also when the owner changes it later', () => {
    S.applyClinicRow({ features: { clinical: true, default_theme: 'foam' } as never })
    S.applyThemeFromProfile(null)
    expect(S.getSettingsSnapshot().teema).toBe('foam')
    expect(html.dataset.theme).toBe('foam')
    S.applyClinicRow({ features: { clinical: true, default_theme: 'lagoon' } as never })
    expect(S.getSettingsSnapshot().teema).toBe('lagoon')
    S.applyClinicRow({ features: { clinical: true } as never })
    expect(S.getSettingsSnapshot().teema).toBe('contrast')
  })

  it('someone who chose keeps their own, whatever the clinic\'s default', () => {
    S.applyThemeFromProfile('lagoon')
    S.applyClinicRow({ features: { clinical: true, default_theme: 'foam' } as never })
    expect(S.getSettingsSnapshot().teema).toBe('lagoon')
  })

  it('the clinic\'s default is written to the features column', async () => {
    const { toRow } = await import('../lib/clinicSettings')
    expect(toRow({ ...S.getSettingsSnapshot(), kliinikuTeema: 'foam' }, []).features).toMatchObject({ default_theme: 'foam' })
    expect(readFileSync(join(__dirname, 'useSettings.ts'), 'utf8')).toContain("}), ['features'])")
  })
})

describe('Settings → Appearance and the PDF', () => {
  it('each theme has a small preview (a header, a filled button, a chip); the owner or an admin sets the clinic\'s default', () => {
    const page = readFileSync(join(__dirname, '..', 'components', 'SettingsPage.tsx'), 'utf8')
    expect(page).toContain('<ThemeMiniPreview tokens={THEME_TOKENS[theme.key]} />')
    expect(page).toContain("t('settingsPage.themePreviewButton')")
    expect(page).toContain("t('settingsPage.themePreviewChip')")
    expect(page).toMatch(/\(isOwner \|\| orgAdmin\) && \(\s*<div[^>]*data-clinic-theme/)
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

  it('Present mode: the option cards are warm, their headings the theme\'s bg', () => {
    const options = readFileSync(join(__dirname, '..', 'components', 'TreatmentPlan', 'PlanOptions.tsx'), 'utf8')
    expect(options).toContain('surface-warm flex flex-col')
    expect(options).toContain('text-xl font-bold text-heading')
  })
})
