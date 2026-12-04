import { fetchJobRow } from '../../hooks/useJobs'
import { useState, useCallback, useMemo, useEffect } from 'react'
import { ArrowLeft, ShieldAlert } from 'lucide-react'
import { AnimatePresence } from 'framer-motion'
import type { Job } from '../../types/job'
import { EMPTY_HEALTH, type HealthField, type HealthNotes, type Patient, type PatientInput } from '../../types/patient'
import { useUpdatePatient, useDeletePatient } from '../../hooks/usePatients'
import { usePatientHealth, useSavePatientHealth, useMarkHealthChecked } from '../../hooks/usePatientHealth'
import { usePatientConsents, useRecordConsent } from '../../hooks/usePatientConsents'
import { usePatientFiles, useDeletePatientFile } from '../../hooks/usePatientFiles'
import { useToothHistory, useAddToothEntry } from '../../hooks/useToothHistory'
import { healthAccess, healthChanged, healthNotesOf } from '../../lib/patientHealth'
import { useClinicProfiles } from '../../hooks/useClinicProfiles'
import { jobsForPatient, buildOrderRefs, patientStats } from './derive'
import { usePayments, useInvoices } from '../../hooks/useInvoices'
import { usePermissions } from '../../hooks/usePermissions'
import { PatientHeaderCard } from './PatientHeaderCard'
import { PatientExport } from './PatientExport'
import { LinkOldJobs } from './LinkOldJobs'
import { PatientStatStrip } from './PatientStatStrip'
import { RavikaartPanel, type HealthView } from './RavikaartPanel'
import { PersonalPanel } from './PersonalPanel'
import { ConsentPanel } from './ConsentPanel'
import { PatientMouthTab } from './PatientMouthTab'
import { PatientTabs, type PatientTab } from './PatientTabs'
import { PatientFilesPanel, usePatientFileOpener } from './PatientFilesPanel'
import { InvoicesPanel } from './InvoicesPanel'
import { NotesPanel } from './NotesPanel'
import { LastModifiedPanel } from './LastModifiedPanel'
import { VisitsPanel } from './VisitsPanel'
import { VisitForm } from '../CalendarView/VisitForm'
import { useVisits, useVisitTeethSupported } from '../../hooks/useVisits'
import { TreatmentPlansPanel } from '../TreatmentPlan/TreatmentPlansPanel'
import { PlanBuilder } from '../TreatmentPlan/PlanBuilder'
import { useShownPlan } from '../TreatmentPlan/shownPlan'
import { usePlanAccess } from '../TreatmentPlan/planAccess'
import type { Visit } from '../../types/visit'
import { t } from '@/lib/i18n'
import { useHoldRestart } from '../../lib/restartGuard'

interface PatientProfileProps {
  patient: Patient
  jobs: Job[]
  onJobClick: (job: Job) => void
  onRevisionClick?: (job: Job, revisionId: string) => void
  onJobNoteClick?: (job: Job, noteId: string) => void
  onDeleted: () => void
  onError: (err: unknown) => void
  // Reported upward so switching patients mid-edit can warn instead of silently
  // discarding a half-written ravikaart entry.
  onDirtyChange?: (dirty: boolean) => void
  /** Add Job for this patient, with these teeth selected; absent without jobs.write. */
  onNewJob?: (teeth: number[]) => void
  onBack: () => void
  actionError?: string | null
  onDismissError?: () => void
  /** Open this plan's builder (a job's "Paid by the patient through plan v2"); onPlanOpened once it is. */
  openPlan?: { planId: string; n: number } | null
  onPlanOpened?: () => void
}

// Fields the profile form owns. `markused` is deliberately absent: NotesPanel
// writes it through its own mutation, and it is an array — including it in the
// dirty diff would compare references and leave the form permanently dirty.
// The health notes are not here either: they are patient_health's (sql/179),
// saved apart and only with patients.health. Sex, language and the preferred
// doctor (sql/181) are undefined on a database without them, and an undefined
// field is never sent (JSON leaves it out), so that database is never asked
// for a column it does not have.
const FORM_FIELDS = [
  'nimi', 'synniaeg', 'telefon', 'email', 'arst', 'kliinik', 'markmed',
  'turundusnousolek', 'nousoleku_aeg', 'sex', 'language', 'preferred_doctor_id'
] as const

type FormField = (typeof FORM_FIELDS)[number]

function formFromPatient(p: Patient): PatientInput {
  return {
    nimi: p.nimi,
    synniaeg: p.synniaeg,
    telefon: p.telefon,
    email: p.email,
    arst: p.arst,
    kliinik: p.kliinik,
    // Defaulted for rows written before sql/053 — absent means nobody asked,
    // which is exactly what 'kysimata' says.
    turundusnousolek: p.turundusnousolek ?? 'kysimata',
    nousoleku_aeg: p.nousoleku_aeg ?? null,
    // sql/181: copied as they are (undefined where the database has no such column).
    sex: p.sex,
    language: p.language,
    preferred_doctor_id: p.preferred_doctor_id,
    markmed: p.markmed,
    markused: p.markused ?? []
  }
}

/**
 * The patient page: header + stat strip + panel grid.
 *
 * View-first — nothing is editable until "Muuda". The form is seeded only when
 * edit mode opens, never on every patient update: the realtime channel echoes
 * our own writes back (usePatients subscribes to postgres_changes), and
 * re-seeding on that echo would wipe whatever the user was typing.
 */
export function PatientProfile({
  patient, jobs, onJobClick, onRevisionClick, onJobNoteClick, onDeleted, onError, onDirtyChange, onNewJob, onBack,
  actionError, onDismissError, openPlan, onPlanOpened
}: PatientProfileProps) {
  // Two tabs (the boards PatientMouth and PatientInfo, Kevin 2026-12-01): the
  // mouth and its history first, then the details and visits.
  const [tab, setTab] = useState<PatientTab>('mouth')
  const updatePatient = useUpdatePatient()
  const deletePatient = useDeletePatient()
  const saveHealth = useSavePatientHealth()
  const markChecked = useMarkHealthChecked()

  const [editing, setEditing] = useState(false)
  const [form, setForm] = useState<PatientInput>(() => formFromPatient(patient))
  const [deleteConfirm, setDeleteConfirm] = useState(false)
  const [armedAt, setArmedAt] = useState<number | null>(null)
  // Visits are edited through the same side panel the calendar uses — one form,
  // one place the validation lives.
  const [visitForm, setVisitForm] = useState<{ visit: Visit | null; teeth?: number[] } | null>(null)
  // The treatment plan builder (docs/PLAN-TREATMENT-PLAN.md 8.1): a saved plan, or a new one (null).
  // "Plan on 21" (a tooth's card): a new plan with those teeth picked.
  const [builder, setBuilder] = useState<{ planId: string | null; teeth?: number[] } | null>(null)
  useEffect(() => {
    if (!openPlan) return
    setBuilder({ planId: openPlan.planId })
    onPlanOpened?.()
  }, [openPlan?.n]) // eslint-disable-line react-hooks/exhaustive-deps -- each ask once
  const plans = usePlanAccess()
  // "Show plan" on Mouth & history: the accepted (else latest) plan, only with treatment plans on.
  const shownPlan = useShownPlan(patient.id, plans.on)

  // Disarm the delete confirm after a few seconds. Without this the trash button
  // stays armed for as long as the profile is mounted, so a click now and an
  // unrelated click minutes later destroys the record — and there is no undo:
  // deleting a patient also nulls patient_id on every one of their jobs.
  useEffect(() => {
    if (!deleteConfirm) return
    const timer = setTimeout(() => setDeleteConfirm(false), 5000)
    return () => clearTimeout(timer)
  }, [deleteConfirm])

  const patientJobs = useMemo(() => jobsForPatient(jobs, patient), [jobs, patient])
  const orderRefs = useMemo(() => buildOrderRefs(patient, patientJobs), [patient, patientJobs])
  const { data: payments = [] } = usePayments()
  // Invoices and payments: payments.read only (sql/102).
  const perms = usePermissions()
  const money = perms.can('payments.read')
  // The patient's visits: visits.read to see them, visits.write to book or change one.
  const canVisits = perms.can('visits.read')
  const canBook = perms.can('visits.write')
  // sql/182: visits name teeth: a tooth's card lists them, and "+ Visit on 21".
  const teethOn = useVisitTeethSupported()
  const { data: allVisits = [] } = useVisits()
  const { data: invoices = [] } = useInvoices()

  // The health notes (sql/179): the database gives them only to patients.health.
  const healthQ = usePatientHealth(patient.id)
  const legacy = healthQ.data?.legacy ?? false
  const healthExtras = healthQ.data?.extras ?? false
  const access = healthAccess(perms.can, legacy)
  const healthRow = access.see ? healthQ.data?.health ?? null : null
  const healthNotes = useMemo(() => healthNotesOf(healthRow), [healthRow])
  const [healthForm, setHealthForm] = useState<HealthNotes>(EMPTY_HEALTH)
  // Typed only when the notes had loaded as editing began: a form seeded empty
  // must never be saved over notes that arrived later.
  const [healthSeeded, setHealthSeeded] = useState(false)
  const editHealth = access.edit && healthSeeded
  const { data: profiles = [] } = useClinicProfiles()
  // The consents (sql/180): read with patients.read, recorded with patients.write.
  const consentsQ = usePatientConsents(patient.id)
  const recordConsent = useRecordConsent()
  // The patient's own files (sql/183): patients.read to see, patients.write to add and delete.
  const canWritePatient = perms.can('patients.write')
  const filesQ = usePatientFiles(patient.id)
  const deleteFile = useDeletePatientFile()
  const fileOpener = usePatientFileOpener(message => onError(new Error(message)))
  // A tooth's history (sql/184): patients.read to see, patients.write to add a note or a correction.
  const historyQ = useToothHistory(patient.id)
  const addToothEntry = useAddToothEntry()
  const health: HealthView = {
    see: access.see, edit: editing ? editHealth : access.edit, check: access.check, recordsCheck: access.see && !legacy, extras: healthExtras,
    notes: healthRow ? healthNotes : null,
    checkedAt: healthRow?.checked_at ?? null,
    checkedByName: healthRow?.checked_by ? profiles.find(p => p.id === healthRow.checked_by)?.full_name ?? null : null,
  }

  // A payment belongs to this patient if it settles one of their jobs or one of
  // their invoices. Both routes exist, so reading only one would under-report
  // exactly the clinics that use the other.
  const patientPayments = useMemo(() => {
    const jobIds = new Set(patientJobs.map(j => j.id))
    const invoiceIds = new Set(
      invoices
        // By id; a name only for a patient invoice linked to nobody (never another patient's, never a client's).
        .filter(inv => inv.patient_id === patient.id
          || (!inv.patient_id && !inv.customer_id && inv.patsient.trim().toLowerCase() === patient.nimi.trim().toLowerCase()))
        .map(inv => inv.id)
    )
    return payments.filter(p =>
      (p.job_id && jobIds.has(p.job_id)) || (p.invoice_id && invoiceIds.has(p.invoice_id))
    )
  }, [payments, invoices, patientJobs, patient.id, patient.nimi])

  // Invoices as well as payments: on this page most work is settled by
  // invoice, and those payment rows carry `invoice_id` with no `job_id` — so
  // without them every billed job reported its full price as still owed.
  const stats = useMemo(
    () => patientStats(patientJobs, payments, invoices),
    [patientJobs, payments, invoices])

  // Only the fields this form owns; markused is written by NotesPanel and is an
  // array, so a reference compare would read permanently dirty.
  const healthDirty = editing && editHealth && healthChanged(healthForm, healthNotes)
  const dirty = (editing && FORM_FIELDS.some(k => (form[k] ?? '') !== (patient[k] ?? ''))) || healthDirty
  useHoldRestart(dirty)

  useEffect(() => { onDirtyChange?.(dirty) }, [dirty, onDirtyChange])
  useEffect(() => () => onDirtyChange?.(false), [onDirtyChange])

  const onField = useCallback(<K extends keyof PatientInput>(key: K, val: PatientInput[K]) => {
    setForm(f => ({ ...f, [key]: val }))
  }, [])

  const onHealthField = useCallback((key: HealthField, val: string | null) => {
    setHealthForm(f => ({ ...f, [key]: val }))
  }, [])

  const handleEdit = useCallback(() => {
    setForm(formFromPatient(patient))
    setHealthForm(healthNotes)
    setHealthSeeded(healthQ.isSuccess)
    setEditing(true)
    setDeleteConfirm(false)
  }, [patient, healthNotes, healthQ.isSuccess])

  const handleCancel = useCallback(() => {
    setEditing(false)
    setDeleteConfirm(false)
  }, [])

  const handleSave = useCallback(async () => {
    // Send only the owned fields — never markused, which NotesPanel may have
    // updated since this form was seeded.
    const patch = Object.fromEntries(
      FORM_FIELDS.map(k => [k, form[k as FormField]])
    ) as Partial<Patient>
    try {
      await updatePatient.mutateAsync({ id: patient.id, ...patch })
      // The notes apart, and only for patients.health with patients.write (the database checks it too).
      if (healthDirty) await saveHealth.mutateAsync({ patientId: patient.id, legacy, notes: healthForm, extras: healthExtras })
      setEditing(false)
      onDirtyChange?.(false)
    } catch (err) {
      onError(err)
    }
  }, [form, patient.id, updatePatient, onError, healthDirty, saveHealth, legacy, healthForm, healthExtras])

  const handleDelete = useCallback(async () => {
    if (!deleteConfirm) {
      setDeleteConfirm(true)
      setArmedAt(Date.now())
      return
    }
    // A physical double-click fires two separate click events, and the first has
    // already committed deleteConfirm — so without this the second click deletes.
    // Ignore anything inside the double-click window.
    if (armedAt != null && Date.now() - armedAt < 500) return
    try {
      await deletePatient.mutateAsync(patient.id)
      onDeleted()
    } catch (err) {
      onError(err)
    }
  }, [deleteConfirm, armedAt, deletePatient, patient.id, onDeleted, onError])

  return (
    <div className="flex-1 overflow-y-auto">
      <div className="px-6 py-5 space-y-4">
        <button
          onClick={onBack}
          className="flex items-center gap-1.5 text-sm font-medium text-page-muted hover:text-page-ink transition-colors"
        >
          <ArrowLeft size={15} />
          {t('patients.allPatients')}
        </button>

        {actionError && (
          <div className="flex items-start gap-2 rounded-lg bg-red-50 border border-red-200 p-3">
            <ShieldAlert size={14} className="text-red-500 flex-shrink-0 mt-0.5" />
            <p className="text-xs text-red-800 font-medium break-words flex-1">{actionError}</p>
            {onDismissError && (
              <button onClick={onDismissError} className="text-[10px] text-red-600 underline flex-shrink-0">
                {t('patients.close')}
              </button>
            )}
          </div>
        )}

        {/* Identity (60%) beside the business summary (40%) — who they are, then
            what they are worth, before any working surface. */}
        <div className="grid grid-cols-1 lg:grid-cols-5 gap-4 items-stretch">
          <div className="lg:col-span-3">
            <PatientHeaderCard
              patient={patient}
              editing={editing}
              form={form}
              onField={onField}
              onEdit={handleEdit}
              onSave={handleSave}
              onCancel={handleCancel}
              onDelete={handleDelete}
              saving={updatePatient.isPending || deletePatient.isPending || saveHealth.isPending}
              deleteConfirm={deleteConfirm}
              onNewPlan={plans.write ? () => setBuilder({ planId: null }) : undefined}
            />
          </div>
          <div className="lg:col-span-2">
            <PatientStatStrip stats={stats} />
          </div>
        </div>

        <PatientExport patient={patient} />

        {/* Old jobs with this name, linked to nobody: a person ticks which are this patient's (sql/166). */}
        <LinkOldJobs patient={patient} jobs={jobs} />

        <PatientTabs tab={tab} onTab={setTab} />

        {/* Mouth & history: the mouth today from every job, a tooth's history, all jobs. */}
        <div role="tabpanel" id="patient-tab-mouth" aria-labelledby="patient-tab-mouth-btn" hidden={tab !== 'mouth'}>
          {tab === 'mouth' && (
            <PatientMouthTab patient={patient} patientJobs={patientJobs} orderRefs={orderRefs}
              onJobClick={onJobClick} onRevisionClick={onRevisionClick} onNewJob={onNewJob} onError={onError}
              plan={plans.on ? shownPlan : null} onPlanTooth={plans.write ? teeth => setBuilder({ planId: null, teeth }) : undefined}
              visits={canVisits ? allVisits : undefined} onVisitClick={canBook ? v => setVisitForm({ visit: v }) : undefined}
              onNewVisit={canBook && teethOn ? teeth => setVisitForm({ visit: null, teeth }) : undefined}
              toothHistory={historyQ.data?.supported ? historyQ.data.rows : undefined}
              onAddToothEntry={historyQ.data?.supported && canWritePatient ? e => addToothEntry.mutateAsync({ ...e, patientId: patient.id }) : undefined}
              patientFiles={filesQ.data?.supported ? filesQ.data.files : undefined}
              onOpenPatientFile={f => fileOpener.open(f, filesQ.data?.files ?? [])} />
          )}
        </div>

        {/* Details & visits: health (Art. 9), notes, visits, money, files, last change. The
            identity and contact fields are in the header above, where they are edited. */}
        <div role="tabpanel" id="patient-tab-details" aria-labelledby="patient-tab-details-btn" hidden={tab !== 'details'}
          className="space-y-4">
          {tab === 'details' && (
            <>
              <div className="grid grid-cols-1 xl:grid-cols-3 gap-4 items-start">
                <div className="space-y-4">
                  <PersonalPanel patient={patient} editing={editing} form={form} onField={onField} profiles={profiles} />
                  <ConsentPanel patient={patient} supported={consentsQ.data?.supported ?? true} history={consentsQ.data?.history ?? []}
                    canRecord={perms.can('patients.write')}
                    onRecord={input => recordConsent.mutateAsync({ patientId: patient.id, ...input })}
                    saving={recordConsent.isPending} />
                </div>
                <RavikaartPanel patient={patient} editing={editing} form={form} onField={onField}
                  health={health} healthForm={healthForm} onHealthField={onHealthField}
                  onMarkChecked={access.check ? () => markChecked.mutate(patient.id, { onError }) : undefined}
                  marking={markChecked.isPending} />
                {canVisits && (
                  <VisitsPanel patient={patient}
                    onVisitClick={v => { if (canBook) setVisitForm({ visit: v }) }}
                    onAddVisit={canBook ? () => setVisitForm({ visit: null }) : undefined} />
                )}
              </div>
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-start">
                <NotesPanel
                  patient={patient}
                  patientJobs={patientJobs}
                  orderRefs={orderRefs}
                  onError={onError}
                  onOpenJobNote={onJobNoteClick}
                />
                {plans.on && (
                  <TreatmentPlansPanel patient={patient} onOpen={planId => setBuilder({ planId })}
                    onNew={plans.write ? () => setBuilder({ planId: null }) : undefined} />
                )}
                {money && <InvoicesPanel stats={stats} payments={patientPayments} />}
                <PatientFilesPanel patientId={patient.id} jobs={patientJobs} orderRefs={orderRefs} onJobClick={onJobClick}
                  own={filesQ.data} canAdd={canWritePatient && !!filesQ.data?.supported}
                  onDelete={canWritePatient ? f => deleteFile.mutateAsync({ fileId: f.id, patientId: patient.id }) : undefined} />
                <LastModifiedPanel patient={patient} patientJobs={patientJobs} />
              </div>
            </>
          )}
        </div>
      </div>

      {fileOpener.viewer}

      {builder && plans.on && (
        <PlanBuilder key={builder.planId ?? `new-${builder.teeth?.join(',') ?? ''}`} patient={patient} patientJobs={patientJobs} planId={builder.planId}
          initialTeeth={builder.teeth} onClose={() => setBuilder(null)}
          onOpenPlan={id => setBuilder({ planId: id })}
          onOpenJob={id => void (async () => {
            const job = patientJobs.find(j => j.id === id) ?? await fetchJobRow(id)
            if (job) { setBuilder(null); onJobClick(job) }
          })()} />
      )}

      <AnimatePresence>
        {visitForm && (
          <VisitForm
            key={visitForm.visit?.id ?? `new-${visitForm.teeth?.join(',') ?? ''}`}
            visit={visitForm.visit}
            prefillTeeth={visitForm.visit ? undefined : visitForm.teeth}
            // A new visit from the profile is pre-filled with this patient, so the
            // link is never left dangling.
            prefillPatient={visitForm.visit ? undefined : { id: patient.id, nimi: patient.nimi, arst: patient.arst }}
            onClose={() => setVisitForm(null)}
          />
        )}
      </AnimatePresence>
    </div>
  )
}
