/** FDI teeth on the chart: rows, arches, spans. Patient view (the patient's right on the left of the screen). */

export const UPPER = [18, 17, 16, 15, 14, 13, 12, 11, 21, 22, 23, 24, 25, 26, 27, 28] as const
export const LOWER = [48, 47, 46, 45, 44, 43, 42, 41, 31, 32, 33, 34, 35, 36, 37, 38] as const
export const ALL_TEETH: readonly number[] = [...UPPER, ...LOWER]

export type Arch = 'upper' | 'lower'
export const archOf = (t: number): Arch => (t >= 31 ? 'lower' : 'upper')
export const rowOf = (arch: Arch): readonly number[] => (arch === 'upper' ? UPPER : LOWER)
export const isTooth = (t: number): boolean => ALL_TEETH.includes(t)

/** Sorted in chart order (upper right → left, then lower right → left), duplicates and non-teeth removed. */
export function chartOrder(teeth: readonly number[]): number[] {
  return [...new Set(teeth)].filter(isTooth).sort((a, b) => ALL_TEETH.indexOf(a) - ALL_TEETH.indexOf(b))
}

/** Every tooth from `a` to `b` along their arch, both included; [] across arches. */
export function span(a: number, b: number): number[] {
  if (archOf(a) !== archOf(b)) return []
  const row = rowOf(archOf(a))
  const [i, j] = [row.indexOf(a), row.indexOf(b)].sort((x, y) => x - y)
  return row.slice(i, j + 1) as number[]
}

/** The teeth grouped by arch, each group closed into one span (first to last). */
export function spansByArch(teeth: readonly number[]): number[][] {
  const out: number[][] = []
  for (const arch of ['upper', 'lower'] as const) {
    const t = chartOrder(teeth).filter(x => archOf(x) === arch)
    if (t.length > 0) out.push(span(t[0], t[t.length - 1]))
  }
  return out
}

/** Are these teeth one unbroken run along one arch? */
export function isContiguous(teeth: readonly number[]): boolean {
  const t = chartOrder(teeth)
  if (t.length === 0) return false
  return span(t[0], t[t.length - 1]).length === t.length
}

export const csv = (teeth: readonly number[]): string => chartOrder(teeth).join(',')
export const parseTeeth = (s: string | null | undefined): number[] =>
  chartOrder((s ?? '').split(',').map(x => Number(x.trim())).filter(n => Number.isInteger(n)))

/** FDI ranges for a label: "13–11, 24–26, 36". */
export function teethLabel(teeth: readonly number[]): string {
  const t = chartOrder(teeth)
  const parts: string[] = []
  let run: number[] = []
  const flush = () => {
    if (run.length === 0) return
    parts.push(run.length >= 3 ? `${run[0]}–${run[run.length - 1]}` : run.join(', '))
    run = []
  }
  for (const x of t) {
    const prev = run[run.length - 1]
    if (prev !== undefined && span(prev, x).length === 2) run.push(x)
    else { flush(); run = [x] }
  }
  flush()
  return parts.join(', ')
}
