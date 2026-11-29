/**
 * "How Anna is paid" (2.3.2, canvas PayrollNavy): one card, rows with thin
 * dividers, every rule a sentence.
 *
 *   - the clinic's step rates that apply to everyone (from Pay rates);
 *   - this person's own step rates (exceptions to the table);
 *   - this person's own per-tooth / per-job rules (worker_rates), which keep
 *     paying exactly as before, with a note where a step rate would pay on the
 *     same job too (item T);
 *   - "Add own rate" as a sentence, and "Add a rule" with the rarely needed
 *     options folded under "More options", in plain words.
 *
 * Hourly, monthly and % pay are the other card (PeriodPayCard below): they are
 * not steps.
 */
import { useMemo, useRef, useState } from 'react'
import { Plus, Trash2, ChevronDown, ChevronRight, AlertTriangle } from 'lucide-react'
import { t, weekdays } from '@/lib/i18n'
import { useSaveWorkerRate, useDeleteWorkerRate } from '../../hooks/useWorkerPay'
import { useSaveStepRate, useDeleteStepRate, type StepRateRow } from '../../hooks/useStepPay'
import { useWorkTypes, useSettings } from '../../stores/useSettings'
import { usePipeline } from '../../context/PipelineContext'
import { doublePayWarnings, type StepUnit } from '@shared/workflow/stepPay'
import type { RateKind, RateScope, WorkerRate } from '../../lib/earnings'
import { describeError } from '../Patients/errors'
import { useStageKinds } from '../../hooks/useStageKinds'
import {
  stepRateWords, UNIT_WORDS, ruleAmountWords, ruleScopeWords, ruleTypesWords, ruleFlagWords,
  isJobRule, isPeriodOrPercentRule,
} from './payWords'

const today = (): string => new Date().toISOString().slice(0, 10)

/** The steps a table can pay: every step but the last ("done"). */
export function payableStages(stages: { key: string; label: string }[]): { key: string; label: string }[] {
  return stages.slice(0, Math.max(0, stages.length - 1))
}

export function PayRuleEditor({ profileId, name, rates, stepRates, canEdit, onOpenPayRates }: {
  profileId: string
  name: string
  rates: WorkerRate[]
  stepRates: StepRateRow[]
  canEdit: boolean
  onOpenPayRates?: () => void
}) {
  const { stages } = usePipeline()
  const wt = useWorkTypes()
  const { settings } = useSettings()
  const steps = payableStages(stages)
  const stageLabel = (k: string) => stages.find(s => s.key === k)?.label ?? k
  const optionName = (id: string) => settings.tooValikud.find(o => o.id === id)?.nimi ?? id
  const activeTypes = wt.types.filter(x => !x.arhiivis)

  const clinic = stepRates.filter(r => r.profileId === null && r.amount > 0)
  const own = stepRates.filter(r => r.profileId === profileId)
  const jobRules = rates.filter(isJobRule)
  const stageKind = useStageKinds()
  const warnings = useMemo(
    () => doublePayWarnings(rates, stepRates, [profileId], stages.map(s => s.key), today(), stageKind),
    [rates, stepRates, profileId, stages, stageKind],
  )

  // The clinic's rates, one row per step and amount: "Design on Crown, Bridge · 8 €/tooth".
  const clinicRows = useMemo(() => {
    const groups = new Map<string, { stageKey: string; words: string; types: string[]; any: boolean }>()
    for (const r of clinic) {
      const words = stepRateWords(r.amount, r.unit)
      const key = `${r.stageKey}§${words}`
      const g = groups.get(key) ?? { stageKey: r.stageKey, words, types: [], any: false }
      if (r.workType === null) g.any = true
      else g.types.push(r.workType)
      groups.set(key, g)
    }
    const order = (k: string) => stages.findIndex(s => s.key === k)
    return [...groups.values()].sort((a, b) => order(a.stageKey) - order(b.stageKey))
  }, [clinic, stages])

  const tableSays = (r: StepRateRow): string | null => {
    const c = clinic.find(x => x.stageKey === r.stageKey && x.workType === r.workType)
      ?? clinic.find(x => x.stageKey === r.stageKey && x.workType === null)
    return c ? stepRateWords(c.amount, c.unit) : null
  }

  const saveStep = useSaveStepRate()
  const deleteStep = useDeleteStepRate()
  const saveRule = useSaveWorkerRate()
  const deleteRule = useDeleteWorkerRate()
  const [error, setError] = useState<string | null>(null)

  return (
    <section className="card p-6 flex flex-col">
      <div className="flex flex-wrap items-start justify-between gap-3 mb-2">
        <div>
          <h3 className="text-lg font-bold text-ink">{t('payRules.howPaid', { name })}</h3>
          <p className="text-sm text-ink-muted mt-0.5">{t('payRules.howPaidHelp')}</p>
        </div>
        {onOpenPayRates && (
          <button type="button" onClick={onOpenPayRates} className="min-h-[40px] text-sm font-bold text-accent hover:underline">
            {t('payRules.openPayRates')} →
          </button>
        )}
      </div>
      {error && <p role="alert" className="text-sm text-red-700 mb-2">{error}</p>}

      <div className="rows">
        {clinicRows.map(g => (
          <Row key={`${g.stageKey}${g.words}`} badge={<Badge tone="clinic">{t('payRules.clinicRate')}</Badge>}>
            <b>{stageLabel(g.stageKey)}</b>{' '}
            {g.any && g.types.length === 0 ? t('payRules.onAllWork') : g.any
              ? t('payRules.onTypesAndOthers', { types: g.types.join(', ') })
              : t('payWords.onTypes', { types: g.types.join(', ') })}
            {' · '}<b>{g.words}</b>
          </Row>
        ))}

        {own.map(r => (
          <Row key={r.id}
            badge={<>
              <Badge tone="own">{t('payRules.ownRate')}</Badge>
              {canEdit && (
                <button type="button" onClick={() => deleteStep.mutate(r.id)}
                  className="min-h-[36px] text-sm font-semibold text-red-700 hover:underline">{t('payRules.remove')}</button>
              )}
            </>}
          >
            <b>{stageLabel(r.stageKey)}</b>{' '}
            {r.workType ? t('payWords.onTypes', { types: r.workType }) : t('payRules.onAllWork')}
            {' · '}<b>{stepRateWords(r.amount, r.unit)}</b>
            {tableSays(r) && <span className="text-ink-muted"> {t('payRules.insteadOf', { table: tableSays(r) as string })}</span>}
          </Row>
        ))}

        {jobRules.map(r => (
          <RuleRow key={r.id} rule={r} canEdit={canEdit} optionName={optionName}
            warning={warnings.find(w => w.ruleId === r.id)}
            stageLabel={stageLabel}
            onSaveAmount={async v => {
              try { await saveRule.mutateAsync({ id: r.id, base: r, patch: { amount: v } }) }
              catch (e) { setError(describeError(e)) }
            }}
            onDelete={() => deleteRule.mutate(r.id)} />
        ))}

        {clinicRows.length === 0 && own.length === 0 && jobRules.length === 0 && (
          <p className="py-3 text-sm text-ink-muted">{t('payRules.nothingYet')}</p>
        )}
      </div>

      {canEdit && steps.length > 0 && (
        <OwnRateForm steps={steps} types={activeTypes.map(x => x.nimi)}
          busy={saveStep.isPending}
          onAdd={async (r) => {
            setError(null)
            const existing = own.find(x => x.stageKey === r.stageKey && (x.workType ?? '') === (r.workType ?? ''))
            try { await saveStep.mutateAsync({ ...r, id: existing?.id, profileId }) }
            catch (e) { setError(describeError(e)) }
          }} />
      )}

      {canEdit && <RuleForm profileId={profileId} kinds={['hammas', 'too']} />}
    </section>
  )
}

/** Hourly, monthly and % pay: on the person's page, folded until opened. */
export function PeriodPayCard({ profileId, rates, canEdit }: { profileId: string; rates: WorkerRate[]; canEdit: boolean }) {
  const mine = rates.filter(isPeriodOrPercentRule)
  const [open, setOpen] = useState(mine.length > 0)
  const { settings } = useSettings()
  const optionName = (id: string) => settings.tooValikud.find(o => o.id === id)?.nimi ?? id
  const save = useSaveWorkerRate()
  const remove = useDeleteWorkerRate()
  return (
    <section className="card px-6 py-2">
      <button type="button" aria-expanded={open} onClick={() => setOpen(o => !o)}
        className="w-full min-h-[52px] flex items-center justify-between text-left text-base font-bold text-ink">
        {t('payRules.periodPay')}
        <span className="flex items-center gap-1 text-sm font-semibold text-accent">
          {open ? t('wizard.hide') : t('wizard.show')}
          {open ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
        </span>
      </button>
      {open && (
        <div className="pb-4">
          <div className="rows">
            {mine.map(r => (
              <RuleRow key={r.id} rule={r} canEdit={canEdit} optionName={optionName} stageLabel={k => k}
                onSaveAmount={async v => { await save.mutateAsync({ id: r.id, base: r, patch: { amount: v } }) }}
                onDelete={() => remove.mutate(r.id)} />
            ))}
            {mine.length === 0 && <p className="py-2 text-sm text-ink-muted">{t('payRules.noPeriodPay')}</p>}
          </div>
          {canEdit && <RuleForm profileId={profileId} kinds={['tund', 'kuu', 'protsent']} />}
        </div>
      )}
    </section>
  )
}

function Row({ children, badge }: { children: React.ReactNode; badge?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 py-3">
      <span className="text-[15px] text-ink min-w-0">{children}</span>
      {badge && <span className="flex items-center gap-2.5">{badge}</span>}
    </div>
  )
}

function Badge({ tone, children }: { tone: 'clinic' | 'own' | 'rule'; children: React.ReactNode }) {
  const cls = tone === 'clinic' ? 'bg-accent-light text-accent-dark'
    : tone === 'own' ? 'bg-orange-50 text-orange-800'
    : 'bg-bg-sidebar text-ink-soft'
  return <span className={`text-xs font-bold px-2 py-0.5 rounded-full ${cls}`}>{children}</span>
}

function RuleRow({ rule: r, canEdit, optionName, warning, stageLabel, onSaveAmount, onDelete }: {
  rule: WorkerRate
  canEdit: boolean
  optionName: (id: string) => string
  warning?: { workTypes: string[]; stageKeys: string[] }
  stageLabel: (k: string) => string
  onSaveAmount: (v: number) => Promise<void>
  onDelete: () => void
}) {
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState('')
  const base = useRef(Number(r.amount))
  const flags = ruleFlagWords(r, optionName)
  const scoped = r.kind === 'hammas' || r.kind === 'too' || r.kind === 'protsent'
  const days = (r.kind === 'tund' || r.kind === 'kuu') && r.work_days && r.work_days !== '12345'
    ? r.work_days.split('').map(d => ['', ...weekdays('letter')][parseInt(d)] ?? d).join('')
    : null

  async function commit() {
    setEditing(false)
    const v = parseFloat(draft.replace(',', '.'))
    if (!Number.isFinite(v) || v < 0 || v === base.current) return
    await onSaveAmount(v)
  }

  return (
    <div className="py-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-[15px] text-ink min-w-0">
          {r.label?.trim() && <b>{r.label.trim()}: </b>}
          {editing ? (
            <input type="number" min="0" step="0.01" autoFocus value={draft} aria-label={t('workers.amount')}
              onChange={e => setDraft(e.target.value)} onBlur={() => void commit()}
              onKeyDown={e => {
                if (e.key === 'Enter') { e.preventDefault(); void commit() }
                if (e.key === 'Escape') { e.preventDefault(); setEditing(false) }
              }}
              className="input inline-block py-0.5 px-1.5 text-sm w-24 text-right tabular-nums" />
          ) : canEdit ? (
            <button type="button" title={t('workers.editAmount')}
              onClick={() => { setDraft(String(Number(r.amount))); base.current = Number(r.amount); setEditing(true) }}
              className="font-bold text-ink hover:underline decoration-dotted underline-offset-2">
              {ruleAmountWords(r)}
            </button>
          ) : <b>{ruleAmountWords(r)}</b>}
          {scoped && <> {ruleScopeWords(r.applies_to)} {ruleTypesWords(r)}</>}
          {days && <span className="text-ink-muted"> · {days}</span>}
          {flags.map(f => <span key={f} className="text-ink-muted"> · {f}</span>)}
        </span>
        <span className="flex items-center gap-2.5">
          <Badge tone="rule">{t('payRules.ownRule')}</Badge>
          {canEdit && (
            <button type="button" onClick={onDelete} title={t('workers.deleteRule')} aria-label={t('workers.deleteRule')}
              className="p-1.5 rounded text-ink-muted hover:text-red-700">
              <Trash2 size={14} />
            </button>
          )}
        </span>
      </div>
      {warning && (
        <p className="mt-1 text-sm text-orange-800 flex items-start gap-1.5">
          <AlertTriangle size={14} className="flex-shrink-0 mt-0.5" aria-hidden="true" />
          {t('payRules.doublePayHere', {
            types: warning.workTypes[0] === '*' ? t('payRules.everyWorkType') : warning.workTypes.join(', '),
            steps: warning.stageKeys.map(stageLabel).join(', '),
          })}
        </p>
      )}
    </div>
  )
}

/** "Add own rate: [10] [per tooth] for [Design] on [Crown] [Add]". */
export function OwnRateForm({ steps, types, busy, onAdd, people, lead }: {
  steps: { key: string; label: string }[]
  types: string[]
  busy: boolean
  onAdd: (r: { stageKey: string; workType: string | null; unit: StepUnit; amount: number; profileId?: string }) => Promise<void>
  /** On Pay rates: who the exception is for. Absent on a person's own page. */
  people?: { id: string; name: string }[]
  lead?: string
}) {
  const [person, setPerson] = useState(people?.[0]?.id ?? '')
  const [amount, setAmount] = useState('')
  const [unit, setUnit] = useState<StepUnit>('tooth')
  const [stage, setStage] = useState(steps[0]?.key ?? '')
  const [type, setType] = useState('')
  const [error, setError] = useState<string | null>(null)
  const units = UNIT_WORDS()

  async function add() {
    setError(null)
    const v = parseFloat(amount.replace(',', '.'))
    if (!Number.isFinite(v) || v < 0) { setError(t('workers.enterAnAmount')); return }
    if (people && !person) return
    await onAdd({ stageKey: stage, workType: type || null, unit, amount: v, ...(people ? { profileId: person } : {}) })
    setAmount('')
  }

  return (
    <div className="flex flex-wrap items-center gap-2.5 text-[15px] mt-3 pt-4 border-t border-ink-faint/15">
      <span className="font-semibold text-ink">{lead ?? t('payRules.addOwnRate')}</span>
      {people && (
        <select aria-label={t('payRules.person')} value={person} onChange={e => setPerson(e.target.value)} className="input w-auto h-[42px] py-0">
          {people.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
      )}
      <input aria-label={t('workers.amount')} type="number" min="0" step="0.01" value={amount}
        onChange={e => setAmount(e.target.value)} placeholder="0.00" className="input w-24 h-[42px] text-right" />
      <span className="text-ink">€</span>
      <select aria-label={t('payRules.counted')} value={unit} onChange={e => setUnit(e.target.value as StepUnit)} className="input w-auto h-[42px] py-0">
        <option value="tooth">{units.tooth}</option>
        <option value="job">{units.job}</option>
      </select>
      <span className="text-ink">{t('payRules.forStep')}</span>
      <select aria-label={t('payRules.step')} value={stage} onChange={e => setStage(e.target.value)} className="input w-auto h-[42px] py-0">
        {steps.map(s => <option key={s.key} value={s.key}>{s.label}</option>)}
      </select>
      <span className="text-ink">{t('payRules.onWork')}</span>
      <select aria-label={t('payRules.workTypes')} value={type} onChange={e => setType(e.target.value)} className="input w-auto h-[42px] py-0">
        <option value="">{t('payRules.allWork')}</option>
        {types.map(n => <option key={n} value={n}>{n}</option>)}
      </select>
      <button type="button" onClick={() => void add()} disabled={busy}
        className="btn-primary min-h-[42px] rounded-full px-5 font-bold disabled:opacity-50">{t('payRules.add')}</button>
      {error && <p className="w-full text-sm text-red-700">{error}</p>}
    </div>
  )
}

const SCOPES: RateScope[] = ['too', 'disain', 'muudatus', 'mudel']

/**
 * A rule as a sentence: "Pay [15] [€ per tooth] for [work done] on [all work
 * types]". The rare extras — on top of other pay, also remakes, only with an
 * option, a name for the payslip — are under "More options", each in plain
 * words. Hourly and monthly rules ask for their working days instead.
 */
function RuleForm({ profileId, kinds }: { profileId: string; kinds: RateKind[] }) {
  const save = useSaveWorkerRate()
  const wt = useWorkTypes()
  const { settings } = useSettings()
  const options = settings.tooValikud.filter(o => !o.arhiivis)
  const [open, setOpen] = useState(false)
  const [kind, setKind] = useState<RateKind>(kinds[0])
  const [amount, setAmount] = useState('')
  const [scope, setScope] = useState<RateScope>('too')
  const [types, setTypes] = useState<string[]>([])
  const [more, setMore] = useState(false)
  const [additive, setAdditive] = useState(false)
  const [label, setLabel] = useState('')
  const [payRevisions, setPayRevisions] = useState(false)
  const [optionKey, setOptionKey] = useState('')
  const [autoHours, setAutoHours] = useState(true)
  const [hoursPerDay, setHoursPerDay] = useState('8')
  const [workDays, setWorkDays] = useState('12345')
  const [error, setError] = useState<string | null>(null)
  const scoped = kind === 'hammas' || kind === 'too' || kind === 'protsent'
  const period = kind === 'tund' || kind === 'kuu'

  const KIND_WORDS: Record<RateKind, string> = {
    hammas: t('payWords.kindPerTooth'), too: t('payWords.kindPerJob'), protsent: t('payWords.kindPercent'),
    tund: t('payWords.kindPerHour'), kuu: t('payWords.kindPerMonth'),
  }

  async function add() {
    setError(null)
    const value = parseFloat(amount.replace(',', '.'))
    if (!Number.isFinite(value) || value <= 0) { setError(t('workers.enterAnAmount')); return }
    try {
      await save.mutateAsync({
        profile_id: profileId, kind, applies_to: scoped ? scope : 'too', amount: value,
        work_type: scoped && types.length > 0 ? types.join('|') : null,
        priority: scoped && types.length > 0 ? 10 : 0,
        additive: scoped && additive,
        label: label.trim() || (optionKey ? options.find(o => o.id === optionKey)?.nimi ?? null : null),
        ...(scoped && optionKey ? { option_key: optionKey } : {}),
        pay_revisions: scoped && !additive && scope !== 'muudatus' && payRevisions,
        auto_hours: kind === 'tund' ? autoHours : false,
        hours_per_day: period ? parseFloat(hoursPerDay) || null : null,
        work_days: period ? workDays : '12345',
        active_from: null, active_to: null, note: null,
      })
      setAmount(''); setTypes([]); setOptionKey(''); setLabel(''); setAdditive(false); setPayRevisions(false)
      setOpen(false)
    } catch (e) { setError(describeError(e)) }
  }

  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)}
        className="self-start mt-3 min-h-[40px] flex items-center gap-1.5 text-sm font-bold text-accent hover:underline">
        <Plus size={14} /> {kinds.includes('hammas') ? t('payRules.addRule') : t('payRules.addPeriodRule')}
      </button>
    )
  }

  return (
    <div className="mt-3 pt-4 border-t border-ink-faint/15 space-y-3">
      <div className="flex flex-wrap items-center gap-2.5 text-[15px]">
        <span className="font-semibold text-ink">{t('payRules.pay')}</span>
        <input aria-label={t('workers.amount')} type="number" min="0" step="0.01" value={amount}
          onChange={e => setAmount(e.target.value)} placeholder="0.00" className="input w-24 h-[42px] text-right" />
        <select aria-label={t('payRules.counted')} value={kind} onChange={e => setKind(e.target.value as RateKind)} className="input w-auto h-[42px] py-0">
          {kinds.map(k => <option key={k} value={k}>{KIND_WORDS[k]}</option>)}
        </select>
        {scoped && (
          <>
            <select aria-label={t('payRules.paysFor')} value={scope} onChange={e => setScope(e.target.value as RateScope)} className="input w-auto h-[42px] py-0">
              {SCOPES.map(sc => <option key={sc} value={sc}>{ruleScopeWords(sc)}</option>)}
            </select>
            <span className="text-ink">{types.length === 0 ? t('payWords.onAllTypes') : t('payWords.onTypes', { types: types.join(', ') })}</span>
          </>
        )}
      </div>

      {scoped && (
        <div className="flex flex-wrap gap-1.5" role="group" aria-label={t('payRules.workTypes')}>
          <button type="button" onClick={() => setTypes([])} aria-pressed={types.length === 0}
            className={`text-sm px-2.5 py-1 rounded-lg border ${types.length === 0 ? 'bg-accent text-white border-accent font-semibold' : 'border-ink-faint/30 text-ink-soft'}`}>
            {t('payRules.allWork')}
          </button>
          {wt.types.filter(x => !x.arhiivis).map(type => {
            const picked = types.includes(type.nimi)
            return (
              <button key={type.nimi} type="button" aria-pressed={picked}
                onClick={() => setTypes(prev => picked ? prev.filter(n => n !== type.nimi) : [...prev, type.nimi])}
                className={`flex items-center gap-1.5 text-sm px-2.5 py-1 rounded-lg border ${picked ? 'border-accent bg-accent-light text-accent-dark font-semibold' : 'border-ink-faint/30 text-ink-soft'}`}>
                <span className="w-2 h-2 rounded-full" style={{ backgroundColor: type.hex }} aria-hidden="true" />
                {type.nimi}
              </button>
            )
          })}
        </div>
      )}

      {scope === 'mudel' && scoped && <p className="text-sm text-ink-muted">{t('payRules.modelHelp')}</p>}

      {period && (
        <div className="flex flex-wrap items-center gap-3 text-[15px]">
          <span className="text-ink">{t('payRules.workDays')}</span>
          <div className="flex gap-1">
            {['1', '2', '3', '4', '5', '6', '7'].map(d => (
              <button key={d} type="button" aria-pressed={workDays.includes(d)}
                onClick={() => setWorkDays(workDays.includes(d) ? workDays.replace(d, '') : [...workDays, d].sort().join(''))}
                className={`w-8 h-8 rounded text-xs font-bold ${workDays.includes(d) ? 'bg-accent text-white' : 'bg-bg-sidebar text-ink-muted'}`}>
                {['', ...weekdays('letter')][parseInt(d)]}
              </button>
            ))}
          </div>
          {kind === 'tund' && (
            <label className="flex items-center gap-2 text-sm text-ink">
              <input type="checkbox" checked={autoHours} onChange={e => setAutoHours(e.target.checked)} className="accent-accent w-4 h-4" />
              {t('payRules.fillHours')}
            </label>
          )}
          <label className="flex items-center gap-2 text-sm text-ink">
            <input type="number" min="0" max="24" step="0.5" value={hoursPerDay} onChange={e => setHoursPerDay(e.target.value)}
              aria-label={t('workers.hoursPerDay')} className="input w-20 h-[38px] text-right" />
            {t('payRules.hoursADay')}
          </label>
        </div>
      )}

      {scoped && (
        <div>
          <button type="button" aria-expanded={more} onClick={() => setMore(m => !m)}
            className="min-h-[36px] flex items-center gap-1 text-sm font-semibold text-ink">
            {more ? <ChevronDown size={14} /> : <ChevronRight size={14} />} {t('payRules.moreOptions')}
          </button>
          {more && (
            <div className="rows mt-1">
              <label className="flex items-start gap-2.5 py-2.5 text-sm text-ink">
                <input type="checkbox" checked={additive} onChange={e => setAdditive(e.target.checked)} className="accent-accent w-4 h-4 mt-0.5" />
                <span><b>{t('payRules.onTopTitle')}</b><br /><span className="text-ink-muted">{t('payRules.onTopHelp')}</span></span>
              </label>
              {additive && (
                <label className="flex flex-wrap items-center gap-2.5 py-2.5 text-sm text-ink">
                  {t('payRules.nameOnPayslip')}
                  <input value={label} onChange={e => setLabel(e.target.value)} placeholder={t('workers.eGGumDesign')} className="input w-56 h-[38px]" />
                </label>
              )}
              {!additive && scope !== 'muudatus' && (
                <label className="flex items-start gap-2.5 py-2.5 text-sm text-ink">
                  <input type="checkbox" checked={payRevisions} onChange={e => setPayRevisions(e.target.checked)} className="accent-accent w-4 h-4 mt-0.5" />
                  <span><b>{t('payRules.remakesTitle')}</b><br /><span className="text-ink-muted">{t('payRules.remakesHelp')}</span></span>
                </label>
              )}
              {options.length > 0 && (
                <label className="flex flex-wrap items-center gap-2.5 py-2.5 text-sm text-ink">
                  <b>{t('payRules.onlyWhen')}</b>
                  <select value={optionKey} onChange={e => setOptionKey(e.target.value)} className="input w-auto h-[38px] py-0">
                    <option value="">{t('payRules.anyOption')}</option>
                    {options.map(o => <option key={o.id} value={o.id}>{o.nimi}</option>)}
                  </select>
                  <span className="text-ink-muted">{t('payRules.onlyWhenHelp')}</span>
                </label>
              )}
            </div>
          )}
        </div>
      )}

      {additive && types.length === 0 && !optionKey && (
        <p className="text-sm text-orange-800">{t('workers.pickWorkTypesAsItStands')}</p>
      )}

      <div className="flex items-center gap-3">
        <button type="button" onClick={() => void add()} disabled={save.isPending}
          className="btn-primary min-h-[42px] rounded-full px-5 font-bold disabled:opacity-50">{t('payRules.add')}</button>
        <button type="button" onClick={() => setOpen(false)} className="text-sm text-ink-muted hover:text-ink">{t('payRules.cancel')}</button>
      </div>
      {error && <p className="text-sm text-red-700">{error}</p>}
    </div>
  )
}

