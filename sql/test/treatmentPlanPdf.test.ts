/**
 * sql/176: the treatment plan's PDF is a recorded export
 * (docs/PLAN-TREATMENT-PLAN.md 8.6). The app records the export first
 * (audit_export 'treatment_plan_pdf'), then presents the plan (the snapshot
 * and 'plan_present'), then makes the file. Neither entry names the patient,
 * a tooth, a treatment, a partner or a price; the snapshot of what was shown
 * holds no partner and no lab note.
 */
import { describe, expect, it, beforeAll } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { PGlite } from '@electric-sql/pglite'
import { freshDb, createTenant, createUser, rowsAs, errorAs, grant, SQL_DIR, type Tenant } from './harness'

let db: PGlite
let T: Tenant
let partner: Tenant
let doctor: string
let secretary: string
let anna: string

beforeAll(async () => {
  db = await freshDb()
  T = await createTenant(db, 'Riga')
  partner = await createTenant(db, 'Dentiks Lab')
  doctor = await createUser(db, 'Dr Kask')
  await db.query(`update public.profiles set clinic_id = $1, role = 'worker', org_role = 'doctor' where id = $2`, [T.clinicId, doctor])
  await grant(db, T, doctor, ['treatment_plans.read', 'treatment_plans.write'])
  secretary = await createUser(db, 'Reception')
  await db.query(`update public.profiles set clinic_id = $1, role = 'worker', org_role = 'assistant' where id = $2`, [T.clinicId, secretary])
  await grant(db, T, secretary, ['treatment_plans.read'])
  anna = (await db.query<{ id: string }>(`insert into public.patients (nimi, clinic_id) values ('Anna Aavik', $1) returning id`, [T.clinicId])).rows[0].id
}, 120_000)

async function plan(): Promise<string> {
  return (await rowsAs<{ plan: string }>(db, { id: doctor }, `
    with p as (insert into public.treatment_plans (org_id, patient_id, doctor_id, language) values ($1, $2, $3, 'lv') returning id),
         o as (insert into public.treatment_plan_options (org_id, plan_id, label) select $1, id, 'A' from p returning id, plan_id),
         i as (insert into public.treatment_plan_items (org_id, plan_id, option_id, service_id, names, teeth, material_key, made_by, partner_org, unit_price, qty, lab_note)
               select $1, plan_id, id, 'emax', '{"lv":"Kronis"}', '{21,22}', 'emax', 'partner', $4, 420, 2, 'LAB-NOTE-SECRET' from o returning id)
    select (select id from p) as plan`, [T.clinicId, anna, doctor, partner.clinicId]))[0].plan
}

describe('the PDF: the export recorded, then the plan presented (sql/176)', () => {
  it('records the export with the option count and language only, then presents', async () => {
    const id = await plan()
    const [{ entry }] = await rowsAs<{ entry: number }>(db, { id: doctor },
      `select public.audit_export('treatment_plan_pdf', 1, '{"options": 1, "language": "lv"}'::jsonb) as entry`)
    const [{ r }] = await rowsAs<{ r: { sha256: string } }>(db, { id: doctor },
      `select public.present_treatment_plan($1, '{"via":"pdf","options":[{"label":"A","lines":["Kronis 21, 22"]}]}'::jsonb) as r`, [id])
    const { rows } = await db.query<{ id: number; action: string; object: string; detail: Record<string, unknown> }>(
      `select id, action, object, detail from public.audit_log where org_id = $1 and id >= $2 order by id`, [T.clinicId, entry])
    expect(rows.map(x => x.action)).toEqual(['export', 'plan_present'])
    expect(rows[0]).toMatchObject({ object: 'csv:treatment_plan_pdf', detail: { kind: 'treatment_plan_pdf', rows: 1, filters: { options: 1, language: 'lv' } } })
    expect(rows[1].detail).toMatchObject({ sha256: r.sha256, options: 1, language: 'lv' })
    const logged = JSON.stringify(rows)
    for (const s of [anna, partner.clinicId]) expect(logged, s).not.toContain(s)
    // The words and numbers, without the entries' own ids, the plan's uuid and the hash (hex digits can spell "21").
    const words = logged.replace(r.sha256, '').replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g, '').replace(/"id":\d+/g, '')
    for (const s of ['Anna', 'Kronis', '420', '21', 'LAB-NOTE']) expect(words, s).not.toContain(s)
  })

  it('the snapshot of what was shown holds no partner and no lab note', async () => {
    const id = await plan()
    await rowsAs(db, { id: doctor }, `select public.present_treatment_plan($1, '{"via":"pdf"}'::jsonb)`, [id])
    const [snap] = await rowsAs<{ data: unknown }>(db, { id: doctor }, `select data from public.treatment_plan_snapshots where plan_id = $1`, [id])
    const text = JSON.stringify(snap.data)
    expect(text).toContain('Kronis')
    for (const s of [partner.clinicId, 'LAB-NOTE', 'partner', 'lab_days', 'price_override']) expect(text, s).not.toContain(s)
  })

  it('a read-only member cannot present, so makes no PDF; another kind is still refused', async () => {
    const id = await plan()
    expect(await errorAs(db, { id: secretary }, `select public.present_treatment_plan($1)`, [id])).toMatch(/No such treatment plan/)
    expect(await errorAs(db, { id: doctor }, `select public.audit_export('treatment_plan_docx', 1)`)).toMatch(/Unknown export/)
    expect(await errorAs(db, { id: doctor, mfa: false }, `select public.audit_export('treatment_plan_pdf', 1)`)).not.toBeNull()
  })
})

describe('the read-only check (sql/maintenance/check-treatment-plan-pdf.sql)', () => {
  it('is all ok on a database with every migration', async () => {
    const rows = (await db.query<{ check: string; ok: boolean }>(readFileSync(join(SQL_DIR, 'maintenance', 'check-treatment-plan-pdf.sql'), 'utf8'))).rows
    expect(rows.length).toBe(4)
    expect(rows.filter(r => !r.ok)).toEqual([])
  })
})
