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
}

const key = (org: string, workType: string) => `${org}|${workType.trim().toLowerCase()}`

/** The latest price per unit this clinic paid each partner for each work type. */
export function partnerUnitPrices(rows: readonly PartnerPriceRow[]): Map<string, number> {
  const out = new Map<string, { at: string; unit: number }>()
  for (const r of rows) {
    if (!r.work_type?.trim() || r.partner_price == null || !(r.partner_price > 0)) continue
    const k = key(r.partner_org, r.work_type)
    const unit = Math.round((r.partner_price / Math.max(r.teeth, 1)) * 100) / 100
    const had = out.get(k)
    if (!had || r.created_at > had.at) out.set(k, { at: r.created_at, unit })
  }
  return new Map([...out].map(([k, v]) => [k, v.unit]))
}

export const partnerUnitOf = (prices: ReadonlyMap<string, number>, org: string | null | undefined, workType: string | null | undefined): number | null =>
  org && workType?.trim() ? prices.get(key(org, workType)) ?? null : null

export interface LabCost {
  cost: number
  source: 'own' | 'partner'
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
}): LabCost | null {
  const cost = i.madeBy === 'partner'
    ? (i.partnerUnit != null ? Math.round(i.partnerUnit * Math.max(i.units, 1) * 100) / 100 : null)
    : i.ownAmount
  if (cost == null || !Number.isFinite(cost)) return null
  return { cost, source: i.madeBy === 'partner' ? 'partner' : 'own', margin: Math.round((i.patientTotal - cost) * 100) / 100 }
}
