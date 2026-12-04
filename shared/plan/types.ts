/**
 * The treatment plan's shapes, as the arithmetic reads them
 * (docs/PLAN-TREATMENT-PLAN.md 5.2-5.4). The rows in the database carry more;
 * these are the fields the sums, the split and the schedule use.
 *
 * The doctor decides the treatment. Wivo only adds up prices and times: no
 * function here chooses, ranks or proposes anything.
 */
import type { PlanLang, PlanNames, PlanStepKind } from '../portal/publicService'

export type { PlanLang, PlanNames, PlanStepKind }

export const PLAN_STATUSES = ['draft', 'presented', 'accepted', 'replaced', 'declined', 'cancelled'] as const
export type PlanStatus = (typeof PLAN_STATUSES)[number]

export const PAY_MODES = ['per_visit', 'instalments', 'all_at_once'] as const
export type PayMode = (typeof PAY_MODES)[number]

/** The labels an option gets, in order: at most four fit the tablet. */
export const OPTION_LABELS = ['A', 'B', 'C', 'D'] as const
export type OptionLabel = (typeof OPTION_LABELS)[number]

/** One item of an option: a treatment on teeth, in a material, at a price. */
export interface PlanItemLike {
  id: string
  /** The patient price list entry's `id`. */
  service_id: string
  teeth: number[]
  material_key: string | null
  /** Copied from the material when added. */
  lab_days: number
  extra_days: number
  unit_price: number
  qty: number
  /** The doctor changed the price by hand. */
  price_override: number | null
}

export interface PlanOptionLike {
  discount_pct: number | null
  discount_amount: number | null
  items: PlanItemLike[]
}

export interface OptionTotals {
  /** Every item's total. */
  treatment: number
  /** The package discount, as a positive amount. */
  discount: number
  total: number
}

/** The settings' names, as stored in clinic_settings.pricing. */
export const PLAN_SETTING_KEYS = [
  'planDeposit', 'planValidDays', 'planDiscountPct', 'planDiscountMaxPct',
  'planPayAllDiscountPct', 'planInstalments', 'planScanTogether', 'planMaxVisitMin', 'planVisitTypes',
  'planPatientLangs', 'planAcceptCode', 'planIdlePinMin', 'planLabBufferDays',
] as const
export type PlanSettingKey = (typeof PLAN_SETTING_KEYS)[number]

/** The clinic's plan settings (clinic_settings.pricing, 5.6). */
export interface PlanSettings {
  planDeposit: number
  planValidDays: number
  planDiscountPct: number
  planDiscountMaxPct: number
  planPayAllDiscountPct: number
  /** The clinic's own interest-free instalments: off, or the number of months. */
  planInstalments: number | null
  planScanTogether: boolean
  planMaxVisitMin: number
  /** The clinic's visit type (clinic_settings.visit_types) a booked plan visit gets, by its main kind. Empty: none. */
  planVisitTypes: Partial<Record<PlanStepKind, string>>
  /**
   * The languages the clinic's patients read, besides the clinic's own (Q44,
   * change 3): the service editor flags a missing name only in these. Empty:
   * the clinic's own language only.
   */
  planPatientLangs: PlanLang[]
  /** "Ask for a code when accepting a plan" (T9, sql/197): off by default. */
  planAcceptCode: boolean
  /** The Accept screen asks for a PIN after this many idle minutes (T9); 0: never. */
  planIdlePinMin: number
  /** A plan job is due this many working days before the first visit that waits for the lab (T5). */
  planLabBufferDays: number
}
