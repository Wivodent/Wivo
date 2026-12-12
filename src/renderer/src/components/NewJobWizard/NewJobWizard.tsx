/**
 * "Lisa uus töö" — the guided six-step alternative to the full Edit page.
 *
 * This file is the only thing App.tsx imports, and it is the only place in the
 * wizard that talks to the database. Everything above it is pure state and
 * pure rules; everything below it is presentation. The wizard owns its own
 * insert rather than handing a JobInput back up to App because App's existing
 * save path is shared with the Edit panel, and a second caller with different
 * post-save behaviour ("close" vs "open the job we just made") is how that
 * handler grows a mode flag.
 *
 * The hand-off is deliberate: create → show the id → onCreated(job) → App
 * closes the wizard and opens JobDetailPanel on the real row. The Edit page
 * initialises to its READ view for a non-null job, so the user lands on the
 * finished job rather than back in another form.
 */
import { flowForCreate, doersForCreate } from './case/useCaseFlow'
import { useStepPlan } from '@/lib/stepDues'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence } from 'framer-motion'
import { quoteJob } from '@shared/pricing/quote'
import { todayISO, type NewJobStateInit, type WizardPatient } from '@shared/wizard'
import type { Job, StageKey } from '@/types/job'
import type { CaseState } from '@shared/case'
import { useSettings, useWorkTypes } from '@/stores/useSettings'
import { useWizardPriceBook } from './case/useWizardPriceBook'
import { usePipeline } from '@/context/PipelineContext'
import { useCreateWorkflowJob } from '@/hooks/useJobs'
import { useWorkflowTemplates } from '@/hooks/useWorkflowTemplates'
import { switchesToSend } from './state/workflowFields'
import { useNewJobWizard } from './state/useNewJobWizard'
import { wizardQuoteInput } from './state/workItems'
import { toJobInput } from './state/toJobInput'
import { WizardShell } from './WizardShell'
import { WizardSuccess } from './WizardSuccess'
import { describeError } from '../Patients/errors'
import { PartnerShareContext } from './production/PartnerShare'
import { WizardLinksContext } from './ui/ChangeTypeLink'
import { shareJob, shareSpecProblem, type ShareSpec } from '@/hooks/usePartners'
import { t } from '@/lib/i18n'
import { useHoldRestart } from '../../lib/restartGuard'
import { clearDraft, draftOfSeed, listDrafts } from './state/draft'
import { DraftPicker } from './DraftPicker'

export interface NewJobWizardProps {
  /** App renders <AnimatePresence>{open && <NewJobWizard …/>}</AnimatePresence>. */
  open: boolean
  /** 'YYYY-MM-DDTHH:mm' local datetime from CalendarView. Undefined from the
   *  TopBar button. */
  initialDate?: string
  /** Close request that already passed the unsaved-changes dialog. */
  onClose: () => void
  /** Fired after a successful insert, with the full Job (id included). */
  onCreated: (job: Job) => void
  /**
   * Open a work type's card in Settings → Prices ("Not a bridge? Change
   * type"). The job is kept as a draft first, and comes back on the next open.
   */
  onOpenWorkType?: (nimi: string) => void
  /**
   * Open one of the patient's jobs from the case step's history (a tooth's
   * menu). The job is kept as a draft first and comes back on the next open
   * ("Continue: …"), as with onOpenWorkType.
   */
  onOpenJob?: (jobId: string) => void
  /** The patient card's "New job" / "New job on 21": the patient, linked, and the teeth to select. */
  initialPatient?: WizardPatient
  initialTeeth?: number[]
  /**
   * A treatment plan's job at the scan visit (docs/PLAN-TREATMENT-PLAN.md
   * 8.4): the case it starts with (Add Job's CaseState from the plan's
   * items), the description (the doctor's notes for the lab), the case items
   * whose shade must be chosen here, and the group's key. The drafts list is
   * skipped: the draft of the same key resumes, otherwise a new draft starts
   * (2.4.2: one draft per case; another job's draft is never opened instead).
   */
  initialCase?: CaseState
  initialDescription?: string
  requireShade?: string[]
  seedKey?: string
  /**
   * The partner the work goes to (case type lab work), pre-filled in "Assign
   * stages to a partner" when the job on screen is the seeded one. The
   * stages and the partner's price are entered there, as always.
   */
  initialShare?: ShareSpec
  /**
   * Run right after the insert (and the share), before the success screen,
   * with the seed key of the job that was made (undefined: not a seeded
   * job). Returns a warning for the success screen, or null.
   */
  afterCreate?: (job: Job, seedKey: string | undefined) => Promise<string | null>
}

/**
 * Add Job opens on the drafts kept on this computer, when there are any
 * (2.4.2): continue one, or start a new job with a draft of its own. One draft
 * per case, never two cases in one.
 *
 * A treatment plan's job (seedKey) skips the list: the draft of the same plan
 * job resumes when there is one, otherwise a new draft starts; another case's
 * draft is never opened in its place.
 */
export function NewJobWizard(props: NewJobWizardProps): JSX.Element | null {
  const [drafts, setDrafts] = useState(() => listDrafts())
  const [choice, setChoice] = useState<{ id: string | null } | null>(() =>
    props.seedKey ? { id: draftOfSeed(props.seedKey)?.id ?? null }
      : drafts.length > 0 ? null : { id: null })
  if (!props.open) return null
  if (!choice) {
    return (
      <DraftPicker drafts={drafts} patientId={props.initialPatient?.patientId ?? null}
        onContinue={id => setChoice({ id })} onNew={() => setChoice({ id: null })} onClose={props.onClose}
        onDelete={id => {
          clearDraft(id)
          const left = listDrafts()
          setDrafts(left)
          if (left.length === 0) setChoice({ id: null })
        }} />
    )
  }
  return <NewJobWizardBody {...props} draftId={choice.id} />
}

function NewJobWizardBody({
  open, initialDate, onClose, onCreated, onOpenWorkType, onOpenJob, initialPatient, initialTeeth,
  initialCase, initialDescription, requireShade, seedKey, initialShare, afterCreate, draftId,
}: NewJobWizardProps & { draftId: string | null }): JSX.Element | null {
  const { settings } = useSettings()
  const { types } = useWorkTypes()
  const { stages } = usePipeline()
  // What each step's proposed due date is worked out from (sql/190).
  const stepPlan = useStepPlan()
  const createJob = useCreateWorkflowJob()
  const { data: templates = [] } = useWorkflowTemplates()

  // The calendar hands over a moment in time, and what the user picked on the
  // calendar is a DEADLINE, not the day the case arrived — kuupaev stays today.
  //
  // Except when the clicked day is in the PAST. Every cell in the month grid
  // calls onNewJobOnDate, past ones included, and validateStep(4) refuses a
  // deadline earlier than the received date. Seeding kuupaev from the clicked
  // day in that case is the only reading that makes sense — a job being entered
  // against last Tuesday arrived on or before last Tuesday — and it stops the
  // wizard opening blocked on step 4 by a value the user never typed.
  const init = useMemo<NewJobStateInit>(() => {
    const [deadline, time] = (initialDate ?? '').split('T')
    const backdated = Boolean(deadline) && deadline < todayISO()
    return {
      deadline: deadline || undefined,
      time: time ? time.slice(0, 5) : undefined,
      date: backdated ? deadline : undefined,
      machine: settings.defaultMachine || null,
      ...(initialPatient ? { patient: initialPatient, teeth: initialTeeth } : {}),
      ...(initialCase ? { case: initialCase, description: initialDescription, requireShade, seedKey } : {}),
    }
    // Only the values the wizard is SEEDED with. Re-running this on a settings
    // change would reset a machine the user had already picked by hand.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialDate, initialPatient, initialTeeth, initialCase, initialDescription, requireShade, seedKey])

  const wizard = useNewJobWizard(init, draftId)
  /** A close whose draft could not be saved was refused once, with a word; the next one closes. */
  const closeWarned = useRef(false)
  // An update restart waits for typed-in work (lib/restartGuard).
  useHoldRestart(wizard.isDirty)

  const [created, setCreated] = useState<Job | null>(null)
  const [createError, setCreateError] = useState<string | null>(null)
  // The plan's partner, only on the plan's own job (never on another draft that opened instead).
  const seededHere = !!seedKey && wizard.state.seedKey === seedKey
  const [share, setShare] = useState<ShareSpec | null>(() => (initialShare && seededHere ? initialShare : null))
  useEffect(() => {
    // "Start over" on another job's draft gives the plan's job: its partner comes with it.
    if (initialShare && seededHere) setShare(s => s ?? initialShare)
  }, [seededHere, initialShare])
  const [shareWarning, setShareWarning] = useState<string | null>(null)
  const shareContext = useMemo(() => ({ spec: share, setSpec: setShare }), [share])
  const links = useMemo(() => ({
    openWorkType: onOpenWorkType && ((nimi: string) => { wizard.saveDraft(); onOpenWorkType(nimi) }),
    // Only once the draft is kept: a job is never left behind for another one.
    openJob: onOpenJob && ((jobId: string) => { if (wizard.saveDraft()) onOpenJob(jobId) }),
  }), [onOpenWorkType, onOpenJob, wizard])

  // ONE quote, built by the same function step 3 uses, from the same book (the
  // client's price list). Two builders would eventually disagree, and the
  // number the user approved would not be the number written to the row.
  const book = useWizardPriceBook(wizard.state)
  const quote = useMemo(
    () => quoteJob(wizardQuoteInput(wizard.state, types), book),
    [wizard.state, types, book]
  )

  // A SYNCHRONOUS latch. `disabled={createJob.isPending}` on the button is not
  // one: mutateAsync awaits the mutation cache before it dispatches 'pending',
  // so the disable lands a microtask later and a held Enter or a double click
  // gets two inserts through. The table has no unique constraint to catch the
  // duplicate afterwards.
  const inFlight = useRef(false)

  const handleCreate = useCallback(async () => {
    if (inFlight.current) return
    if (!wizard.canCreate) {
      // Pressing a blocked primary is the user asking what is missing. goNext()
      // is what flips showErrors on; at step 6 it cannot move anywhere, so this
      // only reveals the errors.
      wizard.goNext()
      return
    }
    if (share && shareSpecProblem(share)) {
      setCreateError(t('partners.shareIncomplete'))
      return
    }
    inFlight.current = true
    // Which job this is (a plan's group, or none), as it was when Create was pressed.
    const madeSeed = wizard.state.seedKey
    setCreateError(null)
    wizard.patch({ status: 'creating' })
    try {
      // The switches as they stand on screen, for the template in use (the
      // default one when none was chosen). A clinic with no templates sends none.
      const template = templates.find(x => x.id === wizard.state.templateId) ?? templates.find(x => x.isDefault) ?? null
      const job = await createJob.mutateAsync({
        // With a case, the technician and designer come from its flow (no pickers on step 3).
        input: { ...toJobInput(wizard.state, {
          defaultStatus: (stages[0]?.key ?? 'disain') as StageKey,
          quote,
          types,
        }), ...doersForCreate(wizard.state, stages) },
        switches: template ? switchesToSend(template.stages, wizard.state.switches) : {},
        // The case flow (sql/159): each item's steps as nodes. A database without it: the template and stageEdits.
        // Each step with its due date (sql/190), proposed from the job's or set by hand.
        flow: flowForCreate(wizard.state, stages.map(s => s.key), stepPlan),
        stageEdits: { people: wizard.state.stagePeople, skipped: wizard.state.stageSkipped },
        onStageEditsFailed: e => setShareWarning(t('workflow.couldNotApplyStages', { e: describeError(e) })),
      })
      wizard.patch({ status: 'created' })
      // The draft has served its purpose. Leaving it behind means the next
      // "Lisa uus töö" reopens the job that was just created.
      wizard.discardDraft()
      if (share) {
        // The job exists whatever happens next; a failed share is a warning on
        // the success screen, not a reason to pretend nothing was created.
        try {
          await shareJob(job.id, share)
        } catch (e) {
          setShareWarning(t('partners.jobCreatedShareFailed', { e: describeError(e) }))
        }
      }
      if (afterCreate) {
        try {
          const warning = await afterCreate(job, madeSeed)
          if (warning) setShareWarning(w => (w ? `${w} ${warning}` : warning))
        } catch (e) {
          setShareWarning(w => [w, describeError(e)].filter(Boolean).join(' '))
        }
      }
      setCreated(job)
    } catch (e) {
      wizard.patch({ status: 'draft' })
      // describeError, not e.message: the most likely failure here by far is an
      // un-run migration, and PostgREST's raw "Could not find the 'x' column of
      // 'jobs' in the schema cache" tells the owner nothing they can act on.
      setCreateError(t('wizard.couldnTCreateTheJob', { e: describeError(e) }))
    } finally {
      inFlight.current = false
    }
  }, [wizard, createJob, stages, quote, types, share, templates, afterCreate])

  const requestClose = useCallback(() => {
    // Refused while the insert is in flight. Closing here unmounts this
    // component (App renders it conditionally) while the insert continues: the
    // row lands, `setCreated` fires on nothing, `onCreated` never runs, and the
    // user is left believing they cancelled a job that in fact exists. Worse,
    // "Salvesta mustand ja sulge" would leave a draft that recreates it.
    if (createJob.isPending) return
    // Close (the button, Escape, a click beside the sheet) keeps what was
    // typed: the draft is saved and comes back on the next open, where its
    // banner offers "Start over". Nothing is asked.
    // A draft that could not be saved is said, and the first close stops there
    // (2.4.2): closing would lose what was typed without a word.
    if (wizard.isDirty && !wizard.saveDraft() && !closeWarned.current) {
      closeWarned.current = true
      return
    }
    onClose()
  }, [createJob.isPending, wizard, onClose])

  // After every hook, so the hook order never depends on `open`.
  if (!open) return null

  if (created) {
    return (
      <WizardSuccess
        jobId={created.id}
        jobCode={created.job_code}
        warning={shareWarning}
        onDone={() => onCreated(created)}
      />
    )
  }

  return (
    <PartnerShareContext.Provider value={shareContext}>
    <WizardLinksContext.Provider value={links}>
      <WizardShell
        wizard={wizard}
        onRequestClose={requestClose}
        onCreate={handleCreate}
        saving={createJob.isPending}
        createError={createError}
      />

    </WizardLinksContext.Provider>
    </PartnerShareContext.Provider>
  )
}
