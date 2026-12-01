/**
 * A job's files, for both sides of a shared job (spec, Phase 1 Files).
 *
 * Lists through `job_files`, downloads through `request_file_download` (which
 * writes the audit row and the two-minute grant Storage requires), uploads
 * through the background queue. A partner may add only print and design files
 * and never delete — the same rule the database enforces; the screen only
 * avoids offering what would be refused.
 *
 * The job's own team (`steps`) sees where each file came from (sql/160): a
 * chip for its step in that item's colour ("Disain · Veneer 13–11", or Whole
 * job), a link to the thread whose message brought it ("from the Disain
 * thread"), and filter chips by step, as in Conversation.
 */
import { usePipeline } from '../../context/PipelineContext'
import { useRealtimeInvalidate } from '../../hooks/useRealtimeInvalidate'
import { useEffect, useRef, useState } from 'react'
import { format } from 'date-fns'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Download, Upload, FolderUp, Trash2, RotateCw, X, History, Paperclip } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { guessFileType, type JobFileType } from '../../lib/fileClean'
import { enqueueUpload, enqueueFolderUpload, retryUpload, dismissUpload, useJobUploads, onUploadDone } from '../../lib/uploadQueue'
import { folderName } from '../../lib/zipFolder'
import { extensionOf } from '../../lib/fileClean'
import { jobPreviewUrls, saveFile } from '../../lib/fileLink'
import { confirmSharedUpload } from '../../lib/sharedUpload'
import { viewKind, viewerFor } from '../../lib/fileViewer'
import { FileViewer, type ViewerFile } from './FileViewer'
import { describeError } from '../Patients/errors'
import { usePermissions } from '../../hooks/usePermissions'
import { t, dateLocale } from '@/lib/i18n'
import { confirmDialog } from '../../lib/confirm'
import { effectiveFilter, shownFiles, typeCounts, type FileFilter } from '../../lib/fileTypeFilter'
import type { FlowNode } from '@shared/workflow/flow'
import { useConversation, type ConversationMessage } from '@/hooks/useJobConversation'
import { openStepThread } from '@/lib/stepThread'
import type { JobNodesView } from '../JobDetail/useJobNodes'
import { ItemDots, tint } from '../flow/FlowGraph'

export interface JobFileRow {
  id: string
  type: JobFileType
  version: number
  is_active: boolean
  file_name: string
  size: number
  uploaded_at: string
  uploaded_by_name: string | null
  uploaded_by_org_name: string | null
  supersedes: string | null
  completed: boolean
  /** The step it was sent on (a step thread or a handover, sql/160); absent before it. */
  job_stage_id?: string | null
  stage_key?: string | null
  /** Sent by the Network client with its order (sql/163); absent before it, and false for a partner. */
  from_client?: boolean
}

const ALL_TYPES: JobFileType[] = ['scan', 'photo', 'xray', 'print', 'design', 'other', 'ct', 'project']
const PARTNER_TYPES: JobFileType[] = ['print', 'design']

export const fileTypeLabel = (type: JobFileType): string => ({
  scan: t('files.typeScan'), photo: t('files.typePhoto'), xray: t('files.typeXray'),
  print: t('files.typePrint'), design: t('files.typeDesign'), other: t('files.typeOther'),
  ct: t('files.typeCt'), project: t('files.typeProject'),
})[type]

const sizeText = (n: number): string =>
  n >= 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`

/** A job's files (job_files, sql/072; with the step each was sent on from sql/160). One query, shared with the Files tab's count. */
export function useJobFileList(jobId: string) {
  return useQuery<JobFileRow[]>(jobFileListQuery(jobId))
}

/** The same query, for many jobs at once (the patient card's files: useQueries). */
export function jobFileListQuery(jobId: string) {
  return {
    queryKey: ['job_files', jobId],
    queryFn: async (): Promise<JobFileRow[]> => {
      const { data, error: err } = await supabase.rpc('job_files', { p_job: jobId })
      if (err) {
        if (err.code === 'PGRST202' || err.code === '42883') return [] // sql/072 not applied yet
        throw err
      }
      return (data ?? []) as JobFileRow[]
    },
  }
}

/** Where a file came from: the step it is on, and the thread whose message brought it. */
export interface FileOrigin {
  /** Its step's node; null on the Whole job (or a node removed since). */
  node: FlowNode | null
  /** The thread of the message that brought it: a node row, 'job' for the Whole job; null when no message brought it. */
  thread: string | null
  /** That thread's step, in words. */
  threadStep: string | null
}

/** Pure: a file's origin from the job's nodes and messages (a handover's file is on the step done, its message on the next). */
export function fileOrigin(f: { id: string; job_stage_id?: string | null }, view: JobNodesView, messages: readonly ConversationMessage[]): FileOrigin {
  const nodeAt = (row: string | null | undefined) => (row ? view.nodes.find(n => (n.rowId ?? n.id) === row) ?? null : null)
  const m = messages.find(x => x.file_id === f.id) ?? null
  const threadNode = nodeAt(m?.job_stage_id)
  return {
    node: nodeAt(f.job_stage_id),
    // A message whose node was removed since (stage_key kept, no row) has no thread to open.
    thread: !m ? null : m.job_stage_id ? (threadNode ? m.job_stage_id : null) : m.stage_key ? null : 'job',
    threadStep: threadNode ? view.labels.stage(threadNode.stageKey).label : null,
  }
}

/** The step filter chips: each node that has files, in flow order, with its count. */
export function fileStepChips(files: readonly { job_stage_id?: string | null }[], view: JobNodesView): { node: FlowNode; n: number }[] {
  const n = new Map<string, number>()
  for (const f of files) if (f.job_stage_id) n.set(f.job_stage_id, (n.get(f.job_stage_id) ?? 0) + 1)
  return view.nodes.filter(x => n.has(x.rowId ?? x.id)).sort((a, b) => a.position - b.position).map(node => ({ node, n: n.get(node.rowId ?? node.id)! }))
}

const STEP_CHIP = (on: boolean) => `min-h-[28px] rounded-full border px-2 py-0.5 text-[11px] flex items-center gap-1 ${on
  ? 'border-accent bg-accent/10 text-ink font-semibold'
  : 'border-ink-faint/30 text-ink-soft hover:border-accent/50'}`

export function JobFiles({ jobId, partner = false, steps }: {
  jobId: string
  partner?: boolean
  /** The job's own team: each file's step and thread, and the step filter. */
  steps?: { view: JobNodesView; onOpenConversation?: () => void }
}) {
  const qc = useQueryClient()
  const { data: files = [], error } = useJobFileList(jobId)
  // The messages that brought the files (the same query as Conversation's): only for the team.
  const { data: messages = [] } = useConversation(steps && !partner ? jobId : null)
  // A file added, replaced or removed on another computer shows here at once
  // (2.2.4). Not on a partner's screen: the lab's file rows are not theirs to
  // read, so no event would come; their list is the job_files function's.
  useRealtimeInvalidate('job_file', [['job_files'], ['job_previews']], !partner)
  const uploads = useJobUploads(jobId)
  // One request per job opened: grants for every ready preview, one audit row.
  const { data: previews } = useQuery<Map<string, string>>({
    queryKey: ['job_previews', jobId, files.filter(f => f.completed).length],
    enabled: files.length > 0,
    staleTime: 4 * 60_000,
    // Through file-link (F6): rights and the audit entry in the database,
    // the links signed by the server. No preview is no error: the list stays.
    queryFn: () => jobPreviewUrls(jobId).catch(() => new Map<string, string>()),
  })
  const types = partner ? PARTNER_TYPES : ALL_TYPES
  // Adding a NEW file needs Edit jobs or Add files (may_upload_job_file,
  // sql/072 + 123); a new version and a delete need Edit jobs (register_job_file
  // refuses p_supersedes without it, delete_job_file too). A partner's uploads
  // follow the share.
  const { can } = usePermissions()
  const editJobs = can('jobs.write')
  const canWrite = editJobs || can('files.write') || partner
  // The type NEW files get. Showing one type is `shown`, below.
  const [type, setType] = useState<JobFileType | 'auto'>('auto')
  const [shown, setShown] = useState<FileFilter>('all')
  const [step, setStep] = useState<'all' | 'job' | string>('all')
  const [actionError, setActionError] = useState<string | null>(null)
  const input = useRef<HTMLInputElement>(null)
  const folderInput = useRef<HTMLInputElement>(null)
  const versionOf = useRef<string | null>(null)

  useEffect(() => onUploadDone(done => {
    qc.invalidateQueries({ queryKey: ['job_files', done] })
    qc.invalidateQueries({ queryKey: ['job_previews', done] })
  }), [qc])

  async function add(list: FileList | null) {
    if (!list) return
    const supersedes = versionOf.current
    versionOf.current = null
    const prev = supersedes ? files.find(x => x.id === supersedes) : null
    const items = Array.from(list).map(f => {
      const chosen = prev?.type ?? (type === 'auto' ? guessFileType(f.name) : type)
      return { file: f, type: types.includes(chosen) ? chosen : types[0] }
    })
    if (!partner && !(await confirmSharedUpload(jobId, items.map(i => ({ name: i.file.name, type: i.type, mime: i.file.type }))))) return
    for (const i of items) enqueueUpload(jobId, i.file, i.type, supersedes)
  }

  /** A picked folder becomes ONE ZIP. CT by default when it looks like a DICOM series. */
  async function addFolder(list: FileList | null) {
    const picked = Array.from(list ?? []).filter(f => f.size >= 0)
    if (picked.length === 0) return
    const dicomLike = picked.some(f => ['dcm', 'dicom', ''].includes(extensionOf(f.name)))
    const chosen: JobFileType = type === 'auto' ? (dicomLike ? 'ct' : 'project') : type
    if (!partner && !(await confirmSharedUpload(jobId, [{ name: `${folderName(picked)}.zip`, type: chosen, mime: 'application/zip' }]))) return
    enqueueFolderUpload(jobId, picked, chosen)
  }

  // Click an image or a PDF: it opens large. Images move between the job's images.
  const [viewing, setViewing] = useState<{ files: ViewerFile[]; start: number } | null>(null)
  const view = (f: JobFileRow) => setViewing(viewerFor(f, files))

  async function download(f: ViewerFile) {
    setActionError(null)
    try {
      await saveFile(f.id, f.file_name)
    } catch (e) {
      setActionError(describeError(e))
    }
  }

  async function remove(f: JobFileRow) {
    if (!(await confirmDialog({ message: t('files.deleteConfirm', { name: f.file_name }), confirmLabel: t('files.delete'), danger: true }))) return
    const { error: err } = await supabase.rpc('delete_job_file', { p_file: f.id })
    if (err) setActionError(describeError(err))
    else qc.invalidateQueries({ queryKey: ['job_files', jobId] })
  }

  const allActive = files.filter(f => f.is_active && f.completed)
  const older = files.filter(f => !f.is_active && f.completed)
  const counts = typeCounts(allActive, ALL_TYPES)
  const filter = effectiveFilter(shown, allActive)
  const team = !partner ? steps?.view ?? null : null
  const stepChips = team ? fileStepChips(allActive, team) : []
  const wholeJob = allActive.filter(f => !f.job_stage_id).length
  // A step no file is on any more (deleted, replaced) shows every file again.
  const stepFilter = step === 'all' || (step === 'job' ? wholeJob > 0 : stepChips.some(c => (c.node.rowId ?? c.node.id) === step)) ? step : 'all'
  const active = shownFiles(allActive, filter)
    .filter(f => stepFilter === 'all' || (stepFilter === 'job' ? !f.job_stage_id : f.job_stage_id === stepFilter))

  return (
    <section className="space-y-3"
      onDragOver={e => { if (canWrite) e.preventDefault() }}
      onDrop={e => { if (!canWrite) return; e.preventDefault(); versionOf.current = null; void add(e.dataTransfer.files) }}>
      <div className="flex items-center gap-2">
        <Paperclip size={13} className="text-ink-muted" aria-hidden="true" />
        <h3 className="text-xs font-semibold text-ink-muted uppercase tracking-wider">{t('files.files')}</h3>
        {canWrite && (
          <>
            <span className="ml-auto text-[11px] text-ink-muted">{t('files.newFilesAs')}</span>
            <select value={type} onChange={e => setType(e.target.value as JobFileType | 'auto')}
              aria-label={t('files.newFilesType')} title={t('files.newFilesType')} className="input w-36 text-xs py-1">
              {!partner && <option value="auto">{t('files.typeAuto')}</option>}
              {types.map(ty => <option key={ty} value={ty}>{fileTypeLabel(ty)}</option>)}
            </select>
            <button type="button" onClick={() => { versionOf.current = null; input.current?.click() }}
              className="btn-ghost text-xs border border-ink-faint/30 flex items-center gap-1">
              <Upload size={12} aria-hidden="true" /> {t('files.addFiles')}
            </button>
            {!partner && (
              <>
                <button type="button" onClick={() => folderInput.current?.click()}
                  className="btn-ghost text-xs border border-ink-faint/30 flex items-center gap-1">
                  <FolderUp size={12} aria-hidden="true" /> {t('files.addFolder')}
                </button>
                <input ref={folderInput} type="file" hidden
                  {...{ webkitdirectory: '', directory: '' }}
                  onChange={e => { void addFolder(e.target.files); e.target.value = '' }} />
              </>
            )}
            <input ref={input} type="file" multiple hidden onChange={e => { void add(e.target.files); e.target.value = '' }} />
          </>
        )}
      </div>
      {canWrite && <p className="text-[11px] text-ink-muted">{t('files.cleaningNote')}</p>}

      {error && <p role="alert" className="text-sm text-rose-500">{describeError(error)}</p>}
      {actionError && <p role="alert" className="text-sm text-rose-500">{actionError}</p>}

      {uploads.map(u => (
        <div key={u.id} className="rounded-lg bg-bg-sidebar px-3 py-2 text-xs">
          <div className="flex items-center gap-2">
            <span className="truncate text-ink">{u.name}</span>
            <span className="text-ink-muted">{fileTypeLabel(u.type)}</span>
            <span className="ml-auto text-ink-muted">
              {u.status === 'failed' ? t('files.failed') : u.status === 'queued' ? t('files.waiting')
                : u.status === 'preparing' ? `${t('files.preparing')}${u.size > 0 && u.sent > 0 ? ` ${Math.round((u.sent / u.size) * 100)} %` : ''}` : `${Math.round((u.sent / Math.max(u.size, 1)) * 100)} %`}
            </span>
            {u.status === 'failed' && (
              <button type="button" onClick={() => retryUpload(u.id)} title={t('files.retry')} aria-label={t('files.retry')}>
                <RotateCw size={12} />
              </button>
            )}
            {(u.status === 'failed' || u.status === 'queued') && (
              <button type="button" onClick={() => dismissUpload(u.id)} title={t('files.cancel')} aria-label={t('files.cancel')}>
                <X size={12} />
              </button>
            )}
          </div>
          <div className="mt-1 h-1 rounded bg-ink-faint/20">
            <div className="h-1 rounded bg-accent transition-all" style={{ width: `${Math.round((u.sent / Math.max(u.size, 1)) * 100)}%` }} />
          </div>
          {u.error && <p className="mt-1 text-rose-500">{u.error}</p>}
        </div>
      ))}

      {counts.length > 1 && (
        <div role="group" aria-label={t('files.showType')} className="flex flex-wrap items-center gap-1">
          {([{ type: 'all' as const, count: allActive.length }, ...counts]).map(c => (
            <button key={c.type} type="button" aria-pressed={filter === c.type} onClick={() => setShown(c.type)}
              className={`rounded-full border px-2 py-0.5 text-[11px] ${filter === c.type
                ? 'border-accent bg-accent/10 text-accent font-semibold'
                : 'border-ink-faint/30 text-ink-soft hover:border-accent/50'}`}>
              {c.type === 'all' ? t('files.showAll') : fileTypeLabel(c.type)} {c.count}
            </button>
          ))}
        </div>
      )}

      {team && stepChips.length > 0 && (
        <div role="group" aria-label={t('files.showStep')} className="flex flex-wrap items-center gap-1">
          <button type="button" aria-pressed={stepFilter === 'all'} onClick={() => setStep('all')} className={STEP_CHIP(stepFilter === 'all')}>
            {t('chat.all')} <span className="tabular-nums text-ink-muted">{allActive.length}</span>
          </button>
          {wholeJob > 0 && (
            <button type="button" aria-pressed={stepFilter === 'job'} onClick={() => setStep('job')} className={STEP_CHIP(stepFilter === 'job')}>
              {t('chat.wholeJob')} <span className="tabular-nums text-ink-muted">{wholeJob}</span>
            </button>
          )}
          {stepChips.map(c => {
            const id = c.node.rowId ?? c.node.id
            return (
              <button key={id} type="button" aria-pressed={stepFilter === id} onClick={() => setStep(id)} className={STEP_CHIP(stepFilter === id)}>
                <ItemDots node={c.node} items={team.items} /> {team.labels.stage(c.node.stageKey).label} <span className="tabular-nums text-ink-muted">{c.n}</span>
              </button>
            )
          })}
        </div>
      )}

      {active.length === 0 && uploads.length === 0
        ? <p className="text-sm text-ink-muted">{t('files.noFilesYet')}</p>
        : (
          <ul className="space-y-1">
            {active.map(f => (
              <FileRow key={f.id} f={f} preview={previews?.get(f.id)} history={older.filter(o => chainOf(o, files).includes(f.id))}
                origin={team ? { ...fileOrigin(f, team, messages), view: team, jobId, onOpenConversation: steps?.onOpenConversation } : undefined}
                canDelete={!partner && editJobs} canVersion={(editJobs || partner) && types.includes(f.type)}
                onDownload={download} onDelete={remove} onView={view}
                onVersion={() => { versionOf.current = f.id; input.current?.click() }} />
            ))}
          </ul>
        )}
      {viewing && (
        <FileViewer files={viewing.files} start={viewing.start} onClose={() => setViewing(null)} onDownload={download} />
      )}
    </section>
  )
}

/** Ids of the newer versions that replaced `f`, following `supersedes`. */
function chainOf(f: JobFileRow, all: JobFileRow[]): string[] {
  const out: string[] = []
  let cur = all.find(x => x.supersedes === f.id)
  while (cur) { out.push(cur.id); const id = cur.id; cur = all.find(x => x.supersedes === id) }
  return out
}

function FileRow({ f, preview, history, origin, canDelete, canVersion, onDownload, onDelete, onVersion, onView }: {
  f: JobFileRow
  preview?: string
  /** The team: the file's step and the thread it came from. */
  origin?: FileOrigin & { view: JobNodesView; jobId: string; onOpenConversation?: () => void }
  history: JobFileRow[]
  canDelete: boolean
  canVersion: boolean
  onDownload: (f: JobFileRow) => void
  onDelete: (f: JobFileRow) => void
  onVersion: () => void
  onView: (f: JobFileRow) => void
}) {
  const viewable = viewKind(f.file_name) !== null
  const [open, setOpen] = useState(false)
  const { stageMap } = usePipeline()
  return (
    <li className="rounded-lg border border-ink-faint/15 px-3 py-2 text-xs">
      <div className="flex items-center gap-2">
        {viewable ? (
          <button type="button" onClick={() => onView(f)} title={t('files.open')}
            className="flex min-w-0 items-center gap-2 text-left hover:text-accent">
            {preview && <img src={preview} alt="" className="h-10 w-10 rounded object-contain bg-bg-sidebar flex-shrink-0" />}
            <span className="font-mono text-ink truncate underline-offset-2 hover:underline">{f.file_name}</span>
          </button>
        ) : (
          <>
            {preview && <img src={preview} alt="" className="h-10 w-10 rounded object-contain bg-bg-sidebar flex-shrink-0" />}
            <span className="font-mono text-ink truncate">{f.file_name}</span>
          </>
        )}
        <span className="rounded bg-bg-sidebar px-1.5 py-0.5 text-ink-soft">{fileTypeLabel(f.type)}</span>
        {f.from_client && <span className="rounded-full bg-sky-500/15 px-1.5 py-0.5 font-semibold text-sky-800">{t('files.fromClient')}</span>}
        {origin ? <StepChip origin={origin} /> : f.stage_key && (
          <span className="rounded-full border border-accent/40 px-1.5 py-0.5 font-semibold text-accent-dark" title={t('files.sentOnStep')}>
            {stageMap[f.stage_key]?.label ?? f.stage_key}
          </span>
        )}
        <span className="text-ink-muted">{sizeText(f.size)}</span>
        <span className="ml-auto flex items-center gap-2 text-ink-muted">
          {history.length > 0 && (
            <button type="button" onClick={() => setOpen(o => !o)} title={t('files.olderVersions')} aria-label={t('files.olderVersions')}>
              <History size={12} />
            </button>
          )}
          {canVersion && (
            <button type="button" onClick={onVersion} className="hover:text-ink">{t('files.newVersion')}</button>
          )}
          <button type="button" onClick={() => onDownload(f)} title={t('files.download')} aria-label={t('files.download')} className="hover:text-ink">
            <Download size={12} />
          </button>
          {canDelete && (
            <button type="button" onClick={() => onDelete(f)} title={t('files.delete')} aria-label={t('files.delete')} className="hover:text-rose-500">
              <Trash2 size={12} />
            </button>
          )}
        </span>
      </div>
      <p className="mt-0.5 text-[11px] text-ink-muted">
        {t('files.uploadedBy', {
          who: [f.uploaded_by_name, f.uploaded_by_org_name].filter(Boolean).join(' · ') || (f.from_client ? t('files.theClient') : '—'),
          when: format(new Date(f.uploaded_at), 'd MMM yyyy HH:mm', { locale: dateLocale }),
        })}
        {origin?.thread && origin.thread !== 'job' && (
          <> · <button type="button" onClick={() => openStepThread(origin.jobId, origin.thread!)}
            className="font-semibold text-accent-dark underline-offset-2 hover:underline">
            {t('files.fromThread', { step: origin.threadStep ?? '' })}
          </button></>
        )}
        {origin?.thread === 'job' && origin.onOpenConversation && (
          <> · <button type="button" onClick={origin.onOpenConversation}
            className="font-semibold text-accent-dark underline-offset-2 hover:underline">
            {t('files.fromConversation')}
          </button></>
        )}
      </p>
      {open && history.map(h => (
        <div key={h.id} className="mt-1 flex items-center gap-2 text-ink-muted">
          {viewKind(h.file_name) ? (
            <button type="button" onClick={() => onView(h)} title={t('files.open')} className="font-mono hover:text-accent hover:underline">{h.file_name}</button>
          ) : (
            <span className="font-mono">{h.file_name}</span>
          )}
          <button type="button" onClick={() => onDownload(h)} aria-label={t('files.download')}><Download size={11} /></button>
        </div>
      ))}
    </li>
  )
}

/** A file's step in its item's colour (one item: tinted, with its colour's border; several: their dots), or Whole job. */
function StepChip({ origin }: { origin: FileOrigin & { view: JobNodesView } }) {
  const { node, view } = origin
  if (!node) {
    return <span className="rounded-full border border-ink-faint/40 px-1.5 py-0.5 font-semibold text-ink-soft">{t('chat.wholeJob')}</span>
  }
  const colors = view.items.filter(i => node.itemIds.includes(i.id)).map(i => i.color)
  const single = colors.length === 1 ? colors[0] : null
  return (
    <span className="inline-flex min-w-0 items-center gap-1 rounded-full border border-ink-faint/40 px-1.5 py-0.5 font-semibold text-ink" title={t('files.sentOnStep')}
      style={single ? { background: tint(single), borderColor: single } : undefined}>
      <ItemDots node={node} items={view.items} />
      <span className="truncate">{view.nodeName(node)}</span>
    </span>
  )
}
