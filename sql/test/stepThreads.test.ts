/**
 * sql/160: talk per step (docs/WORK-STEPS-PLAN.md §14). A message may be on
 * one node of the flow (a job_stage row), name team members, or be the
 * handover a step leaves for the next one.
 *
 * Covered: the team reads Whole job and step messages with their step; a
 * partner on a shared job reads only Whole job ones (and hears nothing of a
 * step question), cannot post on a step or mention; mentions tell the named
 * once and refuse non-members; a step message tells the node's people and the
 * people before and after it on its items' paths, once each, never the
 * author; files sent on a step are tagged (job_files shows it to the team, not
 * to a partner); Mark done with a handover puts one message on each next node
 * (skipped and done nodes passed over), tells their people, tags the file with
 * the done node, and posts nothing when the mark is refused; the last step
 * keeps its note; post_job_comment and older messages read as Whole job;
 * Edit flow removing a node keeps the message's step key; the read-only check.
 */
import { describe, it, expect, beforeAll } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { PGlite } from '@electric-sql/pglite'
import { freshDb, createTenant, createUser, rowsAs, errorAs, grant, as, SQL_DIR, type Tenant, type Actor } from './harness'

let db: PGlite
let A: Tenant   // the lab ('Riga'), owns the jobs
let B: Tenant   // a partner
let doctor: string
let anna: string
let janis: string
let marta: string
let mari: string
let jaan: string
let olga: string  // a member on no step
let tpl: string

const STAGES = ['disain', 'freesimine', 'kihtimine', 'glasuur', 'valmis']
const SHA = 'a'.repeat(64)
const ITEMS = [
  { id: 'a', too: 'Veneer', hambad: '12,11,21,22' },
  { id: 'b', too: 'Crown', hambad: '13' },
]

interface FlowNode { id?: string; stage_key: string; items: string[] | null; people?: string[]; skipped?: boolean }
interface Node { id: string; stage_key: string; position: number; items: string[] | null; people: string[]; skipped: boolean; done: boolean }
interface ThreadRow {
  id: string; body: string; author_id: string; is_question: boolean; file_id: string | null
  job_stage_id: string | null; stage_key: string | null; kind: string; handover_from: string | null
  handover_from_key: string | null; mentions: string[]
}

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

async function createFlowJob(flow: FlowNode[]): Promise<string> {
  return (await rowsAs<{ id: string }>(db, { id: doctor },
    `select * from public.create_job($1::jsonb, '{}'::jsonb, $2::jsonb)`,
    [JSON.stringify({ patsient: 'Zelda Kask', template_id: tpl, work_items: ITEMS }), JSON.stringify(flow)]))[0].id
}

async function nodes(job: string): Promise<Node[]> {
  return (await db.query<Node>(
    `select s.id, s.stage_key, s.position, s.work_item_ids as items, s.skipped_at is not null as skipped,
            s.done_at is not null as done,
            coalesce(array_agg(p.profile_id::text order by p.profile_id) filter (where p.profile_id is not null), '{}') as people
       from public.job_stage s left join public.job_stage_person p on p.job_stage_id = s.id
      where s.job_id = $1 group by s.id order by s.position`, [job])).rows
}

/** The two-item case: Design ×2 (veneers by Mari, crown by Jaan), Milling the crown, Layering the veneers, Glazing both, Ready. */
const CASE = (): FlowNode[] => [
  { stage_key: 'disain', items: ['a'], people: [mari] },
  { stage_key: 'disain', items: ['b'], people: [jaan] },
  { stage_key: 'freesimine', items: ['b'], people: [janis] },
  { stage_key: 'kihtimine', items: ['a'], people: [marta] },
  { stage_key: 'glasuur', items: ['a', 'b'], people: [marta] },
  { stage_key: 'valmis', items: ['a', 'b'] },
]

const post = (actor: Actor, job: string, body: string, opts: { question?: boolean; file?: string | null; stage?: string | null; mentions?: string[] } = {}) =>
  rowsAs<{ id: string }>(db, actor, `select public.post_job_message($1, $2, $3, $4, $5, $6::uuid[]) as id`,
    [job, body, opts.question ?? false, opts.file ?? null, opts.stage ?? null, opts.mentions ?? []]).then(r => r[0].id)
const postError = (actor: Actor, job: string, body: string, opts: { stage?: string | null; mentions?: string[]; file?: string | null } = {}) =>
  errorAs(db, actor, `select public.post_job_message($1, $2, false, $3, $4, $5::uuid[])`,
    [job, body, opts.file ?? null, opts.stage ?? null, opts.mentions ?? []])
const handover = (actor: string, stage: string, note: string | null, file: string | null = null, mentions: string[] = []) =>
  errorAs(db, { id: actor }, `select public.mark_job_node_done_handover($1, $2, $3, $4::uuid[])`, [stage, note, file, mentions])
const thread = (actor: Actor, job: string) => rowsAs<ThreadRow>(db, actor, `select * from public.job_thread($1)`, [job])
const kindsFor = async (user: string, job: string) => (await db.query<{ kind: string; detail: Record<string, unknown> }>(
  `select kind, detail from public.notification where user_id = $1 and job_id = $2
      and kind in ('mention', 'step_message', 'step_handover', 'question') order by created_at, kind`, [user, job])).rows
const messagesOn = async (job: string) => (await db.query<ThreadRow>(
  `select m.* from public.messages m join public.channels c on c.id = m.channel_id where c.job_id = $1 order by m.created_at`, [job])).rows

async function addFile(job: string, actor = doctor): Promise<string> {
  return (await rowsAs<{ id: string }>(db, { id: actor },
    `select * from public.register_job_file($1, 'photo', $2, 1000, 'image/jpeg', 'jpg')`, [job, SHA]))[0].id
}
const fileStage = async (file: string) =>
  (await db.query<{ job_stage_id: string | null }>(`select job_stage_id from public.job_file where id = $1`, [file])).rows[0].job_stage_id

beforeAll(async () => {
  db = await freshDb()
  A = await createTenant(db, 'Riga')
  B = await createTenant(db, 'Partner lab')
  await db.query(`insert into public.clinic_settings (clinic_id, pipeline_stages) values ($1, $2)
                  on conflict (clinic_id) do update set pipeline_stages = excluded.pipeline_stages`,
    [A.clinicId, JSON.stringify(STAGES.map(key => ({ key, label: key })))])
  doctor = await member('Dr Ozola', ['jobs.read', 'jobs.write'])
  anna = await member('Anna', ['stock.read'])
  janis = await member('Janis', ['stock.read'])
  marta = await member('Marta', ['stock.read'])
  mari = await member('Mari', ['stock.read'])
  jaan = await member('Jaan', ['stock.read'])
  olga = await member('Olga', ['jobs.read'])
  tpl = await makeTemplate('Crown, layered', [
    { key: 'disain', people: [anna] },
    { key: 'freesimine', people: [janis] },
    { key: 'kihtimine', people: [marta] },
    { key: 'glasuur', people: [marta] },
    { key: 'valmis' },
  ])
  await grant(db, B, B.workerId, ['jobs.read', 'jobs.write'])
  await db.query(
    `insert into public.partnership (org_a, org_b, status, roles, dpa_reference)
     values ($1, $2, 'active', array['design', 'surgery'], 'DPA')`, [A.clinicId, B.clinicId])
}, 120_000)

describe('the conversation: Whole job and step messages', () => {
  let job: string
  let n: Node[]
  let whole: string
  let step: string

  beforeAll(async () => {
    job = await createFlowJob(CASE())
    n = await nodes(job)
    expect(await errorAs(db, { id: A.ownerId },
      `select public.share_job($1, $2, 'lab_work', 'design', array['disain'])`, [job, B.clinicId])).toBeNull()
    whole = await post({ id: doctor }, job, 'Is the shade A2 right?', { question: true })
    step = await post({ id: doctor }, job, 'Mill the crown thin at the margin?', { question: true, stage: n[2].id })
  })

  it('the team reads both, with the step on the step message', async () => {
    const rows = await thread({ id: janis }, job)
    expect(rows.map(r => [r.id, r.job_stage_id, r.stage_key, r.kind, r.is_question])).toEqual([
      [whole, null, null, 'comment', true],
      [step, n[2].id, 'freesimine', 'comment', true],
    ])
    expect(rows.every(r => r.handover_from === null && r.handover_from_key === null)).toBe(true)
  })

  it('a partner on the shared job reads only the Whole job message', async () => {
    const rows = await thread({ id: B.workerId }, job)
    expect(rows.map(r => [r.id, r.job_stage_id, r.stage_key, r.mentions])).toEqual([[whole, null, null, []]])
  })

  it('the partner hears the Whole job question, never the step one', async () => {
    expect((await kindsFor(B.workerId, job)).map(x => x.kind)).toEqual(['question'])
    expect((await kindsFor(B.ownerId, job)).map(x => x.kind)).toEqual(['question'])
    const pj = await rowsAs<{ job_id: string; open_questions: number }>(db, { id: B.workerId },
      `select job_id, open_questions from public.partner_jobs()`)
    expect(pj.find(r => r.job_id === job)?.open_questions).toBe(1)
    // A step question cannot be resolved by the partner either.
    expect(await errorAs(db, { id: B.workerId }, `select public.resolve_question($1)`, [step])).toMatch(/not found/)
    expect(await errorAs(db, { id: B.workerId }, `select public.resolve_question($1)`, [whole])).toBeNull()
  })

  it('a partner may not post on a step, nor mention anyone; on the Whole job it may', async () => {
    const onStep = await postError({ id: B.workerId }, job, 'design attached', { stage: n[0].id })
    expect(onStep).toMatch(/own team/)
    expect(await postError({ id: B.workerId }, job, 'design attached', { mentions: [mari] })).toMatch(/own team can mention/)
    expect(await postError({ id: B.workerId }, job, 'design attached')).toBeNull()
    expect((await thread({ id: B.workerId }, job)).length).toBe(2)
  })

  it('a step of another job, a file of another job and an empty message are refused', async () => {
    const other = await createFlowJob(CASE())
    const [o] = await nodes(other)
    expect(await postError({ id: doctor }, job, 'x', { stage: o.id })).toMatch(/not on this job/)
    expect(await postError({ id: doctor }, job, 'x', { file: await addFile(other) })).toMatch(/not on this job/)
    expect(await postError({ id: doctor }, job, '  ')).toMatch(/Empty message/)
    // Not even straight into the table, as a channel member.
    const ch = (await db.query<{ channel_id: string }>(`select channel_id from public.messages where id = $1`, [step])).rows[0].channel_id
    await expect(db.query(`insert into public.messages (channel_id, author_id, body, job_stage_id) values ($1, $2, 'x', $3)`,
      [ch, doctor, o.id])).rejects.toThrow(/not on this job/)
  })

  it('a step message stays on its step: it cannot be turned into a Whole job one', async () => {
    await as(db, { id: doctor }, () => db.query(`update public.messages set stage_key = null, kind = 'handover', mentions = $2 where id = $1`, [step, [olga]]))
    const [m] = (await db.query<ThreadRow>(`select * from public.messages where id = $1`, [step])).rows
    expect([m.stage_key, m.kind, m.mentions]).toEqual(['freesimine', 'comment', []])
    expect((await thread({ id: B.workerId }, job)).some(r => r.id === step)).toBe(false)
  })
})

describe('who is told', () => {
  let job: string
  let n: Node[]

  beforeAll(async () => {
    job = await createFlowJob(CASE())
    n = await nodes(job)
  })

  it('a Whole job message tells only the mentioned, once each; the author and duplicates dropped', async () => {
    await post({ id: doctor }, job, 'Olga, Mari: look at the photos', { mentions: [olga, mari, olga, doctor] })
    expect((await kindsFor(olga, job)).map(x => x.kind)).toEqual(['mention'])
    expect((await kindsFor(mari, job)).map(x => x.kind)).toEqual(['mention'])
    expect(await kindsFor(doctor, job)).toEqual([])
    expect(await kindsFor(janis, job)).toEqual([])
    const [m] = (await thread({ id: doctor }, job)).slice(-1)
    expect([...m.mentions].sort()).toEqual([olga, mari].sort())
  })

  it('a non-member cannot be mentioned; nothing is posted', async () => {
    const before = (await messagesOn(job)).length
    expect(await postError({ id: doctor }, job, 'hi', { mentions: [B.workerId] })).toMatch(/Only members/)
    expect((await messagesOn(job)).length).toBe(before)
  })

  it('a step message tells the node\'s doer, the step before and the step after, once each, never the author', async () => {
    // On Milling the crown (Janis): before it Design the crown (Jaan), after it Glazing (Marta).
    const id = await post({ id: doctor }, job, 'Margin?', { stage: n[2].id, mentions: [jaan] })
    const detail = { message: id, stage: n[2].id, stage_key: 'freesimine' }
    expect(await kindsFor(janis, job)).toEqual([{ kind: 'step_message', detail }])
    expect(await kindsFor(marta, job)).toEqual([{ kind: 'step_message', detail }])
    expect(await kindsFor(jaan, job)).toEqual([{ kind: 'mention', detail }])  // told once, as the mention
    expect((await kindsFor(mari, job)).map(x => x.kind)).toEqual(['mention'])   // only from the test above
    expect(await kindsFor(anna, job)).toEqual([])
    expect(await kindsFor(doctor, job)).toEqual([])
  })

  it('the doer writing on their own step: the neighbours are told, not the author', async () => {
    const id = await post({ id: janis }, job, 'Started milling')
    expect(id).toBeTruthy()
    const before = (await kindsFor(janis, job)).length
    await post({ id: janis }, job, 'Milled, one is thin', { stage: n[2].id })
    expect((await kindsFor(janis, job)).length).toBe(before)
    expect((await kindsFor(jaan, job)).map(x => x.kind)).toEqual(['mention', 'step_message'])
    expect((await kindsFor(marta, job)).map(x => x.kind)).toEqual(['step_message', 'step_message'])
  })

  it('a node covering both items has both previous steps; a skipped node is passed over', async () => {
    const j = await createFlowJob([
      { stage_key: 'disain', items: ['a'], people: [mari] },
      { stage_key: 'disain', items: ['b'], people: [jaan] },
      { stage_key: 'kihtimine', items: ['b'], people: [marta], skipped: true },
      { stage_key: 'glasuur', items: ['a', 'b'], people: [anna] },
      { stage_key: 'valmis', items: ['a', 'b'], people: [janis] },
    ])
    const m = await nodes(j)
    await post({ id: doctor }, j, 'Glaze both the same', { stage: m[3].id })
    for (const p of [mari, jaan, anna, janis]) expect((await kindsFor(p, j)).map(x => x.kind), p).toEqual(['step_message'])
    expect(await kindsFor(marta, j)).toEqual([])
  })

  it('a job of today\'s rules: the step before and after by position', async () => {
    const j = (await rowsAs<{ id: string }>(db, { id: doctor }, `select * from public.create_job($1::jsonb, '{}'::jsonb)`,
      [JSON.stringify({ patsient: 'Zelda Kask', template_id: tpl })]))[0].id
    const m = await nodes(j)
    expect(m.map(x => x.items)).toEqual(STAGES.map(() => null))
    await post({ id: doctor }, j, 'Mill it', { stage: m[1].id })
    expect((await kindsFor(anna, j)).map(x => x.kind)).toEqual(['step_message'])
    expect((await kindsFor(janis, j)).map(x => x.kind)).toEqual(['step_message'])
    expect((await kindsFor(marta, j)).map(x => x.kind)).toEqual(['step_message'])
  })
})

describe('files on a step', () => {
  it('a file sent on a step is tagged; job_files shows the step to the team and null to a partner', async () => {
    const job = await createFlowJob(CASE())
    const n = await nodes(job)
    expect(await errorAs(db, { id: A.ownerId },
      `select public.share_job($1, $2, 'lab_work', 'design', array['disain'])`, [job, B.clinicId])).toBeNull()
    const f = await addFile(job)
    const g = await addFile(job)
    await post({ id: doctor }, job, '', { file: f, stage: n[2].id })
    await post({ id: doctor }, job, 'whole job photo', { file: g })
    expect(await fileStage(f)).toBe(n[2].id)
    expect(await fileStage(g)).toBeNull()
    // A file already tagged keeps its first step.
    await post({ id: doctor }, job, 'again', { file: f, stage: n[3].id })
    expect(await fileStage(f)).toBe(n[2].id)

    const team = await rowsAs<{ id: string; job_stage_id: string | null; stage_key: string | null }>(db, { id: doctor },
      `select id, job_stage_id, stage_key from public.job_files($1)`, [job])
    expect(team.find(r => r.id === f)).toMatchObject({ job_stage_id: n[2].id, stage_key: 'freesimine' })
    expect(team.find(r => r.id === g)).toMatchObject({ job_stage_id: null, stage_key: null })
    const partner = await rowsAs<{ id: string; job_stage_id: string | null; stage_key: string | null }>(db, { id: B.workerId },
      `select id, job_stage_id, stage_key from public.job_files($1)`, [job])
    expect(partner.length).toBe(2)
    expect(partner.every(r => r.job_stage_id === null && r.stage_key === null)).toBe(true)
    // The file-only message reads as the paperclip, as post_job_comment.
    const rows = await thread({ id: doctor }, job)
    expect(rows[0]).toMatchObject({ body: '📎', file_id: f, stage_key: 'freesimine' })
  })
})

describe('Mark done with a handover', () => {
  it('the next node on the item\'s path gets the handover, its people are told, the file is tagged with the done node', async () => {
    const job = await createFlowJob(CASE())
    const n = await nodes(job)
    const f = await addFile(job)  // a doer adds files with files.write (sql/123); the doctor here
    expect(await handover(jaan, n[1].id, 'Design is in the files; mind the contact on 14', f, [olga])).toBeNull()
    expect((await nodes(job))[1].done).toBe(true)
    const ms = await messagesOn(job)
    expect(ms.map(m => [m.kind, m.job_stage_id, m.stage_key, m.handover_from, m.handover_from_key, m.file_id, m.body])).toEqual([
      ['handover', n[2].id, 'freesimine', n[1].id, 'disain', f, 'Design is in the files; mind the contact on 14'],
    ])
    expect(ms[0].mentions).toEqual([olga])
    expect(await fileStage(f)).toBe(n[1].id)
    expect((await kindsFor(janis, job))).toEqual([
      { kind: 'step_handover', detail: { message: ms[0].id, from_key: 'disain', to_key: 'freesimine', stage: n[2].id } },
    ])
    expect((await kindsFor(olga, job)).map(x => x.detail)).toEqual([{ message: ms[0].id, stage: n[2].id, stage_key: 'freesimine' }])
    expect(await kindsFor(jaan, job)).toEqual([])
    expect(await kindsFor(marta, job)).toEqual([])
    // The flow's own "your turn" still goes.
    const turn = (await db.query(`select 1 from public.notification where user_id = $1 and job_id = $2 and kind = 'stage_reached'`, [janis, job])).rows
    expect(turn.length).toBe(1)
    // The team reads it as a handover; the thread shows where from.
    const [t] = await thread({ id: janis }, job)
    expect(t).toMatchObject({ kind: 'handover', handover_from: n[1].id, handover_from_key: 'disain', stage_key: 'freesimine' })
  })

  // sql/164 (test copy 2026-12-01): Mark done on a combined step clicked again changes nothing.
  it('Mark done twice on a combined step: done once, one handover per next node, one pay line, the same notices', async () => {
    const job = await createFlowJob([
      { stage_key: 'disain', items: ['a', 'b'], people: [anna] },
      { stage_key: 'kihtimine', items: ['a'], people: [marta] },
      { stage_key: 'glasuur', items: ['b'], people: [mari] },
      { stage_key: 'valmis', items: ['a', 'b'], people: [jaan] },
    ])
    const n = await nodes(job)
    const pay = async () => (await db.query<{ n: number }>(
      `select count(*)::int as n from public.job_step_pay where job_stage_id = $1`, [n[0].id])).rows[0]?.n ?? 0
    const notices = async () => (await db.query<{ n: number }>(
      `select count(*)::int as n from public.notification where job_id = $1`, [job])).rows[0].n
    expect(await handover(anna, n[0].id, 'Both designed')).toBeNull()
    const doneAt = (await db.query<{ done_at: string }>(`select done_at from public.job_stage where id = $1`, [n[0].id])).rows[0].done_at
    const once = { messages: (await messagesOn(job)).length, pay: await pay(), notices: await notices() }
    expect(once.messages).toBe(2)
    // Again, with the same note; then the plain Mark done.
    expect(await handover(anna, n[0].id, 'Both designed')).toBeNull()
    expect(await errorAs(db, { id: anna }, `select public.mark_job_node_done($1)`, [n[0].id])).toBeNull()
    expect({ messages: (await messagesOn(job)).length, pay: await pay(), notices: await notices() }).toEqual(once)
    expect((await db.query<{ done_at: string }>(`select done_at from public.job_stage where id = $1`, [n[0].id])).rows[0].done_at).toEqual(doneAt)
    expect((await nodes(job)).filter(x => x.done).map(x => x.id)).toEqual([n[0].id])
  })

  it('a node covering two items hands over to each next node once; a skipped one is passed over', async () => {
    const job = await createFlowJob([
      { stage_key: 'disain', items: ['a', 'b'], people: [anna] },
      { stage_key: 'freesimine', items: ['b'], people: [janis], skipped: true },
      { stage_key: 'kihtimine', items: ['a'], people: [marta] },
      { stage_key: 'glasuur', items: ['b'], people: [mari] },
      { stage_key: 'valmis', items: ['a', 'b'], people: [jaan] },
    ])
    const n = await nodes(job)
    expect(await handover(anna, n[0].id, 'Both designed')).toBeNull()
    const ms = await messagesOn(job)
    expect(ms.map(m => m.job_stage_id).sort()).toEqual([n[2].id, n[3].id].sort())
    expect(ms.every(m => m.kind === 'handover' && m.handover_from === n[0].id && m.file_id === null)).toBe(true)
    expect((await kindsFor(marta, job)).map(x => x.kind)).toEqual(['step_handover'])
    expect((await kindsFor(mari, job)).map(x => x.kind)).toEqual(['step_handover'])
    expect(await kindsFor(janis, job)).toEqual([])
    expect(await kindsFor(jaan, job)).toEqual([])
  })

  it('no note and no file: only marked done, nothing posted; a node already done posts nothing', async () => {
    const job = await createFlowJob(CASE())
    const n = await nodes(job)
    expect(await handover(mari, n[0].id, '  ')).toBeNull()
    expect((await nodes(job))[0].done).toBe(true)
    expect(await messagesOn(job)).toEqual([])
    expect(await handover(mari, n[0].id, 'late note')).toBeNull()
    expect(await messagesOn(job)).toEqual([])
  })

  it('refused by mark_job_node_done (not yours, waiting, a partner): nothing posted, nobody told', async () => {
    const job = await createFlowJob(CASE())
    const n = await nodes(job)
    expect(await handover(marta, n[0].id, 'not mine')).toMatch(/not yours/)
    expect(await handover(marta, n[4].id, 'too early')).toMatch(/waits for an earlier step/)
    expect(await handover(B.workerId, n[0].id, 'partner')).toMatch(/not found/)
    expect(await handover(mari, n[0].id, 'bad mention', null, [B.workerId])).toMatch(/Only members/)
    expect((await nodes(job))[0].done).toBe(false)
    expect(await messagesOn(job)).toEqual([])
    expect(await kindsFor(janis, job)).toEqual([])
  })

  it('the last step: the note stays on the done node itself', async () => {
    const job = await createFlowJob([
      { stage_key: 'disain', items: ['a', 'b'], people: [anna] },
      { stage_key: 'valmis', items: ['a', 'b'], people: [jaan] },
    ])
    const n = await nodes(job)
    expect(await handover(anna, n[0].id, null, null)).toBeNull()
    expect(await handover(jaan, n[1].id, 'Packed, sent with the courier', null, [anna])).toBeNull()
    const ms = await messagesOn(job)
    expect(ms.map(m => [m.kind, m.job_stage_id, m.handover_from, m.stage_key, m.handover_from_key])).toEqual([
      ['handover', n[1].id, n[1].id, 'valmis', 'valmis'],
    ])
    expect((await kindsFor(anna, job)).map(x => x.kind)).toEqual(['mention'])
  })
})

describe('older builds and older messages', () => {
  it('post_job_comment works as before and reads as a Whole job comment', async () => {
    const job = await createFlowJob(CASE())
    const id = (await rowsAs<{ id: string }>(db, { id: doctor }, `select public.post_job_comment($1, 'old build', false) as id`, [job]))[0].id
    const [m] = await thread({ id: doctor }, job)
    expect(m).toMatchObject({ id, body: 'old build', job_stage_id: null, stage_key: null, kind: 'comment', handover_from: null, mentions: [] })
    expect(await errorAs(db, { id: doctor }, `select public.post_job_comment($1, 'with a question', true, null)`, [job])).toBeNull()
  })

  it('a message written straight into the table (as before 160) is a Whole job comment', async () => {
    const job = await createFlowJob(CASE())
    const ch = (await db.query<{ id: string }>(`select public.job_channel($1) as id`, [job])).rows[0].id
    await db.query(`insert into public.messages (channel_id, author_id, body) values ($1, $2, 'legacy')`, [ch, doctor])
    const [m] = await thread({ id: doctor }, job)
    expect(m).toMatchObject({ body: 'legacy', job_stage_id: null, stage_key: null, kind: 'comment', mentions: [] })
  })
})

describe('Edit flow removing a node', () => {
  it('keeps the message with its step key; the thread still tags it', async () => {
    const job = await createFlowJob(CASE())
    const n = await nodes(job)
    const f = await addFile(job)
    const id = await post({ id: doctor }, job, 'Layer with the warmer enamel', { stage: n[3].id, file: f })
    const list = n.filter(x => x.id !== n[3].id)
      .map(x => ({ id: x.id, stage_key: x.stage_key, items: x.items, people: x.people, skipped: x.skipped }))
    expect(await errorAs(db, { id: doctor }, `select public.save_job_flow($1, $2::jsonb)`, [job, JSON.stringify(list)])).toBeNull()
    expect((await nodes(job)).some(x => x.id === n[3].id)).toBe(false)
    const [m] = await thread({ id: doctor }, job)
    expect(m).toMatchObject({ id, job_stage_id: null, stage_key: 'kihtimine', kind: 'comment' })
    expect(await fileStage(f)).toBeNull()
    // Still team only.
    expect(await errorAs(db, { id: A.ownerId },
      `select public.share_job($1, $2, 'lab_work', 'design', array['disain'])`, [job, B.clinicId])).toBeNull()
    expect(await thread({ id: B.workerId }, job)).toEqual([])
  })
})

describe('the helpers are not callable from outside', () => {
  it('neighbours, mentions, the once-notifier', async () => {
    const job = await createFlowJob(CASE())
    const [s] = await nodes(job)
    expect(await errorAs(db, { id: doctor }, `select public.job_node_neighbours($1, true, false)`, [s.id])).toMatch(/permission denied/)
    expect(await errorAs(db, { id: doctor }, `select public.checked_mentions($1, '{}')`, [job])).toMatch(/permission denied/)
    expect(await errorAs(db, { id: doctor },
      `select public.notify_members_once($1, $2, '{}', 'mention', '{}', '{}')`, [A.clinicId, job])).toMatch(/permission denied/)
  })
})

describe('the read-only check (sql/maintenance/check-step-threads.sql)', () => {
  it('runs, finds everything in place and no step message a partner can read', async () => {
    const rows = (await db.query<Record<string, unknown>>(
      readFileSync(join(SQL_DIR, 'maintenance', 'check-step-threads.sql'), 'utf8'))).rows
    const riga = rows.find(r => r.clinic === 'Riga')!
    expect(riga).toMatchObject({ columns_present: true, kinds_allowed: true, reads_steps: true })
    expect(Number(riga.step_functions)).toBe(5)
    expect(Number(riga.step_messages)).toBeGreaterThan(0)
    expect(Number(riga.handovers)).toBeGreaterThan(0)
    expect(Number(riga.messages_node_gone)).toBeGreaterThan(0)
    expect(Number(riga.partner_can_see_step_messages)).toBe(0)
    expect(Number(riga.step_off_job)).toBe(0)
    expect(Number(riga.files_on_steps)).toBeGreaterThan(0)
  })
})
