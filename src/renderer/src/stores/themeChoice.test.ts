/**
 * H (Kevin, 2026-12-04): Navy, Foam and Lagoon in Settings → Appearance, with
 * Light kept beside them. Navy is the default only for new people (accounts
 * made from NAVY_FOR_ACCOUNTS_FROM on, so everyone in a new clinic): everyone
 * who used Wivo before keeps exactly the look they have. Each person picks
 * their own (kept on their profile, as since 2.3.2); the owner can set the
 * clinic's default (clinic_settings features.default_theme, no migration),
 * which applies to everyone who never chose one. The PDF takes the theme's
 * colours on a white page; in Light it is as it was.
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

const OLD = '2025-03-01T10:00:00Z'
const NEW = '2026-12-06T10:00:00Z'

beforeAll(async () => {
  S = await import('./useSettings')
  S.setClinicPusher(patch => { sent.push(patch as Record<string, unknown>) })
})

describe('the themes', () => {
  it('Navy, Foam, Lagoon and Light are offered first; the older ones stay; before sign-in, Light as before', () => {
    expect(S.MAIN_THEMES).toEqual(['contrast', 'foam', 'lagoon', 'hele'])
    expect(S.DEFAULT_THEME).toBe('contrast')
    expect(S.LEGACY_THEME).toBe('hele')
    expect(S.getSettingsSnapshot().teema).toBe('hele')
    for (const k of ['hele', 'navy-cloud', 'cloudy-navy', 'oma']) expect(S.isThemeKey(k), k).toBe(true)
  })

  it('a new person is one whose account was made from the cut-off on; an unknown date is not new', () => {
    expect(S.isNewPerson(NEW)).toBe(true)
    expect(S.isNewPerson(OLD)).toBe(false)
    expect(S.isNewPerson(null)).toBe(false)
    expect(S.isNewPerson('nonsense')).toBe(false)
  })

  it('someone who used Wivo before and never chose keeps exactly what they see, in a clinic with no default', () => {
    S.applyThemeFromProfile(null, OLD)
    expect(S.getSettingsSnapshot().teema).toBe('hele')
    S.applyClinicRow({ features: { clinical: true } as never })
    expect(S.getSettingsSnapshot().teema).toBe('hele')
    expect(html.dataset.theme).toBe('hele')
  })

  it('a new person who never chose gets Navy', () => {
    S.applyThemeFromProfile(null, NEW)
    expect(S.getSettingsSnapshot().teema).toBe('contrast')
  })

  it('someone who never chose follows the default the owner set, also when the owner changes it or removes it', () => {
    S.applyThemeFromProfile('hele')
    S.applyThemeFromProfile(null, OLD)
    S.applyClinicRow({ features: { clinical: true, default_theme: 'foam' } as never })
    expect(S.getSettingsSnapshot().teema).toBe('foam')
    expect(html.dataset.theme).toBe('foam')
    S.applyClinicRow({ features: { clinical: true, default_theme: 'lagoon' } as never })
    expect(S.getSettingsSnapshot().teema).toBe('lagoon')
    S.applyClinicRow({ features: { clinical: true } as never })
    expect(S.getSettingsSnapshot().teema).toBe('hele')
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

  it('the account\'s date reaches the choice when the profile is read', () => {
    const sync = readFileSync(join(__dirname, '..', 'components', 'UiPrefsSync.tsx'), 'utf8')
    expect(sync).toContain('applyThemeFromProfile(themePrefOf(profile.ui_prefs), profile.created_at)')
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
