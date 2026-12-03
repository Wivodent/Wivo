/**
 * Pay rates -> Own rates, in bulk (2.4.2): "Pay [10] EUR [per tooth]" to
 * several people, for several steps, on several work types or all of them;
 * and "Copy rules to..." from one person's list to other people.
 *
 * What is added and what is skipped is worked out in bulkPayRules (pure,
 * tested); each rule is then saved through `save`, the same path a single add
 * takes, one after another.
 */
import { useMemo, useState } from 'react'
import { Copy } from 'lucide-react'
import { t } from '@/lib/i18n'
import type { StepUnit } from '@shared/workflow/stepPay'
import { describeError } from '../Patients/errors'
import { UNIT_WORDS } from './payWords'
import { planAdd, planCopy, addInTurn, payBatch, type BatchCounts, type ExistingRate, type NewOwnRule } from './bulkPayRules'

/** `batch`: the rule is one of a bulk add or a copy (payBatch), for the audit log (sql/187). */
type Save = (r: NewOwnRule & { id?: string }, batch?: string) => Promise<void>

/** "3 people x 2 steps": only the factors above one. */
export function countParts(c: BatchCounts): string {
  const parts: string[] = []
  if (c.people > 1) parts.push(t('payBulk.nPeople', { n: c.people }))
  if (c.steps > 1) parts.push(t('payBulk.nSteps', { n: c.steps }))
  if (c.types !== null && c.types > 1) parts.push(t('payBulk.nTypes', { n: c.types }))
  return parts.join(' × ')
}

/** The line before adding: how many, from what, and how many are skipped. */
export function planLine(add: number, total: number, skipped: number, parts: string): string {
  if (total === 0) return ''
  if (add === 0) return t('payBulk.allThere', { total })
  return skipped === 0 ? t('payBulk.adds', { n: add, parts }) : t('payBulk.addsSkipping', { n: add, total, parts, skipped })
}

function CheckList({ legend, items, picked, onChange }: {
  legend: string
  items: { id: string; label: string }[]
  picked: string[]
  onChange: (next: string[]) => void
}) {
  const all = items.length > 0 && items.every(i => picked.includes(i.id))
  return (
    <fieldset className="flex flex-col gap-1.5">
      <legend className="flex items-center gap-3 text-sm font-semibold text-ink mb-1">
        {legend}
        {items.length > 1 && (
          <button type="button" onClick={() => onChange(all ? [] : items.map(i => i.id))}
            className="text-xs font-bold text-accent hover:underline">
            {all ? t('payBulk.none') : t('payBulk.all')}
          </button>
        )}
      </legend>
      <div className="flex flex-wrap gap-x-4 gap-y-1.5">
        {items.map(i => (
          <label key={i.id} className="flex items-center gap-2 text-[15px] text-ink min-h-[32px]">
            <input type="checkbox" checked={picked.includes(i.id)} className="accent-accent w-4 h-4"
              onChange={e => onChange(e.target.checked ? [...picked, i.id] : picked.filter(x => x !== i.id))} />
            {i.label}
          </label>
        ))}
      </div>
    </fieldset>
  )
}

/** The add form: several people, steps and work types at once. */
export function BulkOwnRateForm({ people, steps, types, rates, save, initialPeople = [] }: {
  people: { id: string; name: string }[]
  steps: { key: string; label: string }[]
  /** The clinic's work types in use. */
  types: string[]
  /** Every step rate (the table's and everyone's own), for the duplicates. */
  rates: ExistingRate[]
  save: Save
  initialPeople?: string[]
}) {
  const [amount, setAmount] = useState('')
  const [unit, setUnit] = useState<StepUnit>('tooth')
  const [who, setWho] = useState<string[]>(people.length === 1 ? [people[0].id] : initialPeople)
  const [stageKeys, setStageKeys] = useState<string[]>([])
  /** null: all work types. */
  const [workTypes, setWorkTypes] = useState<string[] | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState<string | null>(null)
  const units = UNIT_WORDS()

  const value = parseFloat(amount.replace(',', '.'))
  const plan = useMemo(
    () => planAdd({ people: who, steps: stageKeys, workTypes, unit, amount: Number.isFinite(value) ? value : 0 }, rates),
    [who, stageKeys, workTypes, unit, value, rates],
  )
  const line = plan.change ? t('payBulk.changesOne') : planLine(plan.add.length, plan.counts.total, plan.skipped, countParts(plan.counts))

  async function add() {
    setError(null); setDone(null)
    if (!Number.isFinite(value) || value < 0) { setError(t('workers.enterAnAmount')); return }
    if (plan.counts.total === 0) { setError(t('payBulk.pickSome')); return }
    const rules: (NewOwnRule & { id?: string })[] = plan.change ? [plan.change] : plan.add
    // More than one rule: one batch in the audit log. A single add or change stays a single entry.
    const batch = rules.length > 1 ? payBatch('bulk') : undefined
    setBusy(true)
    const res = await addInTurn(rules, r => save({ ...r, amount: value }, batch))
    setBusy(false)
    if (res.error) {
      setError(`${t('payBulk.stopped', { n: res.added, total: rules.length })} ${describeError(res.error)}`)
      return
    }
    setDone(plan.change ? t('payBulk.changed') : t('payBulk.added', { n: res.added, skipped: plan.skipped }))
    setAmount('')
  }

  return (
    <div className="mt-3 pt-4 border-t border-ink-faint/15 flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2.5 text-[15px]">
        <span className="font-semibold text-ink">{t('payRules.pay')}</span>
        <input aria-label={t('workers.amount')} type="number" min="0" step="0.01" value={amount}
          onChange={e => setAmount(e.target.value)} placeholder="0.00" className="input w-24 h-[42px] text-right" />
        <span className="text-ink">€</span>
        <select aria-label={t('payRules.counted')} value={unit} onChange={e => setUnit(e.target.value as StepUnit)} className="input w-auto h-[42px] py-0">
          <option value="tooth">{units.tooth}</option>
          <option value="job">{units.job}</option>
        </select>
      </div>

      {people.length > 1 && (
        <CheckList legend={t('payRates.people')} items={people.map(p => ({ id: p.id, label: p.name }))} picked={who} onChange={setWho} />
      )}
      <CheckList legend={t('payBulk.forSteps')} items={steps.map(s => ({ id: s.key, label: s.label }))} picked={stageKeys} onChange={setStageKeys} />

      <fieldset className="flex flex-col gap-1.5">
        <legend className="text-sm font-semibold text-ink mb-1">{t('payBulk.onWorkTypes')}</legend>
        <div className="flex flex-wrap gap-x-4 gap-y-1.5">
          <label className="flex items-center gap-2 text-[15px] text-ink min-h-[32px]">
            <input type="checkbox" checked={workTypes === null} className="accent-accent w-4 h-4"
              onChange={e => setWorkTypes(e.target.checked ? null : [])} />
            <b>{t('payBulk.allWorkTypes')}</b>
          </label>
          {types.map(n => (
            <label key={n} className="flex items-center gap-2 text-[15px] text-ink min-h-[32px]">
              <input type="checkbox" checked={workTypes?.includes(n) ?? false} className="accent-accent w-4 h-4"
                onChange={e => {
                  const now = workTypes ?? []
                  const next = e.target.checked ? [...now, n] : now.filter(x => x !== n)
                  setWorkTypes(next.length === 0 ? null : next)
                }} />
              {n}
            </label>
          ))}
        </div>
      </fieldset>

      <div className="flex flex-wrap items-center gap-3">
        <button type="button" onClick={() => void add()} disabled={busy || (plan.add.length === 0 && !plan.change)}
          className="btn-primary min-h-[42px] rounded-full px-5 font-bold disabled:opacity-50">{t('payRules.add')}</button>
        {line && <span className="text-sm text-ink-muted" aria-live="polite">{line}</span>}
      </div>
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      {done && <p role="status" className="text-sm text-emerald-800">{done}</p>}
    </div>
  )
}

/**
 * "Copy rules to...": the person's rules (the ticked ones, or all when none
 * is ticked) to other people, never over a rule they already have.
 */
export function CopyRules({ source, people, rates, save, ticked }: {
  /** The person's own rules. */
  source: ExistingRate[]
  /** Who they may be copied to: everyone else in the clinic. */
  people: { id: string; name: string }[]
  rates: ExistingRate[]
  save: Save
  /** Ids of the ticked rules; none ticked: all of them. */
  ticked: string[]
}) {
  const [open, setOpen] = useState(false)
  const [targets, setTargets] = useState<string[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState<string | null>(null)
  const rules = ticked.length > 0 ? source.filter(r => ticked.includes(r.id)) : source
  const plan = useMemo(() => planCopy(rules, targets, rates), [rules, targets, rates])
  const total = plan.add.length + plan.skipped

  if (source.length === 0) return null
  if (!open) {
    return (
      <div className="mt-2 flex flex-wrap items-center gap-3">
        <button type="button" onClick={() => { setOpen(true); setDone(null) }}
          className="min-h-[40px] flex items-center gap-1.5 text-sm font-bold text-accent hover:underline">
          <Copy size={14} aria-hidden="true" /> {t('payBulk.copyTo')}
        </button>
        {done && <span role="status" className="text-sm text-emerald-800">{done}</span>}
      </div>
    )
  }

  async function copy() {
    setError(null); setDone(null)
    if (targets.length === 0) { setError(t('payBulk.pickPeople')); return }
    const batch = payBatch('copy', rules[0]?.profileId)
    setBusy(true)
    const res = await addInTurn(plan.add, r => save(r, batch))
    setBusy(false)
    if (res.error) {
      setError(`${t('payBulk.stopped', { n: res.added, total: plan.add.length })} ${describeError(res.error)}`)
      return
    }
    setDone(t('payBulk.added', { n: res.added, skipped: plan.skipped }))
    setTargets([])
    setOpen(false)
  }

  return (
    <div className="mt-3 p-4 rounded-xl border border-ink-faint/20 flex flex-col gap-3">
      <p className="text-[15px] font-semibold text-ink">
        {ticked.length > 0 ? t('payBulk.copyTicked', { n: rules.length }) : t('payBulk.copyAll', { n: rules.length })}
      </p>
      {people.length === 0
        ? <p className="text-sm text-ink-muted">{t('payBulk.nobodyElse')}</p>
        : <CheckList legend={t('payRates.people')} items={people.map(p => ({ id: p.id, label: p.name }))} picked={targets} onChange={setTargets} />}
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" onClick={() => void copy()} disabled={busy || plan.add.length === 0}
          className="btn-primary min-h-[42px] rounded-full px-5 font-bold disabled:opacity-50">{t('payBulk.copy')}</button>
        <button type="button" onClick={() => { setOpen(false); setTargets([]); setError(null) }}
          className="text-sm text-ink-muted hover:text-ink">{t('payRules.cancel')}</button>
        {total > 0 && <span className="text-sm text-ink-muted" aria-live="polite">{planLine(plan.add.length, total, plan.skipped, '')}</span>}
      </div>
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      {done && <p role="status" className="text-sm text-emerald-800">{done}</p>}
    </div>
  )
}
