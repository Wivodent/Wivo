/**
 * Treatment plans, release 2 (docs/PLAN-TREATMENT-PLAN.md 12 steps 5-6):
 * the options for the patient and the PDF, rendered with a partner's
 * material, a lab note and a changed price:
 * - in each of en, et, ru, lv, the patient's view and the PDF say the
 *   clinic's words in that language and contain no partner name, no lab note,
 *   no "In-house"/"Partner" line and no changed-price marker (14);
 * - "{doctor} recommends" only where the doctor set it; "Choose ..." per
 *   option; Present mode (A1, 2026-12-04) has plain "Back to plan",
 *   "Hand the tablet to the patient" and "Continue"; kiosk mode's only way
 *   out is "Doctor" and the person's PIN or password;
 * - the PDF is recorded first, presented second, made last (8.6).
 */
import { describe, it, expect, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { renderToStaticMarkup } from 'react-dom/server'
import { emptyPublicService, PLAN_LANGS, type PublicService } from '@shared/portal/publicService'
import { PLAN_SETTINGS_DEFAULTS, patientOptions, pt, planMoney, vatOf } from '@shared/plan'
import { t } from '@/lib/i18n'
import { mouthMapSvg } from '@/lib/mouthMapSvg'
import { newItem, newOption, planLayerOf, withMaterial, type OptionDraft } from './planDraft'
import { PlanOptions } from './PlanOptions'
import { makePlanPdf, planPdfHtml } from './planPdf'

vi.mock('@/lib/mouthMap', async importOriginal => {
  const real = await importOriginal<typeof import('@/lib/mouthMap')>()
  return { ...real, mapImage: (name: string) => ({ src: `/${name}.png`, srcSet: '' }) }
})

const svc = (id: string, jarjekord: number, more: Partial<PublicService>): PublicService => ({ ...emptyPublicService(id, jarjekord), nimi: id, ...more })
const LIST: PublicService[] = [
  svc('Crown', 1, { raviplaan: { pakutav: true, kind: 'tooth', marks: 'restoration', restoration: 'crown',
    nimed: { en: 'Crown', et: 'Kroon', ru: 'Коронка', lv: 'Kronis' }, materjalid: [
      { key: 'zr', nimi: 'Zirconia', nimed: { en: 'Zirconia', et: 'Tsirkoon', ru: 'Цирконий', lv: 'Cirkonijs' }, hind: 320, teeb: 'in_house', laboriPaevad: 5, lisaPaevad: 0, toon: true },
      { key: 'emax', nimi: 'e.max layered', nimed: { en: 'Pressed ceramic', et: 'Pressitud keraamika', ru: 'Прессованная керамика', lv: 'Presēta keramika' }, hind: 420, teeb: 'partner', partnerOrg: 'org-dentiks', laboriPaevad: 5, lisaPaevad: 4, toon: true }] } }),
  svc('Extraction', 2, { raviplaan: { pakutav: true, kind: 'tooth', marks: 'extraction', hind: 90,
    nimed: { en: 'Extraction', et: 'Hamba eemaldamine', ru: 'Удаление зуба', lv: 'Zoba ekstrakcija' }, materjalid: [] } }),
]
const s = (id: string) => LIST.find(x => x.id === id)!
const LAB_NOTE = 'LAB-NOTE-contact-light-on-22'
const optA: OptionDraft = { ...newOption('A', PLAN_SETTINGS_DEFAULTS, 0), id: 'opt-a', discount_pct: 5, items: [
  newItem(s('Extraction'), [47], null, 0),
  { ...withMaterial(newItem(s('Crown'), [21, 22], null, 1), s('Crown'), 'emax'), shade: 'A2', lab_note: LAB_NOTE },
] }
const optB: OptionDraft = { ...newOption('B', PLAN_SETTINGS_DEFAULTS, 1), id: 'opt-b', doctor_recommends: true, title: 'Fewer visits', items: [
  { ...withMaterial(newItem(s('Crown'), [21, 22], null, 0), s('Crown'), 'zr'), price_override: 600, lab_note: LAB_NOTE },
] }
const OPTIONS = [optA, optB]
const today = { kase: { items: [], missing: [] }, colors: new Map<string, string>() }
const layers = OPTIONS.map(o => planLayerOf(o, LIST, 'plan'))

/** Everything that must never reach the patient, in any form. */
const NEVER = ['Dentiks', 'org-dentiks', LAB_NOTE, 'e.max layered', t('plan.inHouse'), t('plan.partnerNamed', { name: '' }).trim(), t('plan.priceChanged'), t('plan.plusDays', { n: 4 })]

const render = (lang: (typeof PLAN_LANGS)[number], mode: 'kiosk' | 'present' | 'doctor' = 'kiosk') => renderToStaticMarkup(
  <PlanOptions mode={mode} lang={lang} views={patientOptions(OPTIONS, { lang, services: LIST, settings: PLAN_SETTINGS_DEFAULTS, deposit: 500, doctorName: 'Kask' })}
    layers={layers} today={today} toothChart={28} patientName="Anna Aavik" doctorName="Kask" deposit={500} validUntil="2027-01-10"
    chosenId="opt-b" onLanguage={() => {}} onChoose={() => {}} onBack={() => {}} canPresent onShowToPatient={() => {}} onPdf={() => {}}
    onKiosk={() => {}} onNext={() => {}} onUnlock={() => {}}
    tweaks={{ options: OPTIONS, services: new Map(LIST.map(x => [x.id, x])), settings: PLAN_SETTINGS_DEFAULTS, onItem: () => {}, onRemoveItem: () => {}, onDiscount: () => {} }} />)
const text = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')

describe('the options for the patient (8.3), in each language', () => {
  for (const lang of PLAN_LANGS) {
    it(`${lang}: the clinic's words, the totals, "recommends" on B only, and nothing internal`, () => {
      const html = render(lang)
      const words = text(html)
      expect(words).toContain(pt(lang, 'yourOptions'))
      expect(words).toContain(pt(lang, 'greetingMany', { name: 'Anna' }))
      expect(words).toContain(`${s('Crown').raviplaan!.nimed![lang]} 21, 22, ${s('Crown').raviplaan!.materjalid[1].nimed![lang]}`)
      expect(words).toContain(`${s('Extraction').raviplaan!.nimed![lang]} 47`)
      expect(words).toContain(planMoney(lang, 883.5)) // (90 + 840) less 5 %
      expect(words).toContain(planMoney(lang, 600))
      expect(html.match(/data-plan-recommends/g)).toHaveLength(1)
      expect(words).toContain(pt(lang, 'doctorRecommends', { doctor: pt(lang, 'doctor', { name: 'Kask' }) }))
      expect(words).toContain(pt(lang, 'chooseThis'))
      expect(words).toContain(pt(lang, 'chosen'))
      for (const n of NEVER) expect(html, n).not.toContain(n)
      expect(html).toContain(`lang="${lang}"`)
      // Even the map's "Right" / "Left" are the plan's language, not the app's.
      expect(words).toContain(pt(lang, 'right'))
      if (pt(lang, 'right') !== t('caseChart.right')) expect(words).not.toContain(` ${t('caseChart.right')} `)
    })
  }

  it('the options keep the doctor\'s order, each with its own map', () => {
    const html = render('en')
    expect(html.indexOf('data-plan-option="A"')).toBeLessThan(html.indexOf('data-plan-option="B"'))
    expect(html.match(/data-chart="mouth-map"/g)).toHaveLength(2)
    expect(html).toContain('data-plan-mark="extraction"')
  })

  it('kiosk: no navigation, nothing but the language, Choose, and "Doctor"', () => {
    const html = render('lv')
    expect(html).not.toMatch(/<a\s/)
    // The maps' teeth are drawn as disabled buttons (read only, out of the tab order); the rest:
    const buttons = (html.match(/<button[^>]*>/g) ?? []).filter(b => !/disabled=""/.test(b))
    // four languages, two Choose, one Doctor.
    expect(buttons).toHaveLength(7)
    expect(html).toContain('data-plan-doctor')
    expect(html).not.toContain('data-plan-back')
    expect(html).not.toContain('data-plan-adjust')
    expect(html).not.toContain('data-plan-continue')
    expect(html).toContain('plan-page')
    // "Doctor" asks for a PIN (any colleague's who may write plans, sql/196), or the password
    // instead; no press-and-hold, no authenticator code.
    const src = readFileSync(join(__dirname, 'PlanOptions.tsx'), 'utf8')
    const dialog = readFileSync(join(__dirname, 'PinUnlockDialog.tsx'), 'utf8')
    expect(src).toContain('<PinUnlockDialog planId={p.planId ?? null} why="kiosk"')
    expect(dialog).toContain('checkClinicPin(pin, planId, why, person)')
    expect(dialog).toContain('checkMyPassword(value)')
    for (const s of [src, dialog]) {
      expect(s).not.toContain('FreshCodeDialog')
      expect(s).not.toContain('onPointerDown')
    }
  })

  it('present: plain buttons for the doctor, and still nothing internal', () => {
    for (const lang of PLAN_LANGS) {
      const html = render(lang, 'present')
      const words = text(html)
      expect(html).toContain('data-plan-back')
      expect(words).toContain(t('plan.backToPlan'))
      expect(words).toContain(t('plan.handTablet'))
      expect(words).toContain(t('plan.continueVisits'))
      expect(html.match(/data-plan-adjust/g)).toHaveLength(2)
      expect(html.match(/data-plan-choose/g)).toHaveLength(2)
      expect(html).not.toContain('data-plan-doctor')
      for (const n of NEVER) expect(html, n).not.toContain(n)
    }
  })

  it('the doctor\'s look has the PDF and "Show to patient", and gives nothing away either', () => {
    const html = render('et', 'doctor')
    expect(text(html)).toContain(t('plan.makePdf'))
    expect(text(html)).toContain(t('plan.showToPatient'))
    expect(text(html)).toContain(t('plan.footer'))
    for (const n of NEVER) expect(html, n).not.toContain(n)
  })
})

describe('the PDF (8.6)', () => {
  const pdf = (lang: (typeof PLAN_LANGS)[number]) => planPdfHtml({
    lang, clinicName: 'Wivo Clinic', patientName: 'Anna Aavik', doctorName: 'Kask', today: '2026-12-11', version: 2,
    title: 'Lower left and front', note: 'Please bring the X-ray', validUntil: '2027-01-10', deposit: 500, vat: vatOf(OPTIONS, LIST),
    options: patientOptions(OPTIONS, { lang, services: LIST, settings: PLAN_SETTINGS_DEFAULTS, deposit: 500, doctorName: 'Kask' }),
    maps: OPTIONS.map((o, i) => mouthMapSvg(today.kase, today.colors, { plan: layers[i], width: 360 })),
  })

  for (const lang of PLAN_LANGS) {
    it(`${lang}: the header, each option with its static map, lines, total and "recommends", the deposit, the validity, the version; nothing internal`, () => {
      const html = pdf(lang)
      const words = text(html)
      for (const w of [pt(lang, 'pdfTitle'), 'Wivo Clinic', 'Anna Aavik', pt(lang, 'doctor', { name: 'Kask' }), pt(lang, 'version', { n: 2 }),
        `${s('Extraction').raviplaan!.nimed![lang]} 47`, planMoney(lang, 883.5), planMoney(lang, 600), 'Please bring the X-ray',
        pt(lang, 'deposit', { amount: planMoney(lang, 500) }), pt(lang, 'vatIncluded')]) expect(words, w).toContain(w)
      expect(words).toContain(pt(lang, 'validUntil', { date: '' }).trim())
      expect(html.match(/<svg /g)).toHaveLength(2)
      expect(html).toContain('data-plan-mark="extraction"')
      expect(html.match(/class="badge"/g)).toHaveLength(1)
      for (const n of NEVER) expect(html, n).not.toContain(n)
      expect(html).not.toMatch(/<script|<a\s|onerror=|href=/i)
    })
  }

  it('a map that is not ours is left out', () => {
    const html = planPdfHtml({ lang: 'en', clinicName: '', patientName: '<b>x</b>', doctorName: null, today: '2026-12-11', version: 1, title: null, note: null,
      validUntil: null, deposit: 0, vat: 'included', options: [], maps: ['<svg><script>alert(1)</script></svg>'] })
    expect(html).not.toContain('<script>')
    expect(html).toContain('&lt;b&gt;x&lt;/b&gt;')
  })
})

describe('the PDF is recorded first, presented second, made last (8.6)', () => {
  const steps = (log: string[], fail?: 'record' | 'present') => ({
    record: async () => { log.push('record'); if (fail === 'record') throw new Error('no audit') },
    present: async () => { log.push('present'); if (fail === 'present') throw new Error('frozen'); return { prices_valid_until: '2027-01-10' } },
    html: (until: string | null) => { log.push(`html:${until}`); return '<html></html>' },
    toPdf: async () => { log.push('pdf'); return new Uint8Array([1]) },
    save: (name: string) => { log.push(`save:${name}`) },
  })

  it('in that order, with the validity the database set', async () => {
    const log: string[] = []
    await makePlanPdf(steps(log), 'Treatment plan Anna/Aavik 2026-12-11')
    expect(log).toEqual(['record', 'present', 'html:2027-01-10', 'pdf', 'save:Treatment plan AnnaAavik 2026-12-11.pdf'])
  })

  it('no audit entry: not presented, no file; not presented: no file', async () => {
    const a: string[] = []
    await expect(makePlanPdf(steps(a, 'record'), 'x')).rejects.toThrow('no audit')
    expect(a).toEqual(['record'])
    const b: string[] = []
    await expect(makePlanPdf(steps(b, 'present'), 'x')).rejects.toThrow('frozen')
    expect(b).toEqual(['record', 'present'])
  })

  it('the builder makes it this way: the export kind, then present_treatment_plan, then the file', () => {
    const src = readFileSync(join(__dirname, 'PlanBuilder.tsx'), 'utf8')
    const at = src.indexOf('await makePlanPdf({')
    expect(at).toBeGreaterThan(0)
    const call = src.slice(at, src.indexOf('save: downloadFile', at))
    expect(call.indexOf("record: () => recordExport('treatment_plan_pdf', 1, { options: views.length, language: lang })")).toBeGreaterThan(0)
    expect(call.indexOf("present: () => presentIn(lang, 'pdf')")).toBeGreaterThan(call.indexOf('record:'))
  })
})

describe('S4: a disabled button stays readable and says why (Kevin 2026-12-04)', () => {
  const doctor = (busy: boolean) => renderToStaticMarkup(
    <PlanOptions mode="doctor" lang="en" views={patientOptions(OPTIONS, { lang: 'en', services: LIST, settings: PLAN_SETTINGS_DEFAULTS, deposit: 500, doctorName: 'Kask' })}
      layers={layers} today={today} toothChart={28} patientName="Anna Aavik" doctorName="Kask" deposit={500} validUntil="2027-01-10"
      chosenId="opt-b" onLanguage={() => {}} onChoose={() => {}} onBack={() => {}} canPresent onShowToPatient={() => {}} onPdf={() => {}}
      onKiosk={() => {}} onNext={() => {}} onUnlock={() => {}} busy={busy}
      tweaks={{ options: OPTIONS, services: new Map(LIST.map(x => [x.id, x])), settings: PLAN_SETTINGS_DEFAULTS, onItem: () => {}, onRemoveItem: () => {}, onDiscount: () => {} }} />)

  it('the compare screen: while busy, the reason is written beside the buttons; none of them is faded', () => {
    const busy = doctor(true)
    expect(busy).toMatch(/data-plan-why[^>]*>[^<]*/)
    expect(text(busy)).toContain(t('plan.busyWait'))
    expect(busy).not.toMatch(/disabled:opacity/)
    expect(doctor(false)).not.toContain('data-plan-why')
  })

  it('the builder says why "Show to patient" is disabled; the page buttons are never faded, in every theme', () => {
    const builder = readFileSync(join(__dirname, 'PlanBuilder.tsx'), 'utf8')
    expect(builder).toContain("const showWhy: string | null = !hasItems ? t('plan.addTreatmentFirst') : busy || save.isPending ? t('plan.busyWait') : null")
    expect(builder).toContain('data-plan-show-why>{showWhy}</p>')
    expect(builder).not.toMatch(/btn-(on-page|page-primary) disabled:opacity/)
    const css = readFileSync(join(__dirname, '..', '..', 'styles', 'index.css'), 'utf8')
    expect(css).toMatch(/:root \.btn-on-page:disabled,\s*:root \.btn-page-primary:disabled \{\s*@apply cursor-not-allowed border-2 border-dashed border-page-ink\/70 bg-transparent text-page-ink shadow-none;\s*opacity: 1;/)
  })
})
