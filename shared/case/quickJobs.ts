/**
 * Quick jobs (docs/WORK-STEPS-PLAN.md item O): one click fills the teeth and
 * the items of a common case, for one jaw or both, and stays editable.
 *
 * Each returns what to apply; the editor applies it with applyRestoration and
 * finds the work types, as for anything else. A future suggestion from a scan
 * (item R) returns the same shape.
 */
import type { Arch } from './teeth'
import { archOf, chartOrder, rowOf, span } from './teeth'
import type { CaseSpec } from './types'

export const QUICK_JOBS = [
  'all_on_4', 'all_on_6', 'full_denture', 'partial_denture', 'night_guard', 'splint',
  'surgical_guide', 'wax_up', 'tray', 'smile_design',
] as const
export type QuickJob = (typeof QUICK_JOBS)[number]

export interface QuickStep { teeth: number[]; spec: CaseSpec }

const ALL_ON_4: Record<Arch, number[]> = { upper: [15, 12, 22, 25], lower: [45, 42, 32, 35] }
const ALL_ON_6: Record<Arch, number[]> = { upper: [16, 14, 13, 23, 24, 26], lower: [46, 44, 43, 33, 34, 36] }

/**
 * What a quick job applies on these jaws. `selected` and `missing` are the
 * teeth chosen or marked missing on the chart: a partial denture replaces
 * them, a guide and a wax-up go where they are.
 */
export function quickJobSteps(
  job: QuickJob, arches: readonly Arch[], selected: readonly number[] = [], missing: readonly number[] = [],
  /** The jaw's visible teeth (28 / 32): a full denture, a guard or a tray covers these. Default: all 16. */
  visibleRow: (arch: Arch) => readonly number[] = rowOf,
): QuickStep[] {
  const out: QuickStep[] = []
  for (const arch of arches) {
    const row = rowOf(arch)
    const full = [...visibleRow(arch)]
    const inArch = (list: readonly number[]) => chartOrder(list).filter(t => archOf(t) === arch)
    const chosen = inArch(selected)
    switch (job) {
      case 'all_on_4':
        out.push({ teeth: ALL_ON_4[arch], spec: { restoration: 'bar', implant: { connection: 'multi_unit' } } })
        break
      case 'all_on_6':
        out.push({ teeth: ALL_ON_6[arch], spec: { restoration: 'bar', implant: { connection: 'multi_unit' } } })
        break
      case 'full_denture':
        out.push({ teeth: full, spec: { restoration: 'denture_full' } })
        break
      case 'partial_denture': {
        const teeth = inArch([...chosen, ...missing])
        if (teeth.length > 0) out.push({ teeth, spec: { restoration: 'denture_partial' } })
        break
      }
      case 'night_guard':
        out.push({ teeth: full, spec: { restoration: 'night_guard' } })
        break
      case 'splint':
        out.push({ teeth: full, spec: { restoration: 'splint' } })
        break
      case 'tray':
        out.push({ teeth: full, spec: { restoration: 'tray' } })
        break
      case 'surgical_guide':
        out.push({ teeth: chosen.length > 0 ? chosen : full, spec: { restoration: 'surgical_guide' } })
        break
      case 'wax_up':
        out.push({ teeth: chosen.length > 0 ? chosen : span(row[5], row[10]), spec: { restoration: 'wax_up' } })
        break
      case 'smile_design':
        out.push({ teeth: chosen.length > 0 ? chosen : span(row[3], row[12]), spec: { restoration: 'smile_design' } })
        break
    }
  }
  return out
}

/** Does this quick job need teeth chosen first? (A partial denture replaces chosen or missing teeth.) */
export const quickJobNeedsTeeth = (job: QuickJob): boolean => job === 'partial_denture'

/** The quick jobs that go on teeth the person marks, not on a jaw they pick. */
const ON_TEETH: ReadonlySet<QuickJob> = new Set<QuickJob>(['partial_denture', 'surgical_guide', 'wax_up'])

/**
 * How a quick job's tile asks where: 'jaw' offers Upper / Lower / Both in the
 * tile; 'teeth' is one button that goes on the teeth selected on the chart
 * (a partial denture: or marked missing), in their jaws (quickJobArches).
 */
export const quickJobAsks = (job: QuickJob): 'jaw' | 'teeth' => (ON_TEETH.has(job) ? 'teeth' : 'jaw')

/** The jaws a 'teeth' quick job goes on: those of the selected teeth (a partial denture: and the missing ones). None: it cannot start yet. */
export function quickJobArches(job: QuickJob, selected: readonly number[], missing: readonly number[]): Arch[] {
  const teeth = quickJobNeedsTeeth(job) ? [...selected, ...missing] : [...selected]
  return (['upper', 'lower'] as Arch[]).filter(a => teeth.some(t => archOf(t) === a))
}
