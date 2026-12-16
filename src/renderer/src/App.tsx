import { useState, useCallback, useMemo, useEffect } from 'react'
import { DeviceReporter } from './lib/devices'
import type { WizardPatient } from '@shared/wizard'
import { isMenuPlace } from '@shared/permissions'
import { QueryClient, QueryClientProvider, focusManager } from '@tanstack/react-query'
import { AnimatePresence } from 'framer-motion'
import { TopBar } from './components/TopBar'
import { Sidebar } from './components/Sidebar'
import { LicenseBanner } from './components/LicenseBanner'
import { LicenceUpdatedBanner } from './components/LicenceUpdatedBanner'
import { UpdateStaleBanner } from './components/UpdateStaleBanner'
import { DatabaseUpdateBanner } from './components/DatabaseUpdateBanner'
import { DatabaseWait } from './components/DatabaseWait'
import { ProfileProblemBanner } from './components/ProfileProblemBanner'
import { Board } from './components/Board/Board'
import { JobsHeader, type JobsMode } from './components/Board/JobsHeader'
import type { TopBarPrimary } from './components/TopBar'
import { TableView } from './components/TableView/TableView'
import { Dashboard } from './components/Dashboard/Dashboard'
import { CalendarView, type CalendarMode, type CalendarScale } from './components/CalendarView/CalendarView'
import { CalendarTopControls } from './components/CalendarView/CalendarTopControls'
import { PatientsView } from './components/Patients/PatientsView'
import { UnsortedView } from './components/Unsorted/UnsortedView'
import { OrdersView, type OrdersFocus } from './components/Network/OrdersView'
import { notificationTarget } from './lib/notificationTarget'
import { RatingsLicenceSync } from './components/RatingsLicenceSync'
import { LanguageSync } from './components/LanguageSync'
import { supabase } from './lib/supabase'
import { PartnerJobsView } from './components/Partners/PartnerJobsView'
import { StockView } from './components/Stock/StockView'
import { InventoryBanner } from './components/Stock/InventoryBanner'
import { OverviewView } from './components/Overview/OverviewView'
import { JobDetailPanel } from './components/JobDetail/JobDetailPanel'
import { jobTotalValue } from './lib/jobPayments'
import { jobMatchesSearch } from './lib/jobSearch'
import { NewJobWizard } from './components/NewJobWizard/NewJobWizard'
import { SettingsPage, type GroupKey } from './components/SettingsPage'
import { isSecurityNotice, isUpdateNotice } from './hooks/useNotifications'
import { InvoicesView } from './components/Invoices/InvoicesView'
import { CustomersView } from './components/Customers/CustomersView'
import { PayrollView } from './components/Workers/PayrollView'
import { RequestsInbox } from './components/CalendarView/RequestsInbox'
import { WorkersPage } from './components/Workers/WorkersPage'
import { useJobs, useCreateJob, useUpdateJob, useDeleteJob } from './hooks/useJobs'
import { useMarkJobsPaid } from './hooks/useInvoices'
import { usePermissions } from './hooks/usePermissions'
import { clinicCountry, invoicesAvailable } from './lib/country'
import type { PaidDetails } from './components/JobDetail/MarkPaidDialog'
import { PipelineProvider, usePipeline } from './context/PipelineContext'
import { useSettings } from './stores/useSettings'
import { AuthProvider, useAuth } from './context/AuthContext'
import { showConversation } from './components/JobDetail/JobPageTabs'
import { AuthGuard } from './components/Auth/AuthGuard'
import { ClinicSettingsSync } from './components/ClinicSettingsSync'
import { UiPrefsSync } from './components/UiPrefsSync'
import { UpdateBanner } from './components/UpdateBanner'
import { GlassLightNotice } from './components/GlassLightNotice'
import { AppFirstScreen } from './components/AppFirstScreen'
import { UpdateRequired } from './components/UpdateRequired'
import { PleaseUpdate } from './components/PleaseUpdate'
import { ConfirmHost } from './components/ui/ConfirmHost'
import { UpdateProvider } from './providers/UpdateProvider'
import type { Job, JobInput, StageKey } from './types/job'
import type { ViewMode } from './types/view'
import { describeError } from './components/Patients/errors'
import { explainStageMove } from './lib/stageMoveError'
import { setJobStageSkipped } from './lib/jobStages'
import { t } from '@/lib/i18n'
import { CaseListOfferProvider } from './components/NewJobWizard/case/CaseListOfferProvider'

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      retry: 2
    }
  }
})

// "Refetch when the window is back in use" listens for visibilitychange,
// which does not fire when switching between two app windows (two
// computers' worth of Wivo side by side, or Wivo and the e-mail): the
// window's own focus counts too. Data older than staleTime is read again.
focusManager.setEventListener(handleFocus => {
  const onFocus = () => handleFocus(true)
  const onVisibility = () => handleFocus(document.visibilityState === 'visible')
  window.addEventListener('focus', onFocus)
  document.addEventListener('visibilitychange', onVisibility)
  return () => {
    window.removeEventListener('focus', onFocus)
    document.removeEventListener('visibilitychange', onVisibility)
  }
})

function AppContent() {
  const { user, clinic } = useAuth()
  const [view, setView] = useState<ViewMode>('overview')
  // Which settings tab to open; `n` remounts the page when it is already open.
  // `workType`: the Prices card to show (the new job's "Not a bridge? Change type").
  // A stage move on the board that was refused or failed: said at the top.
  // Why the last move on the board did not happen. `turnOn`: the target is
  // switched off on that job and this person may switch it back on.
  const [moveError, setMoveError] = useState<{ message: string; turnOn?: { jobId: string; stage: StageKey }; openJobId?: string } | null>(null)
  const [turningOn, setTurningOn] = useState(false)
  const [settingsAt, setSettingsAt] = useState<{ group?: GroupKey; workType?: string; n: number }>({ n: 0 })
  // Only for that one opening: Settings from the sidebar opens where it always does.
  useEffect(() => { if (view !== 'settings') setSettingsAt(a => (a.group ? { n: a.n } : a)) }, [view])
  // The 'new' member is now UNREACHABLE from the UI — creating a job goes
  // through NewJobWizard. The branches that test for it (handleSave, the panel
  // key, the onDelete gate) are kept for one release as an escape hatch in case
  // the wizard has to be switched off in a hurry; delete them deliberately
  // after that, not by accident.
  const [panelJob, setPanelJob] = useState<Job | null | 'new'>(null)
  const [panelRevisionId, setPanelRevisionId] = useState<string | undefined>()
  const [panelNoteId, setPanelNoteId] = useState<string | undefined>()
  const [newJobDate, setNewJobDate] = useState<string | undefined>()
  // Creating a job goes through the guided wizard; JobDetailPanel stays the
  // full management interface for jobs that already exist. The wizard is a
  // separate overlay rather than another panel mode because it owns its own
  // six-step state, its own draft and its own insert.
  const [wizardOpen, setWizardOpen] = useState(false)
  const [wizardDate, setWizardDate] = useState<string | undefined>()
  // The patient card's "New job on 21": the patient and the teeth Add Job starts with.
  const [wizardSeed, setWizardSeed] = useState<{ patient: WizardPatient; teeth: number[] } | undefined>()
  const [bottomJob, setBottomJob] = useState<Job | null>(null)
  const [bottomRevisionId, setBottomRevisionId] = useState<string | undefined>()
  // One search box in the top bar, shared by the views that filter (R7) — each
  // used to own a duplicate field of its own.
  const [search, setSearch] = useState('')
  // Set when another view asks to open a patient profile (from a job or a visit).
  const [focusPatientId, setFocusPatientId] = useState<string | null>(null)
  /** With focusPatientId: open this treatment plan on the patient's page ("Paid by the patient through plan v2" on a job). */
  const [focusPlanId, setFocusPlanId] = useState<string | null>(null)
  // Calendar controls live in the TopBar, so their state is lifted here.
  const [calendarMode, setCalendarMode] = useState<CalendarMode>('kombineeritud')
  const [calendarScale, setCalendarScale] = useState<CalendarScale>('kuu')
  const [todaySignal, setTodaySignal] = useState(0)
  const [newVisitSignal, setNewVisitSignal] = useState(0)
  // Patients' New patient, pressed in the top bar (the 2026 look, 06).
  const [newPatientSignal, setNewPatientSignal] = useState(0)
  // Invoices' New invoice, pressed in the top bar (the 2026 look, 07).
  const [newInvoiceSignal, setNewInvoiceSignal] = useState(0)
  // Stock's Add goods, pressed in the top bar (the 2026 look, 09).
  const [addStockSignal, setAddStockSignal] = useState(0)
  // The Jobs page's view (the 2026 look): Board, Free steps or Done live on the
  // board's route; Table keeps its own route ('table'), so old links still work.
  const [jobsMode, setJobsMode] = useState<Exclude<JobsMode, 'table'>>('board')
  // The board shown for one step (Overview's Production card); none: every step.
  const [boardStage, setBoardStage] = useState<string | null>(null)

  const { data: jobs = [], isLoading } = useJobs()
  const { settings } = useSettings()

  // Switching the clinical half off while its view is open would leave <main>
  // empty with no error — the exact hazard types/view.ts warns about. Send the
  // user somewhere that exists instead.
  useEffect(() => {
    if (!settings.kliinilineRezhiim && view === 'patients') setView('overview')
    // Same hazard on the other side: WivoDental has no board, table or customer
    // list, and the sidebar stops offering them the moment the mode changes.
    if (!settings.laboriRezhiim && (view === 'board' || view === 'table' || view === 'kliendid')) {
      setView('overview')
    }
  }, [settings.kliinilineRezhiim, settings.laboriRezhiim, view])

  // Global search filter — applied to views that display individual jobs
  const searchedJobs = useMemo(() => {
    if (!search.trim()) return jobs
    return jobs.filter(j => jobMatchesSearch(j, search))
  }, [jobs, search])
  const panelPosition = settings.paneeliSuund
  const { doneStageKey } = usePipeline()
  const createJob = useCreateJob()
  const updateJob = useUpdateJob()
  const deleteJob = useDeleteJob()
  // sql/102: deleting a job is its own permission; marking paid writes payments.
  const { can, sees, moduleOn, home } = usePermissions()
  // What a bell notice asked the Orders page to open (lib/notificationTarget); `n` makes the same ask twice count.
  const [ordersFocus, setOrdersFocus] = useState<OrdersFocus>({ n: 0 })
  // A bell's "Invoice ready to check" (sql/151): Invoices with that invoice open.
  const [invoicesFocus, setInvoicesFocus] = useState<{ invoiceId?: string; n: number }>({ n: 0 })
  // An automatic invoice's "Add e-mail" (sql/152): Clients with that client's card open.
  const [customersFocus, setCustomersFocus] = useState<{ customerId?: string; n: number }>({ n: 0 })

  // The same hazard once more, from the licence rather than the mode: a module
  // that is off takes its pages with it, and 'overview' — where the app opens —
  // belongs to `stats`. Without this, a clinic licensed for jobs only would
  // start on a blank page (docs/MODULES-AND-RATINGS.md §1.7).
  //
  // Settings is the last resort because it is core, always present, and it is
  // where a licence is pasted in: the one page a clinic with nothing switched
  // on actually needs.
  const viewAllowed =
    isMenuPlace(view) ? sees(view)
    : view === 'unsorted' ? moduleOn('jobs')
    : view === 'partner' ? moduleOn('partners')
    : view === 'orders' ? moduleOn('portal') && can('network.orders')
    : true
  useEffect(() => {
    if (!viewAllowed) setView(home ?? 'settings')
  }, [viewAllowed, home])

  // The Jobs page's views this person may see, in the design's order.
  const jobsModes: JobsMode[] = [
    ...(sees('board') ? (['board'] as const) : []),
    ...(sees('table') ? (['table'] as const) : []),
    ...(sees('board') ? (['free', 'done'] as const) : []),
  ]
  const pickJobsMode = (mode: JobsMode) => {
    setBoardStage(null)
    if (mode === 'table') { setView('table'); return }
    setJobsMode(mode); setView('board')
  }
  // Overview's Production card: a step opens the board filtered to it, the done step the Done view.
  const openStage = (key: string) => {
    if (key === doneStageKey) { setBoardStage(null); setJobsMode('done') }
    else { setBoardStage(key); setJobsMode('board') }
    setView('board')
  }
  // Away from the board, the step filter is let go (Jobs in the menu shows every step).
  useEffect(() => { if (view !== 'board') setBoardStage(null) }, [view])
  // The page's own primary button in the top bar.
  const topBarPrimary: TopBarPrimary =
    view === 'overview' || view === 'board' || view === 'table' ? 'job'
    : view === 'calendar' ? 'visit'
    : view === 'patients' ? 'patient'
    : view === 'arved' ? 'invoice'
    : view === 'stock' ? 'stock'
    : 'none'

  const canDelete = can('jobs.delete')
  // Without Edit jobs, the jobs a member sees are read only: no new job, no
  // stage moves, no bulk changes (the database would refuse each of them).
  const canEditJobs = can('jobs.write')
  const canMarkPaid = can('payments.write')
  const markJobsPaid = useMarkJobsPaid()

  // "Uus töö" opens the WIZARD. The job panel is closed first: both are fixed
  // full-height overlays (panel z-40/z-50, wizard z-60) and two of them stacked
  // means the user is filling a form on top of another form.
  const openNew = useCallback(() => {
    setPanelJob(null); setPanelRevisionId(undefined); setPanelNoteId(undefined); setNewJobDate(undefined)
    setWizardDate(undefined); setWizardSeed(undefined); setWizardOpen(true)
  }, [])
  const openNewForPatient = useCallback((patient: { id: string; nimi: string }, teeth: number[]) => {
    setPanelJob(null); setPanelRevisionId(undefined); setPanelNoteId(undefined); setNewJobDate(undefined)
    setWizardDate(undefined); setWizardSeed({ patient: { name: patient.nimi, patientId: patient.id }, teeth }); setWizardOpen(true)
  }, [])
  const openEdit = useCallback((job: Job) => { setPanelJob(job); setPanelRevisionId(undefined); setPanelNoteId(undefined) }, [])
  // A search result opens in the panel, from any view. The box is emptied once
  // it has, so the list behind the panel is not left filtered.
  const openSearchResult = useCallback((job: Job) => { openEdit(job); setSearch('') }, [openEdit])
  const openEditWithRevision = useCallback((job: Job, revId: string) => { setPanelJob(job); setPanelRevisionId(revId); setPanelNoteId(undefined) }, [])
  // Opening a job note from the patient's Märkused panel — scrolls to and
  // highlights that note inside the job's own notes box.
  const openJobNote = useCallback((job: Job, noteId: string) => {
    setPanelJob(job); setPanelRevisionId(undefined); setPanelNoteId(noteId)
  }, [])
  const closePanel = useCallback(() => { setPanelJob(null); setNewJobDate(undefined); setPanelRevisionId(undefined); setPanelNoteId(undefined) }, [])
  // Clicking an empty slot in the calendar. The moment picked there is the
  // job's DEADLINE, which is what the wizard seeds from it.
  const openNewOnDate = useCallback((isoDatetime: string) => {
    setPanelJob(null); setPanelRevisionId(undefined); setPanelNoteId(undefined); setNewJobDate(undefined)
    setWizardDate(isoDatetime); setWizardSeed(undefined); setWizardOpen(true)
  }, [])

  const closeWizard = useCallback(() => {
    // The wizard has already cleared the unsaved-changes dialog by this point.
    setWizardOpen(false); setWizardDate(undefined); setWizardSeed(undefined)
  }, [])

  // A job from Add Job's case history (a tooth's menu): the wizard has kept its
  // draft; it closes and the job opens in the panel, as from the board.
  const openJobFromWizard = useCallback((jobId: string) => {
    const job = jobs.find(j => j.id === jobId)
    if (!job) return
    setWizardOpen(false); setWizardDate(undefined); setWizardSeed(undefined)
    openEdit(job)
  }, [jobs, openEdit])

  // "Not a bridge? Change type": the wizard has kept the job as a draft; open
  // the work type's card in Settings → Prices.
  const openWorkTypeSettings = useCallback((nimi: string) => {
    setWizardOpen(false); setWizardDate(undefined)
    setSettingsAt(a => ({ group: 'hinnad', workType: nimi, n: a.n + 1 }))
    setView('settings')
  }, [])

  // Created → hand straight over to the existing Edit page, on the real row.
  // JobDetailPanel's `editing` initialises to `job == null`, so a non-null job
  // lands on the READ view: the user sees the finished job, not another form.
  // `live()` re-resolves it against the ['jobs'] cache, so handing over the
  // pre-refetch object is safe.
  const handleWizardCreated = useCallback((job: Job) => {
    setWizardOpen(false); setWizardDate(undefined)
    setPanelJob(job); setPanelRevisionId(undefined); setPanelNoteId(undefined); setNewJobDate(undefined)
  }, [])
  const openBottom = useCallback((job: Job) => { setBottomJob(job); setBottomRevisionId(undefined) }, [])
  const openBottomRevision = useCallback((job: Job, revisionId: string) => { setBottomJob(job); setBottomRevisionId(revisionId) }, [])
  const closeBottom = useCallback(() => { setBottomJob(null); setBottomRevisionId(undefined) }, [])

  // Jump to a patient's profile from anywhere. Closes the open panels first —
  // they are viewport-fixed overlays and would otherwise cover the page we just
  // navigated to.
  const openPatient = useCallback((patientId: string, planId?: string) => {
    setPanelJob(null); setPanelRevisionId(undefined); setPanelNoteId(undefined)
    setBottomJob(null); setBottomRevisionId(undefined)
    setFocusPatientId(patientId)
    setFocusPlanId(planId ?? null)
    setView('patients')
  }, [])

  // Moving a job into the done stage is the moment it was finished, and that
  // date is what payroll pays against — the deadline is only ever a plan.
  // Stamped once: dragging a finished job around must not keep rewriting it.
  const handleStageChange = useCallback(
    async (jobId: string, stage: StageKey) => {
      const job = jobs.find(j => j.id === jobId)
      const becomingDone = stage === doneStageKey && job?.valmis_kuupaev == null
      setMoveError(null)
      try {
        await updateJob.mutateAsync({
          id: jobId,
          status: stage,
          ...(becomingDone ? { valmis_kuupaev: new Date().toISOString().slice(0, 10) } : {}),
        })
      } catch (e) {
        // The card goes back to where it was; the reason is said, not swallowed,
        // and for the move tried: a stage switched off on the job is not "no
        // permission" (lib/stageMoveError).
        // A step-by-step job is marked done on its page, and a stage switched
        // off or missing is put right there with Edit flow: "Open job".
        const why = await explainStageMove(e, jobId, stage)
        setMoveError({
          message: why.message,
          ...(why.mayTurnOn ? { turnOn: { jobId, stage } } : {}),
          ...(why.openJob ? { openJobId: jobId } : {}),
        })
      }
    },
    [updateJob, jobs, doneStageKey]
  )

  // "Turn on and move": the stage back on for this job, then the same move.
  const turnOnAndMove = useCallback(
    async (jobId: string, stage: StageKey) => {
      setTurningOn(true)
      try {
        await setJobStageSkipped(jobId, stage, false)
        void queryClient.invalidateQueries({ queryKey: ['job_stages', jobId] })
        await handleStageChange(jobId, stage)
      } catch (e) {
        setMoveError({ message: describeError(e) })
      } finally {
        setTurningOn(false)
      }
    },
    [handleStageChange]
  )

  const moveRevisionStage = useCallback(
    async (jobId: string, revId: string, stage: StageKey) => {
      setMoveError(null)
      const job = jobs.find(j => j.id === jobId)
      if (!job) return
      // Through the stage gate (sql/087): rules, audit and notifications, the
      // same as a job's stage. A database without it has no such function;
      // then the revision is written as before.
      const { error: rpcError } = await supabase.rpc('move_revision_stage', { p_job: jobId, p_revision: revId, p_to: stage })
      if (!rpcError) {
        queryClient.invalidateQueries({ queryKey: ['jobs'] })
        return
      }
      if (rpcError.code !== 'PGRST202' && rpcError.code !== '42883') throw rpcError
      const today = new Date().toISOString().slice(0, 10)
      const updatedRevisions = (job.revisions ?? []).map(r =>
        r.id === revId
          ? {
              ...r,
              status: stage,
              // Stamped once, on the way into the done stage — same rule as jobs.
              ...(stage === doneStageKey && !r.valmis_kuupaev ? { valmis_kuupaev: today } : {}),
            }
          : r
      )
      await updateJob.mutateAsync({ id: jobId, base: job, revisions: updatedRevisions })
    },
    [jobs, updateJob, doneStageKey]
  )

  const handleRevisionStageChange = useCallback(
    async (jobId: string, revId: string, stage: StageKey) => {
      try { await moveRevisionStage(jobId, revId, stage) } catch (e) { setMoveError({ message: describeError(e) }) }
    },
    [moveRevisionStage]
  )

  // Same stamp when the status is changed from inside the form rather than by
  // dragging on the board.
  const withCompletionDate = useCallback((input: JobInput): JobInput => (
    input.status === doneStageKey && !input.valmis_kuupaev
      ? { ...input, valmis_kuupaev: new Date().toISOString().slice(0, 10) }
      : input
  ), [doneStageKey])

  const handleSave = useCallback(
    async (input: JobInput) => {
      const payload = withCompletionDate(input)
      if (panelJob === 'new') {
        await createJob.mutateAsync(payload)
        closePanel() // New job: close after creation
      } else if (panelJob) {
        await updateJob.mutateAsync({ id: (panelJob as Job).id, ...payload })
        // Existing job: panel stays open, JobDetailPanel switches to read view
      }
    },
    [panelJob, createJob, updateJob, closePanel, withCompletionDate]
  )

  // "Duplicate" on a job: the copy is a new job, opened in the panel. The
  // original is not written (before 2.2.3 the copy was saved over it).
  const handleCreateCopy = useCallback(
    async (input: JobInput) => {
      const created = await createJob.mutateAsync(withCompletionDate(input))
      setBottomJob(null); setBottomRevisionId(undefined)
      setPanelJob(created); setPanelRevisionId(undefined); setPanelNoteId(undefined)
    },
    [createJob, withCompletionDate]
  )

  const handleDelete = useCallback(
    async (id: string, opts?: { reason?: string | null; confirm?: string | null }) => {
      await deleteJob.mutateAsync({ id, ...opts })
      closePanel()
    },
    [deleteJob, closePanel]
  )

  const handleBulkStatusChange = useCallback(
    async (ids: string[], status: StageKey) => {
      const stamp = status === doneStageKey ? new Date().toISOString().slice(0, 10) : null
      setMoveError(null)
      const results = await Promise.allSettled(ids.map(id => {
        const job = jobs.find(j => j.id === id)
        return updateJob.mutateAsync({
          id, status,
          ...(stamp && job?.valmis_kuupaev == null ? { valmis_kuupaev: stamp } : {}),
        })
      }))
      // A refused job used to be an unhandled rejection: nothing on screen said
      // that some did not move, nor why. The others are moved.
      const failed = results.flatMap((r, i) => r.status === 'rejected' ? [{ id: ids[i], reason: r.reason as unknown }] : [])
      if (failed.length > 0) {
        const why = await explainStageMove(failed[0].reason, failed[0].id, status)
        setMoveError({
          message: ids.length === 1 ? why.message : t('app.someNotMoved', { n: failed.length, total: ids.length, e: why.message }),
          ...(ids.length === 1 && why.openJob ? { openJobId: failed[0].id } : {}),
        })
      }
    },
    [updateJob, jobs, doneStageKey]
  )

  const handleBottomSave = useCallback(
    async (input: JobInput) => {
      if (bottomJob) {
        await updateJob.mutateAsync({ id: bottomJob.id, ...withCompletionDate(input) })
      }
      // Panel stays open, JobDetailPanel switches to read view
    },
    [bottomJob, updateJob, withCompletionDate]
  )

  // Bulk assignment. Chunked for the same reason the reprice is: a few hundred
  // simultaneous updates is how a bulk action dies half way through.
  const handleBulkAssign = useCallback(
    async (ids: string[], patch: { assigned_to?: string | null; designed_by?: string | null }) => {
      const CHUNK = 15
      for (let i = 0; i < ids.length; i += CHUNK) {
        await Promise.all(
          ids.slice(i, i + CHUNK).map(id => updateJob.mutateAsync({ id, ...patch }))
        )
      }
    },
    [updateJob]
  )

  // Each job on its own: one with money tied to it, or from a Network order
  // (which needs its code typed, sql/146), stays, and the rest go to the bin.
  const handleBulkDelete = useCallback(
    async (ids: string[]) => {
      setMoveError(null)
      const results = await Promise.allSettled(ids.map(id => deleteJob.mutateAsync(id)))
      const failed = results.filter((r): r is PromiseRejectedResult => r.status === 'rejected')
      if (failed.length > 0) {
        setMoveError({ message: t('jobDelete.someNotDeleted', { n: failed.length, total: ids.length, e: describeError(failed[0].reason) }) })
      }
    },
    [deleteJob]
  )

  // Goes through useMarkJobsPaid so a payment row is written with the method —
  // a bare `makstud = true` cannot answer "in what form", which is the whole
  // point of asking.
  const handleBulkMarkPaid = useCallback(
    async (ids: string[], details: PaidDetails) => {
      await markJobsPaid.mutateAsync({
        jobs: ids.map(id => {
          const job = jobs.find(j => j.id === id)
          // jobTotalValue, not a hand-rolled sum: revision prices are the lab's
          // own cost and do not belong on what the client owes, and `extras` do.
          const amount = job ? jobTotalValue(job) : 0
          return { id, amount, total: amount }
        }),
        ...details,
      })
    },
    [markJobsPaid, jobs]
  )

  const isPanelOpen = panelJob !== null

  // Both panels hold a job OBJECT captured at click time. Re-resolve it against
  // the live query data on every render, or a write made from inside the panel
  // (a note, a tooth, a realtime change from the other machine) is saved but the
  // panel keeps rendering the stale snapshot — which reads as "it didn't save".
  const live = (j: Job | null): Job | null => (j ? jobs.find(x => x.id === j.id) ?? j : null)

  const panelJobOrNull = panelJob === 'new' ? null : live(panelJob as Job | null)
  const bottomJobLive = live(bottomJob)

  return (
    // h-full/w-full, not h-screen/w-screen: #root already measures exactly one
    // viewport and compensates for the UI scale (styles/index.css). Viewport
    // units here would ignore that compensation and overflow when scaled up.
    <div className="flex h-full w-full overflow-hidden app-surface">
      <Sidebar view={view} onViewChange={setView} />

      {/* Every class here is load-bearing: min-w-0 stops the 1730px-wide board
          from pushing the sidebar off-screen (R1), flex flex-col preserves the
          height contract every view is written against (R2), and
          overflow-hidden is what gives these flex items a 0 minimum size (R3). */}
      <div className="flex-1 flex flex-col overflow-hidden min-w-0">
        <TopBar
          search={search}
          onSearchChange={setSearch}
          onOpenJob={openSearchResult}
          onNewJob={canEditJobs ? openNew : undefined}
          onOpenNotification={n => {
            // One answer for the desktop and the phone (lib/notificationTarget):
            // our job opens in the panel; a Network order or request opens
            // Orders (the job, once accepted); only a partnership's own notice
            // opens "Shared with us", and only with the partners module.
            const target = notificationTarget(n, { isOwnJob: id => jobs.some(j => j.id === id), partnersOn: moduleOn('partners') })
            if (!target) return
            if (target.to === 'settings') {
              if (target.group) setSettingsAt(a => ({ group: target.group!, n: a.n + 1 }))
              setView('settings')
            } else if (target.to === 'job') {
              const own = jobs.find(j => j.id === target.jobId)
              if (own && target.conversation) showConversation(user?.id, own.id, target.stageId)
              if (own) openEdit(own)
            } else if (target.to === 'order') {
              setOrdersFocus(f => ({ orderId: target.orderId, n: f.n + 1 })); setView('orders')
            } else if (target.to === 'requests') {
              setOrdersFocus(f => ({ requests: true, n: f.n + 1 })); setView('orders')
            } else if (target.to === 'invoice') {
              setInvoicesFocus(f => ({ invoiceId: target.invoiceId, n: f.n + 1 })); setView('arved')
            } else setView('partner')
          }}
          // Only where a visit can be made at all: the clinical side on, the
          // calendar's module in the licence, and the right to book.
          onNewVisit={settings.kliinilineRezhiim && sees('calendar') && can('visits.write')
            ? () => { setView('calendar'); setNewVisitSignal(n => n + 1) }
            : undefined}
          onImportDone={() => queryClient.invalidateQueries({ queryKey: ['jobs'] })}
          onNewPatient={settings.kliinilineRezhiim ? () => setNewPatientSignal(n => n + 1) : undefined}
          // Who may make an invoice, as the Invoices page decides it: Payments, and a country Wivo invoices in.
          onNewInvoice={can('payments.write') && invoicesAvailable(clinicCountry(clinic)) ? () => setNewInvoiceSignal(n => n + 1) : undefined}
          onAddStock={can('stock.write') ? () => setAddStockSignal(n => n + 1) : undefined}
          primary={topBarPrimary}
        />

        <LicenseBanner onOpenSettings={() => { setSettingsAt(a => ({ group: 'litsents', n: a.n + 1 })); setView('settings') }} />
        <LicenceUpdatedBanner onOpenSettings={() => { setSettingsAt(a => ({ group: 'litsents', n: a.n + 1 })); setView('settings') }} />
        {moveError && (
          <div role="alert" className="mx-4 mt-2 rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-2 flex items-center gap-3">
            <span className="flex-1 text-sm text-rose-600">{t('app.stageNotMoved', { e: moveError.message })}</span>
            {moveError.turnOn && (
              <button type="button" disabled={turningOn}
                onClick={() => { const to = moveError.turnOn; if (to) void turnOnAndMove(to.jobId, to.stage) }}
                className="btn-primary min-h-[40px] px-4 text-sm font-semibold disabled:opacity-50">
                {t('workflow.turnOnAndMove')}
              </button>
            )}
            {moveError.openJobId && (
              <button type="button" data-move-open-job
                onClick={() => {
                  const job = jobs.find(j => j.id === moveError.openJobId)
                  setMoveError(null)
                  if (job) openEdit(job)
                }}
                className="btn-primary min-h-[40px] px-4 text-sm font-semibold">
                {t('workflow.openJob')}
              </button>
            )}
            <button type="button" onClick={() => setMoveError(null)} className="text-sm font-semibold text-ink-soft hover:text-ink">{t('app.dismiss')}</button>
          </div>
        )}
        <UpdateStaleBanner />
        <DatabaseUpdateBanner />
        <DatabaseWait />
        <ProfileProblemBanner />
        <main className="theme-page flex-1 overflow-hidden flex flex-col">
          {view === 'overview' && (
            <InventoryBanner className="mx-4 mt-4" onOpen={() => setView('stock')} />
          )}
          {view === 'overview' && (
            <OverviewView
              jobs={searchedJobs}
              searchActive={search.trim().length > 0}
              loading={isLoading}
              // A remake on the rail opens ITS tab, not the original's — the
              // row you clicked is the one you wanted to look at.
              onJobClick={(job, revId) =>
                revId ? openEditWithRevision(job, revId) : openEdit(job)}
              onNewJob={canEditJobs ? openNew : undefined}
              onNavigate={setView}
              onOpenStage={openStage}
            />
          )}
          {view === 'board' && (
            <Board
              jobs={searchedJobs}
              loading={isLoading}
              mode={jobsMode}
              modes={jobsModes}
              onMode={pickJobsMode}
              stageFilter={boardStage}
              onStageFilter={setBoardStage}
              onJobClick={openEdit}
              onStageChange={canEditJobs ? handleStageChange : undefined}
              onRevisionStageChange={canEditJobs ? handleRevisionStageChange : undefined}
              onRevisionClick={openEditWithRevision}
            />
          )}
          {view === 'table' && (
            <div className="flex min-h-0 flex-1 flex-col">
            <JobsHeader mode="table" modes={jobsModes} onMode={pickJobsMode} />
            <TableView
              jobs={searchedJobs}
              onJobClick={openEdit}
              onJobEye={openBottom}
              onBulkStatusChange={canEditJobs ? handleBulkStatusChange : undefined}
              onBulkMarkPaid={canMarkPaid ? handleBulkMarkPaid : undefined}
              onBulkDelete={canDelete ? handleBulkDelete : undefined}
              onBulkAssign={canEditJobs ? handleBulkAssign : undefined}
              search={search}
              onSearchChange={setSearch}
            />
            </div>
          )}
          {view === 'calendar' && (
            <div className="flex min-h-0 flex-1 flex-col">
            {/* The calendar's header (the 2026 look, 05): its views and Today, above the calendar. */}
            <CalendarTopControls
              mode={calendarMode}
              onModeChange={setCalendarMode}
              scale={calendarScale}
              onScaleChange={setCalendarScale}
              onToday={() => setTodaySignal(n => n + 1)}
            />
            <CalendarView
              jobs={searchedJobs}
              onJobClick={openBottom}
              onRevisionClick={openBottomRevision}
              onNewJobOnDate={canEditJobs ? openNewOnDate : undefined}
              onOpenPatient={openPatient}
              mode={calendarMode}
              scale={calendarScale}
              todaySignal={todaySignal}
              newVisitSignal={newVisitSignal}
            />
            </div>
          )}
          {view === 'patients' && settings.kliinilineRezhiim && (
            <PatientsView
              jobs={jobs}
              onJobClick={openEdit}
              onRevisionClick={openEditWithRevision}
              onJobNoteClick={openJobNote}
              onNewJob={can('jobs.write') ? openNewForPatient : undefined}
              search={search}
              onSearchChange={setSearch}
              newPatientSignal={newPatientSignal}
              focusPatientId={focusPatientId}
              focusPlanId={focusPlanId}
              onFocusHandled={() => { setFocusPatientId(null); setFocusPlanId(null) }}
            />
          )}
          {view === 'kliendid' && <CustomersView focus={customersFocus} />}
          {view === 'arved' && <InvoicesView jobs={jobs} focus={invoicesFocus} newInvoiceSignal={newInvoiceSignal} onOpenCustomer={id => { setCustomersFocus(f => ({ customerId: id, n: f.n + 1 })); setView('kliendid') }} onOpenSettings={() => { setSettingsAt(a => ({ group: 'arved', n: a.n + 1 })); setView('settings') }} />}
          {view === 'tootasud' && <PayrollView jobs={jobs} onOpenJob={openEdit} />}
          {view === 'stats' && <Dashboard jobs={jobs} />}
          {view === 'taotlused' && <RequestsInbox />}
          {view === 'settings' && <SettingsPage key={settingsAt.n} initialGroup={settingsAt.group} initialWorkType={settingsAt.workType} onOpenPatient={openPatient} onOpenView={setView} />}
          {view === 'workers' && <WorkersPage />}
          {view === 'partner' && <PartnerJobsView />}
          {view === 'unsorted' && <UnsortedView />}
          {view === 'orders' && (
            <OrdersView focus={ordersFocus} onOpenJob={id => { const own = jobs.find(j => j.id === id); if (own) openEdit(own) }} />
          )}
          {view === 'stock' && <StockView jobs={jobs} addSignal={addStockSignal} />}
        </main>
      </div>

      <AnimatePresence>
        {isPanelOpen && (
          <JobDetailPanel
            key={panelJob === 'new' ? `new-${newJobDate ?? ''}` : `${(panelJob as Job).id}-${panelRevisionId ?? ''}-${panelNoteId ?? ''}`}
            job={panelJobOrNull}
            onClose={closePanel}
            onSave={handleSave}
            onCreateCopy={handleCreateCopy}
            onDelete={panelJob !== 'new' && canDelete ? handleDelete : undefined}
            saving={createJob.isPending || updateJob.isPending}
            position={panelPosition}
            initialDate={newJobDate}
            highlightRevisionId={panelRevisionId}
            highlightNoteId={panelNoteId}
            onOpenPatient={openPatient}
          />
        )}
      </AnimatePresence>

      {/* Mounted only while open, so every "Uus töö" starts from a fresh hook
          (and re-reads any saved draft) instead of resuming whatever the last
          session left in memory. */}
      <AnimatePresence>
        {wizardOpen && (
          <NewJobWizard
            open
            initialDate={wizardDate}
            initialPatient={wizardSeed?.patient}
            initialTeeth={wizardSeed?.teeth}
            onClose={closeWizard}
            onCreated={handleWizardCreated}
            onOpenWorkType={openWorkTypeSettings}
            onOpenJob={openJobFromWizard}
          />
        )}
      </AnimatePresence>

      {bottomJobLive && (
        <JobDetailPanel
          key={`bottom-${bottomJobLive.id}-${bottomRevisionId ?? ''}`}
          job={bottomJobLive}
          onClose={closeBottom}
          onSave={handleBottomSave}
          onCreateCopy={handleCreateCopy}
          onDelete={canDelete ? handleDelete : undefined}
          saving={updateJob.isPending}
          position={panelPosition}
          highlightRevisionId={bottomRevisionId}
          onOpenPatient={openPatient}
        />
      )}
    </div>
  )
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <AuthGuard>
          <PipelineProvider>
            {/* Renders nothing; pulls the clinic-owned settings down and pushes
                local edits back. Inside AuthGuard because it needs the clinic. */}
            <ClinicSettingsSync />
            <RatingsLicenceSync />
            <UiPrefsSync />
            <LanguageSync />
            {/* Desktop start: says when the first page is drawn with its data (lib/firstScreen). */}
            <AppFirstScreen />
            {/* Settings -> Devices (sql/169): this installation says it is running. */}
            <DeviceReporter />
            {/* ONE subscription to the updater for the whole app. The sidebar
                footer and the toast both read from here; two separate mounts
                used to mean two sets of polls and two IPC listeners that could
                never be removed. */}
            <UpdateProvider>
              {/* Add Job / Edit job: "Add to your list?" after a typed value, for the owner (2.4.3). */}
              <CaseListOfferProvider><AppContent /></CaseListOfferProvider>
              <UpdateBanner />
              <UpdateRequired />
              {/* Below the signed minimum version: full screen, saves refused (docs/RELEASE.md §6a). */}
              <PleaseUpdate />
              <ConfirmHost />
              {/* Wivo Glass on a slow computer: drawn light from then on, said once (lib/glassLight). */}
              <GlassLightNotice />
            </UpdateProvider>
          </PipelineProvider>
        </AuthGuard>
      </AuthProvider>
    </QueryClientProvider>
  )
}
