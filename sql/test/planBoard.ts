/**
 * The boards' Plan A as rows (docs/PLAN-TREATMENT-PLAN.md 6, fixtures 1-4),
 * for the PGlite tests of sql/177 and sql/178: the five items, the four
 * visits of fixture 2 on its calendar, and each step at its visit, billing
 * where the clinic's steps say. The same numbers as shared/plan/plan.test.ts.
 */
import type { PGlite } from '@electric-sql/pglite'
import { rowsAs, type Actor } from './harness'

export interface Board {
  plan: string
  option: string
  items: Record<'x47' | 'i36' | 'b35' | 'e21' | 'c17', string>
  visits: string[]
  steps: Record<string, string>
}

/** The four visits' days (fixture 2) and a time on each. */
export const BOARD_DAYS = ['2026-12-14', '2027-03-15', '2027-03-22', '2027-03-30']

/**
 * Plan A of a new draft for this patient, made by `who` as the app saves it.
 * `times`: every visit gets a time (10:00 in Tallinn) or none.
 */
export async function makeBoard(db: PGlite, who: Actor, org: string, patient: string, doctor: string, times = true): Promise<Board> {
  const q = async <T = Record<string, unknown>>(sql: string, params: unknown[]): Promise<T[]> => rowsAs<T>(db, who, sql, params)
  const [{ id: plan }] = await q<{ id: string }>(
    `insert into public.treatment_plans (org_id, patient_id, doctor_id, title) values ($1, $2, $3, 'Lower left and front') returning id`, [org, patient, doctor])
  const [{ id: option }] = await q<{ id: string }>(
    `insert into public.treatment_plan_options (org_id, plan_id, label, discount_pct) values ($1, $2, 'A', 5) returning id`, [org, plan])
  const item = async (service: string, teeth: number[], unit: number, qty: number, sort: number, extra: Record<string, unknown> = {}) => {
    const cols = ['org_id', 'plan_id', 'option_id', 'service_id', 'names', 'teeth', 'unit_price', 'qty', 'sort', ...Object.keys(extra)]
    const vals = [org, plan, option, service, JSON.stringify({ nimi: service }), `{${teeth.join(',')}}`, unit, qty, sort, ...Object.values(extra)]
    const [{ id }] = await q<{ id: string }>(
      `insert into public.treatment_plan_items (${cols.join(', ')}) values (${cols.map((_, i) => `$${i + 1}`).join(', ')}) returning id`, vals)
    return id
  }
  const items = {
    x47: await item('extraction', [47], 90, 1, 0),
    i36: await item('implant', [36], 1150, 1, 1),
    b35: await item('bridge', [35, 36, 37], 240, 3, 2, { material_key: 'zr', lab_days: 5 }),
    e21: await item('emax', [21, 22], 420, 2, 3, { material_key: 'emax', made_by: 'partner', lab_days: 5, extra_days: 4, lab_note: 'contact light' }),
    c17: await item('crown', [17], 320, 1, 4, { material_key: 'zr', lab_days: 5 }),
  }
  const kinds = ['surgery', 'scan', 'fit', 'fit']
  const chair = [90, 20, 45, 45]
  const visits: string[] = []
  for (let i = 0; i < 4; i++) {
    const [{ id }] = await q<{ id: string }>(
      `insert into public.treatment_plan_visits (org_id, plan_id, option_id, seq, kind, day, start, chair_min)
       values ($1, $2, $3, $4, $5, $6::date, case when $7 then ($6::date + time '10:00') at time zone 'Europe/Tallinn' end, $8) returning id`,
      [org, plan, option, i + 1, kinds[i], BOARD_DAYS[i], times, chair[i]])
    visits.push(id)
  }
  const steps: Record<string, string> = {}
  const step = async (key: string, itemId: string, no: number, kind: string, visit: number, bills: boolean, wait = 0, lab = false) => {
    const [{ id }] = await q<{ id: string }>(
      `insert into public.treatment_plan_steps (org_id, plan_id, item_id, step_no, title, kind, plan_visit_id, bills, wait_days, wait_lab)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) returning id`,
      [org, plan, itemId, no, kind, kind, visits[visit], bills, wait, lab])
    steps[key] = id
  }
  await step('x47:0', items.x47, 0, 'treatment', 0, true)
  await step('i36:0', items.i36, 0, 'surgery', 0, true)
  await step('i36:1', items.i36, 1, 'scan', 1, false, 90)
  await step('b35:0', items.b35, 0, 'scan', 1, false)
  await step('c17:0', items.c17, 0, 'scan', 1, false)
  await step('e21:0', items.e21, 0, 'scan', 1, false)
  await step('b35:1', items.b35, 1, 'fit', 2, true, 5, true)
  await step('c17:1', items.c17, 1, 'fit', 2, true, 5, true)
  await step('e21:1', items.e21, 1, 'fit', 3, true, 9, true)
  return { plan, option, items, visits, steps }
}

/** A token's `amr` as GoTrue writes it after a code entered `ago` seconds ago. */
export const freshAmr = (ago = 5) => {
  const now = Math.floor(Date.now() / 1000)
  return [{ method: 'totp', timestamp: now - ago }, { method: 'password', timestamp: now - 3600 }]
}
