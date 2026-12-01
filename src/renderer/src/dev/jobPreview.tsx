/**
 * DEV ONLY: the job page (JobDetailPanel, read view) of the test copy's job
 * TF-FO-261201-001 with its Network order conversation, on made-up data and
 * with no database (dev/previewFetch). ?theme=hele|contrast, ?tab=details|conversation.
 *
 *   npm run job:preview   → http://localhost:5183/job-preview.html
 *   npm run job:shots     → screenshots in docs/job-preview/
 */
import { installPreviewFetch, PREVIEW_JOB_ID } from './previewFetch'
import '../styles/index.css'

installPreviewFetch()
const q = new URLSearchParams(location.search)
const theme = q.get('theme') === 'contrast' ? 'contrast' : 'hele'
document.documentElement.dataset.theme = theme
// The settings store applies its own theme when it loads (stores/useSettings): give it this one.
try {
  localStorage.setItem('wivo_lang', 'en')
  const saved = JSON.parse(localStorage.getItem('wivo_settings_v2') ?? '{}') as Record<string, unknown>
  localStorage.setItem('wivo_settings_v2', JSON.stringify({ ...saved, teema: theme }))
} catch { /* private window */ }

// After the shim: every module below that asks the database asks it.
const [{ StrictMode }, { createRoot }, { QueryClient, QueryClientProvider }, { PipelineProvider }, { JobDetailPanel }, { supabase }] = await Promise.all([
  import('react'), import('react-dom/client'), import('@tanstack/react-query'), import('../context/PipelineContext'),
  import('../components/JobDetail/JobDetailPanel'), import('../lib/supabase'),
])
const { data } = await supabase.from('jobs').select('*').eq('id', PREVIEW_JOB_ID)
const job = (data ?? [])[0]
const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={client}>
      <PipelineProvider>
        <div className="min-h-screen bg-bg" />
        <JobDetailPanel job={job as never} onClose={() => {}} onSave={async () => {}} position="side" />
      </PipelineProvider>
    </QueryClientProvider>
  </StrictMode>,
)
