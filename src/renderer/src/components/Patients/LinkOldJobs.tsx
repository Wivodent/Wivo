/**
 * "Link old jobs" on the patient card (Kevin's decision 1, 2026-12-01): the
 * jobs linked to nobody that carry this patient's written name. A person
 * ticks which are theirs; only those are linked (sql/166), and it is
 * recorded in the audit log. With another patient of the same name, it says
 * so. Nothing is ticked to start with.
 */
import { useMemo, useState } from 'react'
import { format, parseISO, isValid } from 'date-fns'
import { Link2, Loader2 } from 'lucide-react'
import type { Job } from '../../types/job'
import type { Patient } from '../../types/patient'
import { usePatients, useLinkPatientJobs, LinkJobsUnavailable } from '../../hooks/usePatients'
import { usePermissions } from '../../hooks/usePermissions'
import { oldJobsFor } from './linkJobs'
import { describeError } from './errors'
import { t } from '@/lib/i18n'

export function LinkOldJobs({ patient, jobs }: { patient: Patient; jobs: Job[] }) {
  const perms = usePermissions()
  const { data: patients = [] } = usePatients()
  const link = useLinkPatientJobs()
  const old = useMemo(() => oldJobsFor(patient, jobs, patients), [patient, jobs, patients])
  const [open, setOpen] = useState(false)
  const [ticked, setTicked] = useState<Set<string>>(new Set())
  const [done, setDone] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  if (!perms.can('patients.write') || !perms.can('jobs.write')) return null
  if (old.jobs.length === 0) return done ? <p className="card p-3 text-sm font-semibold text-emerald-700" role="status">{done}</p> : null

  async function submit() {
    setError(null)
    try {
      const n = await link.mutateAsync({ patientId: patient.id, jobIds: [...ticked] })
      setDone(t('patients.linkedN', { n }))
      setTicked(new Set()); setOpen(false)
    } catch (e) {
      setError(e instanceof LinkJobsUnavailable ? t('app.notAvailableYet') : describeError(e))
    }
  }
  const toggle = (id: string) => setTicked(s => { const c = new Set(s); if (c.has(id)) c.delete(id); else c.add(id); return c })

  return (
    <section className="card space-y-3 p-4" aria-label={t('patients.linkOldButton')} data-link-old-jobs>
      <div className="flex flex-wrap items-center gap-2">
        <Link2 size={14} className="text-accent" aria-hidden="true" />
        <p className="flex-1 text-sm font-semibold text-ink">{t('patients.linkOldTitle', { n: old.jobs.length })}</p>
        {!open && <button type="button" onClick={() => setOpen(true)} className="btn-ghost border border-ink-faint/30 text-xs">{t('patients.linkOldButton')}</button>}
      </div>
      {done && <p className="text-sm font-semibold text-emerald-700" role="status">{done}</p>}
      {open && (
        <>
          <p className="text-xs text-ink-muted">{t('patients.linkOldHelp')}</p>
          {old.sharedName && <p className="rounded-lg bg-amber-500/10 p-2 text-xs font-semibold text-amber-800" role="note">{t('patients.linkOldShared')}</p>}
          <ul className="space-y-1">
            {old.jobs.map(j => {
              const d = j.kuupaev ? parseISO(j.kuupaev) : null
              return (
                <li key={j.id}>
                  <label className="flex items-start gap-2 rounded-lg px-2 py-1.5 text-sm hover:bg-bg-sidebar">
                    <input type="checkbox" className="mt-0.5 h-4 w-4" checked={ticked.has(j.id)} onChange={() => toggle(j.id)} />
                    <span className="min-w-0 flex-1 break-words">
                      {[d && isValid(d) ? format(d, 'dd.MM.yyyy') : null, j.job_code, j.too, j.hambad].filter(Boolean).join(' · ')}
                    </span>
                  </label>
                </li>
              )
            })}
          </ul>
          {error && <p className="text-xs text-rose-600" role="alert">{error}</p>}
          <div className="flex flex-wrap justify-end gap-2">
            <button type="button" onClick={() => { setOpen(false); setTicked(new Set()) }} className="btn-ghost text-xs">{t('patients.cancel')}</button>
            <button type="button" disabled={ticked.size === 0 || link.isPending} onClick={() => void submit()} className="btn-primary text-xs disabled:opacity-50">
              {link.isPending && <Loader2 size={12} className="animate-spin" aria-hidden="true" />}{t('patients.linkTicked', { n: ticked.size })}
            </button>
          </div>
        </>
      )}
    </section>
  )
}
