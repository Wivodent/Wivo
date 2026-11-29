/**
 * The gate on every step (1 patient, 2 the case, 3 review), and the exact
 * Estonian the user is shown.
 *
 * The message strings are asserted verbatim: they are the product surface, and
 * a builder who reworded one in a component would otherwise ship two different
 * ways of saying the same thing without anything failing.
 */
import { describe, expect, it } from 'vitest'
import { DEFAULT_WORK_TYPES } from '../pricing/workTypes'
import { isStepSkipped, maxReachableStep, nextStep, prevStep, stepStatus } from './steps'
import { EMPTY_CASE, applyRestoration, markMissing } from '../case/ops'
import type { CaseState } from '../case/types'
import type { NewJobState } from './types'
import { createEmptyNewJobState } from './types'
import { canContinue, canCreate, validateAll, validateStep } from './validation'
import { jobRules } from './workTypeRules'

const TYPES = DEFAULT_WORK_TYPES

const state = (over: Partial<NewJobState> = {}): NewJobState => ({
  ...createEmptyNewJobState({ date: '2026-08-06' }),
  ...over,
})

/** A job that validates end to end, so each test can break exactly one thing. */
const valid = (over: Partial<NewJobState> = {}): NewJobState => state({
  jobTypes: ['Kroon'],
  selectedTeeth: { Kroon: [11] },
  materialByType: { Kroon: 'Crown HT' },
  patient: { name: 'Mari Maasikas', patientId: null },
  ...over,
})

const messages = (out: ReturnType<typeof validateStep>): string[] => out.map(e => e.message)
/** Step 2's teeth messages for a state without a case (the material ones are their own test). */
const teethMessages = (s: NewJobState): string[] => messages(validateStep(2, s, TYPES).filter(e => e.field !== 'materials'))
const crowns = (teeth: number[], extra = {}): CaseState => applyRestoration(EMPTY_CASE, teeth, { restoration: 'crown', too: 'Kroon', materjal: 'Crown HT', ...extra }).state

describe('step 2 without a case — the per-type fields (the phone, an old draft)', () => {
  it('asks for teeth by the work type name', () => {
    const s = state({ jobTypes: ['Kroon'] })
    expect(teethMessages(s)).toEqual(['Vali hambad tööle „Kroon".'])
  })

  it('demands two teeth for a bridge', () => {
    const s = state({ jobTypes: ['Sild'], selectedTeeth: { Sild: [14] } })
    expect(teethMessages(s)).toEqual(['„Sild" on sild — vali vähemalt kaks hammast.'])
  })

  it('demands consecutive teeth for a bridge, and names the gap', () => {
    const s = state({ jobTypes: ['Sild'], selectedTeeth: { Sild: [14, 16] } })
    expect(teethMessages(s))
      .toEqual(['„Sild" on sild — vali järjestikused hambad ühes lõualuus. Puudu: 15.'])
  })

  it('lists every missing tooth up to the cap', () => {
    const s = state({ jobTypes: ['Sild'], selectedTeeth: { Sild: [13, 16] } })
    expect(teethMessages(s))
      .toEqual(['„Sild" on sild — vali järjestikused hambad ühes lõualuus. Puudu: 15, 14.'])
  })

  // Fourteen numbers is not an instruction — past the cap the message stays
  // the plain sentence rather than becoming a wall of digits.
  it('drops the list when the gap is too wide to read', () => {
    const s = state({ jobTypes: ['Sild'], selectedTeeth: { Sild: [18, 28] } })
    expect(teethMessages(s))
      .toEqual(['„Sild" on sild — vali järjestikused hambad ühes lõualuus.'])
  })

  it('demands one arch for a bridge', () => {
    const s = state({ jobTypes: ['Sild'], selectedTeeth: { Sild: [16, 46] } })
    expect(teethMessages(s))
      .toEqual(['„Sild" on sild — hambad peavad olema samas lõualuus.'])
  })

  it('accepts a bridge across the midline', () => {
    const s = state({ jobTypes: ['Sild'], selectedTeeth: { Sild: [12, 11, 21] } })
    expect(canContinue(2, { ...s, materialByType: Object.fromEntries(s.jobTypes.map(k => [k, 'Zirkoon'])) }, TYPES)).toBe(true)
  })

  it('warns but never blocks on a multi-tooth crown', () => {
    const s = state({ jobTypes: ['Kroon'], selectedTeeth: { Kroon: [11, 12] } })
    const out = validateStep(2, s, TYPES).filter(e => e.field !== 'materials')
    expect(out).toHaveLength(1)
    expect(out[0].severity).toBe('warning')
    expect(out[0].message).toBe('„Kroon" jaoks on valitud rohkem kui üks hammas.')
    expect(canContinue(2, { ...s, materialByType: Object.fromEntries(s.jobTypes.map(k => [k, 'Zirkoon'])) }, TYPES)).toBe(true)
  })

  it('asks an arch job for a jaw, once', () => {
    const s = state({ jobTypes: ['All-on-X', 'Proteez'] })
    expect(teethMessages(s))
      .toEqual(['Vali lõualuu: ülemine, alumine või mõlemad.'])
    expect(canContinue(2, state({ jobTypes: ['All-on-X'], selectedArch: 'upper', materialByType: { 'All-on-X': 'PMMA' } }), TYPES)).toBe(true)
  })

  it('asks an appliance job for nothing', () => {
    const s = state({ jobTypes: ['Kaitse / splint'] })
    expect(teethMessages(s)).toEqual([])
  })

  it('blocks with nothing chosen: mark a tooth or choose a quick job', () => {
    expect(messages(validateStep(2, state(), TYPES))).toEqual(['Märgi vähemalt üks hammas või vali kiirtöö.'])
    expect(canContinue(2, state(), TYPES)).toBe(false)
  })

  it('blocks on an empty material list, and not on whitespace', () => {
    const one = { jobTypes: ['Kroon'], selectedTeeth: { Kroon: [11] } }
    expect(messages(validateStep(2, state(one), TYPES))).toEqual(['Vali materjal või lisa oma materjal.'])
    expect(canContinue(2, state({ ...one, materialByType: { Kroon: '  ' } }), TYPES)).toBe(false)
    expect(canContinue(2, state({ ...one, materialByType: { Kroon: 'Crown HT' } }), TYPES)).toBe(true)
  })
})

describe('step 2 with a case', () => {
  it('a case of crowns with a material passes', () => {
    expect(validateStep(2, state({ case: crowns([11, 21]) }), TYPES)).toEqual([])
  })

  it('names each problem by its item', () => {
    const gap: CaseState = { missing: [], items: [{ id: 'b', too: 'Sild', hambad: '14,16', restoration: 'bridge', pontics: '', materjal: 'Zirkoon' }] }
    expect(messages(validateStep(2, state({ case: gap }), TYPES))).toEqual(['Sild 16, 14: silla hambad peavad olema kõrvuti.'])
    const noType = crowns([36], { too: '' })
    expect(messages(validateStep(2, state({ case: noType }), TYPES))[0]).toMatch(/^Kroon 36: vali töö liik/)
  })

  it('a pontic at the end of a bridge needs Cantilever', () => {
    let c = markMissing(EMPTY_CASE, [16])
    c = applyRestoration(c, [14, 15, 16], { restoration: 'bridge', too: 'Sild', materjal: 'Zirkoon' }).state
    expect(messages(validateStep(2, state({ case: c }), TYPES))).toEqual(['Sild 16–14: vahelüli otsas vajab sisselülitatud konsooli.'])
    const ok = { ...c, items: c.items.map(i => ({ ...i, cantilever: true })) }
    expect(canContinue(2, state({ case: ok }), TYPES)).toBe(true)
  })

  it('no material is a warning, never a block', () => {
    const s = state({ case: crowns([11], { materjal: undefined }) })
    expect(validateStep(2, s, TYPES).map(e => [e.severity, e.message])).toEqual([['warning', 'Kroon 11: materjal valimata.']])
    expect(canContinue(2, s, TYPES)).toBe(true)
  })

  it('an empty case reads the per-type fields (an old draft), and blocks with neither', () => {
    expect(canContinue(2, state({ case: EMPTY_CASE }), TYPES)).toBe(false)
    expect(canContinue(2, valid({ case: EMPTY_CASE }), TYPES)).toBe(true)
  })
})

describe('step 3 — review and production', () => {
  it('refuses a deadline before the job arrived', () => {
    const s = state({ date: '2026-08-06', deadline: '2026-08-05' })
    expect(messages(validateStep(3, s, TYPES)))
      .toEqual(['Tähtaeg ei saa olla enne töö vastuvõtu kuupäeva.'])
  })

  it('refuses a time with no date', () => {
    const s = state({ time: '14:00' })
    expect(messages(validateStep(3, s, TYPES)))
      .toEqual(['Määra tähtaja kuupäev või eemalda kellaaeg.'])
  })

  it('warns about kiirtöö without blocking', () => {
    const s = state({ rush: true })
    expect(messages(validateStep(3, s, TYPES))).toEqual(['Kiirtöö kahekordistab tootmishinna.'])
    expect(canContinue(3, s, TYPES)).toBe(true)
  })

  it('is otherwise entirely optional', () => {
    expect(validateStep(3, state(), TYPES)).toEqual([])
  })
})

describe('step 1 — patient', () => {
  it('requires a patient name', () => {
    expect(messages(validateStep(1, state(), TYPES))).toEqual(['Patsiendi nimi on kohustuslik.'])
    expect(canContinue(1, state({ patient: { name: '   ', patientId: null } }), TYPES)).toBe(false)
    expect(canContinue(1, state({ patient: { name: 'Mari', patientId: null } }), TYPES)).toBe(true)
  })
})

describe('the whole job', () => {
  it('lists every blocker, in step order', () => {
    expect(messages(validateAll(state(), TYPES))).toEqual([
      'Patsiendi nimi on kohustuslik.',
      'Märgi vähemalt üks hammas või vali kiirtöö.',
    ])
  })

  it('lets a complete job be created', () => {
    expect(canCreate(valid(), TYPES)).toBe(true)
    expect(canCreate(valid({ patient: null }), TYPES)).toBe(false)
    expect(canCreate(valid({ case: crowns([11]) }), TYPES)).toBe(true)
  })

  it('a kiirtöö warning never stops creation', () => {
    expect(canCreate(valid({ rush: true }), TYPES)).toBe(true)
  })
})

describe('navigation', () => {
  it('three steps, nothing skipped', () => {
    const rules = jobRules(['Kaitse / splint'], TYPES)
    expect(isStepSkipped(2, rules)).toBe(false)
    expect(nextStep(1, rules)).toBe(2)
    expect(nextStep(3, rules)).toBe(3)
    expect(prevStep(1, rules)).toBe(1)
    expect(prevStep(3, rules)).toBe(2)
  })

  it('stops forward travel at the first unanswered step', () => {
    expect(maxReachableStep(state(), TYPES)).toBe(1)
    expect(maxReachableStep(state({ patient: { name: 'Mari', patientId: null } }), TYPES)).toBe(2)
    expect(maxReachableStep(valid({ patient: null }), TYPES)).toBe(1)
    expect(maxReachableStep(valid(), TYPES)).toBe(3)
  })

  it('a visited valid step is done, the current one current, the rest to do', () => {
    const s = valid({ currentStep: 2 })
    expect(stepStatus(1, s, TYPES)).toBe('done')
    expect(stepStatus(2, s, TYPES)).toBe('current')
    expect(stepStatus(3, s, TYPES)).toBe('todo')
  })
})
