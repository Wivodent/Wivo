import { Plus } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { ImportCSVButton } from './ImportCSVButton'
import { NotificationBell } from './NotificationBell'
import { JobSearchBox } from './JobSearchBox'
import { Avatar } from './ui/Avatar'
import type { Job } from '../types/job'
import type { AppNotification } from '../hooks/useNotifications'
import { t } from '@/lib/i18n'

/** The page's own primary button in the top bar (the 2026 look): New job, New visit, New patient, New invoice, Add stock, or none. */
export type TopBarPrimary = 'job' | 'visit' | 'patient' | 'invoice' | 'stock' | 'none'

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
  /** Patients' New patient (absent: no button). */
  onNewPatient?: () => void
  /** Invoices' New invoice (absent: no button; without Payments or where Wivo makes no invoice). */
  onNewInvoice?: () => void
  /** Stock's Add goods (absent: no button; without Edit stock). */
  onAddStock?: () => void
  onImportDone: () => void
  /** Which primary button the page shows (App: by the view). Absent: New job. */
  primary?: TopBarPrimary
}

/**
 * The top bar (the 2026 look, docs/design/2026-look; Overview v2, 13): straight
 * on the page, the search pill (Ctrl K), then on the right Import CSV as a
 * text button, the page's own primary button as a fully rounded pill, the
 * bell (a red dot when something is unread) and the person's initials. On-background colours, so it reads on every
 * theme's page; the search field is a white surface of its own.
 */
export function TopBar({ search, onSearchChange, onOpenJob, onNewJob, onNewVisit, onNewPatient, onNewInvoice, onAddStock, onImportDone, onOpenNotification, primary = 'job' }: TopBarProps) {
  const { displayName } = useAuth()
  // The calendar's New visit where a visit can be made, else New job.
  const showVisit = primary === 'visit' && !!onNewVisit
  const showJob = !!onNewJob && (primary === 'job' || (primary === 'visit' && !onNewVisit))
  const showPatient = primary === 'patient' && !!onNewPatient
  const showInvoice = primary === 'invoice' && !!onNewInvoice
  const showStock = primary === 'stock' && !!onAddStock

  return (
    <header className="flex items-center gap-3 px-7 flex-shrink-0 h-[76px]" data-top-bar>
      <JobSearchBox value={search} onChange={onSearchChange} onOpenJob={onOpenJob} />

      <div className="flex flex-shrink-0 items-center gap-2.5 ml-auto">
        {showJob && <ImportCSVButton onSuccess={onImportDone} />}
        {showVisit && (
          <button type="button" onClick={onNewVisit} className="btn-page-primary h-11 px-5 rounded-full whitespace-nowrap">
            <Plus size={16} aria-hidden="true" />
            {t('topBar.newVisit')}
          </button>
        )}
        {showPatient && (
          <button type="button" onClick={onNewPatient} className="btn-page-primary h-11 px-5 rounded-full whitespace-nowrap" data-new-patient>
            <Plus size={16} aria-hidden="true" />
            {t('patients.newPatient')}
          </button>
        )}
        {showInvoice && (
          <button type="button" onClick={onNewInvoice} className="btn-page-primary h-11 px-5 rounded-full whitespace-nowrap" data-new-invoice>
            <Plus size={16} aria-hidden="true" />
            {t('invoices.newInvoice')}
          </button>
        )}
        {showStock && (
          <button type="button" onClick={onAddStock} className="btn-page-primary h-11 px-5 rounded-full whitespace-nowrap" data-add-stock>
            <Plus size={16} aria-hidden="true" />
            {t('stock.addGoods')}
          </button>
        )}
        {showJob && (
          <button type="button" onClick={onNewJob} className="btn-page-primary h-11 px-5 rounded-full whitespace-nowrap">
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
