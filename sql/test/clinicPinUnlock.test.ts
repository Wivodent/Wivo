/**
 * sql/196: any colleague who may write treatment plans unlocks the kiosk (and
 * the idle Accept screen) with their own PIN (docs/OPEN-QUESTIONS.md 41,
 * Kevin 2026-12-04; test finding T9). Every unlock is audited with the
 * person's name; wrong tries count per signed-in session; a colleague without
 * plans.write, another clinic's person and anon unlock nothing.
 */
import { describe, expect, it, beforeAll } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { PGlite } from '@electric-sql/pglite'
import { freshDb, createTenant, createUser, rowsAs, errorAs, grant, type Tenant } from './harness'

const check = readFileSync(join(__dirname, '..', 'maintenance', 'check-clinic-pin-unlock.sql'), 'utf8')

describe('a colleague\'s PIN (sql/196)', () => {
  let db: PGlite
  let A: Tenant
  let B: Tenant
  let doctor: string   // the tablet's session
  let nurse: string    // may write plans, collects the tablet
  let reader: string   // may only read plans
  let plan: string
  const one = async <T>(who: string, sql: string, params: unknown[] = [], mfa = true): Promise<T> =>
    (await rowsAs<{ r: T }>(db, { id: who, mfa }, sql, params))[0].r
  const unlock = (who: string, pin: string, person: string | null = null, why = 'kiosk', p: string | null = plan) =>
    one<Record<string, unknown>>(who, `select public.check_clinic_pin($1, $2, $3, $4) as r`, [pin, p, why, person])

  beforeAll(async () => {
    db = await freshDb()
    A = await createTenant(db, 'Riga')
    B = await createTenant(db, 'Elsewhere')
    const member = async (name: string, perms: string[]) => {
      const id = await createUser(db, name)
      await db.query(`update public.profiles set clinic_id = $1, role = 'worker', org_role = 'doctor' where id = $2`, [A.clinicId, id])
      await grant(db, A, id, perms)
      return id
    }
    doctor = await member('Dr Kask', ['treatment_plans.read', 'treatment_plans.write'])
    nurse = await member('Mari Nurse', ['treatment_plans.read', 'treatment_plans.write'])
    reader = await member('Rita Reader', ['treatment_plans.read'])
    const anna = (await db.query<{ id: string }>(`insert into public.patients (nimi, clinic_id) values ('Anna Aavik', $1) returning id`, [A.clinicId])).rows[0].id
    plan = (await rowsAs<{ id: string }>(db, { id: doctor },
      `insert into public.treatment_plans (org_id, patient_id, doctor_id, title) values ($1, $2, $3, 'Front') returning id`, [A.clinicId, anna, doctor]))[0].id
    await one(doctor, `select public.set_my_pin('1111') as r`)
    await one(nurse, `select public.set_my_pin('2222') as r`)
    await one(reader, `select public.set_my_pin('3333') as r`)
    await one(A.ownerId, `select public.set_my_pin('4444') as r`)
  }, 120_000)

  it('the session\'s own PIN and a colleague\'s both unlock, each audited with the name', async () => {
    expect(await unlock(doctor, '1111')).toMatchObject({ ok: true, person: doctor, name: 'Dr Kask' })
    expect(await unlock(doctor, '2222')).toMatchObject({ ok: true, person: nurse, name: 'Mari Nurse' })
    expect(await unlock(doctor, '4444')).toMatchObject({ ok: true, person: A.ownerId })
    const { rows } = await db.query<{ user_id: string; object: string; detail: Record<string, unknown> }>(
      `select user_id, object, detail from public.audit_log where action = 'pin_unlock' order by at, id`)
    expect(rows).toHaveLength(3)
    expect(rows[1]).toMatchObject({ user_id: doctor, object: `treatment_plan:${plan}`,
      detail: { why: 'kiosk', method: 'pin', person: nurse, person_name: 'Mari Nurse' } })
    expect(JSON.stringify(rows)).not.toContain('2222')
  })

  it('someone who may only read plans does not unlock; it counts as wrong', async () => {
    expect(await unlock(doctor, '3333')).toEqual({ ok: false, reason: 'wrong', left: 4 })
    expect(await unlock(doctor, '1111')).toMatchObject({ ok: true })
  })

  it('the idle Accept screen uses the same check, named as such', async () => {
    expect(await unlock(doctor, '2222', null, 'accept')).toMatchObject({ ok: true, person: nurse })
    const { rows } = await db.query<{ detail: Record<string, unknown> }>(
      `select detail from public.audit_log where action = 'pin_unlock' order by at desc, id desc limit 1`)
    expect(rows[0].detail.why).toBe('accept')
    expect(await errorAs(db, { id: doctor }, `select public.check_clinic_pin('1111', $1, 'anything', null)`, [plan])).toMatch(/kiosk mode or the accept/)
  })

  it('two colleagues with the same PIN: only their names, then the chosen one', async () => {
    const twin = await createUser(db, 'Tiit Twin')
    await db.query(`update public.profiles set clinic_id = $1, role = 'worker', org_role = 'doctor' where id = $2`, [A.clinicId, twin])
    await grant(db, A, twin, ['treatment_plans.write'])
    await one(twin, `select public.set_my_pin('2222') as r`)
    const r = await unlock(doctor, '2222') as { ok: boolean; reason: string; people: { id: string; name: string }[] }
    expect(r).toMatchObject({ ok: false, reason: 'choose' })
    expect(r.people.map(p => p.name).sort()).toEqual(['Mari Nurse', 'Tiit Twin'])
    expect(await unlock(doctor, '2222', twin)).toMatchObject({ ok: true, person: twin })
    // The session's own PIN wins when it is one of them.
    await one(twin, `select public.set_my_pin('1111') as r`)
    expect(await unlock(doctor, '1111')).toMatchObject({ ok: true, person: doctor })
    await one(twin, `select public.set_my_pin(null) as r`)
  })

  it('five wrong in a row lock this session for five minutes, even for a right PIN', async () => {
    for (let i = 1; i <= 4; i++) expect(await unlock(nurse, '9999')).toEqual({ ok: false, reason: 'wrong', left: 5 - i })
    expect(await unlock(nurse, '9999')).toMatchObject({ ok: false, reason: 'locked' })
    expect(await unlock(nurse, '1111')).toMatchObject({ ok: false, reason: 'locked' })
    // Another tablet (the doctor's session) is not locked by it.
    expect(await unlock(doctor, '2222')).toMatchObject({ ok: true })
    await db.query(`update public.pin_unlock_tries set locked_until = now() - interval '1 second' where user_id = $1`, [nurse])
    expect(await unlock(nurse, '1111')).toMatchObject({ ok: true, person: doctor })
  })

  it('another clinic\'s person: no plan of theirs, no PIN of this clinic', async () => {
    await one(B.ownerId, `select public.set_my_pin('5555') as r`)
    expect(await errorAs(db, { id: B.ownerId }, `select public.check_clinic_pin('2222', $1, 'kiosk', null)`, [plan])).toMatch(/No such treatment plan/)
    expect(await unlock(B.ownerId, '2222', null, 'kiosk', null)).toMatchObject({ ok: false, reason: 'wrong' })
    expect(await unlock(B.ownerId, '5555', null, 'kiosk', null)).toMatchObject({ ok: true, person: B.ownerId })
  })

  it('the password fallback writes its own entry, for the signed-in person only', async () => {
    await rowsAs(db, { id: doctor }, `select public.log_password_unlock($1, 'kiosk')`, [plan])
    const { rows } = await db.query<{ user_id: string; detail: Record<string, unknown> }>(
      `select user_id, detail from public.audit_log where action = 'pin_unlock' and detail->>'method' = 'password'`)
    expect(rows).toEqual([{ user_id: doctor, detail: { why: 'kiosk', method: 'password', person: doctor, person_name: 'Dr Kask' } }])
  })

  it('nobody reads the tries; anon calls nothing; a password-only session is refused', async () => {
    for (const who of [doctor, A.ownerId]) {
      expect(await errorAs(db, { id: who }, `select * from public.pin_unlock_tries`)).toMatch(/permission denied/)
    }
    expect(await errorAs(db, 'anon', `select public.check_clinic_pin('1111', null, 'kiosk', null)`)).toMatch(/permission denied/)
    expect(await errorAs(db, { id: doctor }, `select public.may_write_plans_as($1, $2)`, [doctor, A.clinicId])).toMatch(/permission denied/)
    expect(await errorAs(db, { id: doctor, mfa: false }, `select public.check_clinic_pin('1111', null, 'kiosk', null)`)).toMatch(/second factor/)
  })

  it('the read-only check passes', async () => {
    const res = await db.exec(check)
    const rows = res[res.length - 1].rows as { ok: boolean }[]
    expect(rows.length).toBeGreaterThan(5)
    expect(rows.every(r => r.ok)).toBe(true)
  })
})
