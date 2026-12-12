/**
 * sql/192: each person's 4-digit PIN for leaving kiosk mode (treatment plan
 * feedback A1). Only a salted hash is kept; nobody reads the table; the
 * person sets, checks and clears only their own; five wrong PINs lock it for
 * five minutes; another clinic, anon and a password-only session get nothing.
 */
import { describe, expect, it, beforeAll } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { PGlite } from '@electric-sql/pglite'
import { freshDb, createTenant, rowsAs, errorAs, type Tenant } from './harness'

const check = readFileSync(join(__dirname, '..', 'maintenance', 'check-kiosk-pin.sql'), 'utf8')

describe('kiosk PIN (sql/192)', () => {
  let db: PGlite
  let A: Tenant
  let B: Tenant
  const one = async <T>(who: string, sql: string, params: unknown[] = [], mfa = true): Promise<T> =>
    (await rowsAs<{ r: T }>(db, { id: who, mfa }, sql, params))[0].r

  beforeAll(async () => {
    db = await freshDb()
    A = await createTenant(db, 'Riga')
    B = await createTenant(db, 'Elsewhere')
  }, 120_000)

  it('a person sets their own PIN; only a salted hash is kept', async () => {
    expect(await one(A.workerId, `select public.my_pin_set() as r`)).toBe(false)
    expect(await one(A.workerId, `select public.set_my_pin('4821') as r`)).toBe(true)
    expect(await one(A.workerId, `select public.my_pin_set() as r`)).toBe(true)
    const { rows } = await db.query<{ pin_hash: string; salt: string; org_id: string }>(`select pin_hash, salt, org_id from public.staff_pins where user_id = $1`, [A.workerId])
    expect(rows[0].org_id).toBe(A.clinicId)
    expect(rows[0].pin_hash).toMatch(/^[0-9a-f]{64}$/)
    expect(JSON.stringify(rows)).not.toContain('4821')
    // The same PIN for someone else is another hash (the salt and the person are in it).
    await one(A.ownerId, `select public.set_my_pin('4821') as r`)
    const other = await db.query<{ pin_hash: string }>(`select pin_hash from public.staff_pins where user_id = $1`, [A.ownerId])
    expect(other.rows[0].pin_hash).not.toBe(rows[0].pin_hash)
  })

  it('only 4 digits', async () => {
    for (const bad of ['123', '12345', 'abcd', '12 4']) {
      expect(await errorAs(db, { id: A.workerId }, `select public.set_my_pin($1)`, [bad])).toMatch(/4 digits/)
    }
  })

  it('checks the right PIN, counts wrong ones, locks after five, a right one resets', async () => {
    expect(await one(A.workerId, `select public.check_my_pin('4821') as r`)).toEqual({ ok: true })
    for (let i = 1; i <= 4; i++) {
      expect(await one(A.workerId, `select public.check_my_pin('0000') as r`)).toEqual({ ok: false, reason: 'wrong', left: 5 - i })
    }
    expect(await one(A.workerId, `select public.check_my_pin('4821') as r`)).toEqual({ ok: true })
    for (let i = 1; i <= 4; i++) await one(A.workerId, `select public.check_my_pin('1111') as r`)
    const locked = await one<{ ok: boolean; reason: string }>(A.workerId, `select public.check_my_pin('1111') as r`)
    expect(locked).toMatchObject({ ok: false, reason: 'locked' })
    // Locked: even the right PIN waits.
    expect(await one(A.workerId, `select public.check_my_pin('4821') as r`)).toMatchObject({ ok: false, reason: 'locked' })
    await db.query(`update public.staff_pins set locked_until = now() - interval '1 second' where user_id = $1`, [A.workerId])
    expect(await one(A.workerId, `select public.check_my_pin('4821') as r`)).toEqual({ ok: true })
  })

  it('nobody reads the table: not the person, not the owner, not another clinic, not anon', async () => {
    for (const who of [A.workerId, A.ownerId, B.ownerId]) {
      expect(await errorAs(db, { id: who }, `select * from public.staff_pins`)).toMatch(/permission denied/)
    }
    expect(await errorAs(db, 'anon', `select * from public.staff_pins`)).toMatch(/permission denied/)
    expect(await errorAs(db, 'anon', `select public.check_my_pin('4821')`)).toMatch(/permission denied/)
  })

  it('another clinic\'s person has no PIN of theirs, and checks only their own', async () => {
    expect(await one(B.ownerId, `select public.my_pin_set() as r`)).toBe(false)
    expect(await one(B.ownerId, `select public.check_my_pin('4821') as r`)).toEqual({ ok: false, reason: 'no_pin' })
  })

  it('setting needs the second factor; null clears it', async () => {
    expect(await errorAs(db, { id: A.workerId, mfa: false }, `select public.set_my_pin('1234')`)).not.toBeNull()
    expect(await one(A.workerId, `select public.set_my_pin(null) as r`)).toBe(false)
    expect(await one(A.workerId, `select public.my_pin_set() as r`)).toBe(false)
  })

  it('the read-only check passes', async () => {
    const res = await db.exec(check)
    const rows = res[res.length - 1].rows as { ok: boolean }[]
    expect(rows.length).toBeGreaterThan(3)
    expect(rows.every(r => r.ok)).toBe(true)
  })
})
