/**
 * sql/195: a bar priced per implant (docs/OPEN-QUESTIONS.md Q34). The clinic
 * chooses per bar, per unit of the span, or per implant that carries it; per
 * implant counts the distinct implants of the items on the bar, never a
 * number the order sends.
 */
import { describe, expect, it, beforeAll } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { PGlite } from '@electric-sql/pglite'
import { freshDb, createTenant, rowsAs, errorAs, SQL_DIR, type Tenant } from './harness'

let db: PGlite
let A: Tenant
let B: Tenant
let session: string
let stages: string[]
const NET = 'aaaaaaaa-0000-4000-8000-000000000195'
let refs = 0

async function service<T = unknown>(sql: string, params: unknown[] = []): Promise<T> {
  await db.query(`select set_config('request.jwt.claims', '{"role":"service_role"}', false)`)
  await db.exec('set role service_role')
  try {
    const { rows } = await db.query<{ r: T }>(sql, params)
    return rows[0]?.r as T
  } finally {
    await db.exec('reset role')
    await db.query(`select set_config('request.jwt.claims', '', false)`)
  }
}
async function serviceError(sql: string, params: unknown[] = []): Promise<string | null> {
  try { await service(sql, params); return null } catch (e) { return (e as Error).message }
}
const order = (version: number, items: Record<string, unknown>[]) => JSON.stringify({
  format: 'wivo-order', version, items, shade: 'A2', due: null, patient_ref: `BAR-${++refs}`, notes: null,
})
const item = (over: Record<string, unknown>) => ({ work_type: 'Zirconia crown', teeth: '11', options: {}, implants: '', abutment: null, ...over })
const BRIDGE = item({ work_type: 'Implant bridge', teeth: '15,14,13', implants: '15,13', restoration: 'implant_bridge', pontics: '14' })
const CROWNS = item({ teeth: '12,11', restoration: 'crown' })
const bar = (on: unknown, over: Record<string, unknown> = {}) =>
  item({ work_type: 'Titanium bar', teeth: '15,14,13,12,11', restoration: 'framework', framework: { on }, ...over })
const send = (payload: string) => service<string>(`select public.client_new_order($1, $2::jsonb) as r`, [session, payload])
const refused = (payload: string) => serviceError(`select public.client_new_order($1, $2::jsonb)`, [session, payload])
const accept = (order: string, price: number, flow: unknown = null) =>
  errorAs(db, { id: A.ownerId }, `select public.accept_client_order($1, null, $2, $3::jsonb, null)`, [order, price, flow === null ? null : JSON.stringify(flow)])
const jobItems = async (order: string) => (await db.query<{ too: string; work_items: Record<string, unknown>[] }>(
  `select j.too, j.work_items from public.jobs j join public.client_order o on o.job_id = j.id where o.id = $1`, [order])).rows[0]

beforeAll(async () => {
  db = await freshDb()
  A = await createTenant(db, 'Fullgevity')
  B = await createTenant(db, 'Other lab')
  await db.query(`insert into public.clinic_settings (clinic_id, work_types) values ($1, $2::jsonb)
                  on conflict (clinic_id) do update set work_types = excluded.work_types`, [A.clinicId, JSON.stringify([
    { nimi: 'Zirconia crown', hex: '#000', hind: 120, hinnaTyyp: 'hammas' },
    { nimi: 'Implant bridge', hex: '#000', hind: 400 },
    { nimi: 'Titanium bar', hex: '#000', hind: 144, hinnaTyyp: 'hammas', raam: true, raamValik: 'metal-bar' },
    { nimi: 'PEEK bar', hex: '#000', hind: 650, raam: true },
    { nimi: 'Implant bar', hex: '#000', hind: 300, hinnaTyyp: 'hammas', raam: true, raamYhik: 'implant',
      astmed: [{ alates: 4, hind: 250 }] },
  ])])
  stages = (await db.query<{ s: string[] }>(`select public.stage_order($1) as s`, [A.clinicId])).rows[0].s
  await rowsAs(db, { id: A.ownerId }, `select public.network_save_settings(true, $1, $2, 8)`, ['A'.repeat(43), NET])
  const connect = () => service<{ state: string; session?: string }>(`select public.network_connect($1, $2, gen_random_uuid(), $3::jsonb) as r`,
    [NET, 'cccccccc-0000-4000-8000-000000000195', JSON.stringify({ name: 'Dr Ozola', kind: 'person', role: 'doctor', company: null, country: 'LV' })])
  await connect()
  const { rows: [{ id }] } = await db.query<{ id: string }>(`select id from public.network_client where org_id = $1`, [A.clinicId])
  await rowsAs(db, { id: A.ownerId }, `select public.network_confirm_client($1, 'clients', '{"prices": true, "status": true}'::jsonb)`, [id])
  session = (await connect()).session!
}, 120_000)

const estimate = async (o: string) => Number((await db.query<{ p: string | null }>(
  `select estimated_price::text as p from public.client_order where id = $1`, [o])).rows[0].p ?? NaN)
const implantBar = (on: unknown, over: Record<string, unknown> = {}) => bar(on, { work_type: 'Implant bar', ...over })
const ON_4 = item({ work_type: 'Implant bridge', teeth: '15,14,13,12', implants: '15,12', restoration: 'implant_bridge', pontics: '14,13' })
const ON_2 = item({ work_type: 'Implant bridge', teeth: '22,23,24,25', implants: '22,25', restoration: 'implant_bridge', pontics: '23,24' })

describe('the catalogue (sql/195)', () => {
  it('says framework_unit implant for a bar priced per implant, nothing for the others', async () => {
    const cat = await service<Record<string, unknown>[]>(`select public.client_catalog($1) as r`, [session])
    const by = new Map(cat.map(c => [c.name as string, c]))
    expect(by.get('Implant bar')).toMatchObject({ framework: true, unit: 'hammas', framework_unit: 'implant' })
    expect(by.get('Titanium bar')).not.toHaveProperty('framework_unit')
    expect(by.get('Zirconia crown')).not.toHaveProperty('framework_unit')
  })
})

describe('the estimate of a bar priced per implant', () => {
  it('two implants carry the bar: 2 x 300, not its 5 units of span', async () => {
    const o = await send(order(4, [BRIDGE, CROWNS, implantBar([0, 1])]))
    expect(await estimate(o)).toBe(400 + 2 * 120 + 2 * 300)
  })

  it('four implants across two bridges: the tier from 4 applies (4 x 250)', async () => {
    const o = await send(order(4, [ON_4, ON_2, implantBar([0, 1], { teeth: '15,14,13,12,22,23,24,25' })]))
    expect(await estimate(o)).toBe(400 + 400 + 4 * 250)
  })

  it('an implant counted once, and items not on the bar do not count', async () => {
    // The bar on the bridge only: its two implants; the crowns are not on it.
    const o = await send(order(4, [BRIDGE, CROWNS, implantBar([0], { teeth: '15,14,13' })]))
    expect(await estimate(o)).toBe(400 + 2 * 120 + 2 * 300)
  })

  it('no implant under the bar: no estimate, the clinic quotes', async () => {
    const o = await send(order(4, [CROWNS, implantBar([0], { teeth: '12,11' })]))
    expect((await db.query<{ p: string | null }>(`select estimated_price::text as p from public.client_order where id = $1`, [o])).rows[0].p).toBeNull()
  })

  it('an order cannot say how many implants carry its bar', async () => {
    expect(await refused(order(4, [BRIDGE, CROWNS, implantBar([0, 1], { _implants: 40 })]))).toBeTruthy()
  })

  it('a bar priced per unit of its span is priced as before (5 x 144)', async () => {
    const o = await send(order(4, [BRIDGE, CROWNS, bar([0, 1])]))
    expect(await estimate(o)).toBe(400 + 2 * 120 + 5 * 144)
  })
})

describe('the read-only check (sql/maintenance/check-order-bar-implant.sql)', () => {
  it('passes on a migrated database', async () => {
    const rows = (await db.query<{ check: string; ok: boolean }>(readFileSync(join(SQL_DIR, 'maintenance', 'check-order-bar-implant.sql'), 'utf8'))).rows
    expect(rows.filter(r => !r.ok)).toEqual([])
    expect(rows.length).toBe(5)
  })
})
