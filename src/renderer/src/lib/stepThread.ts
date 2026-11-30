/**
 * Which step thread is open on the job page (docs/WORK-STEPS-PLAN.md §14):
 * the flow at the top opens it, and so does a step chip in the Conversation
 * tab. One small store, so both reach the same side panel.
 */
import { useSyncExternalStore } from 'react'

let open: { jobId: string; stageId: string } | null = null
const listeners = new Set<() => void>()
const set = (v: typeof open) => { open = v; listeners.forEach(l => l()) }

export const openStepThread = (jobId: string, stageId: string) => set({ jobId, stageId })
export const closeStepThread = () => set(null)

/** The step thread open on this job, or null. */
export function useOpenStepThread(jobId: string): string | null {
  const v = useSyncExternalStore(cb => { listeners.add(cb); return () => listeners.delete(cb) }, () => open, () => null)
  return v && v.jobId === jobId ? v.stageId : null
}
