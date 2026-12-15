/**
 * Payroll -> Pay rates, 2.6.1 (docs/design/2026-look/payroll-v2): what the
 * screen shows, worked out without React so it can be tested.
 *
 *   - The clinic table is turned around: the production steps are the
 *     columns, in the clinic's step order (the Overview's pipeline, without
 *     the last "done" step: payableStages), and the work types are the rows.
 *     First Default, then every work type with at least one clinic rate; the
 *     rest wait in a collapsed group ("13 work types without step pay").
 *   - The add form offers only what the step rates can hold: per tooth or per
 *     job (the units this screen has always offered), on all work types or
 *     chosen ones, for all steps or chosen ones. Per tooth is never offered
 *     for a work type with no teeth: it would always pay nothing.
 *   - Individual rates are listed by person, then in step order.
 *
 * Nothing here changes what a rate pays: that is shared/workflow/stepPay and
 * the database (sql/155).
 */
import type { StepUnit } from '@shared/workflow/stepPay'
import type { WorkType } from '@shared/pricing/workTypes'
import { teethKindOf } from '@shared/wizard/workTypeRules'

/**
 * The table's columns: the steps that pay, in the clinic's order. Every step
 * but the last, as PayRuleEditor's payableStages (the last is "done").
 */
export const stepColumns = <S extends { key: string; label: string }>(stages: readonly S[]): S[] =>
  stages.slice(0, Math.max(0, stages.length - 1))

const norm = (s: string): string => s.trim().toLowerCase()

export interface TableRows {
  /** Work types with at least one clinic rate: a row each, after Default. */
  paid: string[]
  /** Work types in use with no clinic rate: the collapsed group. */
  unpaid: string[]
  /** Of those, the ones the owner hid from the table (hiddenInPayRates): in the group only on "Show". */
  hidden: string[]
}

/**
 * Which work type has a row where. `rates`: the clinic's step rates (profile
 * null). A rate naming a type that is archived or no longer in the list
 * still pays, so it keeps its row (after the clinic's own types, as named).
 */
export function tableRows(
  types: readonly Pick<WorkType, 'nimi' | 'arhiivis' | 'hiddenInPayRates'>[],
  rates: readonly { workType: string | null; profileId: string | null }[],
): TableRows {
  const named = new Map<string, string>()
  for (const r of rates) {
    if (r.profileId !== null || r.workType === null) continue
    if (!named.has(norm(r.workType))) named.set(norm(r.workType), r.workType)
  }
  const paid: string[] = []
  const unpaid: string[] = []
  const hidden: string[] = []
  const seen = new Set<string>()
  for (const t of types) {
    const k = norm(t.nimi)
    if (seen.has(k)) continue
    seen.add(k)
    if (named.has(k)) { paid.push(t.nimi); continue }
    if (t.arhiivis) continue
    if (t.hiddenInPayRates) hidden.push(t.nimi)
    else unpaid.push(t.nimi)
  }
  for (const [k, name] of named) if (!seen.has(k)) paid.push(name)
  return { paid, unpaid, hidden }
}

/** The units the add form and a table cell offer: the two this screen has always offered. */
export const FORM_UNITS: readonly StepUnit[] = ['tooth', 'job']

/**
 * The work types the add form offers for a unit: every type in use, but per
 * tooth leaves out the types with no teeth (they would always pay nothing).
 */
export function typesForUnit(types: readonly WorkType[], unit: StepUnit): string[] {
  return types
    .filter(t => !t.arhiivis)
    .filter(t => unit !== 'tooth' || teethKindOf(t) !== 'none')
    .map(t => t.nimi)
}

/** What the add form picks, before planAdd (bulkPayRules) turns it into rules. */
export interface IndividualPick {
  profileId: string
  /** 'all': every step that pays. */
  steps: 'all' | string[]
  /** 'all': one rule with no work type, as before. */
  workTypes: 'all' | string[]
  unit: StepUnit
}

/**
 * The steps and work types the pick stands for, kept to what is on offer:
 * a step that no longer pays, or a work type the unit does not allow, is
 * dropped. null workTypes: all work types (one rule per step, no type).
 */
export function resolvePick(
  pick: IndividualPick,
  steps: readonly { key: string }[],
  types: readonly WorkType[],
): { people: string[]; steps: string[]; workTypes: string[] | null } {
  const offered = new Set(steps.map(s => s.key))
  const stepKeys = pick.steps === 'all' ? steps.map(s => s.key) : pick.steps.filter(k => offered.has(k))
  const allowed = new Set(typesForUnit(types, pick.unit))
  const workTypes = pick.workTypes === 'all' ? null : pick.workTypes.filter(n => allowed.has(n))
  return { people: [pick.profileId], steps: stepKeys, workTypes }
}

export interface PersonRates<R> {
  profileId: string
  name: string
  rates: R[]
}

/**
 * Individual rates by person (by name), each person's in step order, then
 * all work types before a named one, then by work type.
 */
export function ratesByPerson<R extends { profileId: string | null; stageKey: string; workType: string | null }>(
  rates: readonly R[], nameOf: (id: string) => string, stageOrder: readonly string[],
): PersonRates<R>[] {
  const order = (k: string) => { const i = stageOrder.indexOf(k); return i < 0 ? 1e6 : i }
  const groups = new Map<string, R[]>()
  for (const r of rates) {
    if (r.profileId === null) continue
    groups.set(r.profileId, [...(groups.get(r.profileId) ?? []), r])
  }
  return [...groups.entries()]
    .map(([profileId, list]) => ({
      profileId,
      name: nameOf(profileId),
      rates: [...list].sort((a, b) => order(a.stageKey) - order(b.stageKey)
        || (a.workType === null ? -1 : 0) - (b.workType === null ? -1 : 0)
        || (a.workType ?? '').localeCompare(b.workType ?? '')),
    }))
    .sort((a, b) => a.name.localeCompare(b.name))
}
