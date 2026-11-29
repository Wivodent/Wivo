/**
 * Who may write the step pay table, as the app does it: signed in, through
 * RLS (sql/155, fixed in sql/156).
 *
 * sql/155's write policy called is_clinic_member(), which sql/123 takes away
 * from signed-in users, so every save failed, the owner's included
 * ("You don't have permission for this"). stepPay.test.ts missed it: it
 * wrote the rates as the database's superuser.
 */
import { describe, it, expect, beforeAll } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { PGlite } from '@electric-sql/pglite'
import { freshDb, createTenant, createUser, rowsAs, errorAs, grant, SQL_DIR, type Tenant } from './harness'

let db: PGlite
let A: Tenant
let B: Tenant
let tech: string
let bookkeeper: string

async function member(d: PGlite, t: Tenant, name: string, perms: string[]): Promise<string> {
  const id = await createUser(d, name)
  await d.query(`update public.profiles set clinic_id = $1, role = 'worker' where id = $2`, [t.clinicId, id])
  await grant(d, t, id, perms)
  return id
}

const insertRate = (actor: string, stage: string, profile: string | null = null, org = A.clinicId) =>
  rowsAs(db, { id: actor },
    `insert into public.step_rate (org_id, stage_key, work_type, profile_id, unit, amount) values ($1, $2, null, $3, 'tooth', 8)`,
    [org, stage, profile])

const amount = async (stage: string, profile: string | null = null) =>
  (await db.query<{ amount: string }>(
    `select amount from public.step_rate where org_id = $1 and stage_key = $2 and profile_id is not distinct from $3`,
    [A.clinicId, stage, profile])).rows[0]?.amount

beforeAll(async () => {
  db = await freshDb()
  A = await createTenant(db, 'Riga')
  B = await createTenant(db, 'Elsewhere')
  tech = await member(db, A, 'Janis', ['jobs.read', 'jobs.write'])
  bookkeeper = await member(db, A, 'Liga', ['payroll.manage'])
}, 120_000)

describe('the owner writes the step pay table', () => {
  it('a clinic rate: add, change, clear', async () => {
    await insertRate(A.ownerId, 'design')
    expect(await amount('design')).toBe('8.00')
    await rowsAs(db, { id: A.ownerId }, `update public.step_rate set amount = 9 where org_id = $1 and stage_key = 'design' returning 1`, [A.clinicId])
    expect(await amount('design')).toBe('9.00')
    await rowsAs(db, { id: A.ownerId }, `delete from public.step_rate where org_id = $1 and stage_key = 'design' returning 1`, [A.clinicId])
    expect(await amount('design')).toBeUndefined()
  })

  it('a person\'s own rate, for a member of the clinic only', async () => {
    await insertRate(A.ownerId, 'design', tech)
    expect(await amount('design', tech)).toBe('8.00')
    expect(await errorAs(db, { id: A.ownerId },
      `insert into public.step_rate (org_id, stage_key, profile_id, unit, amount) values ($1, 'design', $2, 'tooth', 8)`,
      [A.clinicId, B.ownerId])).toMatch(/row-level security/)
  })

  it('"pay again on redo": on, then off', async () => {
    const upsert = (on: boolean) => rowsAs(db, { id: A.ownerId },
      `insert into public.step_pay_setting (org_id, stage_key, pay_on_redo) values ($1, 'design', $2)
       on conflict (org_id, stage_key) do update set pay_on_redo = excluded.pay_on_redo`, [A.clinicId, on])
    await upsert(true)
    await upsert(false)
    expect((await db.query(`select pay_on_redo from public.step_pay_setting where org_id = $1`, [A.clinicId])).rows)
      .toEqual([{ pay_on_redo: false }])
  })

  it('never another clinic\'s table', async () => {
    expect(await errorAs(db, { id: A.ownerId },
      `insert into public.step_rate (org_id, stage_key, unit, amount) values ($1, 'design', 'tooth', 8)`, [B.clinicId]))
      .toMatch(/row-level security/)
  })
})

describe('someone with payroll.manage writes it too', () => {
  it('a clinic rate and an exception', async () => {
    await insertRate(bookkeeper, 'milling')
    await insertRate(bookkeeper, 'milling', tech)
    expect(await amount('milling')).toBe('8.00')
    expect(await amount('milling', tech)).toBe('8.00')
  })
})

describe('a technician without payroll permission cannot', () => {
  it('add a clinic rate, or an own rate', async () => {
    for (const profile of [null, tech]) {
      expect(await errorAs(db, { id: tech },
        `insert into public.step_rate (org_id, stage_key, profile_id, unit, amount) values ($1, 'glazing', $2, 'tooth', 99)`,
        [A.clinicId, profile])).toMatch(/row-level security/)
    }
    expect(await amount('glazing')).toBeUndefined()
  })

  it('change or remove one, their own included', async () => {
    await insertRate(A.ownerId, 'layering')
    await insertRate(A.ownerId, 'layering', tech)
    expect(await rowsAs(db, { id: tech }, `update public.step_rate set amount = 99 where stage_key = 'layering' returning 1`)).toEqual([])
    expect(await rowsAs(db, { id: tech }, `delete from public.step_rate where stage_key = 'layering' returning 1`)).toEqual([])
    expect(await amount('layering')).toBe('8.00')
    expect(await amount('layering', tech)).toBe('8.00')
  })

  it('set "pay again on redo"', async () => {
    expect(await errorAs(db, { id: tech },
      `insert into public.step_pay_setting (org_id, stage_key, pay_on_redo) values ($1, 'glazing', true)`, [A.clinicId]))
      .toMatch(/row-level security/)
  })
})

describe('no policy calls a function signed-in users may not run', () => {
  it('holds for every policy in public', async () => {
    const { rows } = await db.query<{ policy: string; fn: string }>(`
      select c.relname || '.' || p.polname as policy, f.oid::regprocedure::text as fn
        from pg_policy p
        join pg_class c on c.oid = p.polrelid
        join pg_depend d on d.classid = 'pg_policy'::regclass and d.objid = p.oid and d.refclassid = 'pg_proc'::regclass
        join pg_proc f on f.oid = d.refobjid
        join pg_namespace n on n.oid = f.pronamespace
       where n.nspname = 'public' and not has_function_privilege('authenticated', f.oid, 'execute')
       order by 1, 2`)
    expect(rows).toEqual([])
  })
})

describe('the read-only check for the test copy (sql/maintenance/check-step-pay.sql)', () => {
  it('runs, only reads, and reports everything present', async () => {
    const sql = readFileSync(join(SQL_DIR, 'maintenance', 'check-step-pay.sql'), 'utf8')
    expect(sql.replace(/--.*$/gm, '')).not.toMatch(/\b(insert|update|delete|create|alter|drop|grant|revoke|truncate)\s+(into|from|table|or|function|policy|on|\w+\.)/i)
    const results = await db.exec(sql)
    const checks = results[0].rows as { what: string; ok: boolean }[]
    expect(checks.filter(r => !r.ok)).toEqual([])
    expect(checks.length).toBeGreaterThan(20)
    const owners = results[1].rows as { may_write_step_rates: boolean }[]
    expect(owners.every(o => o.may_write_step_rates)).toBe(true)
  })
})
