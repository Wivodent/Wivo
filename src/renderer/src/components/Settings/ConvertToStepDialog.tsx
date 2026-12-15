/**
 * Convert to step (2.3.2, docs/WORK-STEPS-PLAN.md §2.5, sql/155).
 *
 * For a work type that is really a production step — Dentiks' "Ceramic
 * Glazing" — so that one tooth stays one restoration and the step is paid on
 * its own. One click does, in one database transaction:
 *   - a step of this name joins the clinic's steps (before the last one);
 *   - the work type is archived: gone from new jobs, kept on old ones;
 *   - the people's per-tooth / per-job rules naming it become step rates;
 *   - its customer price becomes an option on the work types chosen here;
 *   - the step is added to the workflows chosen here.
 * The dialog says all of that before anything happens.
 */
import { useMemo, useState } from 'react'
import { Layers } from 'lucide-react'
import { t } from '@/lib/i18n'
import type { WorkType } from '../../config/workTypes'
import { useWorkTypes } from '../../stores/useSettings'
import { useWorkflowTemplates } from '../../hooks/useWorkflowTemplates'
import { useWorkerRates } from '../../hooks/useWorkerPay'
import { useConvertToStep } from '../../hooks/useStepPay'
import { ruleWorkTypes } from '@shared/workflow/stepPay'
import { describeError } from '../Patients/errors'
import { Layer } from '../ui/Layer'

export function ConvertToStepDialog({ type, onClose }: { type: WorkType; onClose: () => void }) {
  const wt = useWorkTypes()
  const { data: templates = [] } = useWorkflowTemplates()
  const { data: rates = [] } = useWorkerRates()
  const convert = useConvertToStep()
  const [label, setLabel] = useState(type.nimi)
  const [picked, setPicked] = useState<string[]>([])
  const [optionTypes, setOptionTypes] = useState<string[]>([])
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<{ rules: number; rates: number; templates: number } | null>(null)

  const others = wt.types.filter(x => x.nimi !== type.nimi && !x.arhiivis)
  const workflows = templates.filter(x => !x.isDefault && !x.archived)
  const rules = useMemo(() => rates.filter(r =>
    (r.kind === 'hammas' || r.kind === 'too') && !(r.option_key ?? '').trim()
    && ruleWorkTypes(r).some(n => n.trim().toLowerCase() === type.nimi.trim().toLowerCase())), [rates, type.nimi])
  const people = new Set(rules.map(r => r.profile_id)).size

  async function go() {
    setError(null)
    try {
      const r = await convert.mutateAsync({
        type: type.nimi, label: label.trim(), templates: picked, optionTypes,
        groupName: t('convertStep.groupName'),
      })
      setResult({ rules: r.rules, rates: r.rates, templates: r.templates })
    } catch (e) { setError(describeError(e)) }
  }

  const toggle = (list: string[], v: string) => (list.includes(v) ? list.filter(x => x !== v) : [...list, v])

  return (
    <Layer>
      <div className="fixed inset-0 z-modal flex items-center justify-center bg-black/40 p-4" onClick={() => !convert.isPending && onClose()}>
        <div role="dialog" aria-modal="true" aria-labelledby="convert-step-title" onClick={e => e.stopPropagation()}
          className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl bg-bg-card p-6 shadow-panel space-y-4">
          <div className="flex items-start gap-3">
            <Layers size={20} className="mt-0.5 text-accent flex-shrink-0" aria-hidden="true" />
            <div>
              <h2 id="convert-step-title" className="type-card text-ink">{t('convertStep.title', { name: type.nimi })}</h2>
              <p className="text-sm text-ink-muted mt-1">{t('convertStep.why')}</p>
            </div>
          </div>

          {result ? (
            <>
              <p className="text-[15px] text-ink">{t('convertStep.done', { rates: result.rates, templates: result.templates })}</p>
              <div className="flex justify-end">
                <button type="button" onClick={onClose} className="btn-primary min-h-[42px] px-5 font-bold">{t('convertStep.close')}</button>
              </div>
            </>
          ) : (
            <>
              <label className="block">
                <span className="text-sm font-semibold text-ink">{t('convertStep.stepName')}</span>
                <input value={label} onChange={e => setLabel(e.target.value)} maxLength={60} className="input mt-1 h-[42px]" />
              </label>

              <div className="rows text-[15px] text-ink">
                <p className="py-2.5">{t('convertStep.archived')}</p>
                <p className="py-2.5">
                  {rules.length === 0 ? t('convertStep.noRules') : t('convertStep.rules', { n: rules.length, people })}
                </p>
              </div>

              {type.hind != null && others.length > 0 && (
                <fieldset>
                  <legend className="text-sm font-semibold text-ink">{t('convertStep.priceAsOption', { price: type.hind.toFixed(2) })}</legend>
                  <p className="text-sm text-ink-muted mb-2">{t('convertStep.priceAsOptionHelp')}</p>
                  <div className="flex flex-wrap gap-1.5">
                    {others.map(o => (
                      <button key={o.nimi} type="button" aria-pressed={optionTypes.includes(o.nimi)}
                        onClick={() => setOptionTypes(l => toggle(l, o.nimi))}
                        className={`text-sm px-2.5 py-1 rounded-lg border ${optionTypes.includes(o.nimi)
                          ? 'border-accent bg-accent-light text-accent-dark font-semibold' : 'border-ink-faint/30 text-ink-soft'}`}>
                        {o.nimi}
                      </button>
                    ))}
                  </div>
                </fieldset>
              )}

              {workflows.length > 0 && (
                <fieldset>
                  <legend className="text-sm font-semibold text-ink">{t('convertStep.addToWorkflows')}</legend>
                  <p className="text-sm text-ink-muted mb-2">{t('convertStep.addToWorkflowsHelp')}</p>
                  <div className="rows">
                    {workflows.map(w => (
                      <label key={w.id} className="flex items-center gap-2.5 py-2 text-[15px] text-ink">
                        <input type="checkbox" checked={picked.includes(w.id)} onChange={() => setPicked(l => toggle(l, w.id))}
                          className="accent-accent w-4 h-4" />
                        {w.name}
                      </label>
                    ))}
                  </div>
                </fieldset>
              )}

              {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
              <div className="flex justify-end gap-3 pt-1">
                <button type="button" onClick={onClose} disabled={convert.isPending} className="btn-ghost min-h-[42px]">{t('payRules.cancel')}</button>
                <button type="button" onClick={() => void go()} disabled={convert.isPending || !label.trim()}
                  className="btn-primary min-h-[42px] px-5 font-bold disabled:opacity-50">{t('convertStep.confirm')}</button>
              </div>
            </>
          )}
        </div>
      </div>
    </Layer>
  )
}
