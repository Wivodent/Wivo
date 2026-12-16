/**
 * Jobs: my jobs, all active jobs, jobs shared with us; search by code. Opened
 * from a Today tile (`due`), it lists what that tile counted.
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import { format, isPast } from 'date-fns'
import { Search, Loader2, X } from 'lucide-react'
import { useJobs } from '../hooks/useJobs'
import { usePartnerJobs } from '../hooks/usePartners'
import { useAuth } from '../context/AuthContext'
import { usePermissions } from '../hooks/usePermissions'
import { usePipeline } from '../context/PipelineContext'
import { StatusPill } from '../components/ui/StatusPill'
import { phoneLists, type PhoneJobItem } from './jobLists'
import { countsWholeClinic, dueCounts, scopedJobs } from './mySteps'
import { useMySteps } from './useMySteps'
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
import { FreeStepsChip } from '../components/flow/FreeSteps'

type Tab = 'mine' | 'active' | 'shared'

export function MobileJobs({ onOpen, due, search = false, onClearDue }: {
  onOpen: (jobId: string) => void
  due?: 'today' | 'overdue'
  /** Opened from the menu's search: the field is ready to type in. */
  search?: boolean
  onClearDue: () => void
}) {
  const { user } = useAuth()
  const perms = usePermissions()
  const { doneStageKey } = usePipeline()
  const { data: jobs = [], isLoading } = useJobs()
  // "New activity" marks, refreshed from every device (sql/136).
  useJobActivityLive()
  const activity = useJobActivity()
  const { data: shared = [] } = usePartnerJobs('')
  const [query, setQuery] = useState('')
  const [notFound, setNotFound] = useState(false)
  const field = useRef<HTMLInputElement>(null)
  useEffect(() => { if (search) field.current?.focus() }, [search])
  // Two letters and up: the database's answer, not only the jobs loaded.
  const { data: found } = useJobSearch(query)
  const searching = query.trim().length >= 2
  const lists = useMemo(
    () => phoneLists({ jobs, shared, me: user?.id ?? '', doneStage: doneStageKey, query, found: searching ? found ?? [] : undefined }),
    [jobs, shared, user?.id, doneStageKey, query, found, searching],
  )
  const { stages } = useMySteps(jobs, doneStageKey)
  const all = countsWholeClinic(perms)
  const dueItems = useMemo((): PhoneJobItem[] | null => {
    if (!due || query.trim()) return null
    const counts = dueCounts(scopedJobs(jobs, { all, me: user?.id ?? '', stages }), new Date(), doneStageKey)
    const ids = due === 'today' ? counts.dueTodayIds : counts.overdueIds
    return ids.flatMap(id => jobs.filter(j => j.id === id)).map(j => ({
      kind: 'own', id: j.id, code: j.job_code ?? null, title: j.patsient || '—', work: j.too, stage: j.status, due: j.valmis_aeg,
    }))
  }, [due, query, jobs, all, user?.id, stages, doneStageKey])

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
  const items = dueItems ?? lists[current]
  // Each own job's current step date (sql/190), as on the board's card.
  const ownIds = useMemo(() => items.filter(i => i.kind === 'own').map(i => i.id), [items])
  const { data: flows } = useFlowRows(ownIds)
  const { data: oldDues } = useOldJobDues(ownIds)
  const stepDueOf = (i: PhoneJobItem) => (i.kind === 'own' && i.stage !== doneStageKey
    ? jobStepDue(i.stage, flows?.get(i.id), oldDues?.get(i.id)) : null)

  return (
    <main className="mx-auto max-w-xl space-y-3 px-4 pb-10 pt-3">
      <h1 className="text-[26px] font-bold leading-tight tracking-tight text-page-ink">{t('phone.menu.jobs')}</h1>
      <label className="phone-row flex min-h-[50px] items-center gap-2.5 rounded-2xl px-4 focus-within:ring-2 focus-within:ring-accent">
        <Search size={20} className="text-ink-muted" aria-hidden="true" />
        <input ref={field} type="search" value={query} onChange={e => { setQuery(e.target.value); setNotFound(false) }} inputMode="search"
          onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); void submit() } }}
          placeholder={t('mobile.searchByCode')} aria-label={t('mobile.searchByCode')}
          className="w-full bg-transparent text-base text-ink outline-none" />
      </label>
      {notFound && <p role="alert" className="rounded-2xl bg-red-50 px-3 py-2 text-sm text-red-700">{t('mobile.noJobFound', { q: query.trim() })}</p>}

      {dueItems ? (
        <button type="button" onClick={onClearDue} data-phone-due-filter={due} aria-label={t('phone.jobs.clearFilter')}
          className="flex min-h-[44px] items-center gap-2 rounded-full bg-seg px-4 text-sm font-semibold text-seg-ink">
          {t(due === 'overdue' ? 'phone.jobs.filterOverdue' : 'phone.jobs.filterDueToday')}
          <span className="tabular-nums">{dueItems.length}</span>
          <X size={18} aria-hidden="true" />
        </button>
      ) : (
        <div role="tablist" className="phone-row flex gap-1 rounded-2xl p-1">
          {tabs.map(tb => (
            <button key={tb.key} type="button" role="tab" aria-selected={current === tb.key} onClick={() => setTab(tb.key)}
              className={`min-h-[44px] flex-1 rounded-xl px-2 text-sm font-semibold ${current === tb.key ? 'bg-seg text-seg-ink' : 'text-ink-soft'}`}>
              {tb.label} <span className="text-xs font-medium tabular-nums">{tb.n}</span>
            </button>
          ))}
        </div>
      )}

      {isLoading ? (
        <div className="grid place-items-center py-10"><Loader2 className="animate-spin text-page-muted" /></div>
      ) : items.length === 0 ? (
        <p className="py-10 text-center text-sm text-page-muted">{query ? t('mobile.nothingFound') : t('mobile.noJobs')}</p>
      ) : (
        <ul className="space-y-2.5">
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
      <button type="button" onClick={onOpen} className="phone-row w-full rounded-2xl px-4 py-3 text-left">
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
        <div className="mt-0.5 truncate text-[16px] font-bold text-ink">{item.title}</div>
        <div className="flex items-center gap-2 text-[13px] text-ink-soft">
          <span className="truncate">{item.work ?? '—'}</span>
          {due && (
            <span className={`ml-auto shrink-0 ${isPast(due) ? 'font-semibold text-red-700' : ''}`}>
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
