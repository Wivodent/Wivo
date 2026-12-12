// GENERATED — DO NOT EDIT. A copy of shared/network/order.ts for the Edge Functions
// (supabase/functions/README.md: a deploy may not bundle imports from outside supabase/).
// Regenerate:  node scripts/copy-shared-to-functions.mjs   (generatedCopy.test.ts checks it).

/**
 * "Wivo order", version 1 (docs/WIVO-ORDER-FORMAT.md): what an outside client
 * sends a clinic through the Network. The client's form, the clinic's Edge
 * Function and the clinic's database (client_new_order, sql/138) all read it
 * the same way; this file is the form's and the function's check, the
 * database repeats the essentials.
 *
 * NO PATIENT RECORD: the patient is the orderer's own reference, at most 40
 * characters. No name field, no personal code, no birth date, no medical card.
 */

export const ORDER_FORMAT = 'wivo-order'
/** Version 1, as every clinic before sql/141 accepts it. */
export const ORDER_VERSION = 1
/** The versions this code reads and writes. A clinic says the highest it takes in its catalogue (`order_version`). */
export const ORDER_VERSIONS = [1, 2, 3, 4] as const

export interface WivoOrderV1 {
  format: typeof ORDER_FORMAT
  version: 1
  /** A work type from the clinic's catalogue, by its name there. */
  work_type: string
  /** FDI tooth numbers, comma-separated ("11,21"); empty for work with no teeth. */
  teeth: string
  /** Group key → option ids, from the catalogue's groups for this work type. */
  options: Record<string, string[]>
  shade: string | null
  /** The date the client needs it by, YYYY-MM-DD. */
  due: string | null
  /** The orderer's own reference for the patient. Never a name. */
  patient_ref: string
  notes: string | null
}

/** Screw / abutment references: one for every implant, and the implants that differ. As WorkItem.kruvi / kruvid. */
export interface OrderAbutment {
  all: string | null
  /** FDI → code, for implants whose code differs from `all`. */
  teeth: Record<string, string>
}

/**
 * Version 2 (sql/141): version 1 plus where the implants are and what sits on
 * them. A bridge's pontics are its teeth that are not implants; they are not
 * a field of their own, so the two can never disagree.
 */
export interface WivoOrderV2 extends Omit<WivoOrderV1, 'version'> {
  version: 2
  /** FDI numbers among `teeth` that sit on an implant, comma-separated; "" for none. */
  implants: string
  abutment: OrderAbutment | null
  /**
   * "Other / custom request" (sql/153): not from the catalogue. `work_type` is
   * the client's own title, `notes` what is wanted; the clinic quotes a price
   * and the work starts once the client approves it.
   */
  custom?: boolean
}

/**
 * One item of a case order (version 3, sql/158): what the new-job form's case
 * item says, as a client can say it. The kind of restoration and the pontics
 * are the case's (shared/case); a bridge's abutments are its teeth that are not
 * pontics.
 */
export interface OrderItemV3 {
  work_type: string
  teeth: string
  options: Record<string, string[]>
  /** FDI numbers among `teeth` on an implant; "" for none. */
  implants: string
  abutment: OrderAbutment | null
  restoration?: string | null
  /** FDI numbers among `teeth` that are pontics. */
  pontics?: string
  shade?: string | null
  material?: string | null
  note?: string | null
}

/**
 * Version 3 (sql/158): a whole case: 1 to 20 items, each a work type from
 * the catalogue with its teeth; the shade, due date, patient reference and
 * notes are the order's. Still no patient record.
 */
export interface WivoOrderV3 {
  format: typeof ORDER_FORMAT
  version: 3
  items: OrderItemV3[]
  shade: string | null
  due: string | null
  patient_ref: string
  notes: string | null
}

/**
 * An item of version 4 (sql/191, docs/PLAN-FRAMEWORK.md §11): version 3's
 * item, which may be a shared framework (a bar) under other items of the
 * order, named by their place in it (0-based). The bar's work type is a
 * catalogue entry marked `framework`, its teeth the union of its items',
 * its restoration 'framework'.
 */
export interface OrderItemV4 extends OrderItemV3 {
  framework?: { on: number[] }
}

/** Version 4 (sql/191): version 3, whose items may be a shared bar (`framework`). Still no patient record. */
export interface WivoOrderV4 extends Omit<WivoOrderV3, 'version' | 'items'> {
  version: 4
  items: OrderItemV4[]
}

export type WivoOrder = WivoOrderV1 | WivoOrderV2 | WivoOrderV3 | WivoOrderV4

/** A case order: version 3, or 4 with shared bars. */
export const isCaseOrder = (o: Pick<WivoOrder, 'version'> | null | undefined): o is WivoOrderV3 | WivoOrderV4 =>
  !!o && (o.version === 3 || o.version === 4)

/**
 * Every order as items: a v3 order's own, a v1 / v2 order as its one item.
 * What the clinic's screens and the price read, so they read any version alike.
 */
export function orderItems(o: WivoOrder): OrderItemV4[] {
  if (o.version === 3 || o.version === 4) return o.items
  return [{
    work_type: o.work_type, teeth: o.teeth, options: o.options ?? {},
    implants: o.version === 2 ? o.implants ?? '' : '', abutment: o.version === 2 ? o.abutment ?? null : null,
  }]
}

/** The implants an order names (none in version 1). */
export const orderImplants = (o: Pick<WivoOrder, 'version'> & { implants?: string; items?: OrderItemV3[] }): string =>
  o.version === 2 ? o.implants ?? '' : o.version === 3 || o.version === 4 ? (o.items ?? []).map(i => i.implants).filter(Boolean).join(',') : ''

/** A work type as the clinic shows it to a client (client_catalog). */
export interface CatalogueItem {
  name: string
  teeth: 'tooth' | 'arch' | 'none'
  /** An option's price: only when this client sees prices and the type has one (sql/153), this client's own amount. */
  groups: { key: string; name: string; multi: boolean; options: { id: string; name: string; price?: number; unit?: 'too' | 'hammas' }[] }[]
  /** Only when the owner lets this client see prices: this client's own (sql/153: its discount or own price). */
  price?: number | null
  unit?: 'too' | 'hammas'
  /** sql/153: how the price shows — the price, "from" it, or "on request" (none; the clinic quotes). Absent: as `price`. */
  price_form?: 'exact' | 'from' | 'request'
  /**
   * The type's own words, as the clinic set them (sql/141): the phone reads
   * from them what the new-job form reads (shared/wizard/workTypeRules: built
   * on implants, a bridge, a screw/abutment). Absent from a clinic before 141.
   */
  liik?: 'single' | 'bridge' | 'arch' | 'none' | null
  hambaviis?: 'tooth' | 'arch' | 'none' | null
  katalog?: string | null
  match?: string[] | null
  /** The highest order version this clinic takes (sql/141: 2, sql/158: 3, sql/191: 4). Absent: 1. */
  order_version?: number
  /**
   * sql/191: a framework type (a shared bar under other items, its work type
   * marked `raam`): in a version-4 order it is an item with `framework`.
   */
  framework?: boolean
  /** sql/191: the option the framework type stands for (`raamValik`): picking it on an item makes a bar of this type. */
  framework_option?: string
  /** sql/195: the bar is priced per implant that carries it (the distinct implants of its items); `unit` then says 'hammas'. */
  framework_unit?: 'implant'
  /** The clinic's tooth chart (Settings → Case setup, sql/158): 28 or 32 teeth. Absent: 28. */
  tooth_chart?: 28 | 32
}

export const LIMITS = { workType: 120, teeth: 200, shade: 20, patientRef: 40, notes: 2000, optionId: 80, options: 20, abutment: 60, items: 20, material: 80, itemNote: 500 } as const

/** The kinds a v3 item may name (shared/case RESTORATIONS; repeated: this file has no imports, for the Edge Functions). */
export const ORDER_RESTORATIONS = [
  'crown', 'partial_crown', 'inlay', 'onlay', 'veneer', 'temporary', 'bridge', 'implant_crown', 'implant_bridge', 'bar',
  'night_guard', 'splint', 'surgical_guide', 'tray', 'denture_full', 'denture_partial', 'wax_up', 'smile_design', 'other',
] as const

const FDI = /^(?:[1-8][1-8])(?:,[1-8][1-8])*$/
const DATE = /^\d{4}-\d{2}-\d{2}$/
const OPTION_ID = /^[a-z0-9]+(-[a-z0-9]+)*$/
const KEYS_V1 = ['format', 'version', 'work_type', 'teeth', 'options', 'shade', 'due', 'patient_ref', 'notes']
const KEYS: Record<number, Set<string>> = {
  1: new Set(KEYS_V1), 2: new Set([...KEYS_V1, 'implants', 'abutment', 'custom']),
  3: new Set(['format', 'version', 'items', 'shade', 'due', 'patient_ref', 'notes']),
  4: new Set(['format', 'version', 'items', 'shade', 'due', 'patient_ref', 'notes']),
}
const ITEM_KEYS = new Set(['work_type', 'teeth', 'options', 'implants', 'abutment', 'restoration', 'pontics', 'shade', 'material', 'note'])
/** Version 4 (sql/191): version 3's item keys and `framework`. */
const ITEM_KEYS_V4 = new Set([...ITEM_KEYS, 'framework'])
/** A framework is under 1 to 19 other items (an order has at most 20). */
const FRAMEWORK_MAX = 19

export type OrderProblem =
  | 'format' | 'unknown_field' | 'work_type' | 'teeth' | 'options' | 'shade' | 'due' | 'patient_ref' | 'notes'
  | 'implants' | 'abutment'
  | 'not_in_catalogue' | 'option_not_offered' | 'one_option_only'
  /** sql/153: a custom request needs its title (work_type, at most 80) and what is wanted (notes). */
  | 'custom'
  /** sql/158: a case order's items (1 to 20), a pontic among an item's teeth, the kind of restoration. */
  | 'items' | 'pontics' | 'restoration'
  /** sql/191: a shared bar: its items by place (others, not bars, each on one bar), its teeth their union on one jaw, a framework type. */
  | 'framework'

/** What is wrong with an order, or [] when it may be sent. With the catalogue, its choices are checked too. */
export function orderProblems(o: unknown, catalogue?: readonly CatalogueItem[], today?: string): OrderProblem[] {
  if (!o || typeof o !== 'object' || Array.isArray(o)) return ['format']
  const x = o as Record<string, unknown>
  const out: OrderProblem[] = []
  const keys = KEYS[x.version as number]
  if (x.format !== ORDER_FORMAT || !keys) out.push('format')
  if (Object.keys(x).some(k => !(keys ?? KEYS[1]).has(k))) out.push('unknown_field')
  if (x.version === 3 || x.version === 4) return [...new Set([...out, ...caseProblems(x, catalogue, today)])]
  if (x.version === 2) {
    const teeth = typeof x.teeth === 'string' ? x.teeth.split(',') : []
    const implants = typeof x.implants === 'string' ? x.implants : null
    const implantList = implants ? implants.split(',') : []
    if (implants === null || (implants !== '' && !FDI.test(implants)) || implantList.some(t => !teeth.includes(t))) out.push('implants')
    const a = x.abutment
    const code = (v: unknown) => typeof v === 'string' && v.trim().length > 0 && v.length <= LIMITS.abutment
    const abutmentOk = a === null || (!!a && typeof a === 'object' && !Array.isArray(a)
      && Object.keys(a).every(k => k === 'all' || k === 'teeth')
      && ((a as OrderAbutment).all === null || code((a as OrderAbutment).all))
      && !!(a as OrderAbutment).teeth && typeof (a as OrderAbutment).teeth === 'object' && !Array.isArray((a as OrderAbutment).teeth)
      && Object.entries((a as OrderAbutment).teeth).every(([k, v]) => implantList.includes(k) && code(v)))
    if (!abutmentOk || (a && implantList.length === 0)) out.push('abutment')
  }
  if (typeof x.work_type !== 'string' || !x.work_type.trim() || x.work_type.length > LIMITS.workType) out.push('work_type')
  if (typeof x.teeth !== 'string' || x.teeth.length > LIMITS.teeth || (x.teeth !== '' && !FDI.test(x.teeth))) out.push('teeth')
  const opts = x.options
  const optsOk = !!opts && typeof opts === 'object' && !Array.isArray(opts)
    && Object.keys(opts).length <= LIMITS.options
    && Object.entries(opts as Record<string, unknown>).every(([k, v]) =>
      OPTION_ID.test(k) && k.length <= LIMITS.optionId && Array.isArray(v) && v.length <= LIMITS.options
      && v.every(id => typeof id === 'string' && OPTION_ID.test(id) && id.length <= LIMITS.optionId))
  if (!optsOk) out.push('options')
  if (x.shade !== null && (typeof x.shade !== 'string' || x.shade.length > LIMITS.shade)) out.push('shade')
  if (x.due !== null && (typeof x.due !== 'string' || !DATE.test(x.due) || Number.isNaN(Date.parse(x.due))
    || (today !== undefined && x.due < today))) out.push('due')
  if (typeof x.patient_ref !== 'string' || !x.patient_ref.trim() || x.patient_ref.length > LIMITS.patientRef) out.push('patient_ref')
  if (x.notes !== null && (typeof x.notes !== 'string' || x.notes.length > LIMITS.notes)) out.push('notes')

  // sql/153: "Other / custom request": outside the catalogue, a title and what is wanted.
  const custom = x.version === 2 && x.custom === true
  if (x.custom !== undefined && (x.version !== 2 || typeof x.custom !== 'boolean')) out.push('custom')
  if (custom && ((typeof x.work_type === 'string' && x.work_type.trim().length > 80) || typeof x.notes !== 'string' || !x.notes.trim())) out.push('custom')

  if (catalogue && typeof x.work_type === 'string' && !custom) {
    const item = catalogue.find(c => c.name === x.work_type)
    if (!item) out.push('not_in_catalogue')
    else if (optsOk) {
      for (const [key, ids] of Object.entries(opts as Record<string, string[]>)) {
        const g = item.groups.find(gr => gr.key === key)
        if (!g || ids.some(id => !g.options.some(op => op.id === id))) { out.push('option_not_offered'); break }
        if (!g.multi && ids.length > 1) { out.push('one_option_only'); break }
      }
    }
  }
  return [...new Set(out)]
}

/** A new, empty order, as the form starts it (version 1; the form adds the implants when the clinic takes version 2). */
export function emptyOrder(): WivoOrderV1 {
  return { format: ORDER_FORMAT, version: ORDER_VERSION, work_type: '', teeth: '', options: {}, shade: null, due: null, patient_ref: '', notes: null }
}

/** What a client sees an order as (client_orders): the clinic's progress in four words, or refused. */
/**
 * 'received' is the clinic having the order (shown as New); after 'sent'
 * (sql/145) comes 'arrived' (the client said Received) or 'problem' (a
 * delivery problem the clinic has not resolved yet). 'cancelled' (sql/146):
 * the clinic deleted the job the order became; restoring it takes the order
 * back to where it was.
 */
export type ClientOrderStatus = 'received' | 'in_progress' | 'ready' | 'sent' | 'arrived' | 'problem' | 'rejected' | 'cancelled'
export const CLIENT_ORDER_STATUSES: readonly ClientOrderStatus[] = ['received', 'in_progress', 'ready', 'sent', 'arrived', 'problem', 'rejected', 'cancelled']

/** A case order's own checks (version 3): the order's fields, then each item as an order of its own. */
function caseProblems(x: Record<string, unknown>, catalogue?: readonly CatalogueItem[], today?: string): OrderProblem[] {
  const out: OrderProblem[] = []
  const items = x.items
  if (!Array.isArray(items) || items.length < 1 || items.length > LIMITS.items) return ['items']
  if (x.shade !== null && (typeof x.shade !== 'string' || x.shade.length > LIMITS.shade)) out.push('shade')
  if (x.due !== null && (typeof x.due !== 'string' || !DATE.test(x.due) || Number.isNaN(Date.parse(x.due))
    || (today !== undefined && x.due < today))) out.push('due')
  if (typeof x.patient_ref !== 'string' || !x.patient_ref.trim() || x.patient_ref.length > LIMITS.patientRef) out.push('patient_ref')
  if (x.notes !== null && (typeof x.notes !== 'string' || x.notes.length > LIMITS.notes)) out.push('notes')
  for (const it of items) {
    if (!it || typeof it !== 'object' || Array.isArray(it)) { out.push('items'); continue }
    const i = it as Record<string, unknown>
    if (Object.keys(i).some(k => !(x.version === 4 ? ITEM_KEYS_V4 : ITEM_KEYS).has(k))) out.push('unknown_field')
    // 'framework' only on a bar of version 4 (the key and the kind go together).
    if (i.restoration === 'framework' && (x.version !== 4 || i.framework === undefined)) out.push('restoration')
    if (x.version === 4 && i.framework !== undefined && i.restoration !== 'framework') out.push('framework')
    const teeth = typeof i.teeth === 'string' ? i.teeth : ''
    const pontics = i.pontics
    if (pontics !== undefined && (typeof pontics !== 'string' || (pontics !== '' && !FDI.test(pontics))
      || pontics.split(',').filter(Boolean).some(t => !teeth.split(',').includes(t)))) out.push('pontics')
    if (i.restoration !== undefined && i.restoration !== null && i.restoration !== 'framework'
      && !(ORDER_RESTORATIONS as readonly unknown[]).includes(i.restoration)) out.push('restoration')
    if (i.shade !== undefined && i.shade !== null && (typeof i.shade !== 'string' || i.shade.length > LIMITS.shade)) out.push('shade')
    if (i.material !== undefined && i.material !== null && (typeof i.material !== 'string' || i.material.length > LIMITS.material)) out.push('items')
    if (i.note !== undefined && i.note !== null && (typeof i.note !== 'string' || i.note.length > LIMITS.itemNote)) out.push('items')
    // The rest of an item is what a v2 order says about its one work: checked the same way.
    const asV2 = {
      format: ORDER_FORMAT, version: 2, work_type: i.work_type, teeth: i.teeth, options: i.options ?? {},
      implants: i.implants ?? '', abutment: i.abutment ?? null, shade: null, due: null, patient_ref: 'x', notes: null,
    }
    out.push(...orderProblems(asV2, catalogue).filter(p => p !== 'patient_ref'))
  }
  if (x.version === 4) out.push(...frameworkProblems(items, catalogue))
  return [...new Set(out)]
}

const jawOf = (tooth: string): 'upper' | 'lower' => (Number(tooth) >= 31 ? 'lower' : 'upper')

/**
 * Version 4's bars (sql/191): each `framework.on` is 1 to 19 distinct places
 * of other items that are not bars; an item is on at most one bar; the bar's
 * teeth are, as a set, the union of its items' teeth, all on one jaw; with
 * the catalogue, its work type is an entry marked `framework`.
 */
function frameworkProblems(items: readonly unknown[], catalogue?: readonly CatalogueItem[]): OrderProblem[] {
  const list = items.map(it => (it && typeof it === 'object' && !Array.isArray(it) ? it as Record<string, unknown> : {}))
  const isBar = (i: Record<string, unknown>) => i.framework !== undefined
  const taken = new Set<number>()
  for (const [n, i] of list.entries()) {
    if (!isBar(i)) continue
    const f = i.framework
    const on = f && typeof f === 'object' && !Array.isArray(f) && Object.keys(f).every(k => k === 'on') ? (f as { on?: unknown }).on : undefined
    if (!Array.isArray(on) || on.length < 1 || on.length > FRAMEWORK_MAX) return ['framework']
    if (on.some(p => typeof p !== 'number' || !Number.isInteger(p) || p < 0 || p >= list.length || p === n || isBar(list[p]) || taken.has(p))) return ['framework']
    if (new Set(on).size !== on.length) return ['framework']
    for (const p of on as number[]) taken.add(p)
    const teethOf = (x: Record<string, unknown>) => (typeof x.teeth === 'string' && x.teeth ? x.teeth.split(',') : [])
    const union = new Set((on as number[]).flatMap(p => teethOf(list[p])))
    const own = new Set(teethOf(i))
    if (union.size === 0 || own.size !== union.size || [...own].some(t => !union.has(t))) return ['framework']
    if (new Set([...own].map(jawOf)).size !== 1) return ['framework']
    if (catalogue && typeof i.work_type === 'string' && catalogue.find(c => c.name === i.work_type)?.framework !== true) return ['framework']
  }
  return []
}
