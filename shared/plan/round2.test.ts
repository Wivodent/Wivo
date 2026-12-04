/**
 * Treatment plans, Kevin's decisions on docs/OPEN-QUESTIONS.md 41-44 and his
 * second round of test findings (T1-T9, 2026-12-04): the pure parts. Every
 * price, share and wait below is the test clinic's own entry.
 */
import { describe, it, expect } from 'vitest'
import { emptyPublicService, type PublicService, type PublicServicePlan } from '../portal/publicService'
import { PLAN_SETTINGS_DEFAULTS, discountNeedsReason, discountPctFor, includedVisitWarnings, includedVisitWarningsOfSplit, isVisitService, patientLangsOf, planSettingsOf, splitIntoVisits } from './index'

describe('Q44, change 3: a missing name only in the clinic\'s patient languages', () => {
  it('reads the stored list, only the four plan languages, in their order', () => {
    expect(planSettingsOf({}).planPatientLangs).toEqual([])
    expect(planSettingsOf({ planPatientLangs: ['lv', 'xx', 'en'] }).planPatientLangs).toEqual(['en', 'lv'])
    expect(planSettingsOf({ planPatientLangs: 'lv' }).planPatientLangs).toEqual([])
  })
  it('the clinic\'s own language always comes first, never twice', () => {
    expect(patientLangsOf(PLAN_SETTINGS_DEFAULTS, 'et')).toEqual(['et'])
    expect(patientLangsOf({ planPatientLangs: ['en', 'lv'] }, 'en')).toEqual(['en', 'lv'])
    expect(patientLangsOf({ planPatientLangs: ['ru', 'lv'] }, 'en')).toEqual(['en', 'ru', 'lv'])
  })
})

describe('T9: accepting with no authenticator code, a PIN after a pause', () => {
  it('the code is off by default; the idle PIN after 15 minutes; the lab buffer one working day', () => {
    const d = planSettingsOf({})
    expect(d.planAcceptCode).toBe(false)
    expect(d.planIdlePinMin).toBe(15)
    expect(d.planLabBufferDays).toBe(1)
    expect(planSettingsOf({ planAcceptCode: 'true' }).planAcceptCode).toBe(false)
    expect(planSettingsOf({ planAcceptCode: true, planIdlePinMin: 0 })).toMatchObject({ planAcceptCode: true, planIdlePinMin: 0 })
    expect(planSettingsOf({ planIdlePinMin: 999 }).planIdlePinMin).toBe(15)
  })
})

describe('D2 (b): a separate visit item at a visit of a treatment is "already included"', () => {
  const plan = (more: Partial<PublicServicePlan>): PublicServicePlan => ({ pakutav: true, kind: 'item', marks: 'none', materjalid: [], ...more })
  const svc = (id: string, more: Partial<PublicService>): PublicService => ({ ...emptyPublicService(id, 1), nimi: id, ...more })
  const LIST: PublicService[] = [
    svc('consult', { raviplaan: plan({}), samm: [{ pealkiri: 'Consultation', liik: 'check', kestusMin: 20 }] }),
    svc('checkup', { raviplaan: plan({}), samm: [] }),
    svc('crown', { raviplaan: plan({ kind: 'tooth', marks: 'restoration', restoration: 'crown' }), samm: [{ pealkiri: 'Scan', liik: 'scan', kestusMin: 20 }, { pealkiri: 'Fit', liik: 'fit', kestusMin: 25, ootabLaborit: true }] }),
    svc('scaling', { raviplaan: plan({}), samm: [{ pealkiri: 'Scaling', liik: 'treatment', kestusMin: 45 }] }),
  ]
  const items = [{ id: 'i1', service_id: 'crown' }, { id: 'i2', service_id: 'consult' }, { id: 'i3', service_id: 'checkup' }]

  it('a visit service: no map mark, no job, one check or other step at most', () => {
    expect(LIST.map(s => [s.id, isVisitService(s)])).toEqual([['consult', true], ['checkup', true], ['crown', false], ['scaling', false]])
    expect(isVisitService(svc('x', {}))).toBe(false)
    expect(isVisitService(undefined)).toBe(false)
  })

  it('named once, with the treatment at the same visit; a visit of its own is no warning', () => {
    const board = {
      visits: [{ id: 'b', seq: 2 }, { id: 'a', seq: 1 }, { id: 'c', seq: 3 }],
      steps: [
        { itemId: 'i1', visitId: 'a' }, { itemId: 'i2', visitId: 'a' }, { itemId: 'i1', visitId: 'b' }, { itemId: 'i2', visitId: 'b' },
        { itemId: 'i3', visitId: 'c' }, { itemId: 'gone', visitId: 'c' },
      ],
    }
    expect(includedVisitWarnings(board, items, LIST)).toEqual([{ itemId: 'i2', inItemId: 'i1', inServiceId: 'crown' }])
  })

  it('the builder warns from the automatic split', () => {
    const its = [{ id: 'i1', service_id: 'crown', teeth: [11], qty: 1, unit_price: 500 }, { id: 'i2', service_id: 'consult', teeth: [], qty: 1, unit_price: 40 }]
    const split = splitIntoVisits(its as never, LIST, PLAN_SETTINGS_DEFAULTS, '2026-12-14')
    const together = split.some(v => v.steps.some(s => s.itemId === 'i1') && v.steps.some(s => s.itemId === 'i2'))
    expect(includedVisitWarningsOfSplit(split, its, LIST).map(w => w.itemId)).toEqual(together ? ['i2'] : [])
    expect(together).toBe(true)
  })
})

describe('T1: the package discount above the maximum, for the owner and an admin only', () => {
  const S = { planDiscountMaxPct: 10 }
  it('others are kept within the maximum; the owner or an admin up to 100 %', () => {
    expect(discountPctFor(25, S, false)).toBe(10)
    expect(discountPctFor(25, S, true)).toBe(25)
    expect(discountPctFor(140, S, true)).toBe(100)
    expect(discountPctFor(-3, S, true)).toBe(0)
  })
  it('a reason of three characters at least, only above the maximum', () => {
    expect(discountNeedsReason(12, null, S)).toBe(true)
    expect(discountNeedsReason(12, ' ok ', S)).toBe(true)
    expect(discountNeedsReason(12, 'Staff', S)).toBe(false)
    expect(discountNeedsReason(10, null, S)).toBe(false)
    expect(discountNeedsReason(null, null, S)).toBe(false)
  })
})
