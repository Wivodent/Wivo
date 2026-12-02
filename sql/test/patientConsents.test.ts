/**
 * sql/180: the patient's consents (docs/PLAN-PATIENT-CARD.md, "What needs a
 * migration" 2): data processing, SMS reminders, recording consultations.
 * One row per event (given / withdrawn), append-only, so a consent can be
 * proven: who recorded it and when is the database's, whatever the app
 * sends, and nobody (the owner, the service key, the SQL Editor) changes or
 * deletes a row, except by deleting the patient. Read with patients.read,
 * recorded with patients.write; another clinic, a patient-role login, anon
 * and a password-only session get nothing. Marketing stays on patients.
 */
import { describe, expect, it, beforeAll } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { PGlite } from '@electric-sql/pglite'
import { freshDb, createTenant, createUser, rowsAs, errorAs, grant, type Tenant } from './harness'

const check = readFileSync(join(__dirname, '..', 'maintenance', 'check-patient-consents.sql'), 'utf8')

async function member(d: PGlite, t: Tenant, name: string, perms: string[]): Promise<string> {
  const id = await createUser(d, name)
  await d.query(`update public.profiles set clinic_id = $1, role = 'worker', org_role = 'technician' where id = $2`, [t.clinicId, id])
  if (perms.length) await grant(d, t, id, perms)
  return id
}

describe('patient_consents (sql/180)', () => {
  let db: PGlite
  let A: Tenant
  let B: Tenant
  let writer: string, reader: string, nobody: string, patientLogin: string
  let patient: string

  const record = (who: string, kind: string, state: string) =>
    rowsAs<Record<string, unknown>>(db, { id: who },
      `insert into public.patient_consents (patient_id, org_id, kind, state) values ($1, $2, $3, $4) returning *`,
      [patient, A.clinicId, kind, state])
  const consentsAs = (who: string | 'anon', mfa = true) =>
    rowsAs<Record<string, unknown>>(db, who === 'anon' ? 'anon' : { id: who, mfa },
      `select * from public.patient_consents where patient_id = $1 order by recorded_at, id`, [patient]).catch((e: Error) => e.message)

  beforeAll(async () => {
    db = await freshDb()
    A = await createTenant(db, 'Riga')
    B = await createTenant(db, 'Elsewhere')
    writer = await member(db, A, 'Front Desk', ['patients.read', 'patients.write'])
    reader = await member(db, A, 'Reader', ['patients.read'])
    nobody = await member(db, A, 'No patients', ['jobs.read'])
    patientLogin = await createUser(db, 'A patient')
    await db.query(`update public.profiles set clinic_id = $1, role = 'patient', org_role = null where id = $2`, [A.clinicId, patientLogin])
    patient = (await db.query<{ id: string }>(`insert into public.patients (clinic_id, nimi) values ($1, 'Mari Maasikas') returning id`, [A.clinicId])).rows[0].id
  }, 120_000)

  it('patients.write records a consent: the clock, who and their name are the database\'s, whatever the app sends', async () => {
    const [row] = await rowsAs<Record<string, unknown>>(db, { id: writer },
      `insert into public.patient_consents (patient_id, org_id, kind, state, signed_on, method, recorded_at, recorded_by, recorded_by_name)
       values ($1, $2, 'data_processing', 'given', '2026-11-20', 'paper', '2001-01-01', $3, 'Somebody Else') returning *`,
      [patient, A.clinicId, reader])
    expect(row).toMatchObject({ kind: 'data_processing', state: 'given', method: 'paper', recorded_by: writer, recorded_by_name: 'Front Desk', org_id: A.clinicId })
    expect(Math.abs(new Date(row.recorded_at as string).getTime() - Date.now())).toBeLessThan(60_000)
    expect(new Date(row.signed_on as string).toISOString().slice(0, 10)).toBe('2026-11-20')
  })

  it('a withdrawal is a new row; the history keeps both', async () => {
    await record(writer, 'sms_reminders', 'given')
    await record(writer, 'sms_reminders', 'withdrawn')
    const rows = await consentsAs(writer) as Record<string, unknown>[]
    expect(rows.filter(r => r.kind === 'sms_reminders').map(r => r.state)).toEqual(['given', 'withdrawn'])
  })

  it('patients.read reads the history; without it, nothing; it cannot record', async () => {
    expect((await consentsAs(reader) as unknown[]).length).toBe(3)
    expect(await consentsAs(nobody)).toEqual([])
    expect(await errorAs(db, { id: reader },
      `insert into public.patient_consents (patient_id, org_id, kind, state) values ($1, $2, 'recording', 'given')`, [patient, A.clinicId]))
      .toMatch(/row-level security/)
  })

  it('another clinic, a patient-role login, anon and a password-only session: nothing, and no recording', async () => {
    expect(await consentsAs(B.ownerId)).toEqual([])
    expect(await consentsAs(patientLogin)).toEqual([])
    expect(await consentsAs('anon')).toMatch(/permission denied/)
    expect(await consentsAs(writer, false)).toEqual([])
    expect(await errorAs(db, { id: B.ownerId },
      `insert into public.patient_consents (patient_id, org_id, kind, state) values ($1, $2, 'recording', 'given')`, [patient, B.clinicId]))
      .toMatch(/row-level security/)
    expect(await errorAs(db, { id: patientLogin },
      `insert into public.patient_consents (patient_id, org_id, kind, state) values ($1, $2, 'recording', 'given')`, [patient, A.clinicId]))
      .toMatch(/row-level security/)
    expect(await errorAs(db, { id: writer, mfa: false },
      `insert into public.patient_consents (patient_id, org_id, kind, state) values ($1, $2, 'recording', 'given')`, [patient, A.clinicId]))
      .toMatch(/row-level security/)
    expect(await errorAs(db, 'anon',
      `insert into public.patient_consents (patient_id, org_id, kind, state) values ($1, $2, 'recording', 'given')`, [patient, A.clinicId]))
      .toMatch(/permission denied/)
  })

  it('another clinic\'s patient cannot be given a consent, even with one\'s own org_id', async () => {
    const theirs = (await db.query<{ id: string }>(`insert into public.patients (clinic_id, nimi) values ($1, 'Theirs') returning id`, [B.clinicId])).rows[0].id
    expect(await errorAs(db, { id: writer },
      `insert into public.patient_consents (patient_id, org_id, kind, state) values ($1, $2, 'recording', 'given')`, [theirs, A.clinicId]))
      .toMatch(/row-level security/)
    expect((await db.query(`select 1 from public.patient_consents where patient_id = $1`, [theirs])).rows).toEqual([])
  })

  it('append-only: no update or delete through the API, as the owner or anyone', async () => {
    for (const who of [A.ownerId, writer]) {
      expect(await errorAs(db, { id: who }, `update public.patient_consents set state = 'given' where patient_id = $1`, [patient])).toMatch(/permission denied/)
      expect(await errorAs(db, { id: who }, `delete from public.patient_consents where patient_id = $1`, [patient])).toMatch(/permission denied/)
    }
  })

  it('append-only for the service key and the SQL Editor too', async () => {
    expect((await db.query(`select 1 from public.patient_consents where patient_id = $1`, [patient])).rows).toHaveLength(3)
    await expect(db.query(`update public.patient_consents set state = 'given' where patient_id = $1`, [patient])).rejects.toThrow(/never changed/)
    await expect(db.query(`delete from public.patient_consents where patient_id = $1`, [patient])).rejects.toThrow(/never deleted/)
    await db.exec('set role service_role')
    try {
      await expect(db.query(`update public.patient_consents set recorded_by_name = 'x' where patient_id = $1`, [patient])).rejects.toThrow(/never changed|permission denied/)
      await expect(db.query(`delete from public.patient_consents where patient_id = $1`, [patient])).rejects.toThrow(/never deleted|permission denied/)
    } finally {
      await db.exec('reset role')
    }
    expect((await db.query(`select 1 from public.patient_consents where patient_id = $1`, [patient])).rows).toHaveLength(3)
  })

  it('a date in the future is refused; a bad kind, state or method too', async () => {
    expect(await errorAs(db, { id: writer },
      `insert into public.patient_consents (patient_id, org_id, kind, state, signed_on) values ($1, $2, 'recording', 'given', current_date + 5)`, [patient, A.clinicId]))
      .toMatch(/future/)
    for (const [k, s, m] of [['marketing', 'given', null], ['recording', 'maybe', null], ['recording', 'given', 'carrier pigeon']]) {
      expect(await errorAs(db, { id: writer },
        `insert into public.patient_consents (patient_id, org_id, kind, state, method) values ($1, $2, $3, $4, $5)`, [patient, A.clinicId, k, s, m]))
        .toMatch(/check constraint/)
    }
  })

  it('deleting an account keeps who recorded a consent (no foreign key, the name kept)', async () => {
    const leaving = await member(db, A, 'Leaving Soon', ['patients.read', 'patients.write'])
    const [row] = await record(leaving, 'recording', 'given')
    await db.query(`delete from auth.users where id = $1`, [leaving])
    const kept = (await db.query<{ recorded_by: string; recorded_by_name: string }>(
      `select recorded_by, recorded_by_name from public.patient_consents where id = $1`, [row.id])).rows[0]
    expect(kept).toEqual({ recorded_by: leaving, recorded_by_name: 'Leaving Soon' })
  })

  it('the patient\'s deletion takes their consents along; marketing stays on patients', async () => {
    const gone = (await db.query<{ id: string }>(`insert into public.patients (clinic_id, nimi, turundusnousolek) values ($1, 'Gone', 'jah') returning id`, [A.clinicId])).rows[0].id
    await rowsAs(db, { id: writer }, `insert into public.patient_consents (patient_id, org_id, kind, state) values ($1, $2, 'recording', 'given')`, [gone, A.clinicId])
    expect((await db.query(`select 1 from public.patient_consents where patient_id = $1`, [gone])).rows).toHaveLength(1)
    await rowsAs(db, { id: writer }, `delete from public.patients where id = $1`, [gone])
    expect((await db.query(`select 1 from public.patient_consents where patient_id = $1`, [gone])).rows).toEqual([])
    const cols = (await db.query<{ column_name: string }>(
      `select column_name from information_schema.columns where table_schema = 'public' and table_name = 'patients' and column_name in ('turundusnousolek', 'nousoleku_aeg')`)).rows
    expect(cols).toHaveLength(2)
  })

  it('an old build (2.4.0) still reads and saves patients as before', async () => {
    const before = (await db.query(`select * from public.patient_consents where patient_id = $1 order by id`, [patient])).rows
    const whole = await rowsAs<Record<string, unknown>>(db, { id: writer }, `select * from public.patients where id = $1`, [patient])
    expect(whole[0]).toMatchObject({ nimi: 'Mari Maasikas', turundusnousolek: 'kysimata' })
    await rowsAs(db, { id: writer }, `update public.patients set turundusnousolek = 'jah', nousoleku_aeg = now() where id = $1`, [patient])
    expect((await db.query(`select turundusnousolek from public.patients where id = $1`, [patient])).rows[0]).toEqual({ turundusnousolek: 'jah' })
    expect((await db.query(`select * from public.patient_consents where patient_id = $1 order by id`, [patient])).rows).toEqual(before)
  })

  it('is in the realtime publication; the read-only check passes and names no patient', async () => {
    expect((await db.query(`select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'patient_consents'`)).rows).toHaveLength(1)
    const rows = (await db.query<{ check: string; ok: boolean }>(check)).rows
    expect(rows.filter(r => !r.ok)).toEqual([])
    expect(rows.map(r => r.check).join('\n')).toContain('data processing 1, SMS reminders 2, recording 1')
    expect(JSON.stringify(rows)).not.toContain('Mari')
  })
})
