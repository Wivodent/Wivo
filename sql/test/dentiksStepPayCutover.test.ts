/**
 * Dentiks's step pay cutover (sql/maintenance/dentiks-step-pay-cutover),
 * rehearsed on a database built to sql/169 (Dentiks's schema) with the fake
 * clinic and Dentiks-like work in it: jobs done in November (old rules), done
 * in December, done with no completion date, still open, already in a
 * payout; steps done with people, by "I started" only, by the done mark only,
 * and jumped by a board move; a rush job, a three-way split, a personal rate,
 * a salary, hours.
 *
 * The preview's "today" must be what the app pays today, line for line
 * (lib/earnings.ts calculateEarnings on the same rows), and its "after" what
 * the app pays once cutover.sql has run. Then check.sql says ok on every row,
 * a second run changes nothing, and the refusals (a TODO, a rule not in the
 * mapping, a December payout) change nothing at all.
 */
import { describe, it, expect, beforeAll } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { PGlite } from '@electric-sql/pglite'
import { emptyDb, applyMigrations, migrationFiles, SQL_DIR } from './harness'
import { calculateEarnings, type WorkerRate, type WorkHours } from '../../src/renderer/src/lib/earnings'
import { withPayStages } from '../../src/renderer/src/lib/jobPayStages'
import { paidKeysFrom } from '../../src/renderer/src/hooks/useWorkerPay'
import type { StepPayLine } from '../../shared/workflow/stepPay'
import { buildPart } from '../maintenance/dentiks-step-pay-cutover/build.mjs'

const DIR = join(SQL_DIR, 'maintenance', 'dentiks-step-pay-cutover')
const MAPPING = readFileSync(join(DIR, 'mapping.example.sql'), 'utf8').replace(/\r\n/g, '\n')
const FAKE = readFileSync(join(SQL_DIR, 'demo', 'fake-clinic.sql'), 'utf8').replaceAll('<FAKE_PASSWORD>', 'fake-password-not-a-secret')
const number = (f: string): number => Number(f.slice(0, 3))
const read = (...p: string[]): string => readFileSync(join(SQL_DIR, ...p), 'utf8')

const CLINIC = 'f0000000-0000-4000-8000-000000000001'
const DANA = 'f0000000-0000-4000-8000-0000000000a3'
const TOMAS = 'f0000000-0000-4000-8000-0000000000a4'
const PENNY = 'f0000000-0000-4000-8000-0000000000a5'
const SAMMY = 'f0000000-0000-4000-8000-0000000000a6'
const job = (n: number) => `f0000000-0000-4000-8000-0000000005${String(n).padStart(2, '0')}`
const J = { nov: job(1), dec: job(2), noDate: job(3), open: job(4), held: job(5), hasLine: job(6), shared: job(7) }
const PERIOD = { start: '2026-12-01', end: '2026-12-31' }

/** Dentiks-like work on top of the fake clinic. Fixed dates: the cutover is 2026-12-01. */
const DENTIKS_LIKE = `
update public.profiles set kiirtoo_kordaja = 1.5 where id = '${TOMAS}';
-- A salary (Anna's 1000 EUR/month is "keep") and Tomas's own step rate
-- (like Vitalij's 15 EUR/tooth Finishing/Glaze, a step_rate row, no rule).
insert into public.worker_rates (id, clinic_id, profile_id, kind, amount, work_type, applies_to, label)
values ('f0000000-0000-4000-8000-000000000706', '${CLINIC}', '${PENNY}', 'kuu', 1000, null, 'too', 'Salary');
-- An extra on top, and an option someone other than the technician makes.
insert into public.worker_rates (id, clinic_id, profile_id, kind, amount, work_type, applies_to, label, additive, option_key)
values ('f0000000-0000-4000-8000-000000000707', '${CLINIC}', '${DANA}', 'hammas', 3, 'Zirconia crown', 'disain', 'Gum design', true, null),
       ('f0000000-0000-4000-8000-000000000708', '${CLINIC}', '${SAMMY}', 'too', 12, null, 'too', 'Pink gingiva', false, 'pink-gingiva');
insert into public.step_rate (org_id, stage_key, work_type, profile_id, unit, amount)
values ('${CLINIC}', 'varvi', null, '${TOMAS}', 'tooth', 15);

insert into public.jobs (id, clinic_id, job_code, status, kuupaev, valmis_kuupaev, valmis_aeg, patsient, too, hambad,
                         hind, disain_hind, assigned_to, designed_by, kiirtoo, work_items)
values
  ('${J.nov}', '${CLINIC}', 'D-501', 'valmis', '2026-11-02', '2026-11-20', null, 'Fake', 'Zirconia crown', '11,21',
   240, 35, '${TOMAS}', '${DANA}', false, '[{"id":"i501","too":"Zirconia crown","hambad":"11,21"}]'),
  ('${J.dec}', '${CLINIC}', 'D-502', 'valmis', '2026-11-20', '2026-12-05', null, 'Fake', 'Zirconia crown', '14,15,16',
   360, 35, '${TOMAS}', '${DANA}', false, '[{"id":"i502","too":"Zirconia crown","hambad":"14,15,16"}]'),
  ('${J.noDate}', '${CLINIC}', 'D-503', 'valmis', '2026-11-15', null, '2026-11-28 12:00+00', 'Fake', 'All-on-4', null,
   3000, 35, '${TOMAS}', '${DANA}', true,
   '[{"id":"i503","too":"All-on-4","hambad":"","valikud":{"framework":["metal-bar"]}}]'),
  ('${J.open}', '${CLINIC}', 'D-504', 'varvi', '2026-12-01', null, '2026-12-20 12:00+00', 'Fake', 'Zirconia crown', '36',
   120, 35, '${TOMAS}', '${DANA}', false, '[{"id":"i504","too":"Zirconia crown","hambad":"36"}]'),
  ('${J.held}', '${CLINIC}', 'D-505', 'valmis', '2026-11-25', '2026-12-08', null, 'Fake', 'Veneer', '12',
   140, null, '${TOMAS}', null, false, '[{"id":"i505","too":"Veneer","hambad":"12"}]'),
  ('${J.hasLine}', '${CLINIC}', 'D-506', 'valmis', '2026-11-28', '2026-12-07', null, 'Fake', 'Veneer', '11',
   140, null, '${TOMAS}', null, false,
   '[{"id":"i506","too":"Veneer","hambad":"11","valikud":{"extras":["pink-gingiva"]},"valikuTegijad":{"pink-gingiva":"${SAMMY}"}}]');
-- From the Implant work template: its stages carry the pay kinds; two people
-- on the piece-work stage share it; a rush job with a model.
insert into public.jobs (id, clinic_id, job_code, status, kuupaev, valmis_kuupaev, patsient, too, hambad,
                         hind, disain_hind, assigned_to, designed_by, kiirtoo, mudel, work_items, template_id)
values ('${J.shared}', '${CLINIC}', 'D-507', 'valmis', '2026-11-30', '2026-12-09', 'Fake', 'Implant crown', '36',
        225, 35, '${TOMAS}', '${DANA}', true, true,
        '[{"id":"i507","too":"Implant crown","hambad":"36","valikud":{"attachments":["multi-unit"]}}]',
        'f0000000-0000-4000-8000-000000000301');

-- Steps: people on a step, "I started", only the done mark, a jumped one.
create temp table seed_stage (job uuid, stage text, done timestamptz, started uuid, done_by uuid, people uuid[]);
insert into seed_stage values
  ('${J.nov}', 'disain',  '2026-11-10 10:00+00', null, '${DANA}', array['${DANA}']::uuid[]),
  ('${J.nov}', 'print',   '2026-11-12 10:00+00', null, '${TOMAS}', null),
  ('${J.nov}', 'poleeri', '2026-11-14 10:00+00', null, '${TOMAS}', null),
  ('${J.nov}', 'puhasta', '2026-11-16 10:00+00', null, '${TOMAS}', null),
  ('${J.nov}', 'varvi',   '2026-11-18 10:00+00', null, '${TOMAS}', null),
  ('${J.dec}', 'disain',  '2026-11-25 10:00+00', null, '${DANA}', array['${DANA}']::uuid[]),
  ('${J.dec}', 'print',   '2026-11-27 10:00+00', '${TOMAS}', '${TOMAS}', null),
  ('${J.dec}', 'poleeri', '2026-12-02 10:00+00', null, '${TOMAS}', null),
  ('${J.dec}', 'puhasta', '2026-12-03 10:00+00', null, '${TOMAS}', null),
  ('${J.noDate}', 'disain',  '2026-11-30 22:30+00', null, '${DANA}', array['${DANA}', '${SAMMY}']::uuid[]),
  ('${J.noDate}', 'print',   '2026-12-01 09:00+00', '${TOMAS}', '${TOMAS}', null),
  ('${J.noDate}', 'poleeri', '2026-12-03 10:00+00', null, '${TOMAS}', array['${TOMAS}']::uuid[]),
  ('${J.noDate}', 'puhasta', '2026-12-03 11:00+00', null, '${TOMAS}', null),
  ('${J.noDate}', 'varvi',   '2026-12-03 12:00+00', null, '${TOMAS}', null),
  ('${J.open}', 'disain',  '2026-12-04 10:00+00', null, '${DANA}', array['${DANA}', '${TOMAS}', '${PENNY}']::uuid[]),
  ('${J.open}', 'print',   '2026-12-05 10:00+00', '${TOMAS}', '${TOMAS}', null),
  ('${J.open}', 'poleeri', '2026-12-06 10:00+00', null, '${TOMAS}', array['${TOMAS}']::uuid[]),
  ('${J.held}', 'poleeri', '2026-12-06 10:00+00', null, '${TOMAS}', null),
  ('${J.held}', 'varvi',   '2026-12-07 10:00+00', null, '${TOMAS}', null),
  ('${J.hasLine}', 'disain',  '2026-12-01 10:00+00', null, '${TOMAS}', null),
  ('${J.hasLine}', 'poleeri', '2026-12-06 10:00+00', null, '${TOMAS}', null),
  ('${J.hasLine}', 'varvi',   '2026-12-06 12:00+00', null, '${TOMAS}', null),
  ('${J.shared}', 'disain',  '2026-12-02 10:00+00', null, '${DANA}', null),
  ('${J.shared}', 'print',   '2026-12-03 10:00+00', null, '${DANA}', null),
  ('${J.shared}', 'poleeri', '2026-12-04 10:00+00', null, '${TOMAS}', array['${SAMMY}']::uuid[]),
  ('${J.shared}', 'varvi',   '2026-12-05 10:00+00', null, '${TOMAS}', null);
insert into public.job_stage_person (job_stage_id, profile_id, org_id)
select s.id, p, s.org_id from seed_stage x join public.job_stage s on s.job_id = x.job and s.stage_key = x.stage,
       unnest(x.people) p
on conflict do nothing;
update public.job_stage s set done_at = x.done, done_by = x.done_by, started_by = x.started,
       started_at = case when x.started is not null then x.done - interval '1 hour' end
  from seed_stage x where s.job_id = x.job and s.stage_key = x.stage;
drop table seed_stage;

-- A step already paid by step, with its line (kept, never paid twice).
update public.job_stage set step_pay = true where job_id = '${J.hasLine}' and stage_key = 'poleeri';
insert into public.job_step_pay (org_id, job_id, job_stage_id, stage_key, profile_id, unit, qty, rate, amount, earned_on, source)
select org_id, job_id, id, stage_key, '${TOMAS}', 'tooth', 1, 99, 99, '2026-12-06', 'auto'
  from public.job_stage where job_id = '${J.hasLine}' and stage_key = 'poleeri';

-- November's payout, holding D-505's pay (paid, then back on the bench).
insert into public.worker_payouts (id, clinic_id, profile_id, period_start, period_end, total, status)
values ('f0000000-0000-4000-8000-000000000901', '${CLINIC}', '${TOMAS}', '2026-11-01', '2026-11-30', 16.80, 'kinnitatud');
insert into public.worker_payout_lines (payout_id, job_id, kind, description, qty, rate, amount, line_key)
values ('f0000000-0000-4000-8000-000000000901', '${J.held}', 'protsent', 'Work: Veneer, D-505', 1, 16.80, 16.80, 'job:${J.held}');
`

type Row = Record<string, unknown>
let db: PGlite

const last = async (sql: string): Promise<Row[]> => ((await db.exec(sql)).at(-1)?.rows ?? []) as Row[]
const run = (part: string, mapping = MAPPING) => last(buildPart(mapping, part))
const num = (v: unknown) => Number(v ?? 0)

/** The public schema, as a fingerprint: every function's text, column and trigger. */
const schema = async () => (await db.query<{ h: string }>(`
  select md5(string_agg(x, ',' order by x)) as h from (
    select 'f:' || p.oid::regprocedure::text || ':' || md5(pg_get_functiondef(p.oid)) as x
      from pg_proc p where p.pronamespace = 'public'::regnamespace and p.prokind in ('f', 'p')
    union all
    select 'c:' || c.relname || ':' || a.attname || ':' || format_type(a.atttypid, a.atttypmod)
      from pg_class c join pg_attribute a on a.attrelid = c.oid
     where c.relnamespace = 'public'::regnamespace and a.attnum > 0 and not a.attisdropped
    union all
    select 't:' || c.relname || ':' || t.tgname || ':' || t.tgenabled::text
      from pg_trigger t join pg_class c on c.oid = t.tgrelid where c.relnamespace = 'public'::regnamespace) y`)).rows[0].h

/** What the app pays everyone for December, from the database as it is now. */
async function appPay(): Promise<Map<string, { key: string; job_id: string | null; amount: number }[]>> {
  const q = async <T>(sql: string) => (await db.query<{ r: T }>(sql)).rows.map(x => x.r)
  const jobs = (await q<Row>(`
    select to_jsonb(j) || jsonb_build_object('job_stage', coalesce((
             select jsonb_agg(jsonb_build_object('stage_key', s.stage_key, 'position', s.position, 'pay_role', s.pay_role,
                      'skipped_at', s.skipped_at,
                      'job_stage_person', coalesce((select jsonb_agg(jsonb_build_object('profile_id', p.profile_id))
                                                      from public.job_stage_person p where p.job_stage_id = s.id), '[]')))
               from public.job_stage s where s.job_id = j.id and s.pay_role is not null), '[]')) as r
      from public.jobs j where j.clinic_id = '${CLINIC}' and j.deleted_at is null`)).map(withPayStages)
  const rates = await q<WorkerRate>(`select to_jsonb(r) as r from public.worker_rates r where clinic_id = '${CLINIC}'`)
  const hours = await q<WorkHours>(`select to_jsonb(h) as r from public.work_hours h where clinic_id = '${CLINIC}'`)
  const payouts = await q<Parameters<typeof paidKeysFrom>[0][number]>(`
    select to_jsonb(p) || jsonb_build_object('lines', coalesce((select jsonb_agg(to_jsonb(l)) from public.worker_payout_lines l
                                                                  where l.payout_id = p.id), '[]')) as r
      from public.worker_payouts p where clinic_id = '${CLINIC}'`)
  const stepLines = await q<StepPayLine>(`
    select to_jsonb(l) || jsonb_build_object('job_code', j.job_code, 'job_cancelled', j.deleted_at is not null, 'frozen', false) as r
      from public.job_step_pay l left join public.jobs j on j.id = l.job_id where l.org_id = '${CLINIC}'`)
  const [types] = await q<unknown>(`select work_types as r from public.clinic_settings where clinic_id = '${CLINIC}'`)
  const people = await q<{ id: string; kiirtoo_kordaja: number | null }>(
    `select jsonb_build_object('id', id, 'kiirtoo_kordaja', kiirtoo_kordaja) as r from public.profiles where clinic_id = '${CLINIC}'`)
  const out = new Map<string, { key: string; job_id: string | null; amount: number }[]>()
  for (const w of people) {
    const lines = calculateEarnings({
      profileId: w.id, rates, jobs, hours, types: types as never,
      periodStart: PERIOD.start, periodEnd: PERIOD.end, doneStageKey: 'valmis',
      alreadyPaid: paidKeysFrom(payouts, w.id, rates), rushMultiplier: w.kiirtoo_kordaja ?? 1,
      lang: 'en', stepLines,
    })
    out.set(w.id, lines.map(l => ({ key: l.key, job_id: l.job_id, amount: l.amount })))
  }
  return out
}

/** The engine's lines of one state, as the app's: key and amount per person. */
async function engineLines(state: 'today' | 'after'): Promise<Map<string, { key: string; job_id: string | null; amount: number }[]>> {
  const rows = (await db.query<{ profile_id: string; key: string; job_id: string | null; amount: string }>(
    `select profile_id, key, job_id, amount from cut_line where state = $1`, [state])).rows
  const out = new Map<string, { key: string; job_id: string | null; amount: number }[]>()
  for (const r of rows) out.set(r.profile_id, [...(out.get(r.profile_id) ?? []), { key: r.key, job_id: r.job_id, amount: num(r.amount) }])
  return out
}

const byKey = (m: Map<string, { key: string; amount: number }[]>) =>
  Object.fromEntries([...m].filter(([, l]) => l.length > 0).map(([p, l]) =>
    [p, Object.fromEntries([...l].sort((a, b) => a.key.localeCompare(b.key)).map(x => [x.key, x.amount]))]))
/** Per person and job (step lines have other keys before and after: they are new rows). */
const byJob = (m: Map<string, { job_id: string | null; key: string; amount: number }[]>) => {
  const out: Record<string, Record<string, number>> = {}
  for (const [p, lines] of m) for (const l of lines) {
    const k = l.job_id ?? l.key.split(':')[0]
    out[p] ??= {}
    out[p][k] = Math.round(((out[p][k] ?? 0) + l.amount) * 100) / 100
  }
  return out
}

describe("Dentiks's step pay cutover, on a database at sql/169", () => {
  let preview: Row[]
  let previewAfter: Record<string, Record<string, number>>
  let previewToday: Record<string, Record<string, number>>
  let undo: string[] = []
  let original: Row = {}
  const state = async () => (await db.query(`select
      (select string_agg(id::text || ':' || coalesce(active_to::text, '-'), ',' order by id) from public.worker_rates) as rules,
      (select string_agg(id::text, ',' order by id) from public.job_stage where step_pay) as steps,
      (select string_agg(stage_key || coalesce(work_type, '') || unit || amount, ',' order by stage_key, unit, amount) from public.step_rate) as rates,
      (select string_agg(id::text, ',' order by id) from public.jobs where valmis_kuupaev is not null) as dated,
      (select count(*) from public.job_step_pay where voided_at is null) as live_lines`)).rows[0] as Row

  beforeAll(async () => {
    db = await emptyDb()
    await applyMigrations(db, migrationFiles().filter(f => number(f) <= 169))
    await db.exec(FAKE)
    await db.exec(DENTIKS_LIKE)
    await db.exec(`set timezone = 'UTC'`)
  }, 180_000)

  it('the preview reads December as the app pays it today', async () => {
    preview = await run('preview.sql')
    expect(preview.filter(r => r.section === 'REFUSED')).toEqual([])
    expect(byKey(await engineLines('today'))).toEqual(byKey(await appPay()))
    previewAfter = byJob(await engineLines('after'))
    previewToday = byJob(await engineLines('today'))
  }, 60_000)

  it('shows each kind of row: totals, jobs, earlier months, guesses, no mark, dates, held, rules, rates', async () => {
    const rows = (s: string) => preview.filter(r => r.section === s)
    const jobRow = (person: string, code: string) => rows('JOB').find(r => r.person === person && r.job === code)

    // D-502, done 5 Dec: Tomas's 12 % (of 395) ends; his polishing, by the
    // done mark only, is 3 x 25 (his own rate), and his cleaning 3 x 4: his
    // own rate on a step with no clinic price pays too (sql/208); Dana's
    // design rule ends.
    expect(jobRow('Tomas Testcrown', 'D-502')).toMatchObject({ today: '47.40', after: '87.00' })
    expect(jobRow('Dana Pixelmock', 'D-502')).toMatchObject({ today: '63.00', after: '0' })
    // D-503: no completion date, due 28 Nov: today November's; after, its last
    // step's day (3 Dec, Riga), so December's: the metal bar rule is kept
    // (80 x 1.5 rush); the design step, done 30 Nov 22:30 UTC = 1 Dec in Riga,
    // is December's: 50 per job, split between Dana and Sammy.
    expect(jobRow('Tomas Testcrown', 'D-503')).toMatchObject({ today: '0', after: '127.50' })
    expect(jobRow('Dana Pixelmock', 'D-503')).toMatchObject({ today: '0', after: '25.00' })
    expect(jobRow('Sammy Samplewell', 'D-503')).toMatchObject({ today: '0', after: '25.00' })
    // D-504, open: its design step, 10 among three in whole cents.
    expect(jobRow('Dana Pixelmock', 'D-504')).toMatchObject({ after: '3.34' })
    expect(jobRow('Tomas Testcrown', 'D-504')).toMatchObject({ after: '33.33' })
    expect(jobRow('Penny Payrollson', 'D-504')).toMatchObject({ after: '3.33' })
    // D-506 keeps its polishing line of 99 and gets no second one for it; its
    // design (10) and staining (his own 15) are new; its 12 % (16.80) ends.
    expect(jobRow('Tomas Testcrown', 'D-506')).toMatchObject({ today: '115.80', after: '124.00' })
    // D-507, from a template: Tomas and Sammy share its piece-work stage.
    // Today Tomas's 12 % of 260 is split (Sammy's rules pay nothing here);
    // after, each is priced by his own polishing rate, rush included, and
    // split: Tomas (25 x 1.5) / 2 + his staining 15 x 1.5; Sammy 20 / 2.
    expect(jobRow('Tomas Testcrown', 'D-507')).toMatchObject({ today: '15.60', after: '41.25' })
    expect(jobRow('Sammy Samplewell', 'D-507')).toMatchObject({ today: '0', after: '10.00' })
    // Sammy makes D-506's pink gingiva: his option rule is kept.
    expect(jobRow('Sammy Samplewell', 'D-506')).toMatchObject({ today: '12.00', after: '12.00' })
    // Penny's salary is kept.
    expect(jobRow('Penny Payrollson', '(salary)')).toMatchObject({ today: '1000.00', after: '1000.00' })

    // Steps done in November: their own month, not December's total.
    expect(rows('EARLIER').find(r => r.person === 'Dana Pixelmock' && r.job === '2026-11')?.detail).toMatch(/D-502/)
    expect(rows('EARLIER').find(r => r.person === 'Tomas Testcrown')?.detail).toMatch(/already has a payout/)
    expect(rows('GUESS').map(r => [r.job, r.step])).toContainEqual(['D-502', 'Polishing'])
    expect(rows('GUESS').map(r => [r.job, r.step, r.after])).toContainEqual(['D-502', 'Cleaning', '12.00'])
    expect(rows('NO MARK').map(r => [r.job, r.step])).toContainEqual(['D-502', 'Staining'])
    expect(rows('DATE').find(r => r.job === 'D-503')?.detail).toMatch(/completion date 2026-12-03.*moves from 2026-11 to 2026-12.*paid by step/)
    expect(rows('HELD').map(r => r.job)).toContain('D-505')
    expect(rows('RULE').find(r => String(r.detail).startsWith('12 EUR%'))?.detail).toMatch(/becomes step Polishing: default 25.00\/tooth \(own\), default 20.00\/tooth \(clinic\); ends 2026-11-30/)
    expect(rows('RATE').find(r => r.person === 'Tomas Testcrown' && r.step === 'Staining')?.detail).toMatch(/kept/)
    // Nothing of D-501 (done in November) changes.
    expect(rows('JOB').some(r => r.job === 'D-501')).toBe(false)
  })

  it('refuses, and changes nothing, while a TODO is left, a rule is not listed, or December is in a payout', async () => {
    const snapshot = async () => (await db.query(`select
        (select count(*) from public.job_step_pay) as lines,
        (select count(*) from public.step_rate) as rates,
        (select count(*) from public.job_stage where step_pay) as steps,
        (select count(*) from public.worker_rates where active_to is not null) as ended,
        (select count(*) from public.jobs where valmis_kuupaev is not null) as dated`)).rows[0]
    const before = await snapshot()

    await expect(run('cutover.sql', MAPPING.replace("'becomes step', 'Design'),\n  ('Dana Pixelmock', '60", "'TODO', 'TODO'),\n  ('Dana Pixelmock', '60")))
      .rejects.toThrow(/Nothing was changed[\s\S]*Still TODO in mapping.sql, old rules: Dana Pixelmock/)
    await expect(run('cutover.sql', MAPPING.replace(/,\n {2}\('Penny'[^\n]*\);/, ';')))
      .rejects.toThrow(/Not in mapping.sql[^\n]*Penny Payrollson/)

    await db.exec(`insert into public.worker_payouts (id, clinic_id, profile_id, period_start, period_end, total, status)
                   values ('f0000000-0000-4000-8000-000000000902', '${CLINIC}', '${DANA}', '2026-12-01', '2026-12-31', 10, 'kinnitatud')`)
    await expect(run('cutover.sql')).rejects.toThrow(/Already in a payout: Dana Pixelmock, 2026-12-01 to 2026-12-31 \(confirmed/)
    await db.exec(`delete from public.worker_payouts where id = 'f0000000-0000-4000-8000-000000000902'`)

    expect(await snapshot()).toEqual(before)
  }, 60_000)

  it('the cutover makes the preview come true: the app then pays December as the preview said', async () => {
    original = await state()
    const before = await schema()
    const result = await run('cutover.sql')
    expect(await schema()).toBe(before)
    undo = result.filter(r => r.section === 'UNDO').map(r => String(r.detail))
    const done = Object.fromEntries(result.filter(r => r.section === 'DONE').map(r => [r.item, num(r.count)]))
    expect(done['1 completion dates']).toBeGreaterThanOrEqual(1)
    expect(done['2 step rates']).toBe(7)
    expect(done['5 old rules ended']).toBe(4)
    expect(result.filter(r => r.section === 'UNDO').map(r => r.item)).toEqual(
      ['1 rules', '2 lines', '3 steps', '4 rates', '5 completion dates'])

    expect(byJob(await appPay())).toEqual(previewAfter)

    // Old rules end the day before; kept ones are untouched; none is deleted.
    const rules = (await db.query<{ id: string; active_to: string | null }>(
      `select id::text, active_to::text from public.worker_rates where clinic_id = $1 order by id`, [CLINIC])).rows
    expect(Object.fromEntries(rules.map(r => [r.id.slice(-3), r.active_to]))).toEqual({
      '701': '2026-11-30', '702': '2026-11-30', '703': null, '704': '2026-11-30', '705': null, '706': null,
      '707': '2026-11-30', '708': null })
    // D-501 (November) untouched: no step paid by step, no line.
    const nov = (await db.query<{ n: number }>(
      `select (select count(*) from public.job_stage where job_id = $1 and step_pay)
            + (select count(*) from public.job_step_pay where job_id = $1) as n`, [J.nov])).rows[0]
    expect(num(nov.n)).toBe(0)
  }, 60_000)

  it('check.sql says ok on every row, and a second cutover changes nothing', async () => {
    const check = await run('check.sql')
    expect(check.filter(r => r.section === 'CHECK' && r.ok !== true)).toEqual([])
    expect(check.filter(r => r.section === 'CHECK')).toHaveLength(8)

    const again = await run('cutover.sql')
    expect(again.filter(r => r.section === 'DONE').map(r => [r.item, num(r.count)])).toEqual([
      ['1 completion dates', 0], ['2 step rates', 0], ['3 steps paid by step', 0], ['4 step lines', 0], ['5 old rules ended', 0]])
  }, 60_000)

  it('the UNDO rows put everything back: the app pays December as it did before', async () => {
    for (const statement of undo) await db.exec(statement)
    expect(await state()).toEqual(original)
    expect(byJob(await appPay())).toEqual(previewToday)
    const voided = (await db.query<{ n: number }>(
      `select count(*) as n from public.job_step_pay where void_reason = 'Step pay cutover undone' and detail ? 'cutover'`)).rows[0]
    expect(num(voided.n)).toBeGreaterThan(0)
  }, 60_000)

  it("then Saturday's upgrade runs on the cut-over data: every check ok, and the app pays as the preview said", async () => {
    await run('cutover.sql')
    expect(byJob(await appPay())).toEqual(previewAfter)
    const notOk: string[] = []
    for (const f of migrationFiles().filter(f => number(f) > 169)) {
      await applyMigrations(db, [f])
      for (const check of new Set(read(f).match(/check-[a-z0-9-]+\.sql/g) ?? [])) {
        if (check === 'check-patient-health-access.sql') continue
        for (const result of await db.exec(read('maintenance', check))) {
          for (const row of result.rows as Row[]) {
            if ('ok' in row && row.ok !== true) notOk.push(`${f}, ${check}: ${String(row.check ?? JSON.stringify(row))}`)
          }
        }
      }
    }
    expect(notOk).toEqual([])
    expect(byJob(await appPay())).toEqual(previewAfter)
    // D-505 (its pay in November's payout) and D-501 (done in November) stay on
    // the old rules for good (sql/209): a step never marked done that 208's
    // rule alone would pay by step stays off.
    const open = (await db.query<{ job_code: string; step_pay: boolean; would: boolean }>(
      `select j.job_code, s.step_pay, public.stage_pays_by_step(s) as would
         from public.job_stage s join public.jobs j on j.id = s.job_id
        where s.job_id in ($1, $2) and s.done_at is null`, [J.held, J.nov])).rows
    expect(open.some(r => r.job_code === 'D-505' && r.would)).toBe(true)
    expect(open.filter(r => r.step_pay)).toEqual([])
  }, 180_000)
})
