/**
 * The wizard's one piece of state.
 *
 * Every step writes through `patch` and nothing else keeps a copy — a step that
 * held its own useState would lose it the moment the user pressed Tagasi, which
 * is the single most damaging thing a six-step form can do.
 *
 * The hook also owns the two things that are easy to bolt on badly: the
 * localStorage draft (debounced, so typing a patient name is not 20 writes) and
 * `showErrors`, which stays false until a blocked Continue is pressed. Shouting
 * "Patsiendi nimi on kohustuslik" at someone who has just opened step 5 is how
 * a form teaches people to ignore its errors.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useWorkTypes } from '@/stores/useSettings'
import type {
  JobRules, NewJobState, NewJobStateInit, StepId, ValidationError,
} from '@shared/wizard'
import {
  canContinue as canContinueStep,
  canCreate as canCreateJob,
  createEmptyNewJobState,
  jobRules,
  maxReachableStep,
  nextStep,
  prevStep,
  validateStep,
} from '@shared/wizard'
import type { WorkType } from '@shared/pricing/workTypes'
import { clearDraft, newDraftId, readDraft, writeDraft, type NewJobDraft } from './draft'
import { wizardWorkItems } from './workItems'
import { caseItemOf, newItemId } from '@shared/case'
import { wizardFieldsFromCase, newJobStateFrom, LAST_STEP, type CaseDerived } from '@shared/wizard'
import { forgetOtherPatient } from '../case/recordedFacts'

/** The per-type fields without the workflow's production method (that stays the draft's own). */
const withoutMethod = ({ productionMethod: _m, ...rest }: CaseDerived) => rest

export interface UseNewJobWizard {
  state: NewJobState
  rules: JobRules
  /** Shallow merge. The only mutator every step gets. */
  patch: (patch: Partial<NewJobState>) => void
  goToStep: (step: StepId) => void
  goNext: () => void
  goBack: () => void
  maxStep: StepId
  errors: ValidationError[]
  showErrors: boolean
  canContinue: boolean
  canCreate: boolean
  isDirty: boolean
  draftSavedAt: string | null
  /** false → localStorage refused it; the draft is NOT saved. */
  saveDraft: () => boolean
  /** The last autosave did not reach localStorage: the screen says so (2.4.2). */
  draftFailed: boolean
  discardDraft: () => void
  /** true when a draft was auto-restored on mount (shell shows the banner). */
  restored: boolean
  /** Work types that were in the draft and no longer exist in Seaded. Named in
   *  the restore banner — the user CAN act on this by re-picking the renamed
   *  type, so dropping them silently was hiding a decision from them. */
  droppedTypes: string[]
  /** 'YYYY-MM-DD' when a restored draft's deadline was replaced by the day the
   *  user just clicked in the calendar. null when nothing was overridden. */
  seededDeadline: string | null
}

/** How long to wait after the last keystroke before writing the draft. */
const DRAFT_DEBOUNCE_MS = 400

interface Sanitized {
  state: NewJobState
  /** Names that were in the draft's jobTypes and are no longer in Seaded. */
  dropped: string[]
  /** The deadline taken from `init` in preference to the draft's own. */
  seededDeadline: string | null
}

/**
 * Make a restored draft safe to render.
 *
 * A draft is JSON that has been sitting on a user's disk, possibly for weeks,
 * possibly written by an earlier build. Three things can be wrong with it, and
 * all three are fatal further down:
 *
 *  1. MISSING FIELDS. Anything absent is read straight into validation, where
 *     `state.materials.filter(…)` on undefined throws — and the wizard is
 *     rendered from App, so that crash takes the whole window. Merging over a
 *     fresh state means an unknown-shaped draft degrades to blank fields.
 *  2. DELETED WORK TYPES. A type the lab has since renamed or removed in Seaded
 *     no longer matches by name. It is dropped — but REPORTED, and the step is
 *     forced back to 1, because a draft saved on step 6 whose bridge silently
 *     vanished would otherwise be created from a review page that lost a work
 *     item without saying so.
 *  3. AN IMPOSSIBLE STEP. `currentStep` indexes WIZARD_STEPS and the step
 *     lookup table; out of range renders `undefined.title`.
 *
 * `init` wins over the draft for the deadline. The user clicked a specific slot
 * in the calendar a second ago; the draft's date is from last week. Silently
 * keeping the older answer meant clicking 12 September opened a job due on the
 * 3rd, with nothing on screen admitting it.
 */
function sanitize(
  state: NewJobState, types: readonly WorkType[], init: NewJobStateInit
): Sanitized {
  const base = createEmptyNewJobState()
  const merged: NewJobState = { ...base, ...state }

  const known = new Set(types.map(t => t.nimi))
  const asked = Array.isArray(merged.jobTypes) ? merged.jobTypes : []
  merged.jobTypes = asked.filter(t => known.has(t))
  const dropped = asked.filter(t => !known.has(t))

  merged.selectedTeeth = merged.selectedTeeth ?? {}
  merged.materialByType = (merged.materialByType && typeof merged.materialByType === 'object')
    ? merged.materialByType
    : {}
  // Absent on a draft written before 1.36. Defaulted rather than version-bumped
  // so a half-filled job in progress is not thrown away for a new optional key.
  merged.machineByType = (merged.machineByType && typeof merged.machineByType === 'object')
    ? merged.machineByType
    : {}
  // Absent on a draft written before abutment codes existed. Same treatment.
  merged.abutmentByType = (merged.abutmentByType && typeof merged.abutmentByType === 'object')
    ? merged.abutmentByType
    : {}
  merged.abutmentByTooth = (merged.abutmentByTooth && typeof merged.abutmentByTooth === 'object')
    ? merged.abutmentByTooth
    : {}
  // Absent on every draft written before implants could be marked.
  merged.implantsByType = (merged.implantsByType && typeof merged.implantsByType === 'object')
    ? merged.implantsByType
    : {}
  merged.designByType = (merged.designByType && typeof merged.designByType === 'object')
    ? merged.designByType
    : {}
  merged.pricing = { ...base.pricing, ...(merged.pricing ?? {}) }
  // A draft is never resumed mid-insert.
  merged.status = 'draft'

  // A treatment plan's job (init.case) never changes a restored draft: the
  // same job, closed and opened again, resumes as it was (the doctor may have
  // changed its deadline); another job's draft opens as it was, and "Start
  // over" gives the plan's job.
  const seeded = !!init.case

  let seededDeadline: string | null = null
  if (!seeded && init.deadline && init.deadline !== merged.deadline) {
    merged.deadline = init.deadline
    merged.time = init.time ?? merged.time
    // Applied together: NewJobStateInit only carries a `date` when the clicked
    // day is in the past, and a deadline before the received date is a blocking
    // step-4 error the user never typed.
    if (init.date) merged.date = init.date
    seededDeadline = init.deadline
  }

  // The patient card's "New job on 21", continuing a draft of the same patient:
  // the tooth to select. Any other draft opens as it was: before 2.4.2 a draft
  // with no patient name yet took the new patient, so two cases became one.
  if (!seeded && init.patient && merged.patient?.patientId && merged.patient.patientId === init.patient.patientId) {
    merged.patient = init.patient
    if (init.teeth?.length) merged.selectTeeth = [...init.teeth]
  }

  // A draft saved before 2.3.2 carries its work in the per-type fields only:
  // read into a case (shared/case/legacy), so step 2 shows what it said, and
  // its step number (one of six) starts again at 1.
  const oldDraft = !merged.case || !Array.isArray(merged.case.items)
  if (oldDraft) {
    const legacy = wizardWorkItems({ ...merged, case: undefined }, types)
    const kase = { items: legacy.map(i => caseItemOf({ ...i, id: newItemId() }, types)), missing: [] }
    Object.assign(merged, { case: kase, ...withoutMethod(wizardFieldsFromCase(kase)) })
  } else {
    merged.case = { items: merged.case!.items, missing: Array.isArray(merged.case!.missing) ? merged.case!.missing : [] }
  }

  const step = oldDraft ? 1 : Number(merged.currentStep)
  const inRange = (Number.isInteger(step) && step >= 1 && step <= LAST_STEP ? step : 1) as StepId
  // Anything dropped sends the user back to step 1 to re-confirm the type list
  // rather than reviewing a job that quietly changed under them.
  merged.currentStep = dropped.length > 0
    ? 1
    : Math.min(inRange, maxReachableStep(merged, types)) as StepId

  return { state: merged, dropped, seededDeadline }
}

/**
 * A draft with nothing in it: no patient, no work. A treatment plan's job
 * (init.case) takes its place; any other draft is the user's work and opens
 * as it was, with "Start over" giving the plan's job.
 */
export function isBlankDraft(s: Partial<NewJobState>): boolean {
  return !s.patient?.name?.trim() && !(s.case?.items?.length) && !(s.jobTypes?.length)
}

/** Navigation and status are not user data — moving between steps is not an
 *  unsaved change, and the close dialog must not claim it is. */
const dataOf = (s: NewJobState): string => {
  const { currentStep: _step, status: _status, selectTeeth: _select, historySeed: seed, ...data } = s
  // The teeth the patient's history marked missing are not typed in either: opening the case step is not a change.
  if (seed?.missing.length && data.case) {
    const marked = new Set(seed.missing)
    data.case = { ...data.case, missing: data.case.missing.filter(t => !marked.has(t)) }
  }
  return JSON.stringify(data)
}

/**
 * What the wizard opens with: the draft chosen to continue (made safe, see
 * sanitize), with its id, or a new state from the seed with a new draft id of
 * its own (2.4.2: one draft per case). A treatment plan's job (init.case) is
 * handed only its own draft (draftOfSeed), which resumes as it was; a blank
 * draft gives way to the plan's job, and any other draft still opens as it
 * was, with "Start over" giving the plan's job.
 */
export function openingState(found: NewJobDraft | null, types: readonly WorkType[], init: NewJobStateInit) {
  const draft = found && init.case && found.state.seedKey !== init.seedKey && isBlankDraft(found.state) ? null : found
  if (draft) {
    const clean = sanitize(draft.state, types, init)
    return {
      id: draft.id,
      state: clean.state,
      restored: true,
      savedAt: draft.savedAt || null,
      dropped: clean.dropped,
      seededDeadline: clean.seededDeadline,
    }
  }
  return {
    id: newDraftId(),
    state: newJobStateFrom(init),
    restored: false,
    savedAt: null as string | null,
    dropped: [] as string[],
    seededDeadline: null as string | null,
  }
}

export function useNewJobWizard(
  init: NewJobStateInit,
  /** The draft chosen to continue (Add Job's list, or a plan job's own), or null for a new case with a draft of its own. */
  draftId: string | null = null,
): UseNewJobWizard {
  const { types } = useWorkTypes()

  // `init` is captured once: the wizard is mounted fresh per open, and a
  // changing initial date must not overwrite what the user has already typed.
  const [boot] = useState(() => openingState(draftId ? readDraft(draftId) : null, types, init))

  const [state, setState] = useState<NewJobState>(boot.state)
  const [restored, setRestored] = useState(boot.restored)
  const [draftSavedAt, setDraftSavedAt] = useState<string | null>(boot.savedAt)
  const [showErrors, setShowErrors] = useState(false)
  const [draftFailed, setDraftFailed] = useState(false)
  /** This case's own draft: written, and deleted, only here. */
  const id = boot.id
  const pristine = useRef(dataOf(boot.state))

  const rules = useMemo(() => jobRules(state.jobTypes, types), [state.jobTypes, types])
  const errors = useMemo(
    () => validateStep(state.currentStep, state, types), [state, types]
  )
  const maxStep = useMemo(() => maxReachableStep(state, types), [state, types])
  const isDirty = useMemo(() => dataOf(state) !== pristine.current, [state])

  // A plain shallow merge. The arch auto-fill that used to live here wrote
  // selectedTeeth entries for arch-mode types, and nothing read them:
  // wizardWorkItems() derives an arch type's teeth from `selectedArch` itself.
  const patch = useCallback((next: Partial<NewJobState>) => {
    // A change of patient takes what the previous patient's history put on the case back out (caseHistory).
    setState(prev => forgetOtherPatient(prev, { ...prev, ...next }))
  }, [])

  const goToStep = useCallback((step: StepId) => {
    setState(prev => {
      // Forward jumps past an unanswered required question are refused here as
      // well as disabled in the tracker — a keyboard user can reach anything.
      if (step > maxReachableStep(prev, types)) return prev
      return { ...prev, currentStep: step }
    })
    setShowErrors(false)
  }, [types])

  const goNext = useCallback(() => {
    if (!canContinueStep(state.currentStep, state, types)) {
      setShowErrors(true)
      return
    }
    setState(prev => ({ ...prev, currentStep: nextStep(prev.currentStep, jobRules(prev.jobTypes, types)) }))
    setShowErrors(false)
  }, [state, types])

  const goBack = useCallback(() => {
    setState(prev => ({ ...prev, currentStep: prevStep(prev.currentStep, jobRules(prev.jobTypes, types)) }))
    setShowErrors(false)
  }, [types])

  const saveDraft = useCallback((): boolean => {
    const ok = writeDraft(id, state)
    if (ok) setDraftSavedAt(new Date().toISOString())
    setDraftFailed(!ok)
    return ok
  }, [id, state])

  const discardDraft = useCallback(() => {
    clearDraft(id)
    const fresh = newJobStateFrom(init)
    pristine.current = dataOf(fresh)
    setState(fresh)
    setDraftSavedAt(null)
    setRestored(false)
    setShowErrors(false)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- init is captured once, see boot
  }, [])

  // Autosave. Debounced because every keystroke in a text field is a state
  // change, and JSON.stringify on each one is measurable on a slow machine.
  useEffect(() => {
    if (!isDirty || state.status !== 'draft') return
    const t = setTimeout(() => {
      // Said only when it is true: a failed write used to show "Saved" anyway.
      const ok = writeDraft(id, state)
      if (ok) setDraftSavedAt(new Date().toISOString())
      setDraftFailed(!ok)
    }, DRAFT_DEBOUNCE_MS)
    return () => clearTimeout(t)
  }, [id, state, isDirty])

  return {
    state,
    rules,
    patch,
    goToStep,
    goNext,
    goBack,
    maxStep,
    errors,
    showErrors,
    canContinue: canContinueStep(state.currentStep, state, types),
    canCreate: canCreateJob(state, types),
    isDirty,
    draftSavedAt,
    saveDraft,
    draftFailed,
    discardDraft,
    restored,
    droppedTypes: boot.dropped,
    seededDeadline: boot.seededDeadline,
  }
}
