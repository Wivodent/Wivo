/**
 * DEV ONLY: a flow job's steps on the job page (JobSteps: Simple and Flow),
 * with no database. stage-toggle.html answers every request itself and
 * records it; stageToggle.browser.test.ts drives the page in a headless
 * browser (hide / show skipped, Simple / Flow, many times) and checks that the
 * steps drawn never change and that nothing is written.
 *
 * The job is shaped like FUL-26-0135 (test copy, 2026-11-30): three items,
 * each with its own Design, Printing, Cleaning, Glazing and Done (a flow job
 * holds each step once per item), doers alternating, one Glazing skipped.
 */
import { createRoot } from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import '../styles/index.css'
import { AuthProvider } from '../context/AuthContext'
import { PipelineProvider } from '../context/PipelineContext'
import { JobSteps } from '../components/JobDetail/JobSteps'

const ITEMS = ['i1', 'i2', 'i3']
const STEPS = ['disain', 'print', 'puhastus', 'glasuur', 'valmis']
const PEOPLE = ['p-ma', 'p-te']

/** The job's rows as job_stage returns them (one per step per item). */
export const ROWS = STEPS.flatMap((key, si) => ITEMS.map((item, ii) => ({
  id: `row-${key}-${item}`, stage_key: key, position: si * ITEMS.length + ii, task: null,
  skipped_at: key === 'glasuur' && item === 'i2' ? '2026-11-30T10:00:00Z' : null,
  started_at: null, started_by: null,
  done_at: si === 0 ? '2026-11-30T09:00:00Z' : null, done_by: null,
  job_stage_person: [{ profile_id: PEOPLE[(si + ii) % 2] }],
  work_item_ids: [item],
})))

declare global { interface Window { __answers: Record<string, unknown>; __requests: { method: string; path: string }[]; __rows: typeof ROWS } }
window.__answers = {
  '/rest/v1/job_stage': ROWS,
  '/rpc/may_edit_job_stages': true,
  '/rpc/can_move_stage': false,
}
window.__rows = ROWS

const job = {
  id: 'job-ful-26-0135', status: 'print', too: 'Kroon', hambad: '11,12,13',
  work_items: ITEMS.map((id, n) => ({ id, too: 'Kroon', hambad: String(11 + n), restoration: 'crown' as const })),
}

const root = document.getElementById('root')
if (root) {
  createRoot(root).render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <AuthProvider>
        <PipelineProvider>
          <main className="theme-page min-h-screen bg-bg p-4">
            <div className="card p-4" style={{ width: 1200 }}>
              <JobSteps job={job as never} />
            </div>
          </main>
        </PipelineProvider>
      </AuthProvider>
    </QueryClientProvider>,
  )
}
