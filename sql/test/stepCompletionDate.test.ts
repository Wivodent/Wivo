/**
 * sql/207: a job that becomes done through "Mark done" on its last step gets
 * its completion date, and Undo done clears it (Dentiks 2.4.2, DEN-26-0012:
 * "Completion date: missing - pay went by the due date").
 *
 * A flow job (sql/159) and a job of today's rules (sql/162); a date already
 * there is kept; a direct update (the board, the edit form) is as before; the
 * read-only check and the read-only list.
 */
import { describe, it, expect, beforeAll } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { PGlite } from '@electric-sql/pglite'
import { freshDb, createTenant, createUser, rowsAs, errorAs, grant, SQL_DIR, type Tenant } from './harness'

let db: PGlite
let A: Tenant
let doctor: string
let mari: string
let janis: string
let tpl: string

const STAGES = ['disain', 'freesimine', 'valmis']
const ITEMS = [{ id: 'a', too: 'Crown', hambad: '13' }, { id: 'b', too: 'Veneer', hambad: '11' }]

async function member(name: string, perms: string[]): Promise<string> {
  const id = await createUser(db, name)
  await db.query(`update public.profiles set clinic_id = $1, role = 'worker' where id = $2`, [A.clinicId, id])
  await grant(db, A, id, perms)
  return id
}

const nodes = async (job: string) => (await db.query<{ id: string; stage_key: string }>(
  `select id, stage_key from public.job_stage where job_id = $1 order by position, id`, [job])).rows
const jobRow = async (job: string) => (await db.query<{ status: string; completed: string | null }>(
  `select status, valmis_kuupaev::text as completed from public.jobs where id = $1`, [job])).rows[0]
const today = async () => (await db.query<{ d: string }>(`select current_date::text as d`)).rows[0].d
const done = (actor: string, node: string) => errorAs(db, { id: actor }, `select public.mark_job_node_done($1)`, [node])
const undo = (actor: string, node: string) => errorAs(db, { id: actor }, `select public.undo_job_node_done($1)`, [node])

beforeAll(async () => {
  db = await freshDb()
  A = await createTenant(db, 'Riga')
  await db.query(`insert into public.clinic_settings (clinic_id, pipeline_stages) values ($1, $2)
                  on conflict (clinic_id) do update set pipeline_stages = excluded.pipeline_stages`,
    [A.clinicId, JSON.stringify(STAGES.map(key => ({ key, label: key })))])
  doctor = await member('Dr Ozola', ['jobs.read', 'jobs.write'])
  mari = await member('Mari', ['stock.read'])
  janis = await member('Janis', ['stock.read'])
  tpl = (await db.query<{ id: string }>(`insert into public.workflow_template (org_id, name) values ($1, 'T') returning id`, [A.clinicId])).rows[0].id
  for (const [i, key] of STAGES.entries()) {
    const sid = (await db.query<{ id: string }>(
      `insert into public.workflow_template_stage (org_id, template_id, stage_key, position) values ($1, $2, $3, $4) returning id`,
      [A.clinicId, tpl, key, i])).rows[0].id
    const who = { disain: mari, freesimine: janis }[key as 'disain']
    if (who) await db.query(`insert into public.workflow_template_stage_person (template_stage_id, profile_id, org_id) values ($1, $2, $3)`, [sid, who, A.clinicId])
  }
}, 120_000)

async function flowJob(extra: Record<string, unknown> = {}) {
  const flow = [
    { stage_key: 'disain', items: ['a', 'b'], people: [mari] },
    { stage_key: 'freesimine', items: ['a', 'b'], people: [janis] },
    { stage_key: 'valmis', items: ['a', 'b'] },
  ]
  return (await rowsAs<{ id: string }>(db, { id: doctor }, `select * from public.create_job($1::jsonb, '{}'::jsonb, $2::jsonb)`,
    [JSON.stringify({ patsient: 'P', template_id: tpl, work_items: ITEMS, ...extra }), JSON.stringify(flow)]))[0].id
}

async function plainJob() {
  return (await rowsAs<{ id: string }>(db, { id: doctor }, `select * from public.create_job($1::jsonb, '{}'::jsonb)`,
    [JSON.stringify({ patsient: 'P', template_id: tpl, work_items: [ITEMS[0]] })]))[0].id
}

describe('a flow job done through its steps (sql/159)', () => {
  it('Mark done on the last step brings it to done with today\'s completion date; Undo done clears it', async () => {
    const j = await flowJob()
    const [design, mill, fin] = await nodes(j)
    expect(await done(mari, design.id)).toBeNull()
    expect(await jobRow(j)).toEqual({ status: 'freesimine', completed: null })
    expect(await done(janis, mill.id)).toBeNull()
    expect(await jobRow(j)).toEqual({ status: 'valmis', completed: await today() })
    // Done marked on the Done step itself: still done, the date unchanged.
    expect(await done(A.ownerId, fin.id)).toBeNull()
    expect(await jobRow(j)).toEqual({ status: 'valmis', completed: await today() })
    expect(await undo(A.ownerId, fin.id)).toBeNull()
    expect(await undo(janis, mill.id)).toBeNull()
    expect(await jobRow(j)).toEqual({ status: 'freesimine', completed: null })
    // Done again: dated again.
    expect(await done(janis, mill.id)).toBeNull()
    expect((await jobRow(j)).completed).toBe(await today())
  })

  it('a completion date already there when it reaches done is kept', async () => {
    const j = await flowJob()
    await db.query(`update public.jobs set valmis_kuupaev = '2026-12-01' where id = $1`, [j])
    const [design, mill] = await nodes(j)
    expect(await done(mari, design.id)).toBeNull()
    expect(await done(janis, mill.id)).toBeNull()
    expect(await jobRow(j)).toEqual({ status: 'valmis', completed: '2026-12-01' })
  })
})

describe('a job of today\'s rules done through its steps (sql/162)', () => {
  it('Mark done moves it into done with today\'s date; Undo done moves it back and clears it', async () => {
    const j = await plainJob()
    const [design, mill] = await nodes(j)
    expect(await done(mari, design.id)).toBeNull()
    expect(await done(janis, mill.id)).toBeNull()
    expect(await jobRow(j)).toEqual({ status: 'valmis', completed: await today() })
    expect(await undo(janis, mill.id)).toBeNull()
    expect(await jobRow(j)).toEqual({ status: 'freesimine', completed: null })
  })
})

describe('a direct update (the board, the edit form): as before', () => {
  it('the trigger leaves it alone: the app stamps the date itself, and a done job moved out keeps it', async () => {
    const j = await plainJob()
    await db.query(`update public.jobs set status = 'valmis' where id = $1`, [j])
    expect(await jobRow(j)).toEqual({ status: 'valmis', completed: null })
    await db.query(`update public.jobs set valmis_kuupaev = '2026-12-02' where id = $1`, [j])
    await db.query(`update public.jobs set status = 'disain' where id = $1`, [j])
    expect(await jobRow(j)).toEqual({ status: 'disain', completed: '2026-12-02' })
  })
})

describe('the read-only check and list', () => {
  it('check-step-completion-date.sql: every check ok', async () => {
    const rows = (await db.query<{ check: string; ok: boolean }>(
      readFileSync(join(SQL_DIR, 'maintenance', 'check-step-completion-date.sql'), 'utf8'))).rows
    expect(rows.length).toBe(5)
    for (const r of rows) expect(r.ok, r.check).toBe(true)
  })

  it('list-done-without-completion-date.sql: lists a done job with no date, not one with a date, not an open one', async () => {
    const missing = await plainJob()
    await db.query(`update public.jobs set status = 'valmis', valmis_kuupaev = null where id = $1`, [missing])
    const dated = await flowJob()
    const [d, m] = await nodes(dated)
    expect(await done(mari, d.id)).toBeNull()
    expect(await done(janis, m.id)).toBeNull()
    const open = await plainJob()
    const codes = async (id: string) => (await db.query<{ job_code: string }>(`select job_code from public.jobs where id = $1`, [id])).rows[0].job_code
    const listed = (await db.query<{ job: string; stage: string }>(
      readFileSync(join(SQL_DIR, 'maintenance', 'list-done-without-completion-date.sql'), 'utf8'))).rows.map(r => r.job)
    expect(listed).toContain(await codes(missing))
    expect(listed).not.toContain(await codes(dated))
    expect(listed).not.toContain(await codes(open))
  })
})
