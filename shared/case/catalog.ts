/**
 * The clinic's case catalog (`clinic_settings.pricing.caseCatalog`): the
 * materials it uses, implant systems, Ti bases, scan bodies, and the mapping
 * from what is made (restoration + material category / method) to a work type,
 * which brings the work type's price, pay and workflow.
 *
 * Until the clinic saves its own, the defaults below are offered. A saved
 * catalog is the clinic's whole list: it can remove a default as well as add.
 */
import { CONNECTIONS, METHODS, isMethod, isRestoration, type Method, type Restoration } from './types'

export const MATERIAL_CATEGORIES = [
  'zirconia', 'lithium_disilicate', 'feldspathic', 'hybrid_ceramic', 'composite', 'pmma', 'resin', 'metal', 'wax', 'other',
] as const
export type MaterialCategory = (typeof MATERIAL_CATEGORIES)[number]

export interface MaterialEntry {
  id: string
  manufacturer: string
  product: string
  category: MaterialCategory
  /** How it can be made. Empty: any. */
  methods: Method[]
  /** A stock item this material is (stock_item.id), when the clinic stocks it. */
  stockItemId?: string | null
  archived?: boolean
  /**
   * Only in the editor's list (withClinicMaterials, 2.4.2): 'clinic' is on the
   * clinic's own Settings -> Materials list, 'catalogue' is Wivo's catalogue,
   * offered to add. Never stored.
   */
  source?: 'clinic' | 'catalogue'
}

export interface ImplantSystem {
  id: string
  manufacturer: string
  line: string
  /** Platforms / diameters offered, e.g. ["NC", "RC"] or ["3.5", "4.0", "4.5"]. */
  platforms: string[]
  archived?: boolean
}

export interface NamedPart {
  id: string
  manufacturer: string
  name: string
  archived?: boolean
}

/** Restoration (+ material category, + method) → work type name. The most specific match wins. */
export interface MappingRule {
  restoration: Restoration
  category?: MaterialCategory | null
  method?: Method | null
  workType: string
}

/**
 * One entry of a simple case list (2.4.3): connections, methods, design modes
 * and machines. A built-in entry's id is its stored key ('screw_crown',
 * 'milled', 'copy') and it has no label: the app's words name it. An entry the
 * clinic made has its own id and its label, which is what an item stores (the
 * typed "Other..." value: connectionOther, methodOther, designMode, masina).
 */
export interface ListOption {
  id: string
  label?: string
  archived?: boolean
}

/** The design modes Wivo knows (Biogeneric individual / copy / copy & mirror); an item stores the key. */
export const DESIGN_MODES = ['individual', 'copy', 'copy_mirror'] as const
export type DesignMode = (typeof DESIGN_MODES)[number]

export interface CaseCatalog {
  materials: MaterialEntry[]
  implantSystems: ImplantSystem[]
  tiBases: NamedPart[]
  scanBodies: NamedPart[]
  mapping: MappingRule[]
  /** The clinic's connections, methods and design modes, in its order (2.4.3). Never saved: Wivo's, all shown. */
  connections: ListOption[]
  methods: ListOption[]
  designModes: ListOption[]
  /**
   * The clinic's machines with the hidden ones (2.4.3). The shown ones are also
   * `clinic_settings.machines`, which older builds read; empty here until this
   * build saves the list (shared/case/caseLists).
   */
  machines: ListOption[]
  /**
   * The `materials` and `machines` columns as this build last wrote them, so a
   * change an older build made to either since is recognised (caseLists
   * mergeColumn). Never shown.
   */
  listed?: { materials?: string[]; machines?: string[] }
}

const m = (id: string, manufacturer: string, product: string, category: MaterialCategory, methods: Method[]): MaterialEntry =>
  ({ id, manufacturer, product, category, methods })

/** What a lab commonly uses. Product names as their makers write them. */
export const DEFAULT_CATALOG: CaseCatalog = {
  materials: [
    m('ivoclar-emax-cad', 'Ivoclar', 'IPS e.max CAD', 'lithium_disilicate', ['milled']),
    m('ivoclar-emax-press', 'Ivoclar', 'IPS e.max Press', 'lithium_disilicate', ['pressed']),
    m('ivoclar-emax-zircad', 'Ivoclar', 'IPS e.max ZirCAD', 'zirconia', ['milled']),
    m('ivoclar-emax-ceram', 'Ivoclar', 'IPS e.max Ceram', 'feldspathic', ['layered']),
    m('kuraray-katana-stml', 'Kuraray Noritake', 'KATANA Zirconia STML', 'zirconia', ['milled']),
    m('kuraray-katana-ht', 'Kuraray Noritake', 'KATANA Zirconia HT', 'zirconia', ['milled']),
    m('zirkonzahn-prettau', 'Zirkonzahn', 'Prettau', 'zirconia', ['milled']),
    m('3m-lava-esthetic', '3M', 'Lava Esthetic', 'zirconia', ['milled']),
    m('vita-enamic', 'VITA', 'VITA ENAMIC', 'hybrid_ceramic', ['milled']),
    m('vita-mark-ii', 'VITA', 'VITABLOCS Mark II', 'feldspathic', ['milled']),
    m('3m-cerasmart', 'GC', 'CERASMART', 'composite', ['milled']),
    m('pmma-temp', 'Generic', 'PMMA (temporary)', 'pmma', ['milled']),
    m('formlabs-permanent-crown', 'Formlabs', 'Permanent Crown Resin', 'resin', ['printed']),
    m('sprintray-ceramic-crown', 'SprintRay', 'Ceramic Crown', 'resin', ['printed']),
    m('cocr', 'Generic', 'CoCr', 'metal', ['milled', 'cast', 'printed']),
    m('titanium-gr5', 'Generic', 'Titanium Grade 5', 'metal', ['milled']),
    m('wax', 'Generic', 'Wax', 'wax', ['printed', 'milled']),
  ],
  implantSystems: [
    { id: 'straumann-blx', manufacturer: 'Straumann', line: 'BLX', platforms: ['RB', 'WB'] },
    { id: 'straumann-blt', manufacturer: 'Straumann', line: 'BLT', platforms: ['NC', 'RC'] },
    { id: 'straumann-tl', manufacturer: 'Straumann', line: 'Tissue Level', platforms: ['NNC', 'RN', 'WN'] },
    { id: 'nobel-active', manufacturer: 'Nobel Biocare', line: 'NobelActive', platforms: ['NP', 'RP', 'WP'] },
    { id: 'nobel-parallel', manufacturer: 'Nobel Biocare', line: 'NobelParallel CC', platforms: ['NP', 'RP', 'WP'] },
    { id: 'osstem-ts3', manufacturer: 'Osstem', line: 'TS III', platforms: ['Mini', 'Regular'] },
    { id: 'megagen-anyridge', manufacturer: 'MegaGen', line: 'AnyRidge', platforms: ['3.5', '4.0', '4.5', '5.0'] },
    { id: 'neodent-gm', manufacturer: 'Neodent', line: 'Grand Morse', platforms: ['GM'] },
    { id: 'dentium-superline', manufacturer: 'Dentium', line: 'SuperLine', platforms: ['3.6', '4.0', '4.5', '5.0'] },
    { id: 'biohorizons-tapered', manufacturer: 'BioHorizons', line: 'Tapered Pro', platforms: ['3.0', '3.5', '4.5', '5.7'] },
    { id: 'zimvie-tsv', manufacturer: 'ZimVie', line: 'Tapered Screw-Vent', platforms: ['3.5', '4.5', '5.7'] },
    { id: 'dentsply-astra-ev', manufacturer: 'Dentsply Sirona', line: 'Astra Tech EV', platforms: ['3.0', '3.6', '4.2', '4.8', '5.4'] },
  ],
  tiBases: [
    { id: 'medentika', manufacturer: 'Medentika', name: 'TiBase' },
    { id: 'straumann-variobase', manufacturer: 'Straumann', name: 'Variobase' },
    { id: 'nobel-universal-base', manufacturer: 'Nobel Biocare', name: 'Universal Base' },
    { id: 'sirona-tibase', manufacturer: 'Dentsply Sirona', name: 'TiBase' },
  ],
  scanBodies: [
    { id: 'elos', manufacturer: 'Elos Medtech', name: 'Accurate Scan Body' },
    { id: 'straumann-cares', manufacturer: 'Straumann', name: 'CARES Mono Scanbody' },
    { id: 'nobel-scan', manufacturer: 'Nobel Biocare', name: 'Elos Accurate Scan Body' },
    { id: 'sirona-scanpost', manufacturer: 'Dentsply Sirona', name: 'ScanPost' },
  ],
  mapping: [],
  connections: CONNECTIONS.map(id => ({ id })),
  methods: METHODS.map(id => ({ id })),
  designModes: DESIGN_MODES.map(id => ({ id })),
  machines: [],
}

const str = (v: unknown): string => (typeof v === 'string' ? v.trim() : '')
const isCategory = (v: unknown): v is MaterialCategory => (MATERIAL_CATEGORIES as readonly unknown[]).includes(v)

function list<T>(v: unknown, read: (x: Record<string, unknown>) => T | null): T[] {
  if (!Array.isArray(v)) return []
  const out: T[] = []
  for (const x of v) {
    if (!x || typeof x !== 'object') continue
    const r = read(x as Record<string, unknown>)
    if (r) out.push(r)
  }
  return out
}

/**
 * A stored catalog, read safely: unknown fields dropped, broken entries left
 * out. A section never saved falls back to its defaults; one saved empty stays
 * empty (the clinic removed them).
 */
export function normaliseCatalog(raw: unknown): CaseCatalog {
  const c = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {}
  const has = (k: string) => Array.isArray(c[k])
  return {
    materials: has('materials') ? list(c.materials, x => {
      const id = str(x.id); const product = str(x.product)
      if (!id || !product) return null
      return {
        id, product, manufacturer: str(x.manufacturer), category: isCategory(x.category) ? x.category : 'other',
        methods: Array.isArray(x.methods) ? (x.methods as unknown[]).filter(isMethod) : [],
        stockItemId: str(x.stockItemId) || null, ...(x.archived === true ? { archived: true } : {}),
      }
    }) : DEFAULT_CATALOG.materials,
    implantSystems: has('implantSystems') ? list(c.implantSystems, x => {
      const id = str(x.id); const line = str(x.line)
      if (!id || !line) return null
      return {
        id, line, manufacturer: str(x.manufacturer),
        platforms: Array.isArray(x.platforms) ? (x.platforms as unknown[]).map(str).filter(Boolean) : [],
        ...(x.archived === true ? { archived: true } : {}),
      }
    }) : DEFAULT_CATALOG.implantSystems,
    tiBases: has('tiBases') ? list(c.tiBases, part) : DEFAULT_CATALOG.tiBases,
    scanBodies: has('scanBodies') ? list(c.scanBodies, part) : DEFAULT_CATALOG.scanBodies,
    mapping: list(c.mapping, x => {
      const workType = str(x.workType)
      if (!isRestoration(x.restoration) || !workType) return null
      return {
        restoration: x.restoration, workType,
        category: isCategory(x.category) ? x.category : null,
        method: isMethod(x.method) ? x.method : null,
      }
    }),
    connections: has('connections') ? options(c.connections) : DEFAULT_CATALOG.connections,
    methods: has('methods') ? options(c.methods) : DEFAULT_CATALOG.methods,
    designModes: has('designModes') ? options(c.designModes) : DEFAULT_CATALOG.designModes,
    machines: has('machines') ? options(c.machines) : [],
    ...(listedOf(c.listed) ? { listed: listedOf(c.listed)! } : {}),
  }
}

/** A simple list read safely: an entry needs an id, a label is kept when there is one, ids are unique. */
function options(v: unknown): ListOption[] {
  const seen = new Set<string>()
  return list(v, x => {
    const id = str(x.id); const label = str(x.label)
    if (!id || seen.has(id)) return null
    seen.add(id)
    return { id, ...(label ? { label } : {}), ...(x.archived === true ? { archived: true } : {}) }
  })
}

function listedOf(v: unknown): CaseCatalog['listed'] | null {
  if (!v || typeof v !== 'object') return null
  const o = v as Record<string, unknown>
  const names = (x: unknown) => (Array.isArray(x) ? x.filter((n): n is string => typeof n === 'string') : undefined)
  const out: NonNullable<CaseCatalog['listed']> = {}
  const m = names(o.materials); const k = names(o.machines)
  if (m) out.materials = m
  if (k) out.machines = k
  return Object.keys(out).length > 0 ? out : null
}

function part(x: Record<string, unknown>): NamedPart | null {
  const id = str(x.id); const name = str(x.name)
  if (!id || !name) return null
  return { id, name, manufacturer: str(x.manufacturer), ...(x.archived === true ? { archived: true } : {}) }
}

/** "Ivoclar IPS e.max CAD": what a work item's `materjal` keeps. */
export const materialLabel = (e: Pick<MaterialEntry, 'manufacturer' | 'product'>): string =>
  [e.manufacturer, e.product].filter(s => s && s !== 'Generic').join(' ').trim() || e.product

/** "Straumann BLX". */
export const systemLabel = (s: Pick<ImplantSystem, 'manufacturer' | 'line'>): string => [s.manufacturer, s.line].filter(Boolean).join(' ')

/** A short id from a label, unique among `taken`. */
export function newCatalogId(label: string, taken: readonly string[]): string {
  const base = label.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'item'
  let id = base
  let n = 2
  while (taken.includes(id)) id = `${base}-${n++}`
  return id
}


// --- The clinic's own materials in the editor (2.4.2) -----------------------

/**
 * What kind of material a name on the clinic's list most likely is, so the
 * work type mapping (restoration + material kind) still works for it. A guess
 * from the name; 'other' when nothing fits.
 */
export function guessCategory(name: string): MaterialCategory {
  const n = name.toLowerCase()
  if (/e\.?\s?max(?!\s*zircad)|disilic|lisi|celtra|suprinity/.test(n)) return 'lithium_disilicate'
  if (/zirk|zirc|zircad|\bzr\b|katana|prettau|lava|cercon|zolid/.test(n)) return 'zirconia'
  if (/pmma/.test(n)) return 'pmma'
  if (/\bwax\b|vaha|vask/.test(n)) return 'wax'
  if (/cocr|co-cr|\bmetal|metall|titan|titaa|титан|\bti\b|\bnp\b|gold|kuld/.test(n)) return 'metal'
  if (/enamic|hybrid/.test(n)) return 'hybrid_ceramic'
  if (/compos|komposi|cerasmart|brilliant/.test(n)) return 'composite'
  if (/resin|vaik|print|crown resin|sprintray|formlabs|apex|onx/.test(n)) return 'resin'
  if (/feldspat|mark\s?ii|vitablocs|ceram|keraam/.test(n)) return 'feldspathic'
  return 'other'
}

const same = (a: string, b: string): boolean => a.trim().toLowerCase() === b.trim().toLowerCase()

/**
 * The material list the case editor offers: the clinic's own (Settings ->
 * Materials, `materjalid`) first, then the catalogue's entries that are not on
 * it yet (2.4.2). A clinic name that is a catalogue entry's label takes that
 * entry (its id, kind and methods); any other is its own entry, `clinic:<name>`,
 * its kind guessed from the name. A clinic entry's label is the name exactly as
 * the clinic wrote it, so the job's material, its price row and stock match.
 */
export function withClinicMaterials(catalog: CaseCatalog, clinicNames: readonly string[]): CaseCatalog {
  const names = clinicNames.map(n => n.trim()).filter((n, i, a) => n && a.findIndex(x => same(x, n)) === i)
  const clinic: MaterialEntry[] = names.map(name => {
    const hit = catalog.materials.find(m => same(materialLabel(m), name))
    return hit
      ? { ...hit, manufacturer: '', product: name, source: 'clinic' as const }
      : { id: `clinic:${name}`, manufacturer: '', product: name, category: guessCategory(name), methods: [], source: 'clinic' as const }
  })
  const rest = catalog.materials
    .filter(m => !names.some(n => same(materialLabel(m), n)))
    .map(m => ({ ...m, source: 'catalogue' as const }))
  return { ...catalog, materials: [...clinic, ...rest] }
}
