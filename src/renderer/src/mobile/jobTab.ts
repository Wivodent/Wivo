/**
 * The tabs of a job on the phone. A job opens on its steps; a notice about the
 * job's talk asks for Chat first (takeJobTab is read once, by the job page).
 */
export const PHONE_JOB_TABS = ['steps', 'chat', 'photos', 'details'] as const
export type PhoneJobTab = (typeof PHONE_JOB_TABS)[number]

const asked = new Map<string, PhoneJobTab>()
const listeners = new Set<() => void>()

export function requestJobTab(jobId: string, tab: PhoneJobTab) {
  asked.set(jobId, tab)
  listeners.forEach(l => l())
}

export function takeJobTab(jobId: string): PhoneJobTab | null {
  const tab = asked.get(jobId) ?? null
  asked.delete(jobId)
  return tab
}

/** Asked for while the job is already open. */
export function onJobTabAsked(l: () => void): () => void {
  listeners.add(l)
  return () => { listeners.delete(l) }
}
