/**
 * Payroll → Pay rates (2.3.2, canvas PayRatesCalm, docs/WORK-STEPS-PLAN.md §3.1).
 *
 * One card. On the left, who you are looking at: the clinic's table, or one
 * person. On the right, divided by thin lines:
 *   - what to check first: double pay (item T) and rules several people share
 *     that could be one clinic rate (item Q);
 *   - "What each step pays": steps × work types, a Default column first, and
 *     "Pay again on redo" per step. Click a cell to set or clear it;
 *   - "Own rates": exceptions for one person, written as a sentence;
 *   - "How pay is counted", in three short steps.
 */
import { useMemo, useState } from 'react'
import { StepIcon } from '../icons/StepIcon'
import { AlertTriangle, Users, X, Eye, EyeOff } from 'lucide-react'
import { t } from '@/lib/i18n'
import { usePipeline } from '../../context/PipelineContext'
import { useWorkTypes, useSettings } from '../../stores/useSettings'
import { useAuth } from '../../context/AuthContext'
import {
  useStepRates, useSaveStepRate, useDeleteStepRate, useStepPaySettings, useSetPayOnRedo, type StepRateRow,
} from '../../hooks/useStepPay'
import { doublePayWarnings, sharedRuleGroups, unitOfRuleKind, type StepUnit } from '@shared/workflow/stepPay'
import type { WorkerRate } from '../../lib/earnings'
import { describeError } from '../Patients/errors'
import { stepRateWords, UNIT_WORDS, ruleScopeWords } from './payWords'
import { payableStages } from './PayRuleEditor'
import { BulkOwnRateForm, CopyRules } from './BulkOwnRateForm'
import { payTableTypes, type NewOwnRule } from './bulkPayRules'
import { useStageKinds } from '../../hooks/useStageKinds'
import { usePayPeople } from '../../hooks/usePayPeople'
import type { Profile } from '../../lib/supabase'

const today = (): string => new Date().toISOString().slice(0, 10)

export function PayRatesTab({ workers, rates, canEdit, onOpenPerson }: {
  /** The clinic's current members: removed people are not here. */
  workers: Profile[]
  rates: WorkerRate[]
  canEdit: boolean
  onOpenPerson: (profileId: string) => void
}) {
  const { stages } = usePipeline()
  const wt = useWorkTypes()
  const { data: stepRates = [] } = useStepRates()
  const { data: redo = new Set<string>() } = useStepPaySettings()
  const setRedo = useSetPayOnRedo()
  const save = useSaveStepRate()
  const remove = useDeleteStepRate()
  const [focus, setFocus] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const steps = payableStages(stages)
  // The table's columns: the work types in use, less those the owner hid from it
  // (WorkType.hiddenInPayRates, in the clinic's work_types). Shown again on asking.
  const { shown, hidden } = payTableTypes(wt.types)
  const [showHidden, setShowHidden] = useState(false)
  const types = wt.types.filter(x => !x.arhiivis).map(x => x.nimi)
  const columns = showHidden ? types : shown
  const { updateWorkType } = useSettings()
  // Only the owner writes the clinic's settings (sql/019): only they hide or show for good.
  const auth = useAuth()
  const canHide = canEdit && auth.role === 'owner'
  const [ticked, setTicked] = useState<string[]>([])
  const payName = usePayPeople()
  const stageKind = useStageKinds()
  const memberIds = useMemo(() => new Set(workers.map(w => w.id)), [workers])
  const nameOf = (id: string) => { const w = workers.find(x => x.id === id); return w ? payName(w) : t('workers.unknown') }
  const stageLabel = (k: string) => stages.find(s => s.key === k)?.label ?? k
  const people = workers.map(w => ({ id: w.id, name: payName(w) }))

  const clinic = stepRates.filter(r => r.profileId === null)
  const exceptions = stepRates.filter(r => r.profileId !== null && memberIds.has(r.profileId) && (!focus || r.profileId === focus))
  const doublePay = useMemo(
    () => doublePayWarnings(rates, stepRates, workers.map(w => w.id), stages.map(s => s.key), today(), stageKind),
    [rates, stepRates, workers, stages, stageKind],
  )
  // Only the people in the clinic now: a removed member's old rules suggest nothing.
  const shared = useMemo(() => sharedRuleGroups(rates.filter(r => memberIds.has(r.profile_id)), today()), [rates, memberIds])
  const shownDouble = focus ? doublePay.filter(d => d.profileId === focus) : doublePay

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

  const ruleCount = (id: string) => rates.filter(r => r.profile_id === id).length + stepRates.filter(r => r.profileId === id).length

  return (
    <div className="card grid grid-cols-1 lg:grid-cols-[260px_minmax(0,1fr)] overflow-hidden">
      {/* Both columns start at the same height: the list's top padding is the right column's (24 px). */}
      <aside aria-label={t('payRates.people')} className="lg:border-r border-b lg:border-b-0 border-ink-faint/15 p-4 lg:pt-6 flex flex-col gap-1">
        <span className="px-3 pb-1 text-xs font-bold tracking-wider text-ink-muted uppercase">{t('payRates.people')}</span>
        <AsideItem active={focus === null} onClick={() => { setFocus(null); setTicked([]) }}
          title={t('payRates.clinicRates')} sub={t('payRates.everyone')} icon />
        {workers.map(w => {
          const n = ruleCount(w.id)
          return (
            <AsideItem key={w.id} active={focus === w.id} onClick={() => { setFocus(w.id); setTicked([]) }}
              title={payName(w)}
              sub={n === 0 ? t('payRates.noOwnRules') : t('payRates.ownRules', { n })}
              warn={doublePay.some(d => d.profileId === w.id)} />
          )
        })}
      </aside>

      {/* The same 24 px on every side, the first section's heading level with the list's. */}
      <div className="min-w-0 p-6 rows [&>section:first-of-type]:pt-0">
        {error && <p role="alert" className="pb-3 text-sm text-red-700">{error}</p>}

        {(shownDouble.length > 0 || (!focus && shared.length > 0)) && (
          <section className="pb-6">
            <h2 className="type-card text-ink">{t('payRates.checkThese')}</h2>
            <p className="text-sm text-ink-muted mt-0.5 mb-2">{t('payRates.checkTheseHelp')}</p>
            <div className="rows">
              {shownDouble.map(d => {
                const r = rates.find(x => x.id === d.ruleId)
                return (
                  <div key={d.ruleId} className="py-3 flex flex-wrap items-start justify-between gap-2">
                    <p className="text-[15px] text-ink flex items-start gap-2 min-w-0">
                      <AlertTriangle size={16} className="text-orange-700 flex-shrink-0 mt-0.5" aria-hidden="true" />
                      <span>{t('payRates.doublePay', {
                        name: nameOf(d.profileId),
                        rule: r ? `${stepRateWords(Number(r.amount), r.kind === 'hammas' ? 'tooth' : 'job')} ${ruleScopeWords(r.applies_to)}` : '',
                        types: d.workTypes[0] === '*' ? t('payRules.everyWorkType') : d.workTypes.join(', '),
                        steps: d.stageKeys.map(stageLabel).join(', '),
                      })}</span>
                    </p>
                    <button type="button" onClick={() => onOpenPerson(d.profileId)}
                      className="min-h-[36px] text-sm font-bold text-accent hover:underline">{t('payRates.openPerson')} →</button>
                  </div>
                )
              })}
              {!focus && shared.map(g => (
                <SharedRuleRow key={g.key} group={g} names={g.profileIds.map(nameOf)} steps={steps} canEdit={canEdit}
                  onMove={async stageKey => {
                    for (const type of g.workTypes.length > 0 ? g.workTypes : [null]) {
                      await saveCell(stageKey, type, { unit: unitOfRuleKind(g.kind), amount: g.amount })
                    }
                  }} />
              ))}
            </div>
          </section>
        )}

        {!focus && (
          <section className="py-6">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h2 className="type-card text-ink">{t('payRates.whatEachStepPays')}</h2>
                <p className="text-sm text-ink-muted mt-0.5">{t('payRates.whatEachStepPaysHelp')}</p>
              </div>
              {hidden.length > 0 && (
                <p className="text-sm text-ink-muted flex items-center gap-1.5" title={hidden.join(', ')}>
                  {t('payTable.hiddenN', { n: hidden.length })} ·
                  <button type="button" aria-expanded={showHidden} onClick={() => setShowHidden(v => !v)}
                    className="min-h-[36px] font-bold text-accent hover:underline">
                    {showHidden ? t('payTable.hideAgain') : t('payTable.show')}
                  </button>
                </p>
              )}
            </div>
            {steps.length === 0 ? (
              <p className="mt-3 text-sm text-ink-muted">{t('payRates.noSteps')}</p>
            ) : (
              <div className="mt-4 overflow-x-auto scroll-quiet"
                // Scrolled sideways: the sticky step column covers what passes under it (Glass, index.css .sticky-col).
                onScroll={e => { const el = e.currentTarget; if (el.scrollLeft > 0) el.dataset.scrolled = ''; else delete el.dataset.scrolled }}>
                {/* Separate borders: a collapsed border belongs to no cell and would
                    scroll away from the sticky step column. */}
                <table className="w-full border-separate border-spacing-0 text-sm">
                  <thead>
                    <tr className="text-left">
                      <th scope="col" className={`${STICKY} py-2 pr-3 text-xs font-bold tracking-wider text-ink-muted uppercase`}>{t('payRates.step')}</th>
                      <th scope="col" className="py-2 px-2 text-xs font-bold tracking-wider text-ink-muted uppercase whitespace-nowrap">{t('payRates.default')}</th>
                      {columns.map(n => {
                        const off = hidden.includes(n)
                        return (
                          <th key={n} scope="col" className={`py-2 px-2 text-xs font-bold tracking-wider uppercase whitespace-nowrap ${off ? 'text-ink-faint' : 'text-ink-muted'}`}>
                            <span className="inline-flex items-center gap-1">
                              {n}
                              {canHide && (
                                <button type="button" onClick={() => updateWorkType(n, { hiddenInPayRates: off ? undefined : true })}
                                  title={off ? t('payTable.alwaysShow', { type: n }) : t('payTable.hide', { type: n })}
                                  aria-label={off ? t('payTable.alwaysShow', { type: n }) : t('payTable.hide', { type: n })}
                                  className="p-1 rounded text-ink-faint hover:text-ink hover:bg-bg-sidebar">
                                  {off ? <Eye size={13} /> : <EyeOff size={13} />}
                                </button>
                              )}
                            </span>
                          </th>
                        )
                      })}
                      <th scope="col" className="py-2 pl-2 text-xs font-bold tracking-wider text-ink-muted uppercase whitespace-nowrap">{t('payRates.redoPays')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {steps.map(s => {
                      const def = cell(s.key, null)
                      return (
                        <tr key={s.key}>
                          <th scope="row" className={`${STICKY} ${LINE} py-2 pr-3 text-left font-bold text-ink whitespace-nowrap`}>
                            <span className="inline-flex items-center gap-1.5"><StepIcon stageKey={s.key} size={16} colored />{s.label}</span>
                          </th>
                          <td className={`${LINE} py-1 px-1`}>
                            <RateCell rate={def} fallback={null} canEdit={canEdit}
                              label={t('payRates.cellLabel', { step: s.label, type: t('payRates.default') })}
                              onSave={v => saveCell(s.key, null, v)} />
                          </td>
                          {columns.map(n => (
                            <td key={n} className={`${LINE} py-1 px-1`}>
                              <RateCell rate={cell(s.key, n)} fallback={def} canEdit={canEdit}
                                label={t('payRates.cellLabel', { step: s.label, type: n })}
                                onSave={v => saveCell(s.key, n, v)} />
                            </td>
                          ))}
                          <td className={`${LINE} py-1 pl-2`}>
                            {/* Said in words beside the box (2.5.0): a remake's redone steps follow it too. */}
                            <label className="inline-flex items-center gap-2 whitespace-nowrap cursor-pointer" title={t('payRates.redoFor', { step: s.label })}>
                              <input type="checkbox" checked={redo.has(s.key)} disabled={!canEdit}
                                aria-label={t('payRates.redoFor', { step: s.label })}
                                onChange={e => setRedo.mutate({ stageKey: s.key, on: e.target.checked })}
                                className="accent-accent w-5 h-5" />
                              <span className={`text-sm ${redo.has(s.key) ? 'text-ink font-semibold' : 'text-ink-muted'}`}>
                                {redo.has(s.key) ? t('payRates.redoOn') : t('payRates.redoOff')}
                              </span>
                            </label>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
            <p className="mt-3 text-sm text-ink-muted">{t('payRates.tableHint')}</p>
            <p className="mt-1 text-sm text-ink-muted">{t('payRates.redoHelp')}</p>
            {hidden.length > 0 && <p className="mt-1 text-sm text-ink-muted">{t('payTable.hiddenNote')}</p>}
          </section>
        )}

        <section className="py-6">
          <h2 className="type-card text-ink">{focus ? t('payRates.ownRatesOf', { name: nameOf(focus) }) : t('payRates.ownRates')}</h2>
          <p className="text-sm text-ink-muted mt-0.5">{t('payRates.ownRatesHelp')}</p>
          <div className="rows mt-2">
            {exceptions.map(r => (
              <ExceptionRow key={r.id} rate={r} name={nameOf(r.profileId as string)} stageLabel={stageLabel}
                table={cell(r.stageKey, r.workType) ?? cell(r.stageKey, null)} canEdit={canEdit}
                ticked={focus && canEdit ? ticked.includes(r.id) : undefined}
                onTick={on => setTicked(prev => on ? [...prev, r.id] : prev.filter(x => x !== r.id))}
                onRemove={() => remove.mutate(r.id)} />
            ))}
            {exceptions.length === 0 && <p className="py-2 text-sm text-ink-muted">{t('payRates.noExceptions')}</p>}
          </div>
          {canEdit && focus && (
            <CopyRules key={focus} source={exceptions} rates={stepRates} save={saveOwn}
              ticked={ticked.filter(id => exceptions.some(r => r.id === id))}
              people={people.filter(p => p.id !== focus)} />
          )}
          {canEdit && steps.length > 0 && people.length > 0 && (
            <BulkOwnRateForm key={focus ?? 'all'} steps={steps} types={types} rates={stepRates} save={saveOwn}
              people={focus ? people.filter(p => p.id === focus) : people} />
          )}
          {focus && (
            <button type="button" onClick={() => onOpenPerson(focus)} className="mt-3 min-h-[40px] text-sm font-bold text-accent hover:underline">
              {t('payRates.allOfTheirPay', { name: nameOf(focus) })} →
            </button>
          )}
        </section>

        <section className="pt-6">
          <h2 className="type-card text-ink">{t('payRates.howCounted')}</h2>
          <ol className="mt-3 grid grid-cols-1 md:grid-cols-3 gap-5">
            {[1, 2, 3].map(n => (
              <li key={n} className="flex flex-col gap-1">
                <span className="text-2xl font-bold text-accent" aria-hidden="true">{n}</span>
                <span className="text-[15px] font-bold text-ink">{t(`payRates.counted${n}Title` as 'payRates.counted1Title')}</span>
                <span className="text-sm text-ink-muted">{t(`payRates.counted${n}Text` as 'payRates.counted1Text')}</span>
              </li>
            ))}
          </ol>
          <p className="mt-4 text-sm text-ink-muted">{t('payRates.periodNote')}</p>
        </section>
      </div>
    </div>
  )
}

/**
 * The step column stays put while the work types scroll under it: the card's
 * own colour so nothing shows through (.sticky-col; in Glass clear until the
 * table is scrolled sideways), and a line on its right edge.
 */
const STICKY = 'sticky left-0 z-10 sticky-col border-r border-ink-faint/15'
/** The line between rows, on each cell (separate borders). */
const LINE = 'border-t border-ink-faint/15'

function AsideItem({ active, onClick, title, sub, icon, warn }: {
  active: boolean; onClick: () => void; title: string; sub: string; icon?: boolean; warn?: boolean
}) {
  return (
    <button type="button" onClick={onClick} aria-current={active ? 'true' : undefined}
      className={`w-full text-left px-3 py-2.5 rounded-xl flex items-start gap-2 ${active ? 'bg-accent-light' : 'hover:bg-bg-sidebar'}`}>
      {icon && <Users size={15} className="text-accent mt-0.5 flex-shrink-0" aria-hidden="true" />}
      <span className="min-w-0">
        <span className={`block text-[15px] truncate ${active ? 'font-bold text-accent-dark' : 'font-semibold text-ink'}`}>{title}</span>
        <span className="block text-[13px] text-ink-muted">
          {sub}{warn && <span className="text-orange-800"> · {t('payRates.check')}</span>}
        </span>
      </span>
    </button>
  )
}

/** One cell: its amount, or the default it falls back to, or "—". Click to edit. */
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
      <div className="flex flex-col gap-1.5 p-2 rounded-xl border border-ink-faint/25 bg-bg-card min-w-[150px]" role="group" aria-label={label}>
        <div className="flex items-center gap-1">
          <input type="number" min="0" step="0.01" autoFocus value={amount} onChange={e => setAmount(e.target.value)}
            aria-label={t('workers.amount')} className="input w-20 h-[36px] text-right" />
          <span className="text-ink">€</span>
        </div>
        <select value={unit} onChange={e => setUnit(e.target.value as StepUnit)} aria-label={t('payRules.counted')} className="input h-[36px] py-0">
          <option value="tooth">{units.tooth}</option>
          <option value="job">{units.job}</option>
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
      className={`min-h-[40px] px-2 rounded-lg whitespace-nowrap text-sm font-bold ${
        own ? 'text-accent hover:bg-accent-light' : 'text-ink-muted hover:bg-bg-sidebar'} disabled:cursor-default`}>
      {shown}
    </button>
  )
}

function ExceptionRow({ rate: r, name, stageLabel, table, canEdit, ticked, onTick, onRemove }: {
  rate: StepRateRow; name: string; stageLabel: (k: string) => string; table: StepRateRow | undefined
  canEdit: boolean
  /** On one person's list: ticked for "Copy rules to...". Undefined: no tick box. */
  ticked?: boolean
  onTick: (on: boolean) => void
  onRemove: () => void
}) {
  const words = t('payRates.exception', {
    name, rate: stepRateWords(r.amount, r.unit), step: stageLabel(r.stageKey),
    types: r.workType ?? t('payRules.allWork'),
  })
  return (
    <div className="py-3 flex flex-wrap items-center justify-between gap-2">
      <span className="text-[15px] text-ink flex items-start gap-2.5">
        {ticked !== undefined && (
          <input type="checkbox" checked={ticked} onChange={e => onTick(e.target.checked)}
            aria-label={t('payBulk.tickRule', { rule: words })} className="accent-accent w-4 h-4 mt-1 flex-shrink-0" />
        )}
        <span>
        {words}
        {table && <span className="text-ink-muted"> · {t('payRates.tableSays', { rate: stepRateWords(table.amount, table.unit) })}</span>}
        </span>
      </span>
      {canEdit && (
        <button type="button" onClick={onRemove} className="min-h-[36px] text-sm font-semibold text-red-700 hover:underline">
          {t('payRules.remove')}
        </button>
      )}
    </div>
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
    <div className="py-3 flex flex-wrap items-center justify-between gap-2">
      <span className="text-[15px] text-ink min-w-0">
        {t('payRates.shared', {
          n: names.length, names: names.join(', '),
          rate: stepRateWords(g.amount, g.kind === 'hammas' ? 'tooth' : 'job'), scope: ruleScopeWords(g.scope),
          types: g.workTypes.length === 0 ? t('payRules.allWork') : g.workTypes.join(', '),
        })}
      </span>
      {canEdit && steps.length > 0 && (done ? (
        <span className="text-sm font-semibold text-emerald-800">{t('payRates.movedToTable')}</span>
      ) : (
        <span className="flex flex-wrap items-center gap-2">
          <span className="text-sm text-ink">{t('payRates.makeClinicRateFor')}</span>
          <select value={stage} onChange={e => setStage(e.target.value)} aria-label={t('payRules.step')} className="input w-auto h-[38px] py-0">
            {steps.map(s => <option key={s.key} value={s.key}>{s.label}</option>)}
          </select>
          <button type="button" className="btn-primary min-h-[38px] px-4 text-sm font-bold"
            onClick={async () => { await onMove(stage); setDone(true) }}>{t('payRates.move')}</button>
        </span>
      ))}
    </div>
  )
}
