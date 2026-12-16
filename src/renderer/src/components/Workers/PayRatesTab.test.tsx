/**
 * Payroll -> Pay rates (2.6.1, docs/design/2026-look/payroll-v2): the people
 * list, "Needs review" (the conflict list), the turned-around clinic table
 * (steps as columns, work types with a rate as rows, the rest collapsed), the
 * individual rates by person, "How pay is counted" until "Got it", and the
 * add form, which offers only what the rates can hold.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { t, translate } from '@shared/i18n'

let role = 'owner'
let howSeen = false
vi.mock('../../context/AuthContext', () => ({ useAuth: () => ({ role, user: { id: 'anna' } }) }))
vi.mock('../../context/PipelineContext', () => ({
  usePipeline: () => ({ stages: [
    { key: 'disain', label: 'Design' }, { key: 'freesimine', label: 'Milling' }, { key: 'valmis', label: 'Done' },
  ] }),
}))
const workTypes = [
  { nimi: 'Crown', hex: '#111' }, { nimi: 'Bridge', hex: '#222', hiddenInPayRates: true },
  { nimi: 'Inlay', hex: '#333' }, { nimi: 'Old', hex: '#444', arhiivis: true },
  { nimi: 'Kaitse / splint', hex: '#555' },
]
const stepRates = [
  { id: 'r1', stageKey: 'disain', workType: null, profileId: null, unit: 'tooth', amount: 8 },
  { id: 'r2', stageKey: 'disain', workType: 'Crown', profileId: 'mari', unit: 'tooth', amount: 10 },
  { id: 'r3', stageKey: 'freesimine', workType: 'Inlay', profileId: null, unit: 'job', amount: 5 },
]
const mutation = { isPending: false, mutate: () => {}, mutateAsync: async () => {} }
vi.mock('../../hooks/useStepPay', () => ({
  useStepRates: () => ({ data: stepRates }),
  useStepPaySettings: () => ({ data: new Set<string>() }),
  useSetPayOnRedo: () => mutation,
  useSaveStepRate: () => mutation,
  useDeleteStepRate: () => mutation,
}))
vi.mock('../../stores/useSettings', () => ({
  useWorkTypes: () => ({ types: workTypes }),
  useSettings: () => ({ settings: { tooValikud: [] }, updateWorkType: () => {} }),
}))
vi.mock('../../hooks/useWorkerPay', () => ({ useSaveWorkerRate: () => mutation, useDeleteWorkerRate: () => mutation }))
vi.mock('../../hooks/useStageKinds', () => ({ useStageKinds: () => () => 'work' }))
vi.mock('../../hooks/usePayPeople', () => ({ usePayPeople: () => (p: { full_name: string }) => p.full_name }))
vi.mock('../../stores/useUiPrefs', () => ({ usePayHowSeen: () => howSeen, setPayHowSeen: () => {} }))
vi.mock('../icons/StepIcon', () => ({ StepIcon: () => null }))

const { PayRatesTab } = await import('./PayRatesTab')
const { AddIndividualRate, AddIndividualRateView } = await import('./AddIndividualRate')
const { CopyRules, countParts, planLine } = await import('./BulkOwnRateForm')

const workers = [
  { id: 'anna', full_name: 'Anna' }, { id: 'mari', full_name: 'Mari' }, { id: 'jaan', full_name: 'Jaan' },
] as never[]

/** Jaan's own per-tooth rule for work done: with the table's Design default, both would pay. */
const jaanRule = {
  id: 'w1', clinic_id: 'c', profile_id: 'jaan', kind: 'hammas', applies_to: 'too', amount: 15, work_type: null,
  active_from: '2026-01-01', active_to: null,
}

const tab = (opts: { canEdit?: boolean; rates?: unknown[]; focus?: string | null } = {}) => renderToStaticMarkup(
  <PayRatesTab workers={workers} rates={(opts.rates ?? []) as never[]} canEdit={opts.canEdit ?? true}
    focus={opts.focus ?? null} onFocus={() => {}} />)

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/'/g, '&#x27;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const re = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

beforeEach(() => { role = 'owner'; howSeen = false })

describe('the people list', () => {
  it('"Clinic pay rates — Everyone" first, then each person with initials, "N own rules" and a chevron', () => {
    const html = tab()
    const aside = html.slice(html.indexOf('<aside'), html.indexOf('</aside>'))
    expect(aside.indexOf(esc(t('payRates.clinicRates')))).toBeLessThan(aside.indexOf('Anna'))
    expect(aside).toContain(esc(t('payRates.everyone')))
    // Initials in a circle for each person.
    expect(aside.match(/data-avatar="true"/g)).toHaveLength(3)
    expect(aside).toContain(esc(t('payRates.ownRules', { n: 1 })))
    expect(aside).toContain(esc(t('payRates.noOwnRules')))
    expect(aside.match(/lucide-chevron-right/g)).toHaveLength(4)
  })

  it('a warning sign beside a person with a conflict, and only there', () => {
    expect(tab()).not.toContain('data-person-warn')
    const html = tab({ rates: [jaanRule] })
    expect(html.match(/data-person-warn/g)).toHaveLength(1)
    const jaan = html.slice(html.indexOf('>Jaan<'))
    expect(jaan.slice(0, jaan.indexOf('</button>'))).toContain('data-person-warn')
  })

  it('"1 own rule", with each language\'s plural', () => {
    expect(translate('en', 'payRates.ownRules', { n: 1 })).toBe('1 own rule')
    expect(translate('en', 'payRates.ownRules', { n: 3 })).toBe('3 own rules')
    expect(translate('et', 'payRates.ownRules', { n: 1 })).toBe('1 oma reegel')
    expect(translate('et', 'payRates.ownRules', { n: 2 })).toBe('2 oma reeglit')
    expect(translate('ru', 'payRates.ownRules', { n: 1 })).toBe('1 своё правило')
    expect(translate('ru', 'payRates.ownRules', { n: 3 })).toBe('3 своих правила')
    expect(translate('ru', 'payRates.ownRules', { n: 5 })).toBe('5 своих правил')
    expect(translate('ru', 'payRates.ownRules', { n: 21 })).toBe('21 своё правило')
    expect(translate('ru', 'payRates.ownRules', { n: 11 })).toBe('11 своих правил')
    expect(translate('lv', 'payRates.ownRules', { n: 1 })).toBe('1 savs noteikums')
    expect(translate('lv', 'payRates.ownRules', { n: 2 })).toBe('2 savi noteikumi')
    expect(translate('lv', 'payRates.ownRules', { n: 11 })).toBe('11 savi noteikumi')
    expect(translate('lv', 'payRates.ownRules', { n: 21 })).toBe('21 savs noteikums')
  })
})

describe('Needs review: the conflict list', () => {
  it('is not drawn when there is nothing to review', () => {
    const html = tab()
    expect(html).not.toContain('data-needs-review')
    expect(html).not.toContain(esc(t('payV2.needsReview')))
  })

  it('an amber card at the top, one row per conflict, "Review rule →" right after its sentence', () => {
    const second = { ...jaanRule, id: 'w2', profile_id: 'anna', amount: 12 }
    const html = tab({ rates: [jaanRule, second] })
    expect(html).toContain('data-needs-review')
    expect(html).toContain('border-amber-500/40 bg-amber-500/10')
    // Above the clinic table.
    expect(html.indexOf('data-needs-review')).toBeLessThan(html.indexOf('id="pay-clinic"'))
    const rows = html.match(/<p[^>]*data-conflict="[^"]*"[^>]*>.*?<\/p>/g) ?? []
    expect(rows).toHaveLength(2)
    for (const row of rows) {
      // The sentence, then the button inside the same line, not pushed to the far side.
      expect(row).toMatch(new RegExp(`<span class="min-w-0">[^<]+<button[^>]*>${re(esc(t('payV2.reviewRule')))}`))
      expect(row).not.toContain('justify-between')
    }
    expect(rows[0]).toContain('Jaan')
    expect(rows[1]).toContain('Anna')
  })
})

describe('Clinic pay rates: the turned-around table', () => {
  it('the steps are the columns, in the clinic\'s order, without the last ("done")', () => {
    const html = tab()
    const cols = [...html.matchAll(/data-pay-step="([^"]+)"/g)].map(m => m[1])
    expect(cols).toEqual(['disain', 'freesimine'])
  })

  it('Default first, then only the work types with a clinic rate; the rest in a collapsed group', () => {
    const html = tab()
    const rows = [...html.matchAll(/data-pay-row="([^"]+)"/g)].map(m => m[1])
    // Inlay has a clinic rate; Crown only an individual one; Bridge is hidden; Old archived.
    expect(rows).toEqual(['default', 'Inlay'])
    expect(html).toMatch(/<button type="button" aria-expanded="false"[^>]*data-pay-group="true"/)
    // Crown, Kaitse / splint and the hidden Bridge wait in the group.
    expect(html).toContain(esc(t('payV2.typesWithoutPay', { n: 3 })))
  })

  it('"13 work types without step pay" with each language\'s plural', () => {
    expect(translate('en', 'payV2.typesWithoutPay', { n: 13 })).toBe('13 work types without step pay')
    expect(translate('en', 'payV2.typesWithoutPay', { n: 1 })).toBe('1 work type without step pay')
    expect(translate('et', 'payV2.typesWithoutPay', { n: 1 })).toBe('1 töötüüp ilma etapitasuta')
    expect(translate('et', 'payV2.typesWithoutPay', { n: 13 })).toBe('13 töötüüpi ilma etapitasuta')
    expect(translate('ru', 'payV2.typesWithoutPay', { n: 1 })).toBe('1 тип работы без оплаты за этапы')
    expect(translate('ru', 'payV2.typesWithoutPay', { n: 3 })).toBe('3 типа работ без оплаты за этапы')
    expect(translate('ru', 'payV2.typesWithoutPay', { n: 13 })).toBe('13 типов работ без оплаты за этапы')
    expect(translate('lv', 'payV2.typesWithoutPay', { n: 1 })).toBe('1 darba veids bez posmu samaksas')
    expect(translate('lv', 'payV2.typesWithoutPay', { n: 13 })).toBe('13 darba veidi bez posmu samaksas')
  })

  it('the work type column stays put when the table scrolls sideways, covering what passes under it', () => {
    const html = tab()
    const sticky = html.match(/<th[^>]*class="[^"]*sticky left-0[^"]*"/g) ?? []
    // The header, Default, Inlay and the redo row.
    expect(sticky).toHaveLength(4)
    for (const th of sticky) expect(th).toContain('sticky-col')
    expect(html).toContain('border-separate')
    expect(html).toMatch(/class="[^"]*overflow-x-auto[^"]*scroll-quiet[^"]*" data-pay-scroller/)
    const css = readFileSync(join(__dirname, '..', '..', 'styles', 'index.css'), 'utf8')
    expect(css).toMatch(/\.sticky-col \{\s*background-color: rgb\(var\(--c-bg-card\)\);/)
    expect(css).toMatch(/:where\(:root\[data-theme='glass'\]\) \[data-scrolled\] \.sticky-col \{\s*background-color: var\(--glass-solid\);/)
  })

  it('a set amount is teal, one from Default grey, an empty cell a faint dash', () => {
    const html = tab()
    const cell = (step: string, type: string) =>
      html.match(new RegExp(`<button[^>]*aria-label="${re(esc(t('payRates.cellLabel', { step, type })))}: [^"]*"[^>]*>`))?.[0] ?? ''
    expect(cell('Design', t('payRates.default'))).toContain('data-cell="set"')
    expect(cell('Design', t('payRates.default'))).toContain('text-accent-dark')
    expect(cell('Design', 'Inlay')).toContain('data-cell="default"')
    expect(cell('Milling', 'Inlay')).toContain('data-cell="set"')
    expect(cell('Milling', t('payRates.default'))).toContain('data-cell="empty"')
    expect(cell('Milling', t('payRates.default'))).toContain('text-ink-faint')
  })

  it('"Pay again on redo" for each step, and one info line under the table', () => {
    const html = tab()
    expect(html).toContain('data-pay-redo')
    expect(html).toContain(esc(t('payRates.redoFor', { step: 'Design' })))
    expect(html).toContain(esc(t('payRates.redoFor', { step: 'Milling' })))
    expect(html).not.toContain(esc(t('payRates.redoFor', { step: 'Done' })))
    expect(html).toContain(esc(t('payRates.tableHint')))
  })

  it('"Pay again on redo": a switch per step with its state beside it, the same rule underneath', () => {
    const html = tab()
    const redo = html.slice(html.indexOf('data-pay-redo'), html.indexOf('</tfoot>'))
    expect(redo).not.toContain('type="checkbox"')
    const switches = redo.match(/<button[^>]*role="switch"[^>]*>/g) ?? []
    expect(switches).toHaveLength(2)
    // None is on in this clinic: each says "Not paid".
    for (const sw of switches) {
      expect(sw).toContain('aria-checked="false"')
      expect(sw).toContain('data-redo-switch="off"')
    }
    expect(redo.match(new RegExp(`>${re(esc(t('payRates.redoOff')))}</span>`, 'g'))).toHaveLength(2)
    expect(switches[0]).toContain(`aria-label="${esc(t('payRates.redoFor', { step: 'Design' }))}"`)
    // Only someone who sets pay can turn it.
    const ro = tab({ canEdit: false })
    expect(ro.slice(ro.indexOf('data-pay-redo')).match(/<button[^>]*role="switch"[^>]*disabled=""/g)).toHaveLength(2)
  })

  it('the owner can hide a work type waiting in the group; a payroll manager who is not the owner cannot', () => {
    const src = readFileSync(join(__dirname, 'PayRatesTab.tsx'), 'utf8')
    expect(src).toContain("const canHide = canEdit && auth.role === 'owner'")
    expect(src).toMatch(/type !== null && canHide/)
  })
})

describe('Individual rates', () => {
  it('its own card with "+ Add individual rate", rows by person: person, rate, step, work type, Edit, Remove', () => {
    const html = tab()
    expect(html).toContain('data-add-individual')
    expect(html).toContain(esc(t('payV2.addRate')))
    const list = html.slice(html.indexOf('data-individual-rates'))
    expect(list).toContain('data-person-group="mari"')
    const row = list.slice(list.indexOf('data-individual="r2"'))
    expect(row).toContain('Mari')
    expect(row).toContain('Design')
    expect(row).toContain('Crown')
    expect(row).toContain(`>${esc(t('payV2.edit'))}</button>`)
    expect(row).toContain(`>${esc(t('payRules.remove'))}</button>`)
  })

  it('Remove asks first: nothing is removed without a yes', () => {
    const src = readFileSync(join(__dirname, 'PayRatesTab.tsx'), 'utf8')
    const fn = src.slice(src.indexOf('async function removeOwn'), src.indexOf('const ruleCount'))
    expect(fn).toMatch(/await confirmDialog\(\{[\s\S]*danger: true[\s\S]*\}\)\s*if \(!yes\) return[\s\S]*remove\.mutate/)
  })

  it('no add, edit or remove for someone who cannot edit', () => {
    const html = tab({ canEdit: false })
    expect(html).not.toContain('data-add-individual')
    expect(html).not.toContain(`>${esc(t('payV2.edit'))}</button>`)
    expect(html).not.toContain(`>${esc(t('payRules.remove'))}</button>`)
  })

  it('"Copy rules to..." is offered under a list with rules, and nowhere without', () => {
    const rule = { id: 'r2', stageKey: 'disain', workType: 'Crown', profileId: 'mari', unit: 'tooth' as const, amount: 10 }
    const html = renderToStaticMarkup(<CopyRules source={[rule]} people={[{ id: 'anna', name: 'Anna' }]} rates={[rule]} save={async () => {}} ticked={[]} />)
    expect(html).toContain(esc(t('payBulk.copyTo')))
    expect(renderToStaticMarkup(<CopyRules source={[]} people={[]} rates={[]} save={async () => {}} ticked={[]} />)).toBe('')
  })
})

describe('one person chosen: all their pay on one page (2.6.0)', () => {
  /** Jaan's monthly salary: a rule that until 2.6.0 could only be set on People. */
  const jaanMonth = {
    id: 'w9', clinic_id: 'c', profile_id: 'jaan', kind: 'kuu', applies_to: 'too', amount: 900, work_type: null,
    work_days: '12345', hours_per_day: 8, active_from: null, active_to: null,
  }

  it('"Pay rules of Jaan" with "+ Add rule": every kind of rule, each with Edit and Remove; no clinic table', () => {
    const html = tab({ focus: 'jaan', rates: [jaanMonth, jaanRule] })
    expect(html).toContain('data-person-pay')
    expect(html).toContain(esc(t('payV2.rulesOf', { name: 'Jaan' })))
    expect(html).toContain('data-add-rule')
    expect(html).toContain(`>${esc(t('payV2.addRule'))}</button>`)
    expect(html).not.toContain('id="pay-clinic"')
    expect(html).not.toContain('data-add-individual')
    // Work rules first, then hourly and monthly.
    const rows = [...html.matchAll(/data-person-rule="([^"]+)"/g)].map(m => m[1])
    expect(rows).toEqual(['w1', 'w9'])
    for (const id of rows) {
      const row = html.slice(html.indexOf(`data-person-rule="${id}"`)).split('data-person-rule=')[1]
      expect(row).toContain('data-rule-tag="rule"')
      expect(row).toContain(`>${esc(t('payV2.edit'))}</button>`)
      expect(row).toContain(`>${esc(t('payRules.remove'))}</button>`)
    }
    // The per-tooth rule pays on Design too, where the clinic's Default pays: said under it.
    const w1 = html.slice(html.indexOf('data-person-rule="w1"'), html.indexOf('data-person-rule="w9"'))
    expect(w1).toContain('data-double-pay')
    // Only Jaan's: Mari's step rate is not on his page.
    expect(html).not.toContain('data-individual="r2"')
  })

  it('a person\'s step rates are on their page too, with Edit, Remove and "Copy rules to..."', () => {
    const html = tab({ focus: 'mari' })
    const row = html.slice(html.indexOf('data-individual="r2"'))
    expect(row).toContain(`>${esc(t('payV2.edit'))}</button>`)
    expect(row).toContain(`>${esc(t('payRules.remove'))}</button>`)
    expect(html).toContain(esc(t('payBulk.copyTo')))
  })

  it('nobody\'s rules yet: says so, and that the clinic rates pay them, with the way back to the clinic\'s table', () => {
    const html = tab({ focus: 'anna' })
    expect(html).toContain('data-no-rules')
    expect(html).toContain(esc(t('payV2.noneFor', { name: 'Anna' })))
    const also = html.slice(html.indexOf('data-clinic-also'))
    expect(also).toContain(esc(t('payV2.clinicAlso', { name: 'Anna' })))
    expect(also).toContain(esc(t('payRates.clinicRates')))
  })

  it('no add, edit or remove for someone who cannot edit', () => {
    const html = tab({ focus: 'jaan', rates: [jaanMonth], canEdit: false })
    expect(html).toContain('data-person-rule="w9"')
    expect(html).not.toContain('data-add-rule')
    expect(html).not.toContain(`>${esc(t('payV2.edit'))}</button>`)
  })

  it('someone no longer in the clinic: the clinic\'s table instead', () => {
    const html = tab({ focus: 'gone' })
    expect(html).toContain('id="pay-clinic"')
    expect(html).not.toContain('data-person-pay')
  })

  it('removing a rule asks first; "Review rule →" opens that person with the rule to change, not another tab', () => {
    const src = readFileSync(join(__dirname, 'PayRatesTab.tsx'), 'utf8')
    const fn = src.slice(src.indexOf('async function removePersonRule'), src.indexOf('function review('))
    expect(fn).toMatch(/await confirmDialog\(\{[\s\S]*danger: true[\s\S]*\}\)\s*if \(!yes\) return[\s\S]*removeRule\.mutate/)
    const review = src.slice(src.indexOf('function review('), src.indexOf('const ruleCount'))
    expect(review).toContain('setFocus(d.profileId)')
    expect(review).toContain('setRuleForm({ edit: { rule: r } })')
    expect(src).not.toContain('onOpenPerson')
  })

  it('nothing sends anyone to People to set pay', () => {
    for (const lang of ['en', 'et', 'ru', 'lv'] as const) {
      for (const key of ['payRates.periodNote', 'payV2.noneFor', 'payV2.summaryHelp'] as const) {
        const text = translate(lang, key, { name: 'X' })
        expect(text).not.toContain(translate(lang, 'payrollTabs.people'))
        expect(text).not.toMatch(/own page|tema lehel|странице сотрудника|personas lapā/)
      }
    }
    expect(translate('en', 'payRates.periodNote')).toContain(translate('en', 'payV2.addRule'))
  })
})

describe('How pay is counted', () => {
  it('open with its three steps and "Got it" until the person has seen it', () => {
    const html = tab()
    expect(html).toContain('data-how="true"')
    for (const n of [1, 2, 3]) expect(html).toContain(esc(t(`payRates.counted${n}Title` as 'payRates.counted1Title')))
    expect(html).toContain(`>${esc(t('payV2.gotIt'))}</button>`)
    expect(html).not.toContain('data-how-link')
  })

  it('after "Got it": a small "How pay is counted" link instead', () => {
    howSeen = true
    const html = tab()
    expect(html).not.toContain('data-how="true"')
    expect(html).toContain('data-how-link')
    expect(html).toContain(esc(t('payRates.howCounted')))
  })
})

describe('the add form', () => {
  const steps = [{ key: 'disain', label: 'Design' }, { key: 'freesimine', label: 'Milling' }]
  const people = [{ id: 'anna', name: 'Anna' }, { id: 'mari', name: 'Mari' }]
  const base = {
    people, steps, types: workTypes.filter(x => !x.arhiivis) as never[], rates: [], save: async () => {},
    stepLabel: (k: string) => steps.find(s => s.key === k)?.label ?? k, onClose: () => {}, onDone: () => {},
  }
  const view = (over: Record<string, unknown> = {}) => renderToStaticMarkup(
    <AddIndividualRateView {...base} profileId="anna" onPerson={() => {}} amount="" onAmount={() => {}}
      unit="tooth" onUnit={() => {}} typePick="all" onTypePick={() => {}} stepPick="all" onStepPick={() => {}}
      line="" error={null} busy={false} onSubmit={() => {}} {...over} />)
  const unitsOffered = (html: string) => {
    const from = html.indexOf('data-add-unit')
    return [...html.slice(from, html.indexOf('</select>', from)).matchAll(/<option value="([^"]+)"/g)].map(m => m[1])
  }

  it('Person, Rate in €, Payment unit, Applies to, Production steps; no start date', () => {
    const html = renderToStaticMarkup(<AddIndividualRate {...base} initialPerson="mari" />)
    expect(html).toContain('role="dialog"')
    expect(html).toContain(esc(t('payV2.addRate')))
    expect(html).toContain(esc(t('payV2.addSub')))
    expect(html).toMatch(/<option value="mari" selected="">Mari<\/option>/)
    expect(html).toContain('>€</span>')
    expect(html).toContain('data-add-choice="types"')
    expect(html).toContain('data-add-choice="steps"')
    // "All" picked in both at first.
    expect(html).toContain(`<button type="button" aria-pressed="true">${esc(t('payBulk.allWorkTypes'))}</button>`)
    expect(html).toContain(`<button type="button" aria-pressed="true">${esc(t('payV2.allSteps'))}</button>`)
    // No "Effective from": a rate has no start date. One line says what it does instead.
    expect(html).not.toContain('type="date"')
    expect(html).toContain(esc(t('payV2.fromNow')))
    expect(translate('en', 'payV2.fromNow')).toBe('Applies to steps done from now on. Paid periods never change.')
  })

  it('offers only per tooth and per job', () => {
    expect(unitsOffered(view())).toEqual(['tooth', 'job'])
  })

  it('"Selected work types": per tooth leaves out the types with no teeth, and says so; per job offers them', () => {
    const tooth = view({ typePick: [] })
    expect(tooth).toMatch(/\/>Crown<\/label>/)
    expect(tooth).toMatch(/\/>Bridge<\/label>/)
    expect(tooth).not.toMatch(/\/>Kaitse \/ splint<\/label>/)
    expect(tooth).not.toMatch(/\/>Old<\/label>/)
    expect(tooth).toContain(esc(t('payV2.noTeethTypes', { n: 1 })))
    const job = view({ typePick: [], unit: 'job' })
    expect(job).toMatch(/\/>Kaitse \/ splint<\/label>/)
    expect(job).not.toContain('data-add-noteeth')
  })

  it('"Selected steps": the steps that pay, ticked as picked', () => {
    const html = view({ stepPick: ['freesimine'] })
    expect(html).toMatch(/type="checkbox"[^>]*\/>Design<\/label>/)
    expect(html).toMatch(/type="checkbox"[^>]*checked=""\/>Milling<\/label>/)
    expect(html).not.toMatch(/\/>Done<\/label>/)
  })

  it('changing a rate: who, which step and which work type stay; per tooth is not offered for a type with no teeth', () => {
    const edit = { id: 'x', profileId: 'mari', stageKey: 'disain', workType: 'Kaitse / splint', unit: 'job' as const, amount: 4 }
    const html = view({ edit, profileId: 'mari', unit: 'job' })
    expect(html).toContain(esc(t('payV2.changeRate')))
    expect(html).toMatch(/<select id="pay-add-person"[^>]*disabled=""/)
    expect(html).not.toContain('data-add-choice')
    expect(html).toContain('Design · Kaitse / splint')
    expect(unitsOffered(html)).toEqual(['job'])
  })

  it('says before adding how many rules, from what, and how many are skipped', () => {
    expect(countParts({ people: 1, steps: 2, types: null, total: 2 })).toBe(t('payBulk.nSteps', { n: 2 }))
    expect(countParts({ people: 1, steps: 1, types: 2, total: 2 })).toBe(t('payBulk.nTypes', { n: 2 }))
    expect(planLine(6, 6, 0, 'x')).toBe(t('payBulk.adds', { n: 6, parts: 'x' }))
    expect(planLine(4, 6, 2, 'x')).toBe(t('payBulk.addsSkipping', { n: 4, total: 6, parts: 'x', skipped: 2 }))
    expect(planLine(0, 2, 2, '')).toBe(t('payBulk.allThere', { total: 2 }))
    expect(planLine(0, 0, 0, '')).toBe('')
    expect(translate('en', 'payBulk.adds', { n: 1, parts: '' })).toBe('Adds 1 rule')
  })
})
