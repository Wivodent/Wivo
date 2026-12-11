/**
 * sql/155: work steps paid from the clinic's table (docs/WORK-STEPS-PLAN.md).
 *
 * The worked examples of §4 (Dentiks' layered crown 13–11: 132 €; Milling
 * skipped: 117 €), the redo rule, the payee chain, the split, rush, the
 * snapshot (a step done before the table never pays; since sql/208 one not
 * done yet is decided again when a rate changes), exceptions, per-job rates, the
 * payroll manager's corrections and their freeze, who may read lines, and
 * Convert to step.
 */
import { describe, it, expect, beforeAll } from 'vitest'
import type { PGlite } from '@electric-sql/pglite'
import { freshDb, createTenant, createUser, rowsAs, errorAs, grant, type Tenant } from './harness'
import { stepAmount, type StepRate, type StepUnit } from '../../shared/workflow/stepPay'

let db: PGlite
let A: Tenant
let B: Tenant
let doctor: string
let anna: string
let janis: string
let marta: string
let tpl: string

const STAGES = ['disain', 'freesimine', 'kihtimine', 'glasuur', 'valmis']
const CROWN = 'Crown, layered zirconia'

async function member(d: PGlite, t: Tenant, name: string, perms: string[]): Promise<string> {
  const id = await createUser(d, name)
  await d.query(`update public.profiles set clinic_id = $1, role = 'worker' where id = $2`, [t.clinicId, id])
  await grant(d, t, id, perms)
  return id
}

async function makeTemplate(d: PGlite, t: Tenant, name: string, stages: { key: string; people?: string[] }[]): Promise<string> {
  const id = (await d.query<{ id: string }>(
    `insert into public.workflow_template (org_id, name) values ($1, $2) returning id`, [t.clinicId, name])).rows[0].id
  for (const [i, s] of stages.entries()) {
    const sid = (await d.query<{ id: string }>(
      `insert into public.workflow_template_stage (org_id, template_id, stage_key, position) values ($1, $2, $3, $4) returning id`,
      [t.clinicId, id, s.key, i])).rows[0].id
    for (const p of s.people ?? []) {
      await d.query(`insert into public.workflow_template_stage_person (template_stage_id, profile_id, org_id) values ($1, $2, $3)`,
        [sid, p, t.clinicId])
    }
  }
  return id
}

async function rate(stage: string, amount: number, opts: { workType?: string | null; unit?: string; profile?: string | null; org?: string } = {}) {
  await db.query(
    `insert into public.step_rate (org_id, stage_key, work_type, profile_id, unit, amount) values ($1, $2, $3, $4, $5, $6)
     on conflict (org_id, stage_key, lower(btrim(coalesce(work_type, ''))), coalesce(profile_id, '00000000-0000-0000-0000-000000000000'::uuid))
     do update set amount = excluded.amount, unit = excluded.unit`,
    [opts.org ?? A.clinicId, stage, opts.workType ?? null, opts.profile ?? null, opts.unit ?? 'tooth', amount])
}

const createJob = async (job: Record<string, unknown>) =>
  (await rowsAs<{ id: string }>(db, { id: doctor },
    `select * from public.create_job($1::jsonb, '{}'::jsonb)`, [JSON.stringify({ patsient: 'P', template_id: tpl, ...job })]))[0].id

const crownJob = (extra: Record<string, unknown> = {}) =>
  createJob({ work_items: [{ id: 'a', too: CROWN, hambad: '13,12,11' }], ...extra })

const move = (job: string, to: string, actor = A.ownerId) =>
  rowsAs(db, { id: actor }, `select public.move_job_stage($1, $2)`, [job, to])

async function lines(job: string): Promise<{ profile_id: string; stage_key: string; amount: number; round: number; qty: number; rate: number; unit: string }[]> {
  return (await db.query<{ profile_id: string; stage_key: string; amount: string; round: number; qty: string; rate: string; unit: string }>(
    `select profile_id, stage_key, amount, round, qty, rate, unit from public.job_step_pay
      where job_id = $1 and voided_at is null order by created_at, stage_key, profile_id`, [job])).rows
    .map(r => ({ ...r, amount: Number(r.amount), qty: Number(r.qty), rate: Number(r.rate) }))
}

const total = (ls: { amount: number }[]) => Math.round(ls.reduce((s, l) => s + l.amount, 0) * 100) / 100

beforeAll(async () => {
  db = await freshDb()
  A = await createTenant(db, 'Riga')
  B = await createTenant(db, 'Elsewhere')
  await db.query(`insert into public.clinic_settings (clinic_id, pipeline_stages) values ($1, $2)
                  on conflict (clinic_id) do update set pipeline_stages = excluded.pipeline_stages`,
    [A.clinicId, JSON.stringify(STAGES.map(key => ({ key, label: key })))])
  doctor = await member(db, A, 'Dr Ozola', ['jobs.read', 'jobs.write'])
  anna = await member(db, A, 'Anna', ['stock.read'])
  janis = await member(db, A, 'Janis', ['stock.read'])
  marta = await member(db, A, 'Marta', ['stock.read'])
  tpl = await makeTemplate(db, A, 'Crown, layered', [
    { key: 'disain', people: [anna] },
    { key: 'freesimine', people: [janis] },
    { key: 'kihtimine', people: [marta] },
    { key: 'glasuur', people: [marta] },
    { key: 'valmis' },
  ])
}, 120_000)

describe('no table rates: nothing changes', () => {
  it('a job moved all the way through makes no step line and no stage is step-paid', async () => {
    const j = await crownJob()
    for (const s of STAGES.slice(1)) await move(j, s)
    expect(await lines(j)).toEqual([])
    const paid = (await db.query(`select 1 from public.job_stage where job_id = $1 and step_pay`, [j])).rows
    expect(paid).toEqual([])
  })
})

describe('Dentiks: crown 13–11, Design → Milling → Layering → Glazing', () => {
  let before: string
  beforeAll(async () => {
    // A job made BEFORE the table exists, its design already done then.
    before = await crownJob()
    await move(before, 'freesimine')
    await rate('disain', 8)
    await rate('freesimine', 5)
    await rate('kihtimine', 25, { workType: CROWN })
    await rate('glasuur', 6)
  })

  it('the snapshot: a new job\'s rated steps are step-paid, the last step is not', async () => {
    const j = await crownJob()
    const rows = (await db.query<{ stage_key: string; step_pay: boolean }>(
      `select stage_key, step_pay from public.job_stage where job_id = $1 order by position`, [j])).rows
    expect(Object.fromEntries(rows.map(r => [r.stage_key, r.step_pay]))).toEqual({
      disain: true, freesimine: true, kihtimine: true, glasuur: true, valmis: false,
    })
  })

  it('pays 24 + 15 + 75 + 18 = 132 €, each to the step\'s person', async () => {
    const j = await crownJob()
    for (const s of STAGES.slice(1)) await move(j, s)
    const ls = await lines(j)
    expect(ls.map(l => [l.stage_key, l.profile_id, l.amount])).toEqual([
      ['disain', anna, 24], ['freesimine', janis, 15], ['kihtimine', marta, 75], ['glasuur', marta, 18],
    ])
    expect(total(ls)).toBe(132)
    expect(ls.find(l => l.stage_key === 'kihtimine')).toMatchObject({ unit: 'tooth', qty: 3, rate: 25 })
  })

  it('a job made before the table: the steps not done then pay by step (sql/208), the done one does not', async () => {
    for (const s of STAGES.slice(2)) await move(before, s)
    expect((await lines(before)).map(l => [l.stage_key, l.amount])).toEqual([['freesimine', 15], ['kihtimine', 75], ['glasuur', 18]])
  })

  it('Milling skipped: nothing for it, 117 € in all', async () => {
    const j = await crownJob()
    await rowsAs(db, { id: A.ownerId }, `select public.set_job_stage_skipped($1, 'freesimine', true)`, [j])
    for (const s of ['kihtimine', 'glasuur', 'valmis']) await move(j, s)
    const ls = await lines(j)
    expect(ls.some(l => l.stage_key === 'freesimine')).toBe(false)
    expect(total(ls)).toBe(117)
  })

  it('a redo after going back pays once; with "pay again on redo" it pays round 2', async () => {
    const j = await crownJob()
    for (const s of ['freesimine', 'kihtimine', 'glasuur']) await move(j, s)
    await move(j, 'kihtimine')   // back: Layering's mark is cleared
    await move(j, 'glasuur')     // done again
    expect((await lines(j)).filter(l => l.stage_key === 'kihtimine').map(l => l.round)).toEqual([1])

    await db.query(`insert into public.step_pay_setting (org_id, stage_key, pay_on_redo) values ($1, 'kihtimine', true)`, [A.clinicId])
    await move(j, 'kihtimine')
    await move(j, 'glasuur')
    expect((await lines(j)).filter(l => l.stage_key === 'kihtimine').map(l => [l.round, l.amount])).toEqual([[1, 75], [2, 75]])
    await db.query(`delete from public.step_pay_setting where org_id = $1`, [A.clinicId])
  })

  it('a later change to the table leaves a made line as it was', async () => {
    const j = await crownJob()
    await move(j, 'freesimine')
    await rate('disain', 10)
    expect((await lines(j))[0]).toMatchObject({ stage_key: 'disain', amount: 24 })
    await rate('disain', 8)
  })

  it('a person\'s exception beats the table', async () => {
    await rate('disain', 10, { workType: CROWN, profile: anna })
    const j = await crownJob()
    await move(j, 'freesimine')
    expect((await lines(j))[0]).toMatchObject({ profile_id: anna, amount: 30 })
    await db.query(`delete from public.step_rate where profile_id = $1`, [anna])
  })

  it('a rush job: times the person\'s rush factor', async () => {
    await db.query(`update public.profiles set kiirtoo_kordaja = 1.5 where id = $1`, [anna])
    const j = await crownJob({ kiirtoo: true })
    await move(j, 'freesimine')
    expect((await lines(j))[0]).toMatchObject({ profile_id: anna, amount: 36 })
    await db.query(`update public.profiles set kiirtoo_kordaja = null where id = $1`, [anna])
  })

  it('two people on a step (one from before sql/212, which keeps them) split it equally in cents', async () => {
    const j = await crownJob({ work_items: [{ id: 'a', too: CROWN, hambad: '13' }] })
    const st = (await db.query<{ id: string }>(`select id from public.job_stage where job_id = $1 and stage_key = 'disain'`, [j])).rows[0].id
    // Since 212 a second person is refused; a step that had two before keeps them.
    await db.exec(`alter table public.job_stage_person disable trigger job_stage_person_one_doer`)
    await db.query(`insert into public.job_stage_person (job_stage_id, profile_id, org_id) values ($1, $2, $3)`, [st, janis, A.clinicId])
    await db.exec(`alter table public.job_stage_person enable trigger job_stage_person_one_doer`)
    await rate('disain', 8.01)
    await move(j, 'freesimine')
    const ls = (await lines(j)).filter(l => l.stage_key === 'disain')
    expect(ls.map(l => l.amount).sort()).toEqual([4, 4.01])
    expect(total(ls)).toBe(8.01)
    await rate('disain', 8)
  })
})

describe('who a step pays, and "Mark step done"', () => {
  let open: string
  beforeAll(async () => {
    open = await makeTemplate(db, A, 'Nobody named', [{ key: 'disain' }, { key: 'freesimine' }, { key: 'valmis' }])
  })

  it('nobody on the step: whoever pressed Started', async () => {
    const j = await createJob({ template_id: open, work_items: [{ id: 'a', too: CROWN, hambad: '11' }] })
    await rowsAs(db, { id: doctor }, `select public.start_job_stage($1)`, [j])
    await move(j, 'freesimine', doctor)
    expect((await lines(j))[0]).toMatchObject({ profile_id: doctor, amount: 8 })
  })

  it('nobody, and nobody started: whoever marked it done', async () => {
    const j = await createJob({ template_id: open, work_items: [{ id: 'a', too: CROWN, hambad: '11' }] })
    await rowsAs(db, { id: doctor }, `select public.mark_job_stage_done($1)`, [j])
    expect((await lines(j))[0]).toMatchObject({ profile_id: doctor })
  })

  it('a step marked done by its doer keeps its doer when someone else moves the job on', async () => {
    const j = await crownJob()
    await rowsAs(db, { id: anna }, `select public.mark_job_stage_done($1)`, [j])
    await move(j, 'freesimine', A.ownerId)
    const done = (await db.query<{ done_by: string }>(
      `select done_by from public.job_stage where job_id = $1 and stage_key = 'disain'`, [j])).rows[0]
    expect(done.done_by).toBe(anna)
    expect((await lines(j)).filter(l => l.stage_key === 'disain')).toHaveLength(1)
  })

  it('only the step\'s people (or the owner) may mark it done', async () => {
    const j = await crownJob()
    expect(await errorAs(db, { id: janis }, `select public.mark_job_stage_done($1)`, [j])).toMatch(/not yours/)
  })
})

describe('units', () => {
  it('a per-job rate is paid once for the step: the highest among the items', async () => {
    const t = await makeTemplate(db, A, 'Guards', [{ key: 'disain', people: [anna] }, { key: 'valmis' }])
    await rate('disain', 20, { workType: 'Night guard', unit: 'job' })
    await rate('disain', 30, { workType: 'Splint', unit: 'job' })
    const j = await createJob({ template_id: t, work_items: [{ id: 'a', too: 'Night guard', hambad: '' }, { id: 'b', too: 'Splint', hambad: '' }] })
    await move(j, 'valmis')
    expect((await lines(j))[0]).toMatchObject({ unit: 'job', qty: 1, amount: 30 })
  })
})

describe('the payroll manager\'s corrections, and the freeze', () => {
  let j: string
  let line: string
  beforeAll(async () => {
    j = await crownJob()
    await move(j, 'freesimine')
    line = (await db.query<{ id: string }>(`select id from public.job_step_pay where job_id = $1`, [j])).rows[0].id
  })

  it('a worker cannot change lines', async () => {
    expect(await errorAs(db, { id: anna }, `select public.void_step_pay($1, 'x')`, [line])).toMatch(/permission/)
  })

  it('reassign, then void with a reason, then add one by hand', async () => {
    await rowsAs(db, { id: A.ownerId }, `select public.reassign_step_pay($1, $2)`, [line, janis])
    expect((await lines(j))[0]).toMatchObject({ profile_id: janis })
    expect(await errorAs(db, { id: A.ownerId }, `select public.void_step_pay($1, '')`, [line])).toMatch(/reason/)
    await rowsAs(db, { id: A.ownerId }, `select public.void_step_pay($1, 'Job cancelled')`, [line])
    expect(await lines(j)).toEqual([])
    await rowsAs(db, { id: A.ownerId }, `select public.add_step_pay($1, 'disain', $2, 12, 'Redo paid')`, [j, anna])
    expect(await lines(j)).toMatchObject([{ profile_id: anna, amount: 12 }])
  })

  it('a line in a payout is frozen', async () => {
    const id = (await db.query<{ id: string }>(`select id from public.job_step_pay where job_id = $1 and voided_at is null`, [j])).rows[0].id
    const payout = (await db.query<{ id: string }>(
      `insert into public.worker_payouts (clinic_id, profile_id, period_start, period_end, total) values ($1, $2, '2026-11-01', '2026-11-30', 12) returning id`,
      [A.clinicId, anna])).rows[0].id
    await db.query(`insert into public.worker_payout_lines (payout_id, job_id, kind, description, amount, line_key) values ($1, $2, 'too', 'x', 12, $3)`,
      [payout, j, `step:${id}`])
    expect(await errorAs(db, { id: A.ownerId }, `select public.void_step_pay($1, 'x')`, [id])).toMatch(/payout/)
    expect(await errorAs(db, { id: A.ownerId }, `select public.reassign_step_pay($1, $2)`, [id, marta])).toMatch(/payout/)
    const seen = await rowsAs<{ frozen: boolean }>(db, { id: A.ownerId }, `select frozen from public.my_step_pay_lines() where id = $1`, [id])
    expect(seen[0].frozen).toBe(true)
  })
})

describe('who reads lines and rates', () => {
  it('a worker sees only their own lines; the owner all; another clinic nothing', async () => {
    const j = await crownJob()
    await move(j, 'freesimine')
    await move(j, 'kihtimine')
    const mine = await rowsAs<{ profile_id: string }>(db, { id: anna }, `select profile_id from public.my_step_pay_lines() where job_id = $1`, [j])
    expect(mine.map(r => r.profile_id)).toEqual([anna])
    const direct = await rowsAs<{ profile_id: string }>(db, { id: janis }, `select profile_id from public.job_step_pay where job_id = $1`, [j])
    expect(direct.map(r => r.profile_id)).toEqual([janis])
    const all = await rowsAs(db, { id: A.ownerId }, `select 1 from public.my_step_pay_lines() where job_id = $1`, [j])
    expect(all).toHaveLength(2)
    expect(await rowsAs(db, { id: B.ownerId }, `select 1 from public.job_step_pay where job_id = $1`, [j])).toEqual([])
    expect(await rowsAs(db, { id: B.ownerId }, `select 1 from public.my_step_pay_lines() where job_id = $1`, [j])).toEqual([])
  })

  it('a worker cannot write the table; the clinic\'s table is not theirs to read', async () => {
    expect(await errorAs(db, { id: anna },
      `insert into public.step_rate (org_id, stage_key, unit, amount) values ($1, 'disain', 'tooth', 99)`, [A.clinicId])).toBeTruthy()
    expect(await rowsAs(db, { id: anna }, `select 1 from public.step_rate where profile_id is null`)).toEqual([])
    expect(await rowsAs(db, { id: B.ownerId }, `select 1 from public.step_rate`)).toEqual([])
  })

  it('a cancelled (deleted) job\'s lines say so', async () => {
    const j = await crownJob()
    await move(j, 'freesimine')
    await db.query(`update public.jobs set deleted_at = now() where id = $1`, [j])
    const seen = await rowsAs<{ job_cancelled: boolean }>(db, { id: A.ownerId }, `select job_cancelled from public.my_step_pay_lines() where job_id = $1`, [j])
    expect(seen.map(r => r.job_cancelled)).toEqual([true])
  })
})

describe('Convert to step', () => {
  it('a work type becomes a step: archived, rules copied, price as an option, added to a workflow', async () => {
    await db.query(`update public.clinic_settings set work_types = $2, pricing = '{}'::jsonb where clinic_id = $1`, [A.clinicId, JSON.stringify([
      { nimi: CROWN, hex: '#111111' },
      { nimi: 'Ceramic Glazing', hex: '#222222', hind: 10, hinnaTyyp: 'hammas', klientidele: true },
    ])])
    for (const p of [janis, marta]) {
      await db.query(`insert into public.worker_rates (clinic_id, profile_id, kind, applies_to, amount, work_type, priority)
                      values ($1, $2, 'hammas', 'too', 6, 'Ceramic Glazing', 10)`, [A.clinicId, p])
    }
    const t = await makeTemplate(db, A, 'Crown, no glaze', [{ key: 'disain' }, { key: 'valmis' }])
    const res = (await rowsAs<{ r: Record<string, unknown> }>(db, { id: A.ownerId },
      `select public.convert_work_type_to_step('Ceramic Glazing', 'Glazing', array[$1::uuid], array[$2], 'Steps') as r`, [t, CROWN]))[0].r
    expect(res).toMatchObject({ rules: 2, rates: 1, templates: 1, option_types: 1 })
    const key = res.stage_key as string

    const cs = (await db.query<{ pipeline_stages: { key: string }[]; work_types: Record<string, unknown>[]; pricing: Record<string, unknown> }>(
      `select pipeline_stages, work_types, pricing from public.clinic_settings where clinic_id = $1`, [A.clinicId])).rows[0]
    const keys = cs.pipeline_stages.map(s => s.key)
    expect(keys[keys.length - 1]).toBe('valmis')
    expect(keys[keys.length - 2]).toBe(key)
    expect(cs.work_types[1]).toMatchObject({ arhiivis: true, klientidele: false })
    expect(cs.work_types[0].valikuGrupid).toEqual([{ key: 'steps', nimi: 'Steps', mitu: true, valikud: [`step-${key}`] }])
    expect(cs.pricing.tooValikud).toEqual([{ id: `step-${key}`, nimi: 'Glazing', lisahind: 10, yhik: 'hammas' }])

    // Both people had 6 €/tooth: one clinic rate.
    const rates = (await db.query(`select profile_id, unit, amount from public.step_rate where org_id = $1 and stage_key = $2`, [A.clinicId, key])).rows
    expect(rates).toEqual([{ profile_id: null, unit: 'tooth', amount: '6.00' }])
    // The rules themselves stay.
    expect((await db.query(`select 1 from public.worker_rates where work_type = 'Ceramic Glazing'`)).rows).toHaveLength(2)

    const stages = (await db.query<{ stage_key: string }>(
      `select stage_key from public.workflow_template_stage where template_id = $1 order by position`, [t])).rows.map(r => r.stage_key)
    expect(stages).toEqual(['disain', key, 'valmis'])
  })

  it('different rates per person: one exception each', async () => {
    await db.query(`update public.clinic_settings set work_types = work_types || $2::jsonb where clinic_id = $1`,
      [A.clinicId, JSON.stringify([{ nimi: 'Ceramic Layering', hex: '#333333' }])])
    await db.query(`insert into public.worker_rates (clinic_id, profile_id, kind, applies_to, amount, work_type, priority)
                    values ($1, $2, 'hammas', 'too', 20, 'Ceramic Layering', 10), ($1, $3, 'hammas', 'too', 25, 'Kroon|Ceramic Layering', 10)`,
      [A.clinicId, janis, marta])
    const res = (await rowsAs<{ r: Record<string, unknown> }>(db, { id: A.ownerId },
      `select public.convert_work_type_to_step('Ceramic Layering', 'Layering') as r`))[0].r
    const rates = (await db.query<{ profile_id: string; amount: string }>(
      `select profile_id, amount from public.step_rate where org_id = $1 and stage_key = $2 order by amount`, [A.clinicId, res.stage_key])).rows
    expect(rates.map(r => [r.profile_id, Number(r.amount)])).toEqual([[janis, 20], [marta, 25]])
  })

  it('a worker cannot convert', async () => {
    expect(await errorAs(db, { id: anna }, `select public.convert_work_type_to_step('x', 'y')`)).toMatch(/owner or an admin/)
  })
})

describe('the SQL amount and shared/workflow/stepPay agree', () => {
  it('on 60 random cases', async () => {
    let seed = 7
    const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648 }
    const pick = <T,>(xs: readonly T[]): T => xs[Math.floor(rnd() * xs.length)]
    const TYPES = ['Crown', 'Bridge', 'Splint', 'Implant crown']
    const UNITS: StepUnit[] = ['tooth', 'job', 'implant', 'item']
    const TEETH = ['11', '11,12', '13,12,11', '', '36,37', '24,25,26']
    const j = await crownJob()
    const st = (await db.query<{ id: string }>(`select id from public.job_stage where job_id = $1 and stage_key = 'disain'`, [j])).rows[0].id
    for (let n = 0; n < 60; n++) {
      await db.query(`delete from public.step_rate where org_id = $1 and stage_key = 'twin'`, [A.clinicId])
      await db.query(`update public.job_stage set stage_key = 'twin' where id = $1`, [st])
      const rates: StepRate[] = []
      for (let k = 0; k < 1 + Math.floor(rnd() * 5); k++) {
        const r: StepRate = {
          stageKey: 'twin', workType: rnd() < 0.3 ? null : pick(TYPES), profileId: rnd() < 0.3 ? anna : null,
          unit: pick(UNITS), amount: Math.round(rnd() * 4000) / 100,
        }
        if (rates.some(x => x.workType === r.workType && x.profileId === r.profileId)) continue
        rates.push(r)
        await rate('twin', r.amount, { workType: r.workType, unit: r.unit, profile: r.profileId })
      }
      const items = Array.from({ length: 1 + Math.floor(rnd() * 3) }, (_, i) => {
        const hambad = pick(TEETH)
        return { id: `i${i}`, too: pick(TYPES), hambad, implantaadid: rnd() < 0.5 ? hambad.split(',')[0] : '' }
      })
      const covered = rnd() < 0.3 ? [items[0].id] : null
      await db.query(`update public.jobs set work_items = $2 where id = $1`, [j, JSON.stringify(items)])
      await db.query(`update public.job_stage set work_item_ids = $2 where id = $1`, [st, covered])
      const sqlRow = (await db.query<{ unit: string; qty: string; rate: string; amount: string }>(
        `select unit, qty, rate, amount from public.step_pay_amount($1, $2)`, [st, anna])).rows[0]
      const ts = stepAmount(rates, 'twin', items, covered, anna)
      const fromSql = sqlRow ? { unit: sqlRow.unit, qty: Number(sqlRow.qty), rate: Number(sqlRow.rate), amount: Number(sqlRow.amount) } : null
      const fromTs = ts ? { unit: ts.unit, qty: ts.qty, rate: ts.rate, amount: ts.amount } : null
      expect(fromSql, `case ${n}: ${JSON.stringify({ rates, items, covered })}`).toEqual(fromTs)
    }
    await db.query(`delete from public.step_rate where org_id = $1 and stage_key = 'twin'`, [A.clinicId])
  })
})
