/**
 * sql/158: a Network order as a whole case (Wivo order v3). Several items,
 * each checked against the catalogue; accepted, ONE job with one work item
 * per item, written as the new-job form writes them. v1 / v2 as before.
 */
import { describe, expect, it, beforeAll } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { PGlite } from '@electric-sql/pglite'
import { freshDb, createTenant, rowsAs, SQL_DIR, type Tenant } from './harness'

let db: PGlite
let A: Tenant
let session: string
const NET = 'aaaaaaaa-0000-4000-8000-000000000158'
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
const v3 = (items: Record<string, unknown>[], over: Record<string, unknown> = {}) => JSON.stringify({
  format: 'wivo-order', version: 3, items, shade: null, due: null, patient_ref: `CASE-${++refs}`, notes: null, ...over,
})
const item = (over: Record<string, unknown>) => ({ work_type: 'Zirconia crown', teeth: '11', options: {}, implants: '', abutment: null, ...over })
const send = (payload: string) => service<string>(`select public.client_new_order($1, $2::jsonb) as r`, [session, payload])
const refused = (payload: string) => serviceError(`select public.client_new_order($1, $2::jsonb)`, [session, payload])

beforeAll(async () => {
  db = await freshDb()
  A = await createTenant(db, 'Dentiks')
  await db.query(`insert into public.clinic_settings (clinic_id, work_types) values ($1, $2::jsonb)
                  on conflict (clinic_id) do update set work_types = excluded.work_types`, [A.clinicId, JSON.stringify([
    { nimi: 'Zirconia crown', hex: '#000', hind: 120, hinnaTyyp: 'hammas' },
    { nimi: 'Bridge', hex: '#000', hind: 100, hinnaTyyp: 'hammas', liik: 'bridge' },
    { nimi: 'Implant crown', hex: '#000', hind: 300 },
    { nimi: 'Wax-up', hex: '#000', kliendiHind: 'request' },
    { nimi: 'Internal', hex: '#000', hind: 10, klientidele: false },
  ])])
  await rowsAs(db, { id: A.ownerId }, `select public.network_save_settings(true, $1, $2, 8)`, ['A'.repeat(43), NET])
  const connect = () => service<{ state: string; session?: string }>(`select public.network_connect($1, $2, gen_random_uuid(), $3::jsonb) as r`,
    [NET, 'cccccccc-0000-4000-8000-000000000158', JSON.stringify({ name: 'Tess Fake', kind: 'person', role: 'technician', company: null, country: 'LV' })])
  await connect()
  const { rows: [{ id }] } = await db.query<{ id: string }>(`select id from public.network_client where org_id = $1`, [A.clinicId])
  await rowsAs(db, { id: A.ownerId }, `select public.network_confirm_client($1, 'clients', '{"prices": true}'::jsonb)`, [id])
  session = (await connect()).session!
}, 120_000)

describe('the catalogue', () => {
  it('says the clinic takes order version 3 (4 since sql/191)', async () => {
    const cat = await service<Record<string, unknown>[]>(`select public.client_catalog($1) as r`, [session])
    expect(cat.every(c => c.order_version === 4)).toBe(true)
    expect(cat.map(c => c.name)).not.toContain('Internal')
  })

  it('and the clinic tooth chart: 28 unless the clinic chose 32', async () => {
    const chart = async () => (await service<Record<string, unknown>[]>(`select public.client_catalog($1) as r`, [session]))[0].tooth_chart
    expect(await chart()).toBe(28)
    await db.query(`update public.clinic_settings set pricing = coalesce(pricing, '{}'::jsonb) || '{"toothChart": 32}'::jsonb where clinic_id = $1`, [A.clinicId])
    expect(await chart()).toBe(32)
    await db.query(`update public.clinic_settings set pricing = pricing - 'toothChart' where clinic_id = $1`, [A.clinicId])
  })
})

describe('a case order', () => {
  it('two crowns, a bridge with a pontic and an implant crown: one order, priced as the sum of its items', async () => {
    const id = await send(v3([
      item({ teeth: '11,21', restoration: 'crown', shade: 'A2', material: 'KATANA STML' }),
      item({ work_type: 'Bridge', teeth: '24,25,26', restoration: 'bridge', pontics: '25' }),
      item({ work_type: 'Implant crown', teeth: '36', implants: '36', restoration: 'implant_crown', abutment: { all: 'Straumann BLX RC', teeth: {} } }),
    ]))
    const { rows: [o] } = await db.query<{ work_type: string; format_version: number; estimated_price: string; price_state: string }>(
      `select work_type, format_version, estimated_price, price_state from public.client_order where id = $1`, [id])
    expect(o).toMatchObject({ work_type: 'Zirconia crown', format_version: 3, price_state: 'estimated' })
    expect(Number(o.estimated_price)).toBe(2 * 120 + 3 * 100 + 300)

    // sql/163: a case order is accepted with a price above 0.
    const [{ job }] = await rowsAs<{ job: string }>(db, { id: A.ownerId }, `select public.accept_client_order($1, null, 840) as job`, [id])
    const { rows: [j] } = await db.query<{ too: string; hambad: string; varv: string; work_items: Record<string, unknown>[] }>(
      `select too, hambad, varv, work_items from public.jobs where id = $1`, [job])
    expect(j.too).toBe('Zirconia crown')
    expect(j.hambad).toBe('11,21,24,25,26,36')
    expect(j.varv).toBe('A2')
    expect(j.work_items).toHaveLength(3)
    expect(j.work_items[0]).toMatchObject({ too: 'Zirconia crown', hambad: '11,21', restoration: 'crown', materjal: 'KATANA STML', shade: { base: 'A2' } })
    expect(j.work_items[1]).toMatchObject({ too: 'Bridge', hambad: '24,25,26', restoration: 'bridge', pontics: '25', bridge: true })
    expect(j.work_items[2]).toMatchObject({ too: 'Implant crown', hambad: '36', implantaadid: '36', kruvi: 'Straumann BLX RC' })
    expect(j.work_items[0]).not.toHaveProperty('implantaadid')
  })

  it('an item "on request" makes the whole case wait for the clinic\'s price', async () => {
    const id = await send(v3([item({}), item({ work_type: 'Wax-up', teeth: '13,12,11' })]))
    const { rows: [o] } = await db.query<{ estimated_price: string | null; price_state: string }>(
      `select estimated_price, price_state from public.client_order where id = $1`, [id])
    expect(o).toEqual({ estimated_price: null, price_state: 'needs_quote' })
  })
})

describe('what is refused', () => {
  it('a type not offered to clients, an implant or pontic not among the teeth, a wrong kind, too many items, unknown fields', async () => {
    expect(await refused(v3([item({ work_type: 'Internal' })]))).toMatch(/not in the clinic's catalogue/)
    expect(await refused(v3([item({ teeth: '36', implants: '37' })]))).toMatch(/implant is not one of the teeth/)
    expect(await refused(v3([item({ work_type: 'Bridge', teeth: '24,26', pontics: '25' })]))).toMatch(/pontic is not one of the teeth/)
    expect(await refused(v3([item({ restoration: 'spaceship' })]))).toMatch(/kind of restoration/)
    expect(await refused(v3([]))).toMatch(/1 to 20 items/)
    expect(await refused(v3(Array.from({ length: 21 }, () => item({}))))).toMatch(/1 to 20 items/)
    expect(await refused(v3([item({ patient_name: 'Mari' })]))).toMatch(/Unknown field in an item/)
    expect(await refused(v3([item({})], { work_type: 'Zirconia crown' }))).toMatch(/Unknown field in the order/)
    expect(await refused(v3([item({ teeth: '36', abutment: { all: 'MIS', teeth: {} } })]))).toMatch(/needs an implant/)
    expect(await refused(v3([item({ material: 'x'.repeat(81) })]))).toMatch(/too long/)
    expect(await refused(v3([item({})], { patient_ref: '' }))).toMatch(/patient reference/)
  })

  it('a version 1 order is taken as before; an unknown version is not', async () => {
    const id = await send(JSON.stringify({ format: 'wivo-order', version: 1, work_type: 'Zirconia crown', teeth: '11', options: {},
      shade: 'A2', due: null, patient_ref: `CASE-${++refs}`, notes: null }))
    expect(id).toMatch(/^[0-9a-f-]{36}$/)
    expect(await refused(v3([item({})], { version: 5 }))).toMatch(/v1, v2, v3 or v4/)
  })
})

describe('the read-only check (sql/maintenance/check-order-cases.sql)', () => {
  it('runs and changes nothing', async () => {
    const sql = readFileSync(join(SQL_DIR, 'maintenance', 'check-order-cases.sql'), 'utf8')
    expect(sql.replace(/--.*$/gm, '')).not.toMatch(/\b(insert|update|delete|create|alter|drop|grant|revoke|truncate)\b/i)
    const rows = (await db.exec(sql))[0].rows as { takes_v3: boolean }[]
    expect(rows.length).toBeGreaterThan(0)
    expect(rows.every(r => r.takes_v3)).toBe(true)
  })
})
