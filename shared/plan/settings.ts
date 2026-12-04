/**
 * The clinic's plan settings (docs/PLAN-TREATMENT-PLAN.md 5.6): money and
 * calendar arithmetic only, in clinic_settings.pricing. None of them has a
 * clinical meaning: the deposit, how long prices hold, the discounts, the
 * longest visit and whether scans share a visit.
 */
import type { PlanSettings, PlanStepKind } from './types'
import { PLAN_LANGS, PLAN_STEP_KINDS, type PlanLang } from '../portal/publicService'

export const PLAN_SETTINGS_DEFAULTS: PlanSettings = {
  planDeposit: 500,
  planValidDays: 30,
  planDiscountPct: 0,
  planDiscountMaxPct: 10,
  planPayAllDiscountPct: 0,
  planInstalments: null,
  planScanTogether: true,
  planMaxVisitMin: 120,
  planVisitTypes: {},
  planPatientLangs: [],
  planAcceptCode: false,
  planIdlePinMin: 15,
  planLabBufferDays: 1,
}

const num = (v: unknown, lo: number, hi: number): number | undefined => {
  const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() ? Number(v) : NaN
  return Number.isFinite(n) && n >= lo && n <= hi ? n : undefined
}

/** The settings as stored (any shape), with every missing or wrong value at its default. */
export function planSettingsOf(raw: unknown): PlanSettings {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  const d = PLAN_SETTINGS_DEFAULTS
  const max = num(r.planDiscountMaxPct, 0, 100) ?? d.planDiscountMaxPct
  const months = num(r.planInstalments, 2, 60)
  return {
    planDeposit: num(r.planDeposit, 0, 1e6) ?? d.planDeposit,
    planValidDays: num(r.planValidDays, 1, 365) ?? d.planValidDays,
    planDiscountMaxPct: max,
    planDiscountPct: Math.min(num(r.planDiscountPct, 0, 100) ?? d.planDiscountPct, max),
    planPayAllDiscountPct: num(r.planPayAllDiscountPct, 0, 100) ?? d.planPayAllDiscountPct,
    planInstalments: months !== undefined ? Math.round(months) : null,
    planScanTogether: typeof r.planScanTogether === 'boolean' ? r.planScanTogether : d.planScanTogether,
    planMaxVisitMin: num(r.planMaxVisitMin, 15, 600) ?? d.planMaxVisitMin,
    planVisitTypes: visitTypesOf(r.planVisitTypes),
    planPatientLangs: Array.isArray(r.planPatientLangs)
      ? PLAN_LANGS.filter(l => (r.planPatientLangs as unknown[]).includes(l))
      : [],
    planAcceptCode: r.planAcceptCode === true,
    planIdlePinMin: Math.round(num(r.planIdlePinMin, 0, 120) ?? d.planIdlePinMin),
    planLabBufferDays: Math.round(num(r.planLabBufferDays, 0, 30) ?? d.planLabBufferDays),
  }
}

/** The languages whose words a service needs (Q44, change 3): the clinic's own first, then its patients'. */
export function patientLangsOf(settings: Pick<PlanSettings, 'planPatientLangs'>, clinicLang: PlanLang): PlanLang[] {
  return [clinicLang, ...settings.planPatientLangs.filter(l => l !== clinicLang)]
}

/** The visit type per step kind, as stored: only the known kinds, only a name. */
function visitTypesOf(raw: unknown): Partial<Record<PlanStepKind, string>> {
  const out: Partial<Record<PlanStepKind, string>> = {}
  if (!raw || typeof raw !== 'object') return out
  for (const k of PLAN_STEP_KINDS) {
    const v = (raw as Record<string, unknown>)[k]
    if (typeof v === 'string' && v.trim()) out[k] = v.trim()
  }
  return out
}

/** The doctor's package discount, kept within 0 and the clinic's maximum. */
export function clampDiscountPct(pct: number, settings: Pick<PlanSettings, 'planDiscountMaxPct'>): number {
  if (!Number.isFinite(pct) || pct <= 0) return 0
  return Math.min(pct, settings.planDiscountMaxPct)
}

/**
 * T1 (sql/199): the owner and an admin may give more than the clinic's
 * maximum, up to 100 %, with a short reason; everyone else is kept within it.
 */
export function discountPctFor(pct: number, settings: Pick<PlanSettings, 'planDiscountMaxPct'>, mayGoOver: boolean): number {
  if (!Number.isFinite(pct) || pct <= 0) return 0
  return mayGoOver ? Math.min(pct, 100) : clampDiscountPct(pct, settings)
}

/** A discount above the clinic's maximum needs a reason (3 characters at least); false otherwise. */
export function discountNeedsReason(pct: number | null | undefined, reason: string | null | undefined, settings: Pick<PlanSettings, 'planDiscountMaxPct'>): boolean {
  return (pct ?? 0) > settings.planDiscountMaxPct && (reason?.trim().length ?? 0) < 3
}
