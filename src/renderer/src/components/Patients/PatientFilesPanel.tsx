/**
 * The patient's files on the Details & visits tab (the board: "x-rays, OPG,
 * signed consent, + 6 from jobs").
 *
 * - The patient's own files (sql/183, patient_files): an OPG, an X-ray, a
 *   photo, a signed consent, with the teeth it shows and the day it was taken.
 *   Listed with patients.read; added and deleted with patients.write (the
 *   database checks both). Added through the upload queue (cleaned like a
 *   job's file, the name made by the database); opened and saved only through
 *   file-link, every time with an audit entry. Delete marks the file; it is
 *   kept, as a job's.
 * - "+ N from jobs": every file on the patient's jobs, by job, newest job
 *   first. A file opens its job (where it is downloaded, with its audit entry).
 *
 * A database without sql/183 shows only the files from jobs, as before.
 */
import { useMemo, useRef, useState } from 'react'
import { useQueries } from '@tanstack/react-query'
import { format, parseISO, isValid } from 'date-fns'
import { Download, Paperclip, RotateCw, Trash2, Upload, X } from 'lucide-react'
import { chartOrder, teethLabel } from '@shared/case'
import type { Job } from '../../types/job'
import { jobFileListQuery, fileTypeLabel } from '../Files/JobFiles'
import { FileViewer, type ViewerFile } from '../Files/FileViewer'
import { PanelCard } from './PanelCard'
import { describeError } from './errors'
import { PATIENT_FILE_KINDS, fileDay, type PatientFile, type PatientFileKind } from '../../lib/patientFiles'
import { enqueuePatientUpload, usePatientUploads, retryUpload, dismissUpload } from '../../lib/uploadQueue'
import { savePatientFile } from '../../lib/fileLink'
import { viewKind } from '../../lib/fileViewer'
import { confirmDialog } from '../../lib/confirm'
import { t, dateLocale } from '@/lib/i18n'

export const patientFileKindLabel = (k: PatientFileKind): string => ({
  xray: t('patients.fileKindXray'), opg: t('patients.fileKindOpg'), photo: t('patients.fileKindPhoto'),
  consent: t('patients.fileKindConsent'), other: t('patients.fileKindOther'),
})[k] ?? k

const day = (s: string | null | undefined): string => {
  const d = s ? parseISO(s) : null
  return d && isValid(d) ? format(d, 'd MMM yyyy', { locale: dateLocale }) : '—'
}

/** "21, 22" typed by hand: FDI teeth only, in chart order. */
export const typedTeeth = (s: string): number[] => chartOrder((s.match(/\d+/g) ?? []).map(Number))

/**
 * Opening a patient's file: an image or a PDF in the viewer (an image among
 * the patient's other images), anything else saved. Both through file-link.
 */
export function usePatientFileOpener(onError: (message: string) => void) {
  const [viewing, setViewing] = useState<{ files: ViewerFile[]; start: number } | null>(null)
  const save = (f: ViewerFile) => { savePatientFile(f.id, f.file_name).catch(e => onError(describeError(e))) }
  const open = (f: PatientFile, all: readonly PatientFile[]) => {
    const kind = viewKind(f.file_name)
    if (!kind) { save(f); return }
    if (kind === 'image') {
      const images = all.filter(x => viewKind(x.file_name) === 'image')
      setViewing({ files: images, start: Math.max(0, images.findIndex(x => x.id === f.id)) })
    } else setViewing({ files: [f], start: 0 })
  }
  const viewer = viewing
    ? <FileViewer files={viewing.files} start={viewing.start} onClose={() => setViewing(null)} onDownload={save} patientFiles />
    : null
  return { open, save, viewer }
}

export function PatientFilesPanel({ patientId, jobs, orderRefs, onJobClick, own, canAdd = false, onDelete }: {
  patientId: string
  jobs: Job[]
  orderRefs: Map<string, string>
  onJobClick: (job: Job) => void
  /** The patient's own files (usePatientFiles); absent or unsupported: only the files from jobs. */
  own?: { supported: boolean; files: PatientFile[] }
  /** patients.write: add files of the patient. */
  canAdd?: boolean
  /** patients.write: mark a file deleted. */
  onDelete?: (f: PatientFile) => Promise<void>
}) {
  const sorted = useMemo(() => [...jobs].sort((a, b) => (b.kuupaev ?? '').localeCompare(a.kuupaev ?? '')), [jobs])
  const lists = useQueries({ queries: sorted.map(j => jobFileListQuery(j.id)) })
  const groups = sorted
    .map((job, i) => ({ job, files: (lists[i]?.data ?? []).filter(f => f.is_active) }))
    .filter(g => g.files.length > 0)
  const loading = lists.some(q => q.isLoading)
  const fromJobs = groups.reduce((n, g) => n + g.files.length, 0)
  const supported = !!own?.supported
  const files = own?.files ?? []
  const [showJobs, setShowJobs] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const opener = usePatientFileOpener(setError)
  const uploads = usePatientUploads(patientId)

  // The next file's kind, day and teeth.
  const [kind, setKind] = useState<PatientFileKind>('xray')
  const [takenOn, setTakenOn] = useState('')
  const [teeth, setTeeth] = useState('')
  const input = useRef<HTMLInputElement>(null)

  const add = (list: FileList | null) => {
    if (!list) return
    for (const file of Array.from(list)) {
      enqueuePatientUpload(file, { patientId, kind, teeth: typedTeeth(teeth), takenOn: takenOn || null })
    }
  }
  const remove = async (f: PatientFile) => {
    if (!onDelete) return
    if (!(await confirmDialog({ message: t('patients.fileDeleteConfirm', { name: f.file_name }), confirmLabel: t('patients.fileDelete'), danger: true }))) return
    setError(null)
    try { await onDelete(f) } catch (e) { setError(describeError(e)) }
  }

  const jobGroups = (
    <ul className="space-y-3" data-files-from-jobs>
      {groups.map(({ job, files: jf }) => {
        const d = job.kuupaev ? parseISO(job.kuupaev) : null
        return (
          <li key={job.id} className="space-y-1.5">
            <p className="text-xs text-ink-muted">
              {[d && isValid(d) ? format(d, 'd MMM yyyy', { locale: dateLocale }) : null, orderRefs.get(job.id), job.too].filter(Boolean).join(' · ')}
            </p>
            <div className="flex flex-wrap gap-1.5">
              {jf.map(f => (
                <button key={f.id} type="button" onClick={() => onJobClick(job)} title={fileTypeLabel(f.type)}
                  className="flex max-w-full items-center gap-1 rounded-lg border border-ink-faint/30 px-2 py-1 text-xs hover:bg-bg-sidebar">
                  <Paperclip size={12} aria-hidden="true" /><span className="break-all">{f.file_name}</span>
                </button>
              ))}
            </div>
          </li>
        )
      })}
    </ul>
  )

  if (!supported) {
    return (
      <PanelCard title={t('patients.filesFromJobs')} icon={Paperclip}>
        {groups.length === 0 ? <p className="text-sm text-ink-muted">{loading ? '…' : t('patients.noJobFiles')}</p> : jobGroups}
      </PanelCard>
    )
  }

  return (
    <PanelCard title={t('patients.files')} icon={Paperclip}>
      <div className="space-y-3" data-patient-files
        onDragOver={e => { if (canAdd) e.preventDefault() }}
        onDrop={e => { if (!canAdd) return; e.preventDefault(); add(e.dataTransfer.files) }}>
        {error && <p role="alert" className="text-xs text-rose-500">{error}</p>}

        {files.length === 0 && uploads.length === 0
          ? <p className="text-sm text-ink-muted">{t('patients.noPatientFiles')}</p>
          : (
            <ul className="space-y-1.5">
              {files.map(f => (
                <li key={f.id} className="flex items-center gap-2 rounded-lg border border-ink-faint/20 px-2 py-1.5 text-xs" data-patient-file>
                  <button type="button" onClick={() => opener.open(f, files)} className="flex min-w-0 flex-1 items-center gap-1.5 text-left hover:underline">
                    <Paperclip size={12} className="flex-shrink-0 text-ink-faint" aria-hidden="true" />
                    <span className="min-w-0 break-words">
                      <span className="font-semibold">{patientFileKindLabel(f.kind)}</span>
                      <span className="text-ink-muted"> · {day(fileDay(f))}{f.teeth.length ? ` · ${teethLabel(f.teeth)}` : ''}</span>
                      <span className="block break-all text-ink-muted">{f.file_name}</span>
                    </span>
                  </button>
                  <button type="button" onClick={() => opener.save(f)} title={t('patients.fileDownload')} aria-label={t('patients.fileDownload')}
                    className="rounded p-1 text-ink-soft hover:bg-bg-sidebar"><Download size={13} /></button>
                  {onDelete && (
                    <button type="button" onClick={() => void remove(f)} title={t('patients.fileDelete')} aria-label={t('patients.fileDelete')}
                      className="rounded p-1 text-ink-soft hover:bg-bg-sidebar hover:text-rose-600"><Trash2 size={13} /></button>
                  )}
                </li>
              ))}
            </ul>
          )}

        {uploads.map(u => (
          <div key={u.id} className="rounded-lg bg-bg-sidebar px-3 py-2 text-xs">
            <div className="flex items-center gap-2">
              <span className="truncate text-ink">{u.name}</span>
              <span className="ml-auto text-ink-muted">
                {u.status === 'failed' ? t('files.failed') : u.status === 'queued' ? t('files.waiting')
                  : u.status === 'preparing' ? t('files.preparing') : `${Math.round((u.sent / Math.max(u.size, 1)) * 100)} %`}
              </span>
              {u.status === 'failed' && (
                <button type="button" onClick={() => retryUpload(u.id)} title={t('files.retry')} aria-label={t('files.retry')}><RotateCw size={12} /></button>
              )}
              {(u.status === 'failed' || u.status === 'queued') && (
                <button type="button" onClick={() => dismissUpload(u.id)} title={t('files.cancel')} aria-label={t('files.cancel')}><X size={12} /></button>
              )}
            </div>
            {u.error && <p className="mt-1 text-rose-500">{u.error}</p>}
          </div>
        ))}

        {canAdd && (
          <div className="space-y-2 rounded-xl border border-dashed border-ink-faint/30 p-2.5" data-add-patient-file>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              <label className="space-y-0.5 text-[11px] text-ink-muted">
                <span>{t('patients.fileKind')}</span>
                <select value={kind} onChange={e => setKind(e.target.value as PatientFileKind)} className="input w-full py-1 text-xs">
                  {PATIENT_FILE_KINDS.map(k => <option key={k} value={k}>{patientFileKindLabel(k)}</option>)}
                </select>
              </label>
              <label className="space-y-0.5 text-[11px] text-ink-muted">
                <span>{t('patients.fileTakenOn')}</span>
                <input type="date" value={takenOn} onChange={e => setTakenOn(e.target.value)} className="input w-full py-1 text-xs" />
              </label>
              <label className="space-y-0.5 text-[11px] text-ink-muted">
                <span>{t('patients.fileTeeth')}</span>
                <input value={teeth} onChange={e => setTeeth(e.target.value)} placeholder={t('patients.fileTeethHint')} className="input w-full py-1 text-xs" />
              </label>
            </div>
            <button type="button" onClick={() => input.current?.click()} className="btn-ghost flex items-center gap-1 border border-ink-faint/30 text-xs">
              <Upload size={12} aria-hidden="true" /> {t('patients.addPatientFile')}
            </button>
            <input ref={input} type="file" multiple hidden onChange={e => { add(e.target.files); e.target.value = '' }} />
            <p className="text-[11px] text-ink-muted">{t('patients.fileCleaningNote')}</p>
          </div>
        )}

        {fromJobs > 0 && (
          <div className="space-y-2">
            <button type="button" aria-expanded={showJobs} onClick={() => setShowJobs(v => !v)}
              className="text-xs font-semibold text-accent hover:underline" data-show-job-files>
              {showJobs ? t('patients.filesFromJobsHide') : t('patients.filesFromJobsMore', { n: fromJobs })}
            </button>
            {showJobs && jobGroups}
          </div>
        )}
      </div>
      {opener.viewer}
    </PanelCard>
  )
}
