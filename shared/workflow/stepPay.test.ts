import { describe, it, expect } from 'vitest'
import {
  stepRateFor, stepAmount, partInCents, doublePayWarnings, sharedRuleGroups, stepLineTypes,
  stepLineIdOf, isStepLineKey, stepPayLineFromRow, stageKindOf, rulePaysSame, type StepRate, type RuleLike,
} from './stepPay'

const R = (stageKey: string, amount: number, o: Partial<StepRate> = {}): StepRate =>
  ({ stageKey, amount, workType: null, profileId: null, unit: 'tooth', ...o })

describe('stepRateFor: person + type → person → clinic + type → clinic', () => {
  const rates = [
    R('disain', 8),
    R('disain', 9, { workType: 'Crown' }),
    R('disain', 10, { profileId: 'anna' }),
    R('disain', 11, { profileId: 'anna', workType: 'Crown' }),
    R('freesimine', 5),
  ]
  it('each level in turn', () => {
    expect(stepRateFor(rates, 'disain', 'Crown', 'anna')).toMatchObject({ amount: 11, source: 'person_type' })
    expect(stepRateFor(rates, 'disain', 'Bridge', 'anna')).toMatchObject({ amount: 10, source: 'person' })
    expect(stepRateFor(rates, 'disain', 'crown ', 'janis')).toMatchObject({ amount: 9, source: 'clinic_type' })
    expect(stepRateFor(rates, 'disain', 'Bridge', 'janis')).toMatchObject({ amount: 8, source: 'clinic' })
    expect(stepRateFor(rates, 'kihtimine', 'Crown', 'anna')).toBeNull()
  })
})

describe('stepAmount', () => {
  const items = [
    { id: 'a', too: 'Crown', hambad: '13,12,11' },
    { id: 'b', too: 'Implant crown', hambad: '36', implantaadid: '36' },
    { id: 'c', too: 'Night guard', hambad: '' },
    { id: 'd', too: 'Splint', hambad: '' },
  ]

  it('per tooth, over the covered items', () => {
    expect(stepAmount([R('k', 25)], 'k', items.slice(0, 1), null, 'm')).toMatchObject({ unit: 'tooth', qty: 3, rate: 25, amount: 75 })
    expect(stepAmount([R('k', 25)], 'k', items, ['b'], 'm')).toMatchObject({ qty: 1, amount: 25 })
  })

  it('per implant counts implants; per item counts items', () => {
    expect(stepAmount([R('k', 7, { unit: 'implant' })], 'k', items.slice(0, 2), null, 'm')).toMatchObject({ unit: 'implant', qty: 1, amount: 7 })
    expect(stepAmount([R('k', 4, { unit: 'item' })], 'k', items.slice(0, 2), null, 'm')).toMatchObject({ unit: 'item', qty: 2, amount: 8 })
  })

  it('per job: once for the step, the highest rate', () => {
    const rates = [R('k', 20, { unit: 'job', workType: 'Night guard' }), R('k', 30, { unit: 'job', workType: 'Splint' })]
    expect(stepAmount(rates, 'k', items, null, 'm')).toMatchObject({ unit: 'job', qty: 1, rate: 30, amount: 30 })
  })

  it('mixed units (3 + 1 teeth × 8, a guard per job 20): one line, qty 1, rate = amount', () => {
    const rates = [R('k', 8), R('k', 20, { unit: 'job', workType: 'Night guard' })]
    expect(stepAmount(rates, 'k', items.slice(0, 3), null, 'm')).toMatchObject({ unit: 'mixed', qty: 1, rate: 52, amount: 52 })
  })

  it('two per-tooth rates: the real tooth count and the effective rate', () => {
    const rates = [R('k', 8), R('k', 10, { workType: 'Implant crown' })]
    expect(stepAmount(rates, 'k', items.slice(0, 2), null, 'm')).toMatchObject({ unit: 'tooth', qty: 4, rate: 8.5, amount: 34 })
  })

  it('nothing to pay: null', () => {
    expect(stepAmount([R('k', 8)], 'k', items.slice(2), null, 'm')).toBeNull()
    expect(stepAmount([], 'k', items, null, 'm')).toBeNull()
  })
})

describe('partInCents', () => {
  it('equal parts, leftover cents to the first; the parts add up', () => {
    expect([0, 1, 2].map(k => partInCents(1000, 3, k))).toEqual([334, 333, 333])
    expect([0, 1].map(k => partInCents(801, 2, k))).toEqual([401, 400])
    expect(partInCents(2400, 1, 0)).toBe(2400)
  })
})

describe('double pay (T)', () => {
  const rule = (o: Partial<RuleLike>): RuleLike =>
    ({ id: 'r', profile_id: 'anna', kind: 'hammas', applies_to: 'too', amount: 15, work_type: null, ...o })
  const order = ['disain', 'freesimine', 'kihtimine']

  it('a rule for all work and a step default: every work type', () => {
    expect(doublePayWarnings([rule({})], [R('disain', 8)], ['anna'], order, '2026-11-29'))
      .toEqual([{ profileId: 'anna', ruleId: 'r', workTypes: ['*'], stageKeys: ['disain'] }])
  })

  it('a rule for Crown and a step rate for Crown, in table order', () => {
    const rates = [R('kihtimine', 25, { workType: 'Crown' }), R('disain', 8, { workType: 'Crown' }), R('freesimine', 5, { workType: 'Bridge' })]
    expect(doublePayWarnings([rule({ work_type: 'Crown|Veneer' })], rates, ['anna'], order, '2026-11-29'))
      .toEqual([{ profileId: 'anna', ruleId: 'r', workTypes: ['Crown'], stageKeys: ['disain', 'kihtimine'] }])
  })

  it('a rule for Crown and a step default: Crown', () => {
    expect(doublePayWarnings([rule({ work_type: 'Crown' })], [R('disain', 8)], ['anna'], order, '2026-11-29')[0].workTypes)
      .toEqual(['Crown'])
  })

  it('no warning: different types, remake rules, hourly, ended rules, someone else\'s exception, zero rates', () => {
    const rates = [R('disain', 8, { workType: 'Bridge' }), R('disain', 9, { profileId: 'janis' }), R('glasuur', 0)]
    expect(doublePayWarnings([
      rule({ work_type: 'Crown' }),
      rule({ id: 'm', applies_to: 'muudatus' }),
      rule({ id: 'h', kind: 'tund' }),
      rule({ id: 'e', active_to: '2026-01-01', work_type: 'Bridge' }),
    ], rates, ['anna'], order, '2026-11-29')).toEqual([])
  })

  it('their own exception counts', () => {
    expect(doublePayWarnings([rule({ work_type: 'Crown' })], [R('disain', 9, { profileId: 'anna' })], ['anna'], order, '2026-11-29'))
      .toHaveLength(1)
  })

  it('their own rate of 0 overrides the clinic\'s: the step pays them nothing, so no warning', () => {
    const rates = [R('disain', 8), R('disain', 0, { profileId: 'anna' })]
    expect(doublePayWarnings([rule({})], rates, ['anna'], order, '2026-11-29')).toEqual([])
    expect(doublePayWarnings([rule({ work_type: 'Crown' })], rates, ['anna'], order, '2026-11-29')).toEqual([])
  })

  it('their own 0 for one type: only the other types both pay', () => {
    const rates = [R('disain', 8), R('disain', 0, { profileId: 'anna', workType: 'Crown' })]
    expect(doublePayWarnings([rule({ work_type: 'Crown|Veneer' })], rates, ['anna'], order, '2026-11-29'))
      .toEqual([{ profileId: 'anna', ruleId: 'r', workTypes: ['Veneer'], stageKeys: ['disain'] }])
    // A rule for every type still meets the default on the other types.
    expect(doublePayWarnings([rule({})], rates, ['anna'], order, '2026-11-29'))
      .toEqual([{ profileId: 'anna', ruleId: 'r', workTypes: ['*'], stageKeys: ['disain'] }])
  })

  it('a clinic price of 0 for a type, with their own rate for it: their own rate pays', () => {
    const rates = [R('disain', 0, { workType: 'Crown' }), R('disain', 6, { profileId: 'anna', workType: 'Crown' })]
    expect(doublePayWarnings([rule({})], rates, ['anna'], order, '2026-11-29'))
      .toEqual([{ profileId: 'anna', ruleId: 'r', workTypes: ['Crown'], stageKeys: ['disain'] }])
  })

  it('a clinic price for one type, 0 as the default: the other types do not both pay', () => {
    const rates = [R('disain', 0), R('disain', 8, { workType: 'Crown' })]
    expect(doublePayWarnings([rule({})], rates, ['anna'], order, '2026-11-29'))
      .toEqual([{ profileId: 'anna', ruleId: 'r', workTypes: ['Crown'], stageKeys: ['disain'] }])
  })
})

describe('shared rules (Q)', () => {
  const rule = (id: string, profile_id: string, o: Partial<RuleLike> = {}): RuleLike =>
    ({ id, profile_id, kind: 'hammas', applies_to: 'disain', amount: 8, work_type: 'Crown', ...o })

  it('two or more people with the same plain rule', () => {
    const groups = sharedRuleGroups([
      rule('1', 'anna'), rule('2', 'janis'), rule('3', 'marta', { work_type: 'crown' }),
      rule('4', 'liga', { amount: 9 }),
      rule('5', 'karl', { additive: true }),
      rule('6', 'olga', { option_key: 'gum' }),
    ], '2026-11-29')
    expect(groups).toHaveLength(1)
    expect(groups[0]).toMatchObject({ kind: 'hammas', scope: 'disain', amount: 8, profileIds: ['anna', 'janis', 'marta'] })
  })

  it('one person twice is not a group', () => {
    expect(sharedRuleGroups([rule('1', 'anna'), rule('2', 'anna')], '2026-11-29')).toEqual([])
  })
})

describe('lines from the database', () => {
  it('numbers from numeric strings; keys; work types once each', () => {
    const l = stepPayLineFromRow({ id: 'x', qty: '3.00', rate: '8.00', amount: '24.00', rush: '1.00', round: 1,
      detail: { items: [{ too: 'Crown' }, { too: 'Crown' }, { too: 'Inlay' }] }, frozen: true, job_cancelled: false })
    expect([l.qty, l.rate, l.amount, l.rush, l.frozen]).toEqual([3, 8, 24, 1, true])
    expect(stepLineTypes(l)).toEqual(['Crown', 'Inlay'])
    expect(isStepLineKey('step:x')).toBe(true)
    expect(stepLineIdOf('step:x')).toBe('x')
    expect(stepLineIdOf('job:x')).toBeNull()
  })
})

describe('what a step is', () => {
  it('the workflow\'s pay kind first, else the name', () => {
    expect(stageKindOf('x', 'Anything', ['disain'])).toBe('design')
    expect(stageKindOf('disain', 'Disain', ['mudel'])).toBe('model')
    expect(stageKindOf('disain', 'Disain', [])).toBe('design')
    expect(stageKindOf('modelleerimine', 'Modelleerimine', [null])).toBe('design')
    expect(stageKindOf('mudel', 'Mudeli print', [])).toBe('model')
    expect(stageKindOf('s1', 'Model printing', [])).toBe('model')
    expect(stageKindOf('s1', 'Modelling', [])).toBe('design')
    expect(stageKindOf('s1', 'Модель', [])).toBe('model')
    expect(stageKindOf('s1', 'Моделирование', [])).toBe('design')
    expect(stageKindOf('freesimine', 'Freesimine', [])).toBe('work')
  })
})

describe('no warning for rules that pay for something else', () => {
  const rule = (o: Partial<RuleLike>): RuleLike =>
    ({ id: 'r', profile_id: 'anna', kind: 'too', applies_to: 'mudel', amount: 10, work_type: null, ...o })
  const warn = (o: Partial<RuleLike>, stage: string) =>
    doublePayWarnings([rule(o)], [R(stage, 8)], ['anna'], [stage], '2026-11-29').length

  it('"10 €/job for models" and the design step: nothing; and a model step: a warning', () => {
    expect(warn({}, 'disain')).toBe(0)
    expect(warn({}, 'freesimine')).toBe(0)
    expect(warn({}, 'mudel')).toBe(1)
  })
  it('design rules only for design steps; extras and options for none, except the converted step\'s option', () => {
    expect(warn({ applies_to: 'disain' }, 'freesimine')).toBe(0)
    expect(warn({ applies_to: 'disain' }, 'disain')).toBe(1)
    expect(warn({ applies_to: 'too', additive: true }, 'disain')).toBe(0)
    expect(warn({ applies_to: 'too', option_key: 'metal-bar' }, 'disain')).toBe(0)
    expect(warn({ applies_to: 'too', option_key: 'step-glazing' }, 'glazing')).toBe(1)
    expect(rulePaysSame({ applies_to: 'too' }, 'mudel', 'model')).toBe(false)
  })
})
