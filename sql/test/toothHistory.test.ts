/**
 * sql/184: a tooth's history (docs/PLAN-PATIENT-CARD.md, "What needs a
 * migration" 7): dated entries per tooth, "+ Note on 21" and the history
 * from before Wivo. Append-only: who wrote an entry and when is the
 * database's; nobody (the owner, the service key, the SQL Editor) changes or
 * deletes one, except by deleting the patient; a correction is a new entry
 * that names the original (always the chain's first), on the same patient
 * and tooth. Read with patients.read, written with patients.write; another
 * clinic, a patient-role login, anon and a password-only session nothing.
 */
import { describe, expect, it, beforeAll } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { PGlite } from '@electric-sql/pglite'
import { freshDb, createTenant, createUser, rowsAs, errorAs, grant, type Tenant, type Actor } from './harness'

const check = readFileSync(join(__dirname, '..', 'maintenance', 'check-tooth-history.sql'), 'utf8')

async function member(d: PGlite, t: Tenant, name: string, perms: string[]): Promise<string> {
  const id = await createUser(d, name)
  await d.query(`update public.profiles set clinic_id = $1, role = 'worker', org_role = 'doctor' where id = $2`, [t.clinicId, id])
  if (perms.length) await grant(d, t, id, perms)
  return id
}

type Row = Record<string, unknown> & { id: string }

describe('tooth_history (sql/184)', () => {
  let db: PGlite
  let A: Tenant
  let B: Tenant
  let writer: string, reader: string, nobody: string, patientLogin: string
  let patient: string

  const add = (who: Actor, fields: Record<string, unknown>, p = patient) => {
    const row = { patient_id: p, org_id: A.clinicId, fdi: 21, body: '', ...fields }
    const names = Object.keys(row)
    return rowsAs<Row>(db, who,
      `insert into public.tooth_history (${names.join(', ')}) values (${names.map((_, i) => `$${i + 1}`).join(', ')}) returning *`,
      Object.values(row)).then(r => r[0])
  }
  const addError = (who: Actor, fields: Record<string, unknown>, p = patient) => add(who, fields, p).then(() => null, (e: Error) => e.message)
  const listAs = (who: Actor) =>
    rowsAs<Row>(db, who, `select * from public.tooth_history where patient_id = $1 order by created_at, id`, [patient]).catch((e: Error) => e.message)

  beforeAll(async () => {
    db = await freshDb()
    A = await createTenant(db, 'Riga')
    B = await createTenant(db, 'Elsewhere')
    writer = await member(db, A, 'Dr Kask', ['patients.read', 'patients.write'])
    reader = await member(db, A, 'Reader', ['patients.read'])
    nobody = await member(db, A, 'Jobs only', ['jobs.read'])
    patientLogin = await createUser(db, 'A patient')
    await db.query(`update public.profiles set clinic_id = $1, role = 'patient', org_role = null where id = $2`, [A.clinicId, patientLogin])
    patient = (await db.query<{ id: string }>(`insert into public.patients (clinic_id, nimi) values ($1, 'Mari Maasikas') returning id`, [A.clinicId])).rows[0].id
  }, 120_000)

  it('"+ Note on 21": who and when are the database\'s, whatever the app sends; the clinic is the patient\'s', async () => {
    const row = await add({ id: writer }, {
      body: 'Sensitive to cold', created_at: '2001-01-01', created_by: reader, created_by_name: 'Somebody Else',
    })
    expect(row).toMatchObject({ fdi: 21, source: 'note', date_precision: 'day', state: null, body: 'Sensitive to cold', created_by: writer, created_by_name: 'Dr Kask', org_id: A.clinicId, amends: null, struck: false })
    expect(Math.abs(new Date(row.created_at as string).getTime() - Date.now())).toBeLessThan(60_000)
  })

  it('history from before Wivo: "Crown, metal-ceramic . 2019 . imported"', async () => {
    const row = await add({ id: writer }, { source: 'imported', happened_on: '2019-01-01', date_precision: 'year', state: 'crown', material: 'metal-ceramic' })
    expect(row).toMatchObject({ source: 'imported', date_precision: 'year', state: 'crown', material: 'metal-ceramic', body: '' })
    expect(new Date(row.happened_on as string).toISOString().slice(0, 10)).toBe('2019-01-01')
  })

  it('a correction is a new entry naming the original; a correction of a correction names the same original; the original stays', async () => {
    const first = await add({ id: writer }, { source: 'imported', happened_on: '2018-01-01', date_precision: 'year', state: 'crown', material: 'gold' })
    const fix = await add({ id: writer }, { source: 'imported', happened_on: '2018-01-01', date_precision: 'year', state: 'crown', material: 'metal-ceramic', amends: first.id })
    expect(fix.amends).toBe(first.id)
    const again = await add({ id: writer }, { source: 'imported', happened_on: '2017-01-01', date_precision: 'year', state: 'crown', material: 'metal-ceramic', amends: fix.id })
    expect(again.amends).toBe(first.id)
    const struck = await add({ id: writer }, { amends: again.id, struck: true })
    expect(struck).toMatchObject({ amends: first.id, struck: true })
    const kept = (await db.query<{ material: string }>(`select material from public.tooth_history where id = $1`, [first.id])).rows[0]
    expect(kept.material).toBe('gold')
  })

  it('a correction must be of the same patient and tooth; "struck" only as a correction; an entry must say something', async () => {
    const note = await add({ id: writer }, { body: 'On 21' })
    expect(await addError({ id: writer }, { fdi: 22, body: 'x', amends: note.id })).toMatch(/same patient and tooth/)
    const other = (await db.query<{ id: string }>(`insert into public.patients (clinic_id, nimi) values ($1, 'Other') returning id`, [A.clinicId])).rows[0].id
    expect(await addError({ id: writer }, { body: 'x', amends: note.id }, other)).toMatch(/same patient and tooth/)
    expect(await addError({ id: writer }, { struck: true })).toMatch(/check constraint/)
    expect(await addError({ id: writer }, { body: '   ' })).toMatch(/check constraint/)
  })

  it('patients.read reads every entry; without it, nothing; it cannot write', async () => {
    expect((await listAs({ id: reader }) as Row[]).length).toBeGreaterThanOrEqual(6)
    expect(await listAs({ id: nobody })).toEqual([])
    expect(await addError({ id: reader }, { body: 'x' })).toMatch(/row-level security/)
    expect(await addError({ id: nobody }, { body: 'x' })).toMatch(/row-level security/)
  })

  it('another clinic, a patient-role login, anon and a password-only session: nothing, and no writing', async () => {
    expect(await listAs({ id: B.ownerId })).toEqual([])
    expect(await listAs({ id: patientLogin })).toEqual([])
    expect(await listAs('anon')).toMatch(/permission denied/)
    expect(await listAs({ id: writer, mfa: false })).toEqual([])
    expect(await addError({ id: B.ownerId }, { body: 'x', org_id: B.clinicId })).toMatch(/row-level security/)
    expect(await addError({ id: patientLogin }, { body: 'x' })).toMatch(/row-level security/)
    expect(await addError({ id: writer, mfa: false }, { body: 'x' })).toMatch(/row-level security/)
    expect(await addError('anon', { body: 'x' })).toMatch(/permission denied/)
    // Another clinic's patient, even with one's own org_id.
    const theirs = (await db.query<{ id: string }>(`insert into public.patients (clinic_id, nimi) values ($1, 'Theirs') returning id`, [B.clinicId])).rows[0].id
    expect(await addError({ id: writer }, { body: 'x' }, theirs)).toMatch(/row-level security/)
    expect((await db.query(`select 1 from public.tooth_history where patient_id = $1`, [theirs])).rows).toEqual([])
  })

  it('append-only: no update or delete through the API, the owner, the service key or the SQL Editor', async () => {
    const n = (await db.query(`select 1 from public.tooth_history where patient_id = $1`, [patient])).rows.length
    for (const who of [A.ownerId, writer]) {
      expect(await errorAs(db, { id: who }, `update public.tooth_history set body = 'changed' where patient_id = $1`, [patient])).toMatch(/permission denied/)
      expect(await errorAs(db, { id: who }, `delete from public.tooth_history where patient_id = $1`, [patient])).toMatch(/permission denied/)
    }
    await expect(db.query(`update public.tooth_history set body = 'changed' where patient_id = $1`, [patient])).rejects.toThrow(/never changed/)
    await expect(db.query(`delete from public.tooth_history where patient_id = $1`, [patient])).rejects.toThrow(/never deleted/)
    await db.exec('set role service_role')
    try {
      await expect(db.query(`update public.tooth_history set body = 'x' where patient_id = $1`, [patient])).rejects.toThrow(/never changed|permission denied/)
      await expect(db.query(`delete from public.tooth_history where patient_id = $1`, [patient])).rejects.toThrow(/never deleted|permission denied/)
    } finally {
      await db.exec('reset role')
    }
    expect((await db.query(`select 1 from public.tooth_history where patient_id = $1`, [patient])).rows).toHaveLength(n)
  })

  it('a date in the future, a bad tooth, state or precision are refused', async () => {
    expect(await addError({ id: writer }, { body: 'x', happened_on: new Date(Date.now() + 5 * 86_400_000).toISOString().slice(0, 10) })).toMatch(/future/)
    for (const f of [{ fdi: 19 }, { state: 'perfect' }, { date_precision: 'decade' }, { source: 'guess' }]) {
      expect(await addError({ id: writer }, { body: 'x', ...f }), JSON.stringify(f)).toMatch(/check constraint/)
    }
  })

  it('deleting an account keeps who wrote an entry; the patient\'s deletion takes the history along', async () => {
    const leaving = await member(db, A, 'Leaving Soon', ['patients.read', 'patients.write'])
    const row = await add({ id: leaving }, { body: 'By someone leaving' })
    await db.query(`delete from auth.users where id = $1`, [leaving])
    expect((await db.query(`select created_by, created_by_name from public.tooth_history where id = $1`, [row.id])).rows[0])
      .toEqual({ created_by: leaving, created_by_name: 'Leaving Soon' })
    const gone = (await db.query<{ id: string }>(`insert into public.patients (clinic_id, nimi) values ($1, 'Gone') returning id`, [A.clinicId])).rows[0].id
    const first = await add({ id: writer }, { body: 'x' }, gone)
    await add({ id: writer }, { body: 'y', amends: first.id }, gone)
    await rowsAs(db, { id: writer }, `delete from public.patients where id = $1`, [gone])
    expect((await db.query(`select 1 from public.tooth_history where patient_id = $1`, [gone])).rows).toEqual([])
  })

  it('patient_teeth (the hand mark and its note) is unchanged', async () => {
    await rowsAs(db, { id: writer }, `insert into public.patient_teeth (patient_id, fdi, staatus, markus) values ($1, 21, 'ravi', 'Filling elsewhere')`, [patient])
    expect((await db.query(`select staatus, markus from public.patient_teeth where patient_id = $1`, [patient])).rows).toEqual([{ staatus: 'ravi', markus: 'Filling elsewhere' }])
  })

  it('is in the realtime publication; the read-only check passes and names no patient or text', async () => {
    expect((await db.query(`select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'tooth_history'`)).rows).toHaveLength(1)
    const rows = (await db.query<{ check: string; ok: boolean }>(check)).rows
    expect(rows.filter(r => !r.ok)).toEqual([])
    expect(rows.map(r => r.check).join('\n')).toMatch(/patients with tooth history: \d+; notes \d+, imported \d+, corrections \d+, struck 1/)
    expect(JSON.stringify(rows)).not.toContain('Mari')
    expect(JSON.stringify(rows)).not.toContain('Sensitive')
  })
})
