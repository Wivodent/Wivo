/**
 * sql/maintenance/test-copy-fix-159-161-paste.sql: the test copy's three
 * function bodies that 159 and 161 left garbled (pasted as Windows-1252).
 *
 * The test copy, 2026-12-02, after 157-167: sql/checks/schema_check.sql
 * reported on_job_created_stages, on_job_team_notify and post_job_message as
 * "differs", with body md5s fdac2b86..., 5b327978... and 4d397684.... Those are
 * exactly the migrations' bodies with their UTF-8 read as Windows-1252. The
 * drift is made here so, then the file runs on it, part by part, as Kevin
 * will run it.
 */
import { describe, it, expect, beforeAll } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { createHash } from 'node:crypto'
import type { PGlite } from '@electric-sql/pglite'
import { freshDb, emptyDb, applyMigrations, migrationFiles, createTenant, SQL_DIR } from './harness'

const read = (f: string) => readFileSync(join(SQL_DIR, f), 'utf8').replace(/\r\n/g, '\n')
const FIX = read('maintenance/test-copy-fix-159-161-paste.sql')
const M159 = read('159_case_flow.sql')
const M161 = read('161_step_files_and_mention_access.sql')
const SCHEMA_CHECK = read('checks/schema_check.sql')
const PART1 = FIX.slice(FIX.indexOf('-- PART 1 -'), FIX.indexOf('-- PART 2 -'))
const PART2 = FIX.slice(FIX.indexOf('-- PART 2 -'))

const fn = (sql: string, name: string): string =>
  sql.match(new RegExp(`create or replace function public\\.${name}\\(.*?\\n\\$\\$;\\n`, 's'))![0]
const garbled = (s: string) => new TextDecoder('windows-1252').decode(Buffer.from(s, 'utf8'))
const body = (stmt: string) => stmt.slice(stmt.indexOf('as $$') + 'as $$'.length, stmt.lastIndexOf('$$;'))
const md5 = (s: string) => createHash('md5').update(s).digest('hex')

/** What the test copy has: the three statements as a Windows-1252 paste made them. */
async function testCopyDrift(d: PGlite): Promise<void> {
  await d.exec(garbled(fn(M159, 'on_job_created_stages')))
  await d.exec(garbled(fn(M159, 'on_job_team_notify')))
  await d.exec(garbled(fn(M161, 'post_job_message')))
}
const differences = async (d: PGlite) =>
  (await d.query<{ kind: string; key: string; status: string }>(SCHEMA_CHECK)).rows.map(r => `${r.status} ${r.kind} ${r.key}`)
const checkRows = async (d: PGlite) => {
  const res = await d.exec(PART1)
  return res[res.length - 1].rows as { function: string; ok: boolean }[]
}
const GARBLED_CLIP = garbled('\u{1F4CE}')

describe('the test copy\'s md5s are 159\'s and 161\'s bodies, garbled', () => {
  it('each "actual" md5 of the test copy is the migration body read as Windows-1252', () => {
    expect(md5(garbled(body(fn(M159, 'on_job_created_stages'))))).toBe('fdac2b867d2e9105172eb663341acc49')
    expect(md5(garbled(body(fn(M159, 'on_job_team_notify'))))).toBe('5b3279783c002071067c75a5e0788c09')
    expect(md5(garbled(body(fn(M161, 'post_job_message'))))).toBe('4d397684e818dafc0d2486b8aa910861')
  })

  it('the file is ASCII only, and its statements are 159\'s and 161\'s with the two characters as placeholders', () => {
    expect([...FIX].findIndex(c => c.charCodeAt(0) > 127)).toBe(-1)
    const put = (s: string) => s.replaceAll('<<U+00A7>>', '§').replaceAll('<<U+1F4CE>>', '\u{1F4CE}')
    for (const [m, name] of [[M159, 'on_job_created_stages'], [M159, 'on_job_team_notify'], [M161, 'post_job_message']] as const)
      expect(put(FIX)).toContain(fn(m, name).trimEnd())
  })
})

describe('on the test copy\'s drift', () => {
  let d: PGlite
  beforeAll(async () => {
    d = await freshDb()
    await testCopyDrift(d)
  }, 120_000)

  it('the schema check reports what the test copy reported', async () => {
    expect((await differences(d)).sort()).toEqual([
      'differs function public.on_job_created_stages()',
      'differs function public.on_job_team_notify()',
      'differs function public.post_job_message(p_job uuid, p_body text, p_is_question boolean, p_file uuid, p_stage uuid, p_mentions uuid[])',
    ])
  }, 120_000)

  it('PART 1 brings all three back, twice without complaint; PART 2 mends the stored paperclip', async () => {
    const t = await createTenant(d, 'Test copy')
    const ch = (await d.query<{ id: string }>(
      `insert into public.channels (clinic_id, kind, created_by) values ($1, 'grupp', $2) returning id`, [t.clinicId, t.ownerId])).rows[0].id
    await d.query(`insert into public.messages (channel_id, author_id, body) values ($1, $2, $3), ($1, $2, 'words')`, [ch, t.ownerId, GARBLED_CLIP])

    expect((await checkRows(d)).every(r => r.ok)).toBe(true)
    expect((await checkRows(d)).every(r => r.ok)).toBe(true)
    // 159's on_job_created_stages is back; sql/212 (run after this fix) replaces it.
    expect(await differences(d)).toEqual(['differs function public.on_job_created_stages()'])

    const res = await d.exec(PART2)
    expect(res[0].rows).toEqual([{ garbled_messages: 1 }])
    expect(res[res.length - 1].rows).toEqual([{ garbled_messages_left: 0 }])
    const bodies = (await d.query<{ body: string }>(`select body from public.messages where channel_id = $1 order by body`, [ch])).rows
    expect(bodies.map(b => b.body).sort()).toEqual(['words', '\u{1F4CE}'].sort())
  }, 120_000)
})

describe('anywhere else', () => {
  it('on a database built from every migration before 212 (Dentiks) PART 1 changes nothing', async () => {
    const d = await emptyDb()
    await applyMigrations(d, migrationFiles().filter(f => f < '212'))
    const hashes = `select string_agg(md5(prosrc), ',' order by proname) as h from pg_proc
                     where proname in ('on_job_created_stages', 'on_job_team_notify', 'post_job_message')`
    const before = (await d.query<{ h: string }>(hashes)).rows[0].h
    expect((await checkRows(d)).every(r => r.ok)).toBe(true)
    expect((await d.query<{ h: string }>(hashes)).rows[0].h).toBe(before)
    await d.close()
  }, 120_000)

  it('after 212 (on_job_created_stages redefined) it stops and changes nothing', async () => {
    const d = await freshDb()
    expect(await differences(d)).toEqual([])
    await expect(d.exec(PART1)).rejects.toThrow(/on_job_created_stages\(\) is neither/)
    expect(await differences(d)).toEqual([])
    await d.close()
  }, 120_000)

  it('a body that is neither the garbled nor the right one stops it, and nothing is changed', async () => {
    const d = await freshDb()
    await d.exec(garbled(fn(M159, 'on_job_created_stages')))
    await d.exec(fn(read('123_workflow_moving.sql'), 'on_job_team_notify'))
    await expect(d.exec(PART1)).rejects.toThrow(/on_job_team_notify\(\) is neither/)
    const left = (await d.query<{ h: string }>(
      `select md5(prosrc) as h from pg_proc where oid = 'public.on_job_created_stages()'::regprocedure`)).rows[0].h
    expect(left).toBe('fdac2b867d2e9105172eb663341acc49')
    await d.close()
  }, 120_000)
})
