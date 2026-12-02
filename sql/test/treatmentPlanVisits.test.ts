/**
 * sql/177: a plan's visits, steps and payment schedule
 * (docs/PLAN-TREATMENT-PLAN.md 5.5, 8.4). Health data: read with
 * treatment_plans.read, written with treatment_plans.write, nothing for
 * another clinic, a patient login, a password-only session or anon. Each row
 * takes its plan and clinic from its parent; a step goes to a visit of its own
 * option; the links (the booked visit, the job, the invoice) are set only by
 * the functions and may always go back to empty; the freeze covers the three
 * tables; link_plan_job takes only the plan's patient's job of the same clinic.
 */
import { describe, expect, it, beforeAll } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { PGlite } from '@electric-sql/pglite'
import { freshDb, createTenant, createUser, rowsAs, errorAs, grant, SQL_DIR, type Tenant } from './harness'
import { makeBoard, BOARD_DAYS } from './planBoard'

let db: PGlite
let T: Tenant
let other: Tenant
let doctor: string
let secretary: string
let patientLogin: string
let anna: string
let ben: string

async function member(t: Tenant, name: string, orgRole: string, perms: string[]): Promise<string> {
  const id = await createUser(db, name)
  await db.query(`update public.profiles set clinic_id = $1, role = 'worker', org_role = $2 where id = $3`, [t.clinicId, orgRole, id])
  if (perms.length) await grant(db, t, id, perms)
  return id
}
const patient = async (t: Tenant, name: string): Promise<string> =>
  (await db.query<{ id: string }>(`insert into public.patients (nimi, clinic_id) values ($1, $2) returning id`, [name, t.clinicId])).rows[0].id
const job = async (t: Tenant, patientId: string | null): Promise<string> =>
  (await db.query<{ id: string }>(`insert into public.jobs (clinic_id, patsient, kuupaev, patient_id) values ($1, 'X', current_date, $2) returning id`,
    [t.clinicId, patientId])).rows[0].id
/** As the accepting function: the guard lets a function's own write through. */
async function asFunction(sql: string, params: unknown[] = []): Promise<void> {
  await db.exec('begin')
  try {
    await db.query(`select set_config('wivo.plan_fn', 'on', true)`)
    await db.query(sql, params)
    await db.exec('commit')
  } catch (e) {
    await db.exec('rollback')
    throw e
  }
}

beforeAll(async () => {
  db = await freshDb()
  T = await createTenant(db, 'Riga')
  other = await createTenant(db, 'Elsewhere')
  doctor = await member(T, 'Dr Kask', 'doctor', ['treatment_plans.read', 'treatment_plans.write'])
  secretary = await member(T, 'Reception', 'assistant', ['jobs.read', 'network.orders', 'treatment_plans.read'])
  patientLogin = await createUser(db, 'A patient login')
  await db.query(`update public.profiles set clinic_id = $1, role = 'patient', org_role = null where id = $2`, [T.clinicId, patientLogin])
  anna = await patient(T, 'Anna Aavik')
  ben = await patient(T, 'Ben Berg')
}, 120_000)

describe('who reads and writes visits, steps and payments (sql/177)', () => {
  it('the doctor saves the board\'s visits and steps; the secretary reads them', async () => {
    const b = await makeBoard(db, { id: doctor }, T.clinicId, anna, doctor)
    const visits = await rowsAs<{ day: string }>(db, { id: secretary },
      `select to_char(day, 'YYYY-MM-DD') as day from public.treatment_plan_visits where plan_id = $1 order by seq`, [b.plan])
    expect(visits.map(v => v.day)).toEqual(BOARD_DAYS)
    expect(await rowsAs(db, { id: secretary }, `select 1 from public.treatment_plan_steps where plan_id = $1`, [b.plan])).toHaveLength(9)
    // A draft schedule row, as Save draft writes it.
    expect(await errorAs(db, { id: doctor }, `insert into public.treatment_plan_payments (org_id, plan_id, seq, kind, amount) values ($1, $2, 1, 'deposit', 500)`,
      [T.clinicId, b.plan])).toBeNull()
    expect(await rowsAs(db, { id: secretary }, `select 1 from public.treatment_plan_payments where plan_id = $1`, [b.plan])).toHaveLength(1)
  })

  it('the secretary (read only) cannot add, change or delete', async () => {
    const b = await makeBoard(db, { id: doctor }, T.clinicId, anna, doctor)
    expect(await errorAs(db, { id: secretary }, `insert into public.treatment_plan_visits (org_id, plan_id, option_id, day) values ($1, $2, $3, current_date)`,
      [T.clinicId, b.plan, b.option])).not.toBeNull()
    expect(await rowsAs(db, { id: secretary }, `update public.treatment_plan_visits set chair_min = 5 where plan_id = $1 returning 1`, [b.plan])).toEqual([])
    expect(await rowsAs(db, { id: secretary }, `update public.treatment_plan_steps set plan_visit_id = $2 where id = $1 returning 1`, [b.steps['x47:0'], b.visits[3]])).toEqual([])
    expect(await rowsAs(db, { id: secretary }, `delete from public.treatment_plan_visits where plan_id = $1 returning 1`, [b.plan])).toEqual([])
  })

  it('a technician, a patient login, another clinic, a password-only session and anon see nothing and change nothing', async () => {
    const b = await makeBoard(db, { id: doctor }, T.clinicId, anna, doctor)
    for (const actor of [{ id: T.workerId }, { id: patientLogin }, { id: other.ownerId }, { id: other.workerId }, { id: doctor, mfa: false }] as const) {
      for (const table of ['treatment_plan_visits', 'treatment_plan_steps', 'treatment_plan_payments']) {
        expect(await rowsAs(db, actor, `select 1 from public.${table}`).catch(() => []), table).toEqual([])
        expect(await rowsAs(db, actor, `delete from public.${table} where plan_id = $1 returning 1`, [b.plan]).catch(() => []), table).toEqual([])
      }
      expect(await rowsAs(db, actor, `update public.treatment_plan_visits set chair_min = 5 where plan_id = $1 returning 1`, [b.plan]).catch(() => [])).toEqual([])
    }
    for (const table of ['treatment_plan_visits', 'treatment_plan_steps', 'treatment_plan_payments']) {
      expect(await errorAs(db, 'anon', `select 1 from public.${table}`), table).not.toBeNull()
    }
  })

  it('another clinic cannot hang a visit, a step or a payment on this clinic\'s plan', async () => {
    const b = await makeBoard(db, { id: doctor }, T.clinicId, anna, doctor)
    expect(await errorAs(db, { id: other.ownerId }, `insert into public.treatment_plan_visits (org_id, plan_id, option_id, day) values ($1, $2, $3, current_date)`,
      [other.clinicId, b.plan, b.option])).not.toBeNull()
    expect(await errorAs(db, { id: other.ownerId }, `insert into public.treatment_plan_steps (org_id, plan_id, item_id, step_no) values ($1, $2, $3, 9)`,
      [other.clinicId, b.plan, b.items.x47])).not.toBeNull()
    expect(await errorAs(db, { id: other.ownerId }, `insert into public.treatment_plan_payments (org_id, plan_id, seq, kind, amount) values ($1, $2, 1, 'visit', 1)`,
      [other.clinicId, b.plan])).not.toBeNull()
  })
})

describe('the rules of the rows (sql/177)', () => {
  it('a visit and a step take their parent\'s plan and clinic, whatever the app sent', async () => {
    const a = await makeBoard(db, { id: doctor }, T.clinicId, anna, doctor)
    const b = await makeBoard(db, { id: doctor }, T.clinicId, anna, doctor)
    const [v] = await rowsAs<{ plan_id: string }>(db, { id: doctor },
      `insert into public.treatment_plan_visits (org_id, plan_id, option_id, day) values ($1, $2, $3, current_date) returning plan_id`, [T.clinicId, b.plan, a.option])
    expect(v.plan_id).toBe(a.plan)
    const [s] = await rowsAs<{ plan_id: string }>(db, { id: doctor },
      `insert into public.treatment_plan_steps (org_id, plan_id, item_id, step_no) values ($1, $2, $3, 7) returning plan_id`, [T.clinicId, b.plan, a.items.x47])
    expect(s.plan_id).toBe(a.plan)
  })

  it('a step goes to a visit of its own option only; a payment to a visit of its own plan', async () => {
    const a = await makeBoard(db, { id: doctor }, T.clinicId, anna, doctor)
    const b = await makeBoard(db, { id: doctor }, T.clinicId, anna, doctor)
    expect(await errorAs(db, { id: doctor }, `update public.treatment_plan_steps set plan_visit_id = $2 where id = $1`, [a.steps['x47:0'], b.visits[0]]))
      .toMatch(/visit of its own option/)
    expect(await errorAs(db, { id: doctor }, `insert into public.treatment_plan_payments (org_id, plan_id, seq, kind, amount, plan_visit_id) values ($1, $2, 1, 'visit', 1, $3)`,
      [T.clinicId, a.plan, b.visits[0]])).toMatch(/visit of its own plan/)
    // Moving a chip between visits of the same option is the doctor's.
    expect(await errorAs(db, { id: doctor }, `update public.treatment_plan_steps set plan_visit_id = $2 where id = $1`, [a.steps['e21:1'], a.visits[2]])).toBeNull()
    // One row per item and step.
    expect(await errorAs(db, { id: doctor }, `insert into public.treatment_plan_steps (org_id, plan_id, item_id, step_no) values ($1, $2, $3, 0)`,
      [T.clinicId, a.plan, a.items.x47])).toMatch(/duplicate|unique/)
  })

  it('a time sets the day, in the clinic\'s own clock', async () => {
    const b = await makeBoard(db, { id: doctor }, T.clinicId, anna, doctor, false)
    // 23:30 UTC on 14 Dec is 01:30 on 15 Dec in Tallinn.
    const [r] = await rowsAs<{ day: string }>(db, { id: doctor },
      `update public.treatment_plan_visits set start = '2026-12-14T23:30:00Z' where id = $1 returning to_char(day, 'YYYY-MM-DD') as day`, [b.visits[0]])
    expect(r.day).toBe('2026-12-15')
  })

  it('the app never sets a link: the booked visit, the job, the invoice', async () => {
    const b = await makeBoard(db, { id: doctor }, T.clinicId, anna, doctor)
    const visit = (await db.query<{ id: string }>(`insert into public.visits (clinic_id, patient_id, patsient, algus) values ($1, $2, 'Anna', now()) returning id`,
      [T.clinicId, anna])).rows[0].id
    const j = await job(T, anna)
    const inv = (await db.query<{ id: string }>(`insert into public.invoices (clinic_id, patsient) values ($1, 'Anna') returning id`, [T.clinicId])).rows[0].id
    expect(await errorAs(db, { id: doctor }, `update public.treatment_plan_visits set visit_id = $2 where id = $1`, [b.visits[0], visit])).toMatch(/only by accepting/)
    expect(await errorAs(db, { id: doctor }, `update public.treatment_plan_steps set job_id = $2 where id = $1`, [b.steps['b35:0'], j])).toMatch(/only when the job is made/)
    expect(await errorAs(db, { id: doctor }, `insert into public.treatment_plan_payments (org_id, plan_id, seq, kind, amount, invoice_id) values ($1, $2, 1, 'deposit', 500, $3)`,
      [T.clinicId, b.plan, inv])).toMatch(/invoiced only through the plan/)
  })
})

describe('the freeze covers visits, steps and payments (sql/177)', () => {
  it('after accepting nothing changes but the links, which the functions set and anyone may empty', async () => {
    const b = await makeBoard(db, { id: doctor }, T.clinicId, anna, doctor)
    await rowsAs(db, { id: doctor }, `insert into public.treatment_plan_payments (org_id, plan_id, seq, kind, amount) values ($1, $2, 1, 'deposit', 500)`, [T.clinicId, b.plan])
    await asFunction(`update public.treatment_plans set status = 'accepted', accepted_at = now() where id = $1`, [b.plan])
    for (const sql of [
      [`update public.treatment_plan_visits set chair_min = 5 where id = $1`, b.visits[0]],
      [`update public.treatment_plan_visits set start = now() where id = $1`, b.visits[0]],
      [`delete from public.treatment_plan_visits where id = $1`, b.visits[0]],
      [`update public.treatment_plan_steps set plan_visit_id = null where id = $1`, b.steps['x47:0']],
      [`delete from public.treatment_plan_steps where id = $1`, b.steps['x47:0']],
      [`update public.treatment_plan_payments set amount = 1 where plan_id = $1`, b.plan],
      [`delete from public.treatment_plan_payments where plan_id = $1`, b.plan],
    ] as const) {
      expect(await errorAs(db, { id: doctor }, sql[0], [sql[1]]), sql[0]).toMatch(/can no longer be changed/)
    }
    expect(await errorAs(db, { id: doctor }, `insert into public.treatment_plan_visits (org_id, plan_id, option_id, day) values ($1, $2, $3, current_date)`,
      [T.clinicId, b.plan, b.option])).toMatch(/can no longer be changed/)

    // A function books the visit; deleting the booking empties the link (on delete set null), with no function.
    const visit = (await db.query<{ id: string }>(`insert into public.visits (clinic_id, patient_id, patsient, algus) values ($1, $2, 'Anna', now()) returning id`,
      [T.clinicId, anna])).rows[0].id
    expect(await errorAs(db, { id: doctor }, `update public.treatment_plan_visits set visit_id = $2 where id = $1`, [b.visits[0], visit])).toMatch(/can no longer be changed/)
    await asFunction(`update public.treatment_plan_visits set visit_id = $2 where id = $1`, [b.visits[0], visit])
    await db.query(`delete from public.visits where id = $1`, [visit])
    const { rows: [v] } = await db.query<{ visit_id: string | null }>(`select visit_id from public.treatment_plan_visits where id = $1`, [b.visits[0]])
    expect(v.visit_id).toBeNull()
  })

  it('deleting the patient deletes the visits, steps and payments of an accepted plan too', async () => {
    const gone = await patient(T, 'Leaves')
    const b = await makeBoard(db, { id: doctor }, T.clinicId, gone, doctor)
    await rowsAs(db, { id: doctor }, `insert into public.treatment_plan_payments (org_id, plan_id, seq, kind, amount, plan_visit_id) values ($1, $2, 1, 'visit', 5, $3)`,
      [T.clinicId, b.plan, b.visits[0]])
    await asFunction(`update public.treatment_plans set status = 'accepted' where id = $1`, [b.plan])
    await db.query(`delete from public.patients where id = $1`, [gone])
    for (const table of ['treatment_plan_visits', 'treatment_plan_steps', 'treatment_plan_payments']) {
      expect((await db.query(`select 1 from public.${table} where plan_id = $1`, [b.plan])).rows, table).toEqual([])
    }
  })
})

describe('link_plan_job (sql/177)', () => {
  it('links the scan visit\'s steps to the plan\'s patient\'s job, and nothing else', async () => {
    const b = await makeBoard(db, { id: doctor }, T.clinicId, anna, doctor)
    const steps = [b.steps['b35:0'], b.steps['b35:1']]
    const mine = await job(T, anna)
    // Not yet accepted.
    expect(await errorAs(db, { id: doctor }, `select public.link_plan_job($1, $2)`, [steps, mine])).toMatch(/accepted plan/)
    await asFunction(`update public.treatment_plans set status = 'accepted' where id = $1`, [b.plan])
    // Another patient's job, another clinic's job, no job at all.
    expect(await errorAs(db, { id: doctor }, `select public.link_plan_job($1, $2)`, [steps, await job(T, ben)])).toMatch(/another patient/)
    const theirs = await patient(other, 'Elsewhere patient')
    expect(await errorAs(db, { id: doctor }, `select public.link_plan_job($1, $2)`, [steps, await job(other, theirs)])).toMatch(/not this clinic/)
    expect(await errorAs(db, { id: doctor }, `select public.link_plan_job($1, $2)`, [steps, await job(T, null)])).toMatch(/another patient/)
    // Steps of two plans, the secretary, another clinic, a password-only session, anon.
    const c = await makeBoard(db, { id: doctor }, T.clinicId, anna, doctor)
    expect(await errorAs(db, { id: doctor }, `select public.link_plan_job($1, $2)`, [[steps[0], c.steps['b35:0']], mine])).toMatch(/one plan/)
    expect(await errorAs(db, { id: secretary }, `select public.link_plan_job($1, $2)`, [steps, mine])).toMatch(/No such treatment plan/)
    expect(await errorAs(db, { id: other.ownerId }, `select public.link_plan_job($1, $2)`, [steps, mine])).toMatch(/No such treatment plan/)
    expect(await errorAs(db, { id: doctor, mfa: false }, `select public.link_plan_job($1, $2)`, [steps, mine])).not.toBeNull()
    expect(await errorAs(db, 'anon', `select public.link_plan_job($1, $2)`, [steps, mine])).toMatch(/permission denied/)

    const [{ n }] = await rowsAs<{ n: number }>(db, { id: doctor }, `select public.link_plan_job($1, $2) as n`, [steps, mine])
    expect(n).toBe(2)
    const { rows } = await db.query<{ job_id: string }>(`select job_id from public.treatment_plan_steps where id = any($1)`, [steps])
    expect(rows.every(r => r.job_id === mine)).toBe(true)
    const { rows: audit } = await db.query<{ action: string; detail: Record<string, unknown> }>(
      `select action, detail from public.audit_log where object = $1`, [`treatment_plan:${b.plan}`])
    expect(audit.map(a => a.action)).toContain('link_jobs')
  })
})

describe('the read-only check (sql/maintenance/check-treatment-plan-visits.sql)', () => {
  it('passes on a migrated database, and sql/175\'s still does', async () => {
    for (const file of ['check-treatment-plan-visits.sql', 'check-treatment-plans.sql']) {
      const rows = (await db.query<{ check: string; ok: boolean }>(readFileSync(join(SQL_DIR, 'maintenance', file), 'utf8'))).rows
      expect(rows.filter(r => !r.ok), file).toEqual([])
    }
  })
})
