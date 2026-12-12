import { describe, it, expect } from 'vitest'
import {
  percentile, median, groupSteps, outlierRows, trendsByStep, monthBefore, hoursParts, kindKey, TOO_FEW,
  type StepDurationRow,
} from './stepTimes'

let seq = 0
const row = (o: Partial<StepDurationRow>): StepDurationRow => ({
  node_id: `n${++seq}`, job_id: null, job_code: null, stage_key: 'disain', kind: 'Crown', item_count: 1, teeth: 1,
  person: null, done_at: '2026-11-10T10:00:00Z', started: true, redone: false,
  work_hours: 2, wait_hours: 1, lead_hours: 3, work_outlier: false, wait_outlier: false, lead_outlier: false,
  calendar_hours: false, ...o,
})

describe('percentiles, as PostgreSQL percentile_cont', () => {
  it('median and 80th percentile of 2, 2, 2, 3, 3 and 1, 1, 1, 1, 2 (sql/test/readyEstimate)', () => {
    expect(median([2, 3, 2, 3, 2])).toBe(2)
    expect(percentile([2, 2, 2, 3, 3], 0.8)).toBe(3)
    expect(percentile([1, 1, 1, 1, 2], 0.8)).toBeCloseTo(1.2)
    expect(median([1, 4])).toBe(2.5)
    expect(median([])).toBeNull()
  })
})

describe('groups', () => {
  it('by step: counts, how many had a Start, the typical values without the outliers', () => {
    const rows = [
      ...[2, 2, 2, 3, 3].map(w => row({ work_hours: w, lead_hours: w + 1 })),
      row({ work_hours: 40, lead_hours: 41, work_outlier: true, lead_outlier: true }),
      row({ stage_key: 'freesimine', started: false, work_hours: null, wait_hours: 2, lead_hours: 2 }),
    ]
    const [design, milling] = groupSteps(rows, 'step')
    expect(design).toMatchObject({ key: 'disain', count: 6, started: 6, tooFew: false, outliers: 1 })
    expect(design.work).toEqual({ n: 5, median: 2, p80: 3 })
    expect(design.lead.median).toBe(3)
    expect(milling).toMatchObject({ key: 'freesimine', count: 1, started: 0, tooFew: true })
    expect(milling.work).toEqual({ n: 0, median: null, p80: null })
  })

  it('by kind: two crowns together are not one crown', () => {
    const rows = [row({ item_count: 1 }), row({ item_count: 2, kind: 'Crown' }), row({ kind: 'Crown + Veneer', item_count: 2 })]
    const g = groupSteps(rows, 'kind')
    expect(g.map(x => [x.kind, x.itemCount, x.count])).toEqual([['Crown', 1, 1], ['Crown', 2, 1], ['Crown + Veneer', 2, 1]])
    expect(kindKey({ kind: 'Crown', item_count: 2 })).not.toBe(kindKey({ kind: 'Crown', item_count: 1 }))
  })

  it('by person: only the rows that name one (owners and admins get them)', () => {
    const rows = [row({ person: 'mari' }), row({ person: 'mari' }), row({ person: null })]
    expect(groupSteps(rows, 'person').map(g => [g.key, g.count])).toEqual([['mari', 2]])
  })

  it('fewer than five: too few to say', () => {
    expect(TOO_FEW).toBe(5)
    expect(groupSteps([1, 2, 3, 4].map(() => row({})), 'step')[0].tooFew).toBe(true)
    expect(groupSteps([1, 2, 3, 4, 5].map(() => row({})), 'step')[0].tooFew).toBe(false)
  })

  it('the outliers, longest first', () => {
    const a = row({ lead_hours: 50, lead_outlier: true })
    const b = row({ lead_hours: 90, work_outlier: true })
    expect(outlierRows([row({}), a, b])).toEqual([b, a])
  })
})

describe('the trend', () => {
  it('this month against the three before it, by the median lead time', () => {
    const rows = [
      ...[4, 4, 4, 4, 4].map(h => row({ lead_hours: h, done_at: '2026-11-12T10:00:00' })),
      ...[6, 6, 6, 6, 6, 6].map((h, i) => row({ lead_hours: h, done_at: `2026-${['08', '09', '10'][i % 3]}-12T10:00:00` })),
      row({ lead_hours: 100, done_at: '2026-07-12T10:00:00' }),  // four months back: not counted
      row({ stage_key: 'freesimine', lead_hours: 1, done_at: '2026-11-12T10:00:00' }),
    ]
    const t = trendsByStep(rows, '2026-11')
    expect(t.get('disain')).toEqual({ thisMonth: 4, before: 6, nThis: 5, nBefore: 6, direction: 'faster' })
    expect(t.get('freesimine')?.direction).toBeNull()
  })

  it('months back across a year', () => {
    expect(monthBefore('2026-02', 3)).toBe('2025-11')
    expect(monthBefore('2026-12', 1)).toBe('2026-11')
  })
})

describe('hours as people read them', () => {
  it('minutes under an hour, one decimal under a day, whole hours above', () => {
    expect(hoursParts(0.25)).toEqual({ value: 15, unit: 'min' })
    expect(hoursParts(3.46)).toEqual({ value: 3.5, unit: 'h' })
    expect(hoursParts(96.4)).toEqual({ value: 96, unit: 'h' })
    expect(hoursParts(null)).toBeNull()
  })
})
