/**
 * sql/159: the case flow (docs/WORK-STEPS-PLAN.md §13). A node is a job_stage
 * row covering some of the job's items; a job may hold a step more than once,
 * several nodes may be now at once, and jobs.status follows the earliest
 * unfinished node.
 *
 * create_job with a flow, two nodes of one step, only a now node is marked
 * done, parallel branches, the status through a whole run, who may mark a
 * node done, "your turn" for the nodes that became now (and no second one
 * from the status sync), Edit flow (save_job_flow), the step-name functions
 * on a flow job, a job of today's rules unchanged, pay per node, and another
 * clinic.
 */
import { describe, it, expect, beforeAll } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { PGlite } from '@electric-sql/pglite'
import { freshDb, createTenant, createUser, rowsAs, errorAs, grant, as, SQL_DIR, type Tenant, type Actor } from './harness'

let db: PGlite
let A: Tenant
let B: Tenant
let doctor: string
let anna: string
let janis: string
let marta: string
let mari: string
let jaan: string
let tpl: string

const STAGES = ['disain', 'freesimine', 'kihtimine', 'glasuur', 'valmis']
const CROWN = 'Crown, layered zirconia'
const VENEER = 'Veneer'

interface FlowNode { id?: string; stage_key: string; items: string[] | null; people?: string[]; skipped?: boolean }
interface Node { id: string; stage_key: string; position: number; items: string[] | null; people: string[]; skipped: boolean; done: boolean; done_by: string | null; step_pay: boolean }

async function member(name: string, perms: string[]): Promise<string> {
  const id = await createUser(db, name)
  await db.query(`update public.profiles set clinic_id = $1, role = 'worker' where id = $2`, [A.clinicId, id])
  await grant(db, A, id, perms)
  return id
}

async function makeTemplate(name: string, stages: { key: string; people?: string[] }[]): Promise<string> {
  const id = (await db.query<{ id: string }>(
    `insert into public.workflow_template (org_id, name) values ($1, $2) returning id`, [A.clinicId, name])).rows[0].id
  for (const [i, s] of stages.entries()) {
    const sid = (await db.query<{ id: string }>(
      `insert into public.workflow_template_stage (org_id, template_id, stage_key, position) values ($1, $2, $3, $4) returning id`,
      [A.clinicId, id, s.key, i])).rows[0].id
    for (const p of s.people ?? []) {
      await db.query(`insert into public.workflow_template_stage_person (template_stage_id, profile_id, org_id) values ($1, $2, $3)`,
        [sid, p, A.clinicId])
    }
  }
  return id
}

async function rate(stage: string, amount: number, opts: { workType?: string | null; unit?: string } = {}) {
  await db.query(
    `insert into public.step_rate (org_id, stage_key, work_type, profile_id, unit, amount) values ($1, $2, $3, null, $4, $5)`,
    [A.clinicId, stage, opts.workType ?? null, opts.unit ?? 'tooth', amount])
}

const ITEMS = [
  { id: 'a', too: VENEER, hambad: '12,11,21,22' },
  { id: 'b', too: CROWN, hambad: '13' },
]

async function createFlowJob(flow: FlowNode[], job: Record<string, unknown> = {}, actor: Actor = { id: doctor }) {
  return (await rowsAs<{ id: string; status: string }>(db, actor,
    `select * from public.create_job($1::jsonb, '{}'::jsonb, $2::jsonb)`,
    [JSON.stringify({ patsient: 'P', template_id: tpl, work_items: ITEMS, ...job }), JSON.stringify(flow)]))[0]
}

async function createPlainJob(job: Record<string, unknown> = {}) {
  return (await rowsAs<{ id: string; status: string }>(db, { id: doctor },
    `select * from public.create_job($1::jsonb, '{}'::jsonb)`,
    [JSON.stringify({ patsient: 'P', template_id: tpl, ...job })]))[0]
}

async function nodes(job: string): Promise<Node[]> {
  return (await db.query<Node>(
    `select s.id, s.stage_key, s.position, s.work_item_ids as items, s.skipped_at is not null as skipped,
            s.done_at is not null as done, s.done_by, s.step_pay,
            coalesce(array_agg(p.profile_id::text order by p.profile_id) filter (where p.profile_id is not null), '{}') as people
       from public.job_stage s left join public.job_stage_person p on p.job_stage_id = s.id
      where s.job_id = $1 group by s.id order by s.position`, [job])).rows
}

const statusOf = async (job: string) =>
  (await db.query<{ status: string }>(`select status from public.jobs where id = $1`, [job])).rows[0].status
const nowOf = async (job: string) =>
  (await db.query<{ ids: string[] }>(`select public.job_now_nodes($1) as ids`, [job])).rows[0].ids
const done = (actor: string, node: string) => errorAs(db, { id: actor }, `select public.mark_job_node_done($1)`, [node])
const notes = async (user: string, job: string, kind: string) => (await db.query<{ detail: Record<string, unknown> }>(
  `select detail from public.notification where user_id = $1 and job_id = $2 and kind = $3 order by created_at`, [user, job, kind])).rows

/** The error's code and message, or null. */
async function failure(actor: Actor, sql: string, params: unknown[] = []): Promise<{ code: string; message: string } | null> {
  try {
    await as(db, actor, () => db.query(sql, params))
    return null
  } catch (e) {
    return { code: (e as { code: string }).code, message: (e as Error).message }
  }
}

async function lines(job: string) {
  return (await db.query<{ stage_key: string; profile_id: string; amount: string; qty: string; rate: string; unit: string }>(
    `select stage_key, profile_id, amount, qty, rate, unit from public.job_step_pay
      where job_id = $1 and voided_at is null order by stage_key, profile_id`, [job])).rows
    .map(r => ({ stage_key: r.stage_key, profile_id: r.profile_id, amount: Number(r.amount), qty: Number(r.qty), rate: Number(r.rate), unit: r.unit }))
}

/** The two-item case: Design ×2 (veneers by Mari, crown by Jaan), Milling the crown, Layering the veneers, Glazing both. */
const CASE = (): FlowNode[] => [
  { stage_key: 'disain', items: ['a'], people: [mari] },
  { stage_key: 'disain', items: ['b'], people: [jaan] },
  { stage_key: 'freesimine', items: ['b'], people: [janis] },
  { stage_key: 'kihtimine', items: ['a'], people: [marta] },
  { stage_key: 'glasuur', items: ['a', 'b'], people: [marta] },
  { stage_key: 'valmis', items: ['a', 'b'] },
]

beforeAll(async () => {
  db = await freshDb()
  A = await createTenant(db, 'Riga')
  B = await createTenant(db, 'Elsewhere')
  await db.query(`insert into public.clinic_settings (clinic_id, pipeline_stages) values ($1, $2)
                  on conflict (clinic_id) do update set pipeline_stages = excluded.pipeline_stages`,
    [A.clinicId, JSON.stringify(STAGES.map(key => ({ key, label: key })))])
  doctor = await member('Dr Ozola', ['jobs.read', 'jobs.write'])
  anna = await member('Anna', ['stock.read'])
  janis = await member('Janis', ['stock.read'])
  marta = await member('Marta', ['stock.read'])
  mari = await member('Mari', ['stock.read'])
  jaan = await member('Jaan', ['stock.read'])
  tpl = await makeTemplate('Crown, layered', [
    { key: 'disain', people: [anna] },
    { key: 'freesimine', people: [janis] },
    { key: 'kihtimine', people: [marta] },
    { key: 'glasuur', people: [marta] },
    { key: 'valmis' },
  ])
  await rate('disain', 8)
  await rate('freesimine', 5)
  await rate('kihtimine', 25, { workType: CROWN })
  await rate('kihtimine', 20, { workType: VENEER })
  await rate('glasuur', 6)
}, 120_000)

describe('create_job with a flow', () => {
  it('writes exactly the nodes: steps, items, people, skipped; status is the first node not skipped', async () => {
    const flow = CASE()
    flow.unshift({ stage_key: 'freesimine', items: ['a'], people: [janis], skipped: true })
    const j = await createFlowJob(flow, { status: 'glasuur' })
    const ns = await nodes(j.id)
    expect(ns.map(n => [n.stage_key, n.position, n.items, n.people, n.skipped])).toEqual([
      ['freesimine', 0, ['a'], [janis], true],
      ['disain', 1, ['a'], [mari], false],
      ['disain', 2, ['b'], [jaan], false],
      ['freesimine', 3, ['b'], [janis], false],
      ['kihtimine', 4, ['a'], [marta], false],
      ['glasuur', 5, ['a', 'b'], [marta], false],
      ['valmis', 6, ['a', 'b'], [], false],
    ])
    expect(j.status).toBe('disain')
    expect(await statusOf(j.id)).toBe('disain')
  })

  it('tells each person once, in the bell, naming the step once', async () => {
    const j = await createFlowJob([
      { stage_key: 'disain', items: ['a'], people: [mari] },
      { stage_key: 'disain', items: ['b'], people: [mari] },
      { stage_key: 'glasuur', items: ['a', 'b'], people: [mari] },
    ])
    const n = await notes(mari, j.id, 'stage_assigned')
    expect(n.length).toBe(1)
    expect(n[0].detail).toMatchObject({ stage: 'disain', new: true, stages: ['disain', 'glasuur'] })
  })

  it('the two-argument form is unchanged: the template plan, no items', async () => {
    const j = await createPlainJob({ work_items: ITEMS })
    expect((await nodes(j.id)).map(n => [n.stage_key, n.items])).toEqual(STAGES.map(s => [s, null]))
    expect(j.status).toBe('disain')
  })

  it('refuses a bad flow', async () => {
    const bad = (flow: unknown, job: Record<string, unknown> = {}) => errorAs(db, { id: doctor },
      `select public.create_job($1::jsonb, '{}'::jsonb, $2::jsonb)`,
      [JSON.stringify({ patsient: 'P', template_id: tpl, work_items: ITEMS, ...job }), JSON.stringify(flow)])
    expect(await bad({})).toMatch(/list of steps/)
    expect(await bad([])).toMatch(/list of steps/)
    expect(await bad(['disain'])).toMatch(/is an object/)
    expect(await bad([{ stage_key: 'nope', items: ['a'] }])).toMatch(/Unknown stage/)
    expect(await bad([{ stage_key: 'disain', items: [] }])).toMatch(/at least one item/)
    expect(await bad([{ stage_key: 'disain' }])).toMatch(/at least one item/)
    expect(await bad([{ stage_key: 'disain', items: ['zzz'] }])).toMatch(/Unknown work item/)
    expect(await bad([{ stage_key: 'disain', items: ['a'], people: [B.workerId] }])).toMatch(/Only members/)
    expect(await bad([{ stage_key: 'disain', items: ['a'], skipped: true }])).toMatch(/not skipped/)
    expect(await bad([{ stage_key: 'disain', items: ['a'] }, { stage_key: 'disain', items: ['a', 'b'] }])).toMatch(/twice/)
  })
})

describe('a whole run: two Design nodes, parallel branches, the status', () => {
  let job: string
  let n: Node[]
  beforeAll(async () => {
    job = (await createFlowJob(CASE())).id
    n = await nodes(job)
  })

  it('both Design nodes are now; the rest wait', async () => {
    expect(await nowOf(job)).toEqual([n[0].id, n[1].id])
    expect(await statusOf(job)).toBe('disain')
  })

  it('a waiting node cannot be marked done, not even by the owner', async () => {
    expect(await done(janis, n[2].id)).toMatch(/waits for an earlier step/)
    expect(await done(A.ownerId, n[4].id)).toMatch(/waits for an earlier step/)
  })

  it('only the node\'s people (or the owner) mark it done', async () => {
    expect(await done(mari, n[1].id)).toMatch(/not yours/)
    expect(await done(janis, n[0].id)).toMatch(/not yours/)
  })

  it('Jaan\'s Design done: Milling the crown is now, Janis hears "your turn" once; status stays at Design', async () => {
    expect(await done(jaan, n[1].id)).toBeNull()
    expect(await nowOf(job)).toEqual([n[0].id, n[2].id])
    expect(await statusOf(job)).toBe('disain')
    expect((await notes(janis, job, 'stage_reached')).map(x => x.detail)).toEqual([
      { from: 'disain', to: 'freesimine', role: 'stage' },
    ])
  })

  it('Mari\'s Design done: Layering is now beside Milling; the status sync tells nobody again', async () => {
    expect(await done(mari, n[0].id)).toBeNull()
    expect(await nowOf(job)).toEqual([n[2].id, n[3].id])
    expect(await statusOf(job)).toBe('freesimine')
    expect((await notes(janis, job, 'stage_reached')).length).toBe(1)
    expect((await notes(marta, job, 'stage_reached')).map(x => x.detail)).toEqual([
      { from: 'disain', to: 'kihtimine', role: 'stage' },
    ])
    // The sync is not a hand-made move: no stage_move entry, no "edit".
    const moves = (await db.query(`select 1 from public.audit_log where object = $1 and action in ('stage_move', 'edit')`, ['job:' + job])).rows
    expect(moves).toEqual([])
  })

  it('Layering done first: Glazing still waits for Milling (the crown), the status stays', async () => {
    expect(await done(marta, n[3].id)).toBeNull()
    expect(await nowOf(job)).toEqual([n[2].id])
    expect(await statusOf(job)).toBe('freesimine')
    expect(await done(marta, n[4].id)).toMatch(/waits/)
  })

  it('Milling done: Glazing is now; then Glazing, then Ready (by the owner: nobody is on it)', async () => {
    expect(await done(janis, n[2].id)).toBeNull()
    expect(await statusOf(job)).toBe('glasuur')
    expect(await done(marta, n[4].id)).toBeNull()
    expect(await statusOf(job)).toBe('valmis')
    expect(await done(marta, n[5].id)).toMatch(/not yours/)
    expect(await done(A.ownerId, n[5].id)).toBeNull()
    expect(await nowOf(job)).toEqual([])
    expect(await statusOf(job)).toBe('valmis')
    expect((await nodes(job)).every(x => x.done)).toBe(true)
  })

  it('marking a done node again changes nothing', async () => {
    expect(await done(mari, n[0].id)).toBeNull()
    expect((await nodes(job))[0].done_by).toBe(mari)
  })

  it('each Design node paid its own person for its own items\' teeth', async () => {
    const ls = await lines(job)
    expect(ls.filter(l => l.stage_key === 'disain').map(l => [l.profile_id, l.amount, l.qty])).toEqual(
      [[mari, 32, 4], [jaan, 8, 1]].sort((x, y) => String(x[0]).localeCompare(String(y[0]))))
    expect(ls.find(l => l.stage_key === 'freesimine')).toMatchObject({ profile_id: janis, amount: 5, qty: 1 })
    expect(ls.find(l => l.stage_key === 'kihtimine')).toMatchObject({ profile_id: marta, amount: 80, qty: 4, rate: 20 })
    expect(ls.find(l => l.stage_key === 'glasuur')).toMatchObject({ profile_id: marta, amount: 30, qty: 5 })
  })
})

describe('the snapshot looks at the items a node covers', () => {
  it('Layering is step-paid for the crown and not for an item whose type has no rate', async () => {
    const j = await createFlowJob([
      { stage_key: 'kihtimine', items: ['a'], people: [marta] },
      { stage_key: 'kihtimine', items: ['b'], people: [marta] },
    ], { work_items: [{ id: 'a', too: 'Night guard', hambad: '' }, { id: 'b', too: CROWN, hambad: '13' }] })
    expect((await nodes(j.id)).map(x => x.step_pay)).toEqual([false, true])
  })
})

describe('a one-item job pays exactly the same with a flow as without', () => {
  it('same lines, same amounts (132 €)', async () => {
    const item = [{ id: 'a', too: CROWN, hambad: '13,12,11' }]
    const plain = await createPlainJob({ work_items: item })
    for (const s of STAGES.slice(1)) {
      expect(await errorAs(db, { id: A.ownerId }, `select public.move_job_stage($1, $2)`, [plain.id, s])).toBeNull()
    }
    const flowed = await createFlowJob([
      { stage_key: 'disain', items: ['a'], people: [anna] },
      { stage_key: 'freesimine', items: ['a'], people: [janis] },
      { stage_key: 'kihtimine', items: ['a'], people: [marta] },
      { stage_key: 'glasuur', items: ['a'], people: [marta] },
      { stage_key: 'valmis', items: ['a'] },
    ], { work_items: item })
    for (const x of await nodes(flowed.id)) expect(await done(A.ownerId, x.id)).toBeNull()
    const a = await lines(plain.id)
    const b = await lines(flowed.id)
    expect(b).toEqual(a)
    expect(Math.round(a.reduce((s, l) => s + l.amount, 0) * 100) / 100).toBe(132)
    expect((await nodes(flowed.id)).map(x => x.step_pay)).toEqual((await nodes(plain.id)).map(x => x.step_pay))
  })
})

describe('Edit flow (save_job_flow)', () => {
  let job: string
  let n: Node[]
  const FLOW = (): FlowNode[] => [
    { stage_key: 'disain', items: ['a'], people: [mari] },
    { stage_key: 'disain', items: ['b'], people: [jaan] },
    { stage_key: 'kihtimine', items: ['a'], people: [marta] },
    { stage_key: 'kihtimine', items: ['b'], people: [marta] },
    { stage_key: 'valmis', items: ['a', 'b'] },
  ]
  const save = (list: FlowNode[], actor: string = doctor) =>
    errorAs(db, { id: actor }, `select public.save_job_flow($1, $2::jsonb)`, [job, JSON.stringify(list)])
  const asListed = (x: Node): FlowNode => ({ id: x.id, stage_key: x.stage_key, items: x.items, people: x.people, skipped: x.skipped })

  beforeAll(async () => {
    job = (await createFlowJob(FLOW())).id
    expect(await done(mari, (await nodes(job))[0].id)).toBeNull()
    n = await nodes(job)
  })

  it('refuses dropping or changing a done node', async () => {
    expect(await save(n.slice(1).map(asListed))).toMatch(/done step cannot be taken out/)
    expect(await save([{ ...asListed(n[0]), items: ['b'] }, ...n.slice(2).map(asListed)])).toMatch(/done step cannot be changed/)
    expect(await save([{ ...asListed(n[0]), stage_key: 'glasuur' }, ...n.slice(1).map(asListed)])).toMatch(/done step cannot be changed/)
    expect(await save([{ ...asListed(n[0]), skipped: true }, ...n.slice(1).map(asListed)])).toMatch(/cannot be skipped/)
  })

  it('refuses foreign people, unknown items, and someone who may not edit the steps', async () => {
    expect(await save([...n.slice(0, 4).map(asListed), { stage_key: 'valmis', items: ['a', 'b'], people: [B.ownerId] }])).toMatch(/Only members/)
    expect(await save([...n.slice(0, 4).map(asListed), { stage_key: 'valmis', items: ['a', 'zzz'] }])).toMatch(/Unknown work item/)
    expect(await save(n.map(asListed), marta)).toMatch(/Not allowed/)
    expect(await save(n.map(asListed), B.ownerId)).toMatch(/Not allowed/)
  })

  it('merge, split, add, skip and a new doer in one save; the done node stays as it was', async () => {
    expect(await save([
      asListed(n[0]),                                                          // done: kept
      { ...asListed(n[1]), people: [janis] },                                  // new doer
      { id: n[2].id, stage_key: 'kihtimine', items: ['a', 'b'], people: [marta] }, // merged with n[3]
      { stage_key: 'glasuur', items: ['a'], people: [marta] },                 // added, split per item
      { stage_key: 'glasuur', items: ['b'], people: [anna], skipped: true },   // added, skipped
      asListed(n[4]),
    ])).toBeNull()
    const m = await nodes(job)
    expect(m.map(x => [x.stage_key, x.items, x.people, x.skipped, x.done])).toEqual([
      ['disain', ['a'], [mari], false, true],
      ['disain', ['b'], [janis], false, false],
      ['kihtimine', ['a', 'b'], [marta], false, false],
      ['glasuur', ['a'], [marta], false, false],
      ['glasuur', ['b'], [anna], true, false],
      ['valmis', ['a', 'b'], [], false, false],
    ])
    expect(m[0]).toMatchObject({ id: n[0].id, done_by: mari })
    expect(m[2].id).toBe(n[2].id)
    expect(m.some(x => x.id === n[3].id)).toBe(false)
    expect(await statusOf(job)).toBe('disain')
    // The new doer hears it; someone on a skipped node does not.
    expect((await notes(janis, job, 'stage_assigned')).length).toBe(1)
    expect((await notes(anna, job, 'stage_assigned')).length).toBe(0)
    const audit = (await db.query<{ detail: Record<string, unknown> }>(
      `select detail from public.audit_log where object = $1 and action = 'stage_edit' and detail->>'change' = 'flow'`, ['job:' + job])).rows
    expect(audit.length).toBe(1)
  })

  it('the step-name functions on a flow job: Done delegates, a move is refused, a repeated step is refused', async () => {
    // Janis is on the now Design node (crown): the old "Mark step done" marks it.
    expect(await errorAs(db, { id: janis }, `select public.mark_job_stage_done($1)`, [job])).toBeNull()
    const m = await nodes(job)
    expect(m[1]).toMatchObject({ done: true, done_by: janis })
    expect(await statusOf(job)).toBe('kihtimine')

    const moved = await failure({ id: A.ownerId }, `select public.move_job_stage($1, 'valmis')`, [job])
    expect(moved).toMatchObject({ code: '55000' })
    expect(moved?.message).toMatch(/marked done one by one/)
    const direct = await failure({ id: A.ownerId }, `update public.jobs set status = 'valmis' where id = $1`, [job])
    expect(direct).toMatchObject({ code: '55000' })
    expect(await statusOf(job)).toBe('kihtimine')
    expect((await rowsAs<{ ok: boolean }>(db, { id: A.ownerId }, `select public.can_move_stage($1, 'valmis') as ok`, [job]))[0].ok).toBe(false)

    expect(await errorAs(db, { id: doctor }, `select public.set_job_stage_people($1, 'glasuur', $2)`, [job, [janis]])).toMatch(/more than once/)
    expect(await errorAs(db, { id: doctor }, `select public.set_job_stage_skipped($1, 'disain', true)`, [job])).toMatch(/more than once/)
    expect(await errorAs(db, { id: doctor }, `select public.add_job_stage($1, 'freesimine', 'glasuur')`, [job])).toMatch(/more than once/)
    // A step it holds once still works by name: Layering's people.
    expect(await errorAs(db, { id: doctor }, `select public.set_job_stage_people($1, 'kihtimine', $2)`, [job, [marta, anna]])).toBeNull()
    expect((await nodes(job))[2].people).toEqual([marta, anna].sort())
  })

  it('a node that is now may be skipped; the next ones become now and hear it', async () => {
    const m = await nodes(job)
    expect(await errorAs(db, { id: doctor }, `select public.set_job_node_skipped($1, true)`, [m[2].id])).toBeNull()
    expect(await statusOf(job)).toBe('glasuur')
    expect(await nowOf(job)).toEqual([m[3].id])
    expect((await notes(marta, job, 'stage_reached')).map(x => x.detail)).toContainEqual({ to: 'glasuur', role: 'stage' })
    expect(await errorAs(db, { id: doctor }, `select public.set_job_node_skipped($1, true)`, [m[0].id])).toMatch(/done stage cannot be skipped/)
    // Its people, by row.
    expect(await errorAs(db, { id: doctor }, `select public.set_job_node_people($1, $2)`, [m[3].id, [jaan]])).toBeNull()
    expect((await nodes(job))[3].people).toEqual([jaan])
    expect(await errorAs(db, { id: doctor }, `select public.set_job_node_people($1, $2)`, [m[3].id, [B.workerId]])).toMatch(/Only members/)
  })

  it('"I started" on a node: only one that is now', async () => {
    const m = await nodes(job)
    expect(await errorAs(db, { id: A.ownerId }, `select public.start_job_node($1)`, [m[5].id])).toMatch(/can be started/)
    expect(await errorAs(db, { id: janis }, `select public.start_job_node($1)`, [m[3].id])).toMatch(/not yours/)
    expect(await errorAs(db, { id: jaan }, `select public.start_job_node($1)`, [m[3].id])).toBeNull()
    expect((await db.query<{ started_by: string }>(`select started_by from public.job_stage where id = $1`, [m[3].id])).rows[0].started_by).toBe(jaan)
    // The old "I started" acts on the now node of the job's step.
    expect(await errorAs(db, { id: jaan }, `select public.start_job_stage($1)`, [job])).toBeNull()
  })
})

describe('a job of today\'s rules', () => {
  it('moves, marks done, skips and edits by step name exactly as before', async () => {
    const j = await createPlainJob({ work_items: [{ id: 'a', too: CROWN, hambad: '13' }] })
    expect(await errorAs(db, { id: marta }, `select public.move_job_stage($1, 'freesimine')`, [j.id])).toMatch(/may not move/)
    expect(await errorAs(db, { id: anna }, `select public.mark_job_stage_done($1)`, [j.id])).toBeNull()
    expect(await errorAs(db, { id: anna }, `select public.move_job_stage($1, 'freesimine')`, [j.id])).toBeNull()
    expect(await statusOf(j.id)).toBe('freesimine')
    expect(await errorAs(db, { id: doctor }, `select public.set_job_stage_skipped($1, 'freesimine', true)`, [j.id])).toMatch(/is at cannot be skipped/)
    expect(await errorAs(db, { id: doctor }, `select public.set_job_stage_skipped($1, 'kihtimine', true)`, [j.id])).toBeNull()
    expect(await errorAs(db, { id: doctor }, `select public.set_job_stage_people($1, 'glasuur', $2)`, [j.id, [anna]])).toBeNull()
    expect(await errorAs(db, { id: doctor }, `select public.add_job_stage($1, 'kihtimine', 'disain')`, [j.id])).toMatch(/already has stage/)
    const ns = await nodes(j.id)
    expect(ns.map(x => [x.stage_key, x.done, x.skipped])).toEqual([
      ['disain', true, false], ['freesimine', false, false], ['kihtimine', false, true], ['glasuur', false, false], ['valmis', false, false],
    ])
    expect(ns[0].done_by).toBe(anna)
    expect(ns[3].people).toEqual([anna])
    expect((await db.query(`select public.job_is_flow($1) as f`, [j.id])).rows[0]).toEqual({ f: false })
    // By row, the node at the status is the one that can be marked done; another is not.
    expect(await done(janis, ns[3].id)).toMatch(/not at a step/)
    // sql/162: Mark done moves it on to the next step not skipped (Layering is skipped).
    expect(await done(janis, ns[1].id)).toBeNull()
    expect(await statusOf(j.id)).toBe('glasuur')
    // A direct move of the status by a person still runs today's rule.
    expect(await errorAs(db, { id: A.ownerId }, `update public.jobs set status = 'valmis' where id = $1`, [j.id])).toBeNull()
    expect(await statusOf(j.id)).toBe('valmis')
  })

  it('Edit flow turns it into a flow job, keeping its done step', async () => {
    const j = await createPlainJob({ work_items: ITEMS })
    expect(await errorAs(db, { id: anna }, `select public.move_job_stage($1, 'freesimine')`, [j.id])).toBeNull()
    const ns = await nodes(j.id)
    expect(ns[0].done).toBe(true)
    expect(await errorAs(db, { id: doctor }, `select public.save_job_flow($1, $2::jsonb)`, [j.id, JSON.stringify([
      { id: ns[0].id, stage_key: 'disain', items: null, people: ns[0].people },
      { stage_key: 'freesimine', items: ['b'], people: [janis] },
      { stage_key: 'kihtimine', items: ['a'], people: [marta] },
      { id: ns[4].id, stage_key: 'valmis', items: ['a', 'b'] },
    ])])).toBeNull()
    const m = await nodes(j.id)
    expect(m.map(x => [x.stage_key, x.items, x.done])).toEqual([
      ['disain', null, true], ['freesimine', ['b'], false], ['kihtimine', ['a'], false], ['valmis', ['a', 'b'], false],
    ])
    expect((await db.query(`select public.job_is_flow($1) as f`, [j.id])).rows[0]).toEqual({ f: true })
    expect(await nowOf(j.id)).toEqual([m[1].id, m[2].id])
    expect(await statusOf(j.id)).toBe('freesimine')
  })
})

describe('another clinic', () => {
  it('cannot call the node functions on the job, nor read its nodes', async () => {
    const j = await createFlowJob(CASE())
    const ns = await nodes(j.id)
    const b = { id: B.ownerId }
    expect(await errorAs(db, b, `select public.mark_job_node_done($1)`, [ns[0].id])).toMatch(/not found/)
    expect(await errorAs(db, b, `select public.start_job_node($1)`, [ns[0].id])).toMatch(/not found/)
    expect(await errorAs(db, b, `select public.set_job_node_people($1, $2)`, [ns[0].id, [B.workerId]])).toMatch(/Not allowed/)
    expect(await errorAs(db, b, `select public.set_job_node_skipped($1, true)`, [ns[1].id])).toMatch(/Not allowed/)
    expect(await errorAs(db, b, `select public.save_job_flow($1, '[]'::jsonb)`, [j.id])).toMatch(/Not allowed/)
    expect(await errorAs(db, b, `select public.mark_job_stage_done($1)`, [j.id])).toMatch(/not found/)
    expect(await rowsAs(db, b, `select * from public.job_stage where job_id = $1`, [j.id])).toEqual([])
    expect((await nodes(j.id)).every(x => !x.done && !x.skipped)).toBe(true)
    // The helpers are not callable from outside.
    expect(await errorAs(db, b, `select public.job_now_nodes($1)`, [j.id])).toMatch(/permission denied/)
    expect(await errorAs(db, b, `select public.sync_flow_status($1)`, [j.id])).toMatch(/permission denied/)
  })
})

describe('the read-only check (sql/maintenance/check-case-flow.sql)', () => {
  it('runs, finds the flow in place and the status of every flow job right', async () => {
    const rows = (await db.query<Record<string, unknown>>(
      readFileSync(join(SQL_DIR, 'maintenance', 'check-case-flow.sql'), 'utf8'))).rows
    const riga = rows.find(r => r.clinic === 'Riga')!
    expect(riga).toMatchObject({ one_step_once_gone: true, items_check: true, status_off: 0, steps_on_lost_items: 0 })
    expect(Number(riga.flow_functions)).toBe(9)
    expect(Number(riga.flow_jobs)).toBeGreaterThan(0)
    expect(Number(riga.repeated_steps)).toBeGreaterThan(0)
  })
})

describe('step writes are idempotent (FUL-26-0135, 2026-11-30)', () => {
  const snapshot = async (job: string) => (await nodes(job)).map(n => [n.id, n.stage_key, n.position, n.items, n.people, n.skipped])

  it('skip and take back, the same people, the same flow saved again, 20 times: the same rows', async () => {
    const job = (await createFlowJob(CASE())).id
    const before = await snapshot(job)
    const m = await nodes(job)
    const waiting = m.find(n => n.stage_key === 'kihtimine')!
    const list = m.map(x => ({ id: x.id, stage_key: x.stage_key, items: x.items, people: x.people, skipped: x.skipped }))
    for (let i = 0; i < 20; i++) {
      expect(await errorAs(db, { id: doctor }, `select public.set_job_node_skipped($1, true)`, [waiting.id])).toBeNull()
      expect(await errorAs(db, { id: doctor }, `select public.set_job_node_skipped($1, false)`, [waiting.id])).toBeNull()
      expect(await errorAs(db, { id: doctor }, `select public.set_job_node_people($1, $2)`, [waiting.id, waiting.people])).toBeNull()
      expect(await errorAs(db, { id: doctor }, `select public.save_job_flow($1, $2::jsonb)`, [job, JSON.stringify(list)])).toBeNull()
      // Adding a step the job has is refused, never a second row.
      expect(await errorAs(db, { id: doctor }, `select public.add_job_stage($1, 'kihtimine', null)`, [job])).not.toBeNull()
    }
    expect(await snapshot(job)).toEqual(before)
  })

  it('a job of today\'s rules: skip and take back by step name, 20 times: the same rows', async () => {
    const job = (await createPlainJob()).id
    const before = await snapshot(job)
    for (let i = 0; i < 20; i++) {
      expect(await errorAs(db, { id: doctor }, `select public.set_job_stage_skipped($1, 'kihtimine', true)`, [job])).toBeNull()
      expect(await errorAs(db, { id: doctor }, `select public.set_job_stage_skipped($1, 'kihtimine', false)`, [job])).toBeNull()
    }
    expect(await snapshot(job)).toEqual(before)
  })

  it('the read-only duplicate check (sql/maintenance/check-stage-duplicates.sql) finds none, and finds one made by hand', async () => {
    const check = readFileSync(join(SQL_DIR, 'maintenance', 'check-stage-duplicates.sql'), 'utf8')
    expect((await db.query(check)).rows).toEqual([])
    // A second Printing for the same item (what the bar seemed to show), made by hand.
    const job = (await createFlowJob(CASE())).id
    const first = (await nodes(job)).find(n => n.stage_key === 'kihtimine')!
    const extra = (await db.query<{ id: string }>(
      `insert into public.job_stage (org_id, job_id, stage_key, position, work_item_ids) values ($1, $2, 'kihtimine', 99, array['a']) returning id`,
      [A.clinicId, job])).rows[0].id
    const found = (await db.query<{ kept: string; extra: string; pay_lines: string }>(check)).rows
    expect(found.map(r => [r.kept, r.extra])).toEqual([[first.id, extra]])
    await db.query(`delete from public.job_stage where id = $1`, [extra])
    expect((await db.query(check)).rows).toEqual([])
  })
})

describe('a shared framework (bar, docs/PLAN-FRAMEWORK.md §7.4): pay per step counts it once, with no change to sql/155', () => {
  const BAR = 'Titanium bar'
  const BAR_ITEMS = [
    { id: 'b', too: CROWN, hambad: '15,14,13' },
    { id: 'c', too: VENEER, hambad: '12,11' },
    { id: 'x', too: BAR, hambad: '15,14,13,12,11', restoration: 'framework', framework: { on: ['b', 'c'] } },
  ]
  /** The bar's own Design and Milling; then Layering and Ready one node for the bar and its items. */
  const BAR_FLOW = (): FlowNode[] => [
    { stage_key: 'disain', items: ['b'], people: [mari] },
    { stage_key: 'disain', items: ['c'], people: [jaan] },
    { stage_key: 'disain', items: ['x'], people: [anna] },
    { stage_key: 'freesimine', items: ['c'], people: [janis] },
    { stage_key: 'freesimine', items: ['x'], people: [janis] },
    { stage_key: 'kihtimine', items: ['b', 'c', 'x'], people: [marta] },
    { stage_key: 'valmis', items: ['b', 'c', 'x'] },
  ]

  it('the bar\'s own Milling pays the bar\'s rate for its span; the merged Layering of bar + 2 items pays once', async () => {
    await rate('freesimine', 12, { workType: BAR })
    const job = (await createFlowJob(BAR_FLOW(), { work_items: BAR_ITEMS })).id
    const made = await nodes(job)
    expect(made.map(n => [n.stage_key, n.items])).toEqual(BAR_FLOW().map(n => [n.stage_key, n.items]))
    for (const n of made) expect(await done(A.ownerId, n.id)).toBeNull()
    const ls = await lines(job)
    const milling = ls.filter(l => l.stage_key === 'freesimine').map(l => [l.amount, l.qty, l.rate]).sort((a, b) => a[0] - b[0])
    // The crowns 12, 11 at the clinic's 5 €/tooth; the bar at its own 12 €/tooth for its 5 units.
    expect(milling).toEqual([[10, 2, 5], [60, 5, 12]])
    // One line for the one Layering node: the bridge 3 × 25 + the veneers 2 × 20; the bar has no Layering rate.
    const layering = ls.filter(l => l.stage_key === 'kihtimine')
    expect(layering).toHaveLength(1)
    expect(layering[0]).toMatchObject({ profile_id: marta, amount: 115 })
  })
})
