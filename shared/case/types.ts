/**
 * The case: what a job is made of, tooth by tooth (docs/ADD-JOB-PLAN.md §1).
 *
 * A case item IS a work item (`jobs.work_items`), with more said about it. The
 * fields here are optional and additive: everything that reads work items
 * today (pricing, payroll, step pay, invoices, Network accept) keeps reading
 * them, and an item written before 2.3.2 is still a valid case item.
 */

/** What is made. The order is the order the type picker offers them in. */
export const RESTORATIONS = [
  'crown', 'partial_crown', 'inlay', 'onlay', 'veneer', 'temporary',
  'bridge', 'implant_crown', 'implant_bridge', 'bar', 'framework',
  'night_guard', 'splint', 'surgical_guide', 'tray',
  'denture_full', 'denture_partial',
  'wax_up', 'smile_design', 'other',
] as const
export type Restoration = (typeof RESTORATIONS)[number]
export const isRestoration = (v: unknown): v is Restoration => (RESTORATIONS as readonly unknown[]).includes(v)

/** The brushes of the icon rail (CEREC's categories). */
export const CATEGORIES = ['single', 'bridge', 'implant', 'bar', 'guard', 'denture'] as const
export type Category = (typeof CATEGORIES)[number]

export const CATEGORY_OF: Record<Restoration, Category> = {
  crown: 'single', partial_crown: 'single', inlay: 'single', onlay: 'single', veneer: 'single', temporary: 'single',
  wax_up: 'single', smile_design: 'single', other: 'single',
  bridge: 'bridge',
  implant_crown: 'implant', implant_bridge: 'implant',
  bar: 'bar', framework: 'bar',
  night_guard: 'guard', splint: 'guard', surgical_guide: 'guard', tray: 'guard',
  denture_full: 'denture', denture_partial: 'denture',
}

export const RESTORATIONS_OF: Record<Category, readonly Restoration[]> = {
  single: ['crown', 'partial_crown', 'inlay', 'onlay', 'veneer', 'temporary', 'wax_up', 'smile_design', 'other'],
  bridge: ['bridge'],
  implant: ['implant_crown', 'implant_bridge'],
  bar: ['bar'],
  guard: ['night_guard', 'splint', 'surgical_guide', 'tray'],
  denture: ['denture_full', 'denture_partial'],
}

/**
 * Appliances lie OVER the teeth instead of replacing one: a night guard, a
 * splint, a surgical guide, a tray, a smile design or a wax-up. They do not
 * take a tooth away from another item (one tooth, one restoration is about
 * restorations).
 */
export const OVERLAY: ReadonlySet<Restoration> = new Set(['night_guard', 'splint', 'surgical_guide', 'tray', 'smile_design', 'wax_up'])

/**
 * A framework (a bar) lies UNDER the items made on it (docs/PLAN-FRAMEWORK.md
 * §4.3): it takes no tooth away from them and is never a tooth's owner. Its
 * teeth are the union of its items' teeth (shared/case/framework.ts).
 */
export const UNDER: ReadonlySet<Restoration> = new Set(['framework'])

/** Lies over (OVERLAY) or under (UNDER) the teeth: takes no tooth from another item. */
export const takesNoTooth = (r: Restoration): boolean => OVERLAY.has(r) || UNDER.has(r)

/** Made for a whole jaw: the teeth are the jaw's, whichever were selected. */
export const WHOLE_ARCH: ReadonlySet<Restoration> = new Set(['night_guard', 'splint', 'tray', 'denture_full'])

/** Several teeth joined in one piece. */
export const JOINED: ReadonlySet<Restoration> = new Set(['bridge', 'implant_bridge', 'bar'])

export const METHODS = ['milled', 'printed', 'pressed', 'layered', 'cast'] as const
export type Method = (typeof METHODS)[number]
export const isMethod = (v: unknown): v is Method => (METHODS as readonly unknown[]).includes(v)

/** How the restoration sits on an implant. */
export const CONNECTIONS = ['screw_crown', 'abutment_ti', 'abutment_zr', 'ti_base', 'multi_unit'] as const
export type Connection = (typeof CONNECTIONS)[number]
/** Screw-retained: the screw channel opens through the restoration (an icon on the chart). */
export const SCREW_ACCESS: ReadonlySet<Connection> = new Set(['screw_crown', 'ti_base', 'multi_unit'])

/** One implant: everything optional, so a doctor can say as much as is known. */
export interface ImplantSpec {
  /** Catalog id of the system, or null for free text in manufacturer / line. */
  systemId?: string | null
  manufacturer?: string
  line?: string
  /** Platform or diameter, e.g. "RC", "4.1", "NP 3.5". */
  platform?: string
  connection?: Connection | null
  /** A connection the list does not have, as typed ("Other...", 2.4.2); `connection` is then null. */
  connectionOther?: string
  /** Ti base maker (Ti base hybrid). */
  tiBase?: string
  scanBody?: string
}

export interface Shade {
  base?: string
  incisal?: string
  cervical?: string
}

export const CONNECTORS = ['anatomic', 'intersection'] as const
export type Connector = (typeof CONNECTORS)[number]

/**
 * The fields a case item adds to a work item. All optional: absent means what
 * every work item before 2.3.2 meant.
 */
export interface CaseFields {
  restoration?: Restoration
  /** Pontic teeth of a bridge (CSV FDI, as `implantaadid`), a subset of `hambad`. */
  pontics?: string
  cantilever?: boolean
  connector?: Connector
  /** The catalog entry; `materjal` keeps the label. */
  materialId?: string | null
  method?: Method | null
  /** A method the list does not have, as typed ("Other...", 2.4.2); `method` is then null. */
  methodOther?: string
  shade?: Shade
  /** Per tooth (FDI as a string). */
  implantSpecs?: Record<string, ImplantSpec>
  /** Biogeneric individual / copy / copy & mirror, or free text. */
  designMode?: string | null
  /**
   * The item's OWN stump shade, glaze and texture. Absent: the job's
   * (`kondivarv` and the description), "Same for all items" in the item
   * editor's More.
   */
  finish?: Finish
  /**
   * The settings this item keeps as its own (Kevin, 2026-11-30): with several
   * items, shade, material, method and machine are "Same for all items" by
   * default, and an edit reaches every item of the same kind that shares it.
   * A field listed here is this item's alone.
   */
  own?: SharedField[]
  /**
   * The earlier work this item replaces (the patient's history in Add Job,
   * "Replace the existing crown?"): which job and item, on which teeth. Only
   * what the person confirmed; optional, so an older build ignores it.
   */
  replaces?: ReplacedWork[]
  /**
   * This item is a framework (a bar) under other items of the same job
   * (docs/PLAN-FRAMEWORK.md §4.2). The link lives only here: the items on
   * the bar carry no key back. An older build reads the bar as an ordinary
   * item of its work type and keeps this key when it saves.
   */
  framework?: FrameworkLink
}

/** A bar's items: the ids of the job's own items on it, in the case's order. */
export interface FrameworkLink {
  on: string[]
}

/** One earlier piece of work an item replaces: the job and its item, the teeth, what it was. */
export interface ReplacedWork {
  jobId: string
  itemId: string
  teeth: number[]
  restoration: Restoration
  /** The job's code when it was linked (shown as "Replaces crown from TF-26-0003"). */
  jobCode?: string | null
}

/**
 * Stump shade (VITA ND code or free text), glaze and texture (the stored
 * words of the wizard's lists): the job's, or an item's own.
 */
export interface Finish {
  dieShade?: string | null
  glaze?: string | null
  texture?: string | null
}

/** A case item: the work-item fields the case reads, plus CaseFields. */
export interface CaseItem extends CaseFields {
  id: string
  too: string
  hambad: string
  bridge?: boolean
  materjal?: string
  masina?: string
  implantaadid?: string
  valikud?: Record<string, string[]>
  valikuTegijad?: Record<string, string | null>
  kruvi?: string
  kruvid?: Record<string, string>
  note?: string
  designed_by?: string | null
  disain_hambad?: string
}

/** The whole case being edited: the items, and the teeth marked missing. */
export interface CaseState {
  items: CaseItem[]
  missing: number[]
}

/** What the type / material / implant panel sets, before it is applied to teeth. */
export interface CaseSpec {
  restoration: Restoration
  too?: string
  materialId?: string | null
  materjal?: string
  method?: Method | null
  methodOther?: string
  shade?: Shade
  masina?: string
  connector?: Connector
  cantilever?: boolean
  /** Applied to every implant tooth of the item. */
  implant?: ImplantSpec
  designMode?: string | null
  note?: string
  valikud?: Record<string, string[]>
}

/** `jobs.case_meta` (sql/157). */
export interface CaseMeta {
  missing?: number[]
}

/** Colours for case items, in order; each tells apart from the others and reads white text (≥ 4.5:1). */
export const ITEM_COLORS = ['#6d4fd8', '#b8580f', '#2563c4', '#0f7a5c', '#c0336d', '#7a5b18', '#0b7487', '#9b3fa8'] as const

/** The item settings that are "Same for all items" unless an item keeps its own (CaseFields.own). */
export const SHARED_FIELDS = ['shade', 'material', 'method', 'machine'] as const
export type SharedField = (typeof SHARED_FIELDS)[number]
