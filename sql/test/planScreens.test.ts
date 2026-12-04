/**
 * sql/202 (test finding T2, Kevin 2026-12-04): a treatment plan on a second
 * screen, by QR code. The PC starts, updates and ends a code (treatment_plans
 * .write, this clinic's plan); the device reads and chooses only through the
 * Edge Function's service key. The token is never stored; a code is one
 * plan's, lasts 2 hours, is revocable; every open, start, stop and choice is
 * audited. Another clinic's people see nothing of it.
 */
import { describe, expect, it, beforeAll } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { createHash } from 'node:crypto'
import type { PGlite } from '@electric-sql/pglite'
import { freshDb, createTenant, createUser, rowsAs, errorAs, grant, type Tenant } from './harness'

const check = readFileSync(join(__dirname, '..', 'maintenance', 'check-plan-screens.sql'), 'utf8')
const hashOf = (token: string) => createHash('sha256').update(token, 'utf8').digest('hex')

let db: PGlite
let A: Tenant
let B: Tenant
let doctor: string
let reader: string
let other: string
let plan: string
let optionA: string
let optionB: string
let otherPlanOption: string
let acceptedPlan: string
let acceptedOption: string

const one = async <T>(who: string, sql: string, params: unknown[] = []): Promise<T> =>
  (await rowsAs<{ r: T }>(db, { id: who }, sql, params))[0].r

async function asService<T>(sql: string, params: unknown[] = []): Promise<T> {
  await db.query(`select set_config('request.jwt.claims', '{"role":"service_role"}', false)`)
  await db.exec('set role service_role')
  try {
    return (await db.query<{ r: T }>(sql, params)).rows[0].r
  } finally {
    await db.exec('reset role')
    await db.query(`select set_config('request.jwt.claims', '', false)`)
  }
}
const read = (hash: string, since: number | null = null, open = false) =>
  asService<Record<string, unknown>>(`select public.plan_screen_read($1, $2, $3, $4) as r`, [hash, since, open, 'Mozilla/5.0 (iPad)'])
const choose = (hash: string, option: string) =>
  asService<Record<string, unknown>>(`select public.plan_screen_choose($1, $2) as r`, [hash, option])
const start = (who: string, p: string = plan, state: unknown = { lang: 'en', options: [] }) =>
  one<{ id: string; token: string; expires_at: string }>(who, `select public.start_plan_screen($1, $2::jsonb) as r`, [p, JSON.stringify(state)])

beforeAll(async () => {
  db = await freshDb()
  A = await createTenant(db, 'Riga')
  B = await createTenant(db, 'Elsewhere')
  const member = async (name: string, perms: string[], t: Tenant = A) => {
    const id = await createUser(db, name)
    await db.query(`update public.profiles set clinic_id = $1, role = 'worker', org_role = 'doctor' where id = $2`, [t.clinicId, id])
    await grant(db, t, id, perms)
    return id
  }
  doctor = await member('Dr Kask', ['treatment_plans.read', 'treatment_plans.write'])
  reader = await member('Rita Reader', ['treatment_plans.read'])
  other = await member('Dr Elsewhere', ['treatment_plans.read', 'treatment_plans.write'], B)
  const anna = (await db.query<{ id: string }>(`insert into public.patients (nimi, clinic_id) values ('Anna Aavik', $1) returning id`, [A.clinicId])).rows[0].id
  const mkPlan = async () => (await rowsAs<{ id: string }>(db, { id: doctor },
    `insert into public.treatment_plans (org_id, patient_id, doctor_id, title, language) values ($1, $2, $3, 'Front', 'en') returning id`, [A.clinicId, anna, doctor]))[0].id
  const mkOption = async (p: string, label: string) => (await rowsAs<{ id: string }>(db, { id: doctor },
    `insert into public.treatment_plan_options (org_id, plan_id, label) values ($1, $2, $3) returning id`, [A.clinicId, p, label]))[0].id
  plan = await mkPlan()
  optionA = await mkOption(plan, 'A')
  optionB = await mkOption(plan, 'B')
  otherPlanOption = await mkOption(await mkPlan(), 'A')
  acceptedPlan = await mkPlan()
  acceptedOption = await mkOption(acceptedPlan, 'A')
}, 120_000)

describe('a second screen by QR code (sql/202)', () => {
  it('the doctor starts a code: the token once, only its hash kept, 2 hours, audited', async () => {
    const s = await start(doctor)
    expect(s.token).toMatch(/^[0-9a-f]{64}$/)
    const { rows } = await db.query<{ token_hash: string; hours: number; created_by: string }>(
      `select token_hash, extract(epoch from expires_at - created_at) / 3600 as hours, created_by from public.plan_screens where id = $1`, [s.id])
    expect(rows[0].token_hash).toBe(hashOf(s.token))
    expect(Number(rows[0].hours)).toBe(2)
    expect(rows[0].created_by).toBe(doctor)
    expect(JSON.stringify((await db.query(`select * from public.plan_screens`)).rows)).not.toContain(s.token)
    const audit = (await db.query<{ detail: Record<string, unknown> }>(
      `select detail from public.audit_log where action = 'plan_screen' and object = $1 order by id desc limit 1`, [`treatment_plan:${plan}`])).rows[0]
    expect(audit.detail).toMatchObject({ event: 'start', screen: s.id })
    expect(JSON.stringify(audit)).not.toContain(s.token)
  })

  it('the device reads it by the hash; the state only when it changed; every open audited with the browser', async () => {
    const s = await start(doctor, plan, { lang: 'en', options: [{ id: optionA }] })
    const h = hashOf(s.token)
    const first = await read(h, null, true)
    expect(first).toMatchObject({ status: 'ok', rev: 1, state: { lang: 'en' } })
    expect(await read(h, 1)).not.toHaveProperty('state')
    expect(await one<number>(doctor, `select public.push_plan_screen($1, $2::jsonb) as r`, [s.id, JSON.stringify({ lang: 'et', options: [] })])).toBe(2)
    expect(await read(h, 1)).toMatchObject({ rev: 2, state: { lang: 'et' } })
    await read(h, 2, true)
    const opens = (await db.query<{ detail: Record<string, unknown> }>(
      `select detail from public.audit_log where action = 'plan_screen' and detail->>'event' = 'open' and detail->>'screen' = $1`, [s.id])).rows
    expect(opens).toHaveLength(2)
    expect(opens[0].detail.agent).toBe('Mozilla/5.0 (iPad)')
    expect((await db.query<{ opens: number }>(`select opens from public.plan_screens where id = $1`, [s.id])).rows[0].opens).toBe(2)
  })

  it('the device chooses one of this plan\'s options, nothing else; the PC reads the choice', async () => {
    const s = await start(doctor)
    const h = hashOf(s.token)
    expect(await choose(h, otherPlanOption)).toEqual({ status: 'bad' })
    expect(await choose(h, optionB)).toEqual({ status: 'ok', chosen: optionB })
    expect(await read(h, 1)).toMatchObject({ chosen: optionB })
    const seen = await rowsAs<{ chosen_option_id: string }>(db, { id: reader }, `select chosen_option_id from public.plan_screens where id = $1`, [s.id])
    expect(seen[0].chosen_option_id).toBe(optionB)
    // The plan itself is the PC's to change, as the signed-in person.
    expect((await db.query<{ c: string | null }>(`select chosen_option_id as c from public.treatment_plans where id = $1`, [plan])).rows[0].c).toBeNull()
  })

  it('a new code ends the old one; stopping ends it; a code past 2 hours is gone', async () => {
    const s1 = await start(doctor)
    const s2 = await start(doctor)
    expect(await read(hashOf(s1.token))).toEqual({ status: 'gone' })
    expect(await read(hashOf(s2.token))).toMatchObject({ status: 'ok' })
    await one(doctor, `select public.stop_plan_screen($1) as r`, [s2.id])
    expect(await read(hashOf(s2.token))).toEqual({ status: 'gone' })
    expect(await choose(hashOf(s2.token), optionA)).toEqual({ status: 'gone' })
    expect(await errorAs(db, { id: doctor }, `select public.push_plan_screen($1, '{}'::jsonb)`, [s2.id])).toMatch(/ended/)
    const s3 = await start(doctor)
    await db.query(`update public.plan_screens set created_at = now() - interval '3 hours', expires_at = now() - interval '1 hour' where id = $1`, [s3.id])
    expect(await read(hashOf(s3.token))).toEqual({ status: 'gone' })
    expect(await read('not-a-hash')).toEqual({ status: 'gone' })
    expect(await read('0'.repeat(64))).toEqual({ status: 'gone' })
  })

  it('an accepted plan has no second screen', async () => {
    const s = await start(doctor, acceptedPlan)
    await db.query(`select set_config('wivo.plan_fn', 'on', false)`)
    await db.query(`update public.treatment_plans set status = 'accepted' where id = $1`, [acceptedPlan])
    await db.query(`select set_config('wivo.plan_fn', '', false)`)
    expect(await choose(hashOf(s.token), acceptedOption)).toEqual({ status: 'gone' })
    expect(await errorAs(db, { id: doctor }, `select public.start_plan_screen($1, '{}'::jsonb)`, [acceptedPlan])).toMatch(/being presented/)
  })

  it('only someone who may write plans starts, updates or ends one; another clinic\'s person and anon nothing', async () => {
    const s = await start(doctor)
    expect(await errorAs(db, { id: reader }, `select public.start_plan_screen($1, '{}'::jsonb)`, [plan])).toMatch(/No such treatment plan/)
    expect(await errorAs(db, { id: other }, `select public.start_plan_screen($1, '{}'::jsonb)`, [plan])).toMatch(/No such treatment plan/)
    expect(await errorAs(db, { id: other }, `select public.push_plan_screen($1, '{}'::jsonb)`, [s.id])).toMatch(/ended/)
    await one(other, `select public.stop_plan_screen($1) as r`, [s.id])
    expect(await read(hashOf(s.token))).toMatchObject({ status: 'ok' })
    expect(await errorAs(db, { id: doctor, mfa: false }, `select public.start_plan_screen($1, '{}'::jsonb)`, [plan])).not.toBeNull()
    expect(await errorAs(db, 'anon', `select public.start_plan_screen($1, '{}'::jsonb)`, [plan])).toMatch(/permission denied/)
    expect(await errorAs(db, { id: doctor }, `select public.start_plan_screen($1, '[1]'::jsonb)`, [plan])).toMatch(/not valid/)
  })

  it('nobody signed in or anonymous calls the device\'s functions, or writes the table', async () => {
    for (const who of [{ id: doctor }, 'anon'] as const) {
      expect(await errorAs(db, who, `select public.plan_screen_read($1, null, true, '')`, ['0'.repeat(64)])).toMatch(/permission denied/)
      expect(await errorAs(db, who, `select public.plan_screen_choose($1, $2)`, ['0'.repeat(64), optionA])).toMatch(/permission denied/)
    }
    expect(await errorAs(db, { id: doctor }, `update public.plan_screens set expires_at = now() + interval '9 days'`)).toMatch(/permission denied/)
    expect(await errorAs(db, { id: doctor }, `insert into public.plan_screens (org_id, plan_id, token_hash) values ($1, $2, $3)`, [A.clinicId, plan, '1'.repeat(64)])).toMatch(/permission denied/)
    expect(await errorAs(db, 'anon', `select * from public.plan_screens`)).toMatch(/permission denied/)
  })

  it('RLS: another clinic\'s person sees none of this clinic\'s codes; without plans.read none either', async () => {
    expect((await rowsAs(db, { id: doctor }, `select id from public.plan_screens`)).length).toBeGreaterThan(0)
    expect(await rowsAs(db, { id: other }, `select id from public.plan_screens`)).toEqual([])
    const nobody = await createUser(db, 'No Plans')
    await db.query(`update public.profiles set clinic_id = $1, role = 'worker', org_role = 'doctor' where id = $2`, [A.clinicId, nobody])
    expect(await rowsAs(db, { id: nobody }, `select id from public.plan_screens`)).toEqual([])
    expect(await rowsAs(db, { id: doctor, mfa: false }, `select id from public.plan_screens`)).toEqual([])
  })

  it('the read-only check passes', async () => {
    const { rows } = await db.query<{ check: string; ok: boolean }>(check)
    expect(rows.filter(r => !r.ok)).toEqual([])
  })
})
