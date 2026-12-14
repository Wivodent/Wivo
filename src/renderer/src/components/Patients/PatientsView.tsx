import { useState, useMemo, useCallback, useEffect, useRef } from 'react'
import { ShieldAlert } from 'lucide-react'
import type { Job } from '../../types/job'
import { EMPTY_PATIENT } from '../../types/patient'
import { usePatients, useCreatePatient } from '../../hooks/usePatients'
import { linkGroups } from './linkJobs'
import { OldJobsReview } from './OldJobsReview'
import { describeError } from './errors'
import { PatientProfile } from './PatientProfile'
import { PatientSearchPage } from './PatientSearchPage'
import { t } from '@/lib/i18n'
import { confirmDialog } from '../../lib/confirm'

interface PatientsViewProps {
  jobs: Job[]
  onJobClick: (job: Job) => void
  onRevisionClick?: (job: Job, revisionId: string) => void
  onJobNoteClick?: (job: Job, noteId: string) => void
  /** Add Job for this patient, with these teeth selected (the patient card). */
  onNewJob?: (patient: { id: string; nimi: string }, teeth: number[]) => void
  // Set when another view asked to open a specific patient (a visit, a job).
  // Cleared through onFocusHandled so returning to Patsiendid later does not
  // force the same patient open again.
  focusPatientId?: string | null
  /** With focusPatientId: this treatment plan opens on their page (a job's "Paid through plan v2"). */
  focusPlanId?: string | null
  onFocusHandled?: () => void
  search: string
  onSearchChange: (v: string) => void
  /** Increments when the top bar's New patient is pressed (the 2026 look, 06); the value carries no meaning. */
  newPatientSignal?: number
}

/**
 * Two mutually exclusive screens, never both at once:
 *   no selection → the search page (full width, filters, results table)
 *   a selection  → that patient's workspace (full width, "Kõik patsiendid" back)
 *
 * The old side-by-side list cost ~300px of every profile for a list the user had
 * already finished using — they picked a patient, so the page belongs to them.
 */
export function PatientsView({
  jobs, onJobClick, onRevisionClick, onJobNoteClick, onNewJob, search, onSearchChange,
  focusPatientId, focusPlanId, onFocusHandled, newPatientSignal = 0
}: PatientsViewProps) {
  const { data: patients = [], isLoading, isError, error } = usePatients()
  const createPatient = useCreatePatient()

  const [selectedId, setSelectedId] = useState<string | null>(null)
  /** A plan to open on the selected patient's page, once (each ask is new: n). */
  const [openPlan, setOpenPlan] = useState<{ patientId: string; planId: string; n: number } | null>(null)
  // Old jobs linked to no patient: reviewed, never linked by name on their own (Kevin, 2026-12-01).
  const [reviewing, setReviewing] = useState(false)
  const [actionError, setActionError] = useState<string | null>(null)
  // Reported up from PatientProfile so leaving mid-edit can warn rather than
  // silently throwing away a half-written ravikaart entry.
  const [profileDirty, setProfileDirty] = useState(false)

  // Every write goes through here so a rejected mutation is shown, never swallowed
  async function run(fn: () => Promise<void>) {
    setActionError(null)
    try {
      await fn()
    } catch (err) {
      setActionError(describeError(err))
    }
  }

  const selected = patients.find(p => p.id === selectedId) ?? null

  const unlinkedCount = useMemo(
    () => jobs.filter(j => !j.patient_id && j.patsient?.trim()).length,
    [jobs]
  )

  const handleNew = () => run(async () => {
    const created = await createPatient.mutateAsync({ ...EMPTY_PATIENT, nimi: t('patients.newPatient') })
    setSelectedId(created.id)
  })

  // New patient, from the top bar. It was a button on the search page; it does the same: a patient
  // named "New patient", opened. Leaving a card with unsaved changes asks first, as Back does.
  const seenSignal = useRef(newPatientSignal)
  useEffect(() => {
    if (newPatientSignal === seenSignal.current) return
    seenSignal.current = newPatientSignal
    if (createPatient.isPending) return
    void (async () => {
      if (profileDirty && !(await confirmDialog({ message: t('patients.unsavedChangesWillBeLostContinue'), danger: true }))) return
      setProfileDirty(false)
      await handleNew()
    })()
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [newPatientSignal])

  const groups = useMemo(() => linkGroups(jobs, patients), [jobs, patients])
  const openToLink = (id: string) => { setReviewing(false); setSelectedId(id) }
  // A patient of that name, made by a person; their old jobs are then ticked on the new card.
  const makeForName = (nimi: string) => run(async () => {
    const created = await createPatient.mutateAsync({ ...EMPTY_PATIENT, nimi })
    openToLink(created.id)
  })

  useEffect(() => {
    if (!focusPatientId) return
    setSelectedId(focusPatientId)
    setOpenPlan(focusPlanId ? { patientId: focusPatientId, planId: focusPlanId, n: Date.now() } : null)
    setProfileDirty(false)
    onFocusHandled?.()
  }, [focusPatientId, focusPlanId, onFocusHandled])

  const goBack = useCallback(async () => {
    if (profileDirty && !(await confirmDialog({ message: t('patients.unsavedChangesWillBeLostContinue'), danger: true }))) return
    setProfileDirty(false)
    setSelectedId(null)
  }, [profileDirty])

  if (isError) {
    return (
      <div className="flex-1 flex items-center justify-center p-8">
        <div className="card p-6 max-w-lg text-center space-y-2">
          <ShieldAlert className="mx-auto text-orange-500" size={28} />
          <p className="font-semibold text-ink">{t('patients.patientsTableNotFound')}</p>
          <p className="text-sm text-ink-muted">{t('app.notAvailableYet')}</p>
          <p className="text-xs text-ink-faint">{(error as Error)?.message}</p>
        </div>
      </div>
    )
  }

  if (!selected) {
    return (
      <>
      <PatientSearchPage
        patients={patients}
        jobs={jobs}
        loading={isLoading}
        search={search}
        onSearchChange={onSearchChange}
        onSelect={setSelectedId}
        creating={createPatient.isPending}
        unlinkedCount={unlinkedCount}
        onBackfill={() => setReviewing(true)}
        backfilling={false}
        backfillMsg={null}
        actionError={actionError}
        onDismissError={() => setActionError(null)}
      />
      {reviewing && <OldJobsReview groups={groups} onOpen={openToLink} onMake={makeForName} making={createPatient.isPending} onClose={() => setReviewing(false)} />}
      </>
    )
  }

  return (
    <PatientProfile
      // Remount on patient switch so edit mode and form state never leak from
      // one patient's card onto another's.
      key={selected.id}
      patient={selected}
      jobs={jobs}
      onJobClick={onJobClick}
      onRevisionClick={onRevisionClick}
      onNewJob={onNewJob ? (teeth: number[]) => onNewJob(selected, teeth) : undefined}
      onJobNoteClick={onJobNoteClick}
      onBack={goBack}
      onDeleted={() => { setProfileDirty(false); setSelectedId(null) }}
      onError={err => setActionError(describeError(err))}
      onDirtyChange={setProfileDirty}
      actionError={actionError}
      onDismissError={() => setActionError(null)}
      openPlan={openPlan?.patientId === selected.id ? openPlan : null}
      onPlanOpened={() => setOpenPlan(null)}
    />
  )
}
