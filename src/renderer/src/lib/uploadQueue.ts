/**
 * Files upload in the background, one at a time, while the app stays usable
 * (spec, Phase 1 Files: "TUS upload in a background queue").
 *
 * Each file: read → clean (fileClean: metadata off photos
 * and 3D scans; a file that cannot be cleaned is not uploaded) → SHA-256 of
 * what will actually be stored → `register_job_file` (rights, version, job-code
 * name, path) → resumable upload to that path → `confirm_job_file`. A file of
 * the patient, not of a job (sql/183), goes the same way through
 * `register_patient_file` / `confirm_patient_file` (enqueuePatientUpload). A failure
 * keeps the task with its file so "Retry" continues the same upload
 * (tusUpload resumes by the file's hash).
 *
 * A module-level store, read through useSyncExternalStore like the app's
 * other stores; a job panel can close and reopen and the progress is still
 * there.
 */
import { useSyncExternalStore } from 'react'
import { supabase, storageEndpoint, anonKey } from './supabase'
import { cleanForUpload, extensionOf, sha256Hex, CleanError, type JobFileType } from './fileClean'
import { tusUpload } from './tusUpload'
import { buildFolderZip, folderName } from './zipFolder'
import { ZipLimitError } from './zipStream'
import { makePreview } from './previews'
import { playSound } from './sound'
import { t } from './i18n'
import type { PatientFileKind } from './patientFiles'

export type UploadStatus = 'queued' | 'preparing' | 'uploading' | 'done' | 'failed'

/** A file of the patient (sql/183): what it is, the teeth it shows, the day it was taken. */
export interface PatientUploadTarget {
  patientId: string
  kind: PatientFileKind
  teeth: number[]
  takenOn: string | null
}

export interface UploadTask {
  id: string
  jobId: string
  type: JobFileType
  name: string
  size: number
  sent: number
  status: UploadStatus
  error?: string
  supersedes?: string | null
  file: File
  /**
   * A folder (CT/DICOM series, CEREC export) to be made into ONE ZIP. `file` is
   * then a placeholder; `built` is the finished ZIP, kept so a Retry resumes the
   * upload instead of rebuilding from a file list that may be gone.
   */
  folder?: File[]
  built?: { blob: Blob; sha256: string; size: number }
  /** Called with the stored file's id once it is confirmed (a comment attaching it waits for this). */
  onStored?: (fileId: string) => void
  /**
   * The step it is sent on (a step thread or a handover, sql/161): the step's
   * own doer may add it without the general add-files permission, and the
   * file carries the step.
   */
  stageId?: string | null
  /** A file of the patient, not of a job (sql/183); `jobId` is then ''. */
  patient?: PatientUploadTarget
}

/**
 * register_job_file, with the step when there is one. A database without
 * sql/161 has no `p_stage`: the same call without it (the old rights).
 */
async function registerFile(task: UploadTask, args: Record<string, unknown>) {
  if (task.stageId) {
    const r = await supabase.rpc('register_job_file', { ...args, p_stage: task.stageId })
    if (!r.error || (r.error.code !== 'PGRST202' && r.error.code !== '42883')) return r
  }
  return supabase.rpc('register_job_file', args)
}

let tasks: UploadTask[] = []
const listeners = new Set<() => void>()
const emit = () => { tasks = [...tasks]; listeners.forEach(l => l()) }
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l) } }
const snapshot = () => tasks

/** Uploads still on their way: an update restart waits for them (lib/restartGuard). */
export function activeUploads(): number {
  return tasks.filter(t => t.status === 'queued' || t.status === 'preparing' || t.status === 'uploading').length
}

/**
 * Told the job id whenever one of its uploads completes. A set, not one
 * callback: two file panels can be open at once (side and bottom), and the
 * second must not silence the first. Returns the unsubscribe.
 */
const doneListeners = new Set<(jobId: string) => void>()
export function onUploadDone(fn: (jobId: string) => void): () => void {
  doneListeners.add(fn)
  return () => { doneListeners.delete(fn) }
}

const patch = (id: string, p: Partial<UploadTask>) => {
  const t = tasks.find(x => x.id === id)
  if (t) { Object.assign(t, p); emit() }
}

let running = false

async function runFolder(task: UploadTask): Promise<void> {
  patch(task.id, { status: 'preparing', error: undefined })
  if (!task.built) {
    const total = task.folder!.reduce((n, f) => n + f.size, 0)
    patch(task.id, { size: total, sent: 0 })
    const z = await buildFolderZip(task.folder!, done => patch(task.id, { sent: done }))
    patch(task.id, { built: { blob: z.blob, sha256: z.sha256, size: z.size }, folder: undefined })
  }
  const { blob, sha256, size } = task.built!
  const { data: row, error } = await registerFile(task, {
    p_job: task.jobId, p_type: task.type, p_sha256: sha256, p_size: size,
    p_mime: 'application/zip', p_extension: 'zip', p_supersedes: null,
  })
  if (error) throw error
  const file = row as { id: string; storage_path: string }
  patch(task.id, { status: 'uploading', size, sent: 0 })
  await upload(task, blob, file, sha256, 'application/zip')
  const { error: confirmError } = await supabase.rpc('confirm_job_file', { p_file: file.id })
  if (confirmError) throw confirmError
  patch(task.id, { status: 'done', sent: size, built: undefined })
  doneListeners.forEach(l => l(task.jobId))
  task.onStored?.(file.id)
  playSound('notify-upload-done')
}

function upload(task: UploadTask, body: Uint8Array | Blob, file: { id: string; storage_path: string }, sha: string, mime: string) {
  return tusUpload(body, {
    endpoint: storageEndpoint(),
    headers: async () => {
      const { data } = await supabase.auth.getSession()
      return { authorization: `Bearer ${data.session?.access_token ?? ''}`, apikey: anonKey(), 'x-upsert': 'false' }
    },
    metadata: { bucketName: 'job-files', objectName: file.storage_path, contentType: mime, cacheControl: '3600' },
    fingerprint: `${sha}:${file.id}`,
    store: localStorage,
    onProgress: sent => patch(task.id, { sent }),
  })
}

/** The job's id, or the patient's for a patient's file: what the done listeners are told. */
const ownerOf = (task: UploadTask): string => task.patient?.patientId ?? task.jobId

/** A file of the patient (sql/183): cleaned like a job's, registered and confirmed by its own functions. No preview. */
async function runPatientFile(task: UploadTask, target: PatientUploadTarget): Promise<void> {
  patch(task.id, { status: 'preparing', error: undefined })
  const bytes = cleanForUpload(new Uint8Array(await task.file.arrayBuffer()), task.file.name)
  const sha = await sha256Hex(bytes)
  const { data: row, error } = await supabase.rpc('register_patient_file', {
    p_patient: target.patientId, p_kind: target.kind, p_sha256: sha, p_size: bytes.length,
    p_mime: task.file.type || null, p_extension: extensionOf(task.file.name), p_teeth: target.teeth, p_taken_on: target.takenOn,
  })
  if (error) throw error
  const file = row as { id: string; storage_path: string }
  patch(task.id, { status: 'uploading', size: bytes.length })
  await upload(task, bytes, file, sha, task.file.type || 'application/octet-stream')
  const { error: confirmError } = await supabase.rpc('confirm_patient_file', { p_file: file.id })
  if (confirmError) throw confirmError
  patch(task.id, { status: 'done', sent: bytes.length })
  doneListeners.forEach(l => l(ownerOf(task)))
  task.onStored?.(file.id)
  playSound('notify-upload-done')
}

async function runOne(task: UploadTask): Promise<void> {
  if (task.patient) return runPatientFile(task, task.patient)
  if (task.folder || task.built) return runFolder(task)
  patch(task.id, { status: 'preparing', error: undefined })
  const bytes = cleanForUpload(new Uint8Array(await task.file.arrayBuffer()), task.file.name)
  const sha = await sha256Hex(bytes)
  const { data: row, error } = await registerFile(task, {
    p_job: task.jobId, p_type: task.type, p_sha256: sha, p_size: bytes.length,
    p_mime: task.file.type || null, p_extension: extensionOf(task.file.name), p_supersedes: task.supersedes ?? null,
  })
  if (error) throw error
  const file = row as { id: string; storage_path: string }

  patch(task.id, { status: 'uploading', size: bytes.length })
  await upload(task, bytes, file, sha, task.file.type || 'application/octet-stream')

  const { error: confirmError } = await supabase.rpc('confirm_job_file', { p_file: file.id })
  if (confirmError) throw confirmError
  await attachPreview(file.id, task.file.name, bytes)
  patch(task.id, { status: 'done', sent: bytes.length })
  doneListeners.forEach(l => l(task.jobId))
  task.onStored?.(file.id)
  playSound('notify-upload-done') // with the finished row in the Files list
}

/** Best effort: the file is already safely stored when this runs. */
async function attachPreview(fileId: string, name: string, bytes: Uint8Array): Promise<void> {
  try {
    const blob = await makePreview(name, bytes)
    if (!blob) return
    const { data: path, error } = await supabase.rpc('set_job_file_preview', { p_file: fileId })
    if (error) throw error
    const { error: upErr } = await supabase.storage.from('job-files')
      .upload(path as string, blob, { contentType: 'image/png', upsert: false })
    if (upErr) throw upErr
    await supabase.rpc('confirm_job_file_preview', { p_file: fileId })
  } catch (e) {
    console.warn('[wivo] preview not stored:', e)
  }
}

function failureText(e: unknown): string {
  if (e instanceof CleanError) return t('files.couldNotClean')
  if (e instanceof ZipLimitError) return e.reason === 'size' ? t('files.folderTooBig') : t('files.folderTooMany')
  return (e as Error).message ?? String(e)
}

async function pump(): Promise<void> {
  if (running) return
  running = true
  try {
    for (let next = tasks.find(t => t.status === 'queued'); next; next = tasks.find(t => t.status === 'queued')) {
      try {
        await runOne(next)
      } catch (e) {
        patch(next.id, { status: 'failed', error: failureText(e) })
        playSound('notify-error') // with the red "Failed" row and its message
      }
    }
  } finally {
    running = false
  }
}

/** Queues one file. Returns the task's id, so whoever waits for it can follow it (useUploadTask). */
export function enqueueUpload(
  jobId: string, file: File, type: JobFileType, supersedes: string | null = null,
  onStored?: (fileId: string) => void,
  /** The step it is sent on (sql/161): see UploadTask.stageId. */
  stageId: string | null = null,
): string {
  const id = crypto.randomUUID()
  tasks.push({
    id, jobId, type, name: file.name, size: file.size, sent: 0,
    status: 'queued', supersedes, file, onStored, stageId,
  })
  emit()
  void pump()
  return id
}

/**
 * Queues one file of the patient (sql/183): an OPG, an X-ray, a photo, a
 * signed consent. Cleaned like a job's file (fileClean), its name made by the
 * database. Returns the task's id.
 */
export function enqueuePatientUpload(file: File, target: PatientUploadTarget): string {
  const id = crypto.randomUUID()
  tasks.push({
    id, jobId: '', type: target.kind === 'other' || target.kind === 'consent' ? 'other' : target.kind === 'photo' ? 'photo' : 'xray',
    name: file.name, size: file.size, sent: 0, status: 'queued', supersedes: null, file,
    patient: { ...target, teeth: [...target.teeth] },
  })
  emit()
  void pump()
  return id
}

/** A folder becomes one ZIP (built in a worker), then goes the usual way. */
export function enqueueFolderUpload(
  jobId: string, files: File[], type: JobFileType, onStored?: (fileId: string) => void,
): void {
  if (files.length === 0) return
  tasks.push({
    id: crypto.randomUUID(), jobId, type, name: `${folderName(files)}.zip`,
    size: files.reduce((n, f) => n + f.size, 0), sent: 0,
    status: 'queued', supersedes: null, file: files[0], folder: files, onStored,
  })
  emit()
  void pump()
}

export function retryUpload(id: string): void {
  patch(id, { status: 'queued', error: undefined })
  void pump()
}

export function dismissUpload(id: string): void {
  tasks = tasks.filter(t => t.id !== id)
  emit()
}

/** One upload by its id: null once it was cancelled (dismissUpload), or for no id. */
export function uploadTask(id: string | null): UploadTask | null {
  return id ? tasks.find(t => t.id === id) ?? null : null
}

/** The same, kept current: a comment waiting for its attachment follows it here. */
export function useUploadTask(id: string | null): UploadTask | null {
  const all = useSyncExternalStore(subscribe, snapshot, snapshot)
  return id ? all.find(t => t.id === id) ?? null : null
}

/**
 * Where a comment's attachment stands while it has no stored id yet:
 * `gone` when its upload was cancelled (the X on the job's upload row), so
 * the comment lets go of it instead of waiting forever.
 */
export function pendingAttachment(task: UploadTask | null): 'uploading' | 'failed' | 'gone' {
  if (!task) return 'gone'
  return task.status === 'failed' ? 'failed' : 'uploading'
}

/** This job's uploads that are still in progress or need attention. */
export function useJobUploads(jobId: string): UploadTask[] {
  const all = useSyncExternalStore(subscribe, snapshot, snapshot)
  return all.filter(t => !t.patient && t.jobId === jobId && t.status !== 'done')
}

/** This patient's own files on their way (sql/183), or needing attention. */
export function usePatientUploads(patientId: string): UploadTask[] {
  const all = useSyncExternalStore(subscribe, snapshot, snapshot)
  return all.filter(t => t.patient?.patientId === patientId && t.status !== 'done')
}
