/**
 * S2, relative form (Kevin, 2026-12-04): the calibration is relative to each
 * face's mouth box, so one setting fits every face; a group's (same sex and
 * age) and a face's own go over it; "Reset to shared" removes a face's own.
 */
import { describe, expect, it } from 'vitest'
import { NO_TUNE, TUNE_LIMITS, groupOf, relativeTune, sharedTuneFor, tuneFor, tuneOf, tuneSetOf, withScope, type TuneSet } from './tune'

const A = { scale: 92, x: 1.5, y: 8, lip: -3 }
const B = { scale: 105, x: 0, y: 2, lip: 0 }
const C = { scale: 80, x: -2, y: 10, lip: 1 }
const empty = (): TuneSet => ({ all: { ...NO_TUNE }, groups: {}, faces: {} })

describe('the setting', () => {
  it('in range, one decimal; anything else the default', () => {
    expect(tuneOf({ scale: 999, x: -99, y: 'down', lip: Number.NaN })).toEqual({ scale: TUNE_LIMITS.scale[1], x: TUNE_LIMITS.x[0], y: 0, lip: 0 })
    expect(tuneOf({ scale: 92.345, x: 1.26, y: 0, lip: 0 })).toEqual({ scale: 92.3, x: 1.3, y: 0, lip: 0 })
    expect(tuneOf(null)).toEqual(NO_TUNE)
  })
  it('a face’s group is its sex and age', () => {
    expect(groupOf('male-65-tone3-beard')).toBe('male-65')
    expect(groupOf('female-40-tone1')).toBe('female-40')
  })
})

describe('shared, group, own', () => {
  it('a face uses its own, else its group’s, else the shared one', () => {
    const set: TuneSet = { all: A, groups: { 'male-65': B }, faces: { 'male-65-tone2': C } }
    expect(tuneFor(set, 'female-40-tone1')).toEqual({ tune: A, from: 'all' })
    expect(tuneFor(set, 'male-65-tone3-beard')).toEqual({ tune: B, from: 'group' })
    expect(tuneFor(set, 'male-65-tone2')).toEqual({ tune: C, from: 'face' })
    expect(sharedTuneFor(set, 'male-65-tone2')).toEqual({ tune: B, from: 'group' })
  })

  it('Apply to all faces: the shared setting, every group’s and face’s own removed', () => {
    const set: TuneSet = { all: A, groups: { 'male-65': B }, faces: { 'male-65-tone2': C } }
    expect(withScope(set, 'all', 'female-40-tone1', C)).toEqual({ all: C, groups: {}, faces: {} })
  })

  it('Apply to this group: that group only; its faces’ own removed, others kept', () => {
    const set: TuneSet = { all: A, groups: {}, faces: { 'male-65-tone2': C, 'female-40-tone1': C } }
    expect(withScope(set, 'group', 'male-65-tone4', B)).toEqual({ all: A, groups: { 'male-65': B }, faces: { 'female-40-tone1': C } })
  })

  it('Save for this face, then Reset to shared', () => {
    const own = withScope(empty(), 'face', 'female-65-tone6', C)
    expect(tuneFor(own, 'female-65-tone6').from).toBe('face')
    const back = withScope(own, 'reset', 'female-65-tone6', null)
    expect(tuneFor(back, 'female-65-tone6')).toEqual({ tune: NO_TUNE, from: 'all' })
  })

  it('reading a set drops names that are not a face or a group', () => {
    const set = tuneSetOf({ all: A, groups: { 'male-65': B, 'male-65-tone1': B, nonsense: B }, faces: { 'male-65-tone1': C, 'male-65': C, '__proto__': C } })
    expect(set).toEqual({ all: A, groups: { 'male-65': B }, faces: { 'male-65-tone1': C } })
  })
})

describe('the first, pixel form in the relative one', () => {
  it('scale x100; x by the mouth’s width, y and the lip line by its height', () => {
    const mouth = { left: 151, right: 365, top: 279, bottom: 341 } // 214 x 62
    expect(relativeTune({ scale: 0.79, x: 0, y: 6.5, lip: 1 }, mouth)).toEqual({ scale: 79, x: 0, y: 10.5, lip: 1.6 })
    expect(relativeTune({ scale: 1, x: 10.7, y: 0, lip: -6.2 }, mouth)).toEqual({ scale: 100, x: 5, y: 0, lip: -10 })
  })
})
