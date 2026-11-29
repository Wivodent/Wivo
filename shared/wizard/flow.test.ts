/**
 * Whole-journey tests: can a job of this shape actually be finished?
 *
 * The per-module tests check one rule at a time. These check the thing that
 * only shows up when the rules are composed — a step whose Continue can never
 * go green, which is the one failure mode a wizard must not have. Every case
 * below was a real dead end during integration.
 */
import { describe, expect, it } from 'vitest'
import { DEFAULT_WORK_TYPES } from '../pricing/workTypes'
import { archTeeth } from './archRules'
import { maxReachableStep, nextStep } from './steps'
import { createEmptyNewJobState, type NewJobState } from './types'
import { canCreate, validateStep } from './validation'
import { jobRules } from './workTypeRules'
import { wizardFieldsFromCase } from './fromCase'
import { EMPTY_CASE, applyRestoration, markMissing } from '../case/ops'
import { quickJobSteps } from '../case/quickJobs'
import type { CaseState } from '../case/types'

const TYPES = DEFAULT_WORK_TYPES

/** A state that answers everything steps 3-5 ask, so tests can focus on 1-2. */
const filled = (patch: Partial<NewJobState>): NewJobState => {
  const base = {
    ...createEmptyNewJobState({ date: '2026-01-10' }),
    patient: { name: 'Mari Maasikas', patientId: null },
    ...patch,
  }
  // Materials are per work type now, so the fixture has to answer for whatever
  // types the test happens to select — a fixed key would leave step 3 blocking
  // tests that are about steps 1 and 2.
  return {
    ...base,
    materialByType: Object.keys(base.materialByType).length > 0
      ? base.materialByType
      : Object.fromEntries(base.jobTypes.map(k => [k, 'Zirkoon'])),
  }
}

describe('a job can always be finished', () => {
  it('crown on one tooth', () => {
    const state = filled({ jobTypes: ['Kroon'], selectedTeeth: { Kroon: [16] } })
    expect(canCreate(state, TYPES)).toBe(true)
    expect(maxReachableStep(state, TYPES)).toBe(3)
  })

  it('All-on-X AND a crown — the arch must not swallow every tooth', () => {
    // The arch type covers the whole upper jaw. If arch work owned individual
    // teeth, the crown could never be given one and step 2 would be a wall.
    const state = filled({
      jobTypes: ['All-on-X', 'Kroon'],
      selectedArch: 'both',
      selectedTeeth: { 'All-on-X': archTeeth('both'), Kroon: [16] },
    })
    expect(validateStep(2, state, TYPES).filter(e => e.severity === 'error')).toEqual([])
    expect(canCreate(state, TYPES)).toBe(true)
  })

  it('a nightguard needs no teeth and still reaches the end', () => {
    const state = filled({ jobTypes: ['Kaitse / splint'] })
    const rules = jobRules(state.jobTypes, TYPES)
    expect(rules.needsTeethStep).toBe(false)
    expect(nextStep(1, rules)).toBe(2)
    expect(canCreate(state, TYPES)).toBe(true)
  })

  it('a bridge is blocked while gapped and clears once it is contiguous', () => {
    const gapped = filled({ jobTypes: ['Sild'], selectedTeeth: { Sild: [14, 16] } })
    expect(canCreate(gapped, TYPES)).toBe(false)
    // Blocked AT step 2, not somewhere later — the user is sent to the right screen.
    expect(maxReachableStep(gapped, TYPES)).toBe(2)

    const closed = { ...gapped, selectedTeeth: { Sild: [14, 15, 16] } }
    expect(canCreate(closed, TYPES)).toBe(true)
  })

  it('a lab type that resolves to a broader one is still keyed by its own name', () => {
    // "Zirkoonkroon" contains "kroon", so resolveWorkType() lands on Kroon.
    // The teeth must still be found under the name the user actually picked.
    const LAB = [...TYPES, { nimi: 'Zirkoonkroon', hex: '#111111' }]
    const state = filled({ jobTypes: ['Zirkoonkroon'], selectedTeeth: { Zirkoonkroon: [21] } })
    expect(validateStep(2, state, LAB).filter(e => e.severity === 'error')).toEqual([])
    expect(canCreate(state, LAB)).toBe(true)
  })

  it('a rush job warns but is never blocked by the warning', () => {
    const state = filled({
      jobTypes: ['Kroon'], selectedTeeth: { Kroon: [16] }, rush: true,
    })
    const step4 = validateStep(3, state, TYPES)
    expect(step4.some(e => e.severity === 'warning')).toBe(true)
    expect(step4.some(e => e.severity === 'error')).toBe(false)
    expect(canCreate(state, TYPES)).toBe(true)
  })

  it('no patient blocks creation, and points at step 1', () => {
    const state = filled({ jobTypes: ['Kroon'], selectedTeeth: { Kroon: [16] }, patient: null })
    expect(canCreate(state, TYPES)).toBe(false)
    expect(maxReachableStep(state, TYPES)).toBe(1)
  })
})

/** The 2.3.2 way: the case is the work (shared/case), the per-type fields follow from it. */
describe('a case can always be finished', () => {
  const withCase = (kase: CaseState): NewJobState => ({
    ...createEmptyNewJobState({ date: '2026-01-10' }),
    patient: { name: 'Mari Maasikas', patientId: null },
    case: kase,
    ...wizardFieldsFromCase(kase),
  })
  const spec = (restoration: Parameters<typeof applyRestoration>[2]['restoration'], too: string) =>
    ({ restoration, too, materjal: 'Zirkoon' })

  it('crowns and a bridge with a missing tooth as its pontic', () => {
    let c = markMissing(EMPTY_CASE, [25])
    c = applyRestoration(c, [11, 21], spec('crown', 'Kroon')).state
    c = applyRestoration(c, [24, 25, 26], spec('bridge', 'Sild')).state
    const state = withCase(c)
    expect(state.jobTypes).toEqual(['Kroon', 'Sild'])
    expect(state.selectedTeeth.Sild).toEqual([24, 25, 26])
    expect(canCreate(state, TYPES)).toBe(true)
  })

  it('All-on-4 on both jaws: two bars, eight implants, nothing blocking', () => {
    let c = EMPTY_CASE
    for (const st of quickJobSteps('all_on_4', ['upper', 'lower'])) c = applyRestoration(c, st.teeth, { ...st.spec, too: 'All-on-X', materjal: 'PMMA' }).state
    const state = withCase(c)
    expect(state.jobTypes).toEqual(['All-on-X', 'All-on-X§2'])
    expect(Object.values(state.implantsByType).flat()).toHaveLength(8)
    expect(canCreate(state, TYPES)).toBe(true)
  })

  it('two crowns of different materials are two keys with their own material', () => {
    let c = applyRestoration(EMPTY_CASE, [11], { restoration: 'crown', too: 'Kroon', materjal: 'e.max' }).state
    c = applyRestoration(c, [36], { restoration: 'crown', too: 'Kroon', materjal: 'Zirkoon' }).state
    const state = withCase(c)
    expect(state.materialByType).toEqual({ Kroon: 'e.max', 'Kroon§2': 'Zirkoon' })
  })

  it('a gapped bridge blocks at step 2', () => {
    const c: CaseState = { missing: [], items: [{ id: 'b', too: 'Sild', hambad: '14,16', restoration: 'bridge', pontics: '', materjal: 'Zirkoon' }] }
    expect(maxReachableStep(withCase(c), TYPES)).toBe(2)
  })
})

describe('a design split made on step 3 survives going back to step 2', () => {
  it('kept by item through a change that renumbers the keys; taken back when step 3 takes it back', async () => {
    const { keepDesignSplit, caseTypeKeys: keysOf } = await import('./fromCase')
    let c = applyRestoration(EMPTY_CASE, [11], { restoration: 'crown', too: 'Kroon' }).state
    c = applyRestoration(c, [36, 37, 38], { restoration: 'crown', too: 'Kroon' }).state
    const second = c.items[1].id
    expect(keysOf(c).get(second)).toBe('Kroon§2')
    // Step 3: the designer did 36 and 37 of the second crowns (38: the technician).
    const designByType = { 'Kroon§2': [36, 37] }
    // Back on step 2: the first crown is removed, so the second becomes "Kroon"; 37 leaves it too.
    const edited = { ...c, items: c.items.slice(1).map(i => ({ ...i, hambad: '36,38' })) }
    const kept = keepDesignSplit(c, designByType, edited)
    expect(kept.items[0].disain_hambad).toBe('36')
    expect(wizardFieldsFromCase(kept).designByType).toEqual({ Kroon: [36] })
    // Step 3 takes the split back: the item's mark goes too.
    expect(keepDesignSplit(kept, {}, kept).items[0]).not.toHaveProperty('disain_hambad')
  })
})
