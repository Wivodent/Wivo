/** My jobs: every job where I have a step, grouped Now / Next / Done today. */
import { useMemo } from 'react'
import { format, isPast } from 'date-fns'
import { Loader2 } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { usePipeline } from '../context/PipelineContext'
import { useJobs } from '../hooks/useJobs'
import { myJobGroups, stepWork, type MyJobRow } from './mySteps'
import { useMySteps } from './useMySteps'
import { teethText } from './MobileToday'
import { t, dateLocale } from '@/lib/i18n'

export function MobileMyJobs({ onOpen }: { onOpen: (jobId: string) => void }) {
  const { user } = useAuth()
  const { doneStageKey } = usePipeline()
  const { data: jobs = [], isLoading } = useJobs()
  const { stages, loading } = useMySteps(jobs, doneStageKey)
  const groups = useMemo(() => myJobGroups(jobs, stages, user?.id ?? '', new Date(), doneStageKey), [jobs, stages, user?.id, doneStageKey])
  const sections = [
    { key: 'now', label: t('phone.my.now'), rows: groups.now },
    { key: 'next', label: t('phone.my.next'), rows: groups.next },
    { key: 'doneToday', label: t('phone.my.doneToday'), rows: groups.doneToday },
  ].filter(s => s.rows.length > 0)

  return (
    <main className="mx-auto max-w-xl space-y-5 px-4 pb-10 pt-3" data-phone-my-jobs>
      <h1 className="text-[26px] font-bold leading-tight tracking-tight text-page-ink">{t('phone.menu.myJobs')}</h1>
      {isLoading || (loading && sections.length === 0) ? (
        <div className="grid place-items-center py-10"><Loader2 className="animate-spin text-page-muted" aria-hidden="true" /></div>
      ) : sections.length === 0 ? (
        <p className="py-10 text-center text-sm text-page-muted">{t('phone.my.empty')}</p>
      ) : sections.map(s => (
        <section key={s.key} data-phone-group={s.key}>
          <h2 className="mb-2 flex items-baseline gap-2 text-[17px] font-bold text-page-ink">
            {s.label} <span className="text-sm font-semibold text-page-muted tabular-nums">{s.rows.length}</span>
          </h2>
          <ul className="space-y-2.5">
            {s.rows.map(row => <Row key={row.job.id} row={row} done={s.key === 'doneToday'} onOpen={() => onOpen(row.job.id)} />)}
          </ul>
        </section>
      ))}
    </main>
  )
}

function Row({ row, done, onOpen }: { row: MyJobRow; done: boolean; onOpen: () => void }) {
  const { stageMap } = usePipeline()
  const due = row.job.valmis_aeg ? new Date(row.job.valmis_aeg) : null
  const late = !done && !!due && isPast(due)
  return (
    <li>
      <button type="button" onClick={onOpen} className="phone-row w-full rounded-2xl px-4 py-3 text-left">
        <span className="flex items-baseline gap-2">
          <span className="min-w-0 flex-1 truncate text-[16px] font-bold text-ink">{row.job.patsient || '—'}</span>
          {due && (
            <span className={`flex-shrink-0 text-[12px] ${late ? 'font-bold text-red-700' : 'text-ink-muted'}`}>
              {format(due, 'd MMM HH:mm', { locale: dateLocale })}
            </span>
          )}
        </span>
        <span className="block font-mono text-[11px] text-ink-muted">{row.job.job_code ?? '—'}</span>
        {row.nodes.map(n => {
          const { work, teeth } = stepWork(row.job, n.itemIds)
          return (
            <span key={n.id} className="mt-1.5 flex items-baseline gap-2 text-[13px]">
              <span className="flex-shrink-0 rounded-full bg-accent/10 px-2 py-0.5 font-semibold text-accent-dark">{stageMap[n.stageKey]?.label ?? n.stageKey}</span>
              <span className="min-w-0 truncate text-ink-soft">{[work, teethText(teeth)].filter(Boolean).join(' · ')}</span>
            </span>
          )
        })}
      </button>
    </li>
  )
}
