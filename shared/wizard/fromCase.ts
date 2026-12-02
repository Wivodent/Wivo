/**
 * The case → the wizard's per-type fields (docs/ADD-JOB-PLAN.md §1).
 *
 * From 2.3.2 the desktop wizard edits `state.case` and nothing else about the
 * work. Everything downstream (the quote, the workflow rules, the production
 * questions, the description, the review) was written against the per-type
 * fields, keyed by work type (`Kroon`, `Kroon§2`). Rather than teach each of
 * them a second shape, every change to the case also writes these, worked out
 * here, so there is one source and the rest reads what it always read.
 *
 * One item is one key: two crown items (e.max on 11, zirconia on 36) are
 * `Kroon` and `Kroon§2`, each with its own teeth, material and machine.
 */
import type { CaseState } from '../case/types'
import { parseTeeth } from '../case/teeth'
import { archOf } from '../case/teeth'
import { createEmptyNewJobState, makeTypeKey, type ArchSelection, type NewJobState, type NewJobStateInit } from './types'

export type CaseDerived = Pick<NewJobState,
  'jobTypes' | 'selectedTeeth' | 'selectedArch' | 'materialByType' | 'machineByType' | 'implantsByType'
  | 'abutmentByType' | 'abutmentByTooth' | 'designByType' | 'optionsByType' | 'defaultShade'
> & { productionMethod?: NewJobState['productionMethod'] }

/** The key each item has in the per-type fields, by item id. Items without a work type have none. */
export function caseTypeKeys(state: CaseState): Map<string, string> {
  const count = new Map<string, number>()
  const out = new Map<string, string>()
  for (const item of state.items) {
    const nimi = item.too?.trim()
    if (!nimi) continue
    const n = (count.get(nimi) ?? 0) + 1
    count.set(nimi, n)
    out.set(item.id, makeTypeKey(nimi, n))
  }
  return out
}

export function wizardFieldsFromCase(state: CaseState): CaseDerived {
  const keys = caseTypeKeys(state)
  const d: CaseDerived = {
    jobTypes: [], selectedTeeth: {}, selectedArch: null, materialByType: {}, machineByType: {}, implantsByType: {},
    abutmentByType: {}, abutmentByTooth: {}, designByType: {}, optionsByType: {}, defaultShade: null,
  }
  const arches = new Set<'upper' | 'lower'>()
  for (const item of state.items) {
    const key = keys.get(item.id)
    const teeth = parseTeeth(item.hambad)
    teeth.forEach(t => arches.add(archOf(t)))
    if (!d.defaultShade && item.shade?.base?.trim()) d.defaultShade = item.shade.base.trim()
    if (!key) continue
    d.jobTypes.push(key)
    d.selectedTeeth[key] = teeth
    if (item.materjal?.trim()) d.materialByType[key] = item.materjal.trim()
    if (item.masina?.trim()) d.machineByType[key] = item.masina.trim()
    const implants = parseTeeth(item.implantaadid)
    if (implants.length) d.implantsByType[key] = implants
    if (item.kruvi?.trim()) d.abutmentByType[key] = item.kruvi.trim()
    for (const [tooth, code] of Object.entries(item.kruvid ?? {})) if (code?.trim()) d.abutmentByTooth[tooth] = code.trim()
    const designed = parseTeeth(item.disain_hambad)
    if (designed.length) d.designByType[key] = designed
    if (item.valikud && Object.keys(item.valikud).length) d.optionsByType[key] = item.valikud
  }
  d.selectedArch = (arches.size === 2 ? 'both' : arches.has('upper') ? 'upper' : arches.has('lower') ? 'lower' : null) as ArchSelection | null
  // How the work is made, for the workflow's rule (§2.5): milled beats printed when both are on the case.
  const methods = new Set(state.items.map(i => i.method))
  if (methods.has('milled')) d.productionMethod = 'mill'
  else if (methods.has('printed')) d.productionMethod = 'print'
  return d
}

/** Does this state carry its work as a case (2.3.2 and later), or only the per-type fields (an old draft, the phone)? */
export const hasCase = (state: Pick<NewJobState, 'case'>): boolean => (state.case?.items.length ?? 0) > 0

/**
 * The designer's teeth chosen on step 3 (DesignSplit writes them per type key)
 * carried onto the items they belong to, by item, so going back to step 2 and
 * changing the case keeps them: an item keeps its designed teeth that it still
 * has, whatever its key becomes (Kroon§2 → Kroon when the first crown goes).
 * Kept only while it is a real part of the item; all or none is unsaid.
 */
export function keepDesignSplit(prev: CaseState, designByType: Record<string, number[]>, next: CaseState): CaseState {
  // Step 3's answer is the whole answer for every item it covers: a split it
  // took back (no entry) is taken back on the item too.
  const keys = caseTypeKeys(prev)
  const byId = new Map<string, number[]>()
  for (const [id, key] of keys) byId.set(id, designByType[key] ?? [])
  return {
    ...next,
    items: next.items.map(item => {
      const designed = byId.get(item.id)
      if (!designed) return item
      if (designed.length === 0 && item.disain_hambad === undefined) return item
      const teeth = parseTeeth(item.hambad)
      const kept = teeth.filter(t => designed.includes(t))
      const { disain_hambad: _old, ...rest } = item
      return kept.length > 0 && kept.length < teeth.length ? { ...rest, disain_hambad: kept.join(',') } : rest
    }),
  }
}

/**
 * A new wizard state from its seed, with a case when the seed has one (a
 * treatment plan's job, docs/PLAN-TREATMENT-PLAN.md 8.4): the case's items
 * and the per-type fields worked out from them, as the case editor writes
 * them. Without a case: createEmptyNewJobState as it always was.
 */
export function newJobStateFrom(init: NewJobStateInit = {}): NewJobState {
  const empty = createEmptyNewJobState(init)
  if (!init.case || init.case.items.length === 0) return empty
  const kase: CaseState = {
    items: init.case.items.map(i => ({ ...i, ...(i.shade ? { shade: { ...i.shade } } : {}) })),
    missing: [...(init.case.missing ?? [])],
  }
  const { productionMethod, ...fields } = wizardFieldsFromCase(kase)
  return {
    ...empty,
    case: kase,
    ...fields,
    machine: kase.items.find(i => i.masina?.trim())?.masina ?? empty.machine,
    ...(productionMethod ? { productionMethod } : {}),
  }
}
