/**
 * sql/210: who pays for a remake (2.5.0). "Lab's cost (not invoiced)" is the
 * default and what every older remake is: never on an invoice. "Charge the
 * client": on the client's invoice like a normal item, at its client price.
 * A partner never sees the client price or who pays.
 */
import { describe, expect, it, beforeAll } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { PGlite } from '@electric-sql/pglite'
import { freshDb, createTenant, rowsAs, errorAs, SQL_DIR, type Tenant } from './harness'

let db: PGlite
let A: Tenant
let last: string
let client: string

const REVISIONS = [
  // Written before 210: a cost, never billed.
  { id: 'r-old', ts: '2026-11-02T10:00:00Z', note: 'fit', price: 80 },
  { id: 'r-lab', ts: '2026-12-02T10:00:00Z', note: 'shade', price: 40, bill_to: 'lab', client_price: 70 },
  { id: 'r-client', ts: '2026-12-03T10:00:00Z', note: 'chipped', price: 30, bill_to: 'client', client_price: 55.5 },
  { id: 'r-zero', ts: '2026-12-04T10:00:00Z', note: 'free', price: 10, bill_to: 'client', client_price: 0 },
]

async function job(over: Record<string, unknown> = {}): Promise<string> {
  const cols = { clinic_id: A.clinicId, patsient: 'Jānis Bērziņš', status: last, customer_id: client, hind: 240,
    too: 'Zirconia crown', hambad: '11,21', customer_ref: 'TF-1', revisions: JSON.stringify(REVISIONS), ...over }
  const keys = Object.keys(cols)
  const { rows } = await db.query<{ id: string }>(
    `insert into public.jobs (${keys.join(', ')}) values (${keys.map((_, i) => `$${i + 1}`).join(', ')}) returning id`, Object.values(cols))
  await db.query(`update public.jobs set delivery_status = 'teel' where id = $1`, [rows[0].id])
  return rows[0].id
}
const linesOfJob = async (j: string) => (await db.query<{ unit_price: string; revision_id: string | null }>(
  `select l.unit_price::text, l.revision_id from public.invoice_lines l where l.job_id = $1 order by l.sort_order`, [j])).rows

beforeAll(async () => {
  db = await freshDb()
  A = await createTenant(db, 'Dentiks')
  await db.query(`update public.clinics set country = 'LV' where id = $1`, [A.clinicId])
  ;[{ last }] = (await db.query<{ last: string }>(`select (public.stage_order($1))[array_length(public.stage_order($1), 1)] as last`, [A.clinicId])).rows
  ;[{ id: client }] = (await db.query<{ id: string }>(
    `insert into public.customers (clinic_id, name, email, reg_code, vat_number, address, kind)
     values ($1, 'SIA Zobu Klīnika', 'buh@zobi.lv', '40003000000', 'LV40003000000', 'Brīvības iela 1, Rīga', 'clinic') returning id`, [A.clinicId])).rows
  await db.query(
    `insert into public.clinic_settings (clinic_id, pricing, email) values ($1, $2::jsonb, $3::jsonb)
     on conflict (clinic_id) do update set pricing = excluded.pricing, email = excluded.email`,
    [A.clinicId, JSON.stringify({ kmMaar: 21, makseTahtaegPaevades: 14, autoArve: { on: true, trigger: 'received', mode: 'per_job', send: 'auto' } }),
      JSON.stringify({ saatmineLubatud: true, lubaArved: true, saatjaAadress: 'arved@dentiks.lv', paevaLimiit: 20 })])
}, 120_000)

describe('a remake on the automatic invoice', () => {
  it('only a remake charged to the client, at its client price; the lab\'s cost and older remakes never', async () => {
    const j = await job()
    await rowsAs(db, { id: A.ownerId }, `select public.job_mark_received($1, false, null)`, [j])
    expect(await linesOfJob(j)).toEqual([
      { unit_price: '240.00', revision_id: null },
      { unit_price: '55.50', revision_id: 'r-client' },
    ])
  })

  it('revision_charged: "client" with a client price above 0', async () => {
    const charged = async (rev: unknown) => (await db.query<{ c: boolean }>(`select public.revision_charged($1::jsonb) as c`, [JSON.stringify(rev)])).rows[0].c
    expect(await Promise.all(REVISIONS.map(charged))).toEqual([false, false, true, false])
    expect(await charged({ bill_to: 'client', client_price: 'x' })).toBe(false)
  })

  it('nobody runs it by hand', async () => {
    expect(await errorAs(db, { id: A.ownerId }, `select public.revision_charged('{}'::jsonb)`)).toMatch(/permission denied/)
  })
})

describe('a partner never sees who pays or the client price', () => {
  it('partner_revisions drops them with the price', async () => {
    const [{ out }] = (await db.query<{ out: Record<string, unknown>[] }>(`select public.partner_revisions($1::jsonb) as out`, [JSON.stringify(REVISIONS)])).rows
    for (const r of out) {
      expect(r).not.toHaveProperty('client_price')
      expect(r).not.toHaveProperty('bill_to')
      expect(r).not.toHaveProperty('price')
    }
    expect(out.map(r => r.id)).toEqual(REVISIONS.map(r => r.id))
  })
})

describe('the read-only check', () => {
  it('is ok on every row', async () => {
    const rows = (await db.query<{ check: string; ok: boolean }>(
      readFileSync(join(SQL_DIR, 'maintenance', 'check-revision-billing.sql'), 'utf8'))).rows
    expect(rows.filter(r => r.ok === false)).toEqual([])
    expect(rows.length).toBeGreaterThan(3)
  })
})
