/**
 * sql/163: Network orders and the case model (Kevin, 2026-11-30).
 *
 * network.orders gates seeing, accepting, quoting, pricing, rejecting and
 * messaging; accepting a case order makes one job with its flow (the items by
 * their place in the order) and each item's price; a price is above 0; a
 * quote keeps its flow for the client's approval; a flow job whose last step
 * is done is ready for the client (and the client is told); a file the
 * client sends after accepting lands in the job's Files, marked from the
 * client; the read-only check lists who lost access.
 */
import { describe, expect, it, beforeAll } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { PGlite } from '@electric-sql/pglite'
import { freshDb, createTenant, createUser, rowsAs, errorAs, grant, SQL_DIR, type Tenant } from './harness'

let db: PGlite
let A: Tenant
let session: string
let tech: string
let secretary: string
let admin: string
let stages: string[]
const NET = 'aaaaaaaa-0000-4000-8000-000000000163'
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
const v3 = (items: Record<string, unknown>[]) => JSON.stringify({
  format: 'wivo-order', version: 3, items, shade: null, due: null, patient_ref: `NET-${++refs}`, notes: null,
})
const item = (over: Record<string, unknown>) => ({ work_type: 'Zirconia crown', teeth: '11', options: {}, implants: '', abutment: null, ...over })
const send = (payload: string) => service<string>(`select public.client_new_order($1, $2::jsonb) as r`, [session, payload])
const accept = (who: string, order: string, price: number | null, flow: unknown = null, prices: unknown = null) =>
  errorAs(db, { id: who }, `select public.accept_client_order($1, null, $2, $3::jsonb, $4::jsonb)`,
    [order, price, flow === null ? null : JSON.stringify(flow), prices === null ? null : JSON.stringify(prices)])
const jobOf = async (order: string) => (await db.query<{ job_id: string }>(`select job_id from public.client_order where id = $1`, [order])).rows[0].job_id
const nodesOf = async (job: string) => (await db.query<{ id: string; stage_key: string; items: string[] | null; people: string[] }>(
  `select s.id, s.stage_key, s.work_item_ids as items,
          coalesce(array_agg(p.profile_id::text) filter (where p.profile_id is not null), '{}') as people
     from public.job_stage s left join public.job_stage_person p on p.job_stage_id = s.id
    where s.job_id = $1 group by s.id order by s.position`, [job])).rows
const statusFor = async (order: string) => (await db.query<{ s: string }>(
  `select public.client_order_status(o, true) as s from public.client_order o where id = $1`, [order])).rows[0].s
const clientNotices = async (order: string) => (await db.query<{ kind: string }>(
  `select kind from public.client_notification where order_id = $1 order by created_at`, [order])).rows.map(r => r.kind)

async function member(name: string, perms: string[], orgRole: string | null = null): Promise<string> {
  const id = await createUser(db, name)
  await db.query(`update public.profiles set clinic_id = $1, role = 'worker', org_role = $3 where id = $2`, [A.clinicId, id, orgRole])
  await grant(db, A, id, perms)
  return id
}

beforeAll(async () => {
  db = await freshDb()
  A = await createTenant(db, 'Fullgevity')
  await db.query(`insert into public.clinic_settings (clinic_id, work_types) values ($1, $2::jsonb)
                  on conflict (clinic_id) do update set work_types = excluded.work_types`, [A.clinicId, JSON.stringify([
    { nimi: 'Zirconia crown', hex: '#000', hind: 120, hinnaTyyp: 'hammas' },
    { nimi: 'Veneer', hex: '#000', hind: 90, hinnaTyyp: 'hammas' },
    { nimi: 'Wax-up', hex: '#000', kliendiHind: 'request' },
  ])])
  stages = (await db.query<{ s: string[] }>(`select public.stage_order($1) as s`, [A.clinicId])).rows[0].s
  tech = await member('Tehnik', ['jobs.read', 'jobs.write', 'stock.read'])
  secretary = await member('Sekretär', ['jobs.read', 'network.orders'])
  admin = await member('Admin', ['jobs.read'], 'admin')
  await rowsAs(db, { id: A.ownerId }, `select public.network_save_settings(true, $1, $2, 8)`, ['A'.repeat(43), NET])
  const connect = () => service<{ state: string; session?: string }>(`select public.network_connect($1, $2, gen_random_uuid(), $3::jsonb) as r`,
    [NET, 'cccccccc-0000-4000-8000-000000000163', JSON.stringify({ name: 'Dr Ozola', kind: 'person', role: 'doctor', company: null, country: 'LV' })])
  await connect()
  const { rows: [{ id }] } = await db.query<{ id: string }>(`select id from public.network_client where org_id = $1`, [A.clinicId])
  await rowsAs(db, { id: A.ownerId }, `select public.network_confirm_client($1, 'clients', '{"prices": true, "status": true}'::jsonb)`, [id])
  session = (await connect()).session!
}, 120_000)

describe('network.orders', () => {
  it('a technician with jobs.write but without it: no orders to see, none to accept, quote, price or reject', async () => {
    const o = await send(v3([item({})]))
    expect(await rowsAs(db, { id: tech }, `select id from public.client_order where id = $1`, [o])).toEqual([])
    expect(await accept(tech, o, 120)).toMatch(/Network orders is needed/)
    expect(await errorAs(db, { id: tech }, `select public.quote_client_order($1, 100, null, null)`, [o])).toMatch(/Network orders is needed/)
    expect(await errorAs(db, { id: tech }, `select public.reject_client_order($1, 'no')`, [o])).toMatch(/Network orders is needed/)
    expect(await errorAs(db, { id: tech }, `select public.post_order_message($1, 'hi')`, [o])).toMatch(/Not allowed/)
  })

  it('the secretary with it, an admin and the owner may', async () => {
    for (const who of [secretary, admin, A.ownerId]) {
      const o = await send(v3([item({})]))
      expect((await rowsAs(db, { id: who }, `select id from public.client_order where id = $1`, [o])).length).toBe(1)
      expect(await errorAs(db, { id: who }, `select public.post_order_message($1, 'Received')`, [o])).toBeNull()
      expect(await accept(who, o, 120)).toBeNull()
    }
  })

  it('the read-only check lists who lost access: the technician, not the secretary or the admin', async () => {
    const rows = (await db.query<Record<string, unknown>>(
      readFileSync(join(SQL_DIR, 'maintenance', 'check-network-case-orders.sql'), 'utf8'))).rows
    const lost = rows.filter(r => r.clinic === 'Fullgevity' && r.section === 'loses access').map(r => r.who)
    expect(lost).toEqual(['Tehnik'])
    const head = rows.find(r => r.section === 'in place')!
    expect(head).toMatchObject({ who: 'ok' })
  })
})

describe('accepting a case order', () => {
  it('one job, its flow from the app (items by their place), each item its price; status the first step', async () => {
    const o = await send(v3([item({ teeth: '11,21' }), item({ work_type: 'Veneer', teeth: '12' })]))
    const flow = [
      { stage_key: stages[1], items: ['0'], people: [tech], skipped: false },
      { stage_key: stages[1], items: ['1'], people: [], skipped: false },
      { stage_key: stages[stages.length - 1], items: ['0', '1'], people: [], skipped: false },
    ]
    expect(await accept(A.ownerId, o, 330, flow, [240, 90])).toBeNull()
    const j = await jobOf(o)
    const { rows: [job] } = await db.query<{ status: string; hind: string; work_items: { id: string; hind: number }[] }>(
      `select status, hind, work_items from public.jobs where id = $1`, [j])
    expect(job.status).toBe(stages[1])
    expect(Number(job.hind)).toBe(330)
    expect(job.work_items.map(w => w.hind)).toEqual([240, 90])
    const ns = await nodesOf(j)
    const [a, b] = job.work_items.map(w => w.id)
    expect(ns.map(n => [n.stage_key, n.items])).toEqual([[stages[1], [a]], [stages[1], [b]], [stages[stages.length - 1], [a, b]]])
    expect(ns[0].people).toEqual([tech])
    expect((await db.query(`select public.job_is_flow($1) as f`, [j])).rows[0]).toEqual({ f: true })
  })

  it('refused: a price of 0 or none, item prices that do not add up, an item the order does not have', async () => {
    const o = await send(v3([item({}), item({ work_type: 'Veneer', teeth: '12' })]))
    expect(await accept(A.ownerId, o, 0)).toMatch(/more than 0/)
    expect(await accept(A.ownerId, o, null)).toMatch(/more than 0/)
    expect(await errorAs(db, { id: A.ownerId }, `select public.accept_client_order($1, null)`, [o])).toMatch(/above 0/)
    expect(await accept(A.ownerId, o, 210, null, [120, 80])).toMatch(/add up/)
    expect(await accept(A.ownerId, o, 210, [{ stage_key: stages[1], items: ['2'], people: [] }])).toMatch(/does not have/)
    expect(await accept(A.ownerId, o, 210)).toBeNull()
    // Without a flow (older builds): the template's steps, as before.
    expect((await db.query(`select public.job_is_flow($1) as f`, [await jobOf(o)])).rows[0]).toEqual({ f: false })
  })

  it('a quote keeps its flow: the client approves and the job is made with it', async () => {
    const o = await send(v3([item({ work_type: 'Wax-up', teeth: '13,12,11' })]))
    expect(await errorAs(db, { id: A.ownerId }, `select public.quote_client_order($1, 0, null, null)`, [o])).toMatch(/more than 0/)
    const flow = [{ stage_key: stages[1], items: ['0'], people: [tech] }, { stage_key: stages[2], items: ['0'], people: [] }]
    expect(await errorAs(db, { id: A.ownerId }, `select public.quote_client_order($1, 75, null, $2::jsonb)`,
      [o, JSON.stringify([{ stage_key: stages[1], items: ['1'], people: [] }])])).toMatch(/does not have/)
    expect(await errorAs(db, { id: A.ownerId }, `select public.quote_client_order($1, 75, null, $2::jsonb)`, [o, JSON.stringify(flow)])).toBeNull()
    await service(`select public.client_price_decision($1, $2, true) as r`, [session, o])
    const j = await jobOf(o)
    expect((await nodesOf(j)).map(n => n.stage_key)).toEqual([stages[1], stages[2]])
    expect(Number((await db.query<{ hind: string }>(`select hind from public.jobs where id = $1`, [j])).rows[0].hind)).toBe(75)
  })
})

describe('ready for the client, on a flow job', () => {
  it('a flow that does not end on the clinic\'s last step: ready once every step is done, and the client is told', async () => {
    const o = await send(v3([item({})]))
    expect(await accept(A.ownerId, o, 120, [{ stage_key: stages[1], items: ['0'], people: [tech] }, { stage_key: stages[2], items: ['0'], people: [tech] }])).toBeNull()
    const [n1, n2] = await nodesOf(await jobOf(o))
    expect(await statusFor(o)).toBe('in_progress')
    expect(await errorAs(db, { id: tech }, `select public.mark_job_node_done($1)`, [n1.id])).toBeNull()
    expect(await statusFor(o)).toBe('in_progress')
    expect(await clientNotices(o)).not.toContain('ready')
    expect(await errorAs(db, { id: tech }, `select public.mark_job_node_done($1)`, [n2.id])).toBeNull()
    expect(await statusFor(o)).toBe('ready')
    expect((await clientNotices(o)).filter(k => k === 'ready')).toHaveLength(1)
  })
})

describe('files from the client', () => {
  it('a file sent after accepting lands in the job\'s Files, marked from the client; the clinic\'s own are not', async () => {
    const o = await send(v3([item({})]))
    expect(await accept(A.ownerId, o, 120)).toBeNull()
    const j = await jobOf(o)
    const file = async (fromClient: boolean, name: string) => {
      const { rows: [{ id }] } = await db.query<{ id: string }>(
        `insert into public.client_order_file (org_id, order_id, file_name, size, sha256, storage_path, from_client)
         values ($1, $2, $3, 10, repeat('a', 64), 'client-orders/' || gen_random_uuid(), $4) returning id`, [A.clinicId, o, name, fromClient])
      await db.query(`update public.client_order_file set completed_at = now() where id = $1`, [id])
    }
    await file(true, 'scan.stl')
    await file(false, 'our-photo.jpg')
    const rows = await rowsAs<{ file_name: string; type: string; from_client: boolean }>(db, { id: A.ownerId },
      `select file_name, type, from_client from public.job_files($1)`, [j])
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({ type: 'scan', from_client: true })
    expect(rows[0].file_name).toMatch(/ 1\.stl$/)
  })
})
