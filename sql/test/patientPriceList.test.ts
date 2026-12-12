/**
 * sql/174: the patient price list for treatment plans
 * (docs/PLAN-TREATMENT-PLAN.md 5.1, 5.8). patient_price_list() gives the
 * clinic's own list to treatment_plans.read holders without `sisemine`, and
 * everything to owners and admins; nobody else, no other clinic, nothing
 * without the second factor, nothing for anon. And the default grants to
 * existing doctors and secretaries, nothing to technicians.
 */
import { describe, expect, it, beforeAll } from 'vitest'
import type { PGlite } from '@electric-sql/pglite'
import { freshDb, emptyDb, applyMigrations, migrationFiles, createTenant, createUser, rowsAs, errorAs, grant, type Tenant } from './harness'

let db: PGlite
let T: Tenant
let other: Tenant
let doctor: string
let admin: string
let patientLogin: string

const LIST = [
  { id: 'kroon', nimi: 'Kroon', jarjekord: 1, avalik: true, samm: [{ pealkiri: 'Scan', liik: 'scan' }],
    sisemine: { markus: 'INTERNAL-NOTE', labWorkTypes: ['Kroon'] },
    raviplaan: { pakutav: true, kind: 'tooth', marks: 'restoration', materjalid: [{ key: 'zr', nimi: 'Zirconia', hind: 320, teeb: 'in_house', laboriPaevad: 5, lisaPaevad: 0, toon: true }] } },
  { id: 'eemaldus', nimi: 'Eemaldus', jarjekord: 2, avalik: false, samm: [] },
  'not an object',
]

async function member(d: PGlite, t: Tenant, name: string, orgRole = 'technician', perms: string[] = []): Promise<string> {
  const id = await createUser(d, name)
  await d.query(`update public.profiles set clinic_id = $1, role = 'worker', org_role = $2 where id = $3`, [t.clinicId, orgRole, id])
  if (perms.length) await grant(d, t, id, perms)
  return id
}

type Answer = { services: Record<string, unknown>[]; closed: string[] }
const read = async (who: string): Promise<Answer> =>
  (await rowsAs<{ r: Answer }>(db, { id: who }, `select public.patient_price_list() as r`))[0].r

beforeAll(async () => {
  db = await freshDb()
  T = await createTenant(db, 'Riga')
  other = await createTenant(db, 'Elsewhere')
  await db.query(`insert into public.clinic_settings (clinic_id, public_services, broneering) values ($1, $2::jsonb, $3::jsonb)
                  on conflict (clinic_id) do update set public_services = excluded.public_services, broneering = excluded.broneering`,
    [T.clinicId, JSON.stringify(LIST), JSON.stringify({ puhkused: ['2027-03-29', '2027-03-26', 'junk', 5], secretField: 'NOT-FOR-PLANS' })])
  doctor = await member(db, T, 'Dr Kask', 'doctor', ['treatment_plans.read', 'treatment_plans.write'])
  admin = await member(db, T, 'Admin', 'admin')
  patientLogin = await createUser(db, 'A patient')
  await db.query(`update public.profiles set clinic_id = $1, role = 'patient', org_role = null where id = $2`, [T.clinicId, patientLogin])
}, 120_000)

describe('patient_price_list() (sql/174)', () => {
  it('a treatment_plans.read holder gets the list and its plan part, without sisemine, and only the closed days', async () => {
    const r = await read(doctor)
    expect(r.services.map(s => s.id)).toEqual(['kroon', 'eemaldus'])
    expect(r.services[0].raviplaan).toMatchObject({ pakutav: true, kind: 'tooth' })
    expect(JSON.stringify(r)).not.toContain('INTERNAL-NOTE')
    expect(r.services[0]).not.toHaveProperty('sisemine')
    expect(r.closed).toEqual(['2027-03-26', '2027-03-29'])
    expect(JSON.stringify(r)).not.toContain('NOT-FOR-PLANS')
  })

  it('owners and admins get sisemine too', async () => {
    for (const who of [T.ownerId, admin]) {
      const r = await read(who)
      expect((r.services[0].sisemine as { markus: string }).markus).toBe('INTERNAL-NOTE')
    }
  })

  it('a member without the permission, a patient login, anon and a password-only session are refused', async () => {
    expect(await errorAs(db, { id: T.workerId }, `select public.patient_price_list()`)).toMatch(/treatment_plans\.read/)
    expect(await errorAs(db, { id: patientLogin }, `select public.patient_price_list()`)).not.toBeNull()
    expect(await errorAs(db, 'anon', `select public.patient_price_list()`)).toMatch(/permission denied/)
    expect(await errorAs(db, { id: doctor, mfa: false }, `select public.patient_price_list()`)).not.toBeNull()
  })

  it('another clinic gets its own (empty) list, never this one', async () => {
    const r = await read(other.ownerId)
    expect(r).toEqual({ services: [], closed: [] })
  })

  it('is declared stable (a read) and security definer', async () => {
    const { rows } = await db.query<{ v: string; d: boolean }>(
      `select provolatile as v, prosecdef as d from pg_proc where proname = 'patient_price_list'`)
    expect(rows).toEqual([{ v: 's', d: true }])
  })
})

describe('the default grants (sql/174)', () => {
  it('doctors by role or by the exact doctor preset get both; the secretary preset read; others nothing; a set permission stays', async () => {
    const d = await emptyDb()
    await applyMigrations(d, migrationFiles().filter(f => f < '174'))
    const C = await createTenant(d, 'Before')
    const byRole = await member(d, C, 'Doctor by role', 'doctor', ['jobs.read'])
    const byPreset = await member(d, C, 'Doctor by preset', 'technician', ['jobs.read', 'jobs.write', 'patients.read', 'patients.write'])
    const secretary = await member(d, C, 'Secretary', 'assistant', ['jobs.read', 'network.orders'])
    const tech = await member(d, C, 'Technician', 'technician', ['jobs.write', 'stock.read', 'stock.write'])
    const more = await member(d, C, 'Doctor plus', 'technician', ['jobs.read', 'jobs.write', 'patients.read', 'patients.write', 'stock.read'])
    const refused = await member(d, C, 'Refused doctor', 'doctor')
    await d.query(`insert into public.worker_permissions (profile_id, clinic_id, permission, granted) values ($1, $2, 'treatment_plans.write', false)`, [refused, C.clinicId])

    await applyMigrations(d, ['174_patient_price_list_plans.sql'])
    const perms = async (id: string) => (await d.query<{ permission: string; granted: boolean }>(
      `select permission, granted from public.worker_permissions where profile_id = $1 and permission like 'treatment_plans.%' order by permission`, [id])).rows
    const both = [{ permission: 'treatment_plans.read', granted: true }, { permission: 'treatment_plans.write', granted: true }]
    expect(await perms(byRole)).toEqual(both)
    expect(await perms(byPreset)).toEqual(both)
    expect(await perms(secretary)).toEqual([{ permission: 'treatment_plans.read', granted: true }])
    expect(await perms(tech)).toEqual([])
    expect(await perms(more)).toEqual([])
    expect(await perms(refused)).toEqual([{ permission: 'treatment_plans.read', granted: true }, { permission: 'treatment_plans.write', granted: false }])
    expect(await perms(C.ownerId)).toEqual([])

    // The read-only check runs and lists them by name.
    const { readFileSync } = await import('node:fs')
    const { join } = await import('node:path')
    const rows = (await d.query<{ check: string; ok: boolean }>(readFileSync(join(__dirname, '..', 'maintenance', 'check-patient-price-list.sql'), 'utf8'))).rows
    expect(rows.every(r => r.ok)).toBe(true)
    expect(rows.map(r => r.check).join('\n')).toContain('Doctor by preset (technician): read, write')
  }, 120_000)
})
