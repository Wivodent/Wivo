/**
 * The words for the case's fixed lists, as i18n keys. Screens translate them
 * with their own `t` (the app's, or the Network's with Latvian), so the maps
 * are keys, not strings; `caseLabel` is the app's shortcut.
 */
import { t, type MessageKey } from '../i18n'
import type { Category, Connection, Connector, Method, Restoration } from './types'
import type { MaterialCategory } from './catalog'

export const RESTORATION_KEY: Record<Restoration, MessageKey> = {
  crown: 'case.r.crown', partial_crown: 'case.r.partial_crown', inlay: 'case.r.inlay', onlay: 'case.r.onlay',
  veneer: 'case.r.veneer', temporary: 'case.r.temporary', bridge: 'case.r.bridge', implant_crown: 'case.r.implant_crown',
  implant_bridge: 'case.r.implant_bridge', bar: 'case.r.bar', framework: 'case.r.framework', night_guard: 'case.r.night_guard', splint: 'case.r.splint',
  surgical_guide: 'case.r.surgical_guide', tray: 'case.r.tray', denture_full: 'case.r.denture_full',
  denture_partial: 'case.r.denture_partial', wax_up: 'case.r.wax_up', smile_design: 'case.r.smile_design', other: 'case.r.other',
}

export const CATEGORY_KEY: Record<Category, MessageKey> = {
  single: 'case.cat.single', bridge: 'case.cat.bridge', implant: 'case.cat.implant',
  bar: 'case.cat.bar', guard: 'case.cat.guard', denture: 'case.cat.denture',
}

export const METHOD_KEY: Record<Method, MessageKey> = {
  milled: 'case.m.milled', printed: 'case.m.printed', pressed: 'case.m.pressed', layered: 'case.m.layered', cast: 'case.m.cast',
}

export const CONNECTION_KEY: Record<Connection, MessageKey> = {
  screw_crown: 'case.conn.screw_crown', abutment_ti: 'case.conn.abutment_ti', abutment_zr: 'case.conn.abutment_zr',
  ti_base: 'case.conn.ti_base', multi_unit: 'case.conn.multi_unit',
}

export const CONNECTOR_KEY: Record<Connector, MessageKey> = {
  anatomic: 'case.connector.anatomic', intersection: 'case.connector.intersection',
}

export const MATERIAL_CATEGORY_KEY: Record<MaterialCategory, MessageKey> = {
  zirconia: 'case.mc.zirconia', lithium_disilicate: 'case.mc.lithium_disilicate', feldspathic: 'case.mc.feldspathic',
  hybrid_ceramic: 'case.mc.hybrid_ceramic', composite: 'case.mc.composite', pmma: 'case.mc.pmma', resin: 'case.mc.resin',
  metal: 'case.mc.metal', wax: 'case.mc.wax', other: 'case.mc.other',
}

/** The app's words for a restoration, category, method, connection, connector or material kind. */
export const restorationLabel = (r: Restoration): string => t(RESTORATION_KEY[r])
export const categoryLabel = (c: Category): string => t(CATEGORY_KEY[c])
export const methodLabel = (m: Method): string => t(METHOD_KEY[m])
export const connectionLabel = (c: Connection): string => t(CONNECTION_KEY[c])
export const connectorLabel = (c: Connector): string => t(CONNECTOR_KEY[c])
export const materialCategoryLabel = (c: MaterialCategory): string => t(MATERIAL_CATEGORY_KEY[c])
