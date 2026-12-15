/**
 * Mark done, with a handover (docs/WORK-STEPS-PLAN.md §14.1 3; canvas board
 * JobChat): an optional note and a photo or file for the next person. They
 * land as "Handover from <step>" at the top of the next step's thread, and
 * its people are told (sql/160 mark_job_node_done_handover). Nothing written:
 * just Mark done. A dialog on the desktop, a sheet on the phone; Escape
 * cancels.
 */
import { useEffect, useId, useRef, useState } from 'react'
import { Camera, Loader2, Paperclip, X, AlertTriangle } from 'lucide-react'
import type { FlowNode } from '@shared/workflow/flow'
import { markDoneWithHandover } from '@/hooks/useJobConversation'
import { dismissUpload, enqueueUpload, pendingAttachment, useUploadTask } from '@/lib/uploadQueue'
import { guessFileType } from '@/lib/fileClean'
import { confirmSharedUpload } from '@/lib/sharedUpload'
import { PhoneCamera } from '@/mobile/PhoneCamera'
import type { MentionPerson } from '@/lib/mentions'
import { describeError } from '../Patients/errors'
import { t } from '@/lib/i18n'
import { neighbourNodes, type JobNodesView } from '../JobDetail/useJobNodes'
import { MentionInput } from './MentionInput'
import { useMentionPeople, mentionsToSend } from '@/hooks/useMentionPeople'
import { Layer } from '../ui/Layer'

export function HandoverDialog({ jobId, node, view, phone = false, onDone, onClose }: {
  jobId: string
  node: FlowNode
  view: JobNodesView
  phone?: boolean
  onDone: () => void
  onClose: () => void
}) {
  const ref = useRef<HTMLDivElement>(null)
  const titleId = useId()
  const noteId = useId()
  const [note, setNote] = useState('')
  const [mentions, setMentions] = useState<MentionPerson[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [shooting, setShooting] = useState(false)
  const [attachment, setAttachment] = useState<{ name: string; id: string | null; taskId: string | null } | null>(null)
  const task = useUploadTask(attachment && !attachment.id ? attachment.taskId : null)
  const pending = attachment && !attachment.id ? pendingAttachment(task) : null
  useEffect(() => { if (pending === 'gone') setAttachment(null) }, [pending])
  useEffect(() => { ref.current?.querySelector<HTMLElement>('textarea')?.focus() }, [])

  const { after } = neighbourNodes(view.nodes, node)
  const mentionable = useMentionPeople(jobId, view.people)
  const nextNames = after.map(n => view.labels.stage(n.stageKey).label).join(', ')

  async function attach(file: File | undefined, confirmed = false) {
    if (!file) return
    const type = guessFileType(file.name)
    if (!confirmed && !(await confirmSharedUpload(jobId, [{ name: file.name, type, mime: file.type }]))) return
    let taskId = ''
    // On the step being marked done: its doer adds it without the general add-files permission (sql/161).
    taskId = enqueueUpload(jobId, file, type, null, id => setAttachment(a => (a && a.taskId === taskId ? { ...a, id } : a)), node.rowId ?? node.id)
    setAttachment({ name: file.name, id: null, taskId })
  }
  function removeAttachment() {
    if (attachment?.taskId && !attachment.id && task && (task.status === 'queued' || task.status === 'failed')) dismissUpload(attachment.taskId)
    setAttachment(null)
  }

  // One call per click: `busy` disables the button only after the next render, and a quick
  // second click (or Enter in the note and a click) came in before it (test copy 2026-12-01).
  const sending = useRef(false)
  async function done() {
    if (sending.current) return
    sending.current = true
    setBusy(true)
    setError(null)
    try {
      await markDoneWithHandover(node.rowId ?? node.id, note, attachment?.id ?? null,
        [...new Set([...mentions.map(m => m.id), ...mentionsToSend(note, mentionable)])])
      onDone()
    } catch (e) {
      setError(describeError(e))
    } finally {
      sending.current = false
      setBusy(false)
    }
  }

  return (
    <Layer>
      <div className="fixed inset-0 z-modal flex items-end justify-center bg-black/30 sm:items-center" onMouseDown={e => { if (e.target === e.currentTarget && !busy) onClose() }}>
        <div ref={ref} role="dialog" aria-modal="true" aria-labelledby={titleId}
          onKeyDown={e => { if (e.key === 'Escape' && !busy) { e.preventDefault(); e.stopPropagation(); onClose() } }}
          className={`card flex w-full flex-col gap-3 p-4 shadow-panel ${phone ? 'rounded-b-none max-h-[85vh] overflow-y-auto' : 'max-w-[480px]'}`}>
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-xs font-bold uppercase tracking-wide text-ink-muted">{t('chat.whenMarkDone')}</p>
              <h3 id={titleId} className="text-base font-bold text-ink">
                {view.nodeName(node)}{nextNames ? ` → ${nextNames}` : ''}
              </h3>
            </div>
            <button type="button" onClick={onClose} disabled={busy} aria-label={t('flow.close')}
              className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-ink-muted hover:text-ink">
              <X size={18} />
            </button>
          </div>
          <p id={noteId} className="text-sm font-semibold text-ink-soft">{t('chat.noteForNext')}</p>
          <div>
            <MentionInput value={note} onChange={setNote} people={mentionable.openers} mentions={mentions} onMentions={setMentions}
              blocked={mentionable.blocked} canGrant={mentionable.canGrant} onGrant={p => mentionable.grant(p.id)}
              ariaLabel={t('chat.noteForNext')} placeholder={t('chat.noteExample')} rows={3} onSubmit={() => void done()} />
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <label className="flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-lg border border-ink-faint/40 px-3 text-sm text-ink-soft hover:border-accent">
              {pending === 'uploading' ? <Loader2 size={14} className="animate-spin" aria-hidden="true" />
                : pending === 'failed' ? <AlertTriangle size={14} className="text-amber-600" aria-hidden="true" />
                : <Paperclip size={14} aria-hidden="true" />}
              <span className="max-w-[180px] truncate">{attachment?.name ?? t('chat.attachPhoto')}</span>
              <input type="file" className="sr-only" disabled={!!attachment} onChange={e => { void attach(e.target.files?.[0]); e.target.value = '' }} />
            </label>
            {attachment && (
              <button type="button" onClick={removeAttachment} className="text-ink-faint hover:text-ink" aria-label={t('partners.removeAttachment')}>
                <X size={14} aria-hidden="true" />
              </button>
            )}
            {phone && !attachment && (
              <button type="button" aria-label={t('mobile.takePhoto')} className="min-h-[40px] min-w-[40px] text-ink-soft"
                onClick={async () => { if (await confirmSharedUpload(jobId, [{ name: 'photo.jpg', type: 'photo' }])) setShooting(true) }}>
                <Camera size={18} aria-hidden="true" />
              </button>
            )}
          </div>
          <p className="text-xs text-ink-muted">{after.length ? t('chat.handoverExplain') : t('chat.handoverLast')}</p>
          {error && <p role="alert" className="text-sm text-rose-600">{error}</p>}
          <div className="flex justify-end gap-2">
            <button type="button" onClick={onClose} disabled={busy} className="btn-ghost min-h-[40px] border border-ink-faint/30">{t('flow.cancel')}</button>
            <button type="button" onClick={() => void done()} disabled={busy || (!!attachment && !attachment.id)}
              className="btn-primary min-h-[40px] px-4 font-semibold disabled:opacity-50">
              {busy && <Loader2 size={14} className="animate-spin" aria-hidden="true" />} {t('flow.done')}
            </button>
          </div>
        </div>
        {shooting && <PhoneCamera single onFile={f => void attach(f, true)} onClose={() => setShooting(false)} />}
      </div>
    </Layer>
  )
}
