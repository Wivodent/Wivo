/**
 * Test finding T7 (Kevin, 2026-12-04): a doctor-only line on a plan item, the
 * lab's cost and the margin. Never shown to the patient (not on the options
 * view, the PDF, the snapshot or the second screen).
 *
 * - Made in-house: the clinic's own price for the work type (Settings, Work
 *   types & prices), for the item's teeth.
 * - Made by a partner: what this clinic last paid that partner for the same
 *   work type, per unit, from its own shared jobs (job_share.partner_price
 *   over the job's teeth). Wivo has no partner price list of its own; the
 *   price is agreed in each share.
 *
 * Wivo only adds up prices; it never suggests a maker or a treatment.
 */

export interface PartnerPriceRow {
  partner_org: string
  partner_price: number | null
  /** The job's work type (jobs.too). */
  work_type: string | null
  /** The job's teeth count (jobs.hambad); 0 counts as one unit. */
  teeth: number
  created_at: string
  /** The job's number (jobs.job_code), to say where the price came from. */
  job_code?: string | null
}

/** A partner's last price per unit for a work type, and where it came from (Kevin 2026-12-04). */
export interface PartnerUnit {
  unit: number
  /** The job it was agreed on, e.g. "123"; null when the job has no number. */
  jobCode: string | null
  /** When it was shared. */
  at: string
}

const key = (org: string, workType: string) => `${org}|${workType.trim().toLowerCase()}`

/** The latest price per unit this clinic paid each partner for each work type, with the job it came from. */
export function partnerUnitSources(rows: readonly PartnerPriceRow[]): Map<string, PartnerUnit> {
  const out = new Map<string, PartnerUnit>()
  for (const r of rows) {
    if (!r.work_type?.trim() || r.partner_price == null || !(r.partner_price > 0)) continue
    const k = key(r.partner_org, r.work_type)
    const unit = Math.round((r.partner_price / Math.max(r.teeth, 1)) * 100) / 100
    const had = out.get(k)
    if (!had || r.created_at > had.at) out.set(k, { at: r.created_at, unit, jobCode: r.job_code?.trim() || null })
  }
  return out
}

/** The latest price per unit this clinic paid each partner for each work type. */
export function partnerUnitPrices(rows: readonly PartnerPriceRow[]): Map<string, number> {
  return new Map([...partnerUnitSources(rows)].map(([k, v]) => [k, v.unit]))
}

export const partnerUnitOf = (prices: ReadonlyMap<string, number>, org: string | null | undefined, workType: string | null | undefined): number | null =>
  org && workType?.trim() ? prices.get(key(org, workType)) ?? null : null

/** Where a partner's price came from (the job and the day), or null. */
export const partnerSourceOf = (sources: ReadonlyMap<string, PartnerUnit>, org: string | null | undefined, workType: string | null | undefined): PartnerUnit | null =>
  org && workType?.trim() ? sources.get(key(org, workType)) ?? null : null

export interface LabCost {
  cost: number
  /** 'set': the doctor's own figure for this plan (sql/203). */
  source: 'own' | 'partner' | 'set'
  /** The patient's price less the lab's cost. */
  margin: number
}

/**
 * The item's lab cost and margin; null when the cost is not known (no price
 * for the work type, or no earlier share with this partner for it).
 */
export function labCostOf(i: {
  madeBy: 'in_house' | 'partner'
  /** The units the lab makes: the teeth, else the quantity. */
  units: number
  /** In-house: the work type's own price for these units (workTypePriceFor's amount). */
  ownAmount: number | null
  /** By a partner: its last price per unit for this work type. */
  partnerUnit: number | null
  /** What the patient pays for the item. */
  patientTotal: number
  /** The doctor's own figure for this plan, for all the units (sql/203); it wins. */
  set?: number | null
}): LabCost | null {
  if (i.set != null && Number.isFinite(i.set) && i.set >= 0) {
    return { cost: i.set, source: 'set', margin: Math.round((i.patientTotal - i.set) * 100) / 100 }
  }
  const cost = i.madeBy === 'partner'
    ? (i.partnerUnit != null ? Math.round(i.partnerUnit * Math.max(i.units, 1) * 100) / 100 : null)
    : i.ownAmount
  if (cost == null || !Number.isFinite(cost)) return null
  return { cost, source: i.madeBy === 'partner' ? 'partner' : 'own', margin: Math.round((i.patientTotal - cost) * 100) / 100 }
}
