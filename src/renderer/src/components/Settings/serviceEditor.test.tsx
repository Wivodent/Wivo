/**
 * Settings -> Patient price list -> one service (test feedback B, 2026-12-04).
 * Server rendered: the section order, ONE price field, the visits table's
 * "Paid here" sum, visit 1 as the booking length, the website part collapsed
 * by default, and the list row naming each issue (A6). The bookkeeping that
 * keeps the older copies of each fact equal (inStep) is checked without React.
 */
import '../../lib/_domStub'
import { describe, it, expect, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { emptyPublicService, type PublicService } from '@shared/portal/publicService'
import { PLAN_SETTINGS_DEFAULTS } from '@shared/plan'
import { t } from '@/lib/i18n'

const services: PublicService[] = []

vi.mock('../../stores/useSettings', () => ({
  useSettings: () => ({
    settings: { visiidiTyybid: [{ nimi: 'Kontroll', hex: '#111' }, { nimi: 'Proovimine', hex: '#222' }], avalikudTeenused: services },
    addVisitType: () => {}, setPlanSetting: () => {},
    addPublicService: () => {}, removePublicService: () => {}, updatePublicService: () => {}, movePublicService: () => {},
  }),
  usePlanSettings: () => PLAN_SETTINGS_DEFAULTS,
  useVisitTypes: () => ({ types: [{ nimi: 'Kontroll', hex: '#111' }, { nimi: 'Proovimine', hex: '#222' }], hex: () => '#111' }),
  useWorkTypes: () => ({ types: [{ nimi: 'Kroon', hex: '#333' }] }),
}))
vi.mock('../../hooks/usePartners', () => ({ usePartnerOrgs: () => ({ data: [] }) }))
vi.mock('../../context/AuthContext', () => ({ useAuth: () => ({ clinic: { default_language: 'et' } }) }))

const { ServiceEditor, issueText } = await import('./ServiceEditor')
const { PublicServicesSection } = await import('./PublicServicesSection')
const { inStep, setPayShare, restOnLast, editorChecks, setWord, wordsOf, jobVisitOf } = await import('./serviceEditorModel')

const clean = (html: string) => html.replace(/<!-- -->/g, '')
const render = (s: PublicService) => clean(renderToStaticMarkup(<ServiceEditor teenus={s} onPatch={() => {}} defLang="et" />))
const esc = (s: string) => s.replace(/'/g, '&#x27;').replace(/"/g, '&quot;')

const crown = (more: Partial<PublicService> = {}): PublicService => ({
  ...emptyPublicService('kroon', 1),
  nimi: 'Kroon',
  raviplaan: { pakutav: true, kind: 'tooth', marks: 'restoration', hind: 600, materjalid: [] },
  samm: [
    { pealkiri: 'Prep', kestusMin: 60, tasuProtsent: 50 },
    { pealkiri: 'Fit', kestusMin: 30, ootaeg: { n: 2, unit: 'weeks' }, ootabLaborit: true, tasuProtsent: 30 },
  ],
  ...more,
})

describe('the service editor', () => {
  it('shows its parts in order: where, what, price, visits, lab work, website', () => {
    const html = render(crown())
    const at = ['where', 'what', 'price', 'visits', 'lab', 'website'].map(n => html.indexOf(`data-section="${n}"`))
    expect(at.every(i => i >= 0)).toBe(true)
    expect([...at].sort((a, b) => a - b)).toEqual(at)
    expect(html).toContain(t('serviceEditor.inPlans'))
    expect(html).toContain(t('serviceEditor.onWebsite'))
    for (const l of ['et', 'en', 'ru', 'lv']) expect(html).toContain(`data-lang-tab="${l}"`)
  })

  it('has ONE price field: no "price from / up to", no second per-unit or per-tooth price', () => {
    const html = render(crown())
    expect(html.match(/data-price-field/g)).toHaveLength(1)
    expect(html).toMatch(/data-price-field="true"[^>]*value="600"/)
    for (const k of ['settings.priceFrom', 'settings.priceUpTo', 'planPrice.pricePerUnitHelp', 'settings.pricePerTooth'] as const) {
      expect(html).not.toContain(`>${esc(t(k))}<`)
    }
    // The price part's own fields (before its materials) hold one number: the price.
    const head = html.split('data-section="price"')[1].split('border-t')[0]
    expect(head.match(/type="number"/g)).toHaveLength(1)
    // Treatment, tooth, implant, span unit: a jaw or the whole mouth only for a service saved with one.
    expect(html).not.toContain(`value="arch"`)
    expect(render(crown({ raviplaan: { pakutav: true, kind: 'arch', marks: 'restoration', hind: 900, materjalid: [] } }))).toContain(`value="arch"`)
  })

  it('warns live while "Paid here" does not add up to 100, and lists it before saving', () => {
    const off = render(crown())
    expect(off).toContain('data-pay-sum="off"')
    expect(off).toContain(esc(t('serviceEditor.paySumOff', { sum: 80 })))
    expect(off).toContain('data-check="pay_sum"')
    const ok = render(crown({ samm: [{ pealkiri: 'Prep', kestusMin: 60, tasuProtsent: 50 }, { pealkiri: 'Fit', kestusMin: 30, tasuProtsent: 50 }] }))
    expect(ok).toContain('data-pay-sum="ok"')
    expect(ok).not.toContain('data-check="pay_sum"')
  })

  it('visit 1 is the visit booked online: marked, and its length is the only length field', () => {
    const html = render(crown())
    expect(html).toMatch(/data-visit-row="0" data-booking-visit=""/)
    expect(html).not.toMatch(/data-visit-row="1" data-booking-visit/)
    expect(html).not.toContain(esc(t('settings.visitLengthMin')))
    expect(html.match(new RegExp(`aria-label="${esc(t('serviceEditor.colMin'))}"`, 'g'))).toHaveLength(2)
    // A service with no visits is one visit: its row carries the service's own length.
    const one = render({ ...emptyPublicService('hyg', 1), nimi: 'Hügieen', kestusMin: 45 })
    expect(one).toMatch(/data-visit-row="0" data-booking-visit=""/)
    expect(one).toMatch(/visit-0-min"[^>]*value="45"/)
  })

  it('the website part is collapsed by default, and its preview shows only while Website is on', () => {
    const html = render(crown())
    expect(html).toContain('data-section="website" data-open="false"')
    expect(html).not.toContain('data-website-body')
    expect(html).not.toContain('data-website-preview')
    expect(render(crown({ avalik: true }))).toContain('data-website-preview')
  })

  it('a partner\'s visit says its wait depends on the partner; the job line names the visit it is made at', () => {
    const s = crown()
    s.samm[1] = { ...s.samm[1], partnerilt: true }
    const html = render(s)
    expect(html).toContain('data-partner-wait')
    expect(html).toContain(esc(t('serviceEditor.jobAt', { n: 1, name: 'Prep' })))
  })

  it('the plan preview: the total and each payment, with the clinic\'s deposit', () => {
    const html = render(crown({ samm: [{ pealkiri: 'Prep', kestusMin: 60, tasuProtsent: 50 }, { pealkiri: 'Fit', kestusMin: 30, tasuProtsent: 50 }] }))
    expect(html).toContain('data-plan-total')
    expect(html).toContain('data-pay-row="deposit"')
    expect(html.match(/data-pay-row="visit"/g)).toHaveLength(2)
  })
})

describe('the list row names each issue (A6)', () => {
  it('in the app\'s language, not "1 issue"', () => {
    services.splice(0, services.length, { ...emptyPublicService('x', 1), nimi: 'Kroon', kestusMin: 30 })
    const html = clean(renderToStaticMarkup(<PublicServicesSection />))
    expect(html).toContain('data-row-issues')
    expect(html).toContain(esc(issueText('no_price')))
  })
})

describe('inStep: the older copies of each fact stay equal', () => {
  it('the clinic\'s words at the top level, the plan\'s names from the tabs', () => {
    let s = crown()
    s = inStep({ ...s, ...setWord(s, 'en', 'et', 'nimi', 'Crown') }, 'et')
    s = inStep({ ...s, ...setWord(s, 'et', 'et', 'hinnaMarkus', 'Sisaldab tsementeerimist') }, 'et')
    expect(s.keeled?.et).toEqual({ nimi: 'Kroon', hinnaMarkus: 'Sisaldab tsementeerimist' })
    expect(s.nimi).toBe('Kroon')
    expect(s.hinnaMarkus).toBe('Sisaldab tsementeerimist')
    expect(s.raviplaan?.nimed).toEqual({ et: 'Kroon', en: 'Crown' })
    expect(wordsOf(s, 'en', 'et')).toEqual({ nimi: 'Crown' })
  })

  it('the website range is the one price\'s lowest and highest; the calculator\'s price is the price', () => {
    const s = inStep(crown({
      kalkulaator: { hambaHind: 500, astmed: [{ alates: 4, hind: 550 }] },
      raviplaan: { pakutav: true, kind: 'tooth', marks: 'restoration', hind: 600, materjalid: [{ key: 'm1', nimi: 'Zr', hind: 800, teeb: 'in_house', laboriPaevad: 5, lisaPaevad: 0, toon: true }] },
    }), 'et')
    expect(s.kalkulaator?.hambaHind).toBe(600)
    expect([s.hinnaAlates, s.hinnaKuni]).toEqual([550, 800])
  })

  it('visit 1 is booked: its length is the service\'s; each wait keeps its days; the largest share bills for older builds', () => {
    const s = inStep({ ...crown(), kestusMin: 30, broneeritavSamm: 1 }, 'et')
    expect(s.kestusMin).toBe(60)
    expect(s.broneeritavSamm).toBe(0)
    expect(s.samm[1].ootaegPaevad).toBe(14)
    expect(s.samm.map(x => x.arveldab)).toEqual([true, undefined])
  })

  it('"Paid here": a change writes every share; "the rest on the last visit" makes 100', () => {
    const samm = [{ pealkiri: 'A' }, { pealkiri: 'B' }, { pealkiri: 'C' }]
    expect(setPayShare(samm, 0, 40).map(x => x.tasuProtsent)).toEqual([40, 0, 100])
    expect(restOnLast(setPayShare(samm, 0, 40)).map(x => x.tasuProtsent)).toEqual([40, 0, 60])
  })

  it('before saving: a lab visit without a work type, a language without a name; never a suggested wait', () => {
    const codes = editorChecks(crown(), 'et', ['et', 'lv']).map(c => c.code)
    expect(codes).toContain('lab_work_type')
    expect(codes).toContain('lang_name')
    expect(codes).not.toContain('no_price')
    // Q44, change 3: only the clinic's own and its patients' languages are flagged.
    const langs = editorChecks(crown(), 'et', ['et', 'lv']).find(c => c.code === 'lang_name')
    expect(langs && 'langs' in langs ? langs.langs : []).toEqual(['lv'])
    expect(editorChecks(crown(), 'et').map(c => c.code)).not.toContain('lang_name')
    expect(jobVisitOf(crown().samm)).toBe(0)
    expect(jobVisitOf([{ pealkiri: 'A' }])).toBeNull()
  })
})
