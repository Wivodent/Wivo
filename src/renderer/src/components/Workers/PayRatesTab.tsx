/**
 * Payroll → Pay rates (2.6.1, docs/design/2026-look/payroll-v2/00-payrates-reference.png).
 *
 * The same data, rules and actions as before (2.3.2, docs/WORK-STEPS-PLAN.md
 * §3.1), in cards:
 *   - on the left, who you are looking at: the clinic's table, or one person;
 *   - "Needs review" (amber), only when there is something: double pay
 *     (item T) and rules several people share that could be one clinic rate
 *     (item Q);
 *   - "Clinic pay rates": work types × steps, the steps as columns in the
 *     clinic's order, Default first, then the work types with a rate; the
 *     others wait in a collapsed group. Click a cell to set or clear it;
 *     "Pay again on redo" per step;
 *   - "Individual rates", by person, added and changed in AddIndividualRate;
 *   - one person chosen on the left (2.6.0): every rule of theirs on one page,
 *     step rates and every other kind (per tooth, per job, %, per hour, a
 *     month), each with Edit and Remove, and "Add rule" for any kind
 *     (AddPayRule). This is the one place pay is set: Earnings only shows it;
 *   - "How pay is counted", in three steps, until the person says "Got it".
 * What is shown where is worked out in payRatesModel (pure, tested).
 */
import { useMemo, useState, type ReactNode } from 'react'
import { StepIcon } from '../icons/StepIcon'
import {
  AlertTriangle, ArrowRight, Check, ChevronDown, ChevronRight, Eye, EyeOff, Info, Lock, Plus, UserRound, Users, X,
} from 'lucide-react'
import { t } from '@/lib/i18n'
import { usePipeline } from '../../context/PipelineContext'
import { useWorkTypes, useSettings } from '../../stores/useSettings'
import { useAuth } from '../../context/AuthContext'
import {
  useStepRates, useSaveStepRate, useDeleteStepRate, useStepPaySettings, useSetPayOnRedo, type StepRateRow,
} from '../../hooks/useStepPay'
import { useSaveWorkerRate, useDeleteWorkerRate } from '../../hooks/useWorkerPay'
import { doublePayWarnings, sharedRuleGroups, unitOfRuleKind, type DoublePay, type StepUnit } from '@shared/workflow/stepPay'
import type { WorkerRate } from '../../lib/earnings'
import { describeError } from '../Patients/errors'
import { confirmDialog } from '../../lib/confirm'
import { usePayHowSeen, setPayHowSeen } from '../../stores/useUiPrefs'
import { Avatar } from '../ui/Avatar'
import { InfoButton } from '../ui/InfoButton'
import { stepRateWords, UNIT_WORDS, ruleScopeWords, ruleAmountWords, ruleTypesWords } from './payWords'
import { CopyRules } from './BulkOwnRateForm'
import type { NewOwnRule } from './bulkPayRules'
import { AddIndividualRate } from './AddIndividualRate'
import { AddPayRule } from './AddPayRule'
import { isScoped } from './payRuleModel'
import { RuleSentence, RuleTag, DoublePayNote, byKind } from './PaySummary'
import { FORM_UNITS, ratesByPerson, stepColumns, tableRows } from './payRatesModel'
import { useStageKinds } from '../../hooks/useStageKinds'
import { usePayPeople } from '../../hooks/usePayPeople'
import type { Profile } from '../../lib/supabase'

const today = (): string => new Date().toISOString().slice(0, 10)

export function PayRatesTab({ workers, rates, canEdit, focus, onFocus }: {
  /** The clinic's current members: removed people are not here. */
  workers: Profile[]
  rates: WorkerRate[]
  canEdit: boolean
  /** Whom the page shows: the clinic's table (null) or one person. Earnings' "Edit pay rates →" sets it. */
  focus: string | null
  onFocus: (profileId: string | null) => void
}) {
  const { stages } = usePipeline()
  const wt = useWorkTypes()
  const { data: stepRates = [] } = useStepRates()
  const { data: redo = new Set<string>() } = useStepPaySettings()
  const setRedo = useSetPayOnRedo()
  const save = useSaveStepRate()
  const remove = useDeleteStepRate()
  const saveRule = useSaveWorkerRate()
  const removeRule = useDeleteWorkerRate()
  const { settings } = useSettings()
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState<string | null>(null)
  /** The clinic's add form: open to add (edit null), or to change one rate. */
  const [form, setForm] = useState<{ edit: StepRateRow | null } | null>(null)
  /** One person's "Add rule", or Edit of one of their rules or step rates. */
  const [ruleForm, setRuleForm] = useState<{ edit: { rule: WorkerRate } | { step: StepRateRow } | null } | null>(null)
  // A person no longer in the clinic (removed meanwhile): back to the clinic's table.
  const person = focus && workers.some(w => w.id === focus) ? focus : null
  const setFocus = (id: string | null) => { setDone(null); setError(null); onFocus(id) }

  const steps = stepColumns(stages)
  const payName = usePayPeople()
  const stageKind = useStageKinds()
  const memberIds = useMemo(() => new Set(workers.map(w => w.id)), [workers])
  const nameOf = (id: string) => { const w = workers.find(x => x.id === id); return w ? payName(w) : t('workers.unknown') }
  const stageLabel = (k: string) => stages.find(s => s.key === k)?.label ?? k
  const people = workers.map(w => ({ id: w.id, name: payName(w) }))

  const clinic = stepRates.filter(r => r.profileId === null)
  const own = stepRates.filter(r => r.profileId !== null && memberIds.has(r.profileId) && (!person || r.profileId === person))
  const doublePay = useMemo(
    () => doublePayWarnings(rates, stepRates, workers.map(w => w.id), stages.map(s => s.key), today(), stageKind),
    [rates, stepRates, workers, stages, stageKind],
  )
  // Only the people in the clinic now: a removed member's old rules suggest nothing.
  const shared = useMemo(() => sharedRuleGroups(rates.filter(r => memberIds.has(r.profile_id)), today()), [rates, memberIds])
  const shownDouble = person ? doublePay.filter(d => d.profileId === person) : doublePay

  const cell = (stageKey: string, workType: string | null) =>
    clinic.find(r => r.stageKey === stageKey && (r.workType ?? null) === workType)

  async function saveCell(stageKey: string, workType: string | null, v: { unit: StepUnit; amount: number } | null) {
    setError(null)
    const existing = cell(stageKey, workType)
    try {
      if (!v) { if (existing) await remove.mutateAsync(existing.id); return }
      await save.mutateAsync({ id: existing?.id, stageKey, workType, profileId: null, ...v })
    } catch (e) { setError(describeError(e)) }
  }

  /** One own rate, through the single add's path: written over the same cell if it exists. `batch`: one of a bulk add or copy. */
  const saveOwn = async (r: NewOwnRule & { id?: string }, batch?: string) => {
    await save.mutateAsync({ id: r.id, stageKey: r.stageKey, workType: r.workType, profileId: r.profileId, unit: r.unit, amount: r.amount, batch })
  }

  async function removeOwn(r: StepRateRow) {
    const rule = t('payRates.exception', {
      name: nameOf(r.profileId as string), rate: stepRateWords(r.amount, r.unit), step: stageLabel(r.stageKey),
      types: r.workType ?? t('payRules.allWork'),
    })
    const yes = await confirmDialog({
      title: t('payV2.removeTitle'), message: `${rule} ${t('payV2.removeMessage')}`,
      confirmLabel: t('payRules.remove'), danger: true,
    })
    if (!yes) return
    setError(null)
    remove.mutate(r.id, { onError: (e: unknown) => setError(describeError(e)) })
  }

  const optionName = (id: string) => settings.tooValikud.find(o => o.id === id)?.nimi ?? id
  const personRules = person ? rates.filter(r => r.profile_id === person).sort(byKind) : []

  async function removePersonRule(r: WorkerRate) {
    const words = `${ruleAmountWords(r)}${isScoped(r.kind) ? ` ${ruleScopeWords(r.applies_to)} ${ruleTypesWords(r)}` : ''}`
    const yes = await confirmDialog({
      title: t('payV2.removeRuleTitle'), message: `${nameOf(r.profile_id)}: ${words}. ${t('payV2.removeRuleMessage')}`,
      confirmLabel: t('payRules.remove'), danger: true,
    })
    if (!yes) return
    setError(null)
    removeRule.mutate(r.id, { onError: (e: unknown) => setError(describeError(e)) })
  }

  /** "Review rule →": that person, with the rule open to change. */
  function review(d: DoublePay) {
    setFocus(d.profileId)
    const r = rates.find(x => x.id === d.ruleId)
    if (r && canEdit) setRuleForm({ edit: { rule: r } })
  }

  const ruleCount = (id: string) => rates.filter(r => r.profile_id === id).length + stepRates.filter(r => r.profileId === id).length
  const reviewShared = person ? [] : shared

  return (
    <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[280px_minmax(0,1fr)]">
      <aside aria-label={t('payRates.people')} className="card flex flex-col gap-1 p-4 lg:sticky lg:top-4">
        <span className="px-3 pb-2 pt-1 text-xs font-bold uppercase tracking-wider text-ink-muted">{t('payRates.people')}</span>
        <PersonItem active={person === null} onClick={() => setFocus(null)}
          title={t('payRates.clinicRates')} sub={t('payRates.everyone')}
          lead={<span className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-full bg-accent-light text-accent"><Users size={18} aria-hidden="true" /></span>} />
        {workers.map(w => {
          const n = ruleCount(w.id)
          const warn = doublePay.some(d => d.profileId === w.id)
          return (
            <PersonItem key={w.id} active={person === w.id} onClick={() => setFocus(w.id)}
              title={payName(w)} sub={n === 0 ? t('payRates.noOwnRules') : t('payRates.ownRules', { n })}
              warn={warn} lead={<Avatar name={payName(w)} size="md" title="" />} />
          )
        })}
      </aside>

      <div className="flex min-w-0 flex-col gap-5">
        {error && <p role="alert" className="card px-5 py-3 text-sm text-red-700">{error}</p>}
        {done && <p role="status" className="card px-5 py-3 text-sm text-emerald-800">{done}</p>}

        {(shownDouble.length > 0 || reviewShared.length > 0) && (
          <NeedsReview>
            {shownDouble.map(d => (
              <ConflictRow key={d.ruleId} d={d} rule={rates.find(x => x.id === d.ruleId)} name={nameOf(d.profileId)}
                stageLabel={stageLabel} onReview={() => review(d)} />
            ))}
            {reviewShared.map(g => (
              <SharedRuleRow key={g.key} group={g} names={g.profileIds.map(nameOf)} steps={steps} canEdit={canEdit}
                onMove={async stageKey => {
                  for (const type of g.workTypes.length > 0 ? g.workTypes : [null]) {
                    await saveCell(stageKey, type, { unit: unitOfRuleKind(g.kind), amount: g.amount })
                  }
                }} />
            ))}
          </NeedsReview>
        )}

        {!person && (
          <ClinicTable steps={steps} clinic={clinic} cell={cell} canEdit={canEdit} redo={redo}
            onRedo={(stageKey, on) => setRedo.mutate({ stageKey, on })} onSave={saveCell} />
        )}

        <HowAndIndividual>
          {person ? (
            <PersonRules name={nameOf(person)} canEdit={canEdit} onAdd={() => { setDone(null); setRuleForm({ edit: null }) }}
              onClinic={() => setFocus(null)} empty={own.length === 0 && personRules.length === 0}>
              {own.length > 0 && (
                <IndividualRates key={person} own={own} focus={person} canEdit={canEdit} nameOf={nameOf} stageLabel={stageLabel}
                  stageOrder={stages.map(s => s.key)} table={r => cell(r.stageKey, r.workType) ?? cell(r.stageKey, null)}
                  onEdit={r => { setDone(null); setRuleForm({ edit: { step: r } }) }} onRemove={r => void removeOwn(r)}
                  copy={canEdit ? (ticked => (
                    <CopyRules key={person} source={own} rates={stepRates} save={saveOwn}
                      ticked={ticked.filter(id => own.some(r => r.id === id))}
                      people={people.filter(p => p.id !== person)} />
                  )) : null} />
              )}
              {personRules.length > 0 && (
                <div className={`divide-y divide-ink-faint/15 ${own.length > 0 ? 'mt-1 border-t border-ink-faint/15' : 'mt-2'}`} data-person-rules>
                  {personRules.map(r => (
                    <div key={r.id} className="py-3" data-person-rule={r.id}>
                      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
                        <span className="min-w-0 text-[15px] text-ink"><RuleSentence rule={r} optionName={optionName} /></span>
                        <span className="flex items-center gap-4">
                          <RuleTag tone="rule" />
                          {canEdit && (
                            <>
                              <button type="button" onClick={() => { setDone(null); setRuleForm({ edit: { rule: r } }) }}
                                className="min-h-[32px] text-sm font-bold text-accent-dark hover:underline"
                                aria-label={`${t('payV2.edit')}: ${ruleAmountWords(r)}`}>{t('payV2.edit')}</button>
                              <button type="button" onClick={() => void removePersonRule(r)}
                                className="min-h-[32px] text-sm font-bold text-red-700 hover:underline"
                                aria-label={`${t('payRules.remove')}: ${ruleAmountWords(r)}`}>{t('payRules.remove')}</button>
                            </>
                          )}
                        </span>
                      </div>
                      <DoublePayNote warning={doublePay.find(w => w.ruleId === r.id)} stageLabel={stageLabel} />
                    </div>
                  ))}
                </div>
              )}
            </PersonRules>
          ) : (
            <section className="card flex min-w-0 flex-col p-6" aria-labelledby="pay-individual">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 id="pay-individual" className="type-card text-ink">{t('payV2.individualRates')}</h2>
                {canEdit && steps.length > 0 && people.length > 0 && (
                  <button type="button" onClick={() => { setDone(null); setForm({ edit: null }) }} data-add-individual
                    className="btn-primary inline-flex min-h-[40px] items-center gap-1.5 rounded-full px-4 text-sm font-bold">
                    <Plus size={16} aria-hidden="true" />{t('payV2.addRate')}
                  </button>
                )}
              </div>
              <IndividualRates key="all" own={own} focus={null} canEdit={canEdit} nameOf={nameOf} stageLabel={stageLabel}
                stageOrder={stages.map(s => s.key)} table={r => cell(r.stageKey, r.workType) ?? cell(r.stageKey, null)}
                onEdit={r => { setDone(null); setForm({ edit: r }) }} onRemove={r => void removeOwn(r)} copy={null} />
            </section>
          )}
        </HowAndIndividual>
      </div>

      {form && !person && (
        <AddIndividualRate people={people} steps={steps} types={wt.types.filter(x => !x.arhiivis)} rates={stepRates}
          save={saveOwn} initialPerson={null} edit={form.edit} stepLabel={stageLabel}
          onClose={() => setForm(null)} onDone={setDone} />
      )}
      {ruleForm && person && (
        <AddPayRule key={person} profileId={person} name={nameOf(person)} steps={steps} types={wt.types.filter(x => !x.arhiivis)}
          options={settings.tooValikud.filter(o => !o.arhiivis)} stepRates={stepRates} stepLabel={stageLabel}
          edit={ruleForm.edit} saveStep={saveOwn}
          saveRule={async r => { 'insert' in r ? await saveRule.mutateAsync(r.insert) : await saveRule.mutateAsync(r) }}
          onClose={() => setRuleForm(null)} onDone={setDone} />
      )}
    </div>
  )
}

/**
 * One person's pay, all of it: their step rates and their pay rules of every
 * kind, "Add rule", and a word that the clinic's rates pay them too.
 */
function PersonRules({ name, canEdit, empty, onAdd, onClinic, children }: {
  name: string; canEdit: boolean; empty: boolean; onAdd: () => void; onClinic: () => void; children: ReactNode
}) {
  return (
    <section className="card flex min-w-0 flex-col p-6" aria-labelledby="pay-individual" data-person-pay>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="pay-individual" className="type-card text-ink">{t('payV2.rulesOf', { name })}</h2>
        {canEdit && (
          <button type="button" onClick={onAdd} data-add-rule
            className="btn-primary inline-flex min-h-[40px] items-center gap-1.5 rounded-full px-4 text-sm font-bold">
            <Plus size={16} aria-hidden="true" />{t('payV2.addRule')}
          </button>
        )}
      </div>
      {empty ? <p className="mt-4 text-sm text-ink-muted" data-no-rules>{t('payV2.noneFor', { name })}</p> : children}
      <p className="mt-4 flex flex-wrap items-center gap-x-2 gap-y-1 border-t border-ink-faint/15 pt-4 text-sm text-ink-muted" data-clinic-also>
        <span>{t('payV2.clinicAlso', { name })}</span>
        <button type="button" onClick={onClinic} className="inline-flex min-h-[32px] items-center gap-1 font-bold text-accent-dark hover:underline">
          {t('payRates.clinicRates')}<ArrowRight size={15} aria-hidden="true" />
        </button>
      </p>
    </section>
  )
}

/** The amber card: one short row per thing to look at. Not drawn when there is nothing. */
export function NeedsReview({ children }: { children: ReactNode }) {
  return (
    <section className="card p-2" aria-labelledby="pay-review" data-needs-review>
      <div className="rounded-[calc(theme(borderRadius.panel)-4px)] border border-amber-500/40 bg-amber-500/10 px-5 py-4">
        <h2 id="pay-review" className="type-card flex items-center gap-2.5 text-ink">
          <AlertTriangle size={22} className="flex-shrink-0 text-amber-700" aria-hidden="true" />
          {t('payV2.needsReview')}
        </h2>
        <div className="mt-2 divide-y divide-amber-600/20">{children}</div>
      </div>
    </section>
  )
}

/** One double pay, in one sentence, and "Review rule →" right after it. */
export function ConflictRow({ d, rule: r, name, stageLabel, onReview }: {
  d: DoublePay; rule: WorkerRate | undefined; name: string; stageLabel: (k: string) => string; onReview: () => void
}) {
  return (
    <p className="flex items-start gap-3 py-2.5 text-[15px] text-ink" data-conflict={d.ruleId}>
      <AlertTriangle size={16} className="mt-1 flex-shrink-0 text-amber-700" aria-hidden="true" />
      <span className="min-w-0">
        {t('payRates.doublePay', {
          name,
          rule: r ? `${stepRateWords(Number(r.amount), r.kind === 'hammas' ? 'tooth' : 'job')} ${ruleScopeWords(r.applies_to)}` : '',
          types: d.workTypes[0] === '*' ? t('payRules.everyWorkType') : d.workTypes.join(', '),
          steps: d.stageKeys.map(stageLabel).join(', '),
        })}{' '}
        <button type="button" onClick={onReview}
          className="inline-flex items-center gap-1 whitespace-nowrap font-bold text-accent-dark hover:underline">
          {t('payV2.reviewRule')}<ArrowRight size={15} aria-hidden="true" />
        </button>
      </span>
    </p>
  )
}

function PersonItem({ active, onClick, title, sub, lead, warn }: {
  active: boolean; onClick: () => void; title: string; sub: string; lead: ReactNode; warn?: boolean
}) {
  return (
    <button type="button" onClick={onClick} aria-current={active ? 'true' : undefined}
      className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left ${active ? 'bg-accent-light' : 'hover:bg-bg-sidebar'}`}>
      {lead}
      <span className="min-w-0 flex-1">
        <span className={`block truncate text-[15px] ${active ? 'font-bold text-accent-dark' : 'font-semibold text-ink'}`}>{title}</span>
        <span className="block text-[13px] text-ink-muted">{sub}</span>
      </span>
      {warn && (
        <AlertTriangle size={18} className="flex-shrink-0 text-amber-600" role="img" aria-label={t('payV2.needsReview')} data-person-warn />
      )}
      <ChevronRight size={18} className={`flex-shrink-0 ${active ? 'text-accent-dark' : 'text-ink-faint'}`} aria-hidden="true" />
    </button>
  )
}

/**
 * The work type column stays put while the steps scroll under it: the card's
 * own colour so nothing shows through (.sticky-col; in Glass clear until the
 * table is scrolled sideways), and a line on its right edge.
 */
const STICKY = 'sticky left-0 z-10 sticky-col border-r border-ink-faint/15'
/** The line between rows, on each cell (separate borders). */
const LINE = 'border-t border-ink-faint/15'
const HEAD = 'px-3 py-3 text-xs font-bold uppercase tracking-wider text-ink-muted whitespace-nowrap'

function ClinicTable({ steps, clinic, cell, canEdit, redo, onRedo, onSave }: {
  steps: { key: string; label: string }[]
  clinic: StepRateRow[]
  cell: (stageKey: string, workType: string | null) => StepRateRow | undefined
  canEdit: boolean
  redo: Set<string>
  onRedo: (stageKey: string, on: boolean) => void
  onSave: (stageKey: string, workType: string | null, v: { unit: StepUnit; amount: number } | null) => Promise<void>
}) {
  const wt = useWorkTypes()
  const { updateWorkType } = useSettings()
  // Only the owner writes the clinic's settings (sql/019): only they hide or show for good.
  const auth = useAuth()
  const canHide = canEdit && auth.role === 'owner'
  const rows = tableRows(wt.types, clinic)
  const [open, setOpen] = useState(false)
  const [showHidden, setShowHidden] = useState(false)
  const waiting = rows.unpaid.length + rows.hidden.length

  const row = (type: string | null, opts: { hidden?: boolean } = {}) => {
    const name = type ?? t('payRates.default')
    return (
      <tr key={type ?? '\u0000default'} data-pay-row={type ?? 'default'}>
        <th scope="row" className={`${STICKY} ${LINE} px-3 py-1.5 text-left font-bold whitespace-nowrap ${opts.hidden ? 'text-ink-faint' : 'text-ink'}`}>
          <span className="inline-flex items-center gap-1.5">
            {name}
            {type !== null && canHide && (opts.hidden !== undefined) && (
              <button type="button" onClick={() => updateWorkType(type, { hiddenInPayRates: opts.hidden ? undefined : true })}
                title={opts.hidden ? t('payTable.alwaysShow', { type }) : t('payTable.hide', { type })}
                aria-label={opts.hidden ? t('payTable.alwaysShow', { type }) : t('payTable.hide', { type })}
                className="rounded p-1 text-ink-faint hover:bg-bg-sidebar hover:text-ink">
                {opts.hidden ? <Eye size={13} /> : <EyeOff size={13} />}
              </button>
            )}
          </span>
        </th>
        {steps.map(s => (
          <td key={s.key} className={`${LINE} px-1 py-1`}>
            <RateCell rate={cell(s.key, type)} fallback={type === null ? null : cell(s.key, null)} canEdit={canEdit}
              label={t('payRates.cellLabel', { step: s.label, type: name })}
              onSave={v => onSave(s.key, type, v)} />
          </td>
        ))}
      </tr>
    )
  }

  return (
    <section className="card p-6" aria-labelledby="pay-clinic">
      <h2 id="pay-clinic" className="type-card text-ink">{t('payRates.clinicRates')}</h2>
      <p className="mt-0.5 text-sm text-ink-muted">{t('payV2.clinicRatesSub')}</p>
      {steps.length === 0 ? (
        <p className="mt-3 text-sm text-ink-muted">{t('payRates.noSteps')}</p>
      ) : (
        <div className="mt-4 overflow-x-auto rounded-xl border border-ink-faint/20 scroll-quiet" data-pay-scroller
          // Scrolled sideways: the sticky work type column covers what passes under it (Glass, index.css .sticky-col).
          onScroll={e => { const el = e.currentTarget; if (el.scrollLeft > 0) el.dataset.scrolled = ''; else delete el.dataset.scrolled }}>
          {/* Separate borders: a collapsed border belongs to no cell and would
              scroll away from the sticky column. */}
          <table className="w-full border-separate border-spacing-0 text-sm">
            <thead>
              <tr className="text-left">
                <th scope="col" className={`${STICKY} ${HEAD}`}>{t('payV2.workType')}</th>
                {steps.map(s => (
                  <th key={s.key} scope="col" className={HEAD} data-pay-step={s.key}>
                    <span className="inline-flex items-center gap-1.5 normal-case tracking-normal text-sm text-ink">
                      <StepIcon stageKey={s.key} size={16} colored />{s.label}
                    </span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {row(null)}
              {rows.paid.map(n => row(n))}
              {waiting > 0 && (
                <tr>
                  <th scope="row" colSpan={steps.length + 1} className={`${LINE} p-0 text-left`}>
                    {/* Sticky so the toggle stays in view when the table scrolls sideways. */}
                    <button type="button" aria-expanded={open} onClick={() => setOpen(v => !v)} data-pay-group
                      className="sticky left-0 inline-flex min-h-[44px] items-center gap-2 px-3 text-sm font-semibold text-ink-muted hover:text-ink">
                      {open ? <ChevronDown size={16} aria-hidden="true" /> : <ChevronRight size={16} aria-hidden="true" />}
                      {t('payV2.typesWithoutPay', { n: waiting })}
                    </button>
                  </th>
                </tr>
              )}
              {open && rows.unpaid.map(n => row(n, { hidden: false }))}
              {open && showHidden && rows.hidden.map(n => row(n, { hidden: true }))}
              {open && rows.hidden.length > 0 && (
                <tr>
                  <td colSpan={steps.length + 1} className={`${LINE} px-3 py-2 text-sm text-ink-muted`}>
                    <span className="sticky left-3 inline-flex flex-wrap items-center gap-1.5" title={rows.hidden.join(', ')}>
                      {t('payTable.hiddenN', { n: rows.hidden.length })} ·
                      <button type="button" aria-expanded={showHidden} onClick={() => setShowHidden(v => !v)}
                        className="min-h-[36px] font-bold text-accent hover:underline">
                        {showHidden ? t('payTable.hideAgain') : t('payTable.show')}
                      </button>
                      <span>· {t('payTable.hiddenNote')}</span>
                    </span>
                  </td>
                </tr>
              )}
            </tbody>
            <tfoot>
              <tr data-pay-redo>
                <th scope="row" className={`${STICKY} border-t-2 border-ink-faint/20 px-3 py-2 text-left font-bold text-ink whitespace-nowrap`}>
                  <span className="inline-flex items-center gap-1.5">
                    {t('payRates.redoPays')}
                    <InfoButton label={t('payRates.redoPays')} text={t('payRates.redoHelp')} />
                  </span>
                </th>
                {steps.map(s => (
                  <td key={s.key} className="border-t-2 border-ink-faint/20 px-3 py-2">
                    <RedoSwitch on={redo.has(s.key)} disabled={!canEdit} label={t('payRates.redoFor', { step: s.label })}
                      onChange={on => onRedo(s.key, on)} />
                  </td>
                ))}
              </tr>
            </tfoot>
          </table>
        </div>
      )}
      <p className="mt-3 flex items-start gap-2 text-sm text-ink-muted">
        <Info size={15} className="mt-0.5 flex-shrink-0" aria-hidden="true" />
        <span>{t('payRates.tableHint')}</span>
      </p>
    </section>
  )
}

/**
 * "Pay again on redo" for one step: a switch, and its state in words beside
 * it, "Paid again" or "Not paid" (2.6.0). An empty box beside "free" read as
 * if ticking it made the step free. The rule is the same: on, a step done
 * again is paid again (a remake's redone steps too, sql/211).
 */
function RedoSwitch({ on, disabled, label, onChange }: { on: boolean; disabled: boolean; label: string; onChange: (on: boolean) => void }) {
  return (
    <span className="inline-flex items-center gap-2 whitespace-nowrap" title={label}>
      <button type="button" role="switch" aria-checked={on} aria-label={label} disabled={disabled} onClick={() => onChange(!on)}
        className={`relative inline-flex h-6 w-10 flex-shrink-0 items-center rounded-full border transition-colors duration-150 motion-reduce:transition-none disabled:cursor-default disabled:opacity-60 ${
          on ? 'border-accent bg-accent' : 'border-ink-faint/50 bg-ink-faint/25'}`}
        data-redo-switch={on ? 'on' : 'off'}>
        <span aria-hidden="true"
          className={`inline-block h-[18px] w-[18px] rounded-full bg-white shadow transition-transform duration-150 motion-reduce:transition-none ${on ? 'translate-x-[18px]' : 'translate-x-[2px]'}`} />
      </button>
      <span className={`text-sm ${on ? 'font-semibold text-ink' : 'text-ink-muted'}`} aria-hidden="true">
        {on ? t('payRates.redoOn') : t('payRates.redoOff')}
      </span>
    </span>
  )
}

/** One cell: its amount (teal), the default it falls back to (grey), or a faint dash. Click to edit. */
function RateCell({ rate, fallback, canEdit, label, onSave }: {
  rate: StepRateRow | undefined
  fallback: StepRateRow | null | undefined
  canEdit: boolean
  label: string
  onSave: (v: { unit: StepUnit; amount: number } | null) => Promise<void>
}) {
  const [open, setOpen] = useState(false)
  const [amount, setAmount] = useState('')
  const [unit, setUnit] = useState<StepUnit>('tooth')
  const units = UNIT_WORDS()
  const shown = rate ? stepRateWords(rate.amount, rate.unit) : fallback ? stepRateWords(fallback.amount, fallback.unit) : '—'
  const own = !!rate

  if (open) {
    return (
      <div className="flex min-w-[150px] flex-col gap-1.5 rounded-xl border border-ink-faint/25 bg-bg-card p-2" role="group" aria-label={label}>
        <div className="flex items-center gap-1">
          <input type="number" min="0" step="0.01" autoFocus value={amount} onChange={e => setAmount(e.target.value)}
            aria-label={t('workers.amount')} className="input h-[36px] w-20 text-right" />
          <span className="text-ink">€</span>
        </div>
        <select value={unit} onChange={e => setUnit(e.target.value as StepUnit)} aria-label={t('payRules.counted')} className="input h-[36px] py-0">
          {FORM_UNITS.map(u => <option key={u} value={u}>{units[u]}</option>)}
        </select>
        <div className="flex items-center gap-2">
          <button type="button" className="btn-primary min-h-[34px] px-3 text-sm font-bold"
            onClick={async () => {
              const v = parseFloat(amount.replace(',', '.'))
              if (!Number.isFinite(v) || v < 0) return
              await onSave({ unit, amount: v }); setOpen(false)
            }}>{t('payRates.save')}</button>
          {own && (
            <button type="button" className="text-sm font-semibold text-red-700 hover:underline"
              onClick={async () => { await onSave(null); setOpen(false) }}>{t('payRates.clear')}</button>
          )}
          <button type="button" aria-label={t('payRules.cancel')} onClick={() => setOpen(false)} className="ml-auto p-1 text-ink-muted hover:text-ink">
            <X size={14} />
          </button>
        </div>
      </div>
    )
  }
  return (
    <button type="button" disabled={!canEdit} aria-label={`${label}: ${shown}`}
      onClick={() => {
        setAmount(rate ? String(rate.amount) : '')
        setUnit(rate?.unit === 'job' ? 'job' : fallback?.unit === 'job' ? 'job' : 'tooth')
        setOpen(true)
      }}
      className={`min-h-[38px] whitespace-nowrap rounded-lg px-2 text-sm disabled:cursor-default ${
        own ? 'font-bold text-accent-dark hover:bg-accent-light'
          : fallback ? 'font-semibold text-ink-muted hover:bg-bg-sidebar'
            : 'text-ink-faint/70 hover:bg-bg-sidebar'}`}
      data-cell={own ? 'set' : fallback ? 'default' : 'empty'}>
      {shown}
    </button>
  )
}

/** The individual rates, by person: person, rate, step, work type, Edit, Remove. */
function IndividualRates({ own, focus, canEdit, nameOf, stageLabel, stageOrder, table, onEdit, onRemove, copy }: {
  own: StepRateRow[]
  focus: string | null
  canEdit: boolean
  nameOf: (id: string) => string
  stageLabel: (k: string) => string
  stageOrder: string[]
  table: (r: StepRateRow) => StepRateRow | undefined
  onEdit: (r: StepRateRow) => void
  onRemove: (r: StepRateRow) => void
  /** On one person's list: "Copy rules to..." under it, given the ticked rules. */
  copy: ((ticked: string[]) => ReactNode) | null
}) {
  const [ticked, setTicked] = useState<string[]>([])
  const groups = ratesByPerson(own, nameOf, stageOrder)
  if (groups.length === 0) {
    return <p className="mt-4 text-sm text-ink-muted">{t('payRates.noExceptions')}</p>
  }
  return (
    <>
      <div className="mt-3 divide-y divide-ink-faint/15" data-individual-rates>
        {groups.map(g => (
          <div key={g.profileId} className="py-1" data-person-group={g.profileId}>
            {g.rates.map((r, i) => {
              const tbl = table(r)
              const words = `${stepRateWords(r.amount, r.unit)} · ${stageLabel(r.stageKey)} · ${r.workType ?? t('payRules.allWork')}`
              return (
                <div key={r.id} className="grid grid-cols-[minmax(0,10rem)_minmax(0,1fr)_auto] items-start gap-x-4 py-2.5" data-individual={r.id}>
                  <span className="flex min-w-0 items-center gap-2.5">
                    {copy && (
                      <input type="checkbox" checked={ticked.includes(r.id)} className="h-4 w-4 flex-shrink-0 accent-accent"
                        aria-label={t('payBulk.tickRule', { rule: words })}
                        onChange={e => setTicked(prev => e.target.checked ? [...prev, r.id] : prev.filter(x => x !== r.id))} />
                    )}
                    {i === 0 && (
                      <>
                        <span className="flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-full bg-ink/[0.06] text-ink-muted">
                          <UserRound size={15} aria-hidden="true" />
                        </span>
                        <span className="truncate font-bold text-ink">{g.name}</span>
                      </>
                    )}
                  </span>
                  <span className="min-w-0 pt-0.5 text-[15px] text-ink">
                    <span className="inline-flex flex-wrap items-center gap-x-2">
                      <span className="whitespace-nowrap font-semibold tabular-nums">{stepRateWords(r.amount, r.unit)}</span>
                      <span className="text-ink-faint" aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-1 whitespace-nowrap"><StepIcon stageKey={r.stageKey} size={14} colored />{stageLabel(r.stageKey)}</span>
                      <span className="text-ink-faint" aria-hidden="true">·</span>
                      <span className="whitespace-nowrap">{r.workType ?? t('payRules.allWork')}</span>
                    </span>
                    {tbl && <span className="block text-[13px] text-ink-muted">{t('payRates.tableSays', { rate: stepRateWords(tbl.amount, tbl.unit) })}</span>}
                  </span>
                  {canEdit ? (
                    <span className="flex items-center gap-4">
                      <button type="button" onClick={() => onEdit(r)} className="min-h-[32px] text-sm font-bold text-accent-dark hover:underline"
                        aria-label={`${t('payV2.edit')}: ${focus ? '' : `${g.name} · `}${words}`}>{t('payV2.edit')}</button>
                      <button type="button" onClick={() => onRemove(r)} className="min-h-[32px] text-sm font-bold text-red-700 hover:underline"
                        aria-label={`${t('payRules.remove')}: ${focus ? '' : `${g.name} · `}${words}`}>{t('payRules.remove')}</button>
                    </span>
                  ) : <span />}
                </div>
              )
            })}
          </div>
        ))}
      </div>
      {copy?.(ticked)}
    </>
  )
}

/**
 * Individual rates beside "How pay is counted" (open until "Got it", per
 * person); once seen, the rates take the width and the steps are a link.
 */
function HowAndIndividual({ children }: { children: ReactNode }) {
  const seen = usePayHowSeen()
  const [again, setAgain] = useState(false)
  const open = !seen || again
  return (
    <div className={open ? 'grid grid-cols-1 items-start gap-5 2xl:grid-cols-2' : 'flex flex-col gap-3'}>
      {children}
      {open ? (
        <HowPayIsCounted onGotIt={() => { setPayHowSeen(); setAgain(false) }} />
      ) : (
        <button type="button" onClick={() => setAgain(true)} data-how-link
          className="inline-flex min-h-[36px] items-center gap-1.5 self-start px-1 text-sm font-semibold text-accent-dark hover:underline">
          <Info size={15} aria-hidden="true" />{t('payRates.howCounted')}
        </button>
      )}
    </div>
  )
}

const HOW_ICONS = [Check, UserRound, Lock] as const

export function HowPayIsCounted({ onGotIt }: { onGotIt: () => void }) {
  return (
    <section className="card p-6" aria-labelledby="pay-how" data-how>
      <h2 id="pay-how" className="type-card text-ink">{t('payRates.howCounted')}</h2>
      <ol className="mt-5 grid grid-cols-1 gap-5 sm:grid-cols-3">
        {[1, 2, 3].map(n => {
          const Icon = HOW_ICONS[n - 1]
          return (
            <li key={n} className="flex flex-col gap-1">
              <span className="mb-2 flex items-center gap-2.5" aria-hidden="true">
                <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-accent-light text-accent-dark"><Icon size={22} /></span>
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-accent text-xs font-bold text-white">{n}</span>
                {n < 3 && <span className="hidden h-px flex-1 bg-ink-faint/30 sm:block" />}
              </span>
              <span className="text-[15px] font-bold text-ink">{t(`payRates.counted${n}Title` as 'payRates.counted1Title')}</span>
              <span className="text-sm text-ink-muted">{t(`payRates.counted${n}Text` as 'payRates.counted1Text')}</span>
            </li>
          )
        })}
      </ol>
      <p className="mt-4 text-sm text-ink-muted">{t('payRates.periodNote')}</p>
      <button type="button" onClick={onGotIt} className="btn-ghost mt-4 min-h-[40px] rounded-full border border-ink-faint/30 px-5 text-sm font-bold" data-got-it>
        {t('payV2.gotIt')}
      </button>
    </section>
  )
}

function SharedRuleRow({ group: g, names, steps, canEdit, onMove }: {
  group: { kind: 'hammas' | 'too'; scope: string; amount: number; workTypes: string[] }
  names: string[]
  steps: { key: string; label: string }[]
  canEdit: boolean
  onMove: (stageKey: string) => Promise<void>
}) {
  const [stage, setStage] = useState(steps[0]?.key ?? '')
  const [done, setDone] = useState(false)
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2 py-2.5" data-shared-rule>
      <span className="flex min-w-0 items-start gap-3 text-[15px] text-ink">
        <Users size={16} className="mt-1 flex-shrink-0 text-amber-700" aria-hidden="true" />
        {t('payRates.shared', {
          n: names.length, names: names.join(', '),
          rate: stepRateWords(g.amount, g.kind === 'hammas' ? 'tooth' : 'job'), scope: ruleScopeWords(g.scope),
          types: g.workTypes.length === 0 ? t('payRules.allWork') : g.workTypes.join(', '),
        })}
      </span>
      {canEdit && steps.length > 0 && (done ? (
        <span className="text-sm font-semibold text-emerald-800">{t('payRates.movedToTable')}</span>
      ) : (
        <span className="flex flex-wrap items-center gap-2 pl-7">
          <span className="text-sm text-ink">{t('payRates.makeClinicRateFor')}</span>
          <select value={stage} onChange={e => setStage(e.target.value)} aria-label={t('payRules.step')} className="input h-[38px] w-auto py-0">
            {steps.map(s => <option key={s.key} value={s.key}>{s.label}</option>)}
          </select>
          <button type="button" className="btn-primary min-h-[38px] px-4 text-sm font-bold"
            onClick={async () => { await onMove(stage); setDone(true) }}>{t('payRates.move')}</button>
        </span>
      ))}
    </div>
  )
}
