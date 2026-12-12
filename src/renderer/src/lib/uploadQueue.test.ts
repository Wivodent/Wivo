/**
 * A comment waiting for its attachment follows that one upload (Riga's trial,
 * 2026-11-24: Cancel on the upload left the comment loading until a reload).
 */
import { describe, it, expect, vi } from 'vitest'

vi.mock('./supabase', () => ({
  supabase: { rpc: vi.fn(async () => ({ data: null, error: { message: 'register refused in the test' } })), auth: { getSession: async () => ({ data: { session: null } }) } },
  storageEndpoint: () => 'https://x.invalid', anonKey: () => 'anon',
}))
vi.mock('./sound', () => ({ playSound: () => {} }))
vi.mock('./previews', () => ({ makePreview: async () => null }))

import { dismissUpload, enqueueUpload, pendingAttachment, retryUpload, uploadTask } from './uploadQueue'
import { supabase } from './supabase'

const file = () => new File([new Uint8Array([1, 2, 3])], 'note.txt', { type: 'text/plain' })
const settle = () => new Promise(r => setTimeout(r, 20))

describe("a comment's attachment while it uploads", () => {
  it('queued or uploading: it waits', () => {
    const id = enqueueUpload('job-1', file(), 'other')
    expect(typeof id).toBe('string')
    expect(pendingAttachment(uploadTask(id))).toBe('uploading')
  })

  it('failed: the comment says so instead of spinning, and a retry can still store it', async () => {
    const id = enqueueUpload('job-1', file(), 'other')
    await settle()
    expect(uploadTask(id)?.status).toBe('failed')
    expect(pendingAttachment(uploadTask(id))).toBe('failed')
    retryUpload(id)
    expect(pendingAttachment(uploadTask(id))).toBe('uploading')
    await settle()
  })

  it('cancelled (the X on the upload row): gone, so the comment lets go of it', async () => {
    const stored = vi.fn()
    const id = enqueueUpload('job-1', file(), 'other', null, stored)
    await settle()
    dismissUpload(id)
    expect(uploadTask(id)).toBeNull()
    expect(pendingAttachment(uploadTask(id))).toBe('gone')
    expect(stored).not.toHaveBeenCalled()
  })

  it('no upload at all is gone too', () => {
    expect(uploadTask(null)).toBeNull()
    expect(pendingAttachment(null)).toBe('gone')
  })
})

describe('a file sent on a step (sql/161)', () => {
  const calls = () => (supabase.rpc as unknown as { mock: { calls: [string, Record<string, unknown>][] } }).mock.calls
    .filter(c => c[0] === 'register_job_file').map(c => c[1])

  it('names its step, so the doer of the step may add it; without a step, no p_stage', async () => {
    const rpc = supabase.rpc as unknown as ReturnType<typeof vi.fn>
    rpc.mockClear()
    enqueueUpload('job-2', file(), 'photo', null, undefined, 'stage-1')
    await settle()
    expect(calls()[0]).toMatchObject({ p_job: 'job-2', p_stage: 'stage-1' })
    rpc.mockClear()
    enqueueUpload('job-2', file(), 'photo')
    await settle()
    expect(calls()[0]).not.toHaveProperty('p_stage')
  })

  it('a database without sql/161 (no such argument): the same call without the step', async () => {
    const rpc = supabase.rpc as unknown as ReturnType<typeof vi.fn>
    rpc.mockClear()
    rpc.mockImplementationOnce(async () => ({ data: null, error: { code: 'PGRST202', message: 'no function' } }))
    enqueueUpload('job-3', file(), 'photo', null, undefined, 'stage-9')
    await settle()
    const c = calls()
    expect(c[0]).toMatchObject({ p_stage: 'stage-9' })
    expect(c[1]).not.toHaveProperty('p_stage')
  })
})

describe('a file of the patient, not of a job (sql/183)', () => {
  it('registers through register_patient_file with its kind, teeth and day; never as a job file; listed under the patient only', async () => {
    const rpc = supabase.rpc as unknown as ReturnType<typeof vi.fn>
    rpc.mockClear()
    const { enqueuePatientUpload } = await import('./uploadQueue')
    const id = enqueuePatientUpload(file(), { patientId: 'patient-1', kind: 'opg', teeth: [21, 22], takenOn: '2026-11-30' })
    await settle()
    const calls = (rpc.mock.calls as [string, Record<string, unknown>][])
    expect(calls.map(c => c[0])).toEqual(['register_patient_file'])
    expect(calls[0][1]).toMatchObject({ p_patient: 'patient-1', p_kind: 'opg', p_teeth: [21, 22], p_taken_on: '2026-11-30', p_extension: 'txt' })
    expect(calls[0][1]).not.toHaveProperty('p_job')
    // Refused in the test: it waits for a retry, with the patient, never among a job's uploads.
    expect(uploadTask(id)).toMatchObject({ status: 'failed', jobId: '', patient: { patientId: 'patient-1', kind: 'opg' } })
    dismissUpload(id)
  })
})
