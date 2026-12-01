/** The patient card's two tabs (the boards PatientMouth and PatientInfo, Kevin 2026-12-01). */
import { t } from '@/lib/i18n'

export type PatientTab = 'mouth' | 'details'

/** The card's two tabs, on white so they read on any page colour. */
export function PatientTabs({ tab, onTab }: { tab: PatientTab; onTab: (t: PatientTab) => void }) {
  const item = (key: PatientTab, label: string) => (
    <button key={key} type="button" role="tab" id={`patient-tab-${key}-btn`} aria-controls={`patient-tab-${key}`}
      aria-selected={tab === key} onClick={() => onTab(key)}
      className={`min-h-[40px] rounded-lg px-4 text-sm ${tab === key ? 'bg-accent font-bold text-white' : 'font-semibold text-ink-soft hover:bg-bg-sidebar'}`}>
      {label}
    </button>
  )
  return (
    <div role="tablist" aria-label={t('patients.tabsLabel')} className="inline-flex flex-wrap gap-1 rounded-xl bg-bg-card p-1 shadow-card">
      {item('mouth', t('patients.tabMouth'))}
      {item('details', t('patients.tabDetails'))}
    </div>
  )
}
