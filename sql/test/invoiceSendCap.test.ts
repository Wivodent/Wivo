/**
 * sql/206: the daily cap on hand-sent invoices counts every send
 * (docs/SECURITY-REVIEW-2026-12.md, M3). Before it, `sent_today` counted
 * invoices, and sending one invoice again and again counted once.
 */
import { describe, expect, it, beforeAll } from 'vitest'
import type { PGlite } from '@electric-sql/pglite'
import { freshDb, createTenant, rowsAs, type Tenant } from './harness'

let db: PGlite
let A: Tenant
let B: Tenant

async function service(sql: string, params: unknown[] = []): Promise<void> {
  await db.query(`select set_config('request.jwt.claims', '{"role":"service_role"}', false)`)
  await db.exec('set role service_role')
  try {
    await db.query(sql, params)
  } finally {
    await db.exec('reset role')
    await db.query(`select set_config('request.jwt.claims', '', false)`)
  }
}

async function invoice(org: string): Promise<string> {
  const { rows } = await db.query<{ id: string }>(
    `insert into public.invoices (clinic_id, number, patsient, vat_rate, status) values ($1, $2, 'SIA Zobi', 21, 'mustand') returning id`,
    [org, `T-${Math.random().toString(36).slice(2, 8)}`])
  return rows[0].id
}

/** One send as send-invoice records it: ok or not, to these addresses, through the test address or not. */
const send = (id: string, by: string, to: string[], ok = true, redirected: string | null = null) =>
  service(`select public.invoice_send_record($1, $2, $3, 'Invoice', false, $4, $5, $6)`,
    [id, by, to, redirected, ok, ok ? null : '550 mailbox unavailable'])

async function sentToday(t: Tenant, id: string): Promise<number> {
  const [{ n }] = await rowsAs<{ n: number }>(db, { id: t.ownerId },
    `select (public.invoice_send_prepare($1)->>'sent_today')::int as n`, [id])
  return n
}

beforeAll(async () => {
  db = await freshDb()
  A = await createTenant(db, 'Dentiks')
  B = await createTenant(db, 'Elsewhere')
}, 120_000)

describe('sent_today: the mail that went out in the last 24 hours', () => {
  it('re-sending the same invoice counts every time, by its recipients', async () => {
    const id = await invoice(A.clinicId)
    expect(await sentToday(A, id)).toBe(0)
    await send(id, A.ownerId, ['buh@zobi.lv', 'boss@zobi.lv'])
    expect(await sentToday(A, id)).toBe(2)
    await send(id, A.ownerId, ['buh@zobi.lv', 'boss@zobi.lv'])
    await send(id, A.ownerId, ['someone@example.com'])
    // 148 answered 1 here (one invoice sent in 24 h): the loop never reached the cap.
    expect(await sentToday(A, id)).toBe(5)
  })

  it('a failed send is not counted; one the test address took counts once', async () => {
    const id = await invoice(A.clinicId)
    const before = await sentToday(A, id)
    await send(id, A.ownerId, ['nobody@zobi.lv'], false)
    expect(await sentToday(A, id)).toBe(before)
    await send(id, A.ownerId, ['a@zobi.lv', 'b@zobi.lv', 'c@zobi.lv'], true, 'test@wivo.example')
    expect(await sentToday(A, id)).toBe(before + 1)
  })

  it("the automatic sender's invoices (no log row) count once each, as before", async () => {
    const id = await invoice(A.clinicId)
    const before = await sentToday(A, id)
    const auto = await invoice(A.clinicId)
    await db.query(`update public.invoices set sent_at = now(), status = 'saadetud' where id = $1`, [auto])
    expect(await sentToday(A, id)).toBe(before + 1)
  })

  it('older than 24 hours is not counted, and another clinic counts only its own', async () => {
    const id = await invoice(A.clinicId)
    const before = await sentToday(A, id)
    const old = await invoice(A.clinicId)
    await send(old, A.ownerId, ['old@zobi.lv'])
    expect(await sentToday(A, id)).toBe(before + 1)
    await db.query(`update public.invoice_send_log set sent_at = now() - interval '25 hours' where invoice_id = $1`, [old])
    await db.query(`update public.invoices set sent_at = now() - interval '25 hours' where id = $1`, [old])
    expect(await sentToday(A, id)).toBe(before)

    expect(await sentToday(B, await invoice(B.clinicId))).toBe(0)
  })
})
