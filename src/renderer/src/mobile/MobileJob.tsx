/**
 * One job on the phone: who and what at the top, then Steps, Chat, Photos and
 * Details, with the step button under the thumb (mobile/JobActionBar). A job
 * shared with us is the desktop's own partner panel (same limited view, same
 * RLS) — and no camera: a partner adds design and print files only.
 */
import { useEffect, useId, useRef, useState } from 'react'
import { format, isPast } from 'date-fns'
import { CalendarDays, Camera, Loader2, MoreHorizontal, Workflow, Zap } from 'lucide-react'
import { useFreshJobOnOpen, useJobs } from '../hooks/useJobs'
import { useMarkJobSeen } from '../hooks/useJobActivity'
import { useJobById } from '../hooks/useJobSearch'
import { usePartnerJobs, type PartnerJob } from '../hooks/usePartners'
import { useAuth } from '../context/AuthContext'
import { usePipeline } from '../context/PipelineContext'
import { supabase } from '../lib/supabase'
import { enqueueUpload } from '../lib/uploadQueue'
import { confirmSharedUpload } from '../lib/sharedUpload'
import { StatusPill } from '../components/ui/StatusPill'
import { Floating } from '../components/ui/Layer'
import { JobFiles, useJobFileList } from '../components/Files/JobFiles'
import { useJobNodes } from '../components/JobDetail/useJobNodes'
import { JobConversation } from '../components/Conversation/JobConversation'
import { useConversation, useConversationUnread } from '../hooks/useJobConversation'
import { openStepThread } from '../lib/stepThread'
import { JobSteps, useMayEditJobStages } from '../components/JobDetail/JobSteps'
import { OptionDoers } from '../components/JobDetail/OptionDoers'
import { PartnerJobPanel } from '../components/Partners/PartnerJobsView'
import { PhoneCamera } from './PhoneCamera'
import { MobileDeleteJob } from './MobileDeleteJob'
import { FlowTimeline } from './FlowTimeline'
import { JobActionBar, useJobAction } from './JobActionBar'
import { onJobTabAsked, takeJobTab, PHONE_JOB_TABS, type PhoneJobTab } from './jobTab'
import { rememberJob } from './recentJobs'
import { PhoneBackBar, RoundButton } from './ui'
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
  return (
    <>
      <PhoneBackBar onBack={onClose} />
      {isLoading || sharedLoading || byId.isLoading
        ? <div className="grid place-items-center py-10"><Loader2 className="animate-spin text-page-muted" /></div>
        : <p className="p-6 text-center text-sm text-page-muted">{t('mobile.jobNotFound')}</p>}
    </>
  )
}

function SharedJob({ job, onClose }: { job: PartnerJob; onClose: () => void }) {
  return (
    <>
      <PhoneBackBar onBack={onClose} />
      <PartnerJobPanel job={job} onClose={onClose} page />
    </>
  )
}

const TAB_LABEL: Record<PhoneJobTab, Parameters<typeof t>[0]> = {
  steps: 'phone.job.steps', chat: 'phone.job.chat', photos: 'phone.job.photos', details: 'phone.job.details',
}

function OwnJob({ job, onClose }: { job: Job; onClose: () => void }) {
  const { user } = useAuth()
  const { stageMap, doneStageKey } = usePipeline()
  const [shooting, setShooting] = useState(false)
  // A photo onto the job is a file on it: Edit jobs, as on the desktop.
  // A person on one of the job's stages with Add files adds one too; the database decides.
  const perms = usePermissions()
  const canEdit = perms.can('jobs.write') || perms.can('files.write')
  // Opening a job is a `view` in the audit log (sql/078), as on the desktop.
  useEffect(() => { void supabase.rpc('log_job_view', { p_job: job.id }).then(() => {}, () => {}) }, [job.id])
  // The menu's "Recent": the last jobs opened on this phone.
  useEffect(() => { if (user?.id) rememberJob(user.id, job.id) }, [user?.id, job.id])

  // A job opens on its steps; a notice about its talk opens Chat.
  const [tab, setTab] = useState<PhoneJobTab>('steps')
  useEffect(() => {
    const take = () => { const asked = takeJobTab(job.id); if (asked) setTab(asked) }
    take()
    return onJobTabAsked(take)
  }, [job.id])
  const tabsId = useId()
  const nodesView = useJobNodes(job)
  const { data: conversation = [] } = useConversation(job.id)
  const unread = useConversationUnread(job.id, conversation)
  const { markSeen } = unread
  useEffect(() => { if (tab === 'chat') markSeen() }, [tab, markSeen])
  const { data: files = [] } = useJobFileList(job.id)

  // The switch over the steps: every work item, or one.
  const [itemPick, setItemPick] = useState<string | null>(null)
  const itemId = nodesView.items.some(i => i.id === itemPick) ? itemPick : null
  const action = useJobAction(job, nodesView, itemId)
  // Room under the last card for the sticky button, so the card scrolls fully above it.
  const [barHeight, setBarHeight] = useState(0)

  // "Edit steps" in the more menu opens JobSteps' own Edit flow.
  const [openEdit, setOpenEdit] = useState(0)
  const { data: mayEditSteps = false } = useMayEditJobStages(job.id, nodesView.nodes.length > 0)
  const [more, setMore] = useState(false)
  const moreAt = useRef<HTMLSpanElement>(null)

  const items = (job.work_items ?? []).filter(w => w.too)
  const chips = [...new Set(items.length ? items.map(w => w.too) : job.too ? [job.too] : [])]
  const teeth = [...new Set((items.length ? items.map(w => w.hambad ?? '') : [job.hambad ?? '']).flatMap(s => s.split(',')).map(s => s.trim()).filter(Boolean))]
  const due = job.valmis_aeg ? new Date(job.valmis_aeg) : null
  const late = !!due && isPast(due) && job.status !== doneStageKey

  return (
    <>
      <PhoneBackBar onBack={onClose} right={mayEditSteps && (
        <span ref={moreAt}>
          <RoundButton label={t('phone.job.more')} onClick={() => setMore(m => !m)} data="more">
            <MoreHorizontal size={22} aria-hidden="true" />
          </RoundButton>
        </span>
      )} />
      <Floating anchor={moreAt} open={more} onClose={() => setMore(false)} placement="bottom-end" data="phone-job-more"
        role="menu" label={t('phone.job.more')}
        className="min-w-[200px] rounded-2xl border border-ink-faint/20 bg-bg-card p-1.5 shadow-panel">
        <button type="button" role="menuitem"
          onClick={() => { setMore(false); setTab('steps'); setOpenEdit(n => n + 1) }}
          className="flex min-h-[48px] w-full items-center gap-2.5 rounded-xl px-3 text-left text-[15px] font-semibold text-ink active:bg-accent/10">
          <Workflow size={19} aria-hidden="true" /> {t('phone.job.editSteps')}
        </button>
      </Floating>

      <main className="mx-auto max-w-xl space-y-3 px-4 pt-2" data-phone-job
        style={{ paddingBottom: barHeight ? `calc(${barHeight}px + env(safe-area-inset-bottom) + 0.75rem)` : '7rem' }}>
        <section className="space-y-2.5 px-1">
          <div className="flex items-start gap-2">
            <div className="min-w-0 flex-1">
              <h1 className="break-words text-[27px] font-bold leading-tight tracking-tight text-page-ink">{job.patsient || '—'}</h1>
              <p className="mt-1 flex flex-wrap items-center gap-x-2 text-[13px] text-page-muted">
                <span className="font-mono">{job.job_code ?? '—'}</span>
                {job.kiirtoo && <span className="flex items-center gap-0.5 font-semibold text-page-ink"><Zap size={12} aria-hidden="true" />{t('mobile.rush')}</span>}
              </p>
            </div>
            <span className="flex-shrink-0">{stageMap[job.status] ? <StatusPill status={job.status} /> : <span className="text-xs text-page-muted">{job.status}</span>}</span>
          </div>
          {chips.length > 0 && (
            <ul className="flex flex-wrap gap-1.5" aria-label={t('partners.workItems')}>
              {chips.map(c => <li key={c} className="phone-row rounded-full px-3.5 py-1.5 text-[13px] font-semibold text-accent-dark">{c}</li>)}
            </ul>
          )}
          <dl className="flex flex-wrap items-center gap-x-5 gap-y-2 text-[14px]">
            {teeth.length > 0 && <Fact label={t('phone.job.teeth')} value={teeth.join(', ')} />}
            {job.varv && <Fact label={t('partners.shade')} value={job.varv} />}
          </dl>
          {due && (
            <p data-phone-due={late ? 'overdue' : 'due'}
              className={`flex w-fit items-center gap-2 text-[14px] font-semibold ${late ? 'rounded-full bg-red-100 px-3 py-1.5 text-red-700' : 'text-page-ink'}`}>
              <CalendarDays size={17} aria-hidden="true" />
              {t(late ? 'phone.job.overdue' : 'phone.job.due', { date: format(due, 'd MMM HH:mm', { locale: dateLocale }) })}
            </p>
          )}
        </section>

        <Tabs tab={tab} onTab={k => { if (k !== 'steps') setOpenEdit(0); setTab(k) }} idBase={tabsId}
          counts={{ chat: unread.unread, photos: files.length }} />

        {tab === 'steps' && (
          <div id={`${tabsId}-panel-steps`} role="tabpanel" aria-labelledby={`${tabsId}-tab-steps`} className="space-y-3">
            {/* At the last stage and still at the lab: send it, as on the desk. */}
            <div className="flex empty:hidden"><MarkSentButton job={job} className="h-12 w-full text-base" /></div>
            {nodesView.nodes.length > 0 ? (
              <section className="card rounded-3xl p-3">
                {nodesView.items.length > 1 && (
                  <div role="group" aria-label={t('phone.job.itemSwitch')} data-phone-item-switch
                    className="mb-3 flex gap-1.5 overflow-x-auto pb-1 [scrollbar-width:none]">
                    {[{ id: null as string | null, label: t('phone.job.allItems') }, ...nodesView.items].map(i => (
                      <button key={i.id ?? 'all'} type="button" aria-pressed={itemId === i.id} onClick={() => setItemPick(i.id)}
                        className={`min-h-[44px] flex-shrink-0 rounded-full px-4 text-[14px] font-semibold ${itemId === i.id ? 'bg-seg text-seg-ink' : 'border border-ink-faint/30 bg-bg-card text-ink-soft'}`}>
                        {i.label}
                      </button>
                    ))}
                  </div>
                )}
                <JobSteps job={job} phone openEdit={openEdit}
                  renderList={p => <FlowTimeline {...p} itemId={itemId} buttonIds={action.buttonIds} />} />
              </section>
            ) : (
              <p className="card rounded-3xl p-4 text-sm text-ink-muted">{t('phone.job.noSteps')}</p>
            )}
          </div>
        )}

        {tab === 'chat' && (
          <div id={`${tabsId}-panel-chat`} role="tabpanel" aria-labelledby={`${tabsId}-tab-chat`} className="card rounded-3xl p-3">
            <JobConversation jobId={job.id} view={nodesView} camera onOpenStep={stageId => openStepThread(job.id, stageId)} />
          </div>
        )}
        {/* A step's thread is JobSteps' own panel: off the Steps tab it is opened from there. */}
        {tab !== 'steps' && <div className="hidden"><JobSteps job={job} phone renderList={() => null} /></div>}

        {tab === 'photos' && (
          <div id={`${tabsId}-panel-photos`} role="tabpanel" aria-labelledby={`${tabsId}-tab-photos`} className="space-y-3">
            {canEdit && (
              <button type="button"
                onClick={async () => { if (await confirmSharedUpload(job.id, [{ name: 'photo.jpg', type: 'photo' }])) setShooting(true) }}
                className="btn-primary flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl text-base">
                <Camera size={18} aria-hidden="true" /> {t('mobile.photoOntoJob')}
              </button>
            )}
            {!canEdit && <p className="text-xs text-page-muted">{t('jobDetail.readOnly', { perm: t('usePermissions.editJobs') })}</p>}
            {shooting && <PhoneCamera onFile={f => enqueueUpload(job.id, f, 'photo')} onClose={() => setShooting(false)} />}
            <div className="card rounded-3xl p-3"><JobFiles jobId={job.id} steps={{ view: nodesView, onOpenConversation: () => setTab('chat') }} /></div>
          </div>
        )}

        {tab === 'details' && (
          <div id={`${tabsId}-panel-details`} role="tabpanel" aria-labelledby={`${tabsId}-tab-details`} className="space-y-3">
            {(items.length > 0 || job.materjal || job.kirjeldus) && (
              <section className="card space-y-3 rounded-3xl p-4">
                {items.length > 0 ? (
                  <div>
                    <p className="text-[11px] uppercase tracking-wider text-ink-muted">{t('partners.workItems')}</p>
                    <ul className="text-sm">
                      {items.map((w, i) => <li key={i}>{w.too} · <span className="font-mono text-xs">{w.hambad}</span>{w.materjal ? ` · ${w.materjal}` : ''}</li>)}
                    </ul>
                  </div>
                ) : job.materjal ? (
                  <dl><Field label={t('partners.material')} value={job.materjal} /></dl>
                ) : null}
                {job.kirjeldus && <dl><Field label={t('partners.description')} value={<span className="whitespace-pre-wrap">{job.kirjeldus}</span>} /></dl>}
              </section>
            )}
            {/* Sent: Received, or a delivery problem (sql/145), as on the desk. */}
            <div className="empty:hidden"><JobDelivery job={job} /></div>
            {/* A job from a Network order: its conversation, folded as on the desk. */}
            <div className="empty:hidden"><JobOrderThread jobId={job.id} /></div>
            {/* Fitted / Needs adjustment and ratings (sql/144), as on the desk. */}
            <div className="empty:hidden"><JobFeedback job={job} /></div>
            {/* The chosen options and who makes each (sql/130), thumb-sized. */}
            <OptionDoers job={job} size="lg" className="card rounded-3xl p-4" />

            <section className="card space-y-2 rounded-3xl p-4">
              <h2 className="text-[11px] uppercase tracking-wider text-ink-muted">{t('phone.job.history')}</h2>
              <ol className="space-y-2">
                {[...(job.revisions ?? [])].sort((a, b) => (b.ts ?? '').localeCompare(a.ts ?? '')).map((r, i, all) => (
                  <li key={r.id} className="text-sm">
                    <span className="font-semibold text-ink">{t('jobDetail.revision3', { n: all.length - i })}</span>
                    <span className="text-ink-muted"> · {r.ts ? format(new Date(r.ts), 'd MMM yyyy HH:mm', { locale: dateLocale }) : '—'}</span>
                    {r.note?.trim() && <p className="whitespace-pre-wrap text-ink-soft">{r.note}</p>}
                  </li>
                ))}
                <li className="text-sm"><span className="font-semibold text-ink">{t('jobDetail.lastEdited')}</span>
                  <span className="text-ink-muted"> · {job.updated_at ? format(new Date(job.updated_at), 'd MMM yyyy HH:mm', { locale: dateLocale }) : '—'}</span></li>
                <li className="text-sm"><span className="font-semibold text-ink">{t('jobDetail.jobCreated')}</span>
                  <span className="text-ink-muted"> · {job.created_at ? format(new Date(job.created_at), 'd MMM yyyy HH:mm', { locale: dateLocale }) : '—'}</span></li>
              </ol>
            </section>

            {/* Last, away from the thumb's usual path: as on the desk, Delete jobs and "Delete? Yes". */}
            <MobileDeleteJob jobId={job.id} jobCode={job.job_code} onDeleted={onClose} />
          </div>
        )}
      </main>

      {/* In Chat the foot of the screen is the message field. */}
      {tab !== 'chat' && (
        <JobActionBar job={job} view={nodesView} action={action} mayAddFiles={canEdit} onFiles={() => setTab('photos')} onHeight={setBarHeight} />
      )}
    </>
  )
}

function Tabs({ tab, onTab, idBase, counts }: {
  tab: PhoneJobTab; onTab: (t: PhoneJobTab) => void; idBase: string
  counts: Partial<Record<PhoneJobTab, number>>
}) {
  const keyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return
    e.preventDefault()
    const i = PHONE_JOB_TABS.indexOf(tab)
    const next = PHONE_JOB_TABS[(i + (e.key === 'ArrowRight' ? 1 : -1) + PHONE_JOB_TABS.length) % PHONE_JOB_TABS.length]
    onTab(next)
    e.currentTarget.querySelector<HTMLElement>(`[data-tab="${next}"]`)?.focus()
  }
  return (
    <div role="tablist" aria-label={t('phone.job.sections')} onKeyDown={keyDown} className="phone-row flex gap-1 rounded-2xl p-1">
      {PHONE_JOB_TABS.map(k => (
        <button key={k} type="button" role="tab" data-tab={k} id={`${idBase}-tab-${k}`}
          aria-selected={tab === k} aria-controls={`${idBase}-panel-${k}`} tabIndex={tab === k ? 0 : -1}
          onClick={() => onTab(k)}
          className={`flex min-h-[44px] min-w-0 flex-1 items-center justify-center gap-1 rounded-xl px-1 text-[13px] font-semibold ${tab === k ? 'bg-seg text-seg-ink' : 'text-ink-soft'}`}>
          <span className="truncate">{t(TAB_LABEL[k])}</span>
          {(counts[k] ?? 0) > 0 && <span className="text-[11px] tabular-nums">{counts[k]}</span>}
        </button>
      ))}
    </div>
  )
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline gap-1.5">
      <dt className="text-page-muted">{label}</dt>
      <dd className="font-semibold text-page-ink">{value}</dd>
    </div>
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
