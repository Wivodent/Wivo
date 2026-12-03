/**
 * The options chosen on a job and who makes each (sql/130): pure helpers for
 * components/JobDetail/OptionDoers.tsx.
 */
import type { WorkItem } from '../types/job'
import { teethLabel, teethOf } from '@shared/case'

export interface ChosenOption {
  itemId: string
  too: string
  optionId: string
  name: string
  doer: string | null
}

/**
 * A shared framework (a bar) on a job (docs/PLAN-FRAMEWORK.md §7.5): one chip
 * for the bar, "Titanium bar 15–11", instead of the framework option on each
 * item. Its doer is the bar's designer, else the job's technician (null), as
 * its pay is (a bar has no option doers of its own).
 */
export interface BarChip {
  itemId: string
  name: string
  doer: string | null
}

/** The bars of a job's work items, in order. */
export function barChips(items: readonly WorkItem[]): BarChip[] {
  return items.filter(i => !!i.framework).map(i => ({
    itemId: i.id,
    name: [i.too, teethLabel(teethOf(i))].filter(Boolean).join(' '),
    doer: i.designed_by || null,
  }))
}

/** Every option chosen on a job's work items, in order, with its doer (null: the technician). */
export function chosenOptions(items: readonly WorkItem[], names: ReadonlyMap<string, string>): ChosenOption[] {
  return items.flatMap(i => Object.values(i.valikud ?? {}).flat().map(optionId => ({
    itemId: i.id,
    too: i.too,
    optionId,
    name: names.get(optionId) ?? optionId,
    doer: i.valikuTegijad?.[optionId] || null,
  })))
}

/** A job's work items with one option's doer set (null: back to the technician). */
export function withOptionDoer(items: readonly WorkItem[], itemId: string, optionId: string, doer: string | null): WorkItem[] {
  return items.map(i => {
    if (i.id !== itemId) return i
    const next = { ...(i.valikuTegijad ?? {}) }
    if (doer) next[optionId] = doer
    else delete next[optionId]
    const { valikuTegijad: _old, ...rest } = i
    return Object.keys(next).length > 0 ? { ...rest, valikuTegijad: next } : rest
  })
}
