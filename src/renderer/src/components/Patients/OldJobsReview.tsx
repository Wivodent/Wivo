/**
 * The patient list's old jobs that are linked to no patient, by written name
 * (Kevin's decision 1, 2026-12-01). It replaces the bulk "link to patients",
 * which merged everyone of the same name into one record. Nothing is linked
 * from here:
 * - one patient with that name: open them, and tick on their card;
 * - none: make a patient of that name, then tick on the new card;
 * - two or more: left unlinked; open each and decide there.
 */
import { X } from 'lucide-react'
import type { Patient } from '../../types/patient'
import type { LinkGroup } from './linkJobs'
import { t } from '@/lib/i18n'
import { Layer } from '../ui/Layer'

export function OldJobsReview({ groups, onOpen, onMake, making, onClose }: {
  groups: LinkGroup<Pick<Patient, 'id' | 'nimi' | 'synniaeg'>>[]
  onOpen: (patientId: string) => void
  onMake: (name: string) => void
  making: boolean
  onClose: () => void
}) {
  return (
    <Layer>
      <div role="dialog" aria-modal="true" aria-labelledby="old-jobs-h" className="fixed inset-0 z-modal flex items-center justify-center bg-black/30 p-4" onMouseDown={e => { if (e.target === e.currentTarget) onClose() }}>
        <div className="card flex max-h-[85vh] w-full max-w-2xl flex-col gap-3 p-5" data-old-jobs-review>
          <div className="flex items-start gap-2">
            <h2 id="old-jobs-h" className="flex-1 type-card text-ink">{t('patients.oldJobsTitle')}</h2>
            <button type="button" onClick={onClose} aria-label={t('patients.close')} className="rounded-lg p-1.5 text-ink-muted hover:bg-bg-sidebar"><X size={16} aria-hidden="true" /></button>
          </div>
          <p className="text-sm text-ink-muted">{t('patients.oldJobsHelp')}</p>
          <ul className="min-h-0 flex-1 space-y-2 overflow-y-auto">
            {groups.map(g => (
              <li key={g.name} className="rounded-xl border border-ink-faint/20 p-3" data-kind={g.kind}>
                <p className="font-semibold text-ink break-words">{g.name}</p>
                <p className="text-xs text-ink-muted">
                  {g.kind === 'one' ? t('patients.oldJobsOne', { n: g.jobs.length })
                    : g.kind === 'none' ? t('patients.oldJobsNone', { n: g.jobs.length })
                    : t('patients.oldJobsMany', { n: g.jobs.length, k: g.candidates.length })}
                </p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {g.kind === 'none'
                    ? <button type="button" disabled={making} onClick={() => onMake(g.name)} className="btn-ghost border border-ink-faint/30 text-xs disabled:opacity-50">{t('patients.makePatient')}</button>
                    : g.candidates.map(c => (
                        <button key={c.id} type="button" onClick={() => onOpen(c.id)} className="btn-ghost border border-ink-faint/30 text-xs">{t('patients.openToLink', { name: g.candidates.length > 1 && c.synniaeg ? `${c.nimi} (${c.synniaeg.split('-').reverse().join('.')})` : c.nimi })}</button>
                      ))}
                </div>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </Layer>
  )
}
