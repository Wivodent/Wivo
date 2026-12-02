/**
 * sql/181 (docs/PLAN-PATIENT-CARD.md, "What needs a migration" 3): sex,
 * language and the preferred doctor on patients (personal data, as every
 * other column there); anticoagulants and smoker in patient_health (health
 * data: only patients.health reads them, by sql/179's row level security).
 * An old build (2.4.0) still reads patients with `select *` and saves its
 * form without emptying the new fields.
 */
import { describe, expect, it, beforeAll } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { PGlite } from '@electric-sql/pglite'
import { freshDb, createTenant, createUser, rowsAs, errorAs, grant, type Tenant } from './harness'

const check = readFileSync(join(__dirname, '..', 'maintenance', 'check-patient-fields.sql'), 'utf8')

async function member(d: PGlite, t: Tenant, name: string, orgRole: string, perms: string[]): Promise<string> {
  const id = await createUser(d, name)
  await d.query(`update public.profiles set clinic_id = $1, role = 'worker', org_role = $2 where id = $3`, [t.clinicId, orgRole, id])
  if (perms.length) await grant(d, t, id, perms)
  return id
}

describe('sex, language and the preferred doctor on patients (sql/181)', () => {
  let db: PGlite
  let A: Tenant
  let B: Tenant
  let doctor: string, reader: string, patientLogin: string
  let patient: string

  beforeAll(async () => {
    db = await freshDb()
    A = await createTenant(db, 'Riga')
    B = await createTenant(db, 'Elsewhere')
    doctor = await member(db, A, 'Dr Kask', 'doctor', ['patients.read', 'patients.write', 'patients.health'])
    reader = await member(db, A, 'Reader', 'technician', ['patients.read'])
    patientLogin = await createUser(db, 'A patient')
    await db.query(`update public.profiles set clinic_id = $1, role = 'patient', org_role = null where id = $2`, [A.clinicId, patientLogin])
    patient = (await rowsAs<{ id: string }>(db, { id: doctor },
      `insert into public.patients (clinic_id, nimi, sex, language, preferred_doctor_id) values ($1, 'Mari Maasikas', 'female', 'lv', $2) returning id`,
      [A.clinicId, doctor]))[0].id
  }, 120_000)

  it('patients.write sets them; patients.read reads them', async () => {
    const [row] = await rowsAs<Record<string, unknown>>(db, { id: reader }, `select sex, language, preferred_doctor_id from public.patients where id = $1`, [patient])
    expect(row).toEqual({ sex: 'female', language: 'lv', preferred_doctor_id: doctor })
    expect(await rowsAs(db, { id: reader }, `update public.patients set sex = 'male' where id = $1 returning 1`, [patient])).toEqual([])
  })

  it('another clinic, a patient-role login, anon and a password-only session read none of them', async () => {
    expect(await rowsAs(db, { id: B.ownerId }, `select sex from public.patients where id = $1`, [patient])).toEqual([])
    expect(await rowsAs(db, { id: patientLogin }, `select sex from public.patients where id = $1`, [patient])).toEqual([])
    expect(await errorAs(db, 'anon', `select sex from public.patients where id = $1`, [patient])).toMatch(/permission denied/)
    expect(await rowsAs(db, { id: doctor, mfa: false }, `select sex from public.patients where id = $1`, [patient])).toEqual([])
    expect(await rowsAs(db, { id: B.ownerId }, `update public.patients set sex = 'male' where id = $1 returning 1`, [patient])).toEqual([])
  })

  it('only known values: sex female / male / other, a language code', async () => {
    expect(await errorAs(db, { id: doctor }, `update public.patients set sex = 'unknown' where id = $1`, [patient])).toMatch(/patients_sex_valid/)
    expect(await errorAs(db, { id: doctor }, `update public.patients set language = 'Latvian' where id = $1`, [patient])).toMatch(/patients_language_valid/)
    expect(await errorAs(db, { id: doctor }, `update public.patients set sex = 'other', language = 'ru' where id = $1`, [patient])).toBeNull()
  })

  it('the preferred doctor is someone of the patient\'s clinic: not another clinic\'s, not a patient login', async () => {
    expect(await errorAs(db, { id: doctor }, `update public.patients set preferred_doctor_id = $2 where id = $1`, [patient, B.ownerId])).toMatch(/someone of this clinic/)
    expect(await errorAs(db, { id: doctor }, `update public.patients set preferred_doctor_id = $2 where id = $1`, [patient, patientLogin])).toMatch(/someone of this clinic/)
    expect(await errorAs(db, { id: doctor }, `update public.patients set preferred_doctor_id = $2 where id = $1`, [patient, A.ownerId])).toBeNull()
    expect(await errorAs(db, { id: doctor }, `update public.patients set preferred_doctor_id = $2 where id = $1`, [patient, doctor])).toBeNull()
  })

  it('an old build: `select *` works and has them; saving its form keeps them; a patient it creates has none', async () => {
    const whole = await rowsAs<Record<string, unknown>>(db, { id: reader }, `select * from public.patients where id = $1`, [patient])
    expect(whole[0]).toMatchObject({ nimi: 'Mari Maasikas', sex: 'other', language: 'ru', preferred_doctor_id: doctor })
    // 2.4.0's form: name, birth, contacts, the referring doctor, the clinic, marketing, notes (and the moved health text).
    await rowsAs(db, { id: doctor },
      `update public.patients set nimi = 'Mari M', synniaeg = null, telefon = '+371 1', email = null, arst = 'Dr Referrer', kliinik = null,
         turundusnousolek = 'kysimata', nousoleku_aeg = null, markmed = null, updated_at = now() where id = $1`, [patient])
    const after = (await db.query<Record<string, unknown>>(`select nimi, arst, sex, language, preferred_doctor_id from public.patients where id = $1`, [patient])).rows[0]
    expect(after).toEqual({ nimi: 'Mari M', arst: 'Dr Referrer', sex: 'other', language: 'ru', preferred_doctor_id: doctor })
    const made = await rowsAs<Record<string, unknown>>(db, { id: doctor },
      `insert into public.patients (clinic_id, nimi, telefon) values ($1, 'Old Build New', '+371 2') returning *`, [A.clinicId])
    expect(made[0]).toMatchObject({ sex: null, language: null, preferred_doctor_id: null })
  })

  it('in the audit log: sex and language as "changed", the preferred doctor by who it is', async () => {
    await rowsAs(db, { id: doctor }, `update public.patients set sex = 'female', language = 'et', preferred_doctor_id = $2 where id = $1`, [patient, A.ownerId])
    const last = (await db.query<{ detail: { changes: Record<string, unknown> } }>(
      `select detail from public.audit_log where object = $1 and action = 'edit' order by id desc limit 1`, [`patient:${patient}`])).rows[0]
    expect(last.detail.changes.sex).toBe('changed')
    expect(last.detail.changes.language).toBe('changed')
    expect(last.detail.changes.preferred_doctor_id).toEqual({ old: doctor, new: A.ownerId })
  })

  it('a deleted account is no longer anyone\'s preferred doctor', async () => {
    const leaving = await member(db, A, 'Leaving Doctor', 'doctor', [])
    await db.query(`update public.patients set preferred_doctor_id = $2 where id = $1`, [patient, leaving])
    await db.query(`delete from auth.users where id = $1`, [leaving])
    expect((await db.query<{ preferred_doctor_id: string | null }>(`select preferred_doctor_id from public.patients where id = $1`, [patient])).rows[0].preferred_doctor_id).toBeNull()
  })
})

describe('anticoagulants and smoker are health notes (patient_health, sql/181)', () => {
  let db: PGlite
  let A: Tenant
  let B: Tenant
  let doctor: string, reader: string, patientLogin: string
  let patient: string

  beforeAll(async () => {
    db = await freshDb()
    A = await createTenant(db, 'Riga')
    B = await createTenant(db, 'Elsewhere')
    doctor = await member(db, A, 'Dr Kask', 'doctor', ['patients.read', 'patients.write', 'patients.health'])
    reader = await member(db, A, 'Reader', 'technician', ['patients.read', 'patients.write'])
    patientLogin = await createUser(db, 'A patient')
    await db.query(`update public.profiles set clinic_id = $1, role = 'patient', org_role = null where id = $2`, [A.clinicId, patientLogin])
    patient = (await db.query<{ id: string }>(`insert into public.patients (clinic_id, nimi) values ($1, 'Mari Maasikas') returning id`, [A.clinicId])).rows[0].id
    await rowsAs(db, { id: doctor },
      `insert into public.patient_health (patient_id, org_id, anticoagulants, anticoagulants_note, smoker) values ($1, $2, 'yes', 'WARFARIN-SECRET', 'former')`,
      [patient, A.clinicId])
  }, 120_000)

  const extrasAs = (who: string | 'anon', mfa = true) =>
    rowsAs<Record<string, unknown>>(db, who === 'anon' ? 'anon' : { id: who, mfa },
      `select anticoagulants, anticoagulants_note, smoker from public.patient_health where patient_id = $1`, [patient]).catch((e: Error) => e.message)

  it('never on patients', async () => {
    const cols = (await db.query<{ column_name: string }>(
      `select column_name from information_schema.columns where table_schema = 'public' and table_name = 'patients'`)).rows.map(r => r.column_name)
    for (const c of ['anticoagulants', 'anticoagulants_note', 'smoker']) expect(cols).not.toContain(c)
    const whole = await rowsAs(db, { id: reader }, `select * from public.patients where id = $1`, [patient])
    expect(JSON.stringify(whole)).not.toMatch(/WARFARIN|former/)
  })

  it('the doctor and the owner read them; patients.read alone, another clinic, a patient login, anon and a password-only session do not', async () => {
    expect(await extrasAs(doctor)).toEqual([{ anticoagulants: 'yes', anticoagulants_note: 'WARFARIN-SECRET', smoker: 'former' }])
    expect(await extrasAs(A.ownerId)).toHaveLength(1)
    expect(await extrasAs(reader)).toEqual([])
    expect(await extrasAs(B.ownerId)).toEqual([])
    expect(await extrasAs(patientLogin)).toEqual([])
    expect(await extrasAs('anon')).toMatch(/permission denied/)
    expect(await extrasAs(doctor, false)).toEqual([])
  })

  it('only the doctor writes them; a reader with patients.write cannot', async () => {
    expect(await rowsAs(db, { id: reader }, `update public.patient_health set smoker = 'no' where patient_id = $1 returning 1`, [patient])).toEqual([])
    expect(await errorAs(db, { id: doctor }, `update public.patient_health set smoker = 'sometimes' where patient_id = $1`, [patient])).toMatch(/patient_health_smoker_valid/)
    expect(await errorAs(db, { id: doctor }, `update public.patient_health set anticoagulants = 'maybe' where patient_id = $1`, [patient])).toMatch(/patient_health_anticoagulants_valid/)
    await rowsAs(db, { id: doctor }, `update public.patient_health set smoker = 'no' where patient_id = $1`, [patient])
    expect((await db.query<{ smoker: string }>(`select smoker from public.patient_health where patient_id = $1`, [patient])).rows[0].smoker).toBe('no')
  })

  it('a change stamps who and when, and is audited as "changed", never what it says', async () => {
    await db.query(`update public.patient_health set updated_at = '2001-01-01', updated_by = null where patient_id = $1`, [patient])
    await rowsAs(db, { id: doctor }, `update public.patient_health set anticoagulants_note = 'NEW-SECRET' where patient_id = $1`, [patient])
    const r = (await db.query<{ updated_at: Date; updated_by: string }>(`select updated_at, updated_by from public.patient_health where patient_id = $1`, [patient])).rows[0]
    expect(r.updated_by).toBe(doctor)
    expect(new Date(r.updated_at).getFullYear()).toBeGreaterThan(2001)
    const audit = (await db.query<{ detail: unknown }>(`select detail from public.audit_log where object = $1 and action = 'edit' order by id desc limit 1`, [`patient:${patient}`])).rows[0]
    expect(audit.detail).toEqual({ changes: { anticoagulants_note: 'changed' } })
    const all = (await db.query(`select detail from public.audit_log where object = $1`, [`patient:${patient}`])).rows
    expect(JSON.stringify(all)).not.toMatch(/SECRET|former|"yes"/)
  })

  it('the read-only check passes and names no patient or note', async () => {
    const rows = (await db.query<{ check: string; ok: boolean }>(check)).rows
    expect(rows.filter(r => !r.ok)).toEqual([])
    expect(JSON.stringify(rows)).not.toMatch(/Mari|SECRET/)
  })
})
