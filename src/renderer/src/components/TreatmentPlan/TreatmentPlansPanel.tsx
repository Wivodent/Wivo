/**
 * The patient card's Treatment plans panel, on Details & visits
 * (docs/PLAN-TREATMENT-PLAN.md 8.1; PLAN-PATIENT-CARD's "Treatment plans"
 * block): each plan with its version, status and options with their totals,
 * the chosen one marked, the deposit; a click opens it in the builder.
 * Health data (Art. 9): the panel is marked sensitive.
 */
import { ClipboardList, Plus } from 'lucide-react'
import { format, isValid, parseISO } from 'date-fns'
import { optionTotals } from '@shared/plan'
import type { Patient } from '../../types/patient'
import { PlansNotAvailable, usePatientPlans } from '../../hooks/useTreatmentPlans'
import { PanelCard } from '../Patients/PanelCard'
import { draftFromRows } from './planDraft'
import { STATUS_LABEL, eur } from './PlanBuilder'
import { t, dateLocale } from '@/lib/i18n'

const day = (s: string | null | undefined): string => {
  const d = s ? parseISO(s) : null
  return d && isValid(d) ? format(d, 'd MMM yyyy', { locale: dateLocale }) : ''
}

export function TreatmentPlansPanel({ patient, onOpen, onNew }: {
  patient: Patient
  onOpen: (planId: string) => void
  /** Absent without treatment_plans.write. */
  onNew?: () => void
}) {
  const { data, isLoading, error } = usePatientPlans(patient.id)

  return (
    <PanelCard title={t('plan.plansPanel')} icon={ClipboardList} sensitive
      action={onNew && (
        <button type="button" onClick={onNew} className="flex items-center gap-1 text-xs font-semibold text-accent hover:underline">
          <Plus size={12} /> {t('plan.newPlan')}
        </button>
      )}>
      {error instanceof PlansNotAvailable
        ? <p className="text-sm text-ink-muted">{t('app.notAvailableYet')}</p>
        : error
          ? <p className="text-sm text-ink-muted">{t('plan.loadFailed')}</p>
          : isLoading
            ? <p className="text-sm text-ink-muted">{t('plan.loading')}</p>
            : !data?.plans.length
              ? <p className="text-sm text-ink-muted">{t('plan.noPlans')}</p>
              : (
                <ul className="space-y-2" data-plan-list>
                  {data.plans.map(row => {
                    const plan = draftFromRows(row, data.options, data.items)
                    return (
                      <li key={row.id}>
                        <button type="button" onClick={() => onOpen(row.id)}
                          className="w-full rounded-xl border border-ink-faint/20 p-3 text-left hover:bg-bg-sidebar">
                          <span className="flex flex-wrap items-baseline justify-between gap-2">
                            <span className="min-w-0 break-words font-semibold text-ink">
                              {row.title || t('plan.title')} <span className="font-normal text-ink-muted">· {t('plan.version', { n: row.version })}</span>
                            </span>
                            <span className="shrink-0 rounded-full bg-ink-faint/15 px-2 py-0.5 text-xs font-semibold text-ink-soft">{STATUS_LABEL(row.status)}</span>
                          </span>
                          <span className="block text-xs text-ink-muted">{day(row.created_at)}</span>
                          <span className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-sm">
                            {plan.options.map(o => (
                              <span key={o.id} className={`tabular-nums ${row.chosen_option_id === o.id ? 'font-bold text-ink' : 'text-ink-soft'}`}>
                                {t('plan.optionLabel', { label: o.label })}: {eur(optionTotals(o).total)}
                                {row.chosen_option_id === o.id && ` · ${t('plan.chosen')}`}
                              </span>
                            ))}
                          </span>
                          {row.deposit !== null && Number(row.deposit) > 0 && (
                            <span className="block text-xs text-ink-muted">{t('plan.deposit', { amount: eur(Number(row.deposit)) })}</span>
                          )}
                        </button>
                      </li>
                    )
                  })}
                </ul>
              )}
    </PanelCard>
  )
}
