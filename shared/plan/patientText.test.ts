/**
 * The patient's dictionary and the patient's view of a plan
 * (docs/PLAN-TREATMENT-PLAN.md 8.3, 8.6, 14; decision 4):
 * - every word in en, et, ru and lv, none empty, none left in English, the
 *   same placeholders as the English;
 * - none of the forbidden words, in any language;
 * - the lines are the clinic's own words plus the teeth; the options keep the
 *   doctor's order; "{doctor} recommends" only where the doctor set it, with
 *   the name; the monthly amount only with the clinic's own instalments;
 * - nothing about who makes the work, the lab note or a changed price can
 *   reach what the patient sees.
 */
import { describe, expect, it } from 'vitest'
import { PLAN_LANGS, emptyPublicService, type PublicService } from '../portal/publicService'
import {
  PATIENT_TEXT, PATIENT_TEXT_KEYS, PLAN_LANG_NAMES, PLAN_SETTINGS_DEFAULTS, forbiddenWords, missingPatientNames, patientLine,
  patientOptions, planDate, planMoney, pt, shownForSnapshot, vatOf, type PatientOptionInput,
} from './index'

/** Words that are the same in English and in a translation, on purpose. */
const SAME_AS_ENGLISH = new Set(['lv.doctor'])

describe('the patient dictionary (decision 4)', () => {
  it('has every key in all four languages, none empty, and nothing else', () => {
    for (const lang of PLAN_LANGS) {
      expect(Object.keys(PATIENT_TEXT[lang]).sort(), lang).toEqual([...PATIENT_TEXT_KEYS].sort())
      for (const k of PATIENT_TEXT_KEYS) expect(PATIENT_TEXT[lang][k]?.trim(), `${lang}.${k}`).toBeTruthy()
    }
  })

  it('no translation falls back to the English words', () => {
    const same: string[] = []
    for (const lang of ['et', 'ru', 'lv'] as const) {
      for (const k of PATIENT_TEXT_KEYS) if (PATIENT_TEXT[lang][k] === PATIENT_TEXT.en[k] && !SAME_AS_ENGLISH.has(`${lang}.${k}`)) same.push(`${lang}.${k}`)
    }
    expect(same).toEqual([])
  })

  it('every translation has exactly the English placeholders', () => {
    const holders = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map(m => m[1]).sort()
    for (const lang of PLAN_LANGS) for (const k of PATIENT_TEXT_KEYS) expect(holders(PATIENT_TEXT[lang][k]), `${lang}.${k}`).toEqual(holders(PATIENT_TEXT.en[k]))
  })

  it('says none of the forbidden words (14), in any language; "recommends" always with {doctor}', () => {
    for (const lang of PLAN_LANGS) {
      for (const k of PATIENT_TEXT_KEYS) expect(forbiddenWords(PATIENT_TEXT[lang][k]), `${lang}.${k}`).toEqual([])
      expect(PATIENT_TEXT[lang].doctorRecommends).toContain('{doctor}')
    }
    expect(Object.values(PLAN_LANG_NAMES).flatMap(forbiddenWords)).toEqual([])
  })

  it('fills placeholders, and formats money and dates for the language', () => {
    expect(pt('en', 'option', { label: 'B' })).toBe('Option B')
    expect(pt('lv', 'validUntil', { date: 'x' })).toBe('Cenas spēkā līdz x')
    const n = (s: string) => s.replace(/\s/g, ' ')
    expect(n(planMoney('et', 12964))).toBe('12 964 €')
    expect(n(planMoney('et', 2964))).toBe('2964 €')
    expect(n(planMoney('en', 2964))).toBe('2,964 €')
    expect(n(planMoney('lv', 420.5))).toBe('420,50 €')
    expect(planDate('en', '2027-04-02')).toBe('2 April 2027')
    expect(planDate('lv', '2027-04-02')).toMatch(/2027/)
    expect(planDate('ru', '2027-04-02')).toMatch(/апреля 2027/)
    expect(planDate('en', null)).toBe('')
  })
})

const svc = (id: string, more: Partial<PublicService>): PublicService => ({ ...emptyPublicService(id, 1), nimi: id, ...more })
const LIST: PublicService[] = [
  svc('Crown', { raviplaan: { pakutav: true, kind: 'tooth', marks: 'restoration', nimed: { et: 'Kroon', ru: 'Коронка', lv: 'Kronis', en: 'Crown' }, materjalid: [
    { key: 'zr', nimi: 'Zr', nimed: { en: 'full ceramic', et: 'täiskeraamika', ru: 'цельная керамика' }, hind: 320, teeb: 'in_house', laboriPaevad: 5, lisaPaevad: 0, toon: true },
    { key: 'px', nimi: 'Px', nimed: { en: 'pressed ceramic', et: 'pressitud keraamika', ru: 'прессованная керамика', lv: 'presēta keramika' }, hind: 420, teeb: 'partner', partnerOrg: 'org-PARTNER', laboriPaevad: 5, lisaPaevad: 4, toon: true }] } }),
  svc('Extraction', { raviplaan: { pakutav: true, kind: 'tooth', marks: 'extraction', hind: 90, nimed: { en: 'Extraction', et: 'Hamba eemaldamine', ru: 'Удаление', lv: 'Ekstrakcija' }, materjalid: [] } }),
  svc('Denture', { kmSisaldub: false, raviplaan: { pakutav: true, kind: 'arch', marks: 'none', hind: 900, materjalid: [] } }),
]
const item = (id: string, service_id: string, teeth: number[], more: Partial<PatientOptionInput['items'][number]> = {}): PatientOptionInput['items'][number] => ({
  id, service_id, teeth, names: { nimi: service_id }, material_key: null, material_names: null, arch: null,
  lab_days: 0, extra_days: 0, unit_price: 0, qty: teeth.length || 1, price_override: null, ...more,
})
const options: PatientOptionInput[] = [
  { id: 'a', label: 'A', title: null, subtitle: null, doctor_recommends: false, discount_pct: 5, discount_amount: null, items: [
    item('1', 'Extraction', [47], { unit_price: 90 }),
    item('2', 'Crown', [21, 22], { material_key: 'px', material_names: { nimi: 'Px' }, unit_price: 420, lab_days: 5, extra_days: 4, price_override: 799 }),
  ] },
  // Cheaper, but second: the doctor's order stays.
  { id: 'b', label: 'B', title: 'Basic', subtitle: 'Fewer visits', doctor_recommends: true, discount_pct: null, discount_amount: null, items: [
    item('3', 'Crown', [17], { material_key: 'zr', material_names: { nimi: 'Zr' }, unit_price: 320 }),
  ] },
]
const ctx = { lang: 'en' as const, services: LIST, settings: PLAN_SETTINGS_DEFAULTS, deposit: 500, doctorName: 'Kask' }

describe('what the patient sees of a plan (8.3)', () => {
  it('the lines are the clinic\'s own words in the plan\'s language, plus the teeth', () => {
    expect(patientOptions(options, ctx)[0].lines).toEqual(['Extraction 47', 'Crown 21, 22, pressed ceramic'])
    expect(patientOptions(options, { ...ctx, lang: 'lv' })[0].lines).toEqual(['Ekstrakcija 47', 'Kronis 21, 22, presēta keramika'])
    expect(patientOptions(options, { ...ctx, lang: 'ru' })[1].lines).toEqual(['Коронка 17, цельная керамика'])
    // No Latvian word for the material: the clinic's own name, after the doctor confirmed the list below.
    expect(patientOptions(options, { ...ctx, lang: 'lv' })[1].lines).toEqual(['Kronis 17, Zr'])
    expect(patientLine(item('4', 'Denture', [], { arch: 'upper' }), LIST, 'et')).toBe('Denture, ülalõug')
  })

  it('options in the doctor\'s order, the title the doctor\'s or "Option A", totals with the changed price, never a marker', () => {
    const v = patientOptions(options, ctx)
    expect(v.map(o => o.label)).toEqual(['A', 'B'])
    expect(v.map(o => o.heading)).toEqual(['Option A', 'Basic'])
    expect(v[1].subtitle).toBe('Fewer visits')
    expect(v[0]).toMatchObject({ treatment: 889, discount: 44.45, total: 844.55 })
    expect(v[1].total).toBe(320)
  })

  it('"{doctor} recommends" only on the option the doctor marked, with the name', () => {
    const v = patientOptions(options, ctx)
    expect(v.map(o => o.recommends)).toEqual([null, 'Dr. Kask recommends'])
    expect(patientOptions(options, { ...ctx, lang: 'et' })[1].recommends).toBe('dr Kask soovitab')
    expect(patientOptions(options, { ...ctx, doctorName: null })[1].recommends).toBe('Your doctor recommends')
  })

  it('the monthly amount only with the clinic\'s own instalments, the figure the schedule uses (after the deposit)', () => {
    expect(patientOptions(options, ctx).every(o => o.monthly === null)).toBe(true)
    const v = patientOptions(options, { ...ctx, settings: { ...PLAN_SETTINGS_DEFAULTS, planInstalments: 12 } })
    expect(v[0].monthly).toEqual({ months: 12, amount: 28.71 })
  })

  it('carries nothing about who makes the work, the lab\'s days or a changed price', () => {
    const text = JSON.stringify([patientOptions(options, ctx), shownForSnapshot(patientOptions(options, ctx), 'en', 'pdf', 500)])
    for (const s of ['org-PARTNER', 'partner', 'lab_days', 'extra_days', 'price_override', 'Px"', 'in_house']) expect(text, s).not.toContain(s)
  })

  it('lists the clinic\'s names that have no word in the language, each once', () => {
    expect(missingPatientNames(options, LIST, 'en')).toEqual([])
    expect(missingPatientNames(options, LIST, 'lv')).toEqual(['Zr'])
    expect(missingPatientNames([{ items: [item('5', 'Denture', [], { arch: 'both' }), item('6', 'Denture', [])] }], LIST, 'ru')).toEqual(['Denture'])
  })

  it('VAT: included, added, or marked on each line when the treatments differ', () => {
    expect(vatOf(options, LIST)).toBe('included')
    expect(vatOf([{ items: [item('7', 'Denture', [])] }], LIST)).toBe('added')
    const mixed = [...options, { ...options[1], id: 'c', label: 'C', doctor_recommends: false, items: [item('8', 'Denture', [], { arch: 'lower' })] }]
    expect(vatOf(mixed, LIST)).toBe('mixed')
    expect(patientOptions(mixed, ctx)[2].lines).toEqual(['Denture, lower jaw (+ VAT)'])
  })
})
