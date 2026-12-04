/**
 * sql/175: treatment plans, the builder's tables (docs/PLAN-TREATMENT-PLAN.md
 * 5.2-5.4, 5.7-5.9). Health data: read with treatment_plans.read, written
 * with treatment_plans.write (owners and admins always), nothing for another
 * clinic, a patient login, a password-only session or anon. A draft is
 * deleted, a presented plan is not; presenting writes a hashed snapshot that
 * is never changed; an accepted plan is frozen; the plan goes with its patient.
 */
import { describe, expect, it, beforeAll } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { PGlite } from '@electric-sql/pglite'
import { freshDb, createTenant, createUser, rowsAs, errorAs, grant, SQL_DIR, type Tenant } from './harness'
import { freshAmr } from './planBoard'

let db: PGlite
let T: Tenant
let other: Tenant
let doctor: string
let secretary: string
let admin: string
let patientLogin: string
let anna: string

async function member(t: Tenant, name: string, orgRole: string, perms: string[]): Promise<string> {
  const id = await createUser(db, name)
  await db.query(`update public.profiles set clinic_id = $1, role = 'worker', org_role = $2 where id = $3`, [t.clinicId, orgRole, id])
  if (perms.length) await grant(db, t, id, perms)
  return id
}
const patient = async (t: Tenant, name: string): Promise<string> =>
  (await db.query<{ id: string }>(`insert into public.patients (nimi, clinic_id) values ($1, $2) returning id`, [name, t.clinicId])).rows[0].id

/** A draft plan with option A and one item, made by `who` as the app makes it. */
async function draft(who: string, patientId = anna): Promise<{ plan: string; option: string; item: string }> {
  return (await rowsAs<{ plan: string; option: string; item: string }>(db, { id: who }, `
    with p as (insert into public.treatment_plans (org_id, patient_id, doctor_id, title) values ($1, $2, $3, 'Lower left') returning id),
         o as (insert into public.treatment_plan_options (org_id, plan_id, label, discount_pct) select $1, id, 'A', 5 from p returning id, plan_id),
         i as (insert into public.treatment_plan_items (org_id, plan_id, option_id, service_id, names, teeth, material_key, made_by, partner_org, unit_price, qty, lab_note)
               select $1, plan_id, id, 'emax', '{"en":"e.max crown"}', '{21,22}', 'emax', 'partner', $4, 420, 2, 'contact light' from o returning id)
    select (select id from p) as plan, (select id from o) as option, (select id from i) as item`,
    [T.clinicId, patientId, doctor, other.clinicId]))[0]
}
/** As the accepting function will: the guard lets a function's own write through. */
async function asFunction(sql: string, params: unknown[] = []): Promise<void> {
  await db.exec('begin')
  try {
    await db.query(`select set_config('wivo.plan_fn', 'on', true)`)
    await db.query(sql, params)
    await db.exec('commit')
  } catch (e) {
    await db.exec('rollback')
    throw e
  }
}

beforeAll(async () => {
  db = await freshDb()
  T = await createTenant(db, 'Riga')
  other = await createTenant(db, 'Elsewhere')
  doctor = await member(T, 'Dr Kask', 'doctor', ['treatment_plans.read', 'treatment_plans.write'])
  secretary = await member(T, 'Reception', 'assistant', ['jobs.read', 'network.orders', 'treatment_plans.read'])
  admin = await member(T, 'Admin', 'admin', [])
  patientLogin = await createUser(db, 'A patient login')
  await db.query(`update public.profiles set clinic_id = $1, role = 'patient', org_role = null where id = $2`, [T.clinicId, patientLogin])
  anna = await patient(T, 'Anna Aavik')
  await db.query(`update public.clinics set default_language = 'ru' where id = $1`, [T.clinicId])
}, 120_000)

describe('who reads and writes plans (sql/175)', () => {
  it('a doctor makes a draft; it is in the clinic\'s default language; the secretary reads it', async () => {
    const d = await draft(doctor)
    const [plan] = await rowsAs<{ status: string; language: string; version: number }>(db, { id: secretary },
      `select status, language, version from public.treatment_plans where id = $1`, [d.plan])
    expect(plan).toEqual({ status: 'draft', language: 'ru', version: 1 })
    expect(await rowsAs(db, { id: secretary }, `select 1 from public.treatment_plan_items where id = $1`, [d.item])).toHaveLength(1)
  })

  it('the secretary (read only) cannot add, change or delete', async () => {
    const d = await draft(doctor)
    expect(await errorAs(db, { id: secretary }, `insert into public.treatment_plans (org_id, patient_id) values ($1, $2)`, [T.clinicId, anna])).not.toBeNull()
    expect(await rowsAs(db, { id: secretary }, `update public.treatment_plans set title = 'x' where id = $1 returning 1`, [d.plan])).toEqual([])
    expect(await rowsAs(db, { id: secretary }, `update public.treatment_plan_items set unit_price = 1 where id = $1 returning 1`, [d.item])).toEqual([])
    expect(await rowsAs(db, { id: secretary }, `delete from public.treatment_plans where id = $1 returning 1`, [d.plan])).toEqual([])
  })

  it('owners and admins write without a grant', async () => {
    for (const who of [T.ownerId, admin]) {
      const d = await draft(who)
      expect(d.item).toBeTruthy()
    }
  })

  it('a technician, a patient login, another clinic, a password-only session and anon see nothing and add nothing', async () => {
    const d = await draft(doctor)
    for (const actor of [{ id: T.workerId }, { id: patientLogin }, { id: other.ownerId }, { id: other.workerId }, { id: doctor, mfa: false }] as const) {
      for (const table of ['treatment_plans', 'treatment_plan_options', 'treatment_plan_items', 'treatment_plan_snapshots']) {
        expect(await rowsAs(db, actor, `select 1 from public.${table}`).catch(() => []), `${table}`).toEqual([])
      }
      expect(await rowsAs(db, actor, `update public.treatment_plans set title = 'x' where id = $1 returning 1`, [d.plan]).catch(() => [])).toEqual([])
      expect(await rowsAs(db, actor, `delete from public.treatment_plan_items where id = $1 returning 1`, [d.item]).catch(() => [])).toEqual([])
    }
    expect(await errorAs(db, { id: T.workerId }, `insert into public.treatment_plans (org_id, patient_id) values ($1, $2)`, [T.clinicId, anna])).not.toBeNull()
    expect(await errorAs(db, 'anon', `select 1 from public.treatment_plans`)).not.toBeNull()
  })

  it('another clinic\'s owner cannot hang a plan, an option or an item on this clinic\'s patient or plan', async () => {
    const d = await draft(doctor)
    expect(await errorAs(db, { id: other.ownerId }, `insert into public.treatment_plans (org_id, patient_id) values ($1, $2)`, [other.clinicId, anna])).toMatch(/not this clinic/)
    expect(await errorAs(db, { id: other.ownerId }, `insert into public.treatment_plan_options (org_id, plan_id, label) values ($1, $2, 'B')`, [other.clinicId, d.plan])).not.toBeNull()
    expect(await errorAs(db, { id: other.ownerId }, `insert into public.treatment_plan_items (org_id, plan_id, option_id, service_id) values ($1, $2, $3, 'x')`, [other.clinicId, d.plan, d.option])).not.toBeNull()
    // A doctor of this clinic cannot point a plan at another clinic's patient.
    const elsewhere = await patient(other, 'Someone else')
    expect(await errorAs(db, { id: doctor }, `insert into public.treatment_plans (org_id, patient_id) values ($1, $2)`, [T.clinicId, elsewhere])).toMatch(/not this clinic/)
  })

  it('an item takes its option\'s plan and clinic, whatever the app sent', async () => {
    const a = await draft(doctor)
    const b = await draft(doctor)
    const [row] = await rowsAs<{ plan_id: string }>(db, { id: doctor },
      `insert into public.treatment_plan_items (org_id, plan_id, option_id, service_id) values ($1, $2, $3, 'crown') returning plan_id`, [T.clinicId, b.plan, a.option])
    expect(row.plan_id).toBe(a.plan)
  })
})

describe('the rules of a plan (sql/175)', () => {
  it('at most one "Doctor recommends" and at most four options', async () => {
    const d = await draft(doctor)
    const add = (label: string, rec: boolean) => errorAs(db, { id: doctor },
      `insert into public.treatment_plan_options (org_id, plan_id, label, doctor_recommends) values ($1, $2, $3, $4)`, [T.clinicId, d.plan, label, rec])
    expect(await add('B', true)).toBeNull()
    expect(await add('C', true)).toMatch(/one_recommendation|duplicate/)
    expect(await add('C', false)).toBeNull()
    expect(await add('D', false)).toBeNull()
    expect(await add('D', false)).toMatch(/at most four/)
    // Off by default.
    const [{ n }] = await rowsAs<{ n: number }>(db, { id: doctor }, `select count(*)::int as n from public.treatment_plan_options where plan_id = $1 and doctor_recommends`, [d.plan])
    expect(n).toBe(1)
  })

  it('the app cannot set the status, the acceptance or the validity itself', async () => {
    expect(await errorAs(db, { id: doctor }, `insert into public.treatment_plans (org_id, patient_id, status) values ($1, $2, 'accepted')`, [T.clinicId, anna])).toMatch(/starts as a draft/)
    const d = await draft(doctor)
    for (const set of [`status = 'presented'`, `accepted_at = now()`, `prices_valid_until = current_date`, `accepted_hash = repeat('a', 64)`, `version = 2`, `patient_agreed = true`]) {
      expect(await errorAs(db, { id: doctor }, `update public.treatment_plans set ${set} where id = $1`, [d.plan]), set).toMatch(/presenting or accepting/)
    }
    // The doctor's own fields are free.
    expect(await errorAs(db, { id: doctor }, `update public.treatment_plans set title = 'Front', note = 'Dear Anna', language = 'lv', pay_mode = 'per_visit', deposit = 300 where id = $1`, [d.plan])).toBeNull()
  })

  it('a draft is deleted with its options and items; snapshots cannot be written by the app', async () => {
    const d = await draft(doctor)
    // sql/197: only after a fresh code from the authenticator app.
    expect(await rowsAs(db, { id: doctor }, `delete from public.treatment_plans where id = $1 returning 1`, [d.plan])).toHaveLength(0)
    expect(await rowsAs(db, { id: doctor, claims: { amr: freshAmr() } }, `delete from public.treatment_plans where id = $1 returning 1`, [d.plan])).toHaveLength(1)
    expect((await db.query(`select 1 from public.treatment_plan_items where id = $1`, [d.item])).rows).toEqual([])
    expect(await errorAs(db, { id: T.ownerId }, `insert into public.treatment_plan_snapshots (org_id, plan_id, kind, data, sha256) values ($1, $2, 'presented', '{}', repeat('a', 64))`, [T.clinicId, d.plan])).not.toBeNull()
  })
})

describe('presenting (present_treatment_plan, sql/175)', () => {
  it('writes a hashed snapshot of what is shown, sets presented and the validity, and audits the hash only', async () => {
    await db.query(`insert into public.clinic_settings (clinic_id, pricing) values ($1, '{"planValidDays": 14}'::jsonb)
                    on conflict (clinic_id) do update set pricing = excluded.pricing`, [T.clinicId])
    const d = await draft(doctor)
    const [{ r }] = await rowsAs<{ r: { snapshot: string; sha256: string; prices_valid_until: string } }>(db, { id: doctor },
      `select public.present_treatment_plan($1, '{"lines":["e.max crown 21, 22"]}'::jsonb) as r`, [d.plan])
    const { rows: [snap] } = await db.query<{ data: Record<string, unknown>; sha256: string; kind: string; ok: boolean; text: string }>(
      `select data, sha256, kind, data::text as text, sha256 = encode(extensions.digest(convert_to(data::text, 'UTF8'), 'sha256'), 'hex') as ok
         from public.treatment_plan_snapshots where id = $1`, [r.snapshot])
    expect(snap.kind).toBe('presented')
    expect(snap.ok).toBe(true)
    expect(snap.sha256).toBe(r.sha256)
    // What the patient was given: no partner, no lab note, no lab days.
    expect(snap.text).toContain('e.max crown')
    expect(snap.text).toContain('840')
    expect(snap.text).not.toContain(other.clinicId)
    expect(snap.text).not.toContain('contact light')
    expect(snap.text).not.toContain('lab_days')

    const { rows: [plan] } = await db.query<{ status: string; valid: boolean }>(
      `select status, prices_valid_until = current_date + 14 as valid from public.treatment_plans where id = $1`, [d.plan])
    expect(plan).toEqual({ status: 'presented', valid: true })

    const { rows: audit } = await db.query<{ action: string; detail: Record<string, unknown>; text: string }>(
      `select action, detail, detail::text as text from public.audit_log where object = $1`, [`treatment_plan:${d.plan}`])
    expect(audit).toHaveLength(1)
    expect(audit[0].action).toBe('plan_present')
    expect(audit[0].detail).toMatchObject({ sha256: r.sha256, version: 1, options: 1, language: 'ru' })
    // Nothing but the hash, the version, the count and the language: no name, treatment, price or tooth.
    expect(Object.keys(audit[0].detail).sort()).toEqual(['language', 'options', 'sha256', 'version'])
    expect(audit[0].text.replace(r.sha256, '')).not.toMatch(/Anna|e\.max|840|21/)

    // Still editable; no longer deletable; the snapshot never changes.
    expect(await errorAs(db, { id: doctor }, `update public.treatment_plan_items set price_override = 800 where id = $1`, [d.item])).toBeNull()
    expect(await rowsAs(db, { id: doctor }, `delete from public.treatment_plans where id = $1 returning 1`, [d.plan])).toEqual([])
    expect(await errorAs(db, { id: T.ownerId }, `update public.treatment_plan_snapshots set data = '{}' where id = $1`, [r.snapshot])).not.toBeNull()
    await expect(db.query(`update public.treatment_plan_snapshots set data = '{}' where id = $1`, [r.snapshot])).rejects.toThrow(/never changed/)
    await expect(db.query(`delete from public.treatment_plan_snapshots where id = $1`, [r.snapshot])).rejects.toThrow(/kept as long/)
  })

  it('needs write, the plan\'s own clinic and an option', async () => {
    const d = await draft(doctor)
    expect(await errorAs(db, { id: secretary }, `select public.present_treatment_plan($1)`, [d.plan])).toMatch(/No such treatment plan/)
    expect(await errorAs(db, { id: other.ownerId }, `select public.present_treatment_plan($1)`, [d.plan])).toMatch(/No such treatment plan/)
    expect(await errorAs(db, { id: doctor, mfa: false }, `select public.present_treatment_plan($1)`, [d.plan])).not.toBeNull()
    expect(await errorAs(db, 'anon', `select public.present_treatment_plan($1)`, [d.plan])).toMatch(/permission denied/)
    const [{ id: empty }] = await rowsAs<{ id: string }>(db, { id: doctor }, `insert into public.treatment_plans (org_id, patient_id) values ($1, $2) returning id`, [T.clinicId, anna])
    expect(await errorAs(db, { id: doctor }, `select public.present_treatment_plan($1)`, [empty])).toMatch(/needs an option/)
  })
})

describe('the freeze after accepting (sql/175)', () => {
  it('nothing of an accepted plan changes but its links and its status to replaced or cancelled', async () => {
    const d = await draft(doctor)
    await asFunction(`update public.treatment_plans set status = 'accepted', accepted_at = now(), accepted_hash = repeat('b', 64) where id = $1`, [d.plan])
    expect(await errorAs(db, { id: doctor }, `update public.treatment_plans set title = 'changed' where id = $1`, [d.plan])).toMatch(/can no longer be changed/)
    expect(await errorAs(db, { id: doctor }, `update public.treatment_plan_items set unit_price = 1 where id = $1`, [d.item])).toMatch(/can no longer be changed/)
    expect(await errorAs(db, { id: doctor }, `insert into public.treatment_plan_items (org_id, plan_id, option_id, service_id) values ($1, $2, $3, 'x')`, [T.clinicId, d.plan, d.option])).toMatch(/can no longer be changed/)
    expect(await errorAs(db, { id: doctor }, `delete from public.treatment_plan_options where id = $1`, [d.option])).toMatch(/can no longer be changed/)
    expect(await errorAs(db, { id: doctor }, `insert into public.treatment_plan_options (org_id, plan_id, label) values ($1, $2, 'B')`, [T.clinicId, d.plan])).toMatch(/can no longer be changed/)
    // The app cannot move it on; a function can link and cancel it.
    expect(await errorAs(db, { id: doctor }, `update public.treatment_plans set status = 'cancelled' where id = $1`, [d.plan])).not.toBeNull()
    await expect(asFunction(`update public.treatment_plans set status = 'draft' where id = $1`, [d.plan])).rejects.toThrow(/can no longer be changed/)
    await expect(asFunction(`update public.treatment_plans set note = 'x' where id = $1`, [d.plan])).rejects.toThrow(/can no longer be changed/)
    await asFunction(`update public.treatment_plans set status = 'cancelled' where id = $1`, [d.plan])
    await expect(asFunction(`update public.treatment_plans set status = 'accepted' where id = $1`, [d.plan])).rejects.toThrow(/can no longer be changed/)
  })

  it('deleting the patient deletes the plans and their snapshots, accepted or not (Q12)', async () => {
    const gone = await patient(T, 'Leaves')
    const d = await draft(doctor, gone)
    await rowsAs(db, { id: doctor }, `select public.present_treatment_plan($1)`, [d.plan])
    await asFunction(`update public.treatment_plans set status = 'accepted' where id = $1`, [d.plan])
    await db.query(`delete from public.patients where id = $1`, [gone])
    for (const table of ['treatment_plans', 'treatment_plan_options', 'treatment_plan_items', 'treatment_plan_snapshots']) {
      const col = table === 'treatment_plans' ? 'id' : 'plan_id'
      expect((await db.query(`select 1 from public.${table} where ${col} = $1`, [d.plan])).rows, table).toEqual([])
    }
  })
})

describe('the read-only check (sql/maintenance/check-treatment-plans.sql)', () => {
  it('passes on a migrated database', async () => {
    const rows = (await db.query<{ check: string; ok: boolean }>(readFileSync(join(SQL_DIR, 'maintenance', 'check-treatment-plans.sql'), 'utf8'))).rows
    expect(rows.filter(r => !r.ok)).toEqual([])
    expect(rows.length).toBe(10)
  })
})
