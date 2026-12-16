/**
 * A job's steps on the job page (docs/WORK-STEPS-PLAN.md §13.1 B): the flow
 * (nodes per item, Done on the current ones, Edit flow). It is the only view
 * (Kevin, 2026-11-30: the Simple bar and its switch are gone); a job whose
 * items are not split is one line of steps. "Hide skipped steps" leaves the
 * skipped nodes out of the drawing (never while editing).
 *
 * Every job, old and new (Kevin, 2026-11-30, sql/162): the current node has
 * Start (who started is what step pay falls back on) next to Mark done; a
 * done node has Undo done (its doer, the owner or an admin; only the last
 * done node of its path; asked first, since its pay not yet paid out is
 * removed); Edit flow, with its Add step, is there too.
 *
 * A job made before the flow (its steps cover every item) is drawn as a line,
 * with the step bar's own rules: only the step it is at is marked done, and
 * that moves it on; Undo done moves it back. Saving Edit flow makes it a flow
 * job. Every change asks the database (sql/159, sql/162); an error is shown
 * as it is.
 *
 * Each step's due date (sql/190) is on its node, red when it has passed and
 * the step is not done. In Edit flow every step not set by hand takes the
 * date proposed backwards from the job's due date (useFlowDues); a node's
 * editor sets one by hand; saving sends every date. "Plan step dates" opens
 * Edit flow with the proposal for a job whose steps have none yet.
 *
 * Free steps (sql/213) are taken in the step boxes themselves (Kevin, 12 Dec:
 * no row of cards above the drawing): Take this step, Asked and Withdraw,
 * Give back under a held step's Start and Mark done (useJobStepActions).
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import { CalendarClock, Workflow, X } from 'lucide-react'
import { useQuery } from '@tanstack/react-query'
import { caseOfJob, isFramework, type CaseItem } from '@shared/case'
import { materialiseTemplate } from '@shared/workflow/workflow'
import { barOwnSteps, barsOffTheirSteps, rejoinBars } from '@shared/workflow/frameworkFlow'
import {
  buildFlow, flowDoers, flowPayload, flowProgress, isFlowJob, mergeNodes, nodeStates, splitNode, stepsFromNodes, withProgress,
  type FlowNode, type FlowSteps,
} from '@shared/workflow/flow'
import type { Job } from '@/types/job'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/context/AuthContext'
import { useWorkflowTemplates, useStageDefaults } from '@/hooks/useWorkflowTemplates'
import { barsOfItems, makingStage } from '../NewJobWizard/case/useCaseFlow'
import { usePipeline } from '@/context/PipelineContext'
import { useWorkTypes } from '@/stores/useSettings'
import { useUpdateJob } from '@/hooks/useJobs'
import { jobStagesUnavailable, useJobStages, useRefreshJobStages } from '@/lib/jobStages'
import { flowRowsOf, jobNodes, saveJobFlow, startJobNode, undoJobNodeDone } from '@/lib/jobFlow'
import { describeError } from '../Patients/errors'
import { FlowGraph, FlowList, doerLine, itemsLine } from '../flow/FlowGraph'
import { FlowNodeEditor } from '../flow/FlowNodeEditor'
import { useFlowDues } from '../flow/useFlowDues'
import { toDate } from '@/lib/dates'
import { useFlowLabels, flowItemsOf } from '../flow/useFlowLabels'
import { useJobNodes } from './useJobNodes'
import { JobConversation, messageCounts } from '../Conversation/JobConversation'
import { HandoverDialog } from '../Conversation/HandoverDialog'
import { useConversation } from '@/hooks/useJobConversation'
import { closeStepThread, openStepThread, useOpenStepThread } from '@/lib/stepThread'
import { t } from '@/lib/i18n'
import { useJobStepActions } from '../flow/FreeSteps'
import { Layer } from '../ui/Layer'

/**
 * "Now" and "Next" above the flow: each step and doer once. Two nodes of one
 * step with the same doer (Design split per item, nobody yet) read as one
 * ("Disain · Nobody yet", not twice; test copy 2026-12-01). Pure.
 */
export function stepNames(list: readonly FlowNode[], name: (n: FlowNode) => string): string {
  return [...new Set(list.map(name))].join(', ')
}

/** May I change this job's steps (Edit flow)? The database's answer (may_edit_job_stages). */
export function useMayEditJobStages(jobId: string, enabled: boolean) {
  return useQuery<boolean>({
    queryKey: ['may_edit_job_stages', jobId],
    enabled,
    staleTime: 60_000,
    queryFn: async () => {
      const { data, error: err } = await supabase.rpc('may_edit_job_stages', { p_job: jobId })
      if (err) { if (jobStagesUnavailable(err)) return false; throw err }
      return data === true
    },
  })
}

/** What a step list of the caller's own is drawn from: FlowList's props, without Edit flow's. */
export type StepListProps = Omit<Parameters<typeof FlowList>[0], 'onNode' | 'onMerge' | 'onSplit'>

export function JobSteps({ job, phone = false, openEdit = 0, now, renderList }: {
  job: Pick<Job, 'id' | 'status' | 'work_items' | 'too' | 'hambad'> & Partial<Pick<Job, 'assigned_to' | 'designed_by' | 'updated_at' | 'valmis_aeg' | 'template_id' | 'printed_model'>> & { case_meta?: Job['case_meta'] }
  /** The phone: a list, thumb-sized buttons, no step added from here. */
  phone?: boolean
  /**
   * Edit job's "Edit flow" (it has no flow editor of its own): each new
   * number opens Edit flow here, once the steps and the permission are read,
   * and brings it into view.
   */
  openEdit?: number
  /** What "overdue" is measured against (the preview fixes it); now when absent. */
  now?: Date
  /**
   * The phone's job page draws the steps itself (mobile/FlowTimeline), with
   * these rules and this component's dialogs; the line above them goes under
   * the list. Edit flow is this component's own list.
   */
  renderList?: (p: StepListProps) => React.ReactNode
}) {
  const { user, role, profile } = useAuth()
  const { stages: clinicStages, doneStageKey } = usePipeline()
  const { types } = useWorkTypes()
  const { data: stages = [] } = useJobStages(job.id)
  const refresh = useRefreshJobStages()
  const updateJob = useUpdateJob()
  const { labels, people, stageKeys } = useFlowLabels()
  const items: CaseItem[] = useMemo(() => caseOfJob(job, types).items, [job, types])
  const order = useMemo(() => items.map(i => i.id), [items])
  const flowItems = useMemo(() => flowItemsOf(items), [items])
  const flow = isFlowJob(flowRowsOf(stages))
  const [hideSkipped, setHideSkipped] = useState(false)
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [editing, setEditing] = useState<FlowSteps | null>(null)
  const [open, setOpen] = useState<{ id: string; at: DOMRect } | null>(null)
  // A step thread open in the side panel (its row), and the node being marked done (with a handover).
  const thread = useOpenStepThread(job.id)
  const setThread = (stageId: string | null) => (stageId ? openStepThread(job.id, stageId) : closeStepThread())
  const [handover, setHandover] = useState<FlowNode | null>(null)
  // The done node whose Undo done is being asked about.
  const [undoing, setUndoing] = useState<FlowNode | null>(null)
  const nodesView = useJobNodes(job)
  const { data: messages = [] } = useConversation(job.id)
  const counts = useMemo(() => messageCounts(messages), [messages])

  const { data: mayEdit = false } = useMayEditJobStages(job.id, stages.length > 0)
  const { data: templates = [] } = useWorkflowTemplates()
  const { data: clinicDefaults = {} } = useStageDefaults()

  const saved = useMemo(() => jobNodes(stages, order, job.status, flow), [stages, order, job.status, flow])
  // Take, Withdraw, Give back in the step boxes (a hook: before the return below).
  const take = useJobStepActions({
    jobId: job.id, nodes: saved, me: user?.id ?? '', doneStageKey, mayAssign: mayEdit, phone, onChanged: () => refresh(job.id),
  })
  const stageOrder = useMemo(() => clinicStages.map(s => s.key), [clinicStages])
  const typed = useMemo(() => items.map(i => ({ id: i.id, type: i.too })), [items])
  // A bar whose items changed in Edit job (docs/PLAN-FRAMEWORK.md §7.3): "update the steps".
  const bars = useMemo(() => barsOfItems(items), [items])
  const barsOff = useMemo(() => (flow ? barsOffTheirSteps(saved, bars) : []), [flow, saved, bars])
  /** A new bar's own steps: its type's template without the final step, else the job's up to its first making step. */
  const barOwn = (barId: string) => {
    const bar = items.find(i => i.id === barId && isFramework(i))
    const ownId = types.find(w => w.nimi === bar?.too)?.workflowId
    const own = ownId ? templates.find(x => x.id === ownId && !x.archived) : undefined
    const tpl = own ?? templates.find(x => x.id === job.template_id) ?? templates.find(x => x.isDefault) ?? templates[0]
    if (!bar || !tpl) return []
    const steps = materialiseTemplate({
      stages: tpl.stages,
      facts: { productionMethod: bar.method === 'milled' ? 'mill' : bar.method === 'printed' ? 'print' : null, printedModel: !!job.printed_model, implantCount: 0 },
      orderedBy: null, clinicDefaults,
    }).map(p => ({ key: p.stageKey, people: p.people, candidates: p.candidates }))
    return barOwnSteps(steps, !!own, stageOrder[stageOrder.length - 1], makingStage(clinicStages))
  }
  const updateBarSteps = () => {
    const next = rejoinBars(saved, typed, bars, stageOrder, barOwn)
    if (next) setEditing(next)
    rootRef.current?.scrollIntoView?.({ block: 'start', behavior: 'smooth' })
  }
  const built: FlowNode[] = useMemo(
    () => (editing ? withProgress(buildFlow(editing, order, stageOrder), saved) : saved),
    [editing, order, stageOrder, saved],
  )
  // Edit flow: the steps not set by hand take the dates proposed from the job's due date (sql/190).
  const jobDue = toDate(job.valmis_aeg ?? null)
  const dues = useFlowDues(built, items, jobDue, !!editing)
  const shown: FlowNode[] = editing ? dues.nodes : built
  // The database has the steps' dates (sql/190): a row read with them.
  const hasDues = stages.some(s => s.dueAt !== undefined)

  // One call at a time: `busy` disables the buttons only after the next render (a quick second click).
  // A hook: before the return below.
  const running = useRef(false)
  // Edit job's "Edit flow": opened once per request, when it can be (a hook: before the return below).
  const rootRef = useRef<HTMLDivElement>(null)
  const opened = useRef(0)
  useEffect(() => {
    if (!openEdit || opened.current === openEdit || stages.length === 0 || !mayEdit || editing) return
    opened.current = openEdit
    setEditing(stepsFromNodes(saved, typed))
    rootRef.current?.scrollIntoView?.({ block: 'start', behavior: 'smooth' })
  }, [openEdit, stages.length, mayEdit, editing, saved, typed])

  if (stages.length === 0) return null

  const states = nodeStates(shown)
  const skippedCount = shown.filter(n => states.get(n.id) === 'skipped').length
  // Hidden only while looking: Edit flow always shows every node, skipped ones too (to take a skip back).
  const drawn = hideSkipped && !editing ? shown.filter(n => states.get(n.id) !== 'skipped') : shown
  const progress = flowProgress(saved)
  const anyPeople = stages.some(s => s.people.length > 0)
  const me = user?.id ?? ''
  const isAdmin = role === 'owner' || profile?.org_role === 'owner' || profile?.org_role === 'admin'
  // A job made before the flow is marked done by its step bar's rule: only the step it is at.
  // Start has the same rule (start_job_node, sql/159).
  const canDone = (n: FlowNode) => !editing && (flow || n.stageKey === job.status)
    && (role === 'owner' || !anyPeople || n.people.includes(me))
  // Undo done (sql/162): its doer, its people, the owner or an admin; only the last done node of its path.
  const canUndo = (n: FlowNode) => !editing && states.get(n.id) === 'done'
    && (n.doneBy === me || n.people.includes(me) || isAdmin)
    && !shown.some(m => m.id !== n.id && m.position > n.position && m.doneAt && !m.skipped
      && m.itemIds.some(id => n.itemIds.includes(id)))
  const run = async (key: string, fn: () => Promise<unknown>) => {
    if (running.current) return
    running.current = true
    setBusy(key)
    setError(null)
    try { await fn(); refresh(job.id) } catch (e) { setError(describeError(e)) } finally { running.current = false; setBusy(null) }
  }
  // Mark done offers a handover note and file for the next person (§14.1 3); without them it is Mark done.
  const done = (n: FlowNode) => setHandover(n)
  const start = (n: FlowNode) => run(n.id, () => startJobNode(n.rowId ?? n.id))
  const undo = (n: FlowNode) => run(n.id, async () => { await undoJobNodeDone(n.rowId ?? n.id); setUndoing(null) })
  const save = () => run('save', async () => {
    // Every node's date is sent (none: null), so a date taken away is taken away; a database before sql/190 reads none.
    await saveJobFlow(job.id, flowPayload(hasDues ? shown.map(n => ({ ...n, dueAt: n.dueAt ?? null })) : shown))
    // The job's own technician and designer follow the flow (pay rules, older screens).
    // The final step (Valmis / Done) counts for nobody: whoever checks the work out is not its technician.
    const d = flowDoers(shown, k => labels.stage(k).icon === 'design', doneStageKey)
    const patch = {
      ...(d.technician && d.technician !== job.assigned_to ? { assigned_to: d.technician } : {}),
      ...(d.designer && d.designer !== job.designed_by ? { designed_by: d.designer } : {}),
    }
    if (Object.keys(patch).length && 'updated_at' in job) await updateJob.mutateAsync({ id: job.id, base: job as Job, ...patch })
    setEditing(null)
    setOpen(null)
  })
  const node = open ? shown.find(n => n.id === open.id) ?? null : null
  // "Plan step dates": the job has a due date, none of its open steps has one yet.
  const mayPlan = hasDues && mayEdit && !editing && !!jobDue
    && saved.some(n => !n.doneAt && !n.skipped) && !saved.some(n => !n.doneAt && !n.skipped && n.dueAt)
  const named = (list: FlowNode[]) => stepNames(list, n => `${labels.stage(n.stageKey).label} · ${doerLine(n, labels).text}`)

  const own = phone && !editing ? renderList : undefined

  return (
    <div ref={rootRef} className="flex flex-col gap-3">
      <div className={`flex flex-wrap items-center gap-x-5 gap-y-2${own ? ' order-last border-t border-ink-faint/20 pt-3' : ''}`}>
        {/* One line (the 2026 look, 03): OVERALL, the count, the bar, now and next. */}
        <div className="flex items-baseline gap-4">
          <span className="text-[11px] font-bold uppercase tracking-[0.12em] text-ink-muted">{t('flow.overall')}</span>
          <span className="text-base font-bold text-ink">{t('flow.stepsDone', { done: progress.done, total: progress.total })}</span>
        </div>
        <div className="flex-1 min-w-[160px] h-2 rounded-full bg-column overflow-hidden" role="progressbar"
          aria-valuemin={0} aria-valuemax={progress.total} aria-valuenow={progress.done} aria-label={t('flow.overall')}>
          <div className="h-full rounded-full bg-progress" style={{ width: `${progress.total ? (100 * progress.done) / progress.total : 0}%` }} />
        </div>
        <div className="flex flex-wrap gap-x-4 text-sm text-ink-soft">
          {progress.now.length > 0 && <span><b className="text-ink">{t('flow.now')}:</b> {named(progress.now)}</span>}
          {progress.next.length > 0 && <span><b className="text-ink">{t('flow.next')}:</b> {named(progress.next)}</span>}
        </div>
        {(skippedCount > 0 && !editing) || mayEdit || mayPlan ? (
          <span className="ml-auto flex flex-wrap items-center gap-3">
            {skippedCount > 0 && !editing && (
              <label className="flex min-h-[36px] items-center gap-2 text-sm text-ink-soft cursor-pointer">
                <input type="checkbox" className="h-4 w-4 accent-accent" checked={hideSkipped} onChange={e => setHideSkipped(e.target.checked)} />
                {t('flow.hideSkipped', { n: skippedCount })}
              </label>
            )}
            {mayPlan && (
              <button type="button" data-plan-dues className="btn-secondary min-h-[36px] rounded-xl gap-1.5"
                onClick={() => setEditing(stepsFromNodes(saved, typed))}>
                <CalendarClock size={14} aria-hidden="true" />{t('stepDue.plan')}
              </button>
            )}
            {mayEdit && (
              editing ? (
                <span className="flex gap-2">
                  <button type="button" className="btn-secondary min-h-[36px] rounded-xl" onClick={() => { setEditing(null); setOpen(null) }}>
                    {t('flow.cancel')}
                  </button>
                  <button type="button" disabled={busy === 'save'} className="min-h-[36px] px-3 rounded-xl bg-seg text-seg-ink text-sm font-bold disabled:opacity-50" onClick={save}>
                    {t('flow.save')}
                  </button>
                </span>
              ) : (
                <button type="button" className="btn-secondary min-h-[36px] rounded-xl"
                  onClick={() => setEditing(stepsFromNodes(saved, typed))}>
                  <Workflow size={15} aria-hidden="true" />{t('flow.edit')}
                </button>
              )
            )}
          </span>
        ) : null}
      </div>
      {barsOff.length > 0 && mayEdit && !editing && (
        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2" data-bar-steps-off="">
          <p className="text-sm text-amber-800 flex-1 min-w-[200px]">{t('framework.stepsOff')}</p>
          <button type="button" className="min-h-[36px] px-3 rounded-lg border border-amber-400 bg-bg-card text-sm font-semibold text-ink hover:border-accent"
            onClick={updateBarSteps}>
            {t('framework.updateSteps')}
          </button>
        </div>
      )}
      {own
        ? own({
            nodes: drawn, items: flowItems, labels, states, onDone: done, canDone, busyId: busy, now,
            onStart: start, canStart: canDone, onUndo: setUndoing, canUndo, extra: take.extra,
            onOpenThread: n => setThread(n.rowId ?? n.id), counts,
          })
        : phone
        ? <FlowList nodes={drawn} items={flowItems} labels={labels} states={states} onDone={done} canDone={canDone} busyId={busy} now={now}
            onStart={start} canStart={canDone} onUndo={setUndoing} canUndo={canUndo} extra={editing ? undefined : take.extra}
            onNode={editing ? (n, at) => setOpen({ id: n.id, at }) : undefined}
            onOpenThread={editing ? undefined : n => setThread(n.rowId ?? n.id)} counts={editing ? undefined : counts}
            onMerge={editing ? (a, b) => setEditing(mergeNodes(editing, a, b)) : undefined}
            onSplit={editing ? n => setEditing(splitNode(editing, n)) : undefined} />
        : <FlowGraph grow nodes={drawn} items={flowItems} labels={labels} states={states} onDone={done} canDone={canDone} busyId={busy} now={now}
            onStart={start} canStart={canDone} onUndo={setUndoing} canUndo={canUndo} extra={editing ? undefined : take.extra}
            selectedId={open?.id ?? null} onNode={editing ? (n, at) => setOpen(o => (o?.id === n.id ? null : { id: n.id, at })) : undefined}
            onOpenThread={editing ? undefined : n => setThread(n.rowId ?? n.id)} counts={editing ? undefined : counts}
            onMerge={editing ? (a, b) => setEditing(mergeNodes(editing, a, b)) : undefined}
            onSplit={editing ? n => setEditing(splitNode(editing, n)) : undefined} />}
      {editing && <p className="text-sm text-ink-muted">{t('flow.editHelp')}</p>}
      {editing && hasDues && <p className="text-sm text-ink-muted" data-due-help>{t(jobDue ? 'stepDue.editHelp' : 'stepDue.editHelpNoDue')}</p>}
      {editing && node && (
        <FlowNodeEditor node={node} nodes={shown} steps={editing} items={flowItems} labels={labels} people={people}
          stageKeys={stageKeys} at={open!.at} onChange={setEditing} onClose={() => setOpen(null)}
          due={hasDues ? { proposed: dues.proposed.get(node.id) ?? null } : undefined} />
      )}
      {undoing && !editing && (
        <UndoDoneAsk step={`${labels.stage(undoing.stageKey).label} · ${doerLine(undoing, labels).text}`} old={!flow}
          busy={busy === undoing.id} onUndo={() => undo(undoing)} onCancel={() => setUndoing(null)} />
      )}
      {error && <p role="alert" className="text-sm font-medium text-rose-600">{error}</p>}
      {take.flash}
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
 * Undo done, asked first: the job goes back to that step, and its pay not yet
 * in a payout is removed (a paid one is left and flagged for the payroll
 * manager). Focus goes to it; Escape cancels.
 */
function UndoDoneAsk({ step, old, busy, onUndo, onCancel }: {
  step: string; old: boolean; busy: boolean; onUndo: () => void; onCancel: () => void
}) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => { ref.current?.querySelector<HTMLElement>('button')?.focus() }, [])
  return (
    <div ref={ref} role="alertdialog" aria-modal="false" aria-labelledby="undo-done-title" aria-describedby="undo-done-help"
      onKeyDown={e => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); onCancel() } }}
      className="rounded-xl border border-ink-faint/40 bg-bg-card p-4 flex flex-col gap-2">
      <p id="undo-done-title" className="text-sm font-bold text-ink">{t('flow.undoAsk', { step })}</p>
      <p id="undo-done-help" className="text-sm text-ink-soft">{t(old ? 'flow.undoHelpOld' : 'flow.undoHelp')}</p>
      <span className="flex gap-2">
        <button type="button" onClick={onCancel} className="min-h-[36px] px-3 rounded-lg border border-ink-faint/40 text-sm text-ink">
          {t('flow.cancel')}
        </button>
        <button type="button" disabled={busy} onClick={onUndo} className="min-h-[36px] px-3 rounded-lg bg-accent text-white text-sm font-bold disabled:opacity-50">
          {t('flow.undo')}
        </button>
      </span>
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
    <Layer>
      <aside ref={ref} role="dialog" aria-modal="false" aria-label={t('chat.stepThread')}
        onKeyDown={e => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); onClose() } }}
        className={`fixed z-modal flex flex-col bg-bg-card shadow-panel ${phone ? 'inset-0' : 'inset-y-0 right-0 w-[min(440px,100vw)] border-l border-ink-faint/25'}`}>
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
    </Layer>
  )
}
