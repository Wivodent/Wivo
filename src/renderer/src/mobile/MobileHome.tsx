/** Home: my jobs, all active jobs, jobs shared with us; search by code. */
import { useMemo, useState } from 'react'
import { format, isPast } from 'date-fns'
import { Search, Loader2, Plus } from 'lucide-react'
import { useJobs } from '../hooks/useJobs'
import { usePartnerJobs } from '../hooks/usePartners'
import { useAuth } from '../context/AuthContext'
import { usePermissions } from '../hooks/usePermissions'
import { usePipeline } from '../context/PipelineContext'
import { StatusPill } from '../components/ui/StatusPill'
import { phoneLists, type PhoneJobItem } from './jobLists'
import { useJobSearch, searchJobs } from '../hooks/useJobSearch'
import { normCode } from '../lib/jobSearch'
import type { Job } from '../types/job'
import { t, dateLocale } from '@/lib/i18n'
import { useJobActivity, useJobActivityLive } from '../hooks/useJobActivity'
import { JobActivityBadge } from '../components/ui/JobActivityBadge'
import type { JobActivity } from '../lib/jobActivity'
import { useFlowRows } from '../lib/jobFlow'
import { useOldJobDues, jobStepDue } from '../lib/stepDues'
import { StepDueChip } from '../components/flow/StepDue'
import { FreeStepsChip, FreeStepsList } from '../components/flow/FreeSteps'

type Tab = 'mine' | 'active' | 'shared'

export function MobileHome({ onOpen, onNew }: { onOpen: (jobId: string) => void; onNew?: () => void }) {
  const { user } = useAuth()
  // Making a job is Edit jobs, as on the desktop (the database decides in the end).
  const canCreate = usePermissions().can('jobs.write')
  const { doneStageKey } = usePipeline()
  const { data: jobs = [], isLoading } = useJobs()
  // "New activity" marks, refreshed from every device (sql/136).
  useJobActivityLive()
  const activity = useJobActivity()
  const { data: shared = [] } = usePartnerJobs('')
  const [query, setQuery] = useState('')
  const [notFound, setNotFound] = useState(false)
  // Two letters and up: the database's answer, not only the jobs loaded.
  const { data: found } = useJobSearch(query)
  const searching = query.trim().length >= 2
  const lists = useMemo(
    () => phoneLists({ jobs, shared, me: user?.id ?? '', doneStage: doneStageKey, query, found: searching ? found ?? [] : undefined }),
    [jobs, shared, user?.id, doneStageKey, query, found, searching],
  )

  // "Search" on the keyboard: an exact code opens at once (ours first, then
  // one shared with us), else the only result; nothing found is said.
  async function submit() {
    const q = query.trim()
    if (!q) return
    let own: Job[] = []
    try { own = await searchJobs(q) } catch { /* the lists below still show what is known */ }
    const exact = own.find(j => normCode(j.job_code) === normCode(q))?.id
      ?? lists.shared.find(i => normCode(i.code) === normCode(q))?.id
    const only = own.length + lists.shared.length === 1 ? (own[0]?.id ?? lists.shared[0]?.id) : undefined
    if (exact ?? only) onOpen((exact ?? only)!)
    else if (own.length === 0 && lists.shared.length === 0) setNotFound(true)
  }
  // Start where the work is: my own jobs if I have any.
  const [tab, setTab] = useState<Tab | null>(null)
  const current: Tab = tab ?? (lists.mine.length > 0 || isLoading ? 'mine' : 'active')
  const tabs: { key: Tab; label: string; n: number }[] = [
    { key: 'mine', label: t('mobile.mine'), n: lists.mine.length },
    { key: 'active', label: t('mobile.active'), n: lists.active.length },
    ...(shared.length > 0 ? [{ key: 'shared' as const, label: t('mobile.sharedWithUs'), n: lists.shared.length }] : []),
  ]
  const items = lists[current]
  // Each own job's current step date (sql/190), as on the board's card.
  const ownIds = useMemo(() => items.filter(i => i.kind === 'own').map(i => i.id), [items])
  const { data: flows } = useFlowRows(ownIds)
  const { data: oldDues } = useOldJobDues(ownIds)
  const stepDueOf = (i: PhoneJobItem) => (i.kind === 'own' && i.stage !== doneStageKey
    ? jobStepDue(i.stage, flows?.get(i.id), oldDues?.get(i.id)) : null)

  return (
    <main className="space-y-3 p-3">
      <label className="flex items-center gap-2 rounded-xl border border-ink-faint/30 bg-bg-card px-3 py-2">
        <Search size={16} className="text-ink-muted" aria-hidden="true" />
        <input type="search" value={query} onChange={e => { setQuery(e.target.value); setNotFound(false) }} inputMode="search"
          onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); void submit() } }}
          placeholder={t('mobile.searchByCode')} aria-label={t('mobile.searchByCode')}
          className="w-full bg-transparent text-base outline-none" />
      </label>
      {canCreate && onNew && (
        <button type="button" onClick={onNew} className="btn-primary flex w-full items-center justify-center gap-2 py-3 text-base">
          <Plus size={18} aria-hidden="true" /> {t('mobile.newJob')}
        </button>
      )}
      {notFound && <p role="alert" className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{t('mobile.noJobFound', { q: query.trim() })}</p>}
      {/* Open steps I may take (sql/213), with my pay for each. */}
      <FreeStepsList jobs={jobs} onOpenJob={onOpen} />

      <div role="tablist" className="board-tabs flex gap-1 rounded-xl bg-bg-sidebar p-1">
        {tabs.map(tb => (
          <button key={tb.key} type="button" role="tab" aria-selected={current === tb.key} onClick={() => setTab(tb.key)}
            className={`flex-1 rounded-lg px-2 py-1.5 text-sm font-medium ${current === tb.key ? 'bg-bg-card text-ink shadow-sm' : 'text-ink-muted'}`}>
            {tb.label} <span className="text-xs text-ink-muted">{tb.n}</span>
          </button>
        ))}
      </div>

      {isLoading ? (
        <div className="grid place-items-center py-10"><Loader2 className="animate-spin text-page-muted" /></div>
      ) : items.length === 0 ? (
        <p className="py-10 text-center text-sm text-page-muted">{query ? t('mobile.nothingFound') : t('mobile.noJobs')}</p>
      ) : (
        <ul className="space-y-2">
          {items.map(i => <JobRow key={`${i.kind}:${i.id}`} item={i} activity={i.kind === 'own' ? activity.get(i.id) : undefined}
            stepDue={stepDueOf(i)} onOpen={() => onOpen(i.id)} />)}
        </ul>
      )}
    </main>
  )
}

function JobRow({ item, activity, stepDue, onOpen }: {
  item: PhoneJobItem; activity?: JobActivity; stepDue?: { stageKey: string; at: string } | null; onOpen: () => void
}) {
  const { stageMap } = usePipeline()
  const due = item.due ? new Date(item.due) : null
  return (
    <li>
      <button type="button" onClick={onOpen} className="w-full rounded-xl border border-ink-faint/20 bg-bg-card px-3 py-2.5 text-left active:bg-bg-sidebar">
        <div className="flex items-center gap-2">
          <span className="font-mono text-xs text-ink-muted">{item.code ?? '—'}</span>
          {/* As on the board's card: the orange hand chip just left of the "new" count. */}
          {item.kind === 'own' && <FreeStepsChip jobId={item.id} size="lg" />}
          <JobActivityBadge activity={activity} size="lg" />
          <span className="ml-auto">
            {/* A shared job can sit in a stage only its owner has. */}
            {stageMap[item.stage] ? <StatusPill status={item.stage} /> : <span className="text-xs text-ink-soft">{item.stage}</span>}
          </span>
        </div>
        <div className="mt-0.5 truncate text-sm font-semibold">{item.title}</div>
        <div className="flex items-center gap-2 text-xs text-ink-muted">
          <span className="truncate">{item.work ?? '—'}</span>
          {due && (
            <span className={`ml-auto shrink-0 ${isPast(due) ? 'font-semibold text-rose-500' : ''}`}>
              {format(due, 'd MMM HH:mm', { locale: dateLocale })}
            </span>
          )}
        </div>
        {stepDue && (
          <div className="mt-1">
            <StepDueChip step={stageMap[stepDue.stageKey]?.label ?? stepDue.stageKey} at={stepDue.at} now={new Date()} />
          </div>
        )}
      </button>
    </li>
  )
}
