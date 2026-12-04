/**
 * Treatment plan test feedback (Kevin, 2026-12-04): the doctor's title once
 * (A2), a treatment's visits counted (A4), a per-unit price "from ... per
 * tooth" (A5), the website's issues as codes (A6), "Paid here" % per visit
 * (D1) and waits with their unit (E1). Every step, wait and price below is
 * the test clinic's own entry.
 */
import { describe, it, expect } from 'vitest'
import { emptyPublicService, stepWait, waitInDays, type PublicService } from '../portal/publicService'
import { publicPlanSummary, publicPriceRange, publishIssues, publishProblems, totalDays } from '../portal/publicQuote'
import {
  PLAN_SETTINGS_DEFAULTS, boardFromSplit, estimateOption, hasDoctorTitle, patientDoctor, payPctsOf, payProblems,
  paymentSchedule, recommendsText, setStepPay, splitIntoVisits, splitOf, stepKindOf, waitBefore, withDoctorTitle,
  type PlanOptionLike,
} from './index'

const svc = (id: string, more: Partial<PublicService>): PublicService => ({ ...emptyPublicService(id, 1), nimi: id, ...more })
const SETTINGS = { ...PLAN_SETTINGS_DEFAULTS }
let n = 0
const newId = () => `id${++n}`

describe('A2: the title once, in every language', () => {
  it('knows a name that already carries a title', () => {
    for (const name of ['Dr. Meeme Luks', 'Dr.Meeme Luks', 'dr Kask', 'DR KASK', 'Д-р Иванов', 'др. Иванов', 'врач Петров', 'Doctor Who', 'Doktor Tamm']) {
      expect(hasDoctorTitle(name), name).toBe(true)
    }
    for (const name of ['Drew Barrymore', 'Meeme Luks', 'Andres Dreimann', '', null]) expect(hasDoctorTitle(name), String(name)).toBe(false)
  })

  it('never writes "Dr. Dr.Meeme Luks" or "dr Dr.Meeme Luks"', () => {
    for (const lang of ['en', 'et', 'ru', 'lv'] as const) {
      expect(patientDoctor(lang, 'Dr.Meeme Luks')).toBe('Dr.Meeme Luks')
      expect(recommendsText(lang, 'Dr.Meeme Luks')).not.toMatch(/(dr|д-р)\.?\s+dr/i)
    }
    expect(patientDoctor('en', 'Kask')).toBe('Dr. Kask')
    expect(patientDoctor('et', 'Kask')).toBe('dr Kask')
    expect(withDoctorTitle('  dr Kask ', n => `Dr. ${n}`)).toBe('dr Kask')
  })
})

describe('A4: three visits with empty waits are three visits', () => {
  const three = svc('three', {
    samm: [{ pealkiri: 'One', kestusMin: 30 }, { pealkiri: 'Two', kestusMin: 30 }, { pealkiri: 'Three', kestusMin: 30 }],
    raviplaan: { pakutav: true, kind: 'item', marks: 'none', hind: 300, materjalid: [] },
  })
  const item = { id: 'i1', service_id: 'three', lab_days: 0, extra_days: 0 }

  it('the split puts each on its own working day', () => {
    const v = splitIntoVisits([item], [three], SETTINGS, '2026-12-07') // a Monday
    expect(v.map(x => x.day)).toEqual(['2026-12-07', '2026-12-08', '2026-12-09'])
    expect(estimateOption([item], [three], SETTINGS, '2026-12-04').visits).toBe(3)
  })

  it('two treatments still share a visit; only a treatment\'s own next step moves on', () => {
    const v = splitIntoVisits([item, { ...item, id: 'i2' }], [three], SETTINGS, '2026-12-07')
    expect(v).toHaveLength(3)
    expect(v[0].steps.map(s => s.itemId)).toEqual(['i1', 'i2'])
  })

  it('the website says "3 visiidiga", never "ühe visiidiga"', () => {
    expect(publicPlanSummary(three).kestusTekst).toBe('3 visiidiga')
    expect(publicPlanSummary(svc('one', { samm: [{ pealkiri: 'One' }] })).kestusTekst).toBe('ühe visiidiga')
    expect(totalDays(three.samm)).toBe(2)
  })
})

describe('E1: waits in hours, days, weeks and months', () => {
  it('keeps the days in step for older builds and the website', () => {
    expect(waitInDays({ n: 3, unit: 'months' })).toBe(90)
    expect(waitInDays({ n: 2, unit: 'weeks' })).toBe(14)
    expect(waitInDays({ n: 4, unit: 'hours' })).toBe(0)
    expect(stepWait({ ootaegPaevad: 10 })).toEqual({ n: 10, unit: 'days' })
    expect(stepWait({ ootaeg: { n: 3, unit: 'months' }, ootaegPaevad: 90 })).toEqual({ n: 3, unit: 'months' })
    expect(stepWait({})).toBeNull()
  })

  it('a same-day print: a later visit on the same day', () => {
    const print = svc('print', {
      samm: [{ pealkiri: 'Scan', kestusMin: 20 }, { pealkiri: 'Fit', kestusMin: 30, ootaeg: { n: 3, unit: 'hours' } }],
      raviplaan: { pakutav: true, kind: 'tooth', marks: 'restoration', hind: 400, materjalid: [] },
    })
    const v = splitIntoVisits([{ id: 'p', service_id: 'print', lab_days: 0, extra_days: 0 }], [print], SETTINGS, '2026-12-07')
    expect(v).toHaveLength(2)
    expect(v[0].day).toBe('2026-12-07')
    expect(v[1].day).toBe('2026-12-07')
    const board = boardFromSplit(v, newId)
    expect(waitBefore(board, board.visits[1].id)).toMatchObject({ unit: 'hours', n: 3 })
    expect(publicPlanSummary(print).sammud[1].ootaegTekst).toBe('samal päeval')
  })

  it('months, with the unit kept for "after 3 months"', () => {
    const implant = svc('implant', {
      samm: [{ pealkiri: 'Surgery', kestusMin: 60 }, { pealkiri: 'Scan', kestusMin: 20, ootaeg: { n: 3, unit: 'months' }, ootaegPaevad: 90 }],
      raviplaan: { pakutav: true, kind: 'tooth', marks: 'implant', hind: 1150, materjalid: [] },
    })
    const v = splitIntoVisits([{ id: 'x', service_id: 'implant', lab_days: 0, extra_days: 0 }], [implant], SETTINGS, '2026-12-07')
    expect(v[1].day).toBe('2027-03-08')
    expect(v[1].steps[0].wait).toEqual({ days: 90, lab: false, unit: 'months', n: 3 })
  })

  it('E3: a partner\'s lab wait depends on the partner until one is picked', () => {
    const crown = svc('crown', {
      samm: [{ pealkiri: 'Scan', kestusMin: 20 }, { pealkiri: 'Fit', kestusMin: 30, ootabLaborit: true, partnerilt: true, ootaeg: { n: 7, unit: 'days' } }],
      raviplaan: { pakutav: true, kind: 'tooth', marks: 'restoration', hind: 400, materjalid: [] },
    })
    const open = splitIntoVisits([{ id: 'c', service_id: 'crown', lab_days: 0, extra_days: 0, made_by: 'partner', partner_org: null }], [crown], SETTINGS, '2026-12-07')
    expect(open[1].steps[0].partnerWait).toBe(true)
    const board = boardFromSplit(open, newId)
    expect(waitBefore(board, board.visits[1].id)).toMatchObject({ partner: true })
    const picked = splitIntoVisits([{ id: 'c', service_id: 'crown', lab_days: 9, extra_days: 2, made_by: 'partner', partner_org: 'org-1' }], [crown], SETTINGS, '2026-12-07')
    expect(picked[1].steps[0].partnerWait).toBeUndefined()
    // The partner's 9 + 2 working days, not the price list's 7.
    expect(picked[1].day).toBe('2026-12-22')
  })
})

describe('the kind of a step, from the lab wait (the clinic\'s visit types replace the fixed kinds)', () => {
  it('the visit before the first lab wait is the scan, the lab wait the fit', () => {
    const samm = [{ pealkiri: 'Prep' }, { pealkiri: 'Scan' }, { pealkiri: 'Fit', ootabLaborit: true }]
    expect(samm.map((_, i) => stepKindOf(samm, i))).toEqual(['treatment', 'scan', 'fit'])
    expect(stepKindOf([{ pealkiri: 'X', liik: 'surgery' as const }], 0)).toBe('surgery')
  })
})

describe('A5: a per-unit price is "from ... per tooth"', () => {
  it('never the price of a whole mouth', () => {
    const crown = svc('crown', { hinnaAlates: 1200, hinnaKuni: 24000, kalkulaator: { hambaHind: 1200 } })
    expect(publicPriceRange(crown).tekst).toBe('alates 1 200 € / hammas')
    expect(publicPriceRange(crown).kuni).toBe(1200)
  })

  it('the one price: per tooth, per implant, once, with its materials and tiers', () => {
    const one = (kind: 'tooth' | 'implant' | 'item', more: Partial<PublicService> = {}) => svc('s', {
      raviplaan: { pakutav: false, kind, marks: 'restoration', hind: 400, materjalid: [{ key: 'm', nimi: 'Zr', hind: 520, teeb: 'in_house', laboriPaevad: 0, lisaPaevad: 0, toon: true }] },
      ...more,
    })
    expect(publicPriceRange(one('tooth')).tekst).toBe('alates 400 € / hammas')
    expect(publicPriceRange(one('implant')).tekst).toBe('alates 400 € / implantaat')
    expect(publicPriceRange(one('item')).tekst).toBe('alates 400 €')
    expect(publicPriceRange(one('tooth', { kalkulaator: { hambaHind: 400, astmed: [{ alates: 4, hind: 350 }] } })).alates).toBe(350)
    expect(publishIssues(one('item'))).toEqual([])
  })

  it('a list saved before the one price keeps its range', () => {
    expect(publicPriceRange(svc('h', { hinnaAlates: 65, hinnaKuni: 65 })).tekst).toBe('65 €')
  })
})

describe('A6: an issue says what it is', () => {
  it('as a code the app words, and in the website\'s words', () => {
    const s = svc('Kroon', { hinnaAlates: 1200, hinnaKuni: 0 })
    expect(publishIssues(s)).toEqual(['range_inverted'])
    expect(publishProblems(s)).toEqual(['Kroon: ülemine hind on alumisest väiksem.'])
  })
})

describe('D1: "Paid here" is a % per visit', () => {
  const crown = svc('crown', {
    samm: [
      { pealkiri: 'Prep', kestusMin: 30, tasuProtsent: 50 },
      { pealkiri: 'Fit', kestusMin: 30, ootaeg: { n: 7, unit: 'days' }, tasuProtsent: 50 },
    ],
    raviplaan: { pakutav: true, kind: 'item', marks: 'none', hind: 1000, materjalid: [] },
  })
  const option: PlanOptionLike = { discount_pct: null, discount_amount: null, items: [{ id: 'c', service_id: 'crown', teeth: [], material_key: null, lab_days: 0, extra_days: 0, unit_price: 1000, qty: 1, price_override: null }] }

  it('the service default: each visit its share, the deposit off the first', () => {
    expect(payPctsOf(crown.samm)).toEqual([50, 50])
    expect(payPctsOf([{}, { arveldab: true }, {}])).toEqual([0, 100, 0])
    expect(payPctsOf([{}, {}])).toEqual([0, 100])
    const visits = splitIntoVisits(option.items, [crown], SETTINGS, '2026-12-07')
    const s = paymentSchedule(option, visits, 'per_visit', 200, SETTINGS)
    expect(s.rows.map(r => [r.kind, r.amount])).toEqual([['deposit', 200], ['visit', 300], ['visit', 500]])
  })

  it('changed per plan; what does not add up to 100 is named, and its rest is paid at the last visit', () => {
    let board = boardFromSplit(splitIntoVisits(option.items, [crown], SETTINGS, '2026-12-07'), newId)
    board = setStepPay(board, board.steps[0].id, 30)
    expect(payProblems(board)).toEqual([{ itemId: 'c', sum: 80 }])
    const s = paymentSchedule(option, splitOf(board), 'per_visit', 0, SETTINGS)
    expect(s.rows.map(r => r.amount)).toEqual([300, 700])
    board = setStepPay(board, board.steps[1].id, 70)
    expect(payProblems(board)).toEqual([])
  })
})

describe('the website keeps its own copy of the wait helpers (publicQuote is bundled alone)', () => {
  it('agrees with publicService for every unit', async () => {
    const q = await import('../portal/publicQuote')
    const cases = [
      { ootaeg: { n: 3, unit: 'hours' as const } }, { ootaeg: { n: 2, unit: 'weeks' as const } },
      { ootaeg: { n: 4, unit: 'months' as const } }, { ootaegPaevad: 10 }, {}, { ootaeg: { n: 0, unit: 'days' as const } },
    ]
    for (const c of cases) {
      expect(q.stepWait(c)).toEqual(stepWait(c))
      expect(q.waitInDays(q.stepWait(c))).toBe(waitInDays(stepWait(c)))
    }
  })
})

describe('E2: the usual lab wait, from this clinic\'s own data', () => {
  it('made here: the median of each job\'s summed lead hours, in working days; too few jobs, none', async () => {
    const { inHouseLabDays } = await import('./labTurnaround')
    const job = (id: string, ...h: number[]) => h.map(lead_hours => ({ job_id: id, kind: 'Kroon', lead_hours }))
    const rows = [...job('a', 8, 16), ...job('b', 40), ...job('c', 20, 4), ...job('d', 500).map(r => ({ ...r, lead_outlier: true })),
      { job_id: 'e', kind: 'Sild', lead_hours: 99 }]
    // a 24 h, b 40 h, c 24 h (d is an outlier, e another work type): median 24 h = 3 working days.
    expect(inHouseLabDays(rows, 'kroon')).toEqual({ days: 3, jobs: 3, source: 'steps' })
    expect(inHouseLabDays(rows.slice(0, 3), 'Kroon')).toBeNull()
    expect(inHouseLabDays(rows, null)).toBeNull()
  })

  it('made by a partner: shared -> received, calendar days to working days', async () => {
    const { partnerLabDays } = await import('./labTurnaround')
    const d = (from: string, to: string | null) => ({ shared_at: `${from}T09:00:00Z`, received_at: to ? `${to}T09:00:00Z` : null })
    expect(partnerLabDays([d('2026-11-02', '2026-11-09'), d('2026-11-02', '2026-11-16'), d('2026-11-02', '2026-11-09'), d('2026-11-02', null)]))
      .toEqual({ days: 5, jobs: 3, source: 'partner' })
    expect(partnerLabDays([d('2026-11-02', '2026-11-09')])).toBeNull()
  })
})

describe('D3: changing an accepted plan\'s schedule', () => {
  it('the rest at once, or a part in monthly instalments with the cents on the last; the sum is checked', async () => {
    const { leftToPay, restAtOnce, inInstalments, rescheduleProblems } = await import('./reschedule')
    const rows = [{ kind: 'deposit', amount: 500, invoice_id: 'i1' }, { kind: 'visit', amount: '678.00', invoice_id: 'i2' },
      { kind: 'visit', amount: 988, invoice_id: null }, { kind: 'visit', amount: '798.00', invoice_id: null }]
    expect(leftToPay(rows)).toBe(1786)
    expect(restAtOnce(1786, '2027-02-01')).toEqual([{ kind: 'all', due: '2027-02-01', amount: 1786 }])
    const six = inInstalments(1232, 6, '2027-01-31')
    expect(six.map(r => r.amount)).toEqual([205.33, 205.33, 205.33, 205.33, 205.33, 205.35])
    expect(six.map(r => r.due).slice(0, 3)).toEqual(['2027-01-31', '2027-02-28', '2027-03-31'])
    expect(rescheduleProblems([...inInstalments(893, 6, '2027-01-14'), ...inInstalments(893, 1, '2027-01-14')], 1786)).toEqual([])
    expect(rescheduleProblems(inInstalments(1000, 2, '2027-01-14'), 1786)).toEqual(['total'])
    expect(rescheduleProblems([{ kind: 'all', due: '', amount: 1786.001 }], 1786)).toEqual(['amount', 'due'])
  })
})
