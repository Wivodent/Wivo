/**
 * sql/maintenance/restore-169-outside-public.sql (docs/RELEASE-2.5-DENTIKS.md
 * part 2d, the restore from the dump): after `drop schema public cascade` and
 * the 169 dump, it puts back what lived outside public at 169 and went with
 * the cascade. Here: a database at 169, those objects removed, the file run
 * (twice: it is idempotent, so it is right whether or not the dump already
 * made them), and the result compared with 169's own.
 */
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { emptyDb, applyMigrations, migrationFiles, SQL_DIR } from './harness'

const FILE = readFileSync(join(SQL_DIR, 'maintenance', 'restore-169-outside-public.sql'), 'utf8')

const OUTSIDE = `
  select 'trigger ' || pg_get_triggerdef(t.oid) as def from pg_trigger t
   where t.tgrelid = 'auth.users'::regclass and not t.tgisinternal
  union all
  select 'policy ' || p.polname || ' ' || p.polpermissive::text || ' ' || p.polcmd::text || ' ' || p.polroles::regrole[]::text || ' '
         || coalesce(pg_get_expr(p.polqual, p.polrelid), '') || ' ' || coalesce(pg_get_expr(p.polwithcheck, p.polrelid), '')
    from pg_policy p where p.polrelid = 'storage.objects'::regclass
  order by 1`

describe('restoring 169: what goes with drop schema public cascade, put back', () => {
  it('auth.users triggers and storage.objects policies are as at 169, run once or twice', async () => {
    const db = await emptyDb()
    await applyMigrations(db, migrationFiles().filter(f => Number(f.slice(0, 3)) <= 169))
    const at169 = (await db.query<{ def: string }>(OUTSIDE)).rows
    expect(at169.filter(r => r.def.startsWith('trigger')).length).toBe(2)
    expect(at169.filter(r => r.def.startsWith('policy')).length).toBe(4)

    await db.exec(`drop trigger on_auth_user_created on auth.users;
                   drop trigger on_auth_email_changed on auth.users;
                   drop policy bug_reports_insert on storage.objects;
                   drop policy job_files_insert on storage.objects;
                   drop policy order_files_insert on storage.objects;
                   drop policy mfa_required on storage.objects;`)
    await db.exec(FILE)
    expect((await db.query<{ def: string }>(OUTSIDE)).rows).toEqual(at169)
    await db.exec(FILE)
    expect((await db.query<{ def: string }>(OUTSIDE)).rows).toEqual(at169)
    await db.close()
  }, 300_000)

  it('is ASCII and names no 2.5 object', () => {
    expect(/^[\x00-\x7f]*$/.test(FILE)).toBe(true)
    expect(FILE).not.toMatch(/create policy "patient_files_insert"/)
  })
})
