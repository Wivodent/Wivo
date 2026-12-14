import { Plus } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { ImportCSVButton } from './ImportCSVButton'
import { NotificationBell } from './NotificationBell'
import { JobSearchBox } from './JobSearchBox'
import { Avatar } from './ui/Avatar'
import type { Job } from '../types/job'
import type { AppNotification } from '../hooks/useNotifications'
import { t } from '@/lib/i18n'

/** The page's own primary button in the top bar (the 2026 look): New job, New visit, or none. */
export type TopBarPrimary = 'job' | 'visit' | 'none'

interface TopBarProps {
  search: string
  onSearchChange: (v: string) => void
  /** A search result was chosen (or Enter found one): open it. */
  onOpenJob: (job: Job) => void
  /** Absent without Edit jobs: no "New job" and no CSV import. */
  onNewJob?: () => void
  /** A notification was clicked: open its job wherever it lives. */
  onOpenNotification?: (n: AppNotification) => void
  onNewVisit?: () => void
  onImportDone: () => void
  /** Which primary button the page shows (App: by the view). Absent: New job. */
  primary?: TopBarPrimary
  /**
   * Controls belonging to the active view, shown between the search box and the
   * actions. A slot rather than typed props so this strip does not have to know
   * what a calendar is — the view composes its own controls and hands them over.
   */
  centerSlot?: React.ReactNode
}

/**
 * The top bar (the 2026 look, docs/design/2026-look): straight on the page,
 * the search (Ctrl K), then on the right the page's own primary button, the
 * bell and the person's initials. On-background colours, so it reads on every
 * theme's page; the search field is a white surface of its own.
 */
export function TopBar({ search, onSearchChange, onOpenJob, onNewJob, onNewVisit, onImportDone, centerSlot, onOpenNotification, primary = 'job' }: TopBarProps) {
  const { displayName } = useAuth()
  // The calendar's New visit where a visit can be made, else New job.
  const showVisit = primary === 'visit' && !!onNewVisit
  const showJob = !!onNewJob && (primary === 'job' || (primary === 'visit' && !onNewVisit))

  return (
    <header className="flex items-center gap-3 px-7 flex-shrink-0 h-[76px]" data-top-bar>
      <JobSearchBox value={search} onChange={onSearchChange} onOpenJob={onOpenJob} />

      {centerSlot && (
        <div className="flex items-center gap-2 min-w-0 overflow-x-auto">
          {centerSlot}
        </div>
      )}

      <div className="flex items-center gap-2.5 ml-auto">
        {showJob && <ImportCSVButton onSuccess={onImportDone} />}
        {showVisit && (
          <button type="button" onClick={onNewVisit} className="btn-page-primary h-11 px-5 rounded-xl">
            <Plus size={16} aria-hidden="true" />
            {t('topBar.newVisit')}
          </button>
        )}
        {showJob && (
          <button type="button" onClick={onNewJob} className="btn-page-primary h-11 px-5 rounded-xl">
            <Plus size={16} aria-hidden="true" />
            {t('topBar.newJob')}
          </button>
        )}
        {onOpenNotification && <NotificationBell tone="page" onOpen={onOpenNotification} />}
        {displayName && <Avatar name={displayName} size="md" tone="page" className="ml-1" />}
      </div>
    </header>
  )
}
