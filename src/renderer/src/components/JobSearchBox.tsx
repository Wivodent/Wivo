import { useCallback, useEffect, useRef, useState } from 'react'
import { Search, Loader2 } from 'lucide-react'
import { useJobSearch, searchJobs } from '../hooks/useJobSearch'
import { pickJobForSearch } from '../lib/jobSearch'
import { StatusPill } from './ui/StatusPill'
import { Floating } from './ui/Layer'
import type { Job } from '../types/job'
import { t } from '@/lib/i18n'

interface Notice {
  tone: 'error' | 'info'
  text: string
}

/**
 * The top bar's search box. Typing still filters the view behind it, as it
 * always did; below the box, the DATABASE's answer (lib/jobSearch) — the exact
 * code first — so a job outside the dates on screen is one click away. Enter
 * opens the exact code at once, or the only result; nothing found is said.
 */
export function JobSearchBox({ value, onChange, onOpenJob }: {
  value: string
  onChange: (v: string) => void
  onOpenJob: (job: Job) => void
}) {
  const [open, setOpen] = useState(false)
  const [notice, setNotice] = useState<Notice | null>(null)
  const [busy, setBusy] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLInputElement>(null)
  // Ctrl K (Cmd K on a Mac) from anywhere: the search (the 2026 look).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        input.current?.focus()
        input.current?.select()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
  const { data: results = [], isFetching } = useJobSearch(value)
  const showList = open && value.trim().length >= 2 && results.length > 0 && !notice

  const close = useCallback(() => { setOpen(false); setNotice(null) }, [])
  const openJob = (job: Job) => {
    setOpen(false); setNotice(null)
    onOpenJob(job)
  }

  async function submit() {
    if (!value.trim() || busy) return
    setBusy(true)
    try {
      // Asked afresh: the list below may still be the answer to fewer letters.
      const pick = pickJobForSearch(await searchJobs(value), value)
      if (!pick) return
      if (pick.kind === 'job') openJob(pick.job)
      else if (pick.kind === 'none') setNotice({ tone: 'error', text: t('topBar.noJobFound', { q: value.trim() }) })
      else setNotice({ tone: 'info', text: t('topBar.manyJobsFound', { count: pick.count }) })
    } catch {
      setNotice({ tone: 'error', text: t('topBar.searchFailed') })
    } finally {
      setBusy(false)
    }
  }

  return (
    <div
      ref={box}
      className="relative w-full max-w-[520px]"
      onBlur={e => {
        const to = e.relatedTarget as Element | null
        // The results are drawn at the body's level (ui/Layer): a click on one is still inside the search.
        if (!box.current?.contains(to) && !to?.closest?.('[data-search-results]')) { setOpen(false); setNotice(null) }
      }}
    >
      <Search size={17} className="absolute left-4 top-1/2 -translate-y-1/2 text-ink-muted" aria-hidden="true" />
      <input
        ref={input}
        value={value}
        onChange={e => { onChange(e.target.value); setNotice(null); setOpen(true) }}
        onFocus={() => setOpen(true)}
        onKeyDown={e => {
          if (e.key === 'Enter') void submit()
          else if (e.key === 'Escape') { setOpen(false); setNotice(null) }
        }}
        placeholder={t('topBar.searchPatientsJobs')}
        aria-label={t('topBar.searchPatientsJobs')}
        aria-keyshortcuts="Control+K"
        aria-describedby={notice ? 'topbar-search-notice' : undefined}
        // A white pill of its own on the page with a soft shadow (Overview v2, 12-search).
        className="w-full h-11 pl-11 pr-16 text-sm bg-bg-card border border-line rounded-full text-ink placeholder:text-ink-muted shadow-[0_6px_18px_-8px_rgba(27,33,64,0.18),0_1px_2px_rgba(27,33,64,0.04)] focus:outline-none focus:ring-2 focus:ring-accent/30 focus:border-accent transition-colors duration-150"
      />
      {(busy || (isFetching && open)) ? (
        <Loader2 size={15} className="absolute right-4 top-1/2 -translate-y-1/2 text-ink-muted animate-spin" aria-hidden="true" />
      ) : !value && (
        <kbd className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 rounded-full border border-line bg-bg-sidebar px-2 py-0.5 font-sans text-[11px] font-semibold text-ink-muted" aria-hidden="true">
          {t('topBar.searchShortcut')}
        </kbd>
      )}

      <Floating anchor={box} open={!!notice} onClose={close} placement="bottom-start" offset={4} matchWidth data="search-notice">
        {notice && (
          <p
            id="topbar-search-notice"
            role={notice.tone === 'error' ? 'alert' : 'status'}
            className={`rounded-lg border px-3 py-2 text-xs shadow-lg ${
              notice.tone === 'error'
                ? 'bg-red-50 border-red-200 text-red-800'
                : 'bg-bg-card border-ink-faint/30 text-ink-muted'
            }`}
          >
            {notice.text}
          </p>
        )}
      </Floating>

      <Floating anchor={box} open={showList} onClose={close} placement="bottom-start" offset={4} matchWidth data="search-results">
        <ul
          aria-label={t('topBar.searchResults')}
          className="max-h-[60vh] overflow-y-auto rounded-lg border border-ink-faint/30 bg-bg-card shadow-lg py-1"
        >
          {results.map(job => (
            <li key={job.id}>
              <button
                type="button"
                onClick={() => openJob(job)}
                className="w-full flex items-center gap-2 px-3 py-1.5 text-left text-xs hover:bg-bg-sidebar focus:bg-bg-sidebar focus:outline-none"
              >
                <span className="font-mono text-ink-muted w-[92px] flex-shrink-0 truncate">{job.job_code ?? '—'}</span>
                <span className="flex-1 min-w-0 truncate text-ink font-medium">{job.patsient || '—'}</span>
                <span className="truncate max-w-[90px] text-ink-muted">{job.too ?? ''}</span>
                <StatusPill status={job.status} />
              </button>
            </li>
          ))}
        </ul>
      </Floating>
    </div>
  )
}
