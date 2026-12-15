/**
 * "Add rule" on Pay rates (2.6.0) saves a rule exactly as the old forms on the
 * person's page did (PayRuleEditor's RuleForm, 2.3.2, removed), so the rules
 * and what they pay stay the same; an edit sends only what changed.
 */
import { describe, it, expect } from 'vitest'
import type { WorkerRate } from '../../lib/earnings'
import {
  RULE_CHOICES, emptyRuleForm, newRule, ruleAmount, ruleFields, ruleFormOf, rulePatch, type RuleFormState,
} from './payRuleModel'

const opt = (id: string) => (id === 'zr' ? 'Zirconia' : null)
const form = (over: Partial<RuleFormState>): RuleFormState => ({ ...emptyRuleForm('hammas'), ...over })
const saved = (over: Partial<RuleFormState>) => {
  const f = form(over)
  return newRule('p1', ruleFields(f, ruleAmount(f) as number, opt))
}

/** What the old RuleForm sent, for the same inputs (its add(), verbatim in shape). */
function oldForm(f: RuleFormState, options: { id: string; nimi: string }[]) {
  const scoped = f.kind === 'hammas' || f.kind === 'too' || f.kind === 'protsent'
  const period = f.kind === 'tund' || f.kind === 'kuu'
  const value = parseFloat(f.amount.replace(',', '.'))
  return {
    profile_id: 'p1', kind: f.kind, applies_to: scoped ? f.scope : 'too', amount: value,
    work_type: scoped && f.types.length > 0 ? f.types.join('|') : null,
    priority: scoped && f.types.length > 0 ? 10 : 0,
    additive: scoped && f.additive,
    label: f.label.trim() || (f.optionKey ? options.find(o => o.id === f.optionKey)?.nimi ?? null : null),
    ...(scoped && f.optionKey ? { option_key: f.optionKey } : {}),
    pay_revisions: scoped && !f.additive && f.scope !== 'muudatus' && f.payRevisions,
    auto_hours: f.kind === 'tund' ? f.autoHours : false,
    hours_per_day: period ? parseFloat(f.hoursPerDay) || null : null,
    work_days: period ? f.workDays : '12345',
    active_from: null, active_to: null, note: null,
  }
}

describe('a new rule is saved as the old forms saved it', () => {
  const cases: [string, Partial<RuleFormState>][] = [
    ['per tooth, all work types', { kind: 'hammas', amount: '15' }],
    ['per tooth on two types', { kind: 'hammas', amount: '12,5', types: ['Crown', 'Bridge'] }],
    ['per job for design', { kind: 'too', amount: '20', scope: 'disain' }],
    ['% of the job price for models', { kind: 'protsent', amount: '10', scope: 'mudel' }],
    ['on top, with a payslip name', { kind: 'hammas', amount: '3', additive: true, label: ' Gum ', types: ['Crown'], payRevisions: true }],
    ['also remakes', { kind: 'too', amount: '7', payRevisions: true }],
    ['remakes are never "also remakes"', { kind: 'too', amount: '7', scope: 'muudatus', payRevisions: true }],
    ['only with an option, named after it', { kind: 'hammas', amount: '4', optionKey: 'zr' }],
    ['hourly, hours filled in, six days', { kind: 'tund', amount: '9', workDays: '123456', hoursPerDay: '7.5', types: ['Crown'], scope: 'disain', additive: true }],
    ['hourly, hours by hand', { kind: 'tund', amount: '9', autoHours: false }],
    ['a month', { kind: 'kuu', amount: '1000', hoursPerDay: '', optionKey: 'zr', payRevisions: true }],
  ]
  for (const [name, over] of cases) {
    it(name, () => {
      expect(saved(over)).toEqual(oldForm(form(over), [{ id: 'zr', nimi: 'Zirconia' }]))
    })
  }

  it('an amount of nothing, zero or below is not a rule', () => {
    expect(ruleAmount({ amount: '' })).toBeNull()
    expect(ruleAmount({ amount: '0' })).toBeNull()
    expect(ruleAmount({ amount: '-3' })).toBeNull()
    expect(ruleAmount({ amount: '2,5' })).toBe(2.5)
  })

  it('offers a step rate and every kind of rule the rules hold', () => {
    expect(RULE_CHOICES).toEqual(['step', 'hammas', 'too', 'protsent', 'tund', 'kuu'])
  })
})

describe('changing a rule', () => {
  const base: WorkerRate = {
    id: 'w1', clinic_id: 'c', profile_id: 'p1', kind: 'hammas', applies_to: 'too', amount: 15 as never,
    work_type: 'Crown|Bridge', priority: 10, additive: false, label: null, pay_revisions: null as never,
    auto_hours: false, hours_per_day: null, work_days: null as never, active_from: '2026-01-01', active_to: null, note: null,
    created_at: '', updated_at: '',
  } as WorkerRate

  it('opens as it is', () => {
    expect(ruleFormOf(base)).toMatchObject({ kind: 'hammas', amount: '15', types: ['Crown', 'Bridge'], scope: 'too', optionKey: '' })
  })

  it('unchanged: nothing to send (a missing flag is off, missing days are Monday to Friday)', () => {
    const f = ruleFormOf(base)
    expect(rulePatch(base, ruleFields(f, ruleAmount(f) as number, opt))).toEqual({})
  })

  it('only what changed, never the kind or the dates', () => {
    const f = { ...ruleFormOf(base), amount: '18', types: ['Crown'] }
    expect(rulePatch(base, ruleFields(f, 18, opt))).toEqual({ amount: 18, work_type: 'Crown' })
  })

  it('an option cleared is saved as none', () => {
    const withOpt = { ...base, option_key: 'zr', label: 'Zirconia' } as WorkerRate
    const f = { ...ruleFormOf(withOpt), optionKey: '' }
    expect(rulePatch(withOpt, ruleFields(f, 15, opt))).toEqual({ option_key: null })
  })
})
