/**
 * sql/212: a job's step has exactly one doer (2.5.0). Several people from a
 * template, the clinic's defaults or an older app are the step's possible
 * doers, never its doers: step pay splits a step equally among its people.
 */
import { describe, it, expect, beforeAll } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { PGlite } from '@electric-sql/pglite'
import { freshDb, createTenant, createUser, rowsAs, errorAs, grant, SQL_DIR, type Tenant } from './harness'

let db: PGlite
let A: Tenant
let doctor: string
let ann: string
let ben: string
let tpl: string

const STAGES = ['disain', 'printimine', 'valmis']
const ITEMS = [{ id: 'a', too: 'Kroon', hambad: '11,21' }]

beforeAll(async () => {
  db = await freshDb()
  A = await createTenant(db, 'Riga')
  await db.query(`insert into public.clinic_settings (clinic_id, pipeline_stages) values ($1, $2)
                  on conflict (clinic_id) do update set pipeline_stages = excluded.pipeline_stages`,
    [A.clinicId, JSON.stringify(STAGES.map(key => ({ key, label: key })))])
  doctor = await createUser(db, 'Dr Ozola')
  ann = await createUser(db, 'Ann')
  ben = await createUser(db, 'Ben')
  for (const p of [doctor, ann, ben]) {
    await db.query(`update public.profiles set clinic_id = $1, role = 'worker' where id = $2`, [A.clinicId, p])
    await grant(db, A, p, ['jobs.read', 'jobs.write'])
  }
  tpl = (await db.query<{ id: string }>(`insert into public.workflow_template (org_id, name) values ($1, 'T') returning id`, [A.clinicId])).rows[0].id
  const ids: string[] = []
  for (const [i, key] of STAGES.entries()) {
    ids.push((await db.query<{ id: string }>(`insert into public.workflow_template_stage (org_id, template_id, stage_key, position) values ($1, $2, $3, $4) returning id`,
      [A.clinicId, tpl, key, i])).rows[0].id)
  }
  // Design: two possible people; printing: one.
  for (const [stage, p] of [[ids[0], ann], [ids[0], ben], [ids[1], ann]] as const) {
    await db.query(`insert into public.workflow_template_stage_person (org_id, template_stage_id, profile_id) values ($1, $2, $3)`, [A.clinicId, stage, p])
  }
}, 120_000)

const stepsOf = async (job: string) => (await db.query<{ stage_key: string; possible: string[] | null; people: string[] }>(
  `select s.stage_key, s.possible_people as possible,
          coalesce((select array_agg(p.profile_id order by p.profile_id) from public.job_stage_person p where p.job_stage_id = s.id), '{}') as people
     from public.job_stage s where s.job_id = $1 order by s.position`, [job])).rows
const sorted = (...x: string[]) => [...x].sort()

describe('a new job\'s step has one doer', () => {
  it('from the template: one person is the doer; two are possible doers and the step is open', async () => {
    const [{ id }] = await rowsAs<{ id: string }>(db, { id: doctor }, `select * from public.create_job($1::jsonb, '{}'::jsonb)`,
      [JSON.stringify({ patsient: 'P', template_id: tpl, status: 'disain' })])
    const steps = await stepsOf(id)
    expect(steps.find(s => s.stage_key === 'disain')).toMatchObject({ possible: sorted(ann, ben), people: [] })
    expect(steps.find(s => s.stage_key === 'printimine')).toMatchObject({ possible: null, people: [ann] })
  })

  it('from Add Job\'s flow: its doer and its possible doers; several doers from an older app become possible doers', async () => {
    const flow = [
      { stage_key: 'disain', items: ['a'], people: [ann], candidates: [ann, ben] },
      { stage_key: 'printimine', items: ['a'], people: [ann, ben] },
      { stage_key: 'valmis', items: ['a'] },
    ]
    const [{ id }] = await rowsAs<{ id: string }>(db, { id: doctor }, `select * from public.create_job($1::jsonb, '{}'::jsonb, $2::jsonb)`,
      [JSON.stringify({ patsient: 'P', template_id: tpl, work_items: ITEMS }), JSON.stringify(flow)])
    expect(await stepsOf(id)).toEqual([
      { stage_key: 'disain', possible: sorted(ann, ben), people: [ann] },
      { stage_key: 'printimine', possible: sorted(ann, ben), people: [] },
      { stage_key: 'valmis', possible: null, people: [] },
    ])
  })

  it('a possible doer must be a member of the clinic', async () => {
    const stranger = await createUser(db, 'Stranger')
    const flow = [{ stage_key: 'disain', items: ['a'], people: [], candidates: [stranger] }, { stage_key: 'valmis', items: ['a'] }]
    expect(await errorAs(db, { id: doctor }, `select * from public.create_job($1::jsonb, '{}'::jsonb, $2::jsonb)`,
      [JSON.stringify({ patsient: 'P', template_id: tpl, work_items: ITEMS }), JSON.stringify(flow)])).toMatch(/Only members/)
  })
})

describe('a second person is never added to a step', () => {
  it('set_job_node_people with two is refused; one replaces the other', async () => {
    const flow = [{ stage_key: 'disain', items: ['a'], people: [ann] }, { stage_key: 'valmis', items: ['a'] }]
    const [{ id }] = await rowsAs<{ id: string }>(db, { id: doctor }, `select * from public.create_job($1::jsonb, '{}'::jsonb, $2::jsonb)`,
      [JSON.stringify({ patsient: 'P', template_id: tpl, work_items: ITEMS, ordered_by: doctor }), JSON.stringify(flow)])
    const [{ sid }] = (await db.query<{ sid: string }>(`select id as sid from public.job_stage where job_id = $1 and stage_key = 'disain'`, [id])).rows
    expect(await errorAs(db, { id: A.ownerId }, `select public.set_job_node_people($1, $2::uuid[])`, [sid, [ann, ben]])).toMatch(/one doer/)
    expect(await errorAs(db, { id: A.ownerId }, `select public.set_job_node_people($1, $2::uuid[])`, [sid, [ben]])).toBeNull()
    expect((await stepsOf(id))[0].people).toEqual([ben])
  })
})

describe('the read-only check', () => {
  it('is ok on every row', async () => {
    const rows = (await db.query<{ check: string; ok: boolean }>(
      readFileSync(join(SQL_DIR, 'maintenance', 'check-one-doer.sql'), 'utf8'))).rows
    expect(rows.filter(r => r.ok === false)).toEqual([])
    expect(rows.length).toBe(6)
  })
})
