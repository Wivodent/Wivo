/**
 * A job made from a treatment plan at the scan visit and shared with a
 * partner (docs/PLAN-TREATMENT-PLAN.md 5.9, 8.4, 14): the partner gets the
 * work only. Through everything a partner can read (partner_job_view,
 * partner_jobs(), the plan tables) there is no plan, option, item, step or
 * visit id, no plan title or note, no plan price or deposit, no visit day,
 * and no patient. The doctor's lab note reaches the partner as the job's
 * description, through the identity check: a note naming the patient cannot
 * be shared. Release 4 adds no migration: this runs on 174-178 as written.
 */
import { describe, it, expect, beforeAll } from 'vitest'
import type { PGlite } from '@electric-sql/pglite'
import { freshDb, createTenant, createUser, rowsAs, errorAs, grant, as, type Tenant } from './harness'
import { makeBoard, BOARD_DAYS, type Board } from './planBoard'

let db: PGlite
let A: Tenant  // the clinic: the patient, the plan, the job
let B: Tenant  // the partner lab
let doctor: string
let patient: string
let board: Board
let jobId: string

const NAME = 'Zelinda Quorrington'
const OVERRIDE = '98765.43'   // the plan's price for the e.max (a decimal: no uuid has a dot)
const DEPOSIT = '87654.32'

beforeAll(async () => {
  db = await freshDb()
  A = await createTenant(db, 'Clinic')
  B = await createTenant(db, 'Partner lab')
  doctor = await createUser(db, 'Dr Kask')
  await db.query(`update public.profiles set clinic_id = $1, role = 'worker', org_role = 'doctor' where id = $2`, [A.clinicId, doctor])
  await grant(db, A, doctor, ['treatment_plans.read', 'treatment_plans.write', 'jobs.read', 'jobs.write', 'patients.read'])
  await grant(db, B, B.workerId, ['jobs.read', 'jobs.write'])
  await db.query(`insert into public.partnership (org_a, org_b, status, roles, dpa_reference) values ($1, $2, 'active', array['design'], 'DPA')`,
    [A.clinicId, B.clinicId])
  patient = (await db.query<{ id: string }>(`insert into public.patients (nimi, clinic_id) values ($1, $2) returning id`, [NAME, A.clinicId])).rows[0].id

  // The board's Plan A, accepted (as accept_treatment_plan leaves it), with a plan price and a deposit to look for.
  board = await makeBoard(db, { id: doctor }, A.clinicId, patient, doctor)
  await db.query(`update public.treatment_plan_items set price_override = $2 where id = $1`, [board.items.e21, OVERRIDE])
  await db.exec('begin')
  await db.query(`select set_config('wivo.plan_fn', 'on', true)`)
  await db.query(`update public.treatment_plans set status = 'accepted', deposit = $2, note = 'NOTE-FOR-THE-PATIENT' where id = $1`, [board.plan, DEPOSIT])
  await db.exec('commit')

  // Add Job makes the e.max job from the plan's seed (shared/plan planJobSeed): the work, the shade, the
  // lab note as the description, due the working day before the fit visit at 17:00, a case item with its own id.
  const [job] = await rowsAs<{ id: string }>(db, { id: doctor },
    `insert into public.jobs (clinic_id, patsient, patient_id, kuupaev, status, too, hambad, materjal, varv, kirjeldus, valmis_aeg, work_items)
     values ($1, $2, $3, date '2027-01-04', 'disain', 'Kroon', '21,22', 'Pressed ceramic', 'A2', 'contact light',
             timestamptz '2027-03-25 17:00:00+02', $4) returning id`,
    [A.clinicId, NAME, patient, JSON.stringify([{ id: crypto.randomUUID(), too: 'Kroon', hambad: '21,22', restoration: 'crown', materjal: 'Pressed ceramic', shade: { base: 'A2' } }])])
  jobId = job.id
}, 120_000)

describe('a job made from a plan, shared with a partner (5.9)', () => {
  it('links to the plan, then is shared as always: partial, lab work', async () => {
    const [{ n }] = await rowsAs<{ n: number }>(db, { id: doctor }, `select public.link_plan_job($1, $2) as n`,
      [[board.steps['e21:0'], board.steps['e21:1']], jobId])
    expect(n).toBe(2)
    expect(await errorAs(db, { id: A.ownerId }, `select public.share_job($1, $2, 'lab_work', 'design', array['disain'], null, false, 80)`,
      [jobId, B.clinicId])).toBeNull()
    // A fixed share time: what the partner reads is checked below for the plan's visit days, and the
    // board's first day is a calendar date (planBoard BOARD_DAYS), so nothing here may follow today's date.
    await db.query(`update public.job_share set created_at = timestamptz '2027-01-04 10:00:00+02' where job_id = $1`, [jobId])
    const { rows } = await db.query(`select visibility, case_type from public.job_share where job_id = $1`, [jobId])
    expect(rows).toEqual([{ visibility: 'partial', case_type: 'lab_work' }])
  })

  it('the partner reads the work (teeth, material, shade, the lab note, the due date) and nothing of the plan or the patient', async () => {
    const view = await rowsAs<Record<string, unknown>>(db, { id: B.workerId }, `select * from public.partner_job_view where job_id = $1`, [jobId])
    expect(view).toHaveLength(1)
    const list = await rowsAs<Record<string, unknown>>(db, { id: B.workerId }, `select * from public.partner_jobs()`).catch(() => [])
    const seen = JSON.stringify([view, list]).toLowerCase()
    // The work is there.
    expect(seen).toContain('21,22')
    expect(seen).toContain('contact light')
    expect(JSON.stringify(view)).toContain('"A2"')
    // The plan is not: no id of it, its title, its note, a plan price, the deposit, a visit day; no patient.
    const ids = [board.plan, board.option, ...Object.values(board.items), ...Object.values(board.steps), ...board.visits]
    for (const id of ids) expect(seen, id).not.toContain(id.toLowerCase())
    for (const word of ['lower left and front', 'note-for-the-patient', OVERRIDE, DEPOSIT, ...BOARD_DAYS.filter(d => d !== '2027-03-25'),
      'zelinda', 'quorrington', 'treatment_plan']) {
      expect(seen, word).not.toContain(word.toLowerCase())
    }
  })

  it('no plan table is readable by the partner, and no plan function is callable', async () => {
    for (const table of ['treatment_plans', 'treatment_plan_options', 'treatment_plan_items', 'treatment_plan_snapshots',
      'treatment_plan_visits', 'treatment_plan_steps', 'treatment_plan_payments']) {
      expect(await rowsAs(db, { id: B.workerId }, `select 1 from public.${table}`).catch(() => []), table).toEqual([])
      expect(await rowsAs(db, { id: B.ownerId }, `select 1 from public.${table}`).catch(() => []), table).toEqual([])
    }
    expect(await errorAs(db, { id: B.ownerId }, `select public.link_plan_job($1, $2)`, [[board.steps['e21:0']], jobId])).not.toBeNull()
  })

  it('a lab note naming the patient is refused when the job is shared (the identity check)', async () => {
    const [named] = await rowsAs<{ id: string }>(db, { id: doctor },
      `insert into public.jobs (clinic_id, patsient, patient_id, kuupaev, status, too, hambad, kirjeldus)
       values ($1, $2, $3, current_date, 'disain', 'Kroon', '17', 'for Quorrington, light contacts') returning id`, [A.clinicId, NAME, patient])
    let code: string | null = null
    try {
      await as(db, { id: A.ownerId }, () => db.query(`select public.share_job($1, $2, 'lab_work', 'design', array['disain'], null, false, 80)`, [named.id, B.clinicId]))
    } catch (e) {
      code = (e as { code?: string }).code ?? 'unknown'
    }
    expect(code).toBe('WV001')
    const { rows } = await db.query(`select 1 from public.job_share where job_id = $1`, [named.id])
    expect(rows).toEqual([])
  })
})
