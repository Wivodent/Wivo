/**
 * sql/162: Undo done, and every job's steps on the flow (Kevin, 2026-11-30).
 *
 * Undo done on a flow job (the status and the pay go back; only the last done
 * node of a path; who may), a paid line is left and flagged, Mark done moves
 * a job of today's rules on (over a skipped step), Undo done moves it back,
 * Edit flow on a job of today's rules keeps the steps it was past done and
 * pays nothing for them, and the read-only check.
 */
import { describe, it, expect, beforeAll } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { PGlite } from '@electric-sql/pglite'
import { freshDb, createTenant, createUser, rowsAs, errorAs, grant, SQL_DIR, type Tenant } from './harness'

let db: PGlite
let A: Tenant
let doctor: string
let admin: string
let janis: string
let marta: string
let mari: string
let jaan: string
let tpl: string

const STAGES = ['disain', 'freesimine', 'kihtimine', 'glasuur', 'valmis']
const CROWN = 'Crown, layered zirconia'
const VENEER = 'Veneer'
const ITEMS = [
  { id: 'a', too: VENEER, hambad: '12,11,21,22' },
  { id: 'b', too: CROWN, hambad: '13' },
]

interface Node { id: string; stage_key: string; done: boolean; done_by: string | null }

async function member(name: string, perms: string[], orgRole: string | null = null): Promise<string> {
  const id = await createUser(db, name)
  await db.query(`update public.profiles set clinic_id = $1, role = 'worker', org_role = $3 where id = $2`, [A.clinicId, id, orgRole])
  await grant(db, A, id, perms)
  return id
}

async function nodes(job: string): Promise<Node[]> {
  return (await db.query<Node>(
    `select id, stage_key, done_at is not null as done, done_by from public.job_stage where job_id = $1 order by position, id`, [job])).rows
}
const statusOf = async (job: string) =>
  (await db.query<{ status: string }>(`select status from public.jobs where id = $1`, [job])).rows[0].status
const done = (actor: string, node: string) => errorAs(db, { id: actor }, `select public.mark_job_node_done($1)`, [node])
const undo = (actor: string, node: string) => errorAs(db, { id: actor }, `select public.undo_job_node_done($1)`, [node])
const payLines = async (job: string) => (await db.query<{ id: string; stage_key: string; profile_id: string; round: number; voided: boolean; void_reason: string | null; undone: boolean }>(
  `select id, stage_key, profile_id, round, voided_at is not null as voided, void_reason, undone_at is not null as undone
     from public.job_step_pay where job_id = $1 order by created_at, id`, [job])).rows

beforeAll(async () => {
  db = await freshDb()
  A = await createTenant(db, 'Riga')
  await db.query(`insert into public.clinic_settings (clinic_id, pipeline_stages) values ($1, $2)
                  on conflict (clinic_id) do update set pipeline_stages = excluded.pipeline_stages`,
    [A.clinicId, JSON.stringify(STAGES.map(key => ({ key, label: key })))])
  doctor = await member('Dr Ozola', ['jobs.read', 'jobs.write'])
  admin = await member('Admin', ['jobs.read'], 'admin')
  janis = await member('Janis', ['stock.read'])
  marta = await member('Marta', ['stock.read'])
  mari = await member('Mari', ['stock.read'])
  jaan = await member('Jaan', ['stock.read'])
  tpl = (await db.query<{ id: string }>(`insert into public.workflow_template (org_id, name) values ($1, 'T') returning id`, [A.clinicId])).rows[0].id
  for (const [i, key] of STAGES.entries()) {
    const sid = (await db.query<{ id: string }>(
      `insert into public.workflow_template_stage (org_id, template_id, stage_key, position) values ($1, $2, $3, $4) returning id`,
      [A.clinicId, tpl, key, i])).rows[0].id
    const who = { disain: mari, freesimine: janis, kihtimine: marta }[key as 'disain']
    if (who) await db.query(`insert into public.workflow_template_stage_person (template_stage_id, profile_id, org_id) values ($1, $2, $3)`, [sid, who, A.clinicId])
  }
  for (const [stage, amount] of [['disain', 8], ['freesimine', 5], ['kihtimine', 20], ['glasuur', 6]] as const) {
    await db.query(`insert into public.step_rate (org_id, stage_key, work_type, profile_id, unit, amount) values ($1, $2, null, null, 'tooth', $3)`,
      [A.clinicId, stage, amount])
  }
}, 120_000)

async function flowJob() {
  const flow = [
    { stage_key: 'disain', items: ['a'], people: [mari] },
    { stage_key: 'disain', items: ['b'], people: [jaan] },
    { stage_key: 'freesimine', items: ['b'], people: [janis] },
    { stage_key: 'kihtimine', items: ['a'], people: [marta] },
    { stage_key: 'valmis', items: ['a', 'b'] },
  ]
  return (await rowsAs<{ id: string }>(db, { id: doctor }, `select * from public.create_job($1::jsonb, '{}'::jsonb, $2::jsonb)`,
    [JSON.stringify({ patsient: 'P', template_id: tpl, work_items: ITEMS }), JSON.stringify(flow)]))[0].id
}

async function plainJob() {
  return (await rowsAs<{ id: string }>(db, { id: doctor }, `select * from public.create_job($1::jsonb, '{}'::jsonb)`,
    [JSON.stringify({ patsient: 'P', template_id: tpl, work_items: [{ id: 'a', too: CROWN, hambad: '13' }] })]))[0].id
}

describe('Undo done on a flow job', () => {
  it('the node is not done again, its pay line is removed, the status goes back, History says so; done again it pays again', async () => {
    const j = await flowJob()
    const [dA, dB, mill] = await nodes(j)
    expect(await done(jaan, dB.id)).toBeNull()
    expect(await done(janis, mill.id)).toBeNull()
    expect((await payLines(j)).map(l => [l.stage_key, l.profile_id, l.voided])).toEqual([['disain', jaan, false], ['freesimine', janis, false]])
    expect(await undo(janis, mill.id)).toBeNull()
    const after = await nodes(j)
    expect(after.find(n => n.id === mill.id)).toMatchObject({ done: false, done_by: null })
    const lines = await payLines(j)
    expect(lines[1]).toMatchObject({ stage_key: 'freesimine', voided: true, void_reason: 'Undo done' })
    expect(lines[0].voided).toBe(false)
    const audit = (await db.query<{ detail: Record<string, unknown> }>(
      `select detail from public.audit_log where object = $1 and action = 'stage_edit' order by at desc limit 1`, ['job:' + j])).rows[0]
    expect(audit.detail).toMatchObject({ stage: 'freesimine', change: 'undone', node: mill.id })
    // Milling is now again; done again, it pays a fresh line.
    expect((await db.query(`select public.job_node_is_now($1) as now`, [mill.id])).rows[0]).toEqual({ now: true })
    expect(await done(janis, mill.id)).toBeNull()
    expect((await payLines(j)).filter(l => l.stage_key === 'freesimine').map(l => [l.voided, l.round])).toEqual([[true, 1], [false, 1]])
    expect(dA.stage_key).toBe('disain')
  })

  it('only the last done node of a path: Undo the later step first', async () => {
    const j = await flowJob()
    const [dA, dB, mill] = await nodes(j)
    expect(await done(jaan, dB.id)).toBeNull()
    expect(await done(janis, mill.id)).toBeNull()
    expect(await undo(jaan, dB.id)).toMatch(/later step first/)
    // Mari's design is on another item: done and undone on its own.
    expect(await done(mari, dA.id)).toBeNull()
    expect(await undo(mari, dA.id)).toBeNull()
    expect(await undo(janis, mill.id)).toBeNull()
    expect(await undo(jaan, dB.id)).toBeNull()
    expect(await statusOf(j)).toBe('disain')
    expect(await undo(jaan, dB.id)).toMatch(/not done/)
  })

  it('who: its doer, its people, the owner, an admin; nobody else', async () => {
    const j = await flowJob()
    const [, dB] = await nodes(j)
    expect(await done(jaan, dB.id)).toBeNull()
    expect(await undo(marta, dB.id)).toMatch(/Only whoever did this step/)
    expect(await undo(doctor, dB.id)).toMatch(/Only whoever did this step/)
    expect(await undo(admin, dB.id)).toBeNull()
    expect(await done(A.ownerId, dB.id)).toBeNull()
    expect(await undo(A.ownerId, dB.id)).toBeNull()
  })

  it('a line already in a payout is left as paid and flagged; done again, it is not paid twice', async () => {
    const j = await flowJob()
    const [, dB] = await nodes(j)
    expect(await done(jaan, dB.id)).toBeNull()
    const line = (await payLines(j))[0]
    const payout = (await db.query<{ id: string }>(
      `insert into public.worker_payouts (clinic_id, profile_id, period_start, period_end) values ($1, $2, '2026-11-01', '2026-11-30') returning id`,
      [A.clinicId, jaan])).rows[0].id
    await db.query(`insert into public.worker_payout_lines (payout_id, job_id, kind, description, amount, line_key) values ($1, $2, 'hammas', 'Design', 8, $3)`,
      [payout, j, 'step:' + line.id])
    expect(await undo(jaan, dB.id)).toBeNull()
    expect((await payLines(j))[0]).toMatchObject({ voided: false, undone: true })
    const seen = await rowsAs<{ id: string; undone_at: string | null; frozen: boolean }>(db, { id: jaan }, `select id, undone_at, frozen from public.my_step_pay_lines()`)
    expect(seen.find(l => l.id === line.id)).toMatchObject({ frozen: true })
    expect(seen.find(l => l.id === line.id)!.undone_at).not.toBeNull()
    expect(await done(jaan, dB.id)).toBeNull()
    expect((await payLines(j)).length).toBe(1)
  })
})

describe('a job of today\'s rules on the flow', () => {
  it('Mark done moves it on, over a skipped step; Undo done moves it back; only the last done step', async () => {
    const j = await plainJob()
    expect(await errorAs(db, { id: doctor }, `select public.set_job_stage_skipped($1, 'freesimine', true)`, [j])).toBeNull()
    const [d, , k, g, v] = await nodes(j)
    expect(await done(mari, d.id)).toBeNull()
    expect(await statusOf(j)).toBe('kihtimine')
    expect((await nodes(j))[0]).toMatchObject({ done: true, done_by: mari })
    expect(await done(marta, k.id)).toBeNull()
    expect(await statusOf(j)).toBe('glasuur')
    expect(await undo(mari, d.id)).toMatch(/later step first/)
    expect(await undo(marta, k.id)).toBeNull()
    expect(await statusOf(j)).toBe('kihtimine')
    expect((await nodes(j))[2].done).toBe(false)
    expect((await payLines(j)).filter(l => l.stage_key === 'kihtimine').map(l => l.voided)).toEqual([true])
    // On to the end: the last step is marked and stays; Undo takes the mark off.
    expect(await done(marta, k.id)).toBeNull()
    expect(await done(A.ownerId, g.id)).toBeNull()
    expect(await done(A.ownerId, v.id)).toBeNull()
    expect(await statusOf(j)).toBe('valmis')
    expect(await undo(A.ownerId, v.id)).toBeNull()
    expect(await statusOf(j)).toBe('valmis')
    expect((await nodes(j))[4].done).toBe(false)
    // A step the job was moved past on the board (no mark) counts done: Undo takes the job back to it.
    expect(await undo(A.ownerId, g.id)).toBeNull()
    expect(await statusOf(j)).toBe('glasuur')
  })

  it('Edit flow keeps the steps it was past done, pays nothing for them, and the status where it was', async () => {
    const j = await plainJob()
    // Moved on the board from Design to Layering: Milling carries no done mark.
    expect(await errorAs(db, { id: A.ownerId }, `update public.jobs set status = 'kihtimine' where id = $1`, [j])).toBeNull()
    const before = await nodes(j)
    expect(before.map(n => n.done)).toEqual([true, false, false, false, false])
    expect(await errorAs(db, { id: doctor }, `select public.save_job_flow($1, $2::jsonb)`, [j, JSON.stringify(
      before.map(n => ({ id: n.id, stage_key: n.stage_key, items: ['a'], people: [] })),
    )])).toBeNull()
    expect((await nodes(j)).map(n => n.done)).toEqual([true, true, false, false, false])
    expect(await statusOf(j)).toBe('kihtimine')
    expect((await payLines(j)).filter(l => l.stage_key === 'freesimine')).toEqual([])
    expect((await db.query(`select public.job_is_flow($1) as f`, [j])).rows[0]).toEqual({ f: true })
  })
})

describe('the read-only check (sql/maintenance/check-undo-step-done.sql)', () => {
  it('runs and finds Undo done in place, with the lines it removed and flagged', async () => {
    const rows = (await db.query<Record<string, unknown>>(
      readFileSync(join(SQL_DIR, 'maintenance', 'check-undo-step-done.sql'), 'utf8'))).rows
    const riga = rows.find(r => r.clinic === 'Riga')!
    expect(riga).toMatchObject({ undo_function: true, lines_read_flag: true })
    expect(Number(riga.flag_columns)).toBe(2)
    expect(Number(riga.removed_by_undo)).toBeGreaterThan(0)
    expect(Number(riga.paid_then_undone)).toBe(1)
  })
})
