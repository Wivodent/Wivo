/**
 * sql/168: a database that missed parts of 137, 155 and 156 is brought to the
 * schema the migrations define, without touching data.
 *
 * Dentiks, 2026-12-02, after 157-167: sql/checks/schema_check.sql reported
 * in_my_clinic() missing and step_rate_manage still 155's (156 never run),
 * step_pay_amount and convert_work_type_to_step with other bodies (155 pasted
 * as Windows-1252: only comments garbled), and the storage policy
 * job_files_select still there (137 held back, never run). The drift is made
 * here exactly so, then 168 runs on it, twice.
 */
import { describe, it, expect, beforeAll } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { PGlite } from '@electric-sql/pglite'
import { freshDb, createTenant, errorAs, rowsAs, migrationFiles, SQL_DIR, type Tenant } from './harness'

const read = (f: string) => readFileSync(join(SQL_DIR, f), 'utf8').replace(/\r\n/g, '\n')
const M168 = read('168_dentiks_schema_align.sql')
const M155 = read('155_step_pay.sql')
const SCHEMA_CHECK = read('checks/schema_check.sql')
const CHECK_168 = read('maintenance/check-dentiks-schema-align.sql')

/** A function's whole `create or replace ... $$;` statement in a migration. */
const fn = (sql: string, name: string): string =>
  sql.match(new RegExp(`create or replace function public\\.${name}\\(.*?\\n\\$\\$;\\n`, 's'))![0]
/** The code alone: no comment lines, no blank lines. */
const code = (s: string) => s.split('\n').map(l => l.trim()).filter(l => l && !l.startsWith('--')).join('\n')
/** UTF-8 bytes read as Windows-1252: what a wrong paste makes of the text. */
const garbled = (s: string) => new TextDecoder('windows-1252').decode(Buffer.from(s, 'utf8'))

type Diff = { kind: string; key: string; status: string }
const differences = async (d: PGlite) =>
  (await d.query<Diff>(SCHEMA_CHECK)).rows.map(r => `${r.status} ${r.kind} ${r.key}`)
const check168 = async (d: PGlite) =>
  (await d.query<{ check: string; ok: boolean }>(CHECK_168)).rows

/** The drift Dentiks's schema_check showed. */
async function dentiksDrift(d: PGlite): Promise<void> {
  await d.exec(`
    drop policy "step_rate_manage" on public.step_rate;
    create policy "step_rate_manage" on public.step_rate for all to authenticated
      using (org_id = public.my_clinic_id() and public.can_manage_payroll())
      with check (org_id = public.my_clinic_id() and public.can_manage_payroll()
                  and (profile_id is null or public.is_clinic_member(org_id, profile_id)));
    drop function public.in_my_clinic(uuid);
    create policy "job_files_select" on storage.objects
      for select to authenticated using (
        bucket_id = 'job-files'
        and exists (
          select 1 from public.file_download_grant g
           where g.storage_path = storage.objects.name and g.user_id = auth.uid() and g.expires_at > now())
      );`)
  await d.exec(garbled(fn(M155, 'step_pay_amount')))
  await d.exec(garbled(fn(M155, 'convert_work_type_to_step')))
}

const saveRate = (d: PGlite, t: Tenant) => errorAs(d, { id: t.ownerId },
  `insert into public.step_rate (org_id, stage_key, work_type, profile_id, unit, amount) values ($1, 'design', null, null, 'tooth', 8)`,
  [t.clinicId])

let db: PGlite
let A: Tenant

beforeAll(async () => {
  db = await freshDb()
  A = await createTenant(db, 'Clinic')
}, 120_000)

describe('sql/168 on a database built from every migration', () => {
  it('the schema check and the 168 check find nothing', async () => {
    expect(await differences(db)).toEqual([])
    expect((await check168(db)).filter(r => !r.ok)).toEqual([])
  }, 120_000)

  it('restates 155\'s two functions with the same code; only the comments are ASCII now', () => {
    for (const name of ['step_pay_amount', 'convert_work_type_to_step']) {
      expect(code(fn(M168, name))).toBe(code(fn(M155, name)))
      expect(fn(M168, name)).not.toBe(fn(M155, name))
    }
    expect(fn(M168, 'in_my_clinic')).toBe(fn(read('156_step_rate_write.sql'), 'in_my_clinic'))
  })

  it('the 168 check names any other garbled function too (an emoji in a message)', async () => {
    const d = await freshDb()
    await d.exec(garbled(fn(read('164_mark_done_once.sql'), 'mark_job_node_done_handover')))
    const row = (await d.query<{ check: string; ok: boolean; detail: string }>(CHECK_168)).rows
      .find(r => r.check.startsWith('no function body looks garbled'))!
    expect(row).toMatchObject({ ok: false, detail: 'mark_job_node_done_handover' })
    await d.close()
  }, 120_000)

  it('168, and every migration after it, is ASCII only (no paste can garble it)', () => {
    for (const f of migrationFiles().filter(f => f >= '168')) {
      const bad = [...read(f)].findIndex(c => c.charCodeAt(0) > 127)
      expect(bad, `${f}: a character outside ASCII at ${bad}`).toBe(-1)
    }
  })
})

describe('sql/168 on Dentiks\'s drift', () => {
  let d: PGlite
  beforeAll(async () => {
    d = await freshDb()
    await dentiksDrift(d)
  }, 120_000)

  it('the schema check reports what Dentiks reported, and the 168 check fails', async () => {
    expect((await differences(d)).sort()).toEqual([
      'differs function public.convert_work_type_to_step(p_type text, p_label text, p_templates uuid[], p_option_types text[], p_group_name text)',
      'differs function public.step_pay_amount(p_stage uuid, p_profile uuid)',
      'differs policy public.step_rate.step_rate_manage',
      'missing function public.in_my_clinic(p_profile uuid)',
      'missing grant public.in_my_clinic(p_profile uuid) to authenticated',
      'missing grant public.in_my_clinic(p_profile uuid) to service_role',
      'must be absent policy storage.objects.job_files_select',
    ])
    expect((await check168(d)).filter(r => !r.ok).map(r => r.check)).toHaveLength(7)
  }, 120_000)

  it('before 168 the owner cannot save a step rate there', async () => {
    const t = await createTenant(d, 'Dentiks')
    expect(await saveRate(d, t)).toMatch(/permission denied/i)
  }, 120_000)

  it('168 brings it to the schema, twice without complaint, and keeps the data', async () => {
    const t = await createTenant(d, 'Dentiks after')
    await d.query(`insert into public.step_rate (org_id, stage_key, work_type, profile_id, unit, amount) values ($1, 'model', null, null, 'job', 5)`, [t.clinicId])
    await d.exec(M168)
    await d.exec(`reset role; set search_path = "$user", public, extensions;`)
    await d.exec(M168)
    await d.exec(`reset role; set search_path = "$user", public, extensions;`)
    expect(await differences(d)).toEqual([])
    expect((await check168(d)).filter(r => !r.ok)).toEqual([])
    expect(await saveRate(d, t)).toBeNull()
    const rows = await rowsAs<{ stage_key: string }>(d, { id: t.ownerId },
      `select stage_key from public.step_rate where org_id = $1 order by stage_key`, [t.clinicId])
    expect(rows.map(r => r.stage_key)).toEqual(['design', 'model'])
  }, 120_000)
})
