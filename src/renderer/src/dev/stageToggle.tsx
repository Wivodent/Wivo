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
 * `?chat=1` adds a few messages and the Conversation under it; `&theme=contrast`.
 */
import { createRoot } from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import '../styles/index.css'
import { AuthProvider } from '../context/AuthContext'
import { PipelineProvider } from '../context/PipelineContext'
import { JobSteps } from '../components/JobDetail/JobSteps'
import { useJobNodes } from '../components/JobDetail/useJobNodes'
import { JobConversation } from '../components/Conversation/JobConversation'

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
const q = new URLSearchParams(location.search)
const chat = q.get('chat') === '1'
if (q.get('theme') === 'contrast') document.documentElement.dataset.theme = 'contrast'
/** ?chat=1: a few messages on the job, its steps and a handover (the Conversation and the step bubbles, to look at). */
const MESSAGES = chat ? [
  { id: 'm1', body: 'Patient wants it a bit brighter than A2.', author_id: 'p-me', author_name: 'Me', author_org: null, is_question: false,
    resolved_at: null, created_at: '2026-11-30T09:12:00Z', edited_at: null, mine: true, file_id: null, file_name: null, file_type: null, mentions: [] },
  { id: 'm2', body: 'Design done. @Mari-Liis margin on 12 is thin, print it slow.', author_id: 'p-te', author_name: 'Tehnik', author_org: null,
    is_question: false, resolved_at: null, created_at: '2026-11-30T11:40:00Z', edited_at: null, mine: false, file_id: 'f1', file_name: 'FUL-26-0135_veneers.stl',
    file_type: 'design', job_stage_id: 'row-disain-i1', stage_key: 'disain', kind: 'comment', mentions: ['p-ma'] },
  { id: 'm3', body: 'Margin on 12 is thin, print it slow.', author_id: 'p-te', author_name: 'Tehnik', author_org: null, is_question: false,
    resolved_at: null, created_at: '2026-11-30T11:41:00Z', edited_at: null, mine: false, file_id: null, file_name: null, file_type: null,
    job_stage_id: 'row-print-i1', stage_key: 'print', kind: 'handover', handover_from: 'row-disain-i1', handover_from_key: 'disain', mentions: [] },
  { id: 'm2b', body: 'And the 21 a touch more translucent.', author_id: 'p-te', author_name: 'Tehnik', author_org: null, is_question: false,
    resolved_at: null, created_at: '2026-11-30T11:42:00Z', edited_at: null, mine: false, file_id: null, file_name: null, file_type: null,
    job_stage_id: 'row-disain-i1', stage_key: 'disain', kind: 'comment', mentions: [] },
  { id: 'm4', body: 'Glaze glossy or natural on the crown?', author_id: 'p-ma', author_name: 'Mari-Liis', author_org: null, is_question: true,
    resolved_at: null, created_at: '2026-11-30T14:20:00Z', edited_at: null, mine: false, file_id: null, file_name: null, file_type: null,
    job_stage_id: 'row-print-i2', stage_key: 'print', kind: 'comment', mentions: [] },
] : []
window.__answers = {
  '/rest/v1/job_stage': ROWS,
  '/rpc/job_thread': MESSAGES,
  '/rpc/may_edit_job_stages': true,
  '/rpc/can_move_stage': false,
}
window.__rows = ROWS

const job = {
  id: 'job-ful-26-0135', status: 'print', too: 'Kroon', hambad: '11,12,13',
  work_items: ITEMS.map((id, n) => ({ id, too: 'Kroon', hambad: String(11 + n), restoration: 'crown' as const })),
}

function Chat() {
  const view = useJobNodes(job as never)
  return <div className="mt-4 border-t border-ink-faint/20 pt-4"><JobConversation jobId={job.id} view={view} /></div>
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
              {chat && <Chat />}
            </div>
          </main>
        </PipelineProvider>
      </AuthProvider>
    </QueryClientProvider>,
  )
}
