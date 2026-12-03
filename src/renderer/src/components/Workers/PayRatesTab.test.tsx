/**
 * Payroll -> Pay rates (2.4.2): the step column stays put on a wide table,
 * work types the owner hid are out of it until "Show", and own rates are
 * added in bulk (several people, steps and work types) or copied to others.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { t, translate } from '@shared/i18n'

let role = 'owner'
vi.mock('../../context/AuthContext', () => ({ useAuth: () => ({ role, user: { id: 'anna' } }) }))
vi.mock('../../context/PipelineContext', () => ({
  usePipeline: () => ({ stages: [
    { key: 'disain', label: 'Design' }, { key: 'freesimine', label: 'Milling' }, { key: 'valmis', label: 'Done' },
  ] }),
}))
const workTypes = [
  { nimi: 'Crown', hex: '#111' }, { nimi: 'Bridge', hex: '#222', hiddenInPayRates: true },
  { nimi: 'Inlay', hex: '#333' }, { nimi: 'Old', hex: '#444', arhiivis: true },
]
vi.mock('../../stores/useSettings', () => ({
  useWorkTypes: () => ({ types: workTypes }),
  useSettings: () => ({ settings: { tooValikud: [] }, updateWorkType: () => {} }),
}))
const stepRates = [
  { id: 'r1', stageKey: 'disain', workType: null, profileId: null, unit: 'tooth', amount: 8 },
  { id: 'r2', stageKey: 'disain', workType: 'Crown', profileId: 'mari', unit: 'tooth', amount: 10 },
]
const mutation = { isPending: false, mutate: () => {}, mutateAsync: async () => {} }
vi.mock('../../hooks/useStepPay', () => ({
  useStepRates: () => ({ data: stepRates }),
  useStepPaySettings: () => ({ data: new Set<string>() }),
  useSetPayOnRedo: () => mutation,
  useSaveStepRate: () => mutation,
  useDeleteStepRate: () => mutation,
}))
vi.mock('../../hooks/useWorkerPay', () => ({ useSaveWorkerRate: () => mutation, useDeleteWorkerRate: () => mutation }))
vi.mock('../../hooks/useStageKinds', () => ({ useStageKinds: () => () => 'work' }))
vi.mock('../../hooks/usePayPeople', () => ({ usePayPeople: () => (p: { full_name: string }) => p.full_name }))
vi.mock('../icons/StepIcon', () => ({ StepIcon: () => null }))

const { PayRatesTab } = await import('./PayRatesTab')
const { BulkOwnRateForm, CopyRules, countParts, planLine } = await import('./BulkOwnRateForm')

const workers = [
  { id: 'anna', full_name: 'Anna' }, { id: 'mari', full_name: 'Mari' }, { id: 'jaan', full_name: 'Jaan' },
] as never[]

const tab = (canEdit = true) => renderToStaticMarkup(
  <PayRatesTab workers={workers} rates={[]} canEdit={canEdit} onOpenPerson={() => {}} />)

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/'/g, '&#x27;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

beforeEach(() => { role = 'owner' })

describe('the pay rates table', () => {
  it('keeps the step column sticky, on an opaque card background, in the header and every row', () => {
    const html = tab()
    const sticky = html.match(/<th[^>]*class="[^"]*sticky left-0[^"]*"/g) ?? []
    // The header's Step cell and one per payable step (Design, Milling; not Done).
    expect(sticky).toHaveLength(3)
    for (const th of sticky) expect(th).toContain('bg-bg-card')
    expect(html).toContain('border-separate')
  })

  it('leaves out the hidden and archived work types, and says how many are hidden with a way to show them', () => {
    const html = tab()
    expect(html).toContain(esc(t('payRates.cellLabel', { step: 'Design', type: 'Crown' })))
    expect(html).toContain(esc(t('payRates.cellLabel', { step: 'Design', type: 'Inlay' })))
    expect(html).not.toContain(esc(t('payRates.cellLabel', { step: 'Design', type: 'Bridge' })))
    expect(html).not.toContain(esc(t('payRates.cellLabel', { step: 'Design', type: 'Old' })))
    expect(html).toContain(esc(t('payTable.hiddenN', { n: 1 })))
    expect(html).toContain(`>${esc(t('payTable.show'))}</button>`)
    expect(html).toContain(esc(t('payTable.hiddenNote')))
  })

  it('the owner can hide a work type from the table; a payroll manager who is not the owner cannot', () => {
    expect(tab()).toContain(`aria-label="${esc(t('payTable.hide', { type: 'Crown' }))}"`)
    role = 'worker'
    const html = tab()
    expect(html).not.toContain(esc(t('payTable.hide', { type: 'Crown' })))
    expect(html).toContain(esc(t('payTable.hiddenN', { n: 1 })))
  })
})

describe('own rates in bulk', () => {
  it('the add form on Pay rates ticks several people, steps and work types, all work types by default', () => {
    const html = tab()
    for (const name of ['Anna', 'Mari', 'Jaan']) expect(html).toMatch(new RegExp(`type="checkbox"[^>]*/>${name}</label>`))
    expect(html).toMatch(/type="checkbox"[^>]*\/>Design<\/label>/)
    expect(html).toMatch(/type="checkbox"[^>]*\/>Milling<\/label>/)
    expect(html).not.toMatch(/\/>Done<\/label>/)
    expect(html).toMatch(new RegExp(`type="checkbox"[^>]*checked=""[^>]*/><b>${esc(t('payBulk.allWorkTypes'))}</b>`))
    // A type hidden from the table can still be given an own rate.
    expect(html).toMatch(/type="checkbox"[^>]*\/>Bridge<\/label>/)
    expect(html).not.toMatch(/\/>Old<\/label>/)
  })

  it('nothing to add until something is ticked', () => {
    const html = renderToStaticMarkup(
      <BulkOwnRateForm people={[{ id: 'anna', name: 'Anna' }, { id: 'mari', name: 'Mari' }]} steps={[{ key: 'disain', label: 'Design' }]}
        types={['Crown']} rates={[]} save={async () => {}} />)
    expect(html).toMatch(/<button type="button" disabled=""[^>]*>[^<]*<\/button>/)
  })

  it('for one person, the person is not asked: their rules are added', () => {
    const html = renderToStaticMarkup(
      <BulkOwnRateForm people={[{ id: 'anna', name: 'Anna' }]} steps={[{ key: 'disain', label: 'Design' }]}
        types={['Crown']} rates={[]} save={async () => {}} />)
    expect(html).not.toContain('Anna')
  })

  it('says before adding how many rules, from what, and how many are skipped', () => {
    expect(countParts({ people: 3, steps: 2, types: null, total: 6 }))
      .toBe(`${t('payBulk.nPeople', { n: 3 })} × ${t('payBulk.nSteps', { n: 2 })}`)
    expect(countParts({ people: 1, steps: 1, types: 2, total: 2 })).toBe(t('payBulk.nTypes', { n: 2 }))
    expect(planLine(6, 6, 0, 'x')).toBe(t('payBulk.adds', { n: 6, parts: 'x' }))
    expect(planLine(4, 6, 2, 'x')).toBe(t('payBulk.addsSkipping', { n: 4, total: 6, parts: 'x', skipped: 2 }))
    expect(planLine(0, 2, 2, '')).toBe(t('payBulk.allThere', { total: 2 }))
    expect(planLine(0, 0, 0, '')).toBe('')
  })

  it('in English: "Adds 6 rules: 3 people × 2 steps", one rule and one person in the singular', () => {
    const parts = `${translate('en', 'payBulk.nPeople', { n: 3 })} × ${translate('en', 'payBulk.nSteps', { n: 2 })}`
    expect(translate('en', 'payBulk.adds', { n: 6, parts })).toBe('Adds 6 rules: 3 people × 2 steps')
    expect(translate('en', 'payBulk.adds', { n: 1, parts: '' })).toBe('Adds 1 rule')
    expect(translate('en', 'payBulk.nPeople', { n: 1 })).toBe('1 person')
    expect(translate('en', 'payBulk.added', { n: 4, skipped: 2 })).toBe('Added 4 rules. 2 already set, skipped.')
    expect(translate('ru', 'payBulk.nPeople', { n: 5 })).toBe('5 сотрудников')
    expect(translate('et', 'payBulk.nSteps', { n: 2 })).toBe('2 etappi')
  })

  it('"Copy rules to..." is offered under a list with rules, and nowhere without', () => {
    const rule = { id: 'r2', stageKey: 'disain', workType: 'Crown', profileId: 'mari', unit: 'tooth' as const, amount: 10 }
    const html = renderToStaticMarkup(<CopyRules source={[rule]} people={[{ id: 'anna', name: 'Anna' }]} rates={[rule]} save={async () => {}} ticked={[]} />)
    expect(html).toContain(esc(t('payBulk.copyTo')))
    expect(renderToStaticMarkup(<CopyRules source={[]} people={[]} rates={[]} save={async () => {}} ticked={[]} />)).toBe('')
  })
})
