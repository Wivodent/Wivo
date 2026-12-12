/**
 * Own step rates in bulk (Payroll -> Pay rates -> Own rates).
 *
 * The add form takes several people, several steps and several work types (or
 * all work types: one rule with no work type, as a single add makes it) and
 * adds every combination; "Copy rules to..." copies one person's rules to
 * other people. Both skip what would be a duplicate: the same person, step and
 * work type as a rule already there (the database's step_rate_once index would
 * refuse it anyway), or the same one twice in the batch.
 *
 * Pure: the screen (PayRatesTab, BulkOwnRateForm) saves each rule through the
 * same useSaveStepRate() a single add uses, one at a time (addInTurn).
 */
import type { StepUnit } from '@shared/workflow/stepPay'

/** Who, which step, which work type (null: all work types). */
export interface OwnRuleKey {
  profileId: string
  stageKey: string
  workType: string | null
}

export interface NewOwnRule extends OwnRuleKey {
  unit: StepUnit
  amount: number
}

/** A step rate as the screen has it (StepRateRow): profileId null is the clinic's table. */
export interface ExistingRate {
  id: string
  profileId: string | null
  stageKey: string
  workType: string | null
  unit: StepUnit
  amount: number
}

/** One key per person + step + work type. All work types ('' here) is its own key. */
export const ruleKey = (r: { profileId: string | null; stageKey: string; workType: string | null }): string =>
  `${r.profileId ?? ''}\u0000${r.stageKey}\u0000${r.workType ?? ''}`

const unique = (xs: readonly string[]): string[] => [...new Set(xs.filter(x => x !== ''))]

/**
 * Every combination, people first, then steps, then work types, in the order
 * picked. `workTypes` null means all work types: one rule per person and step,
 * with no work type.
 */
export function combinations(people: readonly string[], steps: readonly string[], workTypes: readonly string[] | null): OwnRuleKey[] {
  const types: (string | null)[] = workTypes === null ? [null] : unique(workTypes)
  const out: OwnRuleKey[] = []
  for (const profileId of unique(people)) {
    for (const stageKey of unique(steps)) {
      for (const workType of types) out.push({ profileId, stageKey, workType })
    }
  }
  return out
}

/** "3 people x 2 steps": the counts behind a batch, for the line before adding. */
export interface BatchCounts {
  people: number
  steps: number
  /** null: all work types (counts as one). */
  types: number | null
  total: number
}

export function batchCounts(people: readonly string[], steps: readonly string[], workTypes: readonly string[] | null): BatchCounts {
  const p = unique(people).length
  const s = unique(steps).length
  const ty = workTypes === null ? null : unique(workTypes).length
  return { people: p, steps: s, types: ty, total: p * s * (ty ?? 1) }
}

export interface Plan<T> {
  /** What to add, in order. */
  add: T[]
  /** Already there (same person, step and work type). */
  existing: number
  /** The same one more than once in the batch: only the first is kept. */
  repeated: number
  /** existing + repeated: what the screen says was skipped. */
  skipped: number
}

/** Leave out what is already there and what repeats within the batch. */
export function withoutDuplicates<T extends OwnRuleKey>(rules: readonly T[], rates: readonly ExistingRate[]): Plan<T> {
  const have = new Set(rates.filter(r => r.profileId !== null).map(ruleKey))
  const seen = new Set<string>()
  const add: T[] = []
  let existing = 0
  let repeated = 0
  for (const r of rules) {
    const k = ruleKey(r)
    if (seen.has(k)) { repeated++; continue }
    seen.add(k)
    if (have.has(k)) { existing++; continue }
    add.push(r)
  }
  return { add, existing, repeated, skipped: existing + repeated }
}

export interface AddPlan extends Plan<NewOwnRule> {
  counts: BatchCounts
  /**
   * Exactly one combination, and it is already there: its amount is changed,
   * as the single add has always done, rather than skipped.
   */
  change: (NewOwnRule & { id: string }) | null
}

/** The add form's batch: every combination at one amount and unit, duplicates skipped. */
export function planAdd(
  pick: { people: readonly string[]; steps: readonly string[]; workTypes: readonly string[] | null; unit: StepUnit; amount: number },
  rates: readonly ExistingRate[],
): AddPlan {
  const counts = batchCounts(pick.people, pick.steps, pick.workTypes)
  const rules = combinations(pick.people, pick.steps, pick.workTypes).map(k => ({ ...k, unit: pick.unit, amount: pick.amount }))
  if (rules.length === 1) {
    const there = rates.find(r => r.profileId !== null && ruleKey(r) === ruleKey(rules[0]))
    if (there) return { add: [], existing: 0, repeated: 0, skipped: 0, counts, change: { ...rules[0], id: there.id } }
  }
  return { ...withoutDuplicates(rules, rates), counts, change: null }
}

/**
 * "Copy rules to...": the given rules (one person's, all or the ticked ones)
 * for each of `targets`, same step, work type, unit and amount. Never over a
 * rule the target already has (so never onto the rule's own person either).
 */
export function planCopy(source: readonly ExistingRate[], targets: readonly string[], rates: readonly ExistingRate[]): Plan<NewOwnRule> {
  const rules: NewOwnRule[] = []
  for (const profileId of unique(targets)) {
    for (const r of source) rules.push({ profileId, stageKey: r.stageKey, workType: r.workType, unit: r.unit, amount: r.amount })
  }
  return withoutDuplicates(rules, [...rates, ...source])
}

/**
 * The label one bulk add or copy sends with each of its rules (sql/187, the
 * x-wivo-batch header): "bulk:<id>", or "copy:<id>:<from whom>". The audit
 * log then shows the batch as one row: "Added 6 rules (bulk)", "Copied 4
 * rules from Anna to Mari".
 */
export function payBatch(kind: 'bulk' | 'copy', from?: string | null, id: string = crypto.randomUUID()): string {
  return kind === 'copy' && from ? `copy:${id}:${from}` : `${kind}:${id}`
}

/**
 * Save one rule after another through `save` (the single add's path, so each
 * is written, checked and logged exactly as one added by hand). Stops at the
 * first failure: what was saved before it stays, and the count says how many.
 */
export async function addInTurn<T>(rules: readonly T[], save: (r: T) => Promise<void>): Promise<{ added: number; error: unknown | null }> {
  let added = 0
  for (const r of rules) {
    try { await save(r) }
    catch (e) { return { added, error: e } }
    added++
  }
  return { added, error: null }
}

/** Work types the pay table shows: the clinic's in use, without those hidden from it. */
export function payTableTypes<T extends { nimi: string; arhiivis?: boolean; hiddenInPayRates?: boolean }>(types: readonly T[]): { shown: string[]; hidden: string[] } {
  const active = types.filter(x => !x.arhiivis)
  return {
    shown: active.filter(x => !x.hiddenInPayRates).map(x => x.nimi),
    hidden: active.filter(x => x.hiddenInPayRates).map(x => x.nimi),
  }
}
