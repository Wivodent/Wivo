/**
 * sql/179: health notes for doctors only (docs/PLAN-PATIENT-CARD.md, "What
 * needs a migration" 1). The six notes (treatment notes, allergies,
 * material and shade preferences, occlusion, TMJ) are in patient_health,
 * read with patients.health (owners and admins always) and written with it
 * and patients.write. Someone with patients.read alone sees none of them by
 * any path: the table, `select *` on patients, realtime's row, an RPC, the
 * audit log. Another clinic, a patient-role login, anon and a password-only
 * session see nothing. The data moves exactly; an old build (2.4.0) keeps
 * saving patients and cannot overwrite a note it cannot see.
 */
import { describe, expect, it, beforeAll } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { PGlite } from '@electric-sql/pglite'
import { freshDb, emptyDb, applyMigrations, migrationFiles, createTenant, createUser, rowsAs, errorAs, grant, as, type Tenant } from './harness'

const MOVED = 'Health notes moved: update Wivo to see them.'
const FIELDS = ['ravikaart', 'allergiad', 'eelistused', 'varvi_eelistus', 'lougad', 'lougaliiges'] as const
const SECRETS = ['CHART-SECRET', 'ALLERGY-SECRET', 'MATERIAL-SECRET', 'SHADE-SECRET', 'BITE-SECRET', 'TMJ-SECRET']
const check = (file: string) => readFileSync(join(__dirname, '..', 'maintenance', file), 'utf8')

async function member(d: PGlite, t: Tenant, name: string, orgRole = 'technician', perms: string[] = []): Promise<string> {
  const id = await createUser(d, name)
  await d.query(`update public.profiles set clinic_id = $1, role = 'worker', org_role = $2 where id = $3`, [t.clinicId, orgRole, id])
  if (perms.length) await grant(d, t, id, perms)
  return id
}

describe('the move (sql/179 on a database with notes)', () => {
  let d: PGlite
  let C: Tenant
  const ids: Record<string, string> = {}
  const people: Record<string, string> = {}

  beforeAll(async () => {
    d = await emptyDb()
    await applyMigrations(d, migrationFiles().filter(f => f < '179'))
    C = await createTenant(d, 'Before')
    const add = async (key: string, clinic: string | null, values: (string | null)[]) => {
      const { rows } = await d.query<{ id: string }>(
        `insert into public.patients (clinic_id, nimi, ${FIELDS.join(', ')}, updated_at)
         values ($1, $2, $3, $4, $5, $6, $7, $8, '2026-01-02T03:04:05Z') returning id`, [clinic, key, ...values])
      ids[key] = rows[0].id
    }
    await add('full', C.clinicId, SECRETS)
    await add('spaces', C.clinicId, ['  keep my spaces  ', null, '', null, null, null])
    await add('none', C.clinicId, [null, null, null, null, null, null])
    await add('orphan', null, ['ORPHAN-CHART', null, null, null, null, null])
    people.byRole = await member(d, C, 'Doctor by role', 'doctor', ['jobs.read'])
    people.preset4 = await member(d, C, 'Doctor preset before 174', 'technician', ['jobs.read', 'jobs.write', 'patients.read', 'patients.write'])
    people.preset6 = await member(d, C, 'Doctor preset', 'technician',
      ['jobs.read', 'jobs.write', 'patients.read', 'patients.write', 'treatment_plans.read', 'treatment_plans.write'])
    people.tech = await member(d, C, 'Technician reads patients', 'technician', ['jobs.write', 'patients.read', 'patients.write'])
    people.assistant = await member(d, C, 'Assistant', 'assistant', ['patients.read'])
    people.refused = await member(d, C, 'Refused doctor', 'doctor', ['patients.read'])
    await d.query(`insert into public.worker_permissions (profile_id, clinic_id, permission, granted) values ($1, $2, 'patients.health', false)`, [people.refused, C.clinicId])
    people.admin = await member(d, C, 'Admin', 'admin', ['patients.read'])
  }, 120_000)

  it('the access check before 179: who keeps and who LOSES the notes, by name', async () => {
    const rows = (await d.query<{ member: string; change: string }>(check('check-patient-health-access.sql'))).rows
    const by = Object.fromEntries(rows.map(r => [r.member, r.change]))
    expect(by['Before owner']).toBe('keeps')
    expect(by['Doctor preset before 174']).toBe('keeps')
    expect(by['Doctor preset']).toBe('keeps')
    expect(by['Admin']).toBe('keeps')
    expect(by['Technician reads patients']).toBe('LOSES')
    expect(by['Assistant']).toBe('LOSES')
    expect(by['Refused doctor']).toBe('LOSES')
    expect(by['Doctor by role']).toBe('-') // no patients.read: never saw them on the card
    expect(rows[0].change).toBe('LOSES') // the losers first
  })

  it('copies every note verbatim, leaves the moved text in the old columns, and the orphan as it was', async () => {
    await applyMigrations(d, ['179_patient_health.sql'])
    const h = (await d.query<Record<string, string | null>>(`select * from public.patient_health order by patient_id`)).rows
    expect(h).toHaveLength(2)
    const full = h.find(r => r.patient_id === ids.full)!
    expect(FIELDS.map(f => full[f])).toEqual(SECRETS)
    expect(full.org_id).toBe(C.clinicId)
    expect(full.checked_at).toBeNull()
    const spaces = h.find(r => r.patient_id === ids.spaces)!
    expect([spaces.ravikaart, spaces.allergiad, spaces.eelistused]).toEqual(['  keep my spaces  ', null, ''])

    const p = (await d.query<Record<string, string | null>>(`select id, updated_at, ${FIELDS.join(', ')} from public.patients`)).rows
    for (const r of p.filter(x => x.id !== ids.orphan)) {
      for (const f of FIELDS) expect(r[f]).toBe(MOVED)
      expect(new Date(r.updated_at!).toISOString()).toBe('2026-01-02T03:04:05.000Z')
    }
    expect(p.find(x => x.id === ids.orphan)!.ravikaart).toBe('ORPHAN-CHART')
  })

  it('gives patients.health to doctors by role and by the doctor preset (both shapes); nobody else; a refusal stays', async () => {
    const health = async (id: string) => (await d.query<{ granted: boolean }>(
      `select granted from public.worker_permissions where profile_id = $1 and permission = 'patients.health'`, [id])).rows.map(r => r.granted)
    expect(await health(people.byRole)).toEqual([true])
    expect(await health(people.preset4)).toEqual([true])
    expect(await health(people.preset6)).toEqual([true])
    expect(await health(people.tech)).toEqual([])
    expect(await health(people.assistant)).toEqual([])
    expect(await health(people.admin)).toEqual([])
    expect(await health(people.refused)).toEqual([false])
    expect(await health(C.ownerId)).toEqual([])
  })

  it('the read-only checks pass after it, and the access check agrees', async () => {
    const rows = (await d.query<{ check: string; ok: boolean }>(check('check-patient-health.sql'))).rows
    expect(rows.filter(r => !r.ok)).toEqual([])
    const text = rows.map(r => r.check).join('\n')
    expect(text).toContain('patients with notes: 2; treatment notes 2, allergies 1')
    expect(text).toContain('rows of no clinic, left as they were (nobody sees them): 1')
    expect(text).toContain('patients.health: Doctor by role (doctor)')
    for (const s of [...SECRETS, 'keep my spaces', 'ORPHAN']) expect(text).not.toContain(s)
    const access = (await d.query<{ member: string; change: string }>(check('check-patient-health-access.sql'))).rows
    expect(Object.fromEntries(access.map(r => [r.member, r.change]))).toMatchObject({
      'Technician reads patients': 'LOSES', 'Doctor preset': 'keeps', 'Refused doctor': 'LOSES',
    })
  })

  it('a second run changes nothing', async () => {
    const before = (await d.query(`select * from public.patient_health order by patient_id`)).rows
    await applyMigrations(d, ['179_patient_health.sql'])
    expect((await d.query(`select * from public.patient_health order by patient_id`)).rows).toEqual(before)
  })
})

describe('who reads and writes the notes (sql/179)', () => {
  let db: PGlite
  let A: Tenant
  let B: Tenant
  let doctor: string, reader: string, admin: string, patientLogin: string, other: string
  let patient: string

  const healthOf = async (who: string | 'anon', mfa = true) =>
    rowsAs<Record<string, unknown>>(db, who === 'anon' ? 'anon' : { id: who, mfa }, `select * from public.patient_health where patient_id = $1`, [patient])
      .catch((e: Error) => e.message)

  beforeAll(async () => {
    db = await freshDb()
    A = await createTenant(db, 'Riga')
    B = await createTenant(db, 'Elsewhere')
    doctor = await member(db, A, 'Dr Kask', 'doctor', ['patients.read', 'patients.write', 'patients.health'])
    reader = await member(db, A, 'Tech Reader', 'technician', ['patients.read', 'patients.write', 'jobs.read'])
    admin = await member(db, A, 'Admin', 'admin', ['patients.read'])
    other = await member(db, A, 'Other doctor', 'doctor', ['patients.read', 'patients.write', 'patients.health'])
    patientLogin = await createUser(db, 'A patient')
    await db.query(`update public.profiles set clinic_id = $1, role = 'patient', org_role = null where id = $2`, [A.clinicId, patientLogin])
    patient = (await rowsAs<{ id: string }>(db, { id: doctor },
      `insert into public.patients (clinic_id, nimi, telefon) values ($1, 'Mari Maasikas', '+371 2000 0000') returning id`, [A.clinicId]))[0].id
    await rowsAs(db, { id: doctor },
      `insert into public.patient_health (patient_id, org_id, ${FIELDS.join(', ')}) values ($1, $2, $3, $4, $5, $6, $7, $8)`,
      [patient, A.clinicId, ...SECRETS])
  }, 120_000)

  it('the doctor, the owner and an admin read them; the new patient\'s old columns hold the moved text', async () => {
    for (const who of [doctor, A.ownerId, admin]) {
      const rows = await healthOf(who) as Record<string, unknown>[]
      expect(rows.map(r => r.allergiad)).toEqual(['ALLERGY-SECRET'])
    }
    const p = (await db.query<Record<string, string>>(`select ${FIELDS.join(', ')} from public.patients where id = $1`, [patient])).rows[0]
    for (const f of FIELDS) expect(p[f]).toBe(MOVED)
  })

  it('patients.read without patients.health: no row of the table, and nothing in `select *` on patients', async () => {
    expect(await healthOf(reader)).toEqual([])
    const whole = await rowsAs(db, { id: reader }, `select * from public.patients where id = $1`, [patient])
    expect(whole).toHaveLength(1)
    const text = JSON.stringify(whole)
    for (const s of SECRETS) expect(text).not.toContain(s)
    expect(whole[0]).toMatchObject({ nimi: 'Mari Maasikas', allergiad: MOVED })
  })

  it('nor through a join, an RPC or the audit log', async () => {
    const joined = await rowsAs(db, { id: reader },
      `select p.nimi, h.* from public.patients p left join public.patient_health h on h.patient_id = p.id where p.id = $1`, [patient])
    expect(JSON.stringify(joined)).not.toMatch(/SECRET/)
    const exported = await rowsAs(db, { id: reader }, `select * from public.patient_export($1)`, [patient])
    expect(JSON.stringify(exported)).not.toMatch(/SECRET/)
    // Every function a signed-in user may call that takes one uuid and returns rows: none names a note.
    const fns = (await db.query<{ sig: string }>(`
      select p.oid::regprocedure::text as sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
       where n.nspname = 'public' and p.prokind = 'f' and p.pronargs = 1 and p.proargtypes[0] = 'uuid'::regtype
         and p.prorettype <> 'trigger'::regtype and p.provolatile in ('s', 'i')
         and has_function_privilege('authenticated', p.oid, 'execute')`)).rows
    expect(fns.length).toBeGreaterThan(0)
    for (const { sig } of fns) {
      const name = sig.slice(0, sig.indexOf('('))
      const out = await rowsAs(db, { id: reader }, `select to_jsonb(x) as r from ${name}($1) x`, [patient]).catch(() => [])
      expect(JSON.stringify(out), sig).not.toMatch(/SECRET/)
    }
    const audit = (await db.query(`select detail from public.audit_log where object = $1`, [`patient:${patient}`])).rows
    expect(audit.length).toBeGreaterThan(0)
    expect(JSON.stringify(audit)).not.toMatch(/SECRET/)
  })

  it('a reader cannot write a note, by the table or by the old columns', async () => {
    expect(await rowsAs(db, { id: reader }, `update public.patient_health set allergiad = 'X' where patient_id = $1 returning 1`, [patient])).toEqual([])
    expect(await errorAs(db, { id: reader }, `insert into public.patient_health (patient_id, org_id, allergiad) values ($1, $2, 'X')`, [patient, A.clinicId]))
      .toMatch(/row-level security|duplicate|violates/)
    expect(await errorAs(db, { id: reader }, `update public.patients set allergiad = 'Penicillin' where id = $1`, [patient])).toMatch(/Update Wivo/)
    expect((await db.query<{ allergiad: string }>(`select allergiad from public.patient_health where patient_id = $1`, [patient])).rows[0].allergiad).toBe('ALLERGY-SECRET')
  })

  it('another clinic, a patient-role login, anon and a password-only session see nothing and write nothing', async () => {
    expect(await healthOf(B.ownerId)).toEqual([])
    expect(await healthOf(patientLogin)).toEqual([])
    expect(await healthOf('anon')).toMatch(/permission denied/)
    expect(await healthOf(doctor, false)).toEqual([])
    expect(await errorAs(db, { id: B.ownerId }, `insert into public.patient_health (patient_id, org_id, allergiad) values ($1, $2, 'X')`, [patient, B.clinicId]))
      .not.toBeNull()
    expect(await rowsAs(db, { id: B.ownerId }, `update public.patient_health set allergiad = 'X' where patient_id = $1 returning 1`, [patient])).toEqual([])
    expect(await errorAs(db, { id: patientLogin }, `update public.patient_health set allergiad = 'X' where patient_id = $1`, [patient])).toBeNull()
    expect((await db.query<{ allergiad: string }>(`select allergiad from public.patient_health where patient_id = $1`, [patient])).rows[0].allergiad).toBe('ALLERGY-SECRET')
  })

  it('a note of another clinic\'s patient cannot be made, even with one\'s own org_id', async () => {
    const theirs = (await db.query<{ id: string }>(`insert into public.patients (clinic_id, nimi) values ($1, 'Theirs') returning id`, [B.clinicId])).rows[0].id
    expect(await errorAs(db, { id: doctor }, `insert into public.patient_health (patient_id, org_id, allergiad) values ($1, $2, 'X')`, [theirs, A.clinicId]))
      .toMatch(/row-level security/)
    expect((await db.query(`select 1 from public.patient_health where patient_id = $1`, [theirs])).rows).toEqual([])
  })

  it('"Mark checked": now, by whoever is signed in, whatever the app sends; never taken back', async () => {
    await rowsAs(db, { id: doctor }, `update public.patient_health set checked_at = '2001-01-01', checked_by = $2 where patient_id = $1`, [patient, other])
    const r = (await db.query<{ checked_at: Date; checked_by: string }>(`select checked_at, checked_by from public.patient_health where patient_id = $1`, [patient])).rows[0]
    expect(r.checked_by).toBe(doctor)
    expect(Math.abs(new Date(r.checked_at).getTime() - Date.now())).toBeLessThan(60_000)
    await rowsAs(db, { id: other }, `update public.patient_health set checked_at = null, checked_by = null where patient_id = $1`, [patient])
    expect((await db.query<{ checked_by: string }>(`select checked_by from public.patient_health where patient_id = $1`, [patient])).rows[0].checked_by).toBe(doctor)
    const audit = (await db.query<{ detail: { changes: Record<string, unknown> } }>(
      `select detail from public.audit_log where object = $1 and action = 'edit' and detail -> 'changes' ? 'checked_at'`, [`patient:${patient}`])).rows
    expect(audit).toHaveLength(1)
  })

  it('a change is audited as "changed", never what it says; nobody deletes a row; the patient\'s deletion does', async () => {
    await rowsAs(db, { id: doctor }, `update public.patient_health set lougad = 'NEW-BITE-SECRET' where patient_id = $1`, [patient])
    const last = (await db.query<{ user_id: string; detail: unknown }>(
      `select user_id, detail from public.audit_log where object = $1 and action = 'edit' order by id desc limit 1`, [`patient:${patient}`])).rows[0]
    expect(last).toEqual({ user_id: doctor, detail: { changes: { lougad: 'changed' } } })
    expect(await errorAs(db, { id: A.ownerId }, `delete from public.patient_health where patient_id = $1`, [patient])).toMatch(/permission denied/)
    const gone = (await db.query<{ id: string }>(`insert into public.patients (clinic_id, nimi, ravikaart) values ($1, 'Gone', 'GONE-CHART') returning id`, [A.clinicId])).rows[0].id
    expect((await db.query(`select 1 from public.patient_health where patient_id = $1`, [gone])).rows).toHaveLength(1)
    await rowsAs(db, { id: doctor }, `delete from public.patients where id = $1`, [gone])
    expect((await db.query(`select 1 from public.patient_health where patient_id = $1`, [gone])).rows).toEqual([])
  })

  it('is in the realtime publication', async () => {
    expect((await db.query(`select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'patient_health'`)).rows).toHaveLength(1)
  })
})

describe('an old build (2.4.0: select * and the whole form saved back)', () => {
  let db: PGlite
  let A: Tenant
  let doctor: string, reader: string
  const read = async (id: string) => (await db.query<Record<string, string | null>>(
    `select ${FIELDS.join(', ')} from public.patient_health where patient_id = $1`, [id])).rows[0] ?? null
  const asOldBuild = (patch: Record<string, string | null>) => {
    // The form as 2.4.0 sends it: every field it read (the moved text), with the patch over it.
    const form: Record<string, string | null> = { nimi: 'Old Build', telefon: '+371 1', ...Object.fromEntries(FIELDS.map(f => [f, MOVED])), ...patch }
    const cols = Object.keys(form)
    return { set: cols.map((c, i) => `${c} = $${i + 2}`).join(', '), values: cols.map(c => form[c]) }
  }

  beforeAll(async () => {
    db = await freshDb()
    A = await createTenant(db, 'Riga')
    doctor = await member(db, A, 'Dr Kask', 'doctor', ['patients.read', 'patients.write', 'patients.health'])
    reader = await member(db, A, 'Tech Reader', 'technician', ['patients.read', 'patients.write'])
  }, 120_000)

  it('saving the other fields with the moved text sent back works and changes no note', async () => {
    const id = (await rowsAs<{ id: string }>(db, { id: reader },
      `insert into public.patients (clinic_id, nimi, ravikaart, allergiad, eelistused, varvi_eelistus, lougad, lougaliiges)
       values ($1, 'New', null, null, null, null, null, null) returning *`, [A.clinicId]))[0].id
    await db.query(`insert into public.patient_health (patient_id, org_id, allergiad) values ($1, $2, 'Latex')`, [id, A.clinicId])
    const { set, values } = asOldBuild({ telefon: '+371 2' })
    const back = await rowsAs<Record<string, string>>(db, { id: reader }, `update public.patients set ${set} where id = $1 returning *`, [id, ...values])
    expect(back[0].telefon).toBe('+371 2')
    expect(back[0].allergiad).toBe(MOVED)
    expect((await read(id))!.allergiad).toBe('Latex')
    // An emptied field (null) is no change either: the note stays.
    const cleared = asOldBuild({ allergiad: null })
    await rowsAs(db, { id: doctor }, `update public.patients set ${cleared.set} where id = $1`, [id, ...cleared.values])
    expect((await read(id))!.allergiad).toBe('Latex')
  })

  it('a doctor\'s note typed in an old build goes to patient_health when the note there is empty or the same', async () => {
    const id = (await rowsAs<{ id: string }>(db, { id: doctor },
      `insert into public.patients (clinic_id, nimi, allergiad) values ($1, 'Typed', 'Penicillin') returning id`, [A.clinicId]))[0].id
    expect((await read(id))!.allergiad).toBe('Penicillin')
    const { set, values } = asOldBuild({ lougad: `${MOVED} Class II` })
    await rowsAs(db, { id: doctor }, `update public.patients set ${set} where id = $1`, [id, ...values])
    expect(await read(id)).toMatchObject({ allergiad: 'Penicillin', lougad: 'Class II' })
    const same = asOldBuild({ allergiad: 'Penicillin' })
    expect(await errorAs(db, { id: doctor }, `update public.patients set ${same.set} where id = $1`, [id, ...same.values])).toBeNull()
    const p = (await db.query<Record<string, string>>(`select allergiad, lougad from public.patients where id = $1`, [id])).rows[0]
    expect(p).toEqual({ allergiad: MOVED, lougad: MOVED })
    const audit = (await db.query<{ detail: { changes: Record<string, string> } }>(
      `select detail from public.audit_log where object = $1 and action = 'edit'`, [`patient:${id}`])).rows
    expect(audit.some(a => a.detail.changes?.lougad === 'changed')).toBe(true)
  })

  it('a note that would overwrite one it cannot see, or a note without patients.health, is refused with "Update Wivo" (426)', async () => {
    const id = (await rowsAs<{ id: string }>(db, { id: doctor },
      `insert into public.patients (clinic_id, nimi, allergiad) values ($1, 'Kept', 'Latex') returning id`, [A.clinicId]))[0].id
    const over = asOldBuild({ allergiad: 'Penicillin', telefon: '+371 9' })
    expect(await errorAs(db, { id: doctor }, `update public.patients set ${over.set} where id = $1`, [id, ...over.values])).toMatch(/^Update Wivo/)
    expect((await read(id))!.allergiad).toBe('Latex')
    expect((await db.query<{ telefon: string | null }>(`select telefon from public.patients where id = $1`, [id])).rows[0].telefon).toBeNull()
    expect(await errorAs(db, { id: reader },
      `insert into public.patients (clinic_id, nimi, ravikaart) values ($1, 'No permission', 'Typed') returning id`, [A.clinicId])).toMatch(/^Update Wivo/)
    expect((await db.query(`select 1 from public.patients where nimi = 'No permission'`)).rows).toEqual([])
  })

  it('the refusal is SQLSTATE PT426 with the hint update_required (HTTP 426 in PostgREST, sql/104)', async () => {
    const id = (await db.query<{ id: string }>(`insert into public.patients (clinic_id, nimi) values ($1, 'Code') returning id`, [A.clinicId])).rows[0].id
    const caught = await errorCode(db, reader, `update public.patients set allergiad = 'X' where id = '${id}'`)
    expect(caught).toEqual({ code: 'PT426', hint: 'update_required' })
  })
})

/** The SQLSTATE and hint of a statement's error, as a signed-in user. */
async function errorCode(db: PGlite, who: string, sql: string): Promise<{ code: string; hint: string } | null> {
  try {
    await as(db, { id: who }, () => db.query(sql))
    return null
  } catch (e) {
    const err = e as { code?: string; hint?: string }
    return { code: err.code ?? '', hint: err.hint ?? '' }
  }
}
