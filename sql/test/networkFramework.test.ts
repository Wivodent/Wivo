/**
 * sql/191: Network orders of version 4, a shared bar (docs/PLAN-FRAMEWORK.md
 * §11). A bar is an item of the order on other items, by their place; the
 * catalogue says which types are frameworks; the estimate prices the bar once
 * by its type; accepting maps the places to the new job items' ids. Version 3
 * is taken as before; a malformed bar is refused when it comes in and left
 * out (never trusted) when accepted; another clinic sees and accepts nothing;
 * a database before 191 refuses version 4 by name.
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
const NET = 'aaaaaaaa-0000-4000-8000-000000000191'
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
  ])])
  stages = (await db.query<{ s: string[] }>(`select public.stage_order($1) as s`, [A.clinicId])).rows[0].s
  await rowsAs(db, { id: A.ownerId }, `select public.network_save_settings(true, $1, $2, 8)`, ['A'.repeat(43), NET])
  const connect = () => service<{ state: string; session?: string }>(`select public.network_connect($1, $2, gen_random_uuid(), $3::jsonb) as r`,
    [NET, 'cccccccc-0000-4000-8000-000000000191', JSON.stringify({ name: 'Dr Ozola', kind: 'person', role: 'doctor', company: null, country: 'LV' })])
  await connect()
  const { rows: [{ id }] } = await db.query<{ id: string }>(`select id from public.network_client where org_id = $1`, [A.clinicId])
  await rowsAs(db, { id: A.ownerId }, `select public.network_confirm_client($1, 'clients', '{"prices": true, "status": true}'::jsonb)`, [id])
  session = (await connect()).session!
}, 120_000)

describe('the catalogue (sql/191)', () => {
  it('says order version 4, and which types are frameworks with the option they stand for', async () => {
    const cat = await service<Record<string, unknown>[]>(`select public.client_catalog($1) as r`, [session])
    expect(cat.every(c => c.order_version === 4)).toBe(true)
    const by = new Map(cat.map(c => [c.name as string, c]))
    expect(by.get('Titanium bar')).toMatchObject({ framework: true, framework_option: 'metal-bar' })
    expect(by.get('PEEK bar')).toMatchObject({ framework: true })
    expect(by.get('PEEK bar')).not.toHaveProperty('framework_option')
    expect(by.get('Zirconia crown')).not.toHaveProperty('framework')
  })
})

describe('a version 4 order with a bar', () => {
  it('comes in: the estimate prices the bar once by its type (5 units x 144), the order\'s work type its first item\'s', async () => {
    const o = await send(order(4, [BRIDGE, CROWNS, bar([0, 1])]))
    const { rows: [row] } = await db.query<{ estimated_price: string; work_type: string; format_version: number }>(
      `select estimated_price, work_type, format_version from public.client_order where id = $1`, [o])
    expect(Number(row.estimated_price)).toBe(400 + 2 * 120 + 5 * 144)
    expect(row).toMatchObject({ work_type: 'Implant bridge', format_version: 4 })
    // A bar listed first: the work type is still the first item that is not a bar.
    const first = await send(order(4, [bar([1, 2]), BRIDGE, CROWNS]))
    expect((await db.query<{ work_type: string }>(`select work_type from public.client_order where id = $1`, [first])).rows[0].work_type).toBe('Implant bridge')
  })

  it('accepted: one job, the bar\'s `on` holds the new ids of its items, its kind framework, no bridge; the flow names the bar by its place', async () => {
    const o = await send(order(4, [BRIDGE, CROWNS, bar([0, 1])]))
    const flow = [
      { stage_key: stages[0], items: ['2'], people: [], skipped: false },
      { stage_key: stages[1], items: ['0', '1', '2'], people: [], skipped: false },
    ]
    expect(await accept(o, 1360, flow)).toBeNull()
    const { too, work_items: items } = await jobItems(o)
    expect(too).toBe('Implant bridge')
    expect(items).toHaveLength(3)
    const [b, c, f] = items
    expect(f).toMatchObject({ too: 'Titanium bar', hambad: '15,14,13,12,11', restoration: 'framework', framework: { on: [b.id, c.id] } })
    expect(f).not.toHaveProperty('bridge')
    expect(b).not.toHaveProperty('framework')
    expect(b).toMatchObject({ restoration: 'implant_bridge', bridge: true })
    const nodes = (await db.query<{ items: string[] }>(
      `select s.work_item_ids as items from public.job_stage s join public.client_order o on o.job_id = s.job_id where o.id = $1 order by s.position`, [o])).rows
    expect(nodes.map(n => n.items)).toEqual([[f.id], [b.id, c.id, f.id]])
  })

  it('refused when it comes in: on itself, on a bar, an item twice or on two bars, a place it lacks, teeth not the union, both jaws, not a framework type', async () => {
    const bad = (items: Record<string, unknown>[]) => refused(order(4, items))
    expect(await bad([BRIDGE, CROWNS, bar([2])])).toMatch(/names the items/)
    expect(await bad([BRIDGE, CROWNS, bar([0, 1]), bar([2])])).toMatch(/names the items/)
    expect(await bad([BRIDGE, CROWNS, bar([0, 0, 1])])).toMatch(/names the items/)
    expect(await bad([BRIDGE, CROWNS, bar([0], { teeth: '15,14,13' }), bar([0, 1])])).toMatch(/names the items/)
    expect(await bad([BRIDGE, CROWNS, bar([0, 7])])).toMatch(/names the items/)
    expect(await bad([BRIDGE, CROWNS, bar(['0', '1'])])).toMatch(/names the items/)
    expect(await bad([BRIDGE, CROWNS, bar([])])).toMatch(/names the items/)
    expect(await bad([BRIDGE, CROWNS, bar(null)])).toMatch(/names the items/)
    expect(await bad([BRIDGE, CROWNS, bar([0, 1], { teeth: '15,14,13,12' })])).toMatch(/teeth are its items/)
    expect(await bad([BRIDGE, item({ teeth: '42,41' }), bar([0, 1], { teeth: '15,14,13,42,41' })])).toMatch(/one jaw/)
    expect(await bad([BRIDGE, CROWNS, bar([0, 1], { work_type: 'Zirconia crown' })])).toMatch(/framework type/)
    // The key and the kind go together.
    expect(await bad([BRIDGE, CROWNS, bar([0, 1], { restoration: 'bar' })])).toMatch(/kind of restoration/)
    expect(await bad([BRIDGE, item({ restoration: 'framework' })])).toMatch(/kind of restoration/)
    // Nothing about the patient travels on a bar either.
    expect(await bad([BRIDGE, CROWNS, bar([0, 1], { patient: 'Mari' })])).toMatch(/Unknown field/)
  })

  it('a malformed bar that got in anyway is left out on accepting, never trusted: only the other items it names', async () => {
    const payload = JSON.parse(order(4, [BRIDGE, CROWNS, bar([0, 2, 9, '1', 1.5])]))
    const { rows: [{ client_id }] } = await db.query<{ client_id: string }>(`select id as client_id from public.network_client where org_id = $1`, [A.clinicId])
    const { rows: [{ id }] } = await db.query<{ id: string }>(
      `insert into public.client_order (org_id, client_id, format_version, payload, work_type, patient_ref, due, estimated_price, price_state)
       values ($1, $2, 4, $3::jsonb, 'Implant bridge', $4, null, null, 'estimated') returning id`, [A.clinicId, client_id, JSON.stringify(payload), payload.patient_ref])
    expect(await accept(id, 1000)).toBeNull()
    const { work_items: items } = await jobItems(id)
    expect(items[2]).toMatchObject({ restoration: 'framework', framework: { on: [items[0].id] } })
  })
})

describe('older clients and other clinics', () => {
  it('a version 3 order is taken and accepted as before: no bar, no framework key; a bar in it is refused', async () => {
    const o = await send(order(3, [BRIDGE, CROWNS]))
    expect(await accept(o, 640)).toBeNull()
    const { work_items: items } = await jobItems(o)
    expect(items.map(i => i.too)).toEqual(['Implant bridge', 'Zirconia crown'])
    expect(items.some(i => 'framework' in i)).toBe(false)
    expect(await refused(order(3, [BRIDGE, CROWNS, bar([0, 1])]))).toMatch(/Unknown field in an item/)
    expect(await refused(order(3, [BRIDGE, item({ restoration: 'framework' })]))).toMatch(/kind of restoration/)
  })

  it('another clinic sees nothing of the order and cannot accept it', async () => {
    const o = await send(order(4, [BRIDGE, CROWNS, bar([0, 1])]))
    expect(await rowsAs(db, { id: B.ownerId }, `select id from public.client_order where id = $1`, [o])).toEqual([])
    expect(await errorAs(db, { id: B.ownerId }, `select public.accept_client_order($1, null, 100, null, null)`, [o])).toMatch(/Order not found/)
    expect(await rowsAs(db, { id: B.ownerId }, `select id from public.jobs where work_items::text like '%Titanium bar%'`)).toEqual([])
  })

  it('the read-only check: takes v4, two framework types, its v4 orders and bars, none broken', async () => {
    const rows = (await db.query<Record<string, unknown>>(
      readFileSync(join(SQL_DIR, 'maintenance', 'check-order-framework.sql'), 'utf8'))).rows
    const a = rows.find(r => r.clinic === 'Fullgevity')!
    expect(a).toMatchObject({ takes_v4: true })
    expect(Number(a.framework_types)).toBe(2)
    expect(Number(a.v4_orders)).toBeGreaterThanOrEqual(4)
    expect(Number(a.v4_accepted)).toBeGreaterThanOrEqual(2)
    expect(Number(a.bars_broken)).toBe(0)
    expect(Number(rows.find(r => r.clinic === 'Other lab')!.v4_orders)).toBe(0)
  })

  it('a database before 191 refuses a version 4 order by name (the app sends 4 only to a clinic whose catalogue says 4)', async () => {
    // sql/158's client_new_order and order_case_problem, as a clinic before 191 has them.
    const src = readFileSync(join(SQL_DIR, '158_order_cases.sql'), 'utf8')
    const fn = (start: string) => { const i = src.indexOf(start); return src.slice(i, src.indexOf('\n$$;\n', i) + 5) }
    await db.exec(fn('create or replace function public.order_case_problem(') + fn('create or replace function public.client_new_order('))
    expect(await refused(order(4, [BRIDGE, CROWNS, bar([0, 1])]))).toMatch(/Not a Wivo order \(v1, v2 or v3\)/)
    // Version 3 still goes in.
    expect(await refused(order(3, [BRIDGE, CROWNS]))).toBeNull()
  })
})
