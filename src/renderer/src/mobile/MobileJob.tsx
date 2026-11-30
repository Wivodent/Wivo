/**
 * One job on the phone: basic info, files, a photo straight onto the job,
 * and the job's thread. A job shared with us is the desktop's own partner
 * panel (same limited view, same RLS) — and no camera: a partner adds design
 * and print files only.
 */
import { useEffect, useId, useState } from 'react'
import { format } from 'date-fns'
import { Camera, Loader2, Zap } from 'lucide-react'
import { useFreshJobOnOpen, useJobs } from '../hooks/useJobs'
import { useMarkJobSeen } from '../hooks/useJobActivity'
import { useJobById } from '../hooks/useJobSearch'
import { usePartnerJobs, type PartnerJob } from '../hooks/usePartners'
import { usePipeline } from '../context/PipelineContext'
import { supabase } from '../lib/supabase'
import { enqueueUpload } from '../lib/uploadQueue'
import { confirmSharedUpload } from '../lib/sharedUpload'
import { StatusPill } from '../components/ui/StatusPill'
import { JobFiles, useJobFileList } from '../components/Files/JobFiles'
import { JobPageTabs, useJobPageTab } from '../components/JobDetail/JobPageTabs'
import { useJobNodes } from '../components/JobDetail/useJobNodes'
import { JobConversation } from '../components/Conversation/JobConversation'
import { useConversation, useConversationUnread } from '../hooks/useJobConversation'
import { openStepThread } from '../lib/stepThread'
import { JobSteps } from '../components/JobDetail/JobSteps'
import { OptionDoers } from '../components/JobDetail/OptionDoers'
import { PartnerJobPanel } from '../components/Partners/PartnerJobsView'
import { PhoneCamera } from './PhoneCamera'
import { MobileDeleteJob } from './MobileDeleteJob'
import type { Job } from '../types/job'
import { usePermissions } from '../hooks/usePermissions'
import { MarkSentButton } from '../components/Network/MarkSent'
import { JobFeedback } from '../components/Feedback/Feedback'
import { JobDelivery } from '../components/Delivery/JobDelivery'
import { JobOrderThread } from '../components/Network/OrderThread'
import { t, dateLocale } from '@/lib/i18n'

export function MobileJob({ id, onClose }: { id: string; onClose: () => void }) {
  const { data: jobs, isLoading } = useJobs()
  // Read fresh on opening: another device's change is on screen at once.
  useFreshJobOnOpen(id)
  // Opened: no longer "new" for me, here and on my other devices (sql/136).
  useMarkJobSeen(id)
  const { data: shared, isLoading: sharedLoading } = usePartnerJobs('')
  const loaded = jobs?.find(j => j.id === id)
  const partner = shared?.find(s => s.job_id === id)
  // A search result can be a job outside the ones loaded (an old one): ask
  // for it by id. RLS answers as for the list.
  const byId = useJobById(id, !isLoading && !loaded && !sharedLoading && !partner)
  const own = loaded ?? byId.data ?? undefined

  if (own) return <OwnJob job={own} onClose={onClose} />
  if (partner) return <SharedJob job={partner} onClose={onClose} />
  if (isLoading || sharedLoading || byId.isLoading) return <div className="grid place-items-center py-10"><Loader2 className="animate-spin text-page-muted" /></div>
  return <p className="p-6 text-center text-sm text-page-muted">{t('mobile.jobNotFound')}</p>
}

function SharedJob({ job, onClose }: { job: PartnerJob; onClose: () => void }) {
  return <PartnerJobPanel job={job} onClose={onClose} page />
}

function OwnJob({ job, onClose }: { job: Job; onClose: () => void }) {
  const { stageMap } = usePipeline()
  const [shooting, setShooting] = useState(false)
  // A photo onto the job is a file on it: Edit jobs, as on the desktop.
  // A person on one of the job's stages with Add files adds one too; the database decides.
  const perms = usePermissions()
  const canEdit = perms.can('jobs.write') || perms.can('files.write')
  // Opening a job is a `view` in the audit log (sql/078), as on the desktop.
  useEffect(() => { void supabase.rpc('log_job_view', { p_job: job.id }).then(() => {}, () => {}) }, [job.id])

  const items = (job.work_items ?? []).filter(w => w.too)
  // The tabs (§14.1 7): kept per person, as on the desk.
  const [tab, setTab] = useJobPageTab()
  const tabsId = useId()
  const nodesView = useJobNodes(job)
  const { data: conversation = [] } = useConversation(job.id)
  const unread = useConversationUnread(job.id, conversation)
  const { markSeen } = unread
  useEffect(() => { if (tab === 'conversation') markSeen() }, [tab, markSeen])
  const { data: files = [] } = useJobFileList(job.id)
  const due = job.valmis_aeg ? new Date(job.valmis_aeg) : null

  return (
    <main className="space-y-5 p-3">
      <section className="space-y-2 rounded-xl border border-ink-faint/20 bg-bg-card p-3">
        <div className="flex items-center gap-2">
          <span className="font-mono text-xs text-ink-muted">{job.job_code ?? '—'}</span>
          {job.kiirtoo && <span className="flex items-center gap-0.5 text-xs font-semibold text-amber-500"><Zap size={12} aria-hidden="true" />{t('mobile.rush')}</span>}
          <span className="ml-auto">{stageMap[job.status] ? <StatusPill status={job.status} /> : job.status}</span>
        </div>
        <h1 className="text-lg font-semibold">{job.patsient || '—'}</h1>
        <dl className="grid grid-cols-2 gap-x-3 gap-y-2 text-sm">
          <Field label={t('partners.due')} value={due ? format(due, 'd MMM yyyy HH:mm', { locale: dateLocale }) : null} />
          <Field label={t('partners.shade')} value={job.varv} />
          {items.length === 0 && <Field label={t('partners.job')} value={job.too} />}
          {items.length === 0 && <Field label={t('partners.teethHeader')} value={job.hambad} />}
          {items.length === 0 && <Field label={t('partners.material')} value={job.materjal} />}
        </dl>
        {items.length > 0 && (
          <div>
            <p className="text-[11px] uppercase tracking-wider text-ink-muted">{t('partners.workItems')}</p>
            <ul className="text-sm">
              {items.map((w, i) => <li key={i}>{w.too} · <span className="font-mono text-xs">{w.hambad}</span>{w.materjal ? ` · ${w.materjal}` : ''}</li>)}
            </ul>
          </div>
        )}
        {job.kirjeldus && <Field label={t('partners.description')} value={<span className="whitespace-pre-wrap">{job.kirjeldus}</span>} />}
      </section>

      {/* The stage bar: people on each stage, "I started", forward and back, as on the
          desk, with thumb-sized circles (docs/WORKFLOW-STAGES.md §13). */}
      <section className="rounded-xl border border-ink-faint/20 bg-bg-card p-3">
        <JobSteps job={job} phone />
      </section>

      {/* Details · Conversation · Files · History, as on the desk (§14.1 7). */}
      <JobPageTabs tab={tab} onTab={setTab} idBase={tabsId} segmented
        counts={{ unread: unread.unread, mentions: unread.mentions, files: files.length, history: (job.revisions?.length ?? 0) + 2 }} />

      {tab === 'details' && (
      <div id={`${tabsId}-panel-details`} role="tabpanel" aria-labelledby={`${tabsId}-tab-details`} className="space-y-5">
      {/* At the last stage and still at the lab: send it, as on the desk. */}
      <div className="flex empty:hidden"><MarkSentButton job={job} className="h-12 w-full text-base" /></div>
      {/* Sent: Received, or a delivery problem (sql/145), as on the desk. */}
      <div className="empty:hidden"><JobDelivery job={job} /></div>
      {/* A job from a Network order: its conversation, folded as on the desk. */}
      <div className="empty:hidden"><JobOrderThread jobId={job.id} /></div>
      {/* Fitted / Needs adjustment and ratings (sql/144), as on the desk. */}
      <div className="empty:hidden"><JobFeedback job={job} /></div>

      {/* The chosen options and who makes each (sql/130), thumb-sized. */}
      <OptionDoers job={job} size="lg" className="rounded-xl border border-ink-faint/20 bg-bg-card p-3" />
      </div>
      )}

      {tab === 'files' && (
      <div id={`${tabsId}-panel-files`} role="tabpanel" aria-labelledby={`${tabsId}-tab-files`} className="space-y-3">
      {canEdit && (
        <button type="button"
          onClick={async () => { if (await confirmSharedUpload(job.id, [{ name: 'photo.jpg', type: 'photo' }])) setShooting(true) }}
          className="btn-primary flex w-full items-center justify-center gap-2 py-3 text-base">
          <Camera size={18} aria-hidden="true" /> {t('mobile.photoOntoJob')}
        </button>
      )}
      {!canEdit && <p className="text-xs text-page-muted">{t('jobDetail.readOnly', { perm: t('usePermissions.editJobs') })}</p>}
      {shooting && <PhoneCamera onFile={f => enqueueUpload(job.id, f, 'photo')} onClose={() => setShooting(false)} />}

      <div className="card p-3"><JobFiles jobId={job.id} steps={{ view: nodesView, onOpenConversation: () => setTab('conversation') }} /></div>
      </div>
      )}

      {tab === 'conversation' && (
        <div id={`${tabsId}-panel-conversation`} role="tabpanel" aria-labelledby={`${tabsId}-tab-conversation`} className="card p-3">
          <JobConversation jobId={job.id} view={nodesView} camera onOpenStep={stageId => openStepThread(job.id, stageId)} />
        </div>
      )}

      {tab === 'history' && (
        <ol id={`${tabsId}-panel-history`} role="tabpanel" aria-labelledby={`${tabsId}-tab-history`} className="card space-y-2 p-3">
          {[...(job.revisions ?? [])].sort((a, b) => (b.ts ?? '').localeCompare(a.ts ?? '')).map((r, i, all) => (
            <li key={r.id} className="text-sm">
              <span className="font-semibold text-ink">{t('jobDetail.revision3', { n: all.length - i })}</span>
              <span className="text-ink-muted"> · {r.ts ? format(new Date(r.ts), 'd MMM yyyy HH:mm', { locale: dateLocale }) : '—'}</span>
              {r.note?.trim() && <p className="text-ink-soft whitespace-pre-wrap">{r.note}</p>}
            </li>
          ))}
          <li className="text-sm"><span className="font-semibold text-ink">{t('jobDetail.lastEdited')}</span>
            <span className="text-ink-muted"> · {job.updated_at ? format(new Date(job.updated_at), 'd MMM yyyy HH:mm', { locale: dateLocale }) : '—'}</span></li>
          <li className="text-sm"><span className="font-semibold text-ink">{t('jobDetail.jobCreated')}</span>
            <span className="text-ink-muted"> · {job.created_at ? format(new Date(job.created_at), 'd MMM yyyy HH:mm', { locale: dateLocale }) : '—'}</span></li>
        </ol>
      )}

      {/* Last, away from the thumb's usual path: as on the desk, Delete jobs and "Delete? Yes". */}
      <MobileDeleteJob jobId={job.id} jobCode={job.job_code} onDeleted={onClose} />
    </main>
  )
}

function Field({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div>
      <dt className="text-[11px] uppercase tracking-wider text-ink-muted">{label}</dt>
      <dd className="text-sm text-ink">{value ?? '—'}</dd>
    </div>
  )
}
