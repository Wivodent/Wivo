/**
 * The job page's tabs (docs/WORK-STEPS-PLAN.md §14.1 7): Details ·
 * Conversation · Files · History, beside "Add revision"; the phone shows them
 * as a segmented control. Conversation carries an unread count and an @ when
 * I am mentioned; Files and History their counts. The tab chosen is kept per
 * person (this device). Arrows move between tabs, as a tab list does.
 */
import { useCallback, useSyncExternalStore } from 'react'
import { useAuth } from '@/context/AuthContext'
import { t } from '@/lib/i18n'
import { openStepThread } from '@/lib/stepThread'

export const JOB_TABS = ['details', 'conversation', 'files', 'history'] as const
export type JobTab = (typeof JOB_TABS)[number]
const isTab = (v: unknown): v is JobTab => (JOB_TABS as readonly unknown[]).includes(v)

const listeners = new Set<() => void>()
const keyOf = (user: string) => `wivo.jobTab:${user}`
const read = (key: string): JobTab => { try { const v = localStorage.getItem(key); return isTab(v) ? v : 'details' } catch { return 'details' } }

/** The tab this person last chose on a job page (Details the first time). */
export function useJobPageTab(): [JobTab, (t: JobTab) => void] {
  const { user } = useAuth()
  const key = keyOf(user?.id ?? 'anon')
  const tab = useSyncExternalStore(cb => { listeners.add(cb); return () => listeners.delete(cb) }, () => read(key), () => 'details' as JobTab)
  const set = useCallback((v: JobTab) => {
    try { localStorage.setItem(key, v) } catch { /* private window: the tab is not kept */ }
    listeners.forEach(l => l())
  }, [key])
  return [tab, set]
}

/**
 * A notice about the job's talk (sql/160): the job page opens at its
 * Conversation tab, and at the step's thread when it names one.
 */
export function showConversation(userId: string | null | undefined, jobId: string, stageId?: string) {
  try { localStorage.setItem(keyOf(userId ?? 'anon'), 'conversation') } catch { /* not kept: the tab stays */ }
  listeners.forEach(l => l())
  if (stageId) openStepThread(jobId, stageId)
}

const LABEL: Record<JobTab, Parameters<typeof t>[0]> = {
  details: 'jobTabs.details', conversation: 'jobTabs.conversation', files: 'jobTabs.files', history: 'jobTabs.history',
}

export function JobPageTabs({ tab, onTab, counts, idBase, segmented = false }: {
  tab: JobTab
  onTab: (t: JobTab) => void
  counts: { unread: number; mentions: number; files: number | null; history: number }
  /** For the panels' ids (aria-controls). */
  idBase: string
  /** The phone: one row of equal parts. */
  segmented?: boolean
}) {
  const keyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft' && e.key !== 'Home' && e.key !== 'End') return
    e.preventDefault()
    const i = JOB_TABS.indexOf(tab)
    const next = e.key === 'Home' ? 0 : e.key === 'End' ? JOB_TABS.length - 1 : (i + (e.key === 'ArrowRight' ? 1 : -1) + JOB_TABS.length) % JOB_TABS.length
    onTab(JOB_TABS[next])
    e.currentTarget.querySelector<HTMLElement>(`[data-tab="${JOB_TABS[next]}"]`)?.focus()
  }
  return (
    <div role="tablist" aria-label={t('jobTabs.label')} onKeyDown={keyDown}
      // The 2026 look (03): the tabs on the column's colour, the chosen one a white pill.
      className={segmented ? 'grid grid-cols-4 gap-1 rounded-xl bg-column p-1' : 'flex flex-wrap gap-1 rounded-xl bg-column p-1'}>
      {JOB_TABS.map(k => {
        const on = k === tab
        const n = k === 'files' ? counts.files : k === 'history' ? counts.history : k === 'conversation' ? counts.unread : null
        return (
          <button key={k} type="button" role="tab" data-tab={k} id={`${idBase}-tab-${k}`} aria-controls={`${idBase}-panel-${k}`}
            aria-selected={on} tabIndex={on ? 0 : -1} onClick={() => onTab(k)}
            className={`flex items-center justify-center gap-1.5 rounded-lg ${segmented ? 'min-h-[44px] px-1 text-sm' : 'min-h-[36px] px-3.5 text-sm'} focus:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
              on ? 'bg-bg-card font-bold text-ink shadow-card' : 'font-medium text-ink-soft hover:text-ink'}`}>
            <span className="truncate">{t(LABEL[k])}</span>
            {k === 'conversation' && counts.mentions > 0 && (
              <span className="rounded-full bg-amber-300 px-1.5 text-[11px] font-bold text-ink" aria-label={t('jobTabs.mentioned', { n: counts.mentions })}>@</span>
            )}
            {n != null && n > 0 && (
              <span className={`rounded-full px-1.5 text-[11px] font-bold tabular-nums ${k === 'conversation' ? 'bg-badge text-badge-ink' : 'bg-ink/[0.08] text-ink-soft'}`}
                aria-label={k === 'conversation' ? t('jobTabs.unread', { n }) : undefined}>
                {n}
              </span>
            )}
          </button>
        )
      })}
    </div>
  )
}
