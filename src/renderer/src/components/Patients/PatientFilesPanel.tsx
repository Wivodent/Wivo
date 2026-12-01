/**
 * The patient's files on the Details & visits tab: every file on their jobs,
 * by job, newest job first. A file opens its job (where it is downloaded,
 * with its audit entry). Files of the patient themselves, not of a job, need
 * a table of their own (docs/PLAN-PATIENT-CARD.md, migration 5).
 */
import { useMemo } from 'react'
import { useQueries } from '@tanstack/react-query'
import { format, parseISO, isValid } from 'date-fns'
import { Paperclip } from 'lucide-react'
import type { Job } from '../../types/job'
import { jobFileListQuery, fileTypeLabel } from '../Files/JobFiles'
import { PanelCard } from './PanelCard'
import { t, dateLocale } from '@/lib/i18n'

export function PatientFilesPanel({ jobs, orderRefs, onJobClick }: {
  jobs: Job[]
  orderRefs: Map<string, string>
  onJobClick: (job: Job) => void
}) {
  const sorted = useMemo(() => [...jobs].sort((a, b) => (b.kuupaev ?? '').localeCompare(a.kuupaev ?? '')), [jobs])
  const lists = useQueries({ queries: sorted.map(j => jobFileListQuery(j.id)) })
  const groups = sorted
    .map((job, i) => ({ job, files: (lists[i]?.data ?? []).filter(f => f.is_active) }))
    .filter(g => g.files.length > 0)
  const loading = lists.some(q => q.isLoading)

  return (
    <PanelCard title={t('patients.filesFromJobs')} icon={Paperclip}>
      {groups.length === 0
        ? <p className="text-sm text-ink-muted">{loading ? '…' : t('patients.noJobFiles')}</p>
        : (
          <ul className="space-y-3">
            {groups.map(({ job, files }) => {
              const d = job.kuupaev ? parseISO(job.kuupaev) : null
              return (
                <li key={job.id} className="space-y-1.5">
                  <p className="text-xs text-ink-muted">
                    {[d && isValid(d) ? format(d, 'd MMM yyyy', { locale: dateLocale }) : null, orderRefs.get(job.id), job.too].filter(Boolean).join(' · ')}
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {files.map(f => (
                      <button key={f.id} type="button" onClick={() => onJobClick(job)} title={fileTypeLabel(f.type)}
                        className="flex max-w-full items-center gap-1 rounded-lg border border-ink-faint/30 px-2 py-1 text-xs hover:bg-bg-sidebar">
                        <Paperclip size={12} aria-hidden="true" /><span className="break-all">{f.file_name}</span>
                      </button>
                    ))}
                  </div>
                </li>
              )
            })}
          </ul>
        )}
    </PanelCard>
  )
}
