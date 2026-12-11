/**
 * Edit job, as data (Kevin, 2026-12-02: Edit job is Add Job's case editor).
 *
 * The form keeps what only Edit job has (dates, the patient, who ordered it,
 * the prices, the revisions …) as it always did; the work is the CASE, edited
 * by the case editor (JobDetail/JobCaseEditor). Saving puts the two together
 * and sends only what changed (2.2.3, J1 in docs/ROADMAP-2.5.md), over the
 * job as it stood when Edit was pressed: somebody else's save in between is
 * kept (hooks/useJobs saveJobChanges).
 *
 * THE ROUND TRIP: a job opened and saved with nothing changed sends nothing.
 *   - The case is compared with the one the job opened as (caseForEdit, then
 *     settled the way every change is: settleCase). Equal: no work column
 *     is in the form's changes at all.
 *   - Changed: `work_items` is written, and an item that is the same as when
 *     the job opened is written exactly as it was stored (none of what
 *     opening it added: the restoration, the job's material on it …), so a
 *     change to one item changes that item only. Its price (`hind`), its
 *     implants, its options, its bridge: whatever the case editor does not
 *     show is carried on the item as it was.
 *   - The flat columns (`materjal`, `masina`, `varv`) follow the case only
 *     where the case's answer for them changed.
 *   - The flow (job_stage) is never written here: it has its own Edit flow.
 *
 * Pure: tested in jobEdit.test.ts with a job of every kind.
 */
import type { Job, JobInput, Revision, WorkItem } from '@/types/job'
import { workItemDesigner } from '@/types/job'
import { caseForEdit, caseMetaOf, takesFinish, type CaseItem, type CaseState } from '@shared/case'
import type { WorkType } from '@shared/pricing/workTypes'
import { wizardFieldsFromCase } from '@shared/wizard'
import { changedFields } from '@shared/concurrency/guardedSave'
import { jsonEqual } from '@shared/concurrency/merge'
import { usesCapsules } from '@shared/pricing/priceBook'
import { normalizeDateTime, toLocalInput, fromLocalInput } from '@/lib/dates'
import { settleCase } from '../NewJobWizard/case/useCaseEditor'

/** The job columns the case decides. Edit job never copies these from the form by hand (a conflict's Reload). */
export const CASE_COLUMNS = ['work_items', 'too', 'hambad', 'materjal', 'masina', 'varv', 'case_meta'] as const

/** Where an edit started: the job as it stood, the form made from it, and the case it opened as. */
export interface EditStart {
  row: Job
  form: JobInput
  kase: CaseState
}

/**
 * The form as a job stands: what Edit starts from. Filled again from the
 * latest job each time Edit is pressed, never from a copy made when the job
 * was opened (2.2.3): what somebody else saved meanwhile is in the form.
 */
export function formFromJob(job: Job, newId: () => string = () => crypto.randomUUID()): JobInput {
  // Migrate legacy single-revision fields into revisions array
  let revisions: Revision[] = job.revisions ?? []
  if (revisions.length === 0 && job.muudatused) {
    revisions = [{
      id: newId(),
      ts: job.updated_at,
      note: job.muudatused,
      hambad: job.rev_hambad ?? undefined,
      varv: job.rev_varv ?? undefined,
      deadline: job.uus_valmis ?? undefined,
    }]
  }

  return {
    status: job.status,
    kuupaev: job.kuupaev,
    patsient: job.patsient,
    patient_id: job.patient_id ?? null,
    customer_id: job.customer_id ?? null,
    customer_ref: job.customer_ref ?? '',
    delivery_status: job.delivery_status ?? 'labor',
    delivered_at: job.delivered_at ?? null,
    too: job.too ?? '',
    kirjeldus: job.kirjeldus ?? '',
    materjal: job.materjal ?? '',
    masina: job.masina ?? '',
    // Left UNDEFINED when the job has none, never null: an undefined key is
    // dropped from the JSON, so a clinic that has not run sql/063 yet never
    // sends a column that does not exist.
    ...(typeof job.materjali_yhikud === 'number'
      ? { materjali_yhikud: job.materjali_yhikud }
      : {}),
    print_id: job.print_id ?? '',
    disain_id: job.disain_id ?? '',
    varv: job.varv ?? '',
    kondivarv: job.kondivarv ?? '',
    hambad: job.hambad ?? '',
    work_items: Array.isArray(job.work_items) ? job.work_items.map(i => ({ ...i })) : [],
    extras: Array.isArray(job.extras) ? job.extras.map(e => ({ ...e })) : [],
    // Was missing entirely, so opening a saved job blanked its ad-hoc costs
    // in the form. They survived in the DB only until the next edit added
    // one — then the save wrote a one-item list over the lot.
    extra_costs: Array.isArray(job.extra_costs) ? job.extra_costs.map(c => ({ ...c })) : [],
    // Copied, never shared: editing the form must not mutate the cached row.
    kulu_yle: { ...(job.kulu_yle ?? {}) },
    valmis_aeg: toLocalInput(job.valmis_aeg),
    valmis_kuupaev: job.valmis_kuupaev ?? null,
    kiirtoo: job.kiirtoo ?? false,
    mudel: job.mudel ?? false,
    mudel_id: job.mudel_id ?? '',
    revisions,
    hind: job.hind,
    disain_hind: job.disain_hind ?? null,
    assigned_to: job.assigned_to ?? null,
    designed_by: job.designed_by ?? null,
    makstud: job.makstud,
    makse_kuupaev: job.makse_kuupaev ?? ''
  }
}

/**
 * The case Edit job opens a job as: caseForEdit (what the job says, shown on
 * its items), settled as every change of the case is (settleCase). The case
 * editor's changes are compared with this one.
 */
export function startCaseOf(job: Parameters<typeof caseForEdit>[0], types: readonly WorkType[]): CaseState {
  const seeded = caseForEdit(job, types)
  return settleCase(seeded, wizardFieldsFromCase(seeded).designByType, seeded)
}

/**
 * The form as it is written: empty text as null, the flat columns in step
 * with the work items, the deadline as a real instant. The same function
 * reads the start and the end of an edit, so what nobody changed compares
 * equal and is not sent.
 */
export function cleanForm(form: JobInput, job: Pick<Job, 'id'> & Partial<Job> | null): JobInput {
  const designerPerItem = form.work_items.length > 1
  return {
    ...form,
    // Sync denormalized too/hambad from work_items if items exist
    // The first item that is not a bar (docs/PLAN-FRAMEWORK.md §6.5).
    too: form.work_items.length > 0
      ? (form.work_items.find(i => !i.framework) ?? form.work_items[0]).too
      : (form.too || null),
    hambad: form.work_items.length > 0
      ? [...new Set(form.work_items.flatMap(i => i.hambad.split(',').filter(tooth => tooth.trim())))].join(',') || null
      : (form.hambad || null),
    // Whichever control was on screen is the one that decides. Split, every
    // item carries its own answer, so nothing still leans on the flat column
    // — an item left inheriting would silently change hands the moment that
    // column moved. Unsplit, no item carries one at all, so the single field
    // above cannot be quietly overridden by a leftover from when it was.
    work_items: designerPerItem
      ? form.work_items.map(i => ({ ...i, designed_by: workItemDesigner(i, form.designed_by) }))
      : form.work_items.map(({ designed_by: _unset, ...i }) => i),
    kirjeldus: form.kirjeldus || null,
    materjal: (form.work_items.length > 1
      ? form.work_items[0]?.materjal ?? form.materjal
      : form.materjal) || null,
    masina: (form.work_items.length > 1
      ? form.work_items[0]?.masina ?? form.masina
      : form.masina) || null,
    // Same as materjal and masina: the flat column follows the first item, so
    // anything reading `job.designed_by` on its own — a bulk assign, an older
    // report — sees a name the job actually has. The pay engine reads the
    // items themselves and never depends on this.
    designed_by: form.work_items.length > 1
      ? workItemDesigner(form.work_items[0], form.designed_by)
      : form.designed_by,
    print_id: form.print_id || null,
    disain_id: form.disain_id || null,
    // Follows the flag. The field is only on screen while Mudel is on, so
    // keeping a value after it is switched off would store an ID for a model
    // this job no longer has — invisible in the form, visible in the export.
    mudel_id: form.mudel ? (form.mudel_id || null) : null,
    // The workflow's `printed_model` rule follows the same flag (docs/
    // WORKFLOW-STAGES.md §10). Only where the column exists: a row read from a
    // database without sql/122 has no such key, and writing it would be refused.
    // A NEW job always sends it, like the wizard does; useCreateJob drops it
    // again for a database that lacks the column.
    ...(!job || 'printed_model' in job ? { printed_model: form.mudel } : {}),
    varv: form.varv || null,
    kondivarv: form.kondivarv || null,
    // The form holds LOCAL wall time; the column is timestamptz. Sending the
    // naive string made Postgres apply the server's timezone (UTC on
    // Supabase), so a 15:00 deadline was stored as 15:00Z and read back as
    // 18:00 everywhere except this form, which sliced the string. normalize
    // first (repairs a half-typed time), then stamp the real offset.
    valmis_aeg: fromLocalInput(normalizeDateTime(form.valmis_aeg)),
    disain_hind: form.disain_hind,
    // Clear legacy fields on save
    muudatused: null,
    rev_hambad: null,
    rev_varv: null,
    uus_valmis: null,
    makse_kuupaev: form.makse_kuupaev || null
  } as JobInput
}

/** The first item's answer for a field, as the flat column holds it. */
const firstSaid = (kase: CaseState, read: (i: CaseItem) => string | null | undefined): string | null =>
  kase.items.map(read).find(v => !!v?.trim())?.trim() ?? null
export const firstMaterial = (kase: CaseState) => firstSaid(kase, i => i.materjal)
const firstMachine = (kase: CaseState) => firstSaid(kase, i => i.masina)
export const firstShade = (kase: CaseState) => firstSaid(kase, i => (takesFinish(i.restoration ?? 'other') ? i.shade?.base : null))

/** Has the edit changed the case? */
export const caseChanged = (kase: CaseState, start: CaseState): boolean => !jsonEqual(kase, start)

/**
 * The items to store: an item that is the same as when the job opened is
 * stored exactly as it was (`stored`, the job's own work items); a changed
 * or new item as the case editor has it.
 */
export function itemsToStore(kase: CaseState, start: CaseState, stored: readonly WorkItem[]): WorkItem[] {
  const opened = new Map(start.items.map(i => [i.id, i]))
  const asStored = new Map(stored.map(i => [i.id, i]))
  return kase.items.map(item => {
    const before = opened.get(item.id)
    const raw = asStored.get(item.id)
    return (before && raw && jsonEqual(before, item) ? { ...raw } : { ...item }) as WorkItem
  })
}

/**
 * The form with the case's columns, when the case changed (otherwise the
 * form as it is). `stored`: the job's work items as read (none for a new job,
 * or a job from before work items).
 */
export function formWithCase(form: JobInput, kase: CaseState, start: CaseState, stored: readonly WorkItem[], capsuleMachines: string[] = []): JobInput {
  if (!caseChanged(kase, start)) return form
  const next: JobInput = { ...form, work_items: itemsToStore(kase, start, stored) }
  if (next.work_items.length === 0) { next.too = ''; next.hambad = '' }
  const mat = firstMaterial(kase)
  if (mat !== firstMaterial(start)) next.materjal = mat ?? ''
  const mach = firstMachine(kase)
  if (mach !== firstMachine(start)) {
    next.masina = mach ?? ''
    // A capsule count recorded for one printer is not a fact about another.
    // Cleared on the way OUT of a capsule machine only — never invented on the way in.
    if (!usesCapsules(next.masina, capsuleMachines) && next.materjali_yhikud != null) next.materjali_yhikud = null
  }
  const shade = firstShade(kase)
  if (shade !== firstShade(start)) next.varv = shade ?? ''
  if (!jsonEqual([...kase.missing].sort(), [...start.missing].sort())) next.case_meta = caseMetaOf(kase)
  return next
}

/**
 * What Save sends for an existing job: only the fields that differ from the
 * job as the edit started (2.2.3). Nothing changed: an empty object, and
 * nothing is written.
 */
export function jobEditChanges({ start, form, kase, doneStageKey, today, capsuleMachines = [] }: {
  start: EditStart
  form: JobInput
  kase: CaseState
  doneStageKey: string
  /** 'YYYY-MM-DD': the completion date stamped when the job is moved into the done stage here. */
  today: string
  capsuleMachines?: string[]
}): Partial<JobInput> {
  const job = start.row
  const before = cleanForm(start.form, job)
  let after = cleanForm(formWithCase(form, kase, start.kase, job.work_items ?? [], capsuleMachines), job)
  // Moved into the done stage here (never a job that was already there): the
  // day it was finished, the same as dragging it there (App.withCompletionDate).
  if (after.status !== before.status && after.status === doneStageKey && !after.valmis_kuupaev) {
    after = { ...after, valmis_kuupaev: today }
  }
  const changes: Partial<JobInput> = changedFields(before, after)
  // A job from before revisions were a list: the form turned its old single
  // revision into one, and a save writes that and clears the old fields. Only
  // with a real change: opening and saving an old job writes nothing.
  if (Object.keys(changes).length > 0 && (job.muudatused || job.rev_hambad || job.rev_varv || job.uus_valmis)) {
    Object.assign(changes, { revisions: after.revisions, muudatused: null, rev_hambad: null, rev_varv: null, uus_valmis: null })
  }
  return changes
}

/** The form for a NEW job (Duplicate, or the form's create mode) with the case's work in it. */
export function newJobInput({ form, kase, start, stored, doneStageKey, today, job }: {
  form: JobInput
  kase: CaseState
  start: CaseState
  stored: readonly WorkItem[]
  doneStageKey: string
  today: string
  job: Job | null
}): JobInput {
  const cleaned = cleanForm(formWithCase(form, kase, start, stored), job)
  const withMeta = caseMetaOf(kase) && !('case_meta' in cleaned) ? { ...cleaned, case_meta: caseMetaOf(kase) } : cleaned
  return withMeta.status === doneStageKey && !withMeta.valmis_kuupaev ? { ...withMeta, valmis_kuupaev: today } : withMeta
}

/** Is this item new in this edit (not one the job opened with)? */
export const addedItems = (kase: CaseState, start: CaseState): CaseItem[] =>
  kase.items.filter(i => !start.items.some(s => s.id === i.id))

/**
 * After a conflict's Reload: my case on top of the job as it is stored now.
 * An item I did not change (the same as when my edit opened) takes its
 * stored version now, somebody else's change in it included; one I changed
 * or added stays mine; one somebody else added is kept. The missing teeth
 * the same way. Pure.
 */
export function rebaseCase(mine: CaseState, opened: CaseState, latest: CaseState): CaseState {
  const before = new Map(opened.items.map(i => [i.id, i]))
  const now = new Map(latest.items.map(i => [i.id, i]))
  const items = mine.items.flatMap(item => {
    const o = before.get(item.id)
    if (!o || !jsonEqual(o, item)) return [item]
    const l = now.get(item.id)
    return l ? [l] : []                     // removed by somebody else: gone
  })
  for (const l of latest.items) if (!before.has(l.id) && !items.some(i => i.id === l.id)) items.push(l)
  const missing = jsonEqual([...mine.missing].sort(), [...opened.missing].sort()) ? [...latest.missing] : [...mine.missing]
  return { items, missing }
}
