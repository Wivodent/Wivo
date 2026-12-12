/**
 * The revision editor's three steps (2.5.0, Kevin's design "RevisionStart",
 * 12 Dec): 1 Remake, 2 Teeth & work, 3 Review. The layout is new; every field
 * writes what it wrote before (RevisionEditFullscreen's save is unchanged).
 *
 * Step 1's row: the job's steps in order, as the remake treats them. Steps
 * before the chosen start are kept (not done again); the start and every step
 * after it are done again, each saying whether its redo pays (sql/211: the
 * job's step pays by step, the clinic's "pay again on redo" is on for it, and
 * the remake is not marked "Not paid"); the final done step pays nobody.
 * Read only: who does a redone step stays the job's step doers (sql/211).
 *
 * Pure: tested in revisionEditor.test.ts.
 */
import type { WorkItem } from '@/types/job'

export type EditorStep = 1 | 2 | 3

export type RowState = 'kept' | 'start' | 'again' | 'open' | 'done'
export type RowPay = 'again' | 'none' | 'nobody' | null

export interface RowBox {
  key: string
  state: RowState
  /** Done again: does its redo pay? The done step: nobody. Kept or nothing chosen: null. */
  pay: RowPay
}

/**
 * The row of step 1. `options`: the steps a remake may start from
 * (revisionStepOptions, the done stage left out); the done stage comes last.
 * `stepPays(key)`: the job's step with that key pays by step (true when the
 * database does not say).
 */
export function startRow(
  options: readonly string[],
  doneStageKey: string,
  fromStep: string | null | undefined,
  pay: { payOnRedo: ReadonlySet<string>; stepPays: (key: string) => boolean; paid: boolean },
): RowBox[] {
  const at = fromStep ? options.indexOf(fromStep) : -1
  const boxes: RowBox[] = options.map((key, i) => {
    if (at < 0) return { key, state: 'open', pay: null }
    if (i < at) return { key, state: 'kept', pay: null }
    const pays = pay.paid && pay.payOnRedo.has(key) && pay.stepPays(key)
    return { key, state: i === at ? 'start' : 'again', pay: pays ? 'again' : 'none' }
  })
  if (doneStageKey && !options.includes(doneStageKey)) {
    boxes.push({ key: doneStageKey, state: 'done', pay: at < 0 ? null : 'nobody' })
  }
  return boxes
}

/** The summary under the row: the start, how many steps after it are done again, the kept ones. */
export function rowSummary(boxes: readonly RowBox[]): { start: string; after: number; kept: string[] } | null {
  const start = boxes.find(b => b.state === 'start')
  if (!start) return null
  return {
    start: start.key,
    after: boxes.filter(b => b.state === 'again').length,
    kept: boxes.filter(b => b.state === 'kept').map(b => b.key),
  }
}

/** FDI teeth of a comma list, in its order, blanks dropped. */
const teethOf = (s: string | null | undefined): string[] => (s ?? '').split(',').map(x => x.trim()).filter(Boolean)

/**
 * The work in one line: "Kroon ×2 (12, 25) + Sild (47–46)". A bridge shows
 * its ends; a kind made more than once, its count. `label` names a work type.
 */
export function itemsLine(items: readonly Pick<WorkItem, 'too' | 'hambad' | 'bridge'>[], label: (too: string) => string = s => s): string {
  const groups = new Map<string, { n: number; teeth: string[] }>()
  for (const it of items) {
    if (!it.too) continue
    const teeth = teethOf(it.hambad)
    const shown = it.bridge && teeth.length > 1 ? [`${teeth[0]}–${teeth[teeth.length - 1]}`] : teeth
    const g = groups.get(it.too) ?? { n: 0, teeth: [] }
    g.n += 1
    g.teeth.push(...shown)
    groups.set(it.too, g)
  }
  return [...groups.entries()]
    .map(([too, g]) => `${label(too)}${g.n > 1 ? ` ×${g.n}` : ''}${g.teeth.length ? ` (${g.teeth.join(', ')})` : ''}`)
    .join(' + ')
}

/** How many teeth the work covers, each once. */
export function teethCount(items: readonly Pick<WorkItem, 'hambad'>[], fallback?: string | null): number {
  const all = items.length > 0 ? items.flatMap(i => teethOf(i.hambad)) : teethOf(fallback)
  return new Set(all).size
}

/** What still blocks step 1 (Continue, "Same teeth & work") and Save: the marked fields. */
export type EditorMissing = 'fromStep' | 'reason' | 'note' | 'clientPrice'

export function editorMissing(missing: readonly ('note' | 'reason' | 'fromStep')[], missingPrice: boolean): EditorMissing[] {
  const order: EditorMissing[] = ['fromStep', 'reason', 'note', 'clientPrice']
  const set = new Set<EditorMissing>([...missing, ...(missingPrice ? ['clientPrice' as const] : [])])
  return order.filter(m => set.has(m))
}

/** May the editor go to `to` from `from`? Back always; forward only with step 1 complete. */
export function mayGo(from: EditorStep, to: EditorStep, missing: readonly EditorMissing[]): boolean {
  return to <= from || missing.length === 0
}
