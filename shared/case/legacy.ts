/**
 * Any job, as a case (docs/ADD-JOB-PLAN.md §1): items stored before 2.3.2,
 * a job with only the legacy `too` / `hambad` columns, and new items alike.
 *
 * Reading never changes a stored field: it only ADDS what can be worked out
 * (the restoration, and a bridge's pontics where its implants say so). Saving
 * writes that superset, so every field an item had survives. See
 * legacy.test.ts: every old shape comes back field for field.
 */
import type { WorkType } from '../pricing/workTypes'
import { restorationOfType } from './classify'
import { implantsOf, ownWhereDifferent, takesFinish, teethOf } from './ops'
import { csv } from './teeth'
import type { CaseItem, CaseMeta, CaseState, Restoration } from './types'
import { isRestoration, JOINED } from './types'

/** The work type an item names (exact name first, as the app resolves names). */
const typeOf = (too: string, types: readonly WorkType[]): WorkType | undefined => {
  const n = too.trim().toLowerCase()
  return types.find(t => t.nimi.toLowerCase() === n) ?? types.find(t => n && n.includes(t.nimi.toLowerCase()))
}

/** An item's restoration: its own, else worked out from its work type and implants. */
export function restorationFor(item: Pick<CaseItem, 'restoration' | 'too' | 'implantaadid' | 'bridge'>, types: readonly WorkType[]): Restoration {
  if (isRestoration(item.restoration)) return item.restoration
  const onImplants = implantsOf(item).length > 0
  // A bar is marked by its `framework` key only (caseItemOf): an item of a framework type without it reads by its words.
  const type = typeOf(item.too ?? '', types)
  const r = restorationOfType(type ? { ...type, raam: false } : { nimi: item.too ?? '' }, onImplants)
  if (r === 'other' && item.bridge) return onImplants ? 'implant_bridge' : 'bridge'
  return r
}

/** One stored item as a case item: every stored field kept, the restoration (and an implant bridge's pontics) added. */
export function caseItemOf(stored: CaseItem, types: readonly WorkType[]): CaseItem {
  const item: CaseItem = { ...stored }
  // A bar is marked by its `framework` key (docs/PLAN-FRAMEWORK.md §4.2): an
  // older build that edits it may rewrite `restoration` from its work type.
  const r = stored.framework ? 'framework' : restorationFor(stored, types)
  item.restoration = r
  if (JOINED.has(r) && r !== 'bridge' && item.pontics === undefined && implantsOf(item).length > 0) {
    // Before 2.3.2 an implant bridge's pontics were "its teeth not on an implant".
    item.pontics = csv(teethOf(item).filter(t => !implantsOf(item).includes(t)))
  }
  return item
}

export interface JobLike {
  work_items?: unknown
  too?: string | null
  hambad?: string | null
  materjal?: string | null
  masina?: string | null
  case_meta?: unknown
}

/**
 * A job's case. A job with no work items but the legacy columns gives one
 * item, as the app has always read it (`jobWorkItems`), id 'legacy'.
 */
export function caseOfJob(job: JobLike, types: readonly WorkType[]): CaseState {
  const stored = Array.isArray(job.work_items) && job.work_items.length > 0
    ? (job.work_items as CaseItem[])
    : (job.too || job.hambad ? [{ id: 'legacy', too: job.too ?? '', hambad: job.hambad ?? '' }] : [])
  const meta = (job.case_meta && typeof job.case_meta === 'object' ? job.case_meta : {}) as CaseMeta
  return {
    items: stored.map(i => caseItemOf(i, types)),
    missing: Array.isArray(meta.missing) ? meta.missing.filter((t): t is number => Number.isInteger(t)) : [],
  }
}

/** A job as Edit job reads it: the case, and the job-level columns an item may lean on. */
export interface EditableJobLike extends JobLike {
  varv?: string | null
}

/**
 * A job's case as Edit job opens it (Kevin, 2026-12-02: Edit job is Add Job's
 * case editor). caseOfJob, plus what the old Edit page showed for every item
 * but kept on the job, so the case editor shows the job as it is:
 *
 *   - an item without a material or a machine has the job's (`materjal`,
 *     `masina`: what its price and cost have always read for it);
 *   - when no item has a shade, the job's shade (`varv`) is every item's that
 *     takes one (one shade for the whole job, as the old page asked it);
 *   - a "Same for all items" field whose value differs from an item sharing
 *     it is that item's own (ownWhereDifferent).
 *
 * Nothing stored is changed: what is added is only what the job already
 * says. Edit job compares the case with this one, so a job opened and saved
 * unchanged writes nothing (JobDetail/jobEdit).
 */
export function caseForEdit(job: EditableJobLike, types: readonly WorkType[]): CaseState {
  const base = caseOfJob(job, types)
  const mat = job.materjal?.trim() || ''
  const mach = job.masina?.trim() || ''
  const shade = job.varv?.trim() || ''
  const anyShade = base.items.some(i => !!i.shade?.base?.trim())
  const items = base.items.map(i => {
    const out: CaseItem = { ...i }
    if (mat && !i.materjal?.trim() && !i.materialId) out.materjal = mat
    if (mach && !i.masina?.trim()) out.masina = mach
    if (shade && !anyShade && takesFinish(i.restoration ?? 'other')) out.shade = { ...(i.shade ?? {}), base: shade }
    return out
  })
  return ownWhereDifferent({ ...base, items })
}

/** `jobs.case_meta` for a case: null when there is nothing to say (an older database is never sent the column). */
export function caseMetaOf(state: CaseState): CaseMeta | null {
  return state.missing.length > 0 ? { missing: [...state.missing] } : null
}
