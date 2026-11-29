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
import { implantsOf, teethOf } from './ops'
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
  const r = restorationOfType(typeOf(item.too ?? '', types) ?? { nimi: item.too ?? '' }, onImplants)
  if (r === 'other' && item.bridge) return onImplants ? 'implant_bridge' : 'bridge'
  return r
}

/** One stored item as a case item: every stored field kept, the restoration (and an implant bridge's pontics) added. */
export function caseItemOf(stored: CaseItem, types: readonly WorkType[]): CaseItem {
  const item: CaseItem = { ...stored }
  const r = restorationFor(stored, types)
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

/** `jobs.case_meta` for a case: null when there is nothing to say (an older database is never sent the column). */
export function caseMetaOf(state: CaseState): CaseMeta | null {
  return state.missing.length > 0 ? { missing: [...state.missing] } : null
}
