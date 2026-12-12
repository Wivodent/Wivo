/**
 * The treatment plan builder's draft (docs/PLAN-TREATMENT-PLAN.md 5.2-5.4,
 * 8.2): the plan, its options A to D and their items, as the screen edits
 * them, and the rows they are saved as. Pure: no React, no database.
 *
 * The doctor decides the treatment. Nothing here picks a treatment, a
 * material or a shade: an item has exactly what the doctor tapped and chose,
 * and a new item has no material and no shade until the doctor picks one.
 */
import { ITEM_COLORS, csv, isRestoration, type CaseItem, type CaseState } from '@shared/case'
import { PLAN_LANGS, type PlanFramework, type PlanLang, type PlanMark, type PlanMaterial, type PlanNames, type PublicService } from '@shared/portal/publicService'
import {
  BAR_KEY_PREFIX, OPTION_LABELS, barKeyOf, clampDiscountPct, isBarItem, qtyFor, unitPriceFor,
  type PlanItemLike, type PlanSettings, type PlanStatus,
} from '@shared/plan'
import { EXTRACTION_RED, type PlanLayer, type PlanView } from '../NewJobWizard/case/chartModel'

export interface ItemDraft extends PlanItemLike {
  /** The doctor's name for it (the clinic's `nimi`) and the patient's words, copied when added. */
  names: PlanNames & { nimi?: string }
  arch: 'upper' | 'lower' | 'both' | null
  material_names: (PlanNames & { nimi?: string }) | null
  made_by: 'in_house' | 'partner'
  /** The doctor's view only. */
  partner_org: string | null
  shade: string | null
  shade_later: boolean
  case_item: CaseItem | null
  lab_note: string | null
  /**
   * The lab's cost for this plan as the doctor set it, for all the units
   * (sql/203; clinic only). null: the usual figure. Absent: read from a
   * database before 203. A database without it saves the rest (the save retries without it).
   */
  lab_cost?: number | null
  /** The incisal and cervical shades as typed (sql/204); absent: read from a database before 204. */
  shade_incisal?: string | null
  shade_cervical?: string | null
  sort: number
}

export interface OptionDraft {
  id: string
  label: string
  title: string | null
  subtitle: string | null
  doctor_recommends: boolean
  discount_pct: number | null
  discount_amount: number | null
  /** sql/199 (T1): an owner's or admin's reason for a discount above the clinic's cap; null: none given. */
  discount_reason?: string | null
  sort: number
  items: ItemDraft[]
}

export interface PlanDraft {
  id: string
  /** Not saved yet. */
  isNew: boolean
  patient_id: string
  doctor_id: string | null
  title: string | null
  language: PlanLang | null
  status: PlanStatus
  version: number
  options: OptionDraft[]
}

/** The rows as the database holds them (sql/175). */
export interface PlanRow {
  id: string; org_id: string; patient_id: string; version: number; previous_id: string | null; status: PlanStatus
  title: string | null; doctor_id: string | null; language: PlanLang; prices_valid_until: string | null
  chosen_option_id: string | null; deposit: number | null; deposit_invoice_id: string | null; note?: string | null; created_at: string; updated_at: string
  /** sql/175 columns that release 3 reads. */
  pay_mode?: 'per_visit' | 'instalments' | 'all_at_once' | null; payment_plan_id?: string | null
  accepted_at?: string | null; accepted_hash?: string | null
}
export interface OptionRow {
  id: string; org_id: string; plan_id: string; label: string; title: string | null; subtitle: string | null
  doctor_recommends: boolean; discount_pct: number | null; discount_amount: number | null; sort: number
  discount_reason?: string | null
}
export interface ItemRow {
  id: string; org_id: string; plan_id: string; option_id: string; service_id: string; names: Record<string, string>
  teeth: number[]; arch: 'upper' | 'lower' | 'both' | null; material_key: string | null; material_names: Record<string, string> | null
  made_by: 'in_house' | 'partner'; partner_org: string | null; lab_days: number; extra_days: number
  shade: string | null; shade_later: boolean; unit_price: number | string; qty: number | string
  price_override: number | string | null; case_item: CaseItem | null; lab_note: string | null; sort: number
  /** sql/203; absent before it. */
  lab_cost?: number | string | null
  /** sql/204; absent before it. */
  shade_incisal?: string | null
  shade_cervical?: string | null
}

const newId = (): string => crypto.randomUUID()
const n = (v: number | string | null | undefined): number => (v === null || v === undefined || v === '' ? 0 : Number(v))
const nOrNull = (v: number | string | null | undefined): number | null => (v === null || v === undefined || v === '' ? null : Number(v))

/** A plan's editable status: a draft or a plan given to the patient, not yet accepted. */
export const isEditable = (status: PlanStatus): boolean => status === 'draft' || status === 'presented'

export function newOption(label: string, settings: Pick<PlanSettings, 'planDiscountPct' | 'planDiscountMaxPct'>, sort: number): OptionDraft {
  const pct = clampDiscountPct(settings.planDiscountPct, settings)
  return {
    id: newId(), label, title: null, subtitle: null, doctor_recommends: false,
    discount_pct: pct > 0 ? pct : null, discount_amount: null, sort, items: [],
  }
}

/**
 * A new plan. Its language is the patient's own when that is one of the plan
 * languages (a Latvian patient's plan starts in Latvian, though a clinic's
 * default language cannot be Latvian yet); else the clinic's, by the database.
 */
export function newPlan(patientId: string, doctorId: string | null, settings: Pick<PlanSettings, 'planDiscountPct' | 'planDiscountMaxPct'>, patientLanguage?: string | null): PlanDraft {
  const lang = (PLAN_LANGS as readonly string[]).includes(patientLanguage ?? '') ? patientLanguage as PlanLang : null
  return {
    id: newId(), isNew: true, patient_id: patientId, doctor_id: doctorId, title: null, language: lang,
    status: 'draft', version: 1, options: [newOption(OPTION_LABELS[0], settings, 0)],
  }
}

/** A copy of an option as the start of the next one ("+ Option B"): the same items, new ids, not recommended. */
export function copyOption(from: OptionDraft, label: string, sort: number): OptionDraft {
  return {
    ...from, id: newId(), label, sort, doctor_recommends: false, title: null, subtitle: null,
    items: from.items.map(i => ({ ...i, id: newId(), case_item: i.case_item ? { ...i.case_item } : null })),
  }
}

/** The labels A, B, C, D in the doctor's order, after one is removed. */
export function relabel(options: readonly OptionDraft[]): OptionDraft[] {
  return options.map((o, i) => ({ ...o, label: OPTION_LABELS[i] ?? o.label, sort: i }))
}

/** "Doctor recommends": set by the doctor on one option, or none. */
export function setRecommended(options: readonly OptionDraft[], id: string | null): OptionDraft[] {
  return options.map(o => ({ ...o, doctor_recommends: o.id === id }))
}

const materialOf = (service: PublicService | undefined, key: string | null): PlanMaterial | undefined =>
  key ? service?.raviplaan?.materjalid.find(m => m.key === key) : undefined

/** The case item Add Job takes at the scan visit (release 4), for a treatment that makes lab work. */
function caseItemOf(item: Pick<ItemDraft, 'id' | 'teeth' | 'shade' | 'shade_incisal' | 'shade_cervical'>, service: PublicService | undefined, material: PlanMaterial | undefined): CaseItem | null {
  const plan = service?.raviplaan
  if (!plan?.restoration || !isRestoration(plan.restoration) || item.teeth.length === 0) return null
  const teeth = csv(item.teeth)
  return {
    id: item.id,
    too: plan.workType ?? service?.nimi ?? '',
    hambad: teeth,
    restoration: plan.restoration,
    ...(plan.restoration === 'bridge' || plan.restoration === 'implant_bridge' ? { bridge: true } : {}),
    ...(plan.marks === 'implant' ? { implantaadid: teeth } : {}),
    ...(material ? { materjal: material.nimi } : {}),
    ...(item.shade ? {
      shade: {
        base: item.shade,
        ...(item.shade_incisal ? { incisal: item.shade_incisal } : {}),
        ...(item.shade_cervical ? { cervical: item.shade_cervical } : {}),
      },
    } : {}),
  }
}

/** Price, quantity and the case item again, after the teeth or the material changed. */
export function repriced(item: ItemDraft, service: PublicService | undefined): ItemDraft {
  if (isBarItem(item)) return repricedBar(item, service)
  const kind = service?.raviplaan?.kind ?? 'item'
  const qty = qtyFor(kind, item.teeth, item.arch)
  const material = materialOf(service, item.material_key)
  const unit = service ? unitPriceFor(service, item.material_key, qty) : null
  return {
    ...item,
    qty: Math.max(qty, kind === 'tooth' || kind === 'bridge' ? 0 : 1),
    unit_price: unit ?? 0,
    case_item: caseItemOf(item, service, material),
  }
}

// -- A framework (a bar), test feedback C1 ---------------------------------------

const frameworkOf = (service: PublicService | undefined, key: string | null): PlanFramework | undefined =>
  key ? service?.raviplaan?.raamid?.find(f => f.key === key) : undefined

/** The bar's quantity: once per bar, per implant under it, or per unit of its span (Q34). */
function barQty(bar: PlanFramework | undefined, teeth: readonly number[], implants: readonly number[]): number {
  if (!bar || bar.yhik === 'bar') return 1
  return bar.yhik === 'implant' ? Math.max(implants.length, 1) : Math.max(teeth.length, 1)
}

function repricedBar(item: ItemDraft, service: PublicService | undefined): ItemDraft {
  const bar = frameworkOf(service, barKeyOf(item))
  const implants = item.case_item?.implantaadid ? item.case_item.implantaadid.split(',').map(Number).filter(Number.isFinite) : []
  return { ...item, qty: barQty(bar, item.teeth, implants), unit_price: bar ? Math.round(bar.hind * 100) / 100 : 0 }
}

/** The bar under an item, if the doctor put one there. */
export function barOf(items: readonly ItemDraft[], parentId: string): ItemDraft | undefined {
  return items.find(i => isBarItem(i) && i.case_item?.framework?.on.includes(parentId))
}

/**
 * The doctor picked a framework for an item (or none): the bar is an item of
 * its own after it, on the same teeth, with its own price; as a case item it
 * is a framework under the item (`framework.on`), as Add Job makes one.
 */
export function withFramework(items: readonly ItemDraft[], parent: ItemDraft, service: PublicService | undefined, key: string | null): ItemDraft[] {
  const old = barOf(items, parent.id)
  const rest = items.filter(i => i.id !== old?.id)
  const bar = frameworkOf(service, key)
  if (!bar) return rest.map((i, n) => ({ ...i, sort: n }))
  const implants = parent.case_item?.implantaadid ?? (service?.raviplaan?.marks === 'implant' ? csv(parent.teeth) : undefined)
  const item: ItemDraft = repricedBar({
    ...(old ?? parent), id: old?.id ?? newId(), teeth: [...parent.teeth], arch: parent.arch,
    names: { nimi: bar.nimi, ...(bar.nimed ?? {}) }, material_key: BAR_KEY_PREFIX + bar.key, material_names: null,
    shade: null, shade_later: false, price_override: null, lab_note: null, lab_cost: null, shade_incisal: null, shade_cervical: null,
    case_item: {
      id: old?.id ?? newId(), too: bar.nimi, hambad: csv(parent.teeth), restoration: parent.case_item?.restoration ?? 'bridge',
      ...(implants ? { implantaadid: implants } : {}), framework: { on: [parent.id] },
    } as CaseItem,
  }, service)
  item.case_item = { ...item.case_item!, id: item.id }
  const at = rest.findIndex(i => i.id === parent.id)
  const next = [...rest.slice(0, at + 1), item, ...rest.slice(at + 1)]
  return next.map((i, n) => ({ ...i, sort: n }))
}

/** After the item's teeth or maker changed: its bar follows (the same teeth, the same maker). */
export function syncBar(items: readonly ItemDraft[], parent: ItemDraft, service: PublicService | undefined): ItemDraft[] {
  const bar = barOf(items, parent.id)
  return bar ? withFramework(items, parent, service, barKeyOf(bar)).map(i => (i.id === bar.id
    ? { ...i, made_by: parent.made_by, partner_org: parent.partner_org, lab_days: parent.lab_days, extra_days: parent.extra_days }
    : i)) : [...items]
}

/** A new item of a treatment on these teeth: no material, no shade, the list price. */
export function newItem(service: PublicService, teeth: readonly number[], arch: ItemDraft['arch'], sort: number): ItemDraft {
  const base: ItemDraft = {
    id: newId(), service_id: service.id, teeth: [...teeth].sort((a, b) => a - b), arch,
    names: { nimi: service.nimi, ...(service.raviplaan?.nimed ?? {}) },
    material_key: null, material_names: null, made_by: 'in_house', partner_org: null, lab_days: 0, extra_days: 0,
    shade: null, shade_later: false, unit_price: 0, qty: 1, price_override: null, case_item: null, lab_note: null, lab_cost: null, shade_incisal: null, shade_cervical: null, sort,
  }
  return repriced(base, service)
}

/** The doctor picked a material: its price, who makes it and its days come with it. */
export function withMaterial(item: ItemDraft, service: PublicService | undefined, key: string | null): ItemDraft {
  const m = materialOf(service, key)
  return repriced({
    ...item,
    material_key: m ? m.key : null,
    material_names: m ? { nimi: m.nimi, ...(m.nimed ?? {}) } : null,
    made_by: m?.teeb ?? 'in_house',
    partner_org: m?.teeb === 'partner' ? m.partnerOrg ?? null : null,
    lab_days: m?.laboriPaevad ?? 0,
    extra_days: m?.lisaPaevad ?? 0,
    // A material that asks no shade drops the one chosen for the last.
    ...(m && !m.toon ? { shade: null, shade_later: false } : {}),
  }, service)
}

/** A tooth tapped with this item's treatment: in or out of the item. */
export function toggleTooth(item: ItemDraft, service: PublicService | undefined, tooth: number): ItemDraft {
  const kind = service?.raviplaan?.kind ?? 'item'
  if (kind === 'arch') {
    const jaw = tooth >= 31 ? 'lower' : 'upper'
    const has = new Set(item.arch === 'both' ? ['upper', 'lower'] : item.arch ? [item.arch] : [])
    if (has.has(jaw)) has.delete(jaw)
    else has.add(jaw)
    const arch = has.size === 2 ? 'both' : has.size === 1 ? ([...has][0] as 'upper' | 'lower') : null
    return repriced({ ...item, arch }, service)
  }
  if (kind === 'mouth' || kind === 'item') return item
  const teeth = item.teeth.includes(tooth) ? item.teeth.filter(t => t !== tooth) : [...item.teeth, tooth].sort((a, b) => a - b)
  return repriced({ ...item, teeth }, service)
}

/** Teeth swept with this item's treatment: all of them in the item. */
export function addTeeth(item: ItemDraft, service: PublicService | undefined, teeth: readonly number[]): ItemDraft {
  const kind = service?.raviplaan?.kind ?? 'item'
  if (kind !== 'tooth' && kind !== 'bridge') return item
  return repriced({ ...item, teeth: [...new Set([...item.teeth, ...teeth])].sort((a, b) => a - b) }, service)
}

/** The items that cannot be saved yet: a per-tooth treatment with no tooth, a per-jaw one with no jaw. */
export function itemsWithoutTeeth(d: PlanDraft, services: readonly PublicService[]): { option: string; item: ItemDraft }[] {
  const byId = new Map(services.map(s => [s.id, s]))
  return d.options.flatMap(o => o.items
    .filter(i => {
      const kind = byId.get(i.service_id)?.raviplaan?.kind
      return ((kind === 'tooth' || kind === 'bridge') && i.teeth.length === 0) || (kind === 'arch' && !i.arch)
    })
    .map(item => ({ option: o.label, item })))
}

const MARK_WEIGHT: Record<PlanMark, number> = { none: 0, restoration: 1, surface: 2, implant: 3, extraction: 4 }

/** The planned work of an option, drawn on the mouth map (chartModel PlanLayer). */
export function planLayerOf(option: OptionDraft | undefined, services: readonly PublicService[], view: PlanView): PlanLayer {
  const byId = new Map(services.map(s => [s.id, s]))
  const items: CaseItem[] = []
  const colors = new Map<string, string>()
  const marks: PlanLayer['marks'] = new Map()
  const missing: number[] = []
  ;(option?.items ?? []).forEach((item, i) => {
    const service = byId.get(item.service_id)
    const mark = service?.raviplaan?.marks ?? 'restoration'
    const color = mark === 'extraction' ? EXTRACTION_RED : ITEM_COLORS[i % ITEM_COLORS.length]
    colors.set(item.id, color)
    // Two items on one tooth (a bridge over a planned implant): the stronger mark shows.
    for (const t of item.teeth) if (MARK_WEIGHT[mark] >= MARK_WEIGHT[marks.get(t)?.mark ?? 'none']) marks.set(t, { mark, color })
    if (mark === 'extraction') missing.push(...item.teeth)
    else if (item.case_item) items.push(item.case_item)
    else if (mark !== 'none' && item.teeth.length) items.push({ id: item.id, too: item.names.nimi ?? '', hambad: csv(item.teeth), restoration: 'other' })
  })
  const kase: CaseState = { items, missing }
  return { view, kase, colors, marks }
}

/** The draft from the saved rows: options in the doctor's order, items in theirs. */
export function draftFromRows(plan: PlanRow, options: readonly OptionRow[], items: readonly ItemRow[]): PlanDraft {
  return {
    id: plan.id, isNew: false, patient_id: plan.patient_id, doctor_id: plan.doctor_id, title: plan.title,
    language: plan.language, status: plan.status, version: plan.version,
    options: options
      .filter(o => o.plan_id === plan.id)
      .sort((a, b) => a.sort - b.sort || a.label.localeCompare(b.label))
      .map(o => ({
        id: o.id, label: o.label, title: o.title, subtitle: o.subtitle, doctor_recommends: o.doctor_recommends,
        discount_pct: nOrNull(o.discount_pct), discount_amount: nOrNull(o.discount_amount), discount_reason: o.discount_reason ?? null, sort: o.sort,
        items: items
          .filter(i => i.option_id === o.id)
          .sort((a, b) => a.sort - b.sort)
          .map(i => ({
            id: i.id, service_id: i.service_id, names: i.names ?? {}, teeth: [...(i.teeth ?? [])], arch: i.arch,
            material_key: i.material_key, material_names: i.material_names, made_by: i.made_by, partner_org: i.partner_org,
            lab_days: n(i.lab_days), extra_days: n(i.extra_days), shade: i.shade, shade_later: i.shade_later,
            unit_price: n(i.unit_price), qty: n(i.qty), price_override: nOrNull(i.price_override),
            case_item: i.case_item, lab_note: i.lab_note, sort: i.sort,
            ...(i.lab_cost !== undefined ? { lab_cost: nOrNull(i.lab_cost) } : {}),
            ...(i.shade_incisal !== undefined ? { shade_incisal: i.shade_incisal } : {}),
            ...(i.shade_cervical !== undefined ? { shade_cervical: i.shade_cervical } : {}),
          })),
      })),
  }
}

/** What Save draft writes: the plan, its options and its items, as rows. */
export function rowsOfDraft(d: PlanDraft, orgId: string) {
  const plan = {
    id: d.id, org_id: orgId, patient_id: d.patient_id, doctor_id: d.doctor_id, title: d.title?.trim() || null,
    ...(d.language ? { language: d.language } : {}),
  }
  const options = d.options.map((o, i) => ({
    id: o.id, org_id: orgId, plan_id: d.id, label: o.label, title: o.title?.trim() || null, subtitle: o.subtitle?.trim() || null,
    doctor_recommends: o.doctor_recommends, discount_pct: o.discount_pct, discount_amount: o.discount_amount, sort: i,
    // Sent only when given: a database before sql/199 has no such column.
    ...(o.discount_reason?.trim() ? { discount_reason: o.discount_reason.trim() } : {}),
  }))
  const items = d.options.flatMap(o => o.items.map((it, i) => ({
    id: it.id, org_id: orgId, plan_id: d.id, option_id: o.id, service_id: it.service_id, names: it.names, teeth: it.teeth,
    arch: it.arch, material_key: it.material_key, material_names: it.material_names, made_by: it.made_by,
    partner_org: it.partner_org, lab_days: it.lab_days, extra_days: it.extra_days, shade: it.shade_later ? null : it.shade,
    shade_later: it.shade_later, unit_price: it.unit_price, qty: it.qty > 0 ? it.qty : 1, price_override: it.price_override,
    case_item: it.case_item, lab_note: it.lab_note?.trim() || null, sort: i,
    // Sent when the database has it (read with the plan) or the doctor set one.
    ...(it.lab_cost !== undefined ? { lab_cost: it.lab_cost } : {}),
    // The incisal and cervical shades (sql/204), none with "Decide later".
    ...(it.shade_incisal !== undefined ? { shade_incisal: it.shade_later ? null : it.shade_incisal?.trim() || null } : {}),
    ...(it.shade_cervical !== undefined ? { shade_cervical: it.shade_later ? null : it.shade_cervical?.trim() || null } : {}),
  })))
  return { plan, options, items }
}
