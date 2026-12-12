/**
 * The clinic's case lists (2.4.3, Kevin 2026-12-03): materials, implant
 * systems (with their platforms), connections, Ti bases, scan bodies, methods,
 * design modes and machines, each the clinic's own: added, edited, hidden and
 * put in order in Settings -> Case setup. Wivo's built-in lists are the
 * catalogue a clinic adds from (DEFAULT_CATALOG). Pure.
 *
 * Where they live (no new column, so an older build's read never fails):
 *   clinic_settings.pricing.caseCatalog   every list, hidden entries included
 *                                         (`archived`), in the clinic's order
 *   clinic_settings.materials             the shown materials' names, in order:
 *                                         Settings -> Materials, the job page's
 *                                         buttons, the price rows and stock of
 *                                         older builds read it
 *   clinic_settings.machines              the same for machines
 *
 * ONE materials list: Settings -> Materials and Case setup show and edit the
 * same entries; this build writes the catalog and the column together. An
 * older build writes only one of them, so the column as this build last wrote
 * it is kept beside the catalog (`listed`) and `mergeColumn` reads what the
 * older build changed since: a name added there is shown, a name taken off
 * there is hidden (never deleted), a name changed in place is the same entry
 * renamed. The database keeps `listed` and the new lists when an older build
 * writes `pricing` without them (sql/189, clinic_settings_keep_case_lists).
 *
 * Old jobs keep what they stored. An item stores a material's id and label, a
 * built-in key or the typed words; a hidden entry is still found by its id and
 * shown as chosen (editorLists adds Wivo's catalogue, hidden, for old jobs that
 * chose from it before the clinic had its own list).
 */
import {
  DEFAULT_CATALOG, DESIGN_MODES, MATERIAL_CATEGORIES, guessCategory, materialLabel, newCatalogId, normaliseCatalog, systemLabel,
  type CaseCatalog, type ImplantSystem, type ListOption, type MaterialCategory, type MaterialEntry, type NamedPart,
} from './catalog'
import { CONNECTIONS, METHODS, type Connection, type Method } from './types'
import { connectionLabel, methodLabel } from './labels'
import { t } from '../i18n'

export type SimpleListKind = 'connections' | 'methods' | 'designModes' | 'machines'
export type CatalogueKind = 'materials' | 'implantSystems' | 'tiBases' | 'scanBodies'
/** Every list a typed "Other..." value can be added to; a platform belongs to an implant system. */
export type ListKind = CatalogueKind | SimpleListKind | 'platforms'

const same = (a: string, b: string): boolean => a.trim().toLowerCase() === b.trim().toLowerCase()
const dedupe = (names: readonly string[]): string[] =>
  names.map(n => (typeof n === 'string' ? n.trim() : '')).filter((n, i, a) => n && a.findIndex(x => same(x, n)) === i)
const shown = <T extends { archived?: boolean }>(e: T): T => {
  if (!e.archived) return e
  const { archived: _gone, ...rest } = e
  return rest as T
}
const hidden = <T extends { archived?: boolean }>(e: T): T => (e.archived ? e : { ...e, archived: true })

/** "Straumann CARES Mono Scanbody": what an item stores for a Ti base or scan body. */
export const partLabel = (p: Pick<NamedPart, 'manufacturer' | 'name'>): string => [p.manufacturer, p.name].filter(Boolean).join(' ')

// ─── Simple lists: built-in keys and the clinic's own words ─────────────────

const BUILT_IN: Record<Exclude<SimpleListKind, 'machines'>, readonly string[]> = {
  connections: CONNECTIONS, methods: METHODS, designModes: DESIGN_MODES,
}
const DESIGN_MODE_KEY = { individual: 'caseEditor.designIndividual', copy: 'caseEditor.designCopy', copy_mirror: 'caseEditor.designCopyMirror' } as const

/** Is this entry one of Wivo's (its id the stored key)? Machines have none. */
export const isBuiltIn = (kind: SimpleListKind, o: ListOption): boolean =>
  kind !== 'machines' && !o.label && BUILT_IN[kind].includes(o.id)

/** The words for an entry: the app's for a built-in, the clinic's own otherwise. */
export function optionLabel(kind: SimpleListKind, o: ListOption): string {
  if (o.label) return o.label
  if (kind === 'connections' && (CONNECTIONS as readonly string[]).includes(o.id)) return connectionLabel(o.id as Connection)
  if (kind === 'methods' && (METHODS as readonly string[]).includes(o.id)) return methodLabel(o.id as Method)
  if (kind === 'designModes' && o.id in DESIGN_MODE_KEY) return t(DESIGN_MODE_KEY[o.id as keyof typeof DESIGN_MODE_KEY])
  return o.id
}

/** What an item stores for an entry: a built-in's key, else the clinic's words (the "Other..." value). */
export const optionValue = (kind: SimpleListKind, o: ListOption): string => (isBuiltIn(kind, o) ? o.id : (o.label ?? o.id))

/**
 * A saved simple list made whole: every built-in once (one the saved list lacks,
 * a new one in a later Wivo, comes last, shown), an entry of the clinic's only
 * with its words.
 */
export function settleOptions(kind: Exclude<SimpleListKind, 'machines'>, saved: readonly ListOption[]): ListOption[] {
  const out = saved.filter(o => o.label || BUILT_IN[kind].includes(o.id))
  for (const id of BUILT_IN[kind]) if (!out.some(o => o.id === id && !o.label)) out.push({ id })
  return out
}

// ─── One list with an older build's column ──────────────────────────────────

export interface ColumnOps<T> {
  id: (e: T) => string
  label: (e: T) => string
  /** An entry for a name only the column has. */
  make: (name: string, taken: Set<string>) => T
  /** The same entry under the name the column now gives it. */
  relabel: (e: T, name: string) => T
  /** Wivo's catalogue entry as it came, never chosen nor changed by the clinic. */
  untouched?: (e: T) => boolean
}

/**
 * The clinic's list from its saved entries and the column an older build may
 * have changed since `listed` (the column as this build last wrote it):
 *  - nothing saved: the column's names, in order (each its entry);
 *  - saved, never written by this build (2.4.x's Case setup): the column's
 *    names first, shown, each on the saved entry of that name if there is one;
 *    then the other saved entries as they were, except Wivo's catalogue
 *    entries as they came, which are kept hidden (Case setup froze them on its
 *    first save; the clinic never chose them);
 *  - written by this build: the saved entries in order; a name the column
 *    gained since is shown (its entry, or a new one at the end), a name it lost
 *    hidden; one name changed in place renames that entry.
 * Every name the column has ends up with a shown entry. Nothing is deleted.
 */
export function mergeColumn<T extends { archived?: boolean }>(
  entries: readonly T[] | null, column: readonly string[], listed: readonly string[] | null | undefined, ops: ColumnOps<T>,
): T[] {
  const names = dedupe(column)
  const taken = new Set((entries ?? []).map(ops.id))
  const make = (n: string): T => { const e = ops.make(n, taken); taken.add(ops.id(e)); return e }
  const at = (list: readonly T[], n: string): number => list.findIndex(e => same(ops.label(e), n))
  if (!entries) return names.map(make)
  const out = [...entries]
  if (!listed) {
    const first: T[] = []
    for (const n of names) {
      const i = at(out, n)
      first.push(i >= 0 ? shown(out.splice(i, 1)[0]) : make(n))
    }
    return [...first, ...out.map(e => (ops.untouched?.(e) ? hidden(e) : e))]
  }
  const before = dedupe(listed)
  let removed = before.filter(n => !names.some(x => same(x, n)))
  let added = names.filter(n => !before.some(x => same(x, n)))
  // One name changed in place (Settings -> Materials' rename in an older build): the same entry, renamed.
  if (removed.length === 1 && added.length === 1 && before.length === names.length
      && before.findIndex(n => same(n, removed[0])) === names.findIndex(n => same(n, added[0]))) {
    const i = at(out, removed[0])
    if (i >= 0 && at(out, added[0]) < 0) {
      out[i] = shown(ops.relabel(out[i], added[0]))
      removed = []; added = []
    }
  }
  for (const n of removed) {
    for (let i = 0; i < out.length; i++) if (same(ops.label(out[i]), n)) out[i] = hidden(out[i])
  }
  for (const n of added) {
    const i = at(out, n)
    if (i >= 0) out[i] = shown(out[i]); else out.push(make(n))
  }
  for (const n of names) if (at(out, n) < 0) out.push(make(n))
  return out
}

/** The shown entries' names, in order, once each: what the column holds. */
export const columnOf = <T extends { archived?: boolean }>(entries: readonly T[], label: (e: T) => string): string[] =>
  dedupe(entries.filter(e => !e.archived).map(label))

const sameMethods = (a: readonly string[], b: readonly string[]): boolean => a.length === b.length && a.every(x => b.includes(x))

/** A material for a name on the clinic's list: Wivo's entry of that name keeps its id, kind and methods (as 2.4.2). */
export function materialFromName(name: string, taken: Set<string>): MaterialEntry {
  const hit = DEFAULT_CATALOG.materials.find(m => same(materialLabel(m), name))
  if (hit && !taken.has(hit.id)) return { ...hit, manufacturer: '', product: name }
  let id = `clinic:${name}`
  for (let n = 2; taken.has(id); n++) id = `clinic:${name} ${n}`
  return { id, manufacturer: '', product: name, category: hit?.category ?? guessCategory(name), methods: hit ? [...hit.methods] : [] }
}

export const MATERIAL_OPS: ColumnOps<MaterialEntry> = {
  id: e => e.id,
  label: materialLabel,
  make: materialFromName,
  relabel: (e, name) => ({ ...e, manufacturer: '', product: name }),
  untouched: e => {
    const d = DEFAULT_CATALOG.materials.find(m => m.id === e.id)
    return !!d && d.manufacturer === e.manufacturer && d.product === e.product && d.category === e.category
      && sameMethods(d.methods, e.methods) && !e.stockItemId
  },
}

export const MACHINE_OPS: ColumnOps<ListOption> = {
  id: o => o.id,
  label: o => o.label ?? o.id,
  make: (name, taken) => ({ id: newCatalogId(`machine ${name}`, [...taken]), label: name }),
  relabel: (o, name) => ({ ...o, label: name }),
}

/**
 * Every case list of the clinic, as Settings -> Case setup shows it: hidden
 * entries included, in the clinic's order. `saved` is clinic_settings.pricing
 * .caseCatalog (undefined: never saved), the columns are `materials` and
 * `machines`.
 */
export function clinicLists(saved: Partial<CaseCatalog> | undefined, materialsColumn: readonly string[], machinesColumn: readonly string[]): CaseCatalog {
  const base = normaliseCatalog(saved)
  const listed = base.listed
  const machinesSaved = !!saved && Array.isArray(saved.machines) && Array.isArray(listed?.machines)
  return {
    ...base,
    materials: mergeColumn(saved ? base.materials : null, materialsColumn, listed?.materials, MATERIAL_OPS),
    machines: mergeColumn(machinesSaved ? base.machines : null, machinesColumn, machinesSaved ? listed?.machines : null, MACHINE_OPS),
    connections: settleOptions('connections', base.connections),
    methods: settleOptions('methods', base.methods),
    designModes: settleOptions('designModes', base.designModes),
  }
}

/**
 * What the case editor reads: the clinic's lists, its materials marked as its
 * own, and Wivo's catalogue entries it does not have added HIDDEN, so an old
 * job that chose one shows it as chosen; nothing hidden is offered.
 */
export function editorLists(lists: CaseCatalog): CaseCatalog {
  const extra = <T extends { id: string; archived?: boolean }>(own: readonly T[], all: readonly T[], label: (e: T) => string): T[] =>
    all.filter(c => !own.some(o => o.id === c.id || same(label(o), label(c)))).map(c => hidden(c))
  return {
    ...lists,
    materials: [
      ...lists.materials.map(m => ({ ...m, source: 'clinic' as const })),
      ...extra(lists.materials, DEFAULT_CATALOG.materials, materialLabel).map(m => ({ ...m, source: 'catalogue' as const })),
    ],
    implantSystems: [...lists.implantSystems, ...extra(lists.implantSystems, DEFAULT_CATALOG.implantSystems, systemLabel)],
    tiBases: [...lists.tiBases, ...extra(lists.tiBases, DEFAULT_CATALOG.tiBases, partLabel)],
    scanBodies: [...lists.scanBodies, ...extra(lists.scanBodies, DEFAULT_CATALOG.scanBodies, partLabel)],
  }
}

/** What is saved: the catalog (with `listed`) and the two columns older builds read. */
export function forStorage(lists: CaseCatalog): { caseCatalog: CaseCatalog; materials: string[]; machines: string[] } {
  const materials = columnOf(lists.materials, materialLabel)
  const machines = columnOf(lists.machines, MACHINE_OPS.label)
  return {
    caseCatalog: {
      ...lists,
      materials: lists.materials.map(({ source: _never, ...m }) => m),
      listed: { materials, machines },
    },
    materials,
    machines,
  }
}

// ─── Changes ────────────────────────────────────────────────────────────────

type Entry = MaterialEntry | ImplantSystem | NamedPart | ListOption

/** The entries of one list, by kind (a platform's list is its system's). */
export const entriesOf = (lists: CaseCatalog, kind: Exclude<ListKind, 'platforms'>): readonly Entry[] => lists[kind]

/** One entry moved up (-1) or down (+1) among the entries shown with it; the hidden ones keep their places. */
export function moveEntry<T extends { id: string }>(list: readonly T[], id: string, delta: -1 | 1, among?: (e: T) => boolean): T[] {
  const visible = list.filter(e => !among || among(e) || e.id === id)
  const i = visible.findIndex(e => e.id === id)
  const j = i + delta
  if (i < 0 || j < 0 || j >= visible.length) return [...list]
  const out = [...list]
  const a = out.findIndex(e => e.id === id)
  const b = out.findIndex(e => e.id === visible[j].id)
  ;[out[a], out[b]] = [out[b], out[a]]
  return out
}

const labelOf = (kind: Exclude<ListKind, 'platforms'>, e: Entry): string =>
  kind === 'materials' ? materialLabel(e as MaterialEntry)
    : kind === 'implantSystems' ? systemLabel(e as ImplantSystem)
      : kind === 'tiBases' || kind === 'scanBodies' ? partLabel(e as NamedPart)
        : optionLabel(kind, e as ListOption)

/**
 * Is a typed value already offered: one of the list's SHOWN entries (a hidden
 * one is offered to be shown again)? A platform: of that system; without a
 * system on the list there is nowhere to add it.
 */
export function onList(lists: CaseCatalog, kind: ListKind, value: string, systemId?: string | null): boolean {
  const v = value.trim()
  if (!v) return true
  if (kind === 'platforms') {
    const s = lists.implantSystems.find(x => x.id === systemId && !x.archived)
    return !s || s.platforms.some(p => same(p, v))
  }
  const simple = kind === 'connections' || kind === 'methods' || kind === 'designModes' || kind === 'machines'
  return entriesOf(lists, kind).some(e => !e.archived
    && (same(labelOf(kind, e), v) || (simple && optionValue(kind, e as ListOption) === v)))
}

/**
 * "Add to your list?" after a value typed under "Other...": the list with it
 * (an entry of that name that is hidden is shown again; Wivo's catalogue entry
 * of that name is taken whole), and the entry's id. Null: nothing to add.
 */
export function addToList(lists: CaseCatalog, kind: ListKind, value: string, systemId?: string | null): { lists: CaseCatalog; id: string } | null {
  const v = value.trim().replace(/\s+/g, ' ')
  if (!v) return null
  if (kind === 'platforms') {
    const s = lists.implantSystems.find(x => x.id === systemId)
    if (!s) return null
    if (s.platforms.some(p => same(p, v))) return { lists, id: s.id }
    return { lists: { ...lists, implantSystems: lists.implantSystems.map(x => (x.id === s.id ? { ...x, platforms: [...x.platforms, v] } : x)) }, id: s.id }
  }
  const list = entriesOf(lists, kind) as Entry[]
  const i = list.findIndex(e => same(labelOf(kind, e), v))
  if (i >= 0) {
    const next = list.map((e, j) => (j === i ? shown(e) : e))
    return { lists: { ...lists, [kind]: next }, id: list[i].id }
  }
  const taken = list.map(e => e.id)
  let entry: Entry
  if (kind === 'materials') entry = materialFromName(v, new Set(taken))
  else if (kind === 'implantSystems') {
    const hit = DEFAULT_CATALOG.implantSystems.find(s => same(systemLabel(s), v) && !taken.includes(s.id))
    entry = hit ? { ...hit } : { id: newCatalogId(v, taken), manufacturer: '', line: v, platforms: [] }
  } else if (kind === 'tiBases' || kind === 'scanBodies') {
    const hit = DEFAULT_CATALOG[kind].find(p => same(partLabel(p), v) && !taken.includes(p.id))
    entry = hit ? { ...hit } : { id: newCatalogId(v, taken), manufacturer: '', name: v }
  } else {
    entry = { id: newCatalogId(`${kind === 'machines' ? 'machine' : 'own'} ${v}`, taken), label: v }
  }
  return { lists: { ...lists, [kind]: [...list, entry] }, id: entry.id }
}

// ─── Wivo's catalogue ───────────────────────────────────────────────────────

export interface CatalogueGroup<T> { key: string; label: string; entries: T[] }

/** Wivo's catalogue of one kind, grouped: materials by kind, the rest by maker. */
export function catalogueGroups(kind: CatalogueKind, kindLabel: (c: MaterialCategory) => string): CatalogueGroup<Entry>[] {
  if (kind === 'materials') {
    return MATERIAL_CATEGORIES
      .map(c => ({ key: c, label: kindLabel(c), entries: DEFAULT_CATALOG.materials.filter(m => m.category === c) as Entry[] }))
      .filter(g => g.entries.length > 0)
  }
  const all = DEFAULT_CATALOG[kind] as (ImplantSystem | NamedPart)[]
  const makers = [...new Set(all.map(e => e.manufacturer))]
  return makers.map(m => ({ key: m, label: m, entries: all.filter(e => e.manufacturer === m) as Entry[] }))
}

/** Where a catalogue entry is in the clinic's list: shown, hidden or not there. */
export function catalogueState(lists: CaseCatalog, kind: CatalogueKind, entry: Entry): 'shown' | 'hidden' | null {
  const own = (entriesOf(lists, kind) as Entry[]).find(e => e.id === entry.id || same(labelOf(kind, e), labelOf(kind, entry)))
  return own ? (own.archived ? 'hidden' : 'shown') : null
}

/** One click in "Add from Wivo catalogue": the entry added at the end, or shown again where it is. */
export function addFromCatalogue(lists: CaseCatalog, kind: CatalogueKind, id: string): CaseCatalog {
  const entry = (DEFAULT_CATALOG[kind] as Entry[]).find(e => e.id === id)
  if (!entry) return lists
  const list = entriesOf(lists, kind) as Entry[]
  const i = list.findIndex(e => e.id === entry.id || same(labelOf(kind, e), labelOf(kind, entry)))
  if (i >= 0) return { ...lists, [kind]: list.map((e, j) => (j === i ? shown(e) : e)) }
  return { ...lists, [kind]: [...list, { ...entry }] }
}
