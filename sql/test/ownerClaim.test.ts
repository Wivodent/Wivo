/**
 * sql/173: the clinic's organisation row and the owner claim
 * (docs/PLAN-SELF-SERVE-ONBOARDING.md 6.3 step 6, 6.5), on the real
 * migrations.
 *
 * - The organisation row is made once, after the first install, with no
 *   owner; a retry changes nothing; it is in the clinic's audit log.
 * - The claim makes an owner once, only with the right code, only while the
 *   organisation has none, only for 14 days; three wrong codes lock it for an
 *   hour; every attempt is in the audit log with no code and no hash.
 * - No app role reads the table or runs a function: nothing new before
 *   sign-in, not even for the service role.
 */
import { describe, it, expect, beforeAll } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { createHash } from 'node:crypto'
import type { PGlite } from '@electric-sql/pglite'
import { freshDb, createUser, createTenant, errorAs, rowsAs } from './harness'

const ORG = '3f1c2a4e-5b6d-4e7f-8a9b-0c1d2e3f4a5b'
const CODE = 'K7QM3VXAP9DTHW2C'
const HASH = createHash('sha256').update(CODE).digest('hex')
const WRONG = createHash('sha256').update('AAAAAAAAAAAAAAAA').digest('hex')

let db: PGlite

const one = async <T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T> =>
  (await db.query<T>(sql, params)).rows[0]
const setup = (org = ORG, name = 'Hammaslabor Uus OY', prefix: string | null = 'HLU', hash = HASH, d = db) =>
  d.query<{ r: string }>(`select public.wivo_setup_clinic($1, $2, $3, 'EE', 'et', $4) as r`, [org, name, prefix, hash]).then(r => r.rows[0].r)
const status = (org = ORG) => one<{ s: Record<string, unknown> }>(`select public.wivo_claim_status($1) as s`, [org]).then(r => r.s)
const attempt = (hash: string, org = ORG) => one<{ r: Record<string, unknown> }>(`select public.wivo_claim_try($1, $2) as r`, [org, hash]).then(r => r.r)
const finish = (user: string, hash = HASH, org = ORG) => db.query(`select public.wivo_claim_finish($1, $2, $3)`, [org, hash, user])
const claims = (org = ORG) =>
  db.query<{ user_id: string | null; detail: Record<string, unknown> }>(
    `select user_id, detail from public.audit_log where org_id = $1 and action = 'claim' order by id`, [org]).then(r => r.rows)
/** Moves the claim's clock, as the superuser (the guard keeps its time fixed for everyone else). */
const age = async (interval: string) => {
  await db.exec(`alter table public.wivo_owner_claim disable trigger wivo_owner_claim_guard`)
  await db.query(`update public.wivo_owner_claim set created_at = now() - $1::interval where org_id = $2`, [interval, ORG])
  await db.exec(`alter table public.wivo_owner_claim enable trigger wivo_owner_claim_guard`)
}

beforeAll(async () => {
  db = await freshDb()
  // What the first install leaves: an instance with no clinic (sql/119, 171).
  await db.query(`select public.wivo_instance_create('stable')`)
}, 120_000)

describe('the organisation row (6.3 step 6)', () => {
  it('needs the first install first', async () => {
    const empty = await freshDb()
    await expect(setup(ORG, 'X', null, HASH, empty)).rejects.toThrow(/first install comes first/)
  }, 120_000)

  it('refuses what is not well formed, and writes nothing', async () => {
    for (const [name, prefix, hash] of [['', 'HLU', HASH], ['x'.repeat(201), 'HLU', HASH], ['Ok', 'h-l', HASH], ['Ok', 'HLU', 'abc']]) {
      await expect(setup(ORG, name as string, prefix as string, hash as string)).rejects.toThrow()
    }
    await expect(db.query(`select public.wivo_setup_clinic($1, 'Ok', null, 'Estonia', 'et', $2)`, [ORG, HASH])).rejects.toThrow(/country/)
    await expect(db.query(`select public.wivo_setup_clinic($1, 'Ok', null, 'EE', 'fi', $2)`, [ORG, HASH])).rejects.toThrow(/language/)
    expect((await db.query(`select 1 from public.clinics`)).rows).toEqual([])
  })

  it('makes the clinic with no owner, claims the instance for it, keeps only the hash, and records the setup', async () => {
    expect(await setup()).toBe('created')
    expect(await one(`select name, country, default_language, code_prefix, created_by from public.clinics where id = $1`, [ORG]))
      .toEqual({ name: 'Hammaslabor Uus OY', country: 'EE', default_language: 'et', code_prefix: 'HLU', created_by: null })
    expect((await db.query(`select 1 from public.profiles where clinic_id = $1`, [ORG])).rows).toEqual([])
    expect(await one(`select org_id from public.wivo_instance`)).toEqual({ org_id: ORG })
    expect(await one(`select code_sha256, wrong_count, used_at from public.wivo_owner_claim where org_id = $1`, [ORG]))
      .toEqual({ code_sha256: HASH, wrong_count: 0, used_at: null })
    const { rows } = await db.query<{ user_id: string | null; object: string; detail: Record<string, unknown> }>(
      `select user_id, object, detail from public.audit_log where org_id = $1 and action = 'setup'`, [ORG])
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({ user_id: null, object: 'setup', detail: { step: 'clinic', name: 'Hammaslabor Uus OY', country: 'EE', language: 'et', code_prefix: 'HLU' } })
    expect(rows[0].detail.claim_expires).toBeTruthy()
    expect(JSON.stringify(rows[0].detail)).not.toContain(HASH)
  })

  it('a retry for the same organisation changes nothing; another organisation is refused', async () => {
    expect(await setup(ORG, 'Another name', 'ZZZ', WRONG)).toBe('already')
    expect(await one(`select name from public.clinics where id = $1`, [ORG])).toEqual({ name: 'Hammaslabor Uus OY' })
    expect(await one(`select code_sha256 from public.wivo_owner_claim where org_id = $1`, [ORG])).toEqual({ code_sha256: HASH })
    expect((await db.query(`select 1 from public.audit_log where org_id = $1 and action = 'setup'`, [ORG])).rows).toHaveLength(1)
    await expect(setup(crypto.randomUUID())).rejects.toThrow(/another clinic/)
  })
})

describe('the claim (6.5)', () => {
  it('is open, for 14 days', async () => {
    const s = await status()
    expect(s.state).toBe('open')
    const days = (Date.parse(String(s.expires)) - Date.now()) / 86_400_000
    expect(days).toBeGreaterThan(13.9)
    expect(days).toBeLessThanOrEqual(14)
    expect(await status(crypto.randomUUID())).toEqual({ state: 'none' })
  })

  it('an organisation with nothing to claim: answered, not recorded', async () => {
    expect(await attempt(HASH, crypto.randomUUID())).toEqual({ result: 'none' })
  })

  it('three wrong codes lock it for an hour; while locked even the right code is refused', async () => {
    expect(await attempt(WRONG)).toEqual({ result: 'wrong', tries_left: 2 })
    expect(await attempt(WRONG)).toEqual({ result: 'wrong', tries_left: 1 })
    const locked = await attempt(WRONG)
    expect(locked.result).toBe('locked')
    const minutes = (Date.parse(String(locked.until)) - Date.now()) / 60_000
    expect(minutes).toBeGreaterThan(59)
    expect(minutes).toBeLessThanOrEqual(60)
    expect((await status()).state).toBe('locked')
    expect((await attempt(HASH)).result).toBe('locked')
    expect((await claims()).map(c => c.detail.result)).toEqual(['wrong_code', 'wrong_code', 'wrong_code', 'locked'])
    // An hour later: open again, with three new tries.
    await db.query(`update public.wivo_owner_claim set locked_until = now() - interval '1 second' where org_id = $1`, [ORG])
    expect((await status()).state).toBe('open')
    expect(await attempt(WRONG)).toEqual({ result: 'wrong', tries_left: 2 })
  })

  it('the right code matches without writing anything; finishing needs the right code too', async () => {
    const before = (await claims()).length
    expect(await attempt(HASH)).toEqual({ result: 'match' })
    expect(await claims()).toHaveLength(before)
    const user = await createUser(db, 'New owner')
    await expect(finish(user, WRONG)).rejects.toThrow(/cannot be claimed/)
  })

  it('a member of another clinic cannot be made the owner', async () => {
    const other = await createTenant(db, 'Elsewhere')
    await expect(finish(other.workerId)).rejects.toThrow(/not a new account/)
  })

  it('a new account becomes the owner, once; then the clinic is owned for everyone', async () => {
    const owner = await createUser(db, 'Mari Omanik')
    await finish(owner)
    expect(await one(`select clinic_id, role, org_role from public.profiles where id = $1`, [owner]))
      .toEqual({ clinic_id: ORG, role: 'owner', org_role: 'owner' })
    expect(await one(`select created_by from public.clinics where id = $1`, [ORG])).toEqual({ created_by: owner })
    expect(await one(`select used_by, wrong_count, locked_until from public.wivo_owner_claim where org_id = $1`, [ORG]))
      .toEqual({ used_by: owner, wrong_count: 0, locked_until: null })
    expect((await status()).state).toBe('owned')
    const last = (await claims()).at(-1)!
    expect(last).toEqual({ user_id: owner, detail: { result: 'claimed' } })

    // A second claim, with the right code and a new account: refused, and recorded.
    expect(await attempt(HASH)).toEqual({ result: 'owned' })
    const second = await createUser(db, 'Somebody else')
    await expect(finish(second)).rejects.toThrow(/cannot be claimed/)
    expect(await one(`select clinic_id from public.profiles where id = $1`, [second])).toEqual({ clinic_id: null })
    expect((await claims()).at(-1)!.detail).toEqual({ result: 'owned' })
  })

  it('a use is never undone, and the code never changes', async () => {
    await expect(db.query(`update public.wivo_owner_claim set used_at = null, used_by = null where org_id = $1`, [ORG])).rejects.toThrow(/never undone/)
    await expect(db.query(`update public.wivo_owner_claim set code_sha256 = $2 where org_id = $1`, [ORG, WRONG])).rejects.toThrow(/never change/)
  })

  it('no audit entry holds the code or its hash, and none names an address', async () => {
    const all = JSON.stringify((await db.query(`select detail from public.audit_log where org_id = $1`, [ORG])).rows)
    expect(all).not.toContain(HASH)
    expect(all).not.toContain(CODE)
    expect(all).not.toContain('@')
  })
})

describe('the claim expires at 14 days', () => {
  it('open at 13 days 23 hours, expired at 14 days; an expired claim is recorded and makes no owner', async () => {
    db = await freshDb()
    await db.query(`select public.wivo_instance_create('stable')`)
    await setup()
    await age('13 days 23 hours')
    expect((await status()).state).toBe('open')
    await age('14 days')
    expect(await status()).toEqual({ state: 'expired' })
    expect(await attempt(HASH)).toEqual({ result: 'expired' })
    await expect(finish(await createUser(db, 'Late'))).rejects.toThrow(/cannot be claimed/)
    expect((await claims()).map(c => c.detail.result)).toEqual(['expired'])
  }, 120_000)

  it('the code was right but no account could be made: recorded with the reason only', async () => {
    await db.query(`select public.wivo_claim_failed($1, 'email_taken')`, [ORG])
    await db.query(`select public.wivo_claim_failed($1, 'something else')`, [ORG])
    await db.query(`select public.wivo_claim_failed($1, 'error')`, [crypto.randomUUID()])
    expect((await claims()).slice(-2).map(c => c.detail)).toEqual([{ result: 'failed', reason: 'email_taken' }, { result: 'failed', reason: 'error' }])
  })

  it('an owner made another way (the dashboard and the first-clinic flow) closes the claim too', async () => {
    db = await freshDb()
    await db.query(`select public.wivo_instance_create('stable')`)
    await setup()
    const owner = await createUser(db, 'Made by hand')
    await db.query(`update public.profiles set clinic_id = $1, role = 'owner', org_role = 'owner' where id = $2`, [ORG, owner])
    expect(await status()).toEqual({ state: 'owned' })
  }, 120_000)
})

describe('who may do any of this', () => {
  const FUNCTIONS = [
    `select public.wivo_setup_clinic('${ORG}', 'X', null, 'EE', 'et', '${HASH}')`,
    `select public.wivo_claim_status('${ORG}')`,
    `select public.wivo_claim_try('${ORG}', '${HASH}')`,
    `select public.wivo_claim_finish('${ORG}', '${HASH}', '${ORG}')`,
    `select public.wivo_claim_failed('${ORG}', 'error')`,
    `select public.wivo_claim_audit('${ORG}', null, '{}')`,
    `select public.wivo_claim_hash_matches('a', 'a')`,
  ]

  it('anon, a signed-in owner and the service role run none of the functions', async () => {
    const t = await createTenant(db, 'Signed in')
    for (const sql of FUNCTIONS) {
      expect(await errorAs(db, 'anon', sql), sql).toMatch(/permission denied/)
      expect(await errorAs(db, { id: t.ownerId }, sql), sql).toMatch(/permission denied/)
    }
    const { rows } = await db.query<{ f: string }>(`
      select p.proname as f from pg_proc p join pg_namespace n on n.oid = p.pronamespace
       where n.nspname = 'public' and p.proname in ('wivo_setup_clinic', 'wivo_claim_status', 'wivo_claim_try',
             'wivo_claim_finish', 'wivo_claim_failed', 'wivo_claim_audit', 'wivo_claim_hash_matches')
         and (has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute')
              or has_function_privilege('service_role', p.oid, 'execute'))`)
    expect(rows).toEqual([])
  })

  it('nobody reads or writes the claim table, not even the new owner of the clinic it is for', async () => {
    const owner = (await one<{ id: string }>(`select id from public.profiles where clinic_id = $1 and role = 'owner'`, [ORG])).id
    for (const actor of ['anon', { id: owner }] as const) {
      expect(await rowsAs(db, actor, `select * from public.wivo_owner_claim`).catch(() => [])).toEqual([])
      expect(await errorAs(db, actor, `update public.wivo_owner_claim set wrong_count = 0`)).not.toBeNull()
      expect(await errorAs(db, actor, `insert into public.wivo_owner_claim (org_id, code_sha256) values ($1, $2)`, [ORG, HASH])).not.toBeNull()
    }
    expect((await db.query(`select has_table_privilege('service_role', 'public.wivo_owner_claim', 'select') as s`)).rows).toEqual([{ s: false }])
  })

  it('the migration is ASCII only', () => {
    const text = readFileSync(join(__dirname, '..', '173_owner_claim.sql'))
    expect([...text].every(b => b < 128)).toBe(true)
  })
})
