/**
 * DEV ONLY: the job page (JobDetailPanel, read view) of the test copy's job
 * TF-FO-261201-001 with its Network order conversation, on made-up data and
 * with no database (dev/previewFetch). ?theme=hele|contrast; ?page=settings for
 * Settings' front page (the board SettingsHome), ?page=payexport for Payroll's
 * "Download pay" dialog (the board PayExport). ?job=<kind> opens one of Edit
 * job's jobs (dev/previewEditJobs: single, bridge, implantBridge, allOn4,
 * flow, oldItems, preItems); its Edit button opens Edit job. ?page=steptimes
 * for Reports -> Step times, ?page=card for a board card with the ready-date
 * estimate's warning (with ?job=flow). ?lists=demo: a clinic's own case lists
 * (dev/previewCaseLists, 2.4.3). A due date per step (sql/190, dev/stepDuePreview):
 * ?page=phoneflow the phone's flow, ?page=addjobflow Add Job's flow with its
 * proposed dates (&only=1: step 3, the dates alone); the card shows its
 * current step's date. ?job=framework: a shared bar (docs/PLAN-FRAMEWORK.md) with
 * its steps; &bar=damaged (an older build's change, Fix the bar), &bar=unticked
 * (saved with crowns taken off, "update the steps"), &invoiced=1 (on an invoice).
 * ?job=oneBar: a job made before bars, Metal bar on two items ("Make one bar", §10).
 * ?page=board: the Jobs page in the app's shell (the 2026 look, docs/design/2026-look):
 * &mode=board|free|done, made-up jobs and free steps (dev/previewBoard). ?page=overview: Overview
 * in the shell on the same jobs. ?page=calendar: the calendar (dev/previewCalendar), &cal=visits-week
 * (05, the default), visits-month, combined or jobs. ?page=patients: Patients (dev/previewPatients). &pos=fullscreen: the job page as the app opens it, over the Jobs page.
 * ?page=phone: the phone app (mobile/MobileApp) as wivo.dentiks.lv shows it, &at= its path (/, /job/<id>,
 * /settings, /orders, /new); the job is the made-up job above. ?page=login: the sign-in screen, shared
 * by the desktop and the phone (&phone=1 as the phone shows it).
 * ?theme= any theme (wivo, hele, contrast, foam, lagoon, navy-cloud, cloudy-navy); hele by default.
 * ?page=requests, clients, stats: Requests, Clients and Statistics in the shell.
 * &glass=light: Wivo Glass drawn light (Reduce transparency, lib/glassLight).
 *
 *   npm run job:preview   → http://localhost:5183/job-preview.html
 *   npm run job:shots     → screenshots in docs/job-preview/
 */
import { installPreviewFetch, PREVIEW_JOB_ID, PREVIEW_DEVICE_ID, PREVIEW_PHONE_JOB_ID } from './previewFetch'
import { EDIT_JOBS, type EditJobKind } from './previewEditJobs'
import '../styles/index.css'

installPreviewFetch()
const q = new URLSearchParams(location.search)
const THEME_NAMES = ['wivo', 'glass', 'hele', 'contrast', 'foam', 'lagoon', 'navy-cloud', 'cloudy-navy']
const theme = THEME_NAMES.includes(q.get('theme') ?? '') ? q.get('theme')! : 'hele'
document.documentElement.dataset.theme = theme
// The settings store applies its own theme when it loads (stores/useSettings): give it this one.
try {
  localStorage.setItem('wivo_lang', 'en')
  // Settings -> Devices: this browser is the made-up "Reception PC".
  localStorage.setItem('wivo.installation-id', PREVIEW_DEVICE_ID)
  const saved = JSON.parse(localStorage.getItem('wivo_settings_v2') ?? '{}') as Record<string, unknown>
  // ?lists=demo: a clinic's own case lists (2.4.3), as Settings -> Case setup saves them.
  // Imported only now: the case lists' words are read in the language just set.
  const lists = q.get('lists') === 'demo' ? (await import('./previewCaseLists')).demoCaseLists() : {}
  // ?job=framework / ?job=oneBar: the price list has the framework types (docs/PLAN-FRAMEWORK.md §6.1), Titanium bar at 144 € a
  // unit, standing for the Metal bar option (450 € per item: "Make one bar", §10).
  const bars = q.get('job') === 'framework' || q.get('job') === 'oneBar' ? {
    tooTuubid: [...(await import('@shared/pricing/workTypes')).DEFAULT_WORK_TYPES,
      { nimi: 'Titanium bar', hex: '#64748B', raam: true, raamValik: 'metal-bar', hind: 144, hinnaTyyp: 'hammas', katalog: 'titanium-bar' },
      { nimi: 'PEEK bar', hex: '#94A3B8', raam: true, hind: 650, katalog: 'peek-bar' }],
    tooValikud: [{ id: 'metal-bar', nimi: 'Metal bar', lisahind: 450, kulu: 0, yhik: 'too' }],
  } : {}
  // The Jobs page: both halves on (the design's menu), the sidebar open.
  // The pages in the shell (the 2026 look) and the job page as the app opens it (&pos=fullscreen).
  const inShell = ['board', 'overview', 'calendar', 'patients', 'invoices', 'payroll', 'stock', 'orders', 'team', 'requests', 'clients', 'stats'].includes(q.get('page') ?? '')
    || (q.get('page') === 'settings' && q.get('shell') === '1') || q.get('pos') === 'fullscreen'
  const shell = inShell ? { kliinilineRezhiim: true, laboriRezhiim: true, ribaLaiendatud: true, paneeliSuund: 'fullscreen' } : {}
  // teemaLook: chosen in the 2026 look, so the store keeps it (stores/useSettings).
  localStorage.setItem('wivo_settings_v2', JSON.stringify({ ...saved, ...lists, ...bars, ...shell, teema: theme, teemaLook: 2026 }))
  // &glass=light: Glass light, as Reduce transparency leaves it on this computer (lib/glassLight).
  if (q.get('glass') === 'light') localStorage.setItem('wivo.glassLight', JSON.stringify({ reduce: true, auto: false, chosen: true, noticeSeen: true }))
  else localStorage.removeItem('wivo.glassLight')
} catch { /* private window */ }
;(await import('../lib/glassLight')).applyGlassMode(document)

// After the shim: every module below that asks the database asks it.
const [{ StrictMode }, { createRoot }, { QueryClient, QueryClientProvider }, { PipelineProvider }, { JobDetailPanel }, { supabase }, { SettingsPage }, { PayDownloadDialog }, { StepTimesView }, { JobCard }, { CaseListOfferProvider }] = await Promise.all([
  import('react'), import('react-dom/client'), import('@tanstack/react-query'), import('../context/PipelineContext'),
  import('../components/JobDetail/JobDetailPanel'), import('../lib/supabase'), import('../components/SettingsPage'),
  import('../components/Workers/PayDownloadDialog'), import('../components/Dashboard/StepTimesView'), import('../components/Board/JobCard'),
  import('../components/NewJobWizard/case/CaseListOfferProvider'),
])
const { PhoneFlowPreview, AddJobFlowPreview, PREVIEW_STEP_DUES } = await import('./stepDuePreview')
const [{ Sidebar }, { TopBar }, { Board }, { JobsHeader }, { BOARD_JOBS, manyBoardJobs }, { useState }, { OverviewView }, { CalendarView }, { CalendarTopControls }] = await Promise.all([
  import('../components/Sidebar'), import('../components/TopBar'), import('../components/Board/Board'),
  import('../components/Board/JobsHeader'), import('./previewBoard'), import('react'), import('../components/Overview/OverviewView'),
  import('../components/CalendarView/CalendarView'), import('../components/CalendarView/CalendarTopControls'),
])
const [{ PatientsView }, { jobsOfPatients }, { InvoicesView }] = await Promise.all([
  import('../components/Patients/PatientsView'), import('./previewPatients'), import('../components/Invoices/InvoicesView'),
])
const [{ PayrollView }, { StockView }, { OrdersView }, { WorkersPage }] = await Promise.all([
  import('../components/Workers/PayrollView'), import('../components/Stock/StockView'), import('../components/Network/OrdersView'),
  import('../components/Workers/WorkersPage'),
])
const [{ RequestsInbox }, { CustomersView }, { Dashboard }, { TableView }] = await Promise.all([
  import('../components/CalendarView/RequestsInbox'), import('../components/Customers/CustomersView'), import('../components/Dashboard/Dashboard'),
  import('../components/TableView/TableView'),
])
// The phone app and the sign-in screen: the phone's own class on <html> (mobile/main.tsx), and its path.
const phone = q.get('page') === 'phone' || (q.get('page') === 'login' && q.get('phone') === '1')
if (phone) document.documentElement.classList.add('mobile')
// &m2=1: the phone app's new look, with the jobs opened on this phone (dev/previewPhone).
if (q.get('m2') === '1') {
  const { M2_RECENT } = await import('./previewPhone')
  localStorage.setItem('wivo.phone.recentJobs:preview-user', JSON.stringify(M2_RECENT))
}
if (q.get('page') === 'phone') {
  const at = (q.get('at') ?? '/').replace('/job', `/job/${PREVIEW_PHONE_JOB_ID}`).replace(/\/+$/, '') || '/'
  history.replaceState(null, '', at + location.search)
}
const [{ MobileApp }, { LoginPage }] = await Promise.all([import('../mobile/MobileApp'), import('../components/Auth/LoginPage')])
type CalMode = 'tood' | 'visiidid' | 'kombineeritud'
/** The calendar page as App.tsx lays it out: its header, then the calendar (&cal=visits-week by default, as in 05). */
function CalendarPage() {
  const start = q.get('cal') ?? 'visits-week'
  const [mode, setMode] = useState<CalMode>(start.startsWith('visits') ? 'visiidid' : start === 'jobs' ? 'tood' : 'kombineeritud')
  const [scale, setScale] = useState<'kuu' | 'nadal'>(start === 'visits-week' ? 'nadal' : 'kuu')
  return (
    <Shell view="calendar" primary="visit">
      <div className="flex min-h-0 flex-1 flex-col">
        <CalendarTopControls mode={mode} onModeChange={setMode} scale={scale} onScaleChange={setScale} onToday={() => {}} />
        <CalendarView jobs={BOARD_JOBS} onJobClick={() => {}} onRevisionClick={() => {}} mode={mode} scale={scale} todaySignal={0} />
      </div>
    </Shell>
  )
}
type Mode = 'board' | 'table' | 'free' | 'done'
type Primary = 'job' | 'visit' | 'patient' | 'invoice' | 'stock' | 'none'
/** The app's shell as App.tsx lays it out: the sidebar, the top bar with the page's own button, the page. */
function Shell({ view, primary, children }: { view: string; primary: Primary; children: React.ReactNode }) {
  return (
    <div className="flex h-screen w-full overflow-hidden app-surface">
      <Sidebar view={view as never} onViewChange={() => {}} />
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <TopBar search="" onSearchChange={() => {}} onOpenJob={() => {}} onNewJob={() => {}} onNewVisit={() => {}} onNewPatient={() => {}} onNewInvoice={() => {}} onAddStock={() => {}}
          onOpenNotification={() => {}} onImportDone={() => {}} primary={primary} />
        <main className="theme-page flex flex-1 flex-col overflow-hidden">{children}</main>
      </div>
    </div>
  )
}
/** The Jobs page in the app's shell (Table: its header alone, the table needs the database). */
function JobsPage() {
  const start = q.get('mode')
  const [mode, setMode] = useState<Mode>(start === 'free' || start === 'done' || start === 'table' ? start : 'board')
  const modes: Mode[] = ['board', 'table', 'free', 'done']
  // &many=150: that many jobs, to measure the board's scrolling (the Glass theme against Wivo).
  const many = Number(q.get('many') ?? 0)
  const [jobs] = useState(() => (many > 0 ? manyBoardJobs(many) : BOARD_JOBS))
  return (
    <Shell view="board" primary="job">
      {mode === 'table'
        // As App.tsx lays out the Table view: the header, then the table.
        ? <div className="flex min-h-0 flex-1 flex-col">
            <JobsHeader mode="table" modes={modes} onMode={setMode} />
            <TableView jobs={jobs} onJobClick={() => {}} search="" onSearchChange={() => {}} />
          </div>
        : <Board jobs={jobs} loading={false} mode={mode} modes={modes} onMode={setMode} onJobClick={() => {}} onStageChange={() => {}} />}
    </Shell>
  )
}
// "Download pay": October's payouts of three people (made up).
const payLine = (n: number, job: string | null, amount: number) => ({ id: `l${n}`, payout_id: 'x', job_id: job, revision_id: null, work_hours_id: null, kind: 'hammas', description: '', qty: 1, rate: amount, amount, line_key: job ? `job:${job}` : 'hours:1' })
const PAYOUTS = [
  { id: 'po1', clinic_id: 'preview-clinic', profile_id: 'p3', period_start: '2026-10-01', period_end: '2026-10-31', total: 1692.5, status: 'makstud' as const, paid_at: '2026-11-02', note: null, created_by: null, created_at: '',
    lines: Array.from({ length: 30 }, (_, i) => payLine(i, PREVIEW_JOB_ID, i === 0 ? 1257.5 : 15)) },
  { id: 'po2', clinic_id: 'preview-clinic', profile_id: 'p1', period_start: '2026-10-01', period_end: '2026-10-31', total: 820, status: 'makstud' as const, paid_at: '2026-11-02', note: null, created_by: null, created_at: '',
    lines: [payLine(40, PREVIEW_JOB_ID, 820)] },
  { id: 'po3', clinic_id: 'preview-clinic', profile_id: 'p2', period_start: '2026-10-01', period_end: '2026-10-31', total: 410, status: 'kinnitatud' as const, paid_at: null, note: null, created_by: null, created_at: '',
    lines: [payLine(41, PREVIEW_JOB_ID, 410)] },
]
const PAY_NAMES: Record<string, string> = { p1: 'Mari-Liis', p2: 'Jaan', p3: 'Tehnik' }
const page = q.get('page')
const editKind = q.get('job') as EditJobKind | null
const jobId = editKind && EDIT_JOBS[editKind] ? EDIT_JOBS[editKind].id : PREVIEW_JOB_ID
const { data } = await supabase.from('jobs').select('*').eq('id', jobId)
const job = (data ?? [])[0]
const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={client}>
      <PipelineProvider>
        <CaseListOfferProvider>
        {page === 'board'
          ? <JobsPage />
          : page === 'phone'
          ? <MobileApp />
          : page === 'login'
          ? <LoginPage />
          : page === 'calendar'
          ? <CalendarPage />
          : page === 'patients'
          // Patients (06): the search page on made-up patients (dev/previewPatients).
          ? <Shell view="patients" primary="patient">
              <PatientsView jobs={jobsOfPatients(BOARD_JOBS)} onJobClick={() => {}} search="" onSearchChange={() => {}} />
            </Shell>
          : page === 'invoices'
          // Invoices (07): made-up invoices (dev/previewMoney).
          ? <Shell view="arved" primary="invoice"><InvoicesView jobs={BOARD_JOBS} onOpenSettings={() => {}} /></Shell>
          : page === 'payroll'
          // Payroll (08): the board's jobs, made-up pay rules (dev/previewMoney).
          ? <Shell view="tootasud" primary="none"><PayrollView jobs={BOARD_JOBS} onOpenJob={() => {}} /></Shell>
          : page === 'stock'
          // Stock (09): made-up lots (dev/previewMoney).
          ? <Shell view="stock" primary="stock"><StockView jobs={BOARD_JOBS} /></Shell>
          : page === 'orders'
          // Orders (10): made-up orders from the Network (dev/previewOrders).
          ? <Shell view="orders" primary="none"><OrdersView /></Shell>
          : page === 'team'
          // Team: the made-up profiles (dev/previewFetch); a person's page ends in the Danger zone.
          ? <Shell view="workers" primary="none"><WorkersPage /></Shell>
          : page === 'requests'
          // Requests, Clients and Statistics in the shell (whatever the made-up data gives them).
          ? <Shell view="taotlused" primary="none"><RequestsInbox /></Shell>
          : page === 'clients'
          ? <Shell view="kliendid" primary="none"><CustomersView /></Shell>
          : page === 'stats'
          ? <Shell view="stats" primary="none"><Dashboard jobs={BOARD_JOBS} /></Shell>
          : page === 'overview'
          // Overview (04) on the board's made-up jobs.
          ? <Shell view="overview" primary="job"><OverviewView jobs={BOARD_JOBS} loading={false} onJobClick={() => {}} onNavigate={() => {}} /></Shell>
          : page === 'steptimes'
          // Reports -> Step times (sql/185), the owner's view of made-up rows.
          ? <main className="theme-page min-h-screen bg-bg px-6 py-5"><StepTimesView window={{ from: null, to: null }} /></main>
          : page === 'card'
          // A board card whose estimate is two days after its due date (sql/186).
          ? <main className="theme-page min-h-screen bg-bg p-6"><div className="w-72"><JobCard job={job as never} onClick={() => {}} lateDays={2}
              stepDue={{ stageKey: 'printimine', at: PREVIEW_STEP_DUES['st-3'].due_at! }} /></div></main>
          : page === 'phoneflow'
          ? <PhoneFlowPreview job={job as never} />
          : page === 'addjobflow'
          ? <AddJobFlowPreview job={job as never} only={q.get('only') === '1'} />
          : page === 'payexport'
          ? <main className="theme-page min-h-screen bg-bg">
              <PayDownloadDialog payouts={PAYOUTS} jobs={job ? [job as never] : []} nameOf={id => PAY_NAMES[id] ?? id} contractor={() => false}
                clinicName="Wivo Clinic" onClose={() => {}} now={new Date('2026-10-20T12:00:00')} />
            </main>
          : page === 'settings' && q.get('shell') === '1'
          // Settings (11) in the app's shell, as the app shows it.
          ? <Shell view="settings" primary="none"><div className="flex min-h-0 flex-1 flex-col overflow-hidden"><SettingsPage onOpenView={() => {}} /></div></Shell>
          : page === 'settings'
          ? <main className="theme-page flex h-screen flex-col overflow-hidden bg-bg"><SettingsPage onOpenView={() => {}} /></main>
          : <>
              {/* &pos=fullscreen: as the app opens a job (its default), over the Jobs page. */}
              {q.get('pos') === 'fullscreen' ? <JobsPage /> : <div className="min-h-screen bg-bg" />}
              <JobDetailPanel job={job as never} onClose={() => {}} onSave={async () => {}} position={q.get('pos') === 'fullscreen' ? 'fullscreen' : 'side'} />
            </>}
        </CaseListOfferProvider>
      </PipelineProvider>
    </QueryClientProvider>
  </StrictMode>,
)
