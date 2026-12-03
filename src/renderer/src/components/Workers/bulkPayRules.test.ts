import { describe, it, expect } from 'vitest'
import {
  combinations, batchCounts, withoutDuplicates, planAdd, planCopy, addInTurn, payTableTypes, ruleKey, payBatch,
  type ExistingRate,
} from './bulkPayRules'

const rate = (id: string, profileId: string | null, stageKey: string, workType: string | null, amount = 5): ExistingRate =>
  ({ id, profileId, stageKey, workType, unit: 'tooth', amount })

describe('combinations', () => {
  it('is every person x step x work type, people first, in the order picked', () => {
    expect(combinations(['anna', 'mari'], ['design', 'mill'], ['Crown', 'Bridge'])).toEqual([
      { profileId: 'anna', stageKey: 'design', workType: 'Crown' },
      { profileId: 'anna', stageKey: 'design', workType: 'Bridge' },
      { profileId: 'anna', stageKey: 'mill', workType: 'Crown' },
      { profileId: 'anna', stageKey: 'mill', workType: 'Bridge' },
      { profileId: 'mari', stageKey: 'design', workType: 'Crown' },
      { profileId: 'mari', stageKey: 'design', workType: 'Bridge' },
      { profileId: 'mari', stageKey: 'mill', workType: 'Crown' },
      { profileId: 'mari', stageKey: 'mill', workType: 'Bridge' },
    ])
  })

  it('all work types is one rule per person and step with no work type, as a single add makes it', () => {
    expect(combinations(['anna'], ['design', 'mill'], null)).toEqual([
      { profileId: 'anna', stageKey: 'design', workType: null },
      { profileId: 'anna', stageKey: 'mill', workType: null },
    ])
  })

  it('a person, step or type ticked twice counts once; nothing picked is nothing', () => {
    expect(combinations(['anna', 'anna'], ['design'], ['Crown', 'Crown'])).toHaveLength(1)
    expect(combinations([], ['design'], null)).toEqual([])
    expect(combinations(['anna'], [], null)).toEqual([])
    expect(combinations(['anna'], ['design'], [])).toEqual([])
  })
})

describe('batchCounts', () => {
  it('3 people x 2 steps on all work types is 6 rules', () => {
    expect(batchCounts(['a', 'b', 'c'], ['s1', 's2'], null)).toEqual({ people: 3, steps: 2, types: null, total: 6 })
  })
  it('counts the work types when some are picked', () => {
    expect(batchCounts(['a', 'b'], ['s1'], ['Crown', 'Bridge', 'Inlay'])).toEqual({ people: 2, steps: 1, types: 3, total: 6 })
  })
})

describe('withoutDuplicates', () => {
  it('skips what a person already has and what repeats in the batch, and counts both', () => {
    const rates = [rate('r1', 'anna', 'design', 'Crown'), rate('t1', null, 'design', 'Bridge')]
    const plan = withoutDuplicates([
      { profileId: 'anna', stageKey: 'design', workType: 'Crown' },   // anna has it
      { profileId: 'anna', stageKey: 'design', workType: 'Bridge' },  // only the clinic's table has it: not a duplicate
      { profileId: 'anna', stageKey: 'design', workType: 'Bridge' },  // repeated
      { profileId: 'anna', stageKey: 'design', workType: null },      // all work types is its own rule
    ], rates)
    expect(plan.add.map(ruleKey)).toEqual([
      ruleKey({ profileId: 'anna', stageKey: 'design', workType: 'Bridge' }),
      ruleKey({ profileId: 'anna', stageKey: 'design', workType: null }),
    ])
    expect(plan).toMatchObject({ existing: 1, repeated: 1, skipped: 2 })
  })
})

describe('planAdd', () => {
  const rates = [rate('r1', 'anna', 'design', null, 7)]

  it('adds every new combination at the amount and unit given, and says how many were skipped', () => {
    const plan = planAdd({ people: ['anna', 'mari', 'jaan'], steps: ['design', 'mill'], workTypes: null, unit: 'job', amount: 12 }, rates)
    expect(plan.counts.total).toBe(6)
    expect(plan.add).toHaveLength(5)
    expect(plan.skipped).toBe(1)
    expect(plan.change).toBeNull()
    expect(plan.add.every(r => r.unit === 'job' && r.amount === 12)).toBe(true)
    expect(plan.add.some(r => r.profileId === 'anna' && r.stageKey === 'design')).toBe(false)
  })

  it('one combination that is already there changes its amount, as the single add always has', () => {
    const plan = planAdd({ people: ['anna'], steps: ['design'], workTypes: null, unit: 'tooth', amount: 9 }, rates)
    expect(plan.add).toEqual([])
    expect(plan.skipped).toBe(0)
    expect(plan.change).toEqual({ id: 'r1', profileId: 'anna', stageKey: 'design', workType: null, unit: 'tooth', amount: 9 })
  })

  it('nothing picked adds nothing', () => {
    const plan = planAdd({ people: [], steps: ['design'], workTypes: null, unit: 'tooth', amount: 9 }, rates)
    expect(plan).toMatchObject({ add: [], skipped: 0, change: null })
    expect(plan.counts.total).toBe(0)
  })
})

describe('planCopy', () => {
  const anna = [rate('a1', 'anna', 'design', 'Crown', 8), rate('a2', 'anna', 'mill', null, 3)]
  const rates = [...anna, rate('m1', 'mari', 'mill', null, 4)]

  it("copies each rule to each person, same step, work type, unit and amount, never over a rule they have", () => {
    const plan = planCopy(anna, ['mari', 'jaan'], rates)
    expect(plan.add).toEqual([
      { profileId: 'mari', stageKey: 'design', workType: 'Crown', unit: 'tooth', amount: 8 },
      { profileId: 'jaan', stageKey: 'design', workType: 'Crown', unit: 'tooth', amount: 8 },
      { profileId: 'jaan', stageKey: 'mill', workType: null, unit: 'tooth', amount: 3 },
    ])
    expect(plan.skipped).toBe(1)
  })

  it('copies only the ticked rules when given those', () => {
    expect(planCopy([anna[1]], ['jaan'], rates).add).toEqual([
      { profileId: 'jaan', stageKey: 'mill', workType: null, unit: 'tooth', amount: 3 },
    ])
  })

  it('copying to the rule\'s own person adds nothing', () => {
    const plan = planCopy(anna, ['anna'], rates)
    expect(plan.add).toEqual([])
    expect(plan.skipped).toBe(2)
  })
})

describe('addInTurn', () => {
  it('saves one after another and counts them', async () => {
    const order: number[] = []
    const res = await addInTurn([1, 2, 3], async n => { order.push(n) })
    expect(order).toEqual([1, 2, 3])
    expect(res).toEqual({ added: 3, error: null })
  })

  it('stops at the first failure and says how many were saved before it', async () => {
    const saved: number[] = []
    const boom = new Error('refused')
    const res = await addInTurn([1, 2, 3], async n => { if (n === 2) throw boom; saved.push(n) })
    expect(saved).toEqual([1])
    expect(res).toEqual({ added: 1, error: boom })
  })
})

describe('payTableTypes', () => {
  it('leaves out archived types, and the hidden ones apart', () => {
    expect(payTableTypes([
      { nimi: 'Crown' }, { nimi: 'Bridge', hiddenInPayRates: true }, { nimi: 'Old', arhiivis: true, hiddenInPayRates: true }, { nimi: 'Inlay' },
    ])).toEqual({ shown: ['Crown', 'Inlay'], hidden: ['Bridge'] })
  })
})

describe('payBatch (sql/187: the x-wivo-batch header)', () => {
  const ID = '11111111-2222-4333-8444-555555555555'
  const ANNA = '66666666-7777-4888-8999-aaaaaaaaaaaa'
  // The form the database reads: bulk:<uuid> or copy:<uuid>:<uuid> (sql/187 pay_rate_batch).
  const FORM = /^(bulk|copy):[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}(:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})?$/

  it('a bulk add: its kind and id; a copy: and from whom', () => {
    expect(payBatch('bulk', null, ID)).toBe(`bulk:${ID}`)
    expect(payBatch('copy', ANNA, ID)).toBe(`copy:${ID}:${ANNA}`)
    expect(payBatch('copy', null, ID)).toBe(`copy:${ID}`)
  })

  it('a new id each time, in the form the database reads', () => {
    const a = payBatch('bulk')
    const b = payBatch('copy', ANNA)
    expect(a).toMatch(FORM)
    expect(b).toMatch(FORM)
    expect(a.split(':')[1]).not.toBe(b.split(':')[1])
  })
})
