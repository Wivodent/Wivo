/**
 * A remake's work, edited as a case (2.5.0): "Add revision" and its editor
 * use Edit job's case editor (JobCaseEditor: the same mouth map, Case
 * details and item fields as Add Job), never the old WorkItemsField.
 *
 * The round trip is Edit job's (jobEdit): the case the remake opens as is
 * startCaseOf over the remake's own work; a remake saved with its case
 * unchanged keeps its work exactly as stored, and a changed one stores its
 * items through itemsToStore (an unchanged item exactly as it was). The
 * remake's flat fields follow: its teeth are its items' teeth, its material
 * and shade the first item's answer where the case changed it.
 *
 * Pure: tested in revisionCase.test.ts.
 */
import type { Revision, WorkItem } from '@/types/job'
import type { CaseState } from '@shared/case'
import type { WorkType } from '@shared/pricing/workTypes'
import { caseChanged, firstMaterial, firstShade, itemsToStore, startCaseOf } from './jobEdit'

/** The fields of a remake its case decides. */
export type RevisionWork = Pick<Revision, 'work_items' | 'hambad' | 'materjal' | 'varv'>

/** The case a remake opens as in its editor. A new remake: an empty case. */
export function revisionStartCase(rev: RevisionWork, types: readonly WorkType[]): CaseState {
  return startCaseOf({
    work_items: Array.isArray(rev.work_items) ? rev.work_items : undefined,
    hambad: rev.hambad ?? null,
    materjal: rev.materjal ?? null,
    varv: rev.varv ?? null,
  }, types)
}

const teethOf = (items: readonly WorkItem[]): string =>
  [...new Set(items.flatMap(i => (i.hambad ?? '').split(',').map(x => x.trim()).filter(Boolean)))].join(',')

/** The remake's work as it is saved: as stored when the case did not change. */
export function revisionWorkFromCase(rev: RevisionWork, kase: CaseState, start: CaseState): RevisionWork {
  const stored = Array.isArray(rev.work_items) ? rev.work_items : []
  if (!caseChanged(kase, start)) {
    return { work_items: rev.work_items, hambad: rev.hambad, materjal: rev.materjal, varv: rev.varv }
  }
  const items = itemsToStore(kase, start, stored)
  const mat = firstMaterial(kase)
  const shade = firstShade(kase)
  return {
    work_items: items.length > 0 ? items : undefined,
    hambad: teethOf(items) || undefined,
    materjal: (mat !== firstMaterial(start) ? mat : rev.materjal) || undefined,
    varv: (shade !== firstShade(start) ? shade : rev.varv) || undefined,
  }
}
