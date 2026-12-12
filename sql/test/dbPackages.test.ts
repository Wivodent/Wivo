/**
 * sql/170 and sql/171: who may run the new functions, and what they answer
 * on a database that is not an instance (production, the test copy, Dentiks
 * before it adopts): nothing changes there. The flows themselves (adopt, the
 * first install, the job secret) are tested with `wivo-update`
 * (supabase/functions/_shared/wivoUpdateSetup.test.ts).
 */
import { describe, it, expect, beforeAll } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { PGlite } from '@electric-sql/pglite'
import { freshDb, createTenant, rowsAs, errorAs, as, type Tenant } from './harness'

let db: PGlite
let A: Tenant

beforeAll(async () => {
  db = await freshDb()
  A = await createTenant(db, 'Dentiks')
}, 120_000)

const one = async <T = Record<string, unknown>>(sql: string, params: unknown[] = []) => (await db.query<T>(sql, params)).rows[0]

describe('on a database that is not an instance', () => {
  it('ledger_has answers null: the desktop does not wait', async () => {
    expect(await rowsAs(db, { id: A.workerId }, `select public.ledger_has('171_project_secrets.sql') as has`)).toEqual([{ has: null }])
  })

  it('vapid_public_key answers null: the apps use the key built into them', async () => {
    expect(await rowsAs(db, { id: A.workerId }, `select public.vapid_public_key() as k`)).toEqual([{ k: null }])
  })

  it('no daily check is scheduled, and the first-install finish refuses', async () => {
    expect((await db.query(`select 1 from cron.job where jobname = 'wivo-update-check'`)).rows).toEqual([])
    await db.query(`select public.wivo_schedule_update_check()`)
    expect((await db.query(`select 1 from cron.job where jobname = 'wivo-update-check'`)).rows).toEqual([])
    await expect(db.query(`select public.wivo_first_install_finish()`)).rejects.toThrow(/not a first install/)
  })

  it('adopt_approval: the owner is the owner, a worker is not; null without the second factor', async () => {
    expect((await rowsAs<{ a: Record<string, unknown> }>(db, { id: A.ownerId }, `select public.adopt_approval() as a`))[0].a)
      .toMatchObject({ user_id: A.ownerId, clinic_id: A.clinicId, owner: true, fresh: false, instance: false })
    expect((await rowsAs<{ a: Record<string, unknown> }>(db, { id: A.workerId }, `select public.adopt_approval() as a`))[0].a)
      .toMatchObject({ user_id: A.workerId, owner: false })
    expect(await rowsAs(db, { id: A.ownerId, mfa: false }, `select public.adopt_approval() as a`).catch(() => [{ a: null }]))
      .toEqual([{ a: null }])
  })

  it('a code entered a minute ago is fresh', async () => {
    const amr = [{ method: 'totp', timestamp: Math.floor(Date.now() / 1000) - 60 }]
    expect((await rowsAs<{ a: { fresh: boolean } }>(db, { id: A.ownerId, claims: { amr } }, `select public.adopt_approval() as a`))[0].a.fresh).toBe(true)
  })
})

describe('who may run what', () => {
  const runs = async (role: string, fn: string): Promise<boolean> =>
    (await one<{ ok: boolean }>(`select has_function_privilege($1, $2::regprocedure, 'execute') as ok`, [role, fn])).ok

  it('the apps: adopt_approval, ledger_has, vapid_public_key; never anon', async () => {
    for (const fn of ['public.adopt_approval()', 'public.ledger_has(text)', 'public.vapid_public_key()']) {
      expect(await runs('authenticated', fn), fn).toBe(true)
      expect(await runs('anon', fn), fn).toBe(false)
    }
  })

  it('the job secret and the push keys: the service role only (send-notifications)', async () => {
    for (const fn of ['public.wivo_is_job_secret(text)', 'public.wivo_push_keys()']) {
      expect(await runs('service_role', fn), fn).toBe(true)
      expect(await runs('authenticated', fn), fn).toBe(false)
      expect(await runs('anon', fn), fn).toBe(false)
    }
    expect(await errorAs(db, { id: A.ownerId }, `select public.wivo_push_keys()`)).toMatch(/permission denied/)
  })

  it('making secrets, finishing a first install, scheduling the check: the database owner only (wivo-update)', async () => {
    for (const fn of ['public.wivo_make_secrets(text,text,text)', 'public.wivo_first_install_finish()', 'public.wivo_schedule_update_check()']) {
      for (const role of ['anon', 'authenticated', 'service_role']) expect(await runs(role, fn), `${role} ${fn}`).toBe(false)
    }
  })

  it('the functions that only read are stable, so they work on any app version', async () => {
    const { rows } = await db.query<{ proname: string; provolatile: string }>(
      `select proname, provolatile from pg_proc where pronamespace = 'public'::regnamespace
        and proname in ('adopt_approval', 'ledger_has', 'vapid_public_key', 'wivo_is_job_secret', 'wivo_push_keys') order by 1`)
    expect(rows.every(r => r.provolatile === 's')).toBe(true)
    expect(rows).toHaveLength(5)
  })
})

describe('secrets made inside the project', () => {
  let other: PGlite
  beforeAll(async () => { other = await freshDb() }, 120_000)

  it('each only where missing, never replaced, and the push pair only as a pair of the right shape', async () => {
    const pub = 'B'.repeat(87), priv = 'p'.repeat(43)
    await expect(other.query(`select public.wivo_make_secrets('https://x.supabase.co/functions/v1', $1, null)`, [pub])).rejects.toThrow(/not a push key pair/)
    await expect(other.query(`select public.wivo_make_secrets('http://x.supabase.co', null, null)`)).rejects.toThrow(/not a functions address/)
    await other.query(`select public.wivo_make_secrets('https://x.supabase.co/functions/v1/', $1, $2)`, [pub, priv])
    const first = (await other.query<{ name: string; s: string }>(`select name, decrypted_secret as s from vault.decrypted_secrets where name <> 'wivo_service_role_key' order by name`)).rows
    expect(first.map(r => r.name)).toEqual(['wivo_functions_url', 'wivo_job_secret', 'wivo_vapid_private_key', 'wivo_vapid_public_key'])
    expect(first[0].s).toBe('https://x.supabase.co/functions/v1')
    await other.query(`select public.wivo_make_secrets('https://y.supabase.co/functions/v1', $1, $2)`, ['C'.repeat(87), 'q'.repeat(43)])
    expect((await other.query(`select name, decrypted_secret as s from vault.decrypted_secrets where name <> 'wivo_service_role_key' order by name`)).rows).toEqual(first)
  })

  it('the job secret matches only itself', async () => {
    const secret = (await other.query<{ s: string }>(`select decrypted_secret as s from vault.decrypted_secrets where name = 'wivo_job_secret'`)).rows[0].s
    const is = async (t: string | null) => (await other.query<{ ok: boolean }>(`select public.wivo_is_job_secret($1) as ok`, [t])).rows[0].ok
    expect(await is(secret)).toBe(true)
    expect(await is(secret.slice(0, -1) + (secret.endsWith('0') ? '1' : '0'))).toBe(false)
    expect(await is('short')).toBe(false)
    expect(await is(null)).toBe(false)
  })

  it('the apps read the public key; a signed-in user cannot read the private one anywhere', async () => {
    expect(await as(other, 'anon', async () => null)).toBeNull()
    const tenant = await createTenant(other, 'X')
    expect(await rowsAs(other, { id: tenant.workerId }, `select public.vapid_public_key() as k`)).toEqual([{ k: 'B'.repeat(87) }])
    expect(await errorAs(other, { id: tenant.ownerId }, `select decrypted_secret from vault.decrypted_secrets`)).not.toBeNull()
  })
})

describe('the read-only checks of sql/maintenance', () => {
  it('check-db-packages and check-project-secrets find everything on a database built from the migrations', async () => {
    for (const f of ['check-db-packages.sql', 'check-project-secrets.sql']) {
      const sql = readFileSync(join(__dirname, '..', 'maintenance', f), 'utf8')
      const { rows } = await db.query<{ check: string; ok: boolean }>(sql)
      expect(rows.length, f).toBeGreaterThan(3)
      expect(rows.filter(r => !r.ok), f).toEqual([])
    }
  })
})
