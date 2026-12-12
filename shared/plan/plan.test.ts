/**
 * The plan's arithmetic against the boards' own numbers
 * (docs/PLAN-TREATMENT-PLAN.md 6, fixtures 1-4), and the rule that Wivo ships
 * no clinical defaults (14): every step, wait and material below is the test
 * clinic's own entry, as a clinic types it into Settings -> Patient price list.
 */
import { describe, it, expect } from 'vitest'
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { emptyPublicService, type PublicService } from '../portal/publicService'
import {
  PLAN_SETTINGS_DEFAULTS, addWorkingDays, clampDiscountPct, estimateOption, forbiddenWords, itemTotal, missingNames, nameIn,
  offeredInPlans, optionTotals, outsidePublishedRange, paymentSchedule, planSettingsOf, qtyFor, scheduleSum, splitIntoVisits,
  unitPriceFor, workingDayFrom, type PlanItemLike, type PlanOptionLike,
} from './index'

const svc = (id: string, jarjekord: number, more: Partial<PublicService>): PublicService => ({ ...emptyPublicService(id, jarjekord), nimi: id, ...more })

/** The test clinic's own price list: the boards' five treatments. */
const LIST: PublicService[] = [
  svc('extraction', 6, {
    samm: [{ pealkiri: 'Extraction', liik: 'treatment', kestusMin: 30 }],
    raviplaan: { pakutav: true, kind: 'tooth', marks: 'extraction', hind: 90, materjalid: [] },
  }),
  svc('implant', 3, {
    samm: [
      { pealkiri: 'Surgery', liik: 'surgery', kestusMin: 60, arveldab: true },
      { pealkiri: 'Scan', liik: 'scan', kestusMin: 20, ootaegPaevad: 90 },
    ],
    raviplaan: { pakutav: true, kind: 'tooth', marks: 'implant', restoration: 'implant_crown', hind: 1150, materjalid: [] },
  }),
  svc('bridge', 5, {
    samm: [{ pealkiri: 'Scan', liik: 'scan', kestusMin: 20 }, { pealkiri: 'Fit', liik: 'fit', kestusMin: 20, ootabLaborit: true }],
    raviplaan: { pakutav: true, kind: 'bridge', marks: 'restoration', restoration: 'bridge', materjalid: [
      { key: 'zr', nimi: 'Zirconia', hind: 240, teeb: 'in_house', laboriPaevad: 5, lisaPaevad: 0, toon: true },
    ] },
  }),
  svc('emax', 2, {
    samm: [{ pealkiri: 'Scan', liik: 'scan', kestusMin: 20 }, { pealkiri: 'Fit', liik: 'fit', kestusMin: 45, ootabLaborit: true }],
    raviplaan: { pakutav: true, kind: 'tooth', marks: 'restoration', restoration: 'crown', materjalid: [
      { key: 'emax', nimi: 'e.max layered', hind: 420, teeb: 'partner', partnerOrg: 'org-dentiks', laboriPaevad: 5, lisaPaevad: 4, toon: true },
    ] },
  }),
  svc('crown', 1, {
    samm: [{ pealkiri: 'Scan', liik: 'scan', kestusMin: 20 }, { pealkiri: 'Fit', liik: 'fit', kestusMin: 25, ootabLaborit: true }],
    raviplaan: { pakutav: true, kind: 'tooth', marks: 'restoration', restoration: 'crown', materjalid: [
      { key: 'zr', nimi: 'Zirconia', hind: 320, teeb: 'in_house', laboriPaevad: 5, lisaPaevad: 0, toon: true },
      { key: 'mc', nimi: 'Metal-ceramic', hind: 240, teeb: 'in_house', laboriPaevad: 5, lisaPaevad: 0, toon: true },
    ] },
  }),
]

const item = (id: string, service_id: string, teeth: number[], unit_price: number, more: Partial<PlanItemLike> = {}): PlanItemLike => ({
  id, service_id, teeth, material_key: null, lab_days: 0, extra_days: 0, unit_price, qty: teeth.length || 1, price_override: null, ...more,
})

/** The board's Plan A. */
const PLAN_A: PlanOptionLike = {
  discount_pct: 5, discount_amount: null,
  items: [
    item('x47', 'extraction', [47], 90),
    item('i36', 'implant', [36], 1150),
    item('b35', 'bridge', [35, 36, 37], 240, { material_key: 'zr', lab_days: 5 }),
    item('e21', 'emax', [21, 22], 420, { material_key: 'emax', lab_days: 5, extra_days: 4 }),
    item('c17', 'crown', [17], 320, { material_key: 'zr', lab_days: 5 }),
  ],
}
const SETTINGS = { ...PLAN_SETTINGS_DEFAULTS, planPayAllDiscountPct: 3 }
/** Easter 2027: Good Friday and Easter Monday. */
const CLOSED = ['2027-03-26', '2027-03-29']

describe('fixture 1: the totals (3 120 / -156 / 2 964)', () => {
  it('adds up the board\'s Plan A', () => {
    expect(PLAN_A.items.map(itemTotal)).toEqual([90, 1150, 720, 840, 320])
    expect(optionTotals(PLAN_A)).toEqual({ treatment: 3120, discount: 156, total: 2964 })
  })

  it('a fixed discount, a hand-changed price, and never below zero', () => {
    expect(optionTotals({ ...PLAN_A, discount_amount: 120 })).toEqual({ treatment: 3120, discount: 120, total: 3000 })
    expect(itemTotal({ unit_price: 420, qty: 2, price_override: 800 })).toBe(800)
    expect(optionTotals({ discount_pct: null, discount_amount: 9999, items: [item('a', 'x', [11], 100)] }).total).toBe(0)
    expect(optionTotals({ discount_pct: null, discount_amount: null, items: [] })).toEqual({ treatment: 0, discount: 0, total: 0 })
  })
})

describe('fixture 2: the split into four visits', () => {
  const visits = splitIntoVisits(PLAN_A.items, LIST, SETTINGS, '2026-12-14', CLOSED)
  const ids = visits.map(v => v.steps.map(s => `${s.itemId}:${s.stepNo}`).sort())

  it('surgery and extraction; all scans; the bridge and crown 17 fits; the e.max fit', () => {
    expect(ids).toEqual([
      ['i36:0', 'x47:0'],
      ['b35:0', 'c17:0', 'e21:0', 'i36:1'],
      ['b35:1', 'c17:1'],
      ['e21:1'],
    ])
  })

  it('on the fixture calendar: 90 days of healing, then 5 working days, then 5 + 4 over Easter', () => {
    expect(visits.map(v => v.day)).toEqual(['2026-12-14', '2027-03-15', '2027-03-22', '2027-03-30'])
    expect(visits.map(v => v.chairMin)).toEqual([90, 20, 45, 45])
    expect(visits.map(v => v.kind)).toEqual(['surgery', 'scan', 'fit', 'fit'])
    expect(visits[1].steps.find(s => s.itemId === 'i36')!.wait).toEqual({ days: 90, lab: false })
    expect(visits[3].steps[0].wait).toEqual({ days: 9, lab: true })
  })

  it('the estimate: 4 visits, about 4 months, ready earliest the e.max fit', () => {
    expect(estimateOption(PLAN_A.items, LIST, SETTINGS, '2026-12-11', CLOSED)).toEqual({ visits: 4, months: 4, readyEarliest: '2027-03-30' })
  })

  it('without "scans together" each scan stays on its own day', () => {
    const apart = splitIntoVisits(PLAN_A.items, LIST, { ...SETTINGS, planScanTogether: false }, '2026-12-14', CLOSED)
    const scanDay = (id: string) => apart.find(v => v.steps.some(s => s.itemId === id && s.kind === 'scan'))!.day
    expect(['b35', 'c17', 'e21'].map(scanDay).every(d => d < '2027-01-01')).toBe(true)
    expect(scanDay('i36')).toBe('2027-03-15')
    expect(apart.length).toBeGreaterThan(4)
  })

  it('a visit past the longest chair time starts a new one', () => {
    const v = splitIntoVisits(PLAN_A.items.slice(0, 2), LIST, { ...SETTINGS, planMaxVisitMin: 60 }, '2026-12-14')
    expect(v.map(x => [x.day, x.chairMin])).toEqual([['2026-12-14', 30], ['2026-12-15', 60], ['2027-03-15', 20]])
  })

  it('no steps at all: everything in one visit (no clinical defaults)', () => {
    const bare = LIST.map(s => ({ ...s, samm: [] }))
    const v = splitIntoVisits(PLAN_A.items, bare, SETTINGS, '2026-12-12')
    expect(v).toHaveLength(1)
    expect(v[0].day).toBe('2026-12-14')
    expect(v[0].chairMin).toBe(0)
    expect(v[0].steps.every(s => s.bills)).toBe(true)
    expect(splitIntoVisits(PLAN_A.items, [], SETTINGS, '2026-12-14')).toHaveLength(1)
    expect(estimateOption([], LIST, SETTINGS, '2026-12-11')).toEqual({ visits: 0, months: 0, readyEarliest: null })
  })
})

describe('fixture 3: per visit, 678 / 0 / 988 / 798', () => {
  const visits = splitIntoVisits(PLAN_A.items, LIST, SETTINGS, '2026-12-14', CLOSED)

  it('pays each item at its billing step, less 5 %, the deposit off the first', () => {
    const s = paymentSchedule(PLAN_A, visits, 'per_visit', 500, SETTINGS)
    expect(s.rows.map(r => [r.kind, r.amount])).toEqual([['deposit', 500], ['visit', 678], ['visit', 0], ['visit', 988], ['visit', 798]])
    expect(s.rows[0].due).toBeNull()
    expect(s.rows[1].due).toBe('2026-12-14')
    expect(scheduleSum(s)).toBe(2964)
  })

  it('all at once: 3 % on top of the package discount (2 875.08), less the deposit at the first visit', () => {
    const s = paymentSchedule(PLAN_A, visits, 'all_at_once', 500, SETTINGS)
    expect(s.total).toBe(2875.08)
    expect(s.rows.map(r => [r.kind, r.amount, r.due])).toEqual([['deposit', 500, null], ['all', 2375.08, '2026-12-14']])
  })

  it('the clinic\'s own instalments: 12 x 205.33 after a 500 deposit, the cents on the last', () => {
    const s = paymentSchedule(PLAN_A, visits, 'instalments', 500, { ...SETTINGS, planInstalments: 12 })
    const parts = s.rows.filter(r => r.kind === 'instalment')
    expect(parts).toHaveLength(12)
    expect(parts[0].amount).toBe(205.33)
    expect(parts[11].amount).toBe(205.37)
    expect(parts.map(p => p.due).slice(0, 3)).toEqual(['2026-12-14', '2027-01-14', '2027-02-14'])
    expect(scheduleSum(s)).toBe(2964)
  })
})

describe('fixture 4: a deposit larger than the first payment carries over', () => {
  it('1 500: visit 1 pays nothing, the rest of it comes off visit 3', () => {
    const visits = splitIntoVisits(PLAN_A.items, LIST, SETTINGS, '2026-12-14', CLOSED)
    const s = paymentSchedule(PLAN_A, visits, 'per_visit', 1500, SETTINGS)
    expect(s.rows.map(r => r.amount)).toEqual([1500, 0, 0, 666, 798])
    expect(scheduleSum(s)).toBe(2964)
  })

  it('a deposit above the total is the total; none is no row', () => {
    const visits = splitIntoVisits(PLAN_A.items, LIST, SETTINGS, '2026-12-14', CLOSED)
    expect(paymentSchedule(PLAN_A, visits, 'per_visit', 5000, SETTINGS).deposit).toBe(2964)
    expect(paymentSchedule(PLAN_A, visits, 'per_visit', 0, SETTINGS).rows[0].kind).toBe('visit')
  })
})

describe('prices from the patient price list', () => {
  it('the material\'s price; else the calculator with its tiers; else the plan price; else none', () => {
    expect(unitPriceFor(LIST[4], 'mc', 1)).toBe(240)
    const calc = svc('c', 1, { kalkulaator: { hambaHind: 400, astmed: [{ alates: 4, hind: 350 }, { alates: 8, hind: 320 }] }, raviplaan: { pakutav: true, kind: 'tooth', marks: 'restoration', hind: 999, materjalid: [] } })
    expect([1, 4, 7, 8].map(n => unitPriceFor(calc, null, n))).toEqual([400, 350, 350, 320])
    expect(unitPriceFor(LIST[0], null, 1)).toBe(90)
    expect(unitPriceFor(svc('none', 1, {}), null, 1)).toBeNull()
  })

  it('the units: teeth, bridge units, jaws, once', () => {
    expect(qtyFor('tooth', [21, 22])).toBe(2)
    expect(qtyFor('bridge', [35, 36, 37])).toBe(3)
    expect(qtyFor('arch', [11, 41])).toBe(2)
    expect(qtyFor('arch', [], 'upper')).toBe(1)
    expect(qtyFor('mouth', [])).toBe(1)
    expect(qtyFor('item', [11, 12])).toBe(1)
  })

  it('the builder lists the offered treatments in the clinic\'s order, whatever the prices', () => {
    expect(offeredInPlans(LIST).map(s => s.id)).toEqual(['crown', 'emax', 'implant', 'bridge', 'extraction'])
    expect(offeredInPlans([...LIST, svc('website-only', 0, {})]).map(s => s.id)).not.toContain('website-only')
  })

  it('warns when a plan price is outside the website\'s published range', () => {
    expect(outsidePublishedRange({ ...LIST[4], hinnaAlates: 250, hinnaKuni: 400 })).toEqual([240])
    expect(outsidePublishedRange(LIST[4])).toEqual([])
  })
})

describe('settings', () => {
  it('missing or wrong values take their defaults; the default discount is within the maximum', () => {
    expect(planSettingsOf(undefined)).toEqual(PLAN_SETTINGS_DEFAULTS)
    expect(planSettingsOf({ planDiscountPct: 15, planDiscountMaxPct: 8, planMaxVisitMin: 'x', planInstalments: 12 }))
      .toMatchObject({ planDiscountPct: 8, planDiscountMaxPct: 8, planMaxVisitMin: 120, planInstalments: 12 })
    expect(clampDiscountPct(25, { planDiscountMaxPct: 10 })).toBe(10)
    expect(clampDiscountPct(-3, { planDiscountMaxPct: 10 })).toBe(0)
  })

  it('working days skip weekends and the clinic\'s closed days', () => {
    expect(workingDayFrom('2026-12-12', new Set())).toBe('2026-12-14')
    expect(addWorkingDays('2027-03-15', 9, new Set(CLOSED))).toBe('2027-03-30')
  })
})

describe('words', () => {
  it('the patient\'s word in the plan\'s language, else the clinic\'s name; the missing languages listed', () => {
    expect(nameIn({ lv: 'Kronis' }, 'lv', 'Crown')).toBe('Kronis')
    expect(nameIn({ lv: ' ' }, 'lv', 'Crown')).toBe('Crown')
    expect(missingNames({ en: 'Crown', et: 'Kroon' }, ['en', 'et', 'ru', 'lv'])).toEqual(['ru', 'lv'])
  })

  it('the forbidden words are caught in every language; "doctor recommends" is allowed', () => {
    for (const bad of ['Generated plan', 'AI plan', 'Suggested', 'Recommended by Wivo', 'The best option', 'Parim valik', 'Лучший вариант', 'Labākais variants', 'Plāns no ИИ'])
      expect(forbiddenWords(bad), bad).not.toEqual([])
    for (const ok of ['Dr. Kask recommends', 'Arst soovitab', 'Врач рекомендует', 'Ārsts iesaka', 'Treatment plan builder'])
      expect(forbiddenWords(ok), ok).toEqual([])
  })
})

describe('no clinical defaults in shared/plan (14)', () => {
  const dir = __dirname
  const code = readdirSync(dir).filter(f => f.endsWith('.ts') && !f.endsWith('.test.ts'))
    .map(f => [f, readFileSync(join(dir, f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '')] as const)

  it('no built-in steps, waits, prices or materials', () => {
    for (const [f, src] of code) {
      expect(src, f).not.toMatch(/\b(pealkiri|kestusMin|ootaegPaevad|laboriPaevad|lisaPaevad|hind|hambaHind)\s*:\s*-?\d/)
      expect(src, f).not.toMatch(/\b(samm|materjalid|astmed)\s*:\s*\[\s*\{/)
      expect(src, f).not.toMatch(/zircon|e\.?max|ceramic|titan|composite|implant crown/i)
    }
  })

  it('the only numbers are calendar and money arithmetic, and the clinic settings\' defaults', () => {
    // 3 and 24: labTurnaround's fewest jobs for a hint and the hours of a day (statistics, not a clinical number).
    // 8 and 18: the hours the clinic's week shows when it has set none (booking.ts; a display, not a clinical number).
    const allowed = new Set(['0', '1', '2', '3', '4', '5', '6', '7', '8', '10', '12', '15', '18', '24', '30', '31', '60', '100', '120', '365', '366', '500', '600', '86_400_000', '1e6'])
    for (const [f, src] of code) {
      const numbers = [...src.replace(/'[^']*'/g, "''").matchAll(/(?<![\w.])(\d[\d_]*(?:\.\d+)?(?:e\d+)?)(?![\w])/g)].map(m => m[1])
      expect(numbers.filter(n => !allowed.has(n)), f).toEqual([])
    }
  })
})
