/**
 * The job's big button on the phone, always under the thumb: Start <step>,
 * Mark <step> done or Take this step, whichever this person can do now
 * (mobile/jobButton), with Undo for a few seconds after (mobile/undoWindow).
 * Beside it a camera button for the job's files.
 */
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Camera, Check, Hand, Loader2, Play, X } from 'lucide-react'
import type { FlowNode } from '@shared/workflow/flow'
import type { Job } from '../types/job'
import { useAuth } from '../context/AuthContext'
import { usePipeline } from '../context/PipelineContext'
import { usePermissions } from '../hooks/usePermissions'
import { jobStagesKey, useRefreshJobStages } from '../lib/jobStages'
import { startJobNode, undoJobNodeDone } from '../lib/jobFlow'
import {
  isAlreadyTaken, useFreeSteps, useStepClaim, useStepTakeNeedsOk, type FreeStep,
} from '../lib/freeSteps'
import { itemsLine } from '../components/flow/FlowGraph'
import type { JobNodesView } from '../components/JobDetail/useJobNodes'
import { HandoverDialog } from '../components/Conversation/HandoverDialog'
import { describeError } from '../components/Patients/errors'
import { Layer } from '../components/ui/Layer'
import { enqueueUpload } from '../lib/uploadQueue'
import { guessFileType } from '../lib/fileClean'
import { confirmSharedUpload } from '../lib/sharedUpload'
import { jobButton, type JobButton } from './jobButton'
import { createUndoWindow, type UndoOffer } from './undoWindow'
import { UndoBar } from './ui'
import { t } from '@/lib/i18n'

/**
 * The button's state for a job, and its Undo window. A hook, so the timeline
 * can leave out the buttons the big one already is.
 */
export function useJobAction(job: Job, view: JobNodesView, itemId: string | null) {
  const { user } = useAuth()
  const perms = usePermissions()
  const { doneStageKey } = usePipeline()
  const allFree = useFreeSteps()
  const free = useMemo(() => allFree.filter(s => s.jobId === job.id), [allFree, job.id])
  const [offer, setOffer] = useState<UndoOffer | null>(null)
  const [error, setError] = useState<string | null>(null)
  const undo = useMemo(() => createUndoWindow({ onChange: setOffer, onError: e => setError(describeError(e)) }), [])
  // A Start still waiting is sent when the job is left or the app goes to the background.
  useEffect(() => {
    const hidden = () => { if (document.visibilityState === 'hidden') void undo.flush() }
    document.addEventListener('visibilitychange', hidden)
    window.addEventListener('pagehide', hidden)
    return () => {
      document.removeEventListener('visibilitychange', hidden)
      window.removeEventListener('pagehide', hidden)
      void undo.flush()
    }
  }, [undo])
  useEffect(() => {
    if (!error) return
    const timer = setTimeout(() => setError(null), 6000)
    return () => clearTimeout(timer)
  }, [error])

  const mayEditJobs = perms.can('jobs.write')
  const button = useMemo(() => jobButton({
    nodes: view.nodes, states: view.states, me: user?.id ?? '', flow: view.flow, status: job.status,
    mayEditJobs, free, doneStageKey, itemId, starting: new Set(offer?.starting ?? []),
  }), [view, user?.id, job.status, mayEditJobs, free, doneStageKey, itemId, offer])
  const buttonIds = useMemo(() => new Set(button && button.kind !== 'take' ? button.nodes.map(n => n.id) : []), [button])

  return { button, buttonIds, offer, error, setError, undo }
}

type Action = ReturnType<typeof useJobAction>

export function JobActionBar({ job, view, action, mayAddFiles, onFiles, onHeight }: {
  job: Job
  view: JobNodesView
  action: Action
  mayAddFiles: boolean
  /** A file was chosen: show the job's photos. */
  onFiles: () => void
  /** The bar's height in px, its safe-area padding included; 0 with no bar. The page leaves this much room under its last card. */
  onHeight: (px: number) => void
}) {
  // Measured, not assumed: a long label wraps, and the safe area differs by phone.
  const [bar, setBar] = useState<HTMLDivElement | null>(null)
  useLayoutEffect(() => {
    if (!bar) return
    const read = () => onHeight(Math.ceil(bar.getBoundingClientRect().height))
    read()
    const watch = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(read)
    watch?.observe(bar, { box: 'border-box' })
    return () => { watch?.disconnect(); onHeight(0) }
  }, [bar, onHeight])
  const perms = usePermissions()
  const qc = useQueryClient()
  const refresh = useRefreshJobStages()
  const claim = useStepClaim()
  const needsOk = useStepTakeNeedsOk()
  const asks = !!needsOk && !(perms.isOwner || perms.isOrgAdmin || perms.can('pipeline.write'))
  const [choosing, setChoosing] = useState(false)
  const [handover, setHandover] = useState<FlowNode | null>(null)
  const [busy, setBusy] = useState(false)
  const file = useRef<HTMLInputElement>(null)
  const { button, undo, setError } = action
  const label = (key: string) => view.labels.stage(key).label

  function start(nodes: FlowNode[]) {
    setChoosing(false)
    setError(null)
    undo.offer({
      label: t('phone.action.started', { step: label(nodes[0].stageKey) }),
      starting: nodes.map(n => n.id),
      commit: async () => {
        try {
          for (const n of nodes) await startJobNode(n.rowId ?? n.id)
        } finally {
          refresh(job.id)
          await qc.invalidateQueries({ queryKey: jobStagesKey(job.id) })
        }
      },
    })
  }
  async function markDone(node: FlowNode) {
    setChoosing(false)
    setError(null)
    // A Start still waiting goes first: the step is done by whoever started it.
    await undo.flush()
    setHandover(node)
  }
  function marked(node: FlowNode) {
    setHandover(null)
    refresh(job.id)
    undo.offer({
      label: t('phone.action.markedDone', { step: label(node.stageKey) }),
      undo: async () => {
        try { await undoJobNodeDone(node.rowId ?? node.id) } finally { refresh(job.id) }
      },
    })
  }
  async function take(step: FreeStep) {
    setChoosing(false)
    if (busy) return
    setBusy(true)
    setError(null)
    const ids = { stageId: step.stageId, jobId: job.id }
    try {
      const got = await claim.take.mutateAsync(ids)
      refresh(job.id)
      undo.offer({
        label: t(got === 'taken' ? 'phone.action.taken' : 'phone.action.asked', { step: label(step.stageKey) }),
        undo: async () => {
          try { await claim.giveBack.mutateAsync(ids) } finally { refresh(job.id) }
        },
      })
    } catch (e) {
      setError(isAlreadyTaken(e) ? t('freeSteps.someoneElse') : describeError(e))
    } finally {
      setBusy(false)
    }
  }
  function press(b: JobButton) {
    if (b.kind === 'take') { if (b.steps.length > 1) setChoosing(true); else void take(b.steps[0]) }
    else if (b.nodes.length > 1) setChoosing(true)
    else if (b.kind === 'start') start(b.nodes)
    else void markDone(b.nodes[0])
  }

  async function add(list: FileList | null) {
    const files = [...(list ?? [])]
    if (files.length === 0) return
    const typed = files.map(f => ({ file: f, type: guessFileType(f.name) }))
    if (!(await confirmSharedUpload(job.id, typed.map(x => ({ name: x.file.name, type: x.type, mime: x.file.type }))))) return
    for (const x of typed) enqueueUpload(job.id, x.file, x.type)
    onFiles()
  }

  if (!button && !mayAddFiles && !action.offer && !action.error && !handover) return null

  const n = button ? (button.kind === 'take' ? button.steps.length : button.nodes.length) : 0
  const words = !button ? '' : button.kind === 'take'
    ? t(asks ? 'phone.action.ask' : 'phone.action.take')
    : t(button.kind === 'start' ? 'phone.action.start' : 'phone.action.done', { step: label(button.stageKey) })
  const Icon = !button ? Play : button.kind === 'take' ? Hand : button.kind === 'done' ? Check : Play

  return (
    <>
      {(button || mayAddFiles) && (
        <Layer>
          <div className="pointer-events-none fixed inset-x-0 bottom-0 z-40 flex justify-center px-4" data-phone-action ref={setBar}
            style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))' }}>
            <div className={`pointer-events-auto flex w-full max-w-xl items-center gap-2.5 ${button ? '' : 'justify-end'}`}>
              {button && (
                <button type="button" disabled={busy} onClick={() => press(button)} data-phone-action-kind={button.kind}
                  aria-haspopup={n > 1 ? 'dialog' : undefined}
                  className={`${button.kind === 'take' ? 'take-fill' : 'phone-action-main'} flex min-h-[56px] min-w-0 flex-1 items-center justify-center gap-2.5 rounded-2xl px-4 text-[17px] font-bold shadow-panel transition-transform active:scale-[0.99] disabled:opacity-60 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2`}>
                  {busy ? <Loader2 size={20} className="animate-spin" aria-hidden="true" />
                    : <Icon size={20} aria-hidden="true" fill={button.kind === 'start' ? 'currentColor' : 'none'} strokeWidth={button.kind === 'start' ? 0 : 2.4} />}
                  <span className="min-w-0 text-left leading-tight">{words}{n > 1 ? ` (${n})` : ''}</span>
                </button>
              )}
              {mayAddFiles && (
                <>
                  <button type="button" onClick={() => file.current?.click()} aria-label={t('phone.job.addFile')} title={t('phone.job.addFile')} data-phone-add-file
                    className="phone-action-side flex h-14 w-14 flex-shrink-0 items-center justify-center rounded-2xl text-ink shadow-panel focus:outline-none focus-visible:ring-2 focus-visible:ring-accent">
                    <Camera size={24} aria-hidden="true" />
                  </button>
                  <input ref={file} type="file" multiple className="hidden" onChange={e => { void add(e.target.files); e.target.value = '' }} />
                </>
              )}
            </div>
          </div>
        </Layer>
      )}
      {choosing && button && (
        <Chooser onClose={() => setChoosing(false)}
          title={button.kind === 'take' ? t('phone.action.chooseTake') : t(button.kind === 'start' ? 'phone.action.chooseStart' : 'phone.action.chooseDone', { step: label(button.stageKey) })}>
          {button.kind === 'take'
            ? button.steps.map(s => (
              <Choice key={s.stageId} onPick={() => void take(s)}
                main={label(s.stageKey)} sub={itemsLine({ itemIds: s.itemIds ?? view.items.map(i => i.id) }, view.items)} />
            ))
            : <>
              {button.kind === 'start' && (
                <Choice onPick={() => start(button.nodes)} main={t('phone.action.startAll', { n: button.nodes.length })} sub="" />
              )}
              {button.nodes.map(node => (
                <Choice key={node.id} onPick={() => (button.kind === 'start' ? start([node]) : void markDone(node))}
                  main={itemsLine(node, view.items) || label(node.stageKey)} sub={label(node.stageKey)} />
              ))}
            </>}
        </Chooser>
      )}
      {handover && (
        <HandoverDialog jobId={job.id} node={handover} view={view} phone
          onDone={() => marked(handover)} onClose={() => setHandover(null)} />
      )}
      <UndoBar raised label={action.offer?.label ?? null} error={action.error} onUndo={() => void undo.undo()} />
    </>
  )
}

function Chooser({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => { ref.current?.querySelector<HTMLElement>('[data-phone-choice]')?.focus() }, [])
  return (
    <Layer>
      <div className="fixed inset-0 z-modal flex items-end justify-center bg-black/30" onClick={e => { if (e.target === e.currentTarget) onClose() }}>
        <div ref={ref} role="dialog" aria-modal="true" aria-label={title} data-phone-chooser
          onKeyDown={e => { if (e.key === 'Escape') { e.preventDefault(); onClose() } }}
          className="w-full max-w-xl space-y-2 rounded-t-3xl bg-bg-card p-4 shadow-panel"
          style={{ paddingBottom: 'max(1rem, env(safe-area-inset-bottom))' }}>
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-[17px] font-bold text-ink">{title}</h3>
            <button type="button" onClick={onClose} aria-label={t('phone.action.cancel')}
              className="flex h-11 w-11 items-center justify-center rounded-full text-ink-muted">
              <X size={20} aria-hidden="true" />
            </button>
          </div>
          {children}
        </div>
      </div>
    </Layer>
  )
}

function Choice({ main, sub, onPick }: { main: string; sub: string; onPick: () => void }) {
  return (
    <button type="button" onClick={onPick} data-phone-choice
      className="flex min-h-[52px] w-full flex-col justify-center rounded-2xl border border-ink-faint/30 bg-bg-card px-4 py-2 text-left active:bg-accent/10 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent">
      <span className="text-[16px] font-bold text-ink">{main}</span>
      {sub && sub !== main && <span className="text-[13px] text-ink-soft">{sub}</span>}
    </button>
  )
}
