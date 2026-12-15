/**
 * Payroll → Earnings → a person → "How Anna is paid" (2.6.0): what this
 * person is paid by, read only. One line per rule, each with its tag:
 *
 *   - Clinic rate: the clinic's step rates, which pay everyone;
 *   - Own rate: this person's own step rates, where they differ;
 *   - Own rule: their pay rules of every kind (per tooth, per job, %, per
 *     hour, a month), with the warning where a step rate pays on the same job
 *     too (item T).
 *
 * Pay is set in one place, Pay rates: "Edit pay rates →" opens it with this
 * person chosen. Nothing here adds, changes or removes a rule.
 *
 * The sentences, tags and the warning are shared with Pay rates' person view.
 */
import { useMemo, type ReactNode } from 'react'
import { AlertTriangle, ArrowRight } from 'lucide-react'
import { t, weekdays } from '@/lib/i18n'
import type { StepRateRow } from '../../hooks/useStepPay'
import { usePipeline } from '../../context/PipelineContext'
import { useSettings } from '../../stores/useSettings'
import { useStageKinds } from '../../hooks/useStageKinds'
import { doublePayWarnings, type DoublePay } from '@shared/workflow/stepPay'
import type { WorkerRate } from '../../lib/earnings'
import { stepRateWords, ruleAmountWords, ruleScopeWords, ruleTypesWords, ruleFlagWords } from './payWords'

const today = (): string => new Date().toISOString().slice(0, 10)

/** The order a person's rules are listed in: work rules first, then hourly and monthly. */
const KIND_ORDER: Record<WorkerRate['kind'], number> = { hammas: 0, too: 1, protsent: 2, tund: 3, kuu: 4 }
export const byKind = (a: WorkerRate, b: WorkerRate): number => KIND_ORDER[a.kind] - KIND_ORDER[b.kind]

export function PaySummary({ profileId, name, rates, stepRates, onEdit }: {
  profileId: string
  name: string
  /** This person's pay rules. */
  rates: WorkerRate[]
  /** Every step rate: the clinic's and everyone's own. */
  stepRates: StepRateRow[]
  /** Opens Pay rates with this person; absent for someone who may not set pay. */
  onEdit?: () => void
}) {
  const { stages } = usePipeline()
  const { settings } = useSettings()
  const stageKind = useStageKinds()
  const stageLabel = (k: string) => stages.find(s => s.key === k)?.label ?? k
  const optionName = (id: string) => settings.tooValikud.find(o => o.id === id)?.nimi ?? id
  const clinic = stepRates.filter(r => r.profileId === null && r.amount > 0)
  const own = stepRates.filter(r => r.profileId === profileId)
  const order = (k: string) => stages.findIndex(s => s.key === k)
  const ownSorted = [...own].sort((a, b) => order(a.stageKey) - order(b.stageKey))
  const rules = [...rates].sort(byKind)
  const warnings = useMemo(
    () => doublePayWarnings(rates, stepRates, [profileId], stages.map(s => s.key), today(), stageKind),
    [rates, stepRates, profileId, stages, stageKind],
  )

  // The clinic's rates, one line per step and amount: "Design on Crown, Bridge · 8 €/tooth".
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
    return [...groups.values()].sort((a, b) => order(a.stageKey) - order(b.stageKey))
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clinic, stages])

  const tableSays = (r: StepRateRow): string | null => {
    const c = clinic.find(x => x.stageKey === r.stageKey && x.workType === r.workType)
      ?? clinic.find(x => x.stageKey === r.stageKey && x.workType === null)
    return c ? stepRateWords(c.amount, c.unit) : null
  }

  return (
    <section className="card flex flex-col p-6" data-pay-summary>
      <div className="mb-2 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="type-card text-ink">{t('payRules.howPaid', { name })}</h3>
          <p className="mt-0.5 text-sm text-ink-muted">{t('payV2.summaryHelp')}</p>
        </div>
        {onEdit && (
          <button type="button" onClick={onEdit} data-edit-pay-rates
            className="inline-flex min-h-[40px] items-center gap-1 text-sm font-bold text-accent-dark hover:underline">
            {t('payV2.editPayRates')}<ArrowRight size={15} aria-hidden="true" />
          </button>
        )}
      </div>

      <div className="rows" data-pay-summary-lines>
        {clinicRows.map(g => (
          <Line key={`${g.stageKey}${g.words}`} tag={<RuleTag tone="clinic" />}>
            <b>{stageLabel(g.stageKey)}</b>{' '}
            {g.any && g.types.length === 0 ? t('payRules.onAllWork') : g.any
              ? t('payRules.onTypesAndOthers', { types: g.types.join(', ') })
              : t('payWords.onTypes', { types: g.types.join(', ') })}
            {' · '}<b>{g.words}</b>
          </Line>
        ))}
        {ownSorted.map(r => (
          <Line key={r.id} tag={<RuleTag tone="own" />}>
            <StepRateSentence rate={r} stageLabel={stageLabel} />
            {tableSays(r) && <span className="text-ink-muted"> {t('payRules.insteadOf', { table: tableSays(r) as string })}</span>}
          </Line>
        ))}
        {rules.map(r => (
          <Line key={r.id} tag={<RuleTag tone="rule" />}
            note={<DoublePayNote warning={warnings.find(w => w.ruleId === r.id)} stageLabel={stageLabel} />}>
            <RuleSentence rule={r} optionName={optionName} />
          </Line>
        ))}
        {clinicRows.length === 0 && own.length === 0 && rules.length === 0 && (
          <p className="py-3 text-sm text-ink-muted">{t('payRules.nothingYet')}</p>
        )}
      </div>
    </section>
  )
}

function Line({ children, tag, note }: { children: ReactNode; tag: ReactNode; note?: ReactNode }) {
  return (
    <div className="py-3" data-pay-line>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="min-w-0 text-[15px] text-ink">{children}</span>
        {tag}
      </div>
      {note}
    </div>
  )
}

/** Clinic rate, Own rate, Own rule. */
export function RuleTag({ tone }: { tone: 'clinic' | 'own' | 'rule' }) {
  const cls = tone === 'clinic' ? 'bg-accent-light text-accent-dark'
    : tone === 'own' ? 'bg-orange-50 text-orange-800'
      : 'bg-bg-sidebar text-ink-soft'
  const words = tone === 'clinic' ? t('payRules.clinicRate') : tone === 'own' ? t('payRules.ownRate') : t('payRules.ownRule')
  return <span className={`flex-shrink-0 rounded-full px-2 py-0.5 text-xs font-bold ${cls}`} data-rule-tag={tone}>{words}</span>
}

/** "Design on all work · 10 €/tooth". */
export function StepRateSentence({ rate: r, stageLabel }: { rate: StepRateRow; stageLabel: (k: string) => string }) {
  return (
    <>
      <b>{stageLabel(r.stageKey)}</b>{' '}
      {r.workType ? t('payWords.onTypes', { types: r.workType }) : t('payRules.onAllWork')}
      {' · '}<b>{stepRateWords(r.amount, r.unit)}</b>
    </>
  )
}

/** "15.00 € per tooth for work done on all work types · on top of other pay"; hourly and monthly with their days. */
export function RuleSentence({ rule: r, optionName }: { rule: WorkerRate; optionName: (id: string) => string }) {
  const scoped = r.kind === 'hammas' || r.kind === 'too' || r.kind === 'protsent'
  const days = (r.kind === 'tund' || r.kind === 'kuu') && r.work_days && r.work_days !== '12345'
    ? r.work_days.split('').map(d => ['', ...weekdays('letter')][parseInt(d)] ?? d).join('')
    : null
  return (
    <>
      {r.label?.trim() && <b>{r.label.trim()}: </b>}
      <b>{ruleAmountWords(r)}</b>
      {scoped && <> {ruleScopeWords(r.applies_to)} {ruleTypesWords(r)}</>}
      {days && <span className="text-ink-muted"> · {days}</span>}
      {ruleFlagWords(r, optionName).map(f => <span key={f} className="text-ink-muted"> · {f}</span>)}
    </>
  )
}

/** Where a step rate pays on the same job too: both would pay. */
export function DoublePayNote({ warning, stageLabel }: { warning: DoublePay | undefined; stageLabel: (k: string) => string }) {
  if (!warning) return null
  return (
    <p className="mt-1 flex items-start gap-1.5 text-sm text-orange-800" data-double-pay>
      <AlertTriangle size={14} className="mt-0.5 flex-shrink-0" aria-hidden="true" />
      {t('payRules.doublePayHere', {
        types: warning.workTypes[0] === '*' ? t('payRules.everyWorkType') : warning.workTypes.join(', '),
        steps: warning.stageKeys.map(stageLabel).join(', '),
      })}
    </p>
  )
}
