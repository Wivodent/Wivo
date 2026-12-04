/**
 * Treatment plans, Kevin's decisions on docs/OPEN-QUESTIONS.md 41-44 and his
 * second round of test findings (T1-T9, 2026-12-04): the pure parts. Every
 * price, share and wait below is the test clinic's own entry.
 */
import { describe, it, expect } from 'vitest'
import { PLAN_SETTINGS_DEFAULTS, patientLangsOf, planSettingsOf } from './index'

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
