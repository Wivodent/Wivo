/**
 * Quick jobs (must-have 7): one click fills a common case, for one jaw or
 * both, and every item it makes stays editable. All-on-4 and All-on-6 are a
 * multi-unit bar on four / six implants.
 */
import { useState } from 'react'
import { QUICK_JOBS, quickJobSteps, quickJobNeedsTeeth, type Arch, type QuickJob } from '@shared/case'
import { WivoIcon, type IconKey } from '@/components/icons/WivoIcon'
import { FOCUS_RING } from '../wizardTheme'
import { t } from '@/lib/i18n'
import type { CaseEditor } from './useCaseEditor'

const QUICK: Record<QuickJob, { icon: IconKey; key: Parameters<typeof t>[0] }> = {
  all_on_4: { icon: 'bar', key: 'quickJob.allOn4' },
  all_on_6: { icon: 'bar', key: 'quickJob.allOn6' },
  full_denture: { icon: 'denture_full', key: 'case.r.denture_full' },
  partial_denture: { icon: 'denture_partial', key: 'case.r.denture_partial' },
  night_guard: { icon: 'guard', key: 'case.r.night_guard' },
  splint: { icon: 'guard', key: 'case.r.splint' },
  surgical_guide: { icon: 'surgical_guide', key: 'case.r.surgical_guide' },
  wax_up: { icon: 'wax_up', key: 'case.r.wax_up' },
  tray: { icon: 'tray', key: 'case.r.tray' },
  smile_design: { icon: 'veneer', key: 'case.r.smile_design' },
}

export function QuickJobs({ editor }: { editor: CaseEditor }) {
  const [open, setOpen] = useState<QuickJob | null>(null)
  const run = (job: QuickJob, arches: Arch[]) => {
    editor.applyMany(quickJobSteps(job, arches, editor.selection, editor.kase.missing, editor.chart.row))
    setOpen(null)
  }
  return (
    <div className="flex flex-col gap-2">
      <h3 className="text-base font-bold text-ink">{t('quickJob.title')}</h3>
      <div className="flex flex-wrap gap-2">
        {QUICK_JOBS.map(job => {
          const needs = quickJobNeedsTeeth(job) && editor.selection.length === 0 && editor.kase.missing.length === 0
          return (
            <div key={job} className="relative">
              <button type="button" disabled={needs} aria-expanded={open === job}
                title={needs ? t('quickJob.needsTeeth') : undefined}
                onClick={() => setOpen(o => (o === job ? null : job))}
                className={`min-h-[40px] px-3 rounded-xl border text-[15px] flex items-center gap-1.5 disabled:opacity-40 ${FOCUS_RING} ${
                  open === job ? 'border-2 border-accent bg-accent/10 text-ink font-semibold' : 'border-ink-faint/40 bg-bg-card text-ink-soft hover:text-ink'}`}>
                <WivoIcon name={QUICK[job].icon} size={18} /> {t(QUICK[job].key)}
              </button>
              {open === job && (
                <div role="group" aria-label={t('quickJob.whichJaw')} className="absolute z-30 mt-1 card p-1.5 flex gap-1 shadow-panel"
                  onKeyDown={e => { if (e.key === 'Escape') setOpen(null) }}>
                  {([['upper'], ['lower'], ['upper', 'lower']] as Arch[][]).map(a => (
                    <button key={a.join()} type="button" autoFocus={a.length === 1 && a[0] === 'upper'} onClick={() => run(job, a)}
                      className={`min-h-[38px] px-3 rounded-lg text-sm font-semibold text-ink hover:bg-bg-sidebar whitespace-nowrap ${FOCUS_RING}`}>
                      {a.length === 2 ? t('wizard.bothJaws') : a[0] === 'upper' ? t('wizard.upperJaw') : t('wizard.lowerJaw')}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}
