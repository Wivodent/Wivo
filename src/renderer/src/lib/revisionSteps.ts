/**
 * Where a remake starts again, and which steps it redoes (2.5.0).
 *
 * A remake starts from a chosen step of the job (for example back to Scan /
 * Impression) and redoes every step from there on, in the job's order. The
 * steps are the job's own (job_stage: switched-off steps left out, each
 * step key once, by position); a job without steps offers the clinic's
 * stages. The done stage is never one to redo: reaching it is the end.
 *
 * Pure: tested in revisionSteps.test.ts.
 */
import type { Revision } from '@/types/job'

/** A job's step as this needs it (lib/jobStages JobStage). */
export interface StepLike {
  stageKey: string
  position: number
  skipped: boolean
}

/** The steps a remake may start from, in order. */
export function revisionStepOptions(
  jobSteps: readonly StepLike[] | null | undefined,
  stageKeys: readonly string[],
  doneStageKey: string,
): string[] {
  const live = (jobSteps ?? []).filter(s => !s.skipped)
  const keys = live.length > 0
    ? [...live].sort((a, b) => a.position - b.position).map(s => s.stageKey)
    : [...stageKeys]
  const seen = new Set<string>()
  return keys.filter(k => k !== doneStageKey && !seen.has(k) && (seen.add(k), true))
}

/** The steps a remake started from `from` redoes: `from` and every one after it. */
export function redoStepsFrom(options: readonly string[], from: string | null | undefined): string[] {
  const at = from ? options.indexOf(from) : -1
  return at < 0 ? [] : options.slice(at)
}

/** What Save still needs before a remake can be saved; empty: it can be. */
export type RevisionMissing = 'note' | 'reason' | 'fromStep'

export function revisionMissing(form: {
  note: string
  reasons: readonly string[]
  fromStep: string | null | undefined
}, opts: { isNew: boolean; hadReason: boolean }): RevisionMissing[] {
  const out: RevisionMissing[] = []
  if (!form.note.trim()) out.push('note')
  // Required on a new remake; an older remake that had a reason keeps one.
  if ((opts.isNew || opts.hadReason) && form.reasons.length === 0) out.push('reason')
  if (opts.isNew && !form.fromStep) out.push('fromStep')
  return out
}

/** A new remake's start: its status is the step it starts from. */
export function withStart(rev: Revision, from: string, options: readonly string[]): Revision {
  return { ...rev, from_step: from, redo_steps: redoStepsFrom(options, from), status: from }
}
