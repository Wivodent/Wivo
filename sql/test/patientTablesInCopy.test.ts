/**
 * The patient's access copy (GDPR Art. 15, "Export for the patient") holds
 * everything about the patient, or says in writing why a table is not in it
 * (docs/PLAN-TREATMENT-PLAN.md 10 and 14).
 *
 * Every table with a `patient_id` column, and every table that reaches a
 * patient through a treatment plan (a foreign key to treatment_plans, or to a
 * table that has one), found in a database built from every migration, is
 * either
 *   - READ by the copy: PatientExport.tsx queries it by name; or
 *   - EXEMPT, below, with the reason.
 * A new table about a patient fails this test until someone decides which.
 * An exemption for a table that no longer exists fails too, so the list
 * stays true.
 */
import { describe, expect, it, beforeAll } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { PGlite } from '@electric-sql/pglite'
import { freshDb } from './harness'

const COPY = readFileSync(join(__dirname, '..', '..', 'src', 'renderer', 'src', 'components', 'Patients', 'PatientExport.tsx'), 'utf8')

/** Read by the copy (PatientExport.tsx), each by the patient's id or through the patient's own rows. */
const READ = [
  'jobs', 'visits', 'invoices',
  'treatment_plans', 'treatment_plan_options', 'treatment_plan_items', 'treatment_plan_snapshots',
  'treatment_plan_visits', 'treatment_plan_payments',
  // sql/179: the health notes, for someone with patients.health (else the copy says they are left out).
  'patient_health',
  // sql/180: the consent history (the day, which, given or withdrawn, how, when recorded; never who recorded it).
  'patient_consents',
  // sql/183: the patient's own files (listed in the document; the files themselves in the ZIP, each download audited).
  'patient_files',
  // sql/184: the tooth history (every entry, corrections and struck ones too; never who wrote it).
  'tooth_history',
]

/** In no copy, and why. Adding a line here is a decision: write the reason a patient's copy does without it. */
const EXEMPT: Record<string, string> = {
  profiles:
    'profiles.patient_id links a patient-role login to the patient (sql/165): the account, not a record about the patient. '
    + 'The patient signs in with it and sees it.',
  payment_plans:
    'The clinic\'s own instalment plan: its invoices are in the copy (with payments.read), each with its payments; the row itself '
    + 'holds the plan\'s settings (total, count, day). OPEN-QUESTIONS 12 asks whether to list it as such.',
  treatment_plan_steps:
    'Which piece of work happens at which visit (sql/177): the copy shows each plan\'s visits and its items already; '
    + 'the rows add the clinic\'s own step names and the job made from it, which the jobs in the copy show as themselves.',
  patient_teeth:
    'The tooth chart\'s hand marks (missing, implant ...). Not in the copy yet: OPEN-QUESTIONS 12 asks to add them '
    + '(the conservative default keeps the copy as Kevin decided it on 2026-12-01).',
  plan_screens:
    'A QR code for showing a plan on a second screen (sql/202): live for 2 hours, what the screen showed is the plan\'s own '
    + 'options (in the copy with the plan); who opened it and when is in the audit log. Nothing about the patient of its own.',
}

let db: PGlite
let found: string[] = []

beforeAll(async () => {
  db = await freshDb()
  const withPatient = await db.query<{ t: string }>(`
    select c.relname as t from pg_attribute a
      join pg_class c on c.oid = a.attrelid join pg_namespace n on n.oid = c.relnamespace
     where n.nspname = 'public' and c.relkind in ('r', 'p') and a.attname = 'patient_id' and not a.attisdropped`)
  // Reaching a patient through a plan: every table with a foreign key into the plan's tables, to any depth.
  const throughPlan = await db.query<{ t: string }>(`
    with recursive reach(oid) as (
      select 'public.treatment_plans'::regclass::oid
      union
      select c.conrelid from pg_constraint c join reach r on c.confrelid = r.oid where c.contype = 'f'
    )
    select relname as t from pg_class where oid in (select oid from reach)`)
  found = [...new Set([...withPatient.rows, ...throughPlan.rows].map(r => r.t))].sort()
}, 120_000)

describe('every table about a patient is in the copy, or exempt with a reason', () => {
  it('finds the tables it guards (the guard on the guard)', () => {
    for (const t of ['jobs', 'visits', 'invoices', 'treatment_plans', 'treatment_plan_items', 'treatment_plan_snapshots']) expect(found).toContain(t)
  })

  it('each one is read by the copy or exempt', () => {
    expect(found.filter(t => !READ.includes(t) && !(t in EXEMPT))).toEqual([])
  })

  it('a table it says the copy reads, the copy reads', () => {
    for (const t of READ) expect(COPY, t).toContain(`from('${t}')`)
  })

  it('no table is both read and exempt; every exemption is a table that exists, with a reason', () => {
    for (const [t, why] of Object.entries(EXEMPT)) {
      expect(READ, t).not.toContain(t)
      expect(found, `${t} is exempt but is not about a patient (or no longer exists)`).toContain(t)
      expect(why.length, t).toBeGreaterThan(40)
    }
  })

  it('no plan table is read with the columns a patient must never see', () => {
    // The items without who makes them, the lab's days, its note or the case for the lab (10, Q8).
    const cols = COPY.match(/PLAN_ITEM_EXPORT_COLUMNS = '([^']+)'/)?.[1] ?? ''
    expect(cols).toContain('names')
    for (const c of ['partner_org', 'made_by', 'lab_note', 'lab_days', 'extra_days', 'case_item', 'lab_cost']) expect(cols, c).not.toContain(c)
    expect(COPY).not.toMatch(/from\('treatment_plan_items'\)\.select\('\*'/)
  })
})
