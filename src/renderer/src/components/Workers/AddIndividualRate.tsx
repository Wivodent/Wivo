/**
 * Payroll -> Pay rates -> "Add individual rate" (2.6.1,
 * docs/design/2026-look/payroll-v2/01-add-rate-reference.png).
 *
 * One person, a rate in € per tooth or per job, on all work types or chosen
 * ones, for all steps or chosen ones. Only what the step rates hold is on
 * offer (payRatesModel): no start date, because a rate has none; it pays the
 * steps done from now on, and a paid period never changes.
 *
 * The rules are planned by planAdd (bulkPayRules: duplicates skipped, a
 * single existing one changed) and saved one by one through `save`, the path
 * a single add takes; more than one is one batch in the audit log.
 *
 * Opened with `edit`, it changes one rate: its amount and unit; who, which
 * step and which work type stay as they are.
 */
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { UserRound, X } from 'lucide-react'
import { t } from '@/lib/i18n'
import type { StepUnit } from '@shared/workflow/stepPay'
import type { WorkType } from '@shared/pricing/workTypes'
import { teethKindOf } from '@shared/wizard/workTypeRules'
import { Layer } from '../ui/Layer'
import { StepIcon } from '../icons/StepIcon'
import { describeError } from '../Patients/errors'
import { UNIT_WORDS } from './payWords'
import { planAdd, addInTurn, payBatch, type ExistingRate, type NewOwnRule } from './bulkPayRules'
import { countParts, planLine } from './BulkOwnRateForm'
import { FORM_UNITS, resolvePick, typesForUnit, type IndividualPick } from './payRatesModel'

type Save = (r: NewOwnRule & { id?: string }, batch?: string) => Promise<void>

export interface AddRateProps {
  people: { id: string; name: string }[]
  steps: { key: string; label: string }[]
  /** The clinic's work types (archived ones are left out here). */
  types: WorkType[]
  /** Every step rate, the table's and everyone's own: for duplicates. */
  rates: ExistingRate[]
  save: Save
  /** Who the form starts on (the person picked on the left). */
  initialPerson?: string | null
  /** Change this one rate instead of adding. */
  edit?: ExistingRate | null
  stepLabel: (key: string) => string
  /** On a person's own rules: the person is fixed, not asked. */
  personFixed?: boolean
  /** Above the fields: Add rule's choice of kind. */
  lead?: ReactNode
  /** In place of "Add individual rate" and its line. */
  title?: string
  sub?: string
  onClose: () => void
  /** Saved: what to say on the page ("Added 3 rules."). */
  onDone: (message: string) => void
}

export function AddIndividualRate(props: AddRateProps) {
  const { edit } = props
  const [profileId, setProfileId] = useState(edit?.profileId ?? props.initialPerson ?? props.people[0]?.id ?? '')
  const [amount, setAmount] = useState(edit ? String(edit.amount) : '')
  const [unit, setUnit] = useState<StepUnit>(edit?.unit === 'job' ? 'job' : 'tooth')
  const [workTypes, setWorkTypes] = useState<'all' | string[]>('all')
  const [steps, setSteps] = useState<'all' | string[]>('all')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const value = parseFloat(amount.replace(',', '.'))
  const pick: IndividualPick = { profileId, steps, workTypes, unit }
  const resolved = resolvePick(pick, props.steps, props.types)
  const plan = useMemo(
    () => planAdd({ ...resolved, unit, amount: Number.isFinite(value) ? value : 0 }, props.rates),
    // resolved is rebuilt each render from these:
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [profileId, JSON.stringify(steps), JSON.stringify(workTypes), unit, value, props.rates],
  )

  async function submit() {
    setError(null)
    if (!Number.isFinite(value) || value < 0) { setError(t('workers.enterAnAmount')); return }
    if (edit) {
      setBusy(true)
      try {
        await props.save({ id: edit.id, profileId: edit.profileId as string, stageKey: edit.stageKey, workType: edit.workType, unit, amount: value })
      } catch (e) { setBusy(false); setError(describeError(e)); return }
      setBusy(false)
      props.onDone(t('payBulk.changed'))
      props.onClose()
      return
    }
    if (!profileId || resolved.steps.length === 0 || (resolved.workTypes !== null && resolved.workTypes.length === 0)) {
      setError(t('payV2.pickSome')); return
    }
    const rules: (NewOwnRule & { id?: string })[] = plan.change ? [plan.change] : plan.add
    if (rules.length === 0) { setError(planLine(0, plan.counts.total, plan.skipped, '')); return }
    const batch = rules.length > 1 ? payBatch('bulk') : undefined
    setBusy(true)
    const res = await addInTurn(rules, r => props.save({ ...r, unit, amount: value }, batch))
    setBusy(false)
    if (res.error) {
      setError(`${t('payBulk.stopped', { n: res.added, total: rules.length })} ${describeError(res.error)}`)
      return
    }
    props.onDone(plan.change ? t('payBulk.changed') : t('payBulk.added', { n: res.added, skipped: plan.skipped }))
    props.onClose()
  }

  const line = edit ? '' : plan.change ? t('payBulk.changesOne') : planLine(plan.add.length, plan.counts.total, plan.skipped, countParts(plan.counts))
  return (
    <AddIndividualRateView {...props} profileId={profileId} onPerson={setProfileId} amount={amount} onAmount={setAmount}
      unit={unit} onUnit={setUnit} typePick={workTypes} onTypePick={setWorkTypes} stepPick={steps} onStepPick={setSteps}
      line={line} error={error} busy={busy} onSubmit={() => void submit()} />
  )
}

/** The form as drawn: stateless, so the tests can render each state. */
export function AddIndividualRateView(p: AddRateProps & {
  profileId: string; onPerson: (id: string) => void
  amount: string; onAmount: (v: string) => void
  unit: StepUnit; onUnit: (u: StepUnit) => void
  typePick: 'all' | string[]; onTypePick: (v: 'all' | string[]) => void
  stepPick: 'all' | string[]; onStepPick: (v: 'all' | string[]) => void
  line: string; error: string | null; busy: boolean; onSubmit: () => void
}) {
  const units = UNIT_WORDS()
  const edit = p.edit ?? null
  // Per tooth on a work type with no teeth would pay nothing: not offered.
  const editType = edit?.workType ? p.types.find(x => x.nimi === edit.workType) : undefined
  const unitChoices = editType && teethKindOf(editType) === 'none' ? FORM_UNITS.filter(u => u !== 'tooth') : FORM_UNITS
  const offered = typesForUnit(p.types, p.unit)
  const noTeeth = p.types.filter(x => !x.arhiivis).length - offered.length
  const pickedTypes = p.typePick === 'all' ? [] : p.typePick.filter(n => offered.includes(n))
  const pickedSteps = p.stepPick === 'all' ? [] : p.stepPick
  const title = p.title ?? (edit ? t('payV2.changeRate') : t('payV2.addRate'))

  return (
    <RateDialog title={title} sub={p.sub ?? t('payV2.addSub')} busy={p.busy} onClose={p.onClose}
      footer={<>
        <button type="button" onClick={p.onClose} disabled={p.busy} className="btn-ghost min-h-[44px] rounded-full border border-ink-faint/30 px-6">
          {t('payRules.cancel')}
        </button>
        <button type="button" onClick={p.onSubmit} disabled={p.busy} data-add-submit
          className="btn-primary min-h-[44px] rounded-full px-6 font-bold disabled:opacity-50">
          {edit ? t('payRates.save') : t('payV2.addRateButton')}
        </button>
      </>}>
      {p.lead}
      {/* On a person's own rules the person is known: not asked again. */}
      {!p.personFixed && (
        <Field label={t('payV2.person')} htmlFor="pay-add-person">
          <select id="pay-add-person" value={p.profileId} disabled={!!edit} data-add-person
            onChange={e => p.onPerson(e.target.value)} className="input h-[46px]">
            {p.people.map(x => <option key={x.id} value={x.id}>{x.name}</option>)}
          </select>
        </Field>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field label={t('payV2.rate')} htmlFor="pay-add-amount">
          <span className="relative block">
            <input id="pay-add-amount" type="number" min="0" step="0.01" inputMode="decimal" value={p.amount} placeholder="0.00"
              autoFocus onChange={e => p.onAmount(e.target.value)} className="input h-[46px] pr-10 tabular-nums" data-add-amount />
            <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-ink-muted">€</span>
          </span>
        </Field>
        <Field label={t('payV2.unit')} htmlFor="pay-add-unit">
          <select id="pay-add-unit" value={p.unit} onChange={e => p.onUnit(e.target.value as StepUnit)} className="input h-[46px]" data-add-unit>
            {unitChoices.map(u => <option key={u} value={u}>{units[u]}</option>)}
          </select>
        </Field>
      </div>

      {edit ? (
        <p className="text-sm text-ink" data-add-fixed>
          {p.stepLabel(edit.stageKey)} · {edit.workType ?? t('payRules.allWork')}
        </p>
      ) : (
        <>
          <Choice legend={t('payV2.appliesTo')} data="types"
            all={p.typePick === 'all'} allLabel={t('payBulk.allWorkTypes')} someLabel={t('payV2.selectedTypes')}
            onAll={() => p.onTypePick('all')} onSome={() => p.onTypePick(pickedTypes)}>
            <Checks items={offered.map(n => ({ id: n, label: n }))} picked={pickedTypes} onChange={p.onTypePick} />
            {p.unit === 'tooth' && noTeeth > 0 && (
              <p className="text-xs text-ink-muted" data-add-noteeth>{t('payV2.noTeethTypes', { n: noTeeth })}</p>
            )}
          </Choice>
          <Choice legend={t('payV2.productionSteps')} data="steps"
            all={p.stepPick === 'all'} allLabel={t('payV2.allSteps')} someLabel={t('payV2.selectedSteps')}
            onAll={() => p.onStepPick('all')} onSome={() => p.onStepPick(pickedSteps)}>
            <Checks items={p.steps.map(s => ({ id: s.key, label: s.label, icon: <StepIcon stageKey={s.key} size={15} colored /> }))}
              picked={pickedSteps} onChange={p.onStepPick} />
          </Choice>
        </>
      )}

      <p className="text-sm text-ink-muted" data-add-from-now>{t('payV2.fromNow')}</p>
      {p.line && <p className="text-sm text-ink" aria-live="polite" data-add-line>{p.line}</p>}
      {p.error && <p role="alert" className="text-sm text-red-700">{p.error}</p>}
    </RateDialog>
  )
}

/**
 * The frame of the pay dialogs (Add individual rate, Add rule): a card over
 * the page with its icon, title and one line under it, the fields, and the
 * buttons at the foot. Esc or a click outside closes it, unless it is saving.
 */
export function RateDialog({ title, sub, busy, onClose, footer, children }: {
  title: string; sub: string; busy: boolean; onClose: () => void; footer: ReactNode; children: ReactNode
}) {
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape' && !busy) { e.preventDefault(); onClose() } }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [onClose, busy])
  return (
    <Layer>
      <div className="fixed inset-0 z-modal flex items-center justify-center bg-black/40 p-4" onClick={() => { if (!busy) onClose() }}>
        <div role="dialog" aria-modal="true" aria-labelledby="pay-add-title" data-add-rate
          className="flex max-h-[calc(100vh-2rem)] w-full max-w-xl flex-col overflow-y-auto rounded-2xl bg-bg-card p-7 shadow-panel"
          onClick={e => e.stopPropagation()}>
          <div className="flex items-start gap-4">
            <span className="flex h-14 w-14 flex-shrink-0 items-center justify-center rounded-2xl bg-accent-light text-accent" aria-hidden="true">
              <UserRound size={26} />
            </span>
            <div className="min-w-0 flex-1">
              <h2 id="pay-add-title" className="type-card text-ink">{title}</h2>
              <p className="mt-1 text-sm text-ink-muted">{sub}</p>
            </div>
            <button type="button" onClick={onClose} aria-label={t('payRules.cancel')}
              className="rounded-full p-2 text-ink-muted hover:bg-bg-sidebar hover:text-ink">
              <X size={16} aria-hidden="true" />
            </button>
          </div>
          <div className="mt-6 flex flex-col gap-5">{children}</div>
          <div className="mt-7 flex justify-end gap-3">{footer}</div>
        </div>
      </div>
    </Layer>
  )
}

export function Field({ label, htmlFor, children }: { label: string; htmlFor: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={htmlFor} className="text-sm font-semibold text-ink">{label}</label>
      {children}
    </div>
  )
}

/** "All work types | Selected work types", and the list under "Selected". */
export function Choice({ legend, data, all, allLabel, someLabel, onAll, onSome, children }: {
  legend: string; data: string; all: boolean; allLabel: string; someLabel: string
  onAll: () => void; onSome: () => void; children: ReactNode
}) {
  return (
    <fieldset className="flex flex-col gap-2" data-add-choice={data}>
      <legend className="mb-1.5 text-sm font-semibold text-ink">{legend}</legend>
      <div className="segmented self-start">
        <button type="button" aria-pressed={all} onClick={onAll}>{allLabel}</button>
        <button type="button" aria-pressed={!all} onClick={onSome}>{someLabel}</button>
      </div>
      {!all && children}
    </fieldset>
  )
}

export function Checks({ items, picked, onChange }: {
  items: { id: string; label: string; icon?: ReactNode }[]
  picked: string[]
  onChange: (next: string[]) => void
}) {
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-1.5 pt-1">
      {items.map(i => (
        <label key={i.id} className="flex min-h-[32px] items-center gap-2 text-[15px] text-ink">
          <input type="checkbox" checked={picked.includes(i.id)} className="h-4 w-4 accent-accent"
            onChange={e => onChange(e.target.checked ? [...picked, i.id] : picked.filter(x => x !== i.id))} />
          {i.icon}{i.label}
        </label>
      ))}
    </div>
  )
}

