/**
 * One value of Production details (material, shade, machine) on a job of
 * several items: the items' own values, never a misleading "—" while they
 * have one (test copy 2026-12-01: Material "—" on a crown and a bridge, both
 * zirconia). Pure.
 *
 *   - every item that has one says the same: that value;
 *   - they differ: mixed, with each item's ("Crown 13: Zirconia");
 *   - no item has one: the job's own value, or nothing.
 */
export type ItemsValue =
  | { kind: 'one'; value: string }
  | { kind: 'mixed'; each: { label: string; value: string }[] }
  | { kind: 'none' }

export function itemsValue<T>(
  items: readonly T[],
  pick: (item: T) => string | null | undefined,
  label: (item: T) => string,
  jobValue?: string | null,
): ItemsValue {
  const each = items
    .map(i => ({ label: label(i), value: (pick(i) ?? '').trim() }))
    .filter(x => x.value)
  const distinct = [...new Set(each.map(x => x.value))]
  if (distinct.length === 1) return { kind: 'one', value: distinct[0] }
  if (distinct.length > 1) return { kind: 'mixed', each }
  const own = (jobValue ?? '').trim()
  return own ? { kind: 'one', value: own } : { kind: 'none' }
}

/** Each item's value, for a title: "Crown 13: Zirconia · Bridge 12–21: PMMA". */
export const mixedTitle = (v: ItemsValue): string =>
  v.kind === 'mixed' ? v.each.map(x => `${x.label}: ${x.value}`).join(' · ') : ''
