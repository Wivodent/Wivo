/**
 * How teeth are selected on a case chart (2.4.1, Kevin 2026-12-02): a plain
 * click or tap ADDS a tooth to the selection, or takes it away when it is
 * already in it. Clicking another tooth never drops the teeth already chosen
 * (before 2.4.1 it did, and only Ctrl-click added: a clinic owner picking a
 * second tooth lost the first).
 *
 *   - click / tap, or Ctrl / Cmd-click: the tooth in or out;
 *   - Shift-click: every tooth from the last one clicked to this one, along
 *     the jaw (across the midline), added;
 *   - the tooth menu's "Select from here to…": this tooth now, and the next
 *     click adds every tooth from here to it, along the jaw;
 *   - the tooth menu's "Add to selection" and "Select whole arch": added.
 *
 * Pure: useCaseEditor keeps the state and calls these.
 */
import { archOf, chartOrder, span } from '@shared/case'

export interface Mods { shift?: boolean; ctrl?: boolean }

export interface ToothSelection {
  /** The selected teeth, in chart order. */
  selection: number[]
  /** The last tooth clicked: where Shift-click's range starts. */
  anchor: number | null
  /** "Select from here to…" waiting for its last tooth. */
  rangeFrom: number | null
}

export const NO_SELECTION: ToothSelection = { selection: [], anchor: null, rangeFrom: null }

const plus = (selection: readonly number[], teeth: readonly number[]): number[] => chartOrder([...selection, ...teeth])

/** A click (or tap, or Enter) on a tooth while selecting. */
export function clickTooth(s: ToothSelection, tooth: number, mods: Mods = {}): ToothSelection {
  if (s.rangeFrom != null) {
    // "Select from here to…": this click is the range's last tooth. On the other jaw there is no "along the jaw": that tooth alone.
    const teeth = archOf(s.rangeFrom) === archOf(tooth) ? span(s.rangeFrom, tooth) : [tooth]
    return { selection: plus(s.selection, teeth), anchor: tooth, rangeFrom: null }
  }
  if (mods.shift && s.anchor != null && archOf(s.anchor) === archOf(tooth)) {
    return { selection: plus(s.selection, span(s.anchor, tooth)), anchor: tooth, rangeFrom: null }
  }
  const selection = s.selection.includes(tooth) ? s.selection.filter(t => t !== tooth) : plus(s.selection, [tooth])
  return { selection, anchor: tooth, rangeFrom: null }
}

/** The menu's "Add to selection". */
export function addTooth(s: ToothSelection, tooth: number): ToothSelection {
  return { selection: plus(s.selection, [tooth]), anchor: tooth, rangeFrom: null }
}

/** The menu's "Select from here to…": the tooth is selected now; the next click ends the range. */
export function startRange(s: ToothSelection, tooth: number): ToothSelection {
  return { selection: plus(s.selection, [tooth]), anchor: tooth, rangeFrom: tooth }
}

/** The menu's "Select whole arch": every tooth the chart shows on that jaw, added. */
export function addArch(s: ToothSelection, row: readonly number[]): ToothSelection {
  return { selection: plus(s.selection, row), anchor: s.anchor, rangeFrom: null }
}
