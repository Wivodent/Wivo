/**
 * Payroll in three tabs (2.6.0): Pay rates' "Add rule" offers every kind, each
 * with its fields; Earnings' "How X is paid" only shows, one line per rule
 * with its tag, and "Edit pay rates →".
 */
import { describe, it, expect, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { t } from '@shared/i18n'

vi.mock('../../context/PipelineContext', () => ({
  usePipeline: () => ({ stages: [
    { key: 'disain', label: 'Design' }, { key: 'freesimine', label: 'Milling' }, { key: 'valmis', label: 'Done' },
  ] }),
}))
vi.mock('../../stores/useSettings', () => ({
  useWorkTypes: () => ({ types: [] }),
  useSettings: () => ({ settings: { tooValikud: [{ id: 'zr', nimi: 'Zirconia' }] } }),
}))
vi.mock('../../hooks/useStageKinds', () => ({ useStageKinds: () => () => 'work' }))
vi.mock('../icons/StepIcon', () => ({ StepIcon: () => null }))

const { AddPayRule, RuleFieldsView, choiceWords } = await import('./AddPayRule')
const { PaySummary } = await import('./PaySummary')
const { emptyRuleForm, RULE_CHOICES } = await import('./payRuleModel')

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/'/g, '&#x27;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const types = [{ nimi: 'Crown', hex: '#111' }, { nimi: 'Old', hex: '#222', arhiivis: true }] as never[]
const steps = [{ key: 'disain', label: 'Design' }, { key: 'freesimine', label: 'Milling' }]
const base = {
  profileId: 'jaan', name: 'Jaan', steps, types, options: [{ id: 'zr', nimi: 'Zirconia' }], stepRates: [],
  stepLabel: (k: string) => steps.find(s => s.key === k)?.label ?? k,
  saveStep: async () => {}, saveRule: async () => {}, onClose: () => {}, onDone: () => {},
}
const rule = (over: Record<string, unknown>) => ({
  id: 'w1', clinic_id: 'c', profile_id: 'jaan', kind: 'hammas', applies_to: 'too', amount: 15, work_type: null,
  priority: 0, additive: false, label: null, pay_revisions: false, auto_hours: false, hours_per_day: null,
  work_days: '12345', active_from: null, active_to: null, note: null, ...over,
}) as never

describe('Add rule', () => {
  it('opens on a step rate, the same form as Add individual rate, with the person fixed and every kind offered', () => {
    const html = renderToStaticMarkup(<AddPayRule {...base} />)
    expect(html).toContain(esc(t('payV2.addRuleFor', { name: 'Jaan' })))
    const kinds = [...html.slice(html.indexOf('data-rule-kind')).split('</select>')[0].matchAll(/<option value="([^"]+)"/g)].map(m => m[1])
    expect(kinds).toEqual([...RULE_CHOICES])
    for (const c of RULE_CHOICES) expect(html).toContain(esc(choiceWords(c).label))
    // The step rate form, without a person to pick.
    expect(html).not.toContain('id="pay-add-person"')
    expect(html).toContain('data-add-choice="steps"')
  })

  it('per tooth: what it pays for, the work types in use, "More options"; it reaches all unpaid work', () => {
    const html = renderToStaticMarkup(<RuleFieldsView form={{ ...emptyRuleForm('hammas') }} onChange={() => {}} types={types} options={base.options} />)
    expect(html).toContain('data-rule-scope')
    expect(html).toContain('>Crown</button>')
    expect(html).not.toContain('>Old</button>')
    expect(html).toContain(esc(t('payRules.moreOptions')))
    expect(html).not.toContain('data-rule-period')
    expect(html).toContain(esc(t('payV2.ruleUnpaid')))
    expect(html).toContain('>€</span>')
  })

  it('"More options" open: on top, also remakes, only with an option', () => {
    const html = renderToStaticMarkup(<RuleFieldsView form={{ ...emptyRuleForm('too'), payRevisions: true }} onChange={() => {}} types={types} options={base.options} />)
    expect(html).toContain('data-rule-more')
    expect(html).toContain(esc(t('payRules.onTopTitle')))
    expect(html).toContain(esc(t('payRules.remakesTitle')))
    expect(html).toContain('Zirconia')
  })

  it('% of the job price in %; hourly with working days, hours filled in, hours a day; a month without "filled in"', () => {
    expect(renderToStaticMarkup(<RuleFieldsView form={emptyRuleForm('protsent')} onChange={() => {}} types={types} options={[]} />)).toContain('>%</span>')
    const hour = renderToStaticMarkup(<RuleFieldsView form={emptyRuleForm('tund')} onChange={() => {}} types={types} options={[]} />)
    expect(hour).toContain('data-rule-period')
    expect(hour).toContain(esc(t('payRules.fillHours')))
    expect(hour).toContain(esc(t('payRules.hoursADay')))
    expect(hour).not.toContain('data-rule-scope')
    const month = renderToStaticMarkup(<RuleFieldsView form={emptyRuleForm('kuu')} onChange={() => {}} types={types} options={[]} />)
    expect(month).toContain('data-rule-period')
    expect(month).not.toContain(esc(t('payRules.fillHours')))
  })

  it('Edit: the rule in the form, its kind fixed, and Save', () => {
    const html = renderToStaticMarkup(<AddPayRule {...base} edit={{ rule: rule({ kind: 'kuu', amount: 900 }) }} />)
    expect(html).toContain(esc(t('payV2.editRuleOf', { name: 'Jaan' })))
    expect(html).toMatch(/<select id="pay-rule-kind"[^>]*disabled=""/)
    expect(html).toMatch(/<option value="kuu" selected="">/)
    expect(html).toContain('value="900"')
    expect(html).toContain(`>${esc(t('payRates.save'))}</button>`)
  })

  it('Edit of a step rate: the individual rate form', () => {
    const step = { id: 's1', stageKey: 'disain', workType: null, profileId: 'jaan', unit: 'tooth' as const, amount: 9 }
    const html = renderToStaticMarkup(<AddPayRule {...base} edit={{ step }} />)
    expect(html).not.toContain('data-rule-kind')
    expect(html).toContain('value="9"')
  })
})

describe('Earnings: "How Jaan is paid", read only', () => {
  const stepRates = [
    { id: 'c1', stageKey: 'disain', workType: null, profileId: null, unit: 'tooth' as const, amount: 8 },
    { id: 'o1', stageKey: 'freesimine', workType: 'Crown', profileId: 'jaan', unit: 'job' as const, amount: 5 },
    { id: 'x1', stageKey: 'freesimine', workType: null, profileId: 'mari', unit: 'job' as const, amount: 6 },
  ]
  const rates = [rule({ id: 'w9', kind: 'kuu', amount: 900 }), rule({ id: 'w1' })]
  const view = (onEdit?: () => void) =>
    renderToStaticMarkup(<PaySummary profileId="jaan" name="Jaan" rates={rates} stepRates={stepRates} onEdit={onEdit} />)

  it('one line per rule with its tag: clinic rate, own rate, own rule', () => {
    const html = view()
    const tags = [...html.matchAll(/data-rule-tag="([^"]+)"/g)].map(m => m[1])
    expect(tags).toEqual(['clinic', 'own', 'rule', 'rule'])
    expect(html.match(/data-pay-line/g)).toHaveLength(4)
    // Not Mari's.
    expect(html).not.toContain('6 €')
    // Per tooth before a month.
    expect(html.indexOf('15.00')).toBeLessThan(html.indexOf('900.00'))
  })

  it('the double-pay warning under the rule it is about', () => {
    expect(view()).toContain('data-double-pay')
  })

  it('no add, edit or remove; only "Edit pay rates →", for someone who may set pay', () => {
    const html = view(() => {})
    expect(html).toContain('data-edit-pay-rates')
    expect(html).toContain(esc(t('payV2.editPayRates')))
    expect(html.match(/<button/g)).toHaveLength(1)
    expect(html).not.toContain('<input')
    expect(html).not.toContain('<select')
    expect(view()).not.toContain('<button')
  })
})
