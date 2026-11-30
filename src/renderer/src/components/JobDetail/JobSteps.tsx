/**
 * A job's steps on the job page (docs/WORK-STEPS-PLAN.md §13.1 B): the Flow
 * view (the case flow: nodes per item, Done on the current ones, Edit flow)
 * beside the Simple view (today's step bar). Flow is the default for a job
 * with several items, Simple for one.
 *
 * A job made before the flow (its steps cover every item) is drawn as a line
 * in the Flow view, with the step bar's own rules; Edit flow is for flow jobs.
 * Every change asks the database (sql/159); an error is shown as it is.
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import { X } from 'lucide-react'
import { useQuery } from '@tanstack/react-query'
import { caseOfJob, type CaseItem } from '@shared/case'
import {
  buildFlow, flowDoers, flowPayload, flowProgress, isFlowJob, mergeNodes, nodeStates, splitNode, stepsFromNodes, withProgress,
  type FlowNode, type FlowSteps,
} from '@shared/workflow/flow'
import type { Job } from '@/types/job'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/context/AuthContext'
import { usePipeline } from '@/context/PipelineContext'
import { useWorkTypes } from '@/stores/useSettings'
import { useUpdateJob } from '@/hooks/useJobs'
import { jobStagesUnavailable, useJobStages, useRefreshJobStages } from '@/lib/jobStages'
import { flowRowsOf, jobNodes, saveJobFlow } from '@/lib/jobFlow'
import { describeError } from '../Patients/errors'
import { FlowGraph, FlowList, doerLine } from '../flow/FlowGraph'
import { FlowNodeEditor } from '../flow/FlowNodeEditor'
import { useFlowLabels, flowItemsOf } from '../flow/useFlowLabels'
import { JobStageBar } from './JobStageBar'
import { useJobNodes } from './useJobNodes'
import { JobConversation, messageCounts } from '../Conversation/JobConversation'
import { HandoverDialog } from '../Conversation/HandoverDialog'
import { useConversation } from '@/hooks/useJobConversation'
import { closeStepThread, openStepThread, useOpenStepThread } from '@/lib/stepThread'
import { t } from '@/lib/i18n'

type View = 'flow' | 'simple'

const TAB = (on: boolean) => `min-h-[34px] px-3.5 rounded-lg text-sm ${on ? 'bg-bg-card shadow-card font-bold text-accent' : 'text-ink-soft hover:text-ink'}`

export function JobSteps({ job, phone = false }: {
  job: Pick<Job, 'id' | 'status' | 'work_items' | 'too' | 'hambad'> & Partial<Pick<Job, 'assigned_to' | 'designed_by' | 'updated_at'>> & { case_meta?: Job['case_meta'] }
  /** The phone: a list, thumb-sized buttons, no step added from here. */
  phone?: boolean
}) {
  const { user, role } = useAuth()
  const { stages: clinicStages } = usePipeline()
  const { types } = useWorkTypes()
  const { data: stages = [] } = useJobStages(job.id)
  const refresh = useRefreshJobStages()
  const updateJob = useUpdateJob()
  const { labels, people, stageKeys } = useFlowLabels()
  const items: CaseItem[] = useMemo(() => caseOfJob(job, types).items, [job, types])
  const order = useMemo(() => items.map(i => i.id), [items])
  const flowItems = useMemo(() => flowItemsOf(items), [items])
  const flow = isFlowJob(flowRowsOf(stages))
  const [chosen, setChosen] = useState<View | null>(null)
  const view: View = chosen ?? (items.length > 1 ? 'flow' : 'simple')
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [editing, setEditing] = useState<FlowSteps | null>(null)
  const [open, setOpen] = useState<{ id: string; at: DOMRect } | null>(null)
  // A step thread open in the side panel (its row), and the node being marked done (with a handover).
  const thread = useOpenStepThread(job.id)
  const setThread = (stageId: string | null) => (stageId ? openStepThread(job.id, stageId) : closeStepThread())
  const [handover, setHandover] = useState<FlowNode | null>(null)
  const nodesView = useJobNodes(job)
  const { data: messages = [] } = useConversation(job.id)
  const counts = useMemo(() => messageCounts(messages), [messages])

  const { data: mayEdit = false } = useQuery<boolean>({
    queryKey: ['may_edit_job_stages', job.id],
    enabled: stages.length > 0 && flow,
    staleTime: 60_000,
    queryFn: async () => {
      const { data, error: err } = await supabase.rpc('may_edit_job_stages', { p_job: job.id })
      if (err) { if (jobStagesUnavailable(err)) return false; throw err }
      return data === true
    },
  })

  const saved = useMemo(() => jobNodes(stages, order, job.status, flow), [stages, order, job.status, flow])
  const stageOrder = useMemo(() => clinicStages.map(s => s.key), [clinicStages])
  const typed = useMemo(() => items.map(i => ({ id: i.id, type: i.too })), [items])
  const shown: FlowNode[] = useMemo(
    () => (editing ? withProgress(buildFlow(editing, order, stageOrder), saved) : saved),
    [editing, order, stageOrder, saved],
  )

  if (stages.length === 0) return null

  const states = nodeStates(shown)
  const progress = flowProgress(saved)
  const anyPeople = stages.some(s => s.people.length > 0)
  // A job made before the flow is marked done by its step bar's rule: only the step it is at.
  const canDone = (n: FlowNode) => !editing && (flow || n.stageKey === job.status)
    && (role === 'owner' || !anyPeople || n.people.includes(user?.id ?? ''))
  const run = async (key: string, fn: () => Promise<unknown>) => {
    setBusy(key)
    setError(null)
    try { await fn(); refresh(job.id) } catch (e) { setError(describeError(e)) } finally { setBusy(null) }
  }
  // Mark done offers a handover note and file for the next person (§14.1 3); without them it is Mark done.
  const done = (n: FlowNode) => setHandover(n)
  const save = () => run('save', async () => {
    await saveJobFlow(job.id, flowPayload(shown))
    // The job's own technician and designer follow the flow (pay rules, older screens).
    const d = flowDoers(shown, k => labels.stage(k).icon === 'design')
    const patch = {
      ...(d.technician && d.technician !== job.assigned_to ? { assigned_to: d.technician } : {}),
      ...(d.designer && d.designer !== job.designed_by ? { designed_by: d.designer } : {}),
    }
    if (Object.keys(patch).length && 'updated_at' in job) await updateJob.mutateAsync({ id: job.id, base: job as Job, ...patch })
    setEditing(null)
    setOpen(null)
  })
  const node = open ? shown.find(n => n.id === open.id) ?? null : null
  const named = (list: FlowNode[]) => list.map(n => `${labels.stage(n.stageKey).label} · ${doerLine(n, labels).text}`).join(', ')

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div role="tablist" aria-label={t('flow.view')} className="flex gap-1 rounded-xl bg-bg-sidebar p-1">
          <button type="button" role="tab" aria-selected={view === 'simple'} className={TAB(view === 'simple')}
            onClick={() => { setChosen('simple'); setEditing(null) }}>{t('flow.simple')}</button>
          <button type="button" role="tab" aria-selected={view === 'flow'} className={TAB(view === 'flow')}
            onClick={() => setChosen('flow')}>{t('flow.flow')}</button>
        </div>
        {view === 'flow' && flow && mayEdit && (
          editing ? (
            <span className="flex gap-2">
              <button type="button" className="min-h-[36px] px-3 rounded-lg border border-ink-faint/40 text-sm text-ink" onClick={() => { setEditing(null); setOpen(null) }}>
                {t('flow.cancel')}
              </button>
              <button type="button" disabled={busy === 'save'} className="min-h-[36px] px-3 rounded-lg bg-accent text-white text-sm font-bold disabled:opacity-50" onClick={save}>
                {t('flow.save')}
              </button>
            </span>
          ) : (
            <button type="button" className="min-h-[36px] px-3 rounded-lg border border-ink-faint/40 text-sm text-ink hover:border-accent"
              onClick={() => setEditing(stepsFromNodes(saved, typed))}>
              {t('flow.edit')}
            </button>
          )
        )}
      </div>

      {view === 'simple' ? (
        <JobStageBar job={job} size={phone ? 'lg' : 'md'} canAddStage={!phone} />
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
            <div className="flex flex-col">
              <span className="text-xs font-bold uppercase tracking-wide text-ink-muted">{t('flow.overall')}</span>
              <span className="text-base font-bold text-ink">{t('flow.stepsDone', { done: progress.done, total: progress.total })}</span>
            </div>
            <div className="flex-1 min-w-[160px] h-2.5 rounded-full bg-bg-sidebar overflow-hidden" role="progressbar"
              aria-valuemin={0} aria-valuemax={progress.total} aria-valuenow={progress.done} aria-label={t('flow.overall')}>
              <div className="h-full bg-accent" style={{ width: `${progress.total ? (100 * progress.done) / progress.total : 0}%` }} />
            </div>
            <div className="flex flex-col text-sm">
              {progress.now.length > 0 && <span><b>{t('flow.now')}:</b> {named(progress.now)}</span>}
              {progress.next.length > 0 && <span className="text-ink-soft">{t('flow.next')}: {named(progress.next)}</span>}
            </div>
          </div>
          {phone
            ? <FlowList nodes={shown} items={flowItems} labels={labels} states={states} onDone={done} canDone={canDone} busyId={busy}
                onNode={editing ? (n, at) => setOpen({ id: n.id, at }) : undefined}
                onOpenThread={editing ? undefined : n => setThread(n.rowId ?? n.id)} counts={editing ? undefined : counts}
                onMerge={editing ? (a, b) => setEditing(mergeNodes(editing, a, b)) : undefined}
                onSplit={editing ? n => setEditing(splitNode(editing, n)) : undefined} />
            : <FlowGraph nodes={shown} items={flowItems} labels={labels} states={states} onDone={done} canDone={canDone} busyId={busy}
                selectedId={open?.id ?? null} onNode={editing ? (n, at) => setOpen(o => (o?.id === n.id ? null : { id: n.id, at })) : undefined}
                onOpenThread={editing ? undefined : n => setThread(n.rowId ?? n.id)} counts={editing ? undefined : counts}
                onMerge={editing ? (a, b) => setEditing(mergeNodes(editing, a, b)) : undefined}
                onSplit={editing ? n => setEditing(splitNode(editing, n)) : undefined} />}
          {editing && <p className="text-sm text-ink-muted">{t('flow.editHelp')}</p>}
          {editing && node && (
            <FlowNodeEditor node={node} nodes={shown} steps={editing} items={flowItems} labels={labels} people={people}
              stageKeys={stageKeys} at={open!.at} onChange={setEditing} onClose={() => setOpen(null)} />
          )}
        </>
      )}
      {error && <p role="alert" className="text-sm font-medium text-rose-600">{error}</p>}
      {thread && (
        <StepThreadPanel jobId={job.id} stageId={thread} view={nodesView} phone={phone} onClose={() => setThread(null)} />
      )}
      {handover && (
        <HandoverDialog jobId={job.id} node={handover} view={nodesView} phone={phone}
          onDone={() => { setHandover(null); refresh(job.id) }} onClose={() => setHandover(null)} />
      )}
    </div>
  )
}

/**
 * A step's thread in a panel on the right (the phone: the whole screen):
 * JobConversation held to one node. Escape or the close button closes it, and
 * focus goes back to where it was.
 */
function StepThreadPanel({ jobId, stageId, view, phone, onClose }: {
  jobId: string; stageId: string; view: ReturnType<typeof useJobNodes>; phone: boolean; onClose: () => void
}) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const back = document.activeElement as HTMLElement | null
    ref.current?.querySelector<HTMLElement>('button')?.focus()
    return () => { back?.focus?.() }
  }, [])
  return (
    <aside ref={ref} role="dialog" aria-modal="false" aria-label={t('chat.stepThread')}
      onKeyDown={e => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); onClose() } }}
      className={`fixed z-[75] flex flex-col bg-bg-card shadow-panel ${phone ? 'inset-0' : 'inset-y-0 right-0 w-[min(440px,100vw)] border-l border-ink-faint/25'}`}>
      <div className="flex items-center justify-between gap-2 border-b border-ink-faint/20 px-4 py-3">
        <p className="text-xs font-bold uppercase tracking-wide text-ink-muted">{t('chat.stepThread')}</p>
        <button type="button" onClick={onClose} aria-label={t('chat.closeThread')}
          className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-ink-muted hover:text-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-accent">
          <X size={18} />
        </button>
      </div>
      <div className="flex-1 overflow-y-auto p-4">
        <JobConversation jobId={jobId} view={view} stageId={stageId} camera={phone} compact />
      </div>
    </aside>
  )
}
