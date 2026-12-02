/**
 * sql/183: files of the patient, not of a job (docs/PLAN-PATIENT-CARD.md,
 * "What needs a migration" 5). The rows and the Storage objects under the
 * job files' rules (sql/072, 137): an upload only to a path the same person
 * registered; no read, replace or removal of an object through the API;
 * downloads only through request_patient_file_download (as file-link calls
 * it), with an audit entry; delete marks, never removes; the patient's
 * deletion keeps the rows. patients.read to list and download,
 * patients.write to add and delete; another clinic, a patient-role login,
 * anon and a password-only session nothing.
 */
import { describe, expect, it, beforeAll } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { PGlite } from '@electric-sql/pglite'
import { freshDb, createTenant, createUser, rowsAs, errorAs, grant, type Tenant, type Actor } from './harness'

const check = readFileSync(join(__dirname, '..', 'maintenance', 'check-patient-files.sql'), 'utf8')
const SHA = 'b'.repeat(64)

async function member(d: PGlite, t: Tenant, name: string, perms: string[]): Promise<string> {
  const id = await createUser(d, name)
  await d.query(`update public.profiles set clinic_id = $1, role = 'worker', org_role = 'technician' where id = $2`, [t.clinicId, id])
  if (perms.length) await grant(d, t, id, perms)
  return id
}

interface FileRow { id: string; storage_path: string; file_name: string; org_id: string; kind: string; teeth: number[] }

describe('patient_files (sql/183)', () => {
  let db: PGlite
  let A: Tenant
  let B: Tenant
  let writer: string, reader: string, nobody: string, patientLogin: string
  let patient: string

  const register = (who: Actor, kind = 'opg', teeth: number[] = [], takenOn: string | null = null, p = patient) =>
    rowsAs<FileRow>(db, who,
      `select * from public.register_patient_file($1, $2, $3, 2048, 'image/jpeg', 'JPG', $4::smallint[], $5::date)`,
      [p, kind, SHA, teeth, takenOn]).then(r => r[0])
  /** What Storage does on upload: the object row inserted as the user, under RLS. */
  const upload = (who: Actor, path: string) =>
    errorAs(db, who, `insert into storage.objects (bucket_id, name, owner, metadata) values ('job-files', $1, $2, '{"mimetype":"image/jpeg","size":2048}')`,
      [path, who === 'anon' ? null : who.id])
  const stored = async (who: Actor, kind = 'opg', teeth: number[] = []) => {
    const f = await register(who, kind, teeth)
    expect(await upload(who, f.storage_path)).toBeNull()
    expect(await errorAs(db, who, `select public.confirm_patient_file($1)`, [f.id])).toBeNull()
    return f
  }
  const listAs = (who: Actor) =>
    rowsAs<FileRow>(db, who, `select * from public.patient_files where patient_id = $1 order by uploaded_at, id`, [patient])
      .catch((e: Error) => e.message)

  beforeAll(async () => {
    db = await freshDb()
    A = await createTenant(db, 'Riga')
    B = await createTenant(db, 'Elsewhere')
    writer = await member(db, A, 'Front Desk', ['patients.read', 'patients.write'])
    reader = await member(db, A, 'Reader', ['patients.read'])
    nobody = await member(db, A, 'Jobs only', ['jobs.read', 'jobs.write'])
    patientLogin = await createUser(db, 'A patient')
    await db.query(`update public.profiles set clinic_id = $1, role = 'patient', org_role = null where id = $2`, [A.clinicId, patientLogin])
    patient = (await db.query<{ id: string }>(`insert into public.patients (clinic_id, nimi) values ($1, 'Mari Maasikas') returning id`, [A.clinicId])).rows[0].id
  }, 120_000)

  it('patients.write registers a file: the path, a name made by the database (never the original), the clinic, an audit entry', async () => {
    const f = await register({ id: writer }, 'xray', [21, 22], '2026-11-30')
    expect(f.storage_path).toBe(`patients/${A.clinicId}/${patient}/${f.id}`)
    expect(f.file_name).toBe(`xray_2026-11-30_${f.id.slice(0, 8)}.jpg`)
    expect(f).toMatchObject({ org_id: A.clinicId, kind: 'xray', teeth: [21, 22] })
    const audit = (await db.query<{ action: string; user_id: string; detail: Record<string, unknown> }>(
      `select action, user_id, detail from public.audit_log where object = $1 and action = 'upload'`, [`patient:${patient}`])).rows
    expect(audit).toEqual([{ action: 'upload', user_id: writer, detail: { patient_file: f.id, kind: 'xray', size: 2048 } }])
    expect(JSON.stringify(audit)).not.toContain(f.file_name)
  })

  it('the bytes go only to a path the same person registered and has not filled; confirm needs them', async () => {
    const f = await register({ id: writer })
    expect(await errorAs(db, { id: writer }, `select public.confirm_patient_file($1)`, [f.id])).toMatch(/not finished/)
    expect(await upload({ id: reader }, f.storage_path)).not.toBeNull()
    expect(await upload({ id: writer }, `patients/${A.clinicId}/${patient}/made-up`)).not.toBeNull()
    expect(await upload({ id: writer }, f.storage_path)).toBeNull()
    expect(await errorAs(db, { id: writer }, `select public.confirm_patient_file($1)`, [f.id])).toBeNull()
    // Filled: the slot is closed, nothing can be written there again.
    expect(await errorAs(db, { id: writer },
      `insert into storage.objects (bucket_id, name, owner) values ('job-files', $1 || '-again', $2)`, [f.storage_path, writer])).not.toBeNull()
    expect((await db.query(`select 1 from storage.objects where name = $1`, [f.storage_path])).rows).toHaveLength(1)
  })

  it('no one signed in reads, signs, replaces or removes a stored object through the API', async () => {
    const f = await stored({ id: writer }, 'photo')
    for (const who of [writer, reader, A.ownerId]) {
      expect(await rowsAs(db, { id: who }, `select 1 from storage.objects where name = $1`, [f.storage_path])).toEqual([])
      await rowsAs(db, { id: who }, `update storage.objects set metadata = '{}' where name = $1`, [f.storage_path])
      await rowsAs(db, { id: who }, `delete from storage.objects where name = $1`, [f.storage_path])
    }
    const kept = (await db.query<{ metadata: Record<string, unknown> }>(`select metadata from storage.objects where name = $1`, [f.storage_path])).rows
    expect(kept).toHaveLength(1)
    expect(kept[0].metadata).toMatchObject({ mimetype: 'image/jpeg' })
  })

  it('patients.read lists them; it cannot add or delete; without patients.read nothing', async () => {
    const rows = await listAs({ id: reader }) as FileRow[]
    expect(rows.length).toBeGreaterThanOrEqual(3)
    expect(await listAs({ id: nobody })).toEqual([])
    expect(await errorAs(db, { id: reader },
      `select public.register_patient_file($1, 'opg', $2, 1, null, 'png')`, [patient, SHA])).toMatch(/Not allowed/)
    expect(await errorAs(db, { id: reader }, `select public.delete_patient_file($1)`, [rows[0].id])).toMatch(/Not allowed/)
    expect(await errorAs(db, { id: nobody },
      `select public.register_patient_file($1, 'opg', $2, 1, null, 'png')`, [patient, SHA])).toMatch(/Not allowed/)
    // No direct writes at all, for anyone.
    for (const who of [writer, A.ownerId]) {
      expect(await errorAs(db, { id: who },
        `insert into public.patient_files (org_id, patient_id, kind, sha256, size, file_name, storage_path) values ($1, $2, 'opg', $3, 1, 'x', 'x')`,
        [A.clinicId, patient, SHA])).toMatch(/permission denied/)
      expect(await errorAs(db, { id: who }, `update public.patient_files set kind = 'other' where patient_id = $1`, [patient])).toMatch(/permission denied/)
      expect(await errorAs(db, { id: who }, `delete from public.patient_files where patient_id = $1`, [patient])).toMatch(/permission denied/)
    }
  })

  it('another clinic, a patient login, anon and a password-only session: nothing listed, added or downloaded', async () => {
    const f = await stored({ id: writer }, 'consent')
    expect(await listAs({ id: B.ownerId })).toEqual([])
    expect(await listAs({ id: patientLogin })).toEqual([])
    expect(await listAs('anon')).toMatch(/permission denied/)
    expect(await listAs({ id: writer, mfa: false })).toEqual([])
    for (const who of [{ id: B.ownerId }, { id: patientLogin }, { id: writer, mfa: false }] as Actor[]) {
      expect(await errorAs(db, who, `select public.register_patient_file($1, 'opg', $2, 1, null, 'png')`, [patient, SHA])).toMatch(/Not allowed/)
      expect(await errorAs(db, who, `select public.request_patient_file_download($1)`, [f.id])).toMatch(/not found/)
      expect(await errorAs(db, who, `select public.delete_patient_file($1)`, [f.id])).toMatch(/Not allowed/)
      expect(await rowsAs(db, who, `select public.patient_file_name($1) as n`, [f.id])).toEqual([{ n: null }])
    }
    for (const fn of ['register_patient_file($1, \'opg\', \'x\', 1, null, \'png\')', 'request_patient_file_download($1)', 'delete_patient_file($1)', 'patient_file_name($1)', 'confirm_patient_file($1)']) {
      expect(await errorAs(db, 'anon', `select public.${fn}`, [fn.startsWith('register') ? patient : f.id])).toMatch(/permission denied/)
    }
    // Another clinic's own patient: not with A's rights either.
    const theirs = (await db.query<{ id: string }>(`insert into public.patients (clinic_id, nimi) values ($1, 'Theirs') returning id`, [B.clinicId])).rows[0].id
    expect(await errorAs(db, { id: writer }, `select public.register_patient_file($1, 'opg', $2, 1, null, 'png')`, [theirs, SHA])).toMatch(/Not allowed/)
  })

  it('the download: only through request_patient_file_download, for patients.read, with an audit entry and a grant on record', async () => {
    const f = await stored({ id: writer }, 'opg')
    const [{ path }] = await rowsAs<{ path: string }>(db, { id: reader }, `select public.request_patient_file_download($1) as path`, [f.id])
    expect(path).toBe(f.storage_path)
    const audit = (await db.query<{ user_id: string; detail: Record<string, unknown> }>(
      `select user_id, detail from public.audit_log where object = $1 and action = 'download' order by id desc limit 1`, [`patient:${patient}`])).rows[0]
    expect(audit).toEqual({ user_id: reader, detail: { patient_file: f.id, kind: 'opg' } })
    expect((await db.query(`select 1 from public.file_download_grant where user_id = $1 and storage_path = $2`, [reader, f.storage_path])).rows).toHaveLength(1)
    const [{ n }] = await rowsAs<{ n: string }>(db, { id: reader }, `select public.patient_file_name($1) as n`, [f.id])
    expect(n).toBe(f.file_name)
    // Even with the grant, the object itself stays unreadable to the person (only file-link signs).
    expect(await rowsAs(db, { id: reader }, `select 1 from storage.objects where name = $1`, [f.storage_path])).toEqual([])
    // Not before the bytes are there.
    const open = await register({ id: writer })
    expect(await errorAs(db, { id: reader }, `select public.request_patient_file_download($1)`, [open.id])).toMatch(/not found/)
    // Without patients.read: no download, no audit entry.
    const before = (await db.query(`select count(*)::int as n from public.audit_log where action = 'download'`)).rows[0]
    expect(await errorAs(db, { id: nobody }, `select public.request_patient_file_download($1)`, [f.id])).toMatch(/not found/)
    expect((await db.query(`select count(*)::int as n from public.audit_log where action = 'download'`)).rows[0]).toEqual(before)
  })

  it('delete marks the file deleted (audited, kind only), keeps the row and the object, and it is downloaded no more', async () => {
    const f = await stored({ id: writer }, 'photo', [36])
    expect(await errorAs(db, { id: writer }, `select public.delete_patient_file($1)`, [f.id])).toBeNull()
    const row = (await db.query<{ deleted_at: string | null; deleted_by: string }>(`select deleted_at, deleted_by from public.patient_files where id = $1`, [f.id])).rows[0]
    expect(row.deleted_at).not.toBeNull()
    expect(row.deleted_by).toBe(writer)
    expect((await db.query(`select 1 from storage.objects where name = $1`, [f.storage_path])).rows).toHaveLength(1)
    expect(await errorAs(db, { id: writer }, `select public.request_patient_file_download($1)`, [f.id])).toMatch(/not found/)
    const audit = (await db.query<{ detail: Record<string, unknown> }>(
      `select detail from public.audit_log where object = $1 and action = 'file_deleted'`, [`patient:${patient}`])).rows
    expect(audit).toEqual([{ detail: { patient_file: f.id, kind: 'photo' } }])
    // A second delete changes nothing and writes nothing.
    await rowsAs(db, { id: writer }, `select public.delete_patient_file($1)`, [f.id])
    expect((await db.query(`select 1 from public.audit_log where object = $1 and action = 'file_deleted'`, [`patient:${patient}`])).rows).toHaveLength(1)
  })

  it('bad values are refused: a kind, a tooth, a date in the future', async () => {
    expect(await errorAs(db, { id: writer }, `select public.register_patient_file($1, 'selfie', $2, 1, null, 'png')`, [patient, SHA])).toMatch(/check constraint/)
    expect(await errorAs(db, { id: writer }, `select public.register_patient_file($1, 'opg', $2, 1, null, 'png', array[19]::smallint[])`, [patient, SHA])).toMatch(/check constraint/)
    expect(await errorAs(db, { id: writer }, `select public.register_patient_file($1, 'opg', $2, 1, null, 'png', '{}'::smallint[], current_date + 5)`, [patient, SHA])).toMatch(/future/)
    expect(await errorAs(db, { id: writer }, `select public.register_patient_file($1, 'opg', 'not-a-hash', 1, null, 'png')`, [patient])).toMatch(/check constraint/)
  })

  it('retention as the job files: deleting the patient keeps the rows and objects, shown to nobody', async () => {
    const gone = (await db.query<{ id: string }>(`insert into public.patients (clinic_id, nimi) values ($1, 'Gone') returning id`, [A.clinicId])).rows[0].id
    const f = await rowsAs<FileRow>(db, { id: writer },
      `select * from public.register_patient_file($1, 'opg', $2, 10, null, 'png')`, [gone, SHA]).then(r => r[0])
    await upload({ id: writer }, f.storage_path)
    await rowsAs(db, { id: writer }, `select public.confirm_patient_file($1)`, [f.id])
    await rowsAs(db, { id: writer }, `delete from public.patients where id = $1`, [gone])
    const kept = (await db.query<{ patient_id: string | null; org_id: string }>(`select patient_id, org_id from public.patient_files where id = $1`, [f.id])).rows
    expect(kept).toEqual([{ patient_id: null, org_id: A.clinicId }])
    expect((await db.query(`select 1 from storage.objects where name = $1`, [f.storage_path])).rows).toHaveLength(1)
    expect(await rowsAs(db, { id: A.ownerId }, `select 1 from public.patient_files where id = $1`, [f.id])).toEqual([])
    expect(await errorAs(db, { id: A.ownerId }, `select public.request_patient_file_download($1)`, [f.id])).toMatch(/not found/)
  })

  it('an old build (2.4.0): its job files and the storage policies it uses are unchanged', async () => {
    const policies = (await db.query<{ policyname: string; cmd: string }>(
      `select policyname, cmd from pg_policies where schemaname = 'storage' and tablename = 'objects' order by policyname`)).rows
    expect(policies.filter(p => p.policyname !== 'mfa_required')).toEqual([
      { policyname: 'bug_reports_insert', cmd: 'INSERT' },
      { policyname: 'job_files_insert', cmd: 'INSERT' },
      { policyname: 'order_files_insert', cmd: 'INSERT' },
      { policyname: 'patient_files_insert', cmd: 'INSERT' },
    ])
  })

  it('is in the realtime publication; the read-only check passes and names no patient or file', async () => {
    expect((await db.query(`select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'patient_files'`)).rows).toHaveLength(1)
    const rows = (await db.query<{ check: string; ok: boolean }>(check)).rows
    expect(rows.filter(r => !r.ok)).toEqual([])
    expect(rows.map(r => r.check).join('\n')).toMatch(/patient files: \d+ stored, \d+ unfinished uploads, 1 deleted \(kept\), 1 of deleted patients \(kept\)/)
    expect(JSON.stringify(rows)).not.toContain('Mari')
    expect(JSON.stringify(rows)).not.toContain('.jpg')
  })
})
