/**
 * Payroll → Pay rates → a person → "Add rule" and "Edit" (2.6.0): the one
 * place a person's pay is set. Every kind of rule the rules hold, each with
 * the fields it has always had (payRuleModel):
 *
 *   - per production step: a step rate, the same form as Add individual rate
 *     (AddIndividualRate), the person fixed;
 *   - per tooth, per job, % of the job price: what it pays for (work done,
 *     design, remakes, models), on which work types, and under "More
 *     options" on top of other pay, also remakes, only with an option;
 *   - per hour and a month: working days, hours a day, and for hourly pay
 *     the hours filled in from the working days.
 *
 * Edit opens the same form with the rule in it; its kind stays (a different
 * kind is a new rule). A change is saved as a guarded patch of the fields
 * that changed, so two people editing never overwrite each other.
 */
import { useState, type ReactNode } from 'react'
import { ChevronDown, ChevronRight } from 'lucide-react'
import { t, weekdays } from '@/lib/i18n'
import type { RateScope, WorkerRate } from '../../lib/earnings'
import type { WorkType } from '@shared/pricing/workTypes'
import type { StepRateRow } from '../../hooks/useStepPay'
import { describeError } from '../Patients/errors'
import { ruleScopeWords } from './payWords'
import { AddIndividualRate, RateDialog, Field, type AddRateProps } from './AddIndividualRate'
import type { ExistingRate } from './bulkPayRules'
import {
  RULE_CHOICES, SCOPES, emptyRuleForm, isPeriod, isScoped, newRule, ruleAmount, ruleFields, ruleFormOf, rulePatch,
  type RuleChoice, type RulePatch, type RuleFormState,
} from './payRuleModel'

/** The kinds in words, for the picker: what each is and how it counts. */
export function choiceWords(c: RuleChoice): { label: string; hint: string } {
  switch (c) {
    case 'step': return { label: t('payV2.kindStep'), hint: t('payV2.kindStepHint') }
    case 'hammas': return { label: t('earnings.perTooth'), hint: t('earnings.multipliedByTheNumberOfTeeth') }
    case 'too': return { label: t('earnings.perJobFixed'), hint: t('earnings.theSameAmountForEveryJob') }
    case 'protsent': return { label: t('earnings.ofJobPrice'), hint: t('earnings.aPercentageOfTheJobPrice') }
    case 'tund': return { label: t('earnings.hourlyRate'), hint: t('earnings.multipliedByHoursCanAlsoBe') }
    case 'kuu': return { label: t('earnings.monthlySalary'), hint: t('earnings.aFixedAmountForEachPay') }
  }
}

export interface AddPayRuleProps {
  profileId: string
  name: string
  steps: { key: string; label: string }[]
  /** The clinic's work types in use. */
  types: WorkType[]
  options: { id: string; nimi: string }[]
  stepRates: ExistingRate[]
  stepLabel: (key: string) => string
  /** Change this rule (a pay rule) or this step rate; absent: add. */
  edit?: { rule: WorkerRate } | { step: StepRateRow } | null
  saveStep: AddRateProps['save']
  saveRule: (r: { insert: ReturnType<typeof newRule> } | { id: string; base: WorkerRate; patch: RulePatch }) => Promise<void>
  onClose: () => void
  onDone: (message: string) => void
}

export function AddPayRule(p: AddPayRuleProps) {
  const editRule = p.edit && 'rule' in p.edit ? p.edit.rule : null
  const editStep = p.edit && 'step' in p.edit ? p.edit.step : null
  const [choice, setChoice] = useState<RuleChoice>(editRule ? editRule.kind : 'step')
  const [form, setForm] = useState<RuleFormState>(() => editRule ? ruleFormOf(editRule) : emptyRuleForm('hammas'))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const optionName = (id: string) => p.options.find(o => o.id === id)?.nimi ?? null

  const picker = (
    <KindPicker value={choice} disabled={!!p.edit}
      onChange={c => { setChoice(c); setError(null); if (c !== 'step') setForm(f => ({ ...f, kind: c })) }} />
  )
  const title = p.edit ? t('payV2.editRuleOf', { name: p.name }) : t('payV2.addRuleFor', { name: p.name })

  if (choice === 'step' || editStep) {
    return (
      <AddIndividualRate people={[{ id: p.profileId, name: p.name }]} steps={p.steps} types={p.types} rates={p.stepRates}
        save={p.saveStep} initialPerson={p.profileId} personFixed edit={editStep} stepLabel={p.stepLabel}
        lead={editStep ? undefined : picker} title={title} sub={t('payV2.ruleSub')} onClose={p.onClose} onDone={p.onDone} />
    )
  }

  async function submit() {
    setError(null)
    const amount = ruleAmount(form)
    if (amount === null) { setError(t('workers.enterAnAmount')); return }
    const fields = ruleFields(form, amount, optionName)
    setBusy(true)
    try {
      if (editRule) {
        const patch = rulePatch(editRule, fields)
        if (Object.keys(patch).length > 0) await p.saveRule({ id: editRule.id, base: editRule, patch })
        p.onDone(t('payV2.ruleSaved'))
      } else {
        await p.saveRule({ insert: newRule(p.profileId, fields) })
        p.onDone(t('payV2.ruleAdded'))
      }
    } catch (e) { setBusy(false); setError(describeError(e)); return }
    setBusy(false)
    p.onClose()
  }

  return (
    <RateDialog title={title} sub={t('payV2.ruleSub')} busy={busy} onClose={p.onClose}
      footer={<>
        <button type="button" onClick={p.onClose} disabled={busy} className="btn-ghost min-h-[44px] rounded-full border border-ink-faint/30 px-6">
          {t('payRules.cancel')}
        </button>
        <button type="button" onClick={() => void submit()} disabled={busy} data-add-submit
          className="btn-primary min-h-[44px] rounded-full px-6 font-bold disabled:opacity-50">
          {editRule ? t('payRates.save') : t('payV2.addRule')}
        </button>
      </>}>
      {picker}
      <RuleFieldsView form={form} onChange={setForm} types={p.types} options={p.options} />
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
    </RateDialog>
  )
}

function KindPicker({ value, disabled, onChange }: { value: RuleChoice; disabled: boolean; onChange: (c: RuleChoice) => void }) {
  return (
    <Field label={t('payV2.kindOfPay')} htmlFor="pay-rule-kind">
      <select id="pay-rule-kind" value={value} disabled={disabled} onChange={e => onChange(e.target.value as RuleChoice)}
        className="input h-[46px]" data-rule-kind>
        {RULE_CHOICES.map(c => <option key={c} value={c}>{choiceWords(c).label}</option>)}
      </select>
      <span className="text-[13px] text-ink-muted" data-rule-kind-hint>{choiceWords(value).hint}</span>
    </Field>
  )
}

/** The fields of a pay rule of one kind: stateless, so the tests can render each kind. */
export function RuleFieldsView({ form: f, onChange, types, options }: {
  form: RuleFormState
  onChange: (f: RuleFormState) => void
  types: WorkType[]
  options: { id: string; nimi: string }[]
}) {
  const set = (patch: Partial<RuleFormState>) => onChange({ ...f, ...patch })
  const scoped = isScoped(f.kind)
  const period = isPeriod(f.kind)
  const [more, setMore] = useState(f.additive || f.payRevisions || !!f.optionKey)
  const suffix = f.kind === 'protsent' ? '%' : '€'
  const inUse = types.filter(x => !x.arhiivis)

  return (
    <>
      <Field label={t('payV2.rate')} htmlFor="pay-rule-amount">
        <span className="relative block sm:w-1/2">
          <input id="pay-rule-amount" type="number" min="0" step="0.01" inputMode="decimal" value={f.amount} placeholder="0.00"
            autoFocus onChange={e => set({ amount: e.target.value })} className="input h-[46px] pr-10 tabular-nums" data-rule-amount />
          <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-ink-muted">{suffix}</span>
        </span>
      </Field>

      {scoped && (
        <>
          <Field label={t('payRules.paysFor')} htmlFor="pay-rule-scope">
            <select id="pay-rule-scope" value={f.scope} onChange={e => set({ scope: e.target.value as RateScope })} className="input h-[46px]" data-rule-scope>
              {SCOPES.map(sc => <option key={sc} value={sc}>{ruleScopeWords(sc)}</option>)}
            </select>
            {f.scope === 'mudel' && <span className="text-[13px] text-ink-muted">{t('payRules.modelHelp')}</span>}
          </Field>

          <fieldset className="flex flex-col gap-2" data-rule-types>
            <legend className="mb-1.5 text-sm font-semibold text-ink">{t('payV2.appliesTo')}</legend>
            <div className="flex flex-wrap gap-1.5">
              <Chip on={f.types.length === 0} onClick={() => set({ types: [] })}>{t('payBulk.allWorkTypes')}</Chip>
              {inUse.map(type => {
                const picked = f.types.includes(type.nimi)
                return (
                  <Chip key={type.nimi} on={picked}
                    onClick={() => set({ types: picked ? f.types.filter(n => n !== type.nimi) : [...f.types, type.nimi] })}>
                    <span className="h-2 w-2 rounded-full" style={{ backgroundColor: type.hex }} aria-hidden="true" />
                    {type.nimi}
                  </Chip>
                )
              })}
            </div>
          </fieldset>

          <div>
            <button type="button" aria-expanded={more} onClick={() => setMore(m => !m)}
              className="flex min-h-[36px] items-center gap-1 text-sm font-semibold text-ink">
              {more ? <ChevronDown size={14} aria-hidden="true" /> : <ChevronRight size={14} aria-hidden="true" />} {t('payRules.moreOptions')}
            </button>
            {more && (
              <div className="rows mt-1" data-rule-more>
                <Check on={f.additive} onChange={v => set({ additive: v })} title={t('payRules.onTopTitle')} help={t('payRules.onTopHelp')} />
                {f.additive && (
                  <label className="flex flex-wrap items-center gap-2.5 py-2.5 text-sm text-ink">
                    {t('payRules.nameOnPayslip')}
                    <input value={f.label} onChange={e => set({ label: e.target.value })} placeholder={t('workers.eGGumDesign')} className="input h-[38px] w-56" />
                  </label>
                )}
                {!f.additive && f.scope !== 'muudatus' && (
                  <Check on={f.payRevisions} onChange={v => set({ payRevisions: v })} title={t('payRules.remakesTitle')} help={t('payRules.remakesHelp')} />
                )}
                {options.length > 0 && (
                  <label className="flex flex-wrap items-center gap-2.5 py-2.5 text-sm text-ink">
                    <b>{t('payRules.onlyWhen')}</b>
                    <select value={f.optionKey} onChange={e => set({ optionKey: e.target.value })} className="input h-[38px] w-auto py-0">
                      <option value="">{t('payRules.anyOption')}</option>
                      {options.map(o => <option key={o.id} value={o.id}>{o.nimi}</option>)}
                    </select>
                    <span className="text-ink-muted">{t('payRules.onlyWhenHelp')}</span>
                  </label>
                )}
              </div>
            )}
          </div>
          {f.additive && f.types.length === 0 && !f.optionKey && (
            <p className="text-sm text-orange-800">{t('workers.pickWorkTypesAsItStands')}</p>
          )}
        </>
      )}

      {period && (
        <fieldset className="flex flex-col gap-3" data-rule-period>
          <legend className="mb-1.5 text-sm font-semibold text-ink">{t('payRules.workDays')}</legend>
          <div className="flex gap-1">
            {['1', '2', '3', '4', '5', '6', '7'].map(d => (
              <button key={d} type="button" aria-pressed={f.workDays.includes(d)}
                onClick={() => set({ workDays: f.workDays.includes(d) ? f.workDays.replace(d, '') : [...f.workDays, d].sort().join('') })}
                className={`h-9 w-9 rounded-lg text-xs font-bold ${f.workDays.includes(d) ? 'bg-accent text-white' : 'bg-bg-sidebar text-ink-muted'}`}>
                {['', ...weekdays('letter')][parseInt(d)]}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-4">
            {f.kind === 'tund' && (
              <label className="flex items-center gap-2 text-sm text-ink">
                <input type="checkbox" checked={f.autoHours} onChange={e => set({ autoHours: e.target.checked })} className="h-4 w-4 accent-accent" />
                {t('payRules.fillHours')}
              </label>
            )}
            <label className="flex items-center gap-2 text-sm text-ink">
              <input type="number" min="0" max="24" step="0.5" value={f.hoursPerDay} onChange={e => set({ hoursPerDay: e.target.value })}
                aria-label={t('workers.hoursPerDay')} className="input h-[38px] w-20 text-right" />
              {t('payRules.hoursADay')}
            </label>
          </div>
        </fieldset>
      )}

      {/* A rule is counted live, unlike a step rate (fixed when the step is done): it reaches all unpaid work. */}
      <p className="text-sm text-ink-muted" data-rule-unpaid>{t('payV2.ruleUnpaid')}</p>
    </>
  )
}

function Chip({ on, onClick, children }: { on: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" aria-pressed={on} onClick={onClick}
      className={`flex min-h-[32px] items-center gap-1.5 rounded-lg border px-2.5 text-sm ${
        on ? 'border-accent bg-accent-light font-semibold text-accent-dark' : 'border-ink-faint/30 text-ink-soft'}`}>
      {children}
    </button>
  )
}

function Check({ on, onChange, title, help }: { on: boolean; onChange: (v: boolean) => void; title: string; help: string }) {
  return (
    <label className="flex items-start gap-2.5 py-2.5 text-sm text-ink">
      <input type="checkbox" checked={on} onChange={e => onChange(e.target.checked)} className="mt-0.5 h-4 w-4 accent-accent" />
      <span><b>{title}</b><br /><span className="text-ink-muted">{help}</span></span>
    </label>
  )
}

