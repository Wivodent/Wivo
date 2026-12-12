import { describe, it, expect } from 'vitest'
import { normaliseLabHours, labDayHours, normaliseStepHours, withStepHours, DEFAULT_LAB_HOURS } from './labHours'

describe('the working hours, as sql/185 lab_hours_valid reads them', () => {
  it('usable settings, kept tidy', () => {
    expect(normaliseLabHours({ days: [5, 1, 2, 3, 4, 1], start: '08:00', end: '16:00' })).toEqual({ days: [1, 2, 3, 4, 5], start: '08:00', end: '16:00' })
    expect(normaliseLabHours({ days: [7], start: '00:00', end: '24:00' })).toEqual({ days: [7], start: '00:00', end: '24:00' })
    expect(normaliseLabHours(DEFAULT_LAB_HOURS)).toEqual(DEFAULT_LAB_HOURS)
  })

  it('anything else is not set (calendar hours), exactly where the database says so', () => {
    for (const bad of [null, undefined, 'x', [], {}, { days: [], start: '08:00', end: '16:00' }, { days: [8], start: '08:00', end: '16:00' },
      { days: [1.5], start: '08:00', end: '16:00' }, { days: [1], start: '16:00', end: '08:00' }, { days: [1], start: '8', end: '16:00' },
      { days: [1], start: '08:00', end: '24:01' }, { days: [1, 2, 3, 4, 5, 6, 7, 1], start: '08:00', end: '16:00' }]) {
      expect(normaliseLabHours(bad)).toBeNull()
    }
  })

  it('a day\'s hours; 24 without working hours', () => {
    expect(labDayHours({ days: [1], start: '08:00', end: '16:30' })).toBe(8.5)
    expect(labDayHours(null)).toBe(24)
  })
})

describe('"usually takes" per step', () => {
  it('only numbers above 0 and at most 1000 are kept', () => {
    expect(normaliseStepHours({ disain: 2, print: 0, valmis: '1', glasuur: 1001, kihtimine: 0.5 })).toEqual({ disain: 2, kihtimine: 0.5 })
    expect(normaliseStepHours(null)).toEqual({})
  })

  it('set and cleared one step at a time', () => {
    const a = withStepHours({}, 'disain', 2.345)
    expect(a).toEqual({ disain: 2.35 })
    expect(withStepHours(a, 'disain', null)).toEqual({})
    expect(withStepHours(a, 'disain', 0)).toEqual({})
    expect(withStepHours(a, 'print', 5000)).toEqual({ disain: 2.35, print: 1000 })
  })
})
