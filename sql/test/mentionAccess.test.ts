/**
 * sql/161: a step's doer attaches files to their own step, and @mentions
 * follow who can open the job (Kevin's decisions, 2026-11-30).
 *
 * Covered: the doer of a node registers (and uploads, and previews) a file on
 * their own node without Edit jobs or Add files, the file tagged with it; not
 * on another node, not without the node, not with another job's node, not on
 * a skipped node; a done node is fine (the handover's file); a new version
 * still needs Edit jobs; a partner cannot send a step file; the 7-argument
 * call of older builds still works. job_viewer: read by those who read the
 * job, never written directly, nothing seen by another clinic. A member who
 * cannot open a job opens it once given access (the row, can_read_own_job,
 * the thread, the files, the steps), and gets no write right with it.
 * job_mention_people's can_open; who may give access; a mention of someone
 * who cannot open the job is stored but not told, and told exactly once when
 * access is given (a handover on two nodes once); step notices never reach
 * anyone who cannot open the job; job_can_open agrees with can_read_own_job;
 * the helpers are internal; the read-only check.
 */
import { describe, it, expect, beforeAll } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { PGlite } from '@electric-sql/pglite'
import { freshDb, createTenant, createUser, rowsAs, errorAs, grant, SQL_DIR, type Tenant, type Actor } from './harness'

let db: PGlite
let A: Tenant   // the lab ('Riga'), owns the jobs
let B: Tenant   // a partner
let C: Tenant   // another clinic, no partnership
let doctor: string   // jobs.read + jobs.write
let manager: string  // jobs.read + pipeline.write: may edit a job's steps
let admin: string    // an organisation admin, no permissions
let olga: string     // jobs.read only
let piret: string    // nothing about jobs, on no step
let anna: string
let janis: string
let marta: string
let mari: string
let jaan: string
let tpl: string

const STAGES = ['disain', 'freesimine', 'kihtimine', 'glasuur', 'valmis']
const SHA = 'a'.repeat(64)
const ITEMS = [
  { id: 'a', too: 'Veneer', hambad: '12,11,21,22' },
  { id: 'b', too: 'Crown', hambad: '13' },
]

interface FlowNode { stage_key: string; items: string[] | null; people?: string[]; skipped?: boolean }
interface Node { id: string; stage_key: string; position: number; done: boolean }
interface FileRow { id: string; storage_path: string; job_stage_id: string | null; version: number }

async function member(name: string, perms: string[], orgRole?: string): Promise<string> {
  const id = await createUser(db, name)
  await db.query(`update public.profiles set clinic_id = $1, role = 'worker', org_role = coalesce($3, org_role) where id = $2`,
    [A.clinicId, id, orgRole ?? null])
  await grant(db, A, id, perms)
  return id
}

async function makeTemplate(name: string, stages: string[]): Promise<string> {
  const id = (await db.query<{ id: string }>(
    `insert into public.workflow_template (org_id, name) values ($1, $2) returning id`, [A.clinicId, name])).rows[0].id
  for (const [i, key] of stages.entries()) {
    await db.query(`insert into public.workflow_template_stage (org_id, template_id, stage_key, position) values ($1, $2, $3, $4)`,
      [A.clinicId, id, key, i])
  }
  return id
}

async function createFlowJob(flow: FlowNode[]): Promise<string> {
  return (await rowsAs<{ id: string }>(db, { id: doctor },
    `select * from public.create_job($1::jsonb, '{}'::jsonb, $2::jsonb)`,
    [JSON.stringify({ patsient: 'Zelda Kask', template_id: tpl, work_items: ITEMS }), JSON.stringify(flow)]))[0].id
}

async function nodes(job: string): Promise<Node[]> {
  return (await db.query<Node>(
    `select s.id, s.stage_key, s.position, s.done_at is not null as done
       from public.job_stage s where s.job_id = $1 order by s.position, s.id`, [job])).rows
}

/** Design ×2 (veneers by Mari, crown by Jaan), Milling the crown (Janis), Layering the veneers, Glazing both (Marta), Ready. */
const CASE = (): FlowNode[] => [
  { stage_key: 'disain', items: ['a'], people: [mari] },
  { stage_key: 'disain', items: ['b'], people: [jaan] },
  { stage_key: 'freesimine', items: ['b'], people: [janis] },
  { stage_key: 'kihtimine', items: ['a'], people: [marta] },
  { stage_key: 'glasuur', items: ['a', 'b'], people: [marta] },
  { stage_key: 'valmis', items: ['a', 'b'] },
]

const register = (actor: Actor, job: string, opts: { stage?: string | null; supersedes?: string | null; type?: string } = {}) =>
  rowsAs<FileRow>(db, actor,
    `select * from public.register_job_file($1, $2, $3, 1000, 'image/jpeg', 'jpg', $4, $5)`,
    [job, opts.type ?? 'photo', SHA, opts.supersedes ?? null, opts.stage ?? null]).then(r => r[0])
const registerError = (actor: Actor, job: string, opts: { stage?: string | null; supersedes?: string | null; type?: string } = {}) =>
  errorAs(db, actor, `select public.register_job_file($1, $2, $3, 1000, 'image/jpeg', 'jpg', $4, $5)`,
    [job, opts.type ?? 'photo', SHA, opts.supersedes ?? null, opts.stage ?? null])
const upload = (actor: { id: string }, path: string, mime = 'image/jpeg') =>
  errorAs(db, actor, `insert into storage.objects (bucket_id, name, owner, metadata) values ('job-files', $1, $2, $3)`,
    [path, actor.id, JSON.stringify({ mimetype: mime, size: 1000 })])
const post = (actor: Actor, job: string, body: string, opts: { stage?: string | null; mentions?: string[]; file?: string | null } = {}) =>
  rowsAs<{ id: string }>(db, actor, `select public.post_job_message($1, $2, false, $3, $4, $5::uuid[]) as id`,
    [job, body, opts.file ?? null, opts.stage ?? null, opts.mentions ?? []]).then(r => r[0].id)
const handover = (actor: string, stage: string, note: string | null, file: string | null = null, mentions: string[] = []) =>
  errorAs(db, { id: actor }, `select public.mark_job_node_done_handover($1, $2, $3, $4::uuid[])`, [stage, note, file, mentions])
const giveAccess = (actor: string, job: string, who: string) =>
  errorAs(db, { id: actor }, `select public.grant_job_access($1, $2)`, [job, who])
const told = async (user: string, job: string) => (await db.query<{ kind: string; detail: Record<string, unknown> }>(
  `select kind, detail from public.notification where user_id = $1 and job_id = $2
      and kind in ('mention', 'step_message', 'step_handover') order by created_at, id`, [user, job])).rows
const messagesOn = async (job: string) => (await db.query<{ id: string; job_stage_id: string | null; mentions: string[] }>(
  `select m.id, m.job_stage_id, m.mentions from public.messages m join public.channels c on c.id = m.channel_id
    where c.job_id = $1 order by m.created_at, m.id`, [job])).rows
const canRead = async (actor: string, job: string) =>
  (await rowsAs<{ ok: boolean }>(db, { id: actor }, `select public.can_read_own_job($1) as ok`, [job]))[0].ok

beforeAll(async () => {
  db = await freshDb()
  A = await createTenant(db, 'Riga')
  B = await createTenant(db, 'Partner lab')
  C = await createTenant(db, 'Cesis')
  await db.query(`insert into public.clinic_settings (clinic_id, pipeline_stages) values ($1, $2)
                  on conflict (clinic_id) do update set pipeline_stages = excluded.pipeline_stages`,
    [A.clinicId, JSON.stringify(STAGES.map(key => ({ key, label: key })))])
  doctor = await member('Dr Ozola', ['jobs.read', 'jobs.write'])
  manager = await member('Ilze', ['jobs.read', 'pipeline.write'])
  admin = await member('Aivars', [], 'admin')
  olga = await member('Olga', ['jobs.read'])
  piret = await member('Piret', ['stock.read'])
  anna = await member('Anna', ['stock.read'])
  janis = await member('Janis', ['stock.read'])
  marta = await member('Marta', ['stock.read'])
  mari = await member('Mari', ['stock.read'])
  jaan = await member('Jaan', ['stock.read'])
  tpl = await makeTemplate('Crown, layered', STAGES)
  await grant(db, B, B.workerId, ['jobs.read', 'jobs.write'])
  await grant(db, C, C.workerId, ['jobs.read', 'jobs.write'])
  await db.query(
    `insert into public.partnership (org_a, org_b, status, roles, dpa_reference)
     values ($1, $2, 'active', array['design', 'surgery'], 'DPA')`, [A.clinicId, B.clinicId])
}, 120_000)

describe('files by the step\'s doer', () => {
  let job: string
  let n: Node[]

  beforeAll(async () => {
    job = await createFlowJob(CASE())
    n = await nodes(job)
  })

  it('the doer, without Edit jobs or Add files, adds a file on their own node: tagged, uploaded, previewed', async () => {
    const f = await register({ id: janis }, job, { stage: n[2].id })
    expect(f.job_stage_id).toBe(n[2].id)
    expect(await upload({ id: janis }, f.storage_path)).toBeNull()
    expect(await errorAs(db, { id: janis }, `select public.confirm_job_file($1)`, [f.id])).toBeNull()
    const [{ path }] = await rowsAs<{ path: string }>(db, { id: janis }, `select public.set_job_file_preview($1) as path`, [f.id])
    expect(await upload({ id: janis }, path, 'image/png')).toBeNull()
    expect(await errorAs(db, { id: janis }, `select public.confirm_job_file_preview($1)`, [f.id])).toBeNull()
    const list = await rowsAs<{ id: string; job_stage_id: string; stage_key: string; completed: boolean }>(db, { id: janis },
      `select id, job_stage_id, stage_key, completed from public.job_files($1)`, [job])
    expect(list.find(r => r.id === f.id)).toMatchObject({ job_stage_id: n[2].id, stage_key: 'freesimine', completed: true })
    // And sends it on the step's thread.
    const m = await post({ id: janis }, job, 'Milled, see the photo', { stage: n[2].id, file: f.id })
    expect(m).toBeTruthy()
  })

  it('not on another node, not without a node, not with a node of another job', async () => {
    expect(await registerError({ id: janis }, job, { stage: n[0].id })).toMatch(/Not allowed/)
    expect(await registerError({ id: janis }, job)).toMatch(/Not allowed/)
    const other = await createFlowJob(CASE())
    const o = await nodes(other)
    expect(await registerError({ id: janis }, job, { stage: o[2].id })).toMatch(/not on this job/)
    // Not into Storage either, without a registered slot.
    expect(await upload({ id: janis }, `${A.clinicId}/${job}/made-up`)).not.toBeNull()
  })

  it('a skipped node gives nothing; a done node still takes the handover\'s file', async () => {
    const j = await createFlowJob([
      { stage_key: 'disain', items: ['a', 'b'], people: [anna] },
      { stage_key: 'freesimine', items: ['b'], people: [janis], skipped: true },
      { stage_key: 'glasuur', items: ['a', 'b'], people: [marta] },
    ])
    const m = await nodes(j)
    expect(await registerError({ id: janis }, j, { stage: m[1].id })).toMatch(/Not allowed/)
    // Anna attaches the handover file on her node, then marks it done with it.
    const f = await register({ id: anna }, j, { stage: m[0].id })
    expect(await handover(anna, m[0].id, 'Designed, file attached', f.id)).toBeNull()
    expect((await nodes(j))[0].done).toBe(true)
    const [msg] = await messagesOn(j)
    expect(msg.job_stage_id).toBe(m[2].id)
    expect((await db.query(`select job_stage_id from public.job_file where id = $1`, [f.id])).rows[0]).toEqual({ job_stage_id: m[0].id })
    // A file a moment after the mark: still hers to add on the done node.
    const g = await register({ id: anna }, j, { stage: m[0].id })
    expect(await upload({ id: anna }, g.storage_path)).toBeNull()
  })

  it('a new version still needs Edit jobs, with or without the node', async () => {
    const f = await register({ id: janis }, job, { stage: n[2].id })
    expect(await registerError({ id: janis }, job, { stage: n[2].id, supersedes: f.id })).toMatch(/Not allowed to replace/)
    expect(await registerError({ id: janis }, job, { supersedes: f.id })).toMatch(/Not allowed/)
    const v2 = await register({ id: doctor }, job, { stage: n[2].id, supersedes: f.id })
    expect(v2.version).toBe(2)
  })

  it('someone with Edit jobs may send a file on any node of the job; the node is stored', async () => {
    const f = await register({ id: doctor }, job, { stage: n[4].id })
    expect(f.job_stage_id).toBe(n[4].id)
  })

  it('a partner cannot send a step file; without a step, as before', async () => {
    const j = await createFlowJob(CASE())
    const m = await nodes(j)
    expect(await errorAs(db, { id: A.ownerId },
      `select public.share_job($1, $2, 'lab_work', 'design', array['disain'])`, [j, B.clinicId])).toBeNull()
    expect(await registerError({ id: B.workerId }, j, { type: 'design', stage: m[0].id })).toMatch(/Not allowed/)
    expect((await register({ id: B.workerId }, j, { type: 'design' })).job_stage_id).toBeNull()
    expect(await registerError({ id: C.workerId }, j, { stage: m[0].id })).toMatch(/Not allowed/)
  })

  it('older builds: the 7 named arguments, and 6 positional, still work; there is one register_job_file', async () => {
    const [f] = await rowsAs<FileRow>(db, { id: doctor },
      `select * from public.register_job_file(p_job => $1, p_type => 'photo', p_sha256 => $2, p_size => 10,
                                              p_mime => 'image/jpeg', p_extension => 'jpg', p_supersedes => null)`, [job, SHA])
    expect(f.job_stage_id).toBeNull()
    expect(await errorAs(db, { id: doctor }, `select public.register_job_file($1, 'photo', $2, 1, null, 'jpg')`, [job, SHA])).toBeNull()
    const forms = (await db.query(`select 1 from pg_proc where proname = 'register_job_file'`)).rows
    expect(forms).toHaveLength(1)
  })
})

describe('job_viewer', () => {
  let job: string

  beforeAll(async () => {
    job = await createFlowJob(CASE())
  })

  it('nobody writes it directly; only grant_job_access does', async () => {
    for (const who of [A.ownerId, doctor, manager]) {
      expect(await errorAs(db, { id: who },
        `insert into public.job_viewer (job_id, profile_id, org_id) values ($1, $2, $3)`, [job, piret, A.clinicId])).toMatch(/permission denied/)
    }
    expect(await giveAccess(manager, job, piret)).toBeNull()
    for (const who of [A.ownerId, piret]) {
      expect(await errorAs(db, { id: who }, `update public.job_viewer set granted_by = null where job_id = $1`, [job])).toMatch(/permission denied/)
      expect(await errorAs(db, { id: who }, `delete from public.job_viewer where job_id = $1`, [job])).toMatch(/permission denied/)
    }
    expect((await db.query(`select granted_by from public.job_viewer where job_id = $1 and profile_id = $2`, [job, piret])).rows)
      .toEqual([{ granted_by: manager }])
  })

  it('read by those who read the job; another clinic and a partner see nothing', async () => {
    expect(await rowsAs(db, { id: doctor }, `select profile_id from public.job_viewer where job_id = $1`, [job])).toEqual([{ profile_id: piret }])
    expect(await rowsAs(db, { id: piret }, `select profile_id from public.job_viewer where job_id = $1`, [job])).toEqual([{ profile_id: piret }])
    expect(await rowsAs(db, { id: anna }, `select 1 from public.job_viewer where job_id = $1`, [job])).toEqual([])
    expect(await errorAs(db, { id: A.ownerId },
      `select public.share_job($1, $2, 'lab_work', 'design', array['disain'])`, [job, B.clinicId])).toBeNull()
    for (const who of [B.ownerId, B.workerId, C.ownerId, C.workerId]) {
      expect(await rowsAs(db, { id: who }, `select 1 from public.job_viewer`)).toEqual([])
    }
    expect(await rowsAs(db, 'anon', `select 1 from public.job_viewer`).catch(() => [])).toEqual([])
    // Password only (aal1): nothing, as every table (sql/098).
    expect(await rowsAs(db, { id: doctor, mfa: false }, `select 1 from public.job_viewer`).catch(() => [])).toEqual([])
  })
})

describe('given access, a member opens the job', () => {
  let job: string
  let n: Node[]
  let file: string

  beforeAll(async () => {
    job = await createFlowJob(CASE())
    n = await nodes(job)
    file = (await register({ id: doctor }, job)).id
    await upload({ id: doctor }, (await db.query<{ storage_path: string }>(`select storage_path from public.job_file where id = $1`, [file])).rows[0].storage_path)
    await rowsAs(db, { id: doctor }, `select public.confirm_job_file($1)`, [file])
    await post({ id: doctor }, job, 'Shade A2')
  })

  it('before: not the row, not the thread, not the files, not the steps', async () => {
    expect(await rowsAs(db, { id: piret }, `select 1 from public.jobs where id = $1`, [job])).toEqual([])
    expect(await canRead(piret, job)).toBe(false)
    expect(await errorAs(db, { id: piret }, `select * from public.job_thread($1)`, [job])).toMatch(/not found/)
    expect(await errorAs(db, { id: piret }, `select * from public.job_files($1)`, [job])).toMatch(/not found/)
    expect(await rowsAs(db, { id: piret }, `select 1 from public.job_stage where job_id = $1`, [job])).toEqual([])
    expect(await errorAs(db, { id: piret }, `select public.request_file_download($1)`, [file])).toMatch(/not found/)
  })

  it('after grant_job_access: all of them, as a reader with jobs.read', async () => {
    expect(await giveAccess(A.ownerId, job, piret)).toBeNull()
    expect(await rowsAs(db, { id: piret }, `select id from public.jobs where id = $1`, [job])).toEqual([{ id: job }])
    expect(await canRead(piret, job)).toBe(true)
    expect((await rowsAs<{ body: string }>(db, { id: piret }, `select body from public.job_thread($1)`, [job])).map(r => r.body))
      .toEqual(['Shade A2'])
    expect((await rowsAs<{ id: string }>(db, { id: piret }, `select id from public.job_files($1)`, [job])).map(r => r.id)).toContain(file)
    expect(await errorAs(db, { id: piret }, `select public.request_file_download($1)`, [file])).toBeNull()
    expect((await rowsAs(db, { id: piret }, `select 1 from public.job_stage where job_id = $1`, [job])).length).toBe(n.length)
    expect((await rowsAs(db, { id: piret },
      `select 1 from public.job_stage_person p join public.job_stage s on s.id = p.job_stage_id where s.job_id = $1`, [job])).length)
      .toBeGreaterThan(0)
    // A reader may talk, as with jobs.read.
    expect(await post({ id: piret }, job, 'Seen, thanks')).toBeTruthy()
  })

  it('and gets no write right with it', async () => {
    expect(await rowsAs(db, { id: piret }, `update public.jobs set kirjeldus = 'x' where id = $1 returning 1`, [job])).toEqual([])
    expect(await registerError({ id: piret }, job)).toMatch(/Not allowed/)
    expect(await registerError({ id: piret }, job, { stage: n[2].id })).toMatch(/Not allowed/)
    expect(await errorAs(db, { id: piret }, `select public.delete_job_file($1)`, [file])).toMatch(/Not allowed/)
    expect(await handover(piret, n[0].id, 'not mine')).toMatch(/not yours/)
    expect(await errorAs(db, { id: piret }, `select public.save_job_flow($1, '[]'::jsonb)`, [job])).not.toBeNull()
    expect(await giveAccess(piret, job, anna)).toMatch(/Not allowed/)
  })

  it('a member who leaves the clinic keeps nothing', async () => {
    const leaver = await member('Leaver', [])
    expect(await giveAccess(A.ownerId, job, leaver)).toBeNull()
    expect(await canRead(leaver, job)).toBe(true)
    await db.query(`update public.profiles set clinic_id = $1 where id = $2`, [C.clinicId, leaver])
    expect(await canRead(leaver, job)).toBe(false)
    expect(await rowsAs(db, { id: leaver }, `select 1 from public.jobs where id = $1`, [job])).toEqual([])
  })
})

describe('the @ list and who may give access', () => {
  let job: string

  beforeAll(async () => {
    job = await createFlowJob(CASE())
  })

  it('job_mention_people: the clinic\'s members but the caller, with can_open', async () => {
    const rows = await rowsAs<{ profile_id: string; full_name: string; can_open: boolean }>(db, { id: doctor },
      `select * from public.job_mention_people($1)`, [job])
    const open = Object.fromEntries(rows.map(r => [r.profile_id, r.can_open]))
    expect(open[doctor]).toBeUndefined()
    expect(open[A.ownerId]).toBe(true)
    expect(open[olga]).toBe(true)        // jobs.read
    expect(open[janis]).toBe(true)       // on a node
    expect(open[mari]).toBe(true)
    expect(open[piret]).toBe(false)      // nothing
    expect(open[anna]).toBe(false)       // not on this job's nodes
    expect(open[admin]).toBe(false)      // an admin without jobs.read
    expect(open[B.workerId]).toBeUndefined()
    expect(open[C.ownerId]).toBeUndefined()
    expect(rows.find(r => r.profile_id === olga)?.full_name).toBe('Olga')
    expect(await giveAccess(A.ownerId, job, piret)).toBeNull()
    const after = await rowsAs<{ profile_id: string; can_open: boolean }>(db, { id: doctor },
      `select profile_id, can_open from public.job_mention_people($1)`, [job])
    expect(after.find(r => r.profile_id === piret)?.can_open).toBe(true)
  })

  it('job_mention_people is refused to whoever cannot read the job', async () => {
    expect(await errorAs(db, { id: anna }, `select * from public.job_mention_people($1)`, [job])).toMatch(/not found/)
    expect(await errorAs(db, { id: C.ownerId }, `select * from public.job_mention_people($1)`, [job])).toMatch(/not found/)
    expect(await errorAs(db, { id: B.workerId }, `select * from public.job_mention_people($1)`, [job])).toMatch(/not found/)
  })

  it('may_grant_job_access: the owner, an admin, whoever may edit the job\'s steps', async () => {
    const may = async (who: string) =>
      (await rowsAs<{ ok: boolean }>(db, { id: who }, `select public.may_grant_job_access($1) as ok`, [job]))[0].ok
    expect(await may(A.ownerId)).toBe(true)
    expect(await may(admin)).toBe(true)
    expect(await may(manager)).toBe(true)
    expect(await may(olga)).toBe(false)
    expect(await may(janis)).toBe(false)
    expect(await may(C.ownerId)).toBe(false)
    expect(await may(B.ownerId)).toBe(false)
  })

  it('grant_job_access: refused to others, only to members of the job\'s clinic', async () => {
    expect(await giveAccess(olga, job, anna)).toMatch(/Not allowed/)
    expect(await giveAccess(janis, job, anna)).toMatch(/Not allowed/)
    expect(await giveAccess(C.ownerId, job, anna)).toMatch(/Not allowed/)
    expect(await giveAccess(A.ownerId, job, B.workerId)).toMatch(/Only members/)
    expect(await giveAccess(A.ownerId, job, C.workerId)).toMatch(/Only members/)
    expect(await errorAs(db, 'anon', `select public.grant_job_access($1, $2)`, [job, anna])).not.toBeNull()
    expect((await db.query(`select 1 from public.job_viewer where job_id = $1 and profile_id = $2`, [job, anna])).rows).toEqual([])
    expect(await giveAccess(admin, job, anna)).toBeNull()
  })
})

describe('mentions follow who can open the job', () => {
  it('a mention of someone who cannot open it is stored, not told; of someone who can, told', async () => {
    const job = await createFlowJob(CASE())
    const n = await nodes(job)
    const whole = await post({ id: doctor }, job, 'Piret, Olga: the photos', { mentions: [piret, olga] })
    const step = await post({ id: doctor }, job, 'Piret: the crown margin', { stage: n[2].id, mentions: [piret] })
    const ms = await messagesOn(job)
    expect([...ms[0].mentions].sort()).toEqual([piret, olga].sort())
    expect(ms[1].mentions).toEqual([piret])
    expect(await told(piret, job)).toEqual([])
    expect(await told(olga, job)).toEqual([{ kind: 'mention', detail: { message: whole } }])
    expect((await told(janis, job)).map(x => x.kind)).toEqual(['step_message'])
    // A non-member is still refused, as in sql/160.
    expect(await errorAs(db, { id: doctor }, `select public.post_job_message($1, 'x', false, null, null, $2::uuid[])`,
      [job, [C.workerId]])).toMatch(/Only members/)

    // Given access: each waiting mention once, with sql/160's detail; the audit log says so.
    expect(await giveAccess(manager, job, piret)).toBeNull()
    const byMessage = (a: { detail: Record<string, unknown> }, b: { detail: Record<string, unknown> }) =>
      String(a.detail.message).localeCompare(String(b.detail.message))
    expect((await told(piret, job)).sort(byMessage)).toEqual([
      { kind: 'mention', detail: { message: whole } },
      { kind: 'mention', detail: { message: step, stage: n[2].id, stage_key: 'freesimine' } },
    ].sort(byMessage))
    const audit = (await db.query<{ action: string; object: string; detail: Record<string, unknown> }>(
      `select action, object, detail from public.audit_log where object = $1 and detail ->> 'job' = $2`, [`user:${piret}`, job])).rows
    expect(audit).toHaveLength(1)
    expect(audit[0]).toMatchObject({ action: 'permission', object: `user:${piret}`, detail: { granted: ['job_access'], job } })

    // Granting again sends nothing new and logs nothing new.
    expect(await giveAccess(A.ownerId, job, piret)).toBeNull()
    expect(await told(piret, job)).toHaveLength(2)
    expect((await db.query(`select 1 from public.audit_log where object = $1 and detail ->> 'job' = $2`, [`user:${piret}`, job])).rows).toHaveLength(1)

    // From now on she is told at once.
    const later = await post({ id: doctor }, job, 'Piret, once more', { mentions: [piret] })
    expect((await told(piret, job)).slice(-1)).toEqual([{ kind: 'mention', detail: { message: later } }])
  })

  it('a handover naming someone who cannot open the job: not told; given access, told once for the handover', async () => {
    const job = await createFlowJob([
      { stage_key: 'disain', items: ['a', 'b'], people: [anna] },
      { stage_key: 'kihtimine', items: ['a'], people: [marta] },
      { stage_key: 'glasuur', items: ['b'], people: [mari] },
    ])
    const n = await nodes(job)
    expect(await handover(anna, n[0].id, 'Both designed', null, [piret, olga])).toBeNull()
    const ms = await messagesOn(job)
    expect(ms).toHaveLength(2)
    expect(ms.every(m => m.mentions.includes(piret))).toBe(true)
    expect(await told(piret, job)).toEqual([])
    expect((await told(olga, job)).map(x => x.kind)).toEqual(['mention'])
    expect((await told(marta, job)).map(x => x.kind)).toEqual(['step_handover'])
    expect(await giveAccess(A.ownerId, job, piret)).toBeNull()
    const first = ms.find(m => m.job_stage_id === n[1].id)!
    expect(await told(piret, job)).toEqual([
      { kind: 'mention', detail: { message: first.id, stage: n[1].id, stage_key: 'kihtimine' } },
    ])
    // The same detail Olga got at the time.
    expect((await told(olga, job))[0].detail).toEqual({ message: first.id, stage: n[1].id, stage_key: 'kihtimine' })
  })

  it('a step notice never reaches anyone who cannot open the job', async () => {
    // Piret is only on a skipped node: she does not open the job, so a
    // message on that node does not reach her; the neighbours are told.
    const job = await createFlowJob([
      { stage_key: 'disain', items: ['a', 'b'], people: [anna] },
      { stage_key: 'freesimine', items: ['a', 'b'], people: [piret], skipped: true },
      { stage_key: 'glasuur', items: ['a', 'b'], people: [marta] },
    ])
    const n = await nodes(job)
    expect(await canRead(piret, job)).toBe(false)
    await post({ id: doctor }, job, 'Skip milling, glaze straight away', { stage: n[1].id, mentions: [piret] })
    expect(await told(piret, job)).toEqual([])
    expect((await told(anna, job)).map(x => x.kind)).toEqual(['step_message'])
    expect((await told(marta, job)).map(x => x.kind)).toEqual(['step_message'])
  })

  it('a removed (deleted) message is not delivered later', async () => {
    const job = await createFlowJob(CASE())
    const id = await post({ id: doctor }, job, 'Piret, see this', { mentions: [piret] })
    await db.query(`update public.messages set deleted_at = now() where id = $1`, [id])
    expect(await giveAccess(A.ownerId, job, piret)).toBeNull()
    expect(await told(piret, job)).toEqual([])
  })
})

describe('job_can_open is can_read_own_job for another person', () => {
  it('agrees for every member on jobs of every kind', async () => {
    const flow = await createFlowJob([
      { stage_key: 'disain', items: ['a', 'b'], people: [anna] },
      { stage_key: 'freesimine', items: ['b'], people: [janis], skipped: true },
      { stage_key: 'glasuur', items: ['a', 'b'], people: [marta] },
    ])
    const mine = await createFlowJob(CASE())
    await db.query(`update public.jobs set assigned_to = $2, work_items = $3 where id = $1`,
      [mine, piret, JSON.stringify([{ id: 'a', too: 'Veneer', designed_by: anna }])])
    const viewed = await createFlowJob(CASE())
    expect(await giveAccess(A.ownerId, viewed, admin)).toBeNull()
    const gone = await createFlowJob(CASE())
    await db.query(`update public.jobs set deleted_at = now() where id = $1`, [gone])
    const people = [A.ownerId, A.workerId, doctor, manager, admin, olga, piret, anna, janis, marta, mari, jaan, B.workerId, C.ownerId]
    for (const job of [flow, mine, viewed, gone]) {
      for (const p of people) {
        const expected = await canRead(p, job)
        const got = (await db.query<{ ok: boolean }>(`select public.job_can_open($1, $2) as ok`, [job, p])).rows[0].ok
        expect(got, `${job} / ${p}`).toBe(expected)
      }
    }
    expect((await db.query<{ ok: boolean }>(`select public.job_can_open($1, $2) as ok`, [mine, piret])).rows[0].ok).toBe(true)
    expect((await db.query<{ ok: boolean }>(`select public.job_can_open($1, $2) as ok`, [mine, anna])).rows[0].ok).toBe(true)
    expect((await db.query<{ ok: boolean }>(`select public.job_can_open($1, $2) as ok`, [flow, janis])).rows[0].ok).toBe(false)
  })
})

describe('the helpers are not callable from outside', () => {
  it('job_can_open, profile_has_perm, job_openers, may_add_step_file', async () => {
    const job = await createFlowJob(CASE())
    const [s] = await nodes(job)
    expect(await errorAs(db, { id: doctor }, `select public.job_can_open($1, $2)`, [job, piret])).toMatch(/permission denied/)
    expect(await errorAs(db, { id: doctor }, `select public.profile_has_perm($1, 'jobs.read')`, [piret])).toMatch(/permission denied/)
    expect(await errorAs(db, { id: doctor }, `select public.job_openers($1, '{}')`, [job])).toMatch(/permission denied/)
    expect(await errorAs(db, { id: doctor }, `select public.may_add_step_file($1, $2)`, [job, s.id])).toMatch(/permission denied/)
  })
})

describe('the read-only check (sql/maintenance/check-mention-access.sql)', () => {
  it('runs, finds everything in place and no viewer outside its clinic', async () => {
    const rows = (await db.query<Record<string, unknown>>(
      readFileSync(join(SQL_DIR, 'maintenance', 'check-mention-access.sql'), 'utf8'))).rows
    const riga = rows.find(r => r.clinic === 'Riga')!
    expect(riga).toMatchObject({ viewer_table: true, viewers_open_jobs: true, slots_follow_steps: true, only_openers_told: true })
    expect(Number(riga.functions_161)).toBe(11)
    expect(Number(riga.register_file_forms)).toBe(1)
    expect(Number(riga.viewers)).toBeGreaterThan(0)
    expect(Number(riga.viewers_off_clinic)).toBe(0)
    expect(Number(riga.viewers_who_left)).toBe(1)   // the leaver above
    expect(Number(riga.waiting_mentions)).toBeGreaterThan(0)  // Piret, on the skipped node only
    expect(Number(riga.files_by_doers)).toBeGreaterThan(0)
    const cesis = rows.find(r => r.clinic === 'Cesis')!
    expect(Number(cesis.viewers)).toBe(0)
  })
})
