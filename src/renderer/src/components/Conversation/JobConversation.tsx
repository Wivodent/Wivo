/**
 * The job's Conversation and its step threads (docs/WORK-STEPS-PLAN.md §14;
 * canvas board JobChat). Team only: a partner on a shared job keeps the plain
 * JobThread, and a Network client its own Messages.
 *
 * - The whole conversation: every message with a chip for its step; filter
 *   chips All · Whole job · each step · @ Me; the composer says where it
 *   posts ("Posting to: Whole job / <step>").
 * - A step thread (`stageId`): the step, its items, its state and its doer;
 *   who else hears of it (the steps before and after); the handover from the
 *   step before first; then its messages and a composer for that step.
 *
 * @mentions everywhere (MentionInput): the people named are told (sql/160) and
 * shown highlighted. "Ask as a question" keeps its flag on the board card.
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import { format } from 'date-fns'
import { HelpCircle, CheckCircle2, Send, Paperclip, Loader2, Camera, X, AlertTriangle, ArrowRightLeft } from 'lucide-react'
import type { FlowNode } from '@shared/workflow/flow'
import { useResolveQuestion } from '@/hooks/usePartners'
import { useConversation, usePostJobMessage, type ConversationMessage } from '@/hooks/useJobConversation'
import { useAuth } from '@/context/AuthContext'
import { usePermissions } from '@/hooks/usePermissions'
import { describeError } from '../Patients/errors'
import { dismissUpload, enqueueUpload, pendingAttachment, useUploadTask } from '@/lib/uploadQueue'
import { saveFile } from '@/lib/fileLink'
import { attachmentViewerFor } from '@/lib/fileViewer'
import { FileViewer, type ViewerFile } from '../Files/FileViewer'
import { guessFileType } from '@/lib/fileClean'
import { confirmSharedUpload } from '@/lib/sharedUpload'
import { PhoneCamera } from '@/mobile/PhoneCamera'
import { mentionParts, type MentionPerson } from '@/lib/mentions'
import { useHoldRestart } from '@/lib/restartGuard'
import { t, dateLocale } from '@/lib/i18n'
import { doerLine } from '../flow/FlowGraph'
import { initials } from '@/lib/stageAssign'
import { neighbourNodes, type JobNodesView } from '../JobDetail/useJobNodes'
import { MentionInput } from './MentionInput'
import { useMentionPeople, mentionsToSend } from '@/hooks/useMentionPeople'

type Filter = 'all' | 'job' | 'me' | string

const CHIP = (on: boolean) => `min-h-[32px] px-3 rounded-full border text-sm flex items-center gap-1.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
  on ? 'border-accent bg-accent/10 text-ink font-semibold' : 'border-ink-faint/40 bg-bg-card text-ink-soft hover:text-ink'}`

/** The node a message is on, if any: its row, else (the node gone after Edit flow) none. */
const nodeOf = (m: ConversationMessage, view: JobNodesView) => (m.job_stage_id ? view.nodes.find(n => (n.rowId ?? n.id) === m.job_stage_id) ?? null : null)
const onStep = (m: ConversationMessage) => !!(m.job_stage_id || m.stage_key)

/** Messages per node row, for the speech bubbles on the flow. */
export function messageCounts(messages: readonly ConversationMessage[]): Map<string, number> {
  const out = new Map<string, number>()
  for (const m of messages) if (m.job_stage_id) out.set(m.job_stage_id, (out.get(m.job_stage_id) ?? 0) + 1)
  return out
}

export function JobConversation({ jobId, view, stageId = null, camera = false, onOpenStep, compact = false }: {
  jobId: string
  view: JobNodesView
  /** A step thread: only this node's messages, and the composer posts to it. */
  stageId?: string | null
  camera?: boolean
  /** A step chip opens that step's thread. */
  onOpenStep?: (stageId: string) => void
  /** The side panel: no heading of its own. */
  compact?: boolean
}) {
  const { data: messages = [], isLoading } = useConversation(jobId)
  const post = usePostJobMessage(jobId)
  const resolve = useResolveQuestion(jobId)
  const { user } = useAuth()
  const me = user?.id ?? ''
  const perms = usePermissions()
  const node = stageId ? view.nodes.find(n => (n.rowId ?? n.id) === stageId) ?? null : null

  // Who may be mentioned: those who can open the job (sql/161); the rest said apart.
  const mentionable = useMentionPeople(jobId, view.people)
  const [filter, setFilter] = useState<Filter>('all')
  const [target, setTarget] = useState<string>(stageId ?? '')
  useEffect(() => { setTarget(stageId ?? '') }, [stageId])
  // The step it posts to: a file sent there is that step's, and the step's own doer may add it
  // without the general add-files permission (Kevin, 2026-11-30; sql/161).
  const postTo = (stageId ?? target) || null
  const postNode = postTo ? view.nodes.find(n => (n.rowId ?? n.id) === postTo) ?? null : null
  const canAttach = perms.can('jobs.write') || perms.can('files.write') || (!!postNode && postNode.people.includes(me))
  const [body, setBody] = useState('')
  useHoldRestart(body.trim().length > 0)
  const [mentions, setMentions] = useState<MentionPerson[]>([])
  const [asQuestion, setAsQuestion] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [shooting, setShooting] = useState(false)
  const [viewing, setViewing] = useState<{ files: ViewerFile[]; start: number } | null>(null)

  // A file for the message: uploaded the normal way first, then the message points at it (as JobThread).
  const [attachment, setAttachment] = useState<{ name: string; id: string | null; taskId: string | null } | null>(null)
  const task = useUploadTask(attachment && !attachment.id ? attachment.taskId : null)
  const pending = attachment && !attachment.id ? pendingAttachment(task) : null
  useEffect(() => { if (pending === 'gone') setAttachment(null) }, [pending])

  async function attach(file: File | undefined, confirmed = false) {
    if (!file) return
    const type = guessFileType(file.name)
    if (!confirmed && !(await confirmSharedUpload(jobId, [{ name: file.name, type, mime: file.type }]))) return
    let taskId = ''
    taskId = enqueueUpload(jobId, file, type, null, id => setAttachment(a => (a && a.taskId === taskId ? { ...a, id } : a)), postTo)
    setAttachment({ name: file.name, id: null, taskId })
  }
  function removeAttachment() {
    if (attachment?.taskId && !attachment.id && task && (task.status === 'queued' || task.status === 'failed')) dismissUpload(attachment.taskId)
    setAttachment(null)
  }

  const named = (ids: readonly string[] | null | undefined): MentionPerson[] =>
    (ids ?? []).map(id => view.people.find(p => p.id === id)).filter((p): p is MentionPerson => !!p)

  // The step thread's messages: the handovers into it first, then the rest in order.
  const shown = useMemo(() => {
    let list = messages
    if (stageId) list = list.filter(m => m.job_stage_id === stageId)
    else if (filter === 'job') list = list.filter(m => !onStep(m))
    else if (filter === 'me') list = list.filter(m => (m.mentions ?? []).includes(me))
    else if (filter !== 'all') list = list.filter(m => m.job_stage_id === filter)
    if (!stageId) return list
    return [...list.filter(m => m.kind === 'handover'), ...list.filter(m => m.kind !== 'handover')]
  }, [messages, stageId, filter, me])

  const attachments: ViewerFile[] = messages.filter(m => m.file_id && m.file_name).map(m => ({ id: m.file_id!, file_name: m.file_name! }))
  async function download(f: ViewerFile) { try { await saveFile(f.id, f.file_name) } catch (e) { setError(describeError(e)) } }
  function open(fileId: string, name: string) {
    const f = { id: fileId, file_name: name }
    const v = attachmentViewerFor(f, attachments)
    if (v) setViewing(v)
    else void download(f)
  }

  async function send() {
    if (!body.trim() && !attachment?.id) return
    setError(null)
    try {
      await post.mutateAsync({
        body, isQuestion: asQuestion, fileId: attachment?.id ?? null, stageId: postTo,
        mentions: [...new Set([...mentions.map(m => m.id), ...mentionsToSend(body, mentionable)])],
      })
      setBody('')
      setMentions([])
      setAsQuestion(false)
      setAttachment(null)
    } catch (e) {
      setError(describeError(e))
    }
  }

  // The chips: All · Whole job · each step with messages · @ Me.
  const stepChips = useMemo(() => {
    const ids = [...new Set(messages.map(m => m.job_stage_id).filter((x): x is string => !!x))]
    return ids.map(id => ({ id, node: view.nodes.find(n => (n.rowId ?? n.id) === id) ?? null, n: messages.filter(m => m.job_stage_id === id).length }))
  }, [messages, view.nodes])
  const mine = messages.filter(m => (m.mentions ?? []).includes(me)).length

  const listRef = useRef<HTMLUListElement>(null)
  useEffect(() => { listRef.current?.lastElementChild?.scrollIntoView?.({ block: 'nearest' }) }, [shown.length])

  return (
    <section className="flex flex-col gap-3" aria-label={node ? t('chat.stepThread') : t('chat.conversation')}>
      {!compact && !node && (
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h3 className="text-base font-bold text-ink">{t('chat.conversation')}</h3>
          <span className="text-xs text-ink-muted">{t('chat.teamOnly')}</span>
        </div>
      )}

      {node && <StepHeader node={node} view={view} />}

      {!node && (
        <div role="group" aria-label={t('chat.filter')} className="flex flex-wrap gap-1.5">
          <button type="button" aria-pressed={filter === 'all'} className={CHIP(filter === 'all')} onClick={() => setFilter('all')}>
            {t('chat.all')} <span className="tabular-nums text-ink-muted">{messages.length}</span>
          </button>
          <button type="button" aria-pressed={filter === 'job'} className={CHIP(filter === 'job')} onClick={() => setFilter('job')}>
            {t('chat.wholeJob')} <span className="tabular-nums text-ink-muted">{messages.filter(m => !onStep(m)).length}</span>
          </button>
          {stepChips.map(c => (
            <button key={c.id} type="button" aria-pressed={filter === c.id} className={CHIP(filter === c.id)} onClick={() => setFilter(c.id)}>
              {c.node && <Dots node={c.node} view={view} />}
              {c.node ? view.labels.stage(c.node.stageKey).label : messages.find(m => m.job_stage_id === c.id)?.stage_key}
              <span className="tabular-nums text-ink-muted">{c.n}</span>
            </button>
          ))}
          <button type="button" aria-pressed={filter === 'me'} className={CHIP(filter === 'me')} onClick={() => setFilter('me')}>
            @ {t('chat.me')} <span className="tabular-nums text-ink-muted">{mine}</span>
          </button>
        </div>
      )}

      {isLoading ? (
        <p className="text-sm text-ink-muted">{t('partners.loading')}</p>
      ) : shown.length === 0 ? (
        <p className="text-sm text-ink-muted">{node ? t('chat.noStepMessages') : t('partners.noCommentsYet')}</p>
      ) : (
        <ul ref={listRef} className="flex flex-col">
          {shown.map((m, idx) => {
            const on = nodeOf(m, view)
            const handover = m.kind === 'handover'
            const fromNode = m.handover_from ? view.nodes.find(n => (n.rowId ?? n.id) === m.handover_from) ?? null : null
            const fromName = fromNode ? view.labels.stage(fromNode.stageKey).label : (m.handover_from_key ? view.labels.stage(m.handover_from_key).label : '')
            const openQ = m.is_question && !m.resolved_at
            const time = <time dateTime={m.created_at}>{format(new Date(m.created_at), 'd MMM HH:mm', { locale: dateLocale })}</time>
            const body = (
              <p className="whitespace-pre-wrap break-words">
                {mentionParts(m.body, named(m.mentions)).map((p, i) => p.mention
                  ? <mark key={i} className={`rounded px-0.5 font-semibold ${m.mine ? 'bg-white/25 text-white' : p.mention === me ? 'bg-amber-200 text-ink' : 'bg-accent/15 text-ink'}`}>{p.text}</mark>
                  : <span key={i}>{p.text}</span>)}
              </p>
            )
            const file = m.file_id && m.file_name ? (
              <button type="button" onClick={() => open(m.file_id!, m.file_name!)}
                className={`mt-1 flex items-center gap-1 text-xs font-mono hover:underline ${m.mine ? 'text-white underline-offset-2' : 'text-accent-dark'}`}>
                <Paperclip size={11} aria-hidden="true" /> {m.file_name}
              </button>
            ) : null
            const chip = !stageId ? (
              onStep(m) ? (
                <button type="button" disabled={!on || !onOpenStep} onClick={() => on && onOpenStep?.(on.rowId ?? on.id)}
                  className={`mb-1 inline-flex max-w-full items-center gap-1 rounded-full px-1.5 py-px text-[10.5px] font-semibold ${m.mine && !handover
                    ? 'bg-white/20 text-white hover:bg-white/30' : 'border border-ink-faint/40 bg-bg-card text-ink-soft hover:border-accent'}`}>
                  {on && <Dots node={on} view={view} />}
                  <span className="truncate">{on ? view.nodeName(on) : view.labels.stage(m.stage_key ?? '').label}</span>
                </button>
              ) : null
            ) : null

            // A handover is the system's card, full width: not a bubble.
            if (handover) {
              return (
                <li key={m.id} className="my-2 rounded-xl border border-accent/40 bg-accent/5 px-3 py-2.5 text-sm text-ink">
                  <p className="mb-1 flex flex-wrap items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-accent-dark">
                    <ArrowRightLeft size={13} aria-hidden="true" /> {t('chat.handoverFrom', { step: fromName })}
                    <span className="font-normal normal-case tracking-normal text-ink-muted">· {m.author_name || '—'} · {time}</span>
                  </p>
                  {chip}
                  {body}
                  {file}
                </li>
              )
            }

            // Consecutive messages from one person are one group: the name and the face once.
            const prev = shown[idx - 1]
            const first = !prev || prev.kind === 'handover' || prev.author_id !== m.author_id || prev.mine !== m.mine
            const next = shown[idx + 1]
            const last = !next || next.kind === 'handover' || next.author_id !== m.author_id || next.mine !== m.mine
            return (
              <li key={m.id} className={`flex items-end gap-2 ${m.mine ? 'justify-end' : 'justify-start'} ${first ? 'mt-3' : 'mt-1'}`}>
                {!m.mine && (
                  <span aria-hidden="true" className={`mb-5 flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full bg-bg-sidebar text-[11px] font-bold text-ink-soft ${last ? '' : 'invisible'}`}>
                    {initials(m.author_name || '?')}
                  </span>
                )}
                <div className={`flex max-w-[70%] flex-col ${m.mine ? 'items-end' : 'items-start'}`}>
                  {!m.mine && first && <span className="mb-0.5 px-1 text-xs font-semibold text-ink-soft">{m.author_name || '—'}</span>}
                  <div className={`rounded-2xl px-3 py-2 text-sm ${m.mine
                    ? 'bg-accent text-white rounded-br-md'
                    : 'bg-bg-sidebar text-ink rounded-bl-md'} ${openQ ? 'ring-2 ring-amber-400' : ''}`}>
                    {m.is_question && (
                      <span className={`mb-1 flex items-center gap-1 text-[11px] font-bold ${m.mine ? 'text-white' : m.resolved_at ? 'text-emerald-700' : 'text-amber-800'}`}>
                        {m.resolved_at ? <CheckCircle2 size={12} aria-hidden="true" /> : <HelpCircle size={12} aria-hidden="true" />}
                        {m.resolved_at ? t('partners.answered') : t('partners.openQuestion')}
                      </span>
                    )}
                    {chip}
                    {body}
                    {file}
                  </div>
                  <span className="mt-0.5 flex items-center gap-2 px-1 text-[11px] text-ink-muted">
                    {time}
                    {openQ && (
                      <button type="button" onClick={() => resolve.mutate(m.id)} className="font-semibold text-accent-dark hover:underline">
                        {t('partners.markAnswered')}
                      </button>
                    )}
                  </span>
                </div>
              </li>
            )
          })}
        </ul>
      )}

      <div className="flex flex-col gap-2 border-t border-ink-faint/20 pt-3">
        {!stageId && (
          <label className="flex flex-wrap items-center gap-2 text-sm text-ink-soft">
            {t('chat.postingTo')}
            <select className="input w-auto min-w-[180px] py-1" value={target} onChange={e => setTarget(e.target.value)}>
              <option value="">{t('chat.wholeJob')}</option>
              {view.nodes.map(n => <option key={n.id} value={n.rowId ?? n.id}>{view.nodeName(n)}</option>)}
            </select>
            <span className="text-xs text-ink-muted">· {t('chat.typeAt')}</span>
          </label>
        )}
        <MentionInput value={body} onChange={setBody} people={mentionable.openers} mentions={mentions} onMentions={setMentions}
          blocked={mentionable.blocked} canGrant={mentionable.canGrant} onGrant={p => mentionable.grant(p.id)}
          placeholder={stageId ? t('chat.messageOnStep') : t('chat.writeMessage')}
          ariaLabel={stageId ? t('chat.messageOnStep') : t('chat.writeMessage')} onSubmit={() => void send()} />
        <div className="flex flex-wrap items-center gap-3">
          {canAttach && (
            <label className="flex min-h-[36px] cursor-pointer items-center gap-1 text-xs text-ink-soft" title={t('partners.attachFile')}>
              {pending === 'uploading' ? <Loader2 size={12} className="animate-spin" aria-hidden="true" />
                : pending === 'failed' ? <AlertTriangle size={12} className="text-amber-600" aria-hidden="true" />
                : <Paperclip size={12} aria-hidden="true" />}
              <span className="max-w-[160px] truncate">{attachment?.name ?? t('partners.attachFile')}</span>
              <input type="file" className="sr-only" disabled={!!attachment} onChange={e => { void attach(e.target.files?.[0]); e.target.value = '' }} />
            </label>
          )}
          {attachment && (
            <button type="button" onClick={removeAttachment} className="text-ink-faint hover:text-ink" aria-label={t('partners.removeAttachment')}>
              <X size={12} aria-hidden="true" />
            </button>
          )}
          {camera && canAttach && !attachment && (
            <button type="button" aria-label={t('mobile.takePhoto')} className="min-h-[36px] text-ink-soft"
              onClick={async () => { if (await confirmSharedUpload(jobId, [{ name: 'photo.jpg', type: 'photo' }])) setShooting(true) }}>
              <Camera size={16} aria-hidden="true" />
            </button>
          )}
          <label className="flex items-center gap-2 text-sm text-ink-soft">
            <input type="checkbox" checked={asQuestion} onChange={e => setAsQuestion(e.target.checked)} />
            {t('partners.askAsQuestion')}
          </label>
          <button type="button" onClick={() => void send()}
            disabled={(!body.trim() && !attachment?.id) || (!!attachment && !attachment.id) || post.isPending}
            className="btn-primary ml-auto flex items-center gap-1.5 text-sm disabled:opacity-50">
            <Send size={14} aria-hidden="true" /> {t('partners.send')}
          </button>
        </div>
        {pending === 'failed' && <p role="alert" className="text-xs text-amber-700">{t('partners.attachmentFailed')}</p>}
        {error && <p role="alert" className="text-sm text-rose-600">{error}</p>}
      </div>
      {shooting && <PhoneCamera single onFile={f => void attach(f, true)} onClose={() => setShooting(false)} />}
      {viewing && <FileViewer files={viewing.files} start={viewing.start} onClose={() => setViewing(null)} onDownload={f => void download(f)} />}
    </section>
  )
}

function Dots({ node, view }: { node: FlowNode; view: JobNodesView }) {
  return (
    <span className="flex" aria-hidden="true">
      {view.items.filter(i => node.itemIds.includes(i.id)).map((i, k) => (
        <span key={i.id} className="h-2 w-2 rounded-full" style={{ background: i.color, marginLeft: k ? -3 : 0 }} />
      ))}
    </span>
  )
}

const STATE_KEY = { done: 'flow.state.done', now: 'flow.state.now', waiting: 'flow.state.waiting', skipped: 'flow.state.skipped' } as const

/** A step thread's head: the step, its items, its state and doer; then who else hears of it. */
function StepHeader({ node, view }: { node: FlowNode; view: JobNodesView }) {
  const state = view.states.get(node.id) ?? 'waiting'
  const { before, after } = neighbourNodes(view.nodes, node)
  const who = (n: FlowNode) => doerLine(n, view.labels).text
  const row = (key: string, name: string, role: string) => (
    <li key={key} className="flex items-baseline gap-2 text-sm"><b className="text-ink">{name}</b><span className="text-ink-muted">{role}</span></li>
  )
  return (
    <div className="flex flex-col gap-2">
      <p className="text-base font-bold text-ink">{view.nodeName(node)}</p>
      <p className="text-sm text-ink-soft">{t(STATE_KEY[state])} · {who(node)}</p>
      <div className="rounded-xl border border-ink-faint/25 p-3">
        <p className="mb-1 text-xs font-bold uppercase tracking-wide text-ink-muted">{t('chat.peopleOnStep')}</p>
        <ul className="flex flex-col gap-0.5">
          {node.people.length > 0 && row('self', who(node), t('chat.doesThisStep'))}
          {before.filter(b => b.people.length).map(b => row(b.id, who(b), t('chat.stepBefore', { step: view.labels.stage(b.stageKey).label })))}
          {after.filter(a => a.people.length).map(a => row(a.id, who(a), t('chat.stepAfter', { step: view.labels.stage(a.stageKey).label })))}
        </ul>
        <p className="mt-1 text-xs text-ink-muted">{t('chat.notifiedHere')}</p>
      </div>
    </div>
  )
}
