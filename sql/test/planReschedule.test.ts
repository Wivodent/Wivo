/**
 * sql/194: changing an accepted plan's schedule, and invoicing a part
 * (treatment plan test feedback D3). E.g. the deposit paid in full, then
 * after surgery half of the rest at once and the other half in 6 instalments.
 */
import { describe, expect, it, beforeAll } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { PGlite } from '@electric-sql/pglite'
import { freshDb, createTenant, createUser, rowsAs, errorAs, grant, SQL_DIR, type Tenant, type Actor } from './harness'
import { makeBoard, freshAmr, type Board } from './planBoard'

let db: PGlite
let T: Tenant
let doctor: string
let reception: string
let anna: string

const fresh = (id: string): Actor => ({ id, claims: { amr: freshAmr(5) } })
async function member(name: string, orgRole: string, perms: string[]): Promise<string> {
  const id = await createUser(db, name)
  await db.query(`update public.profiles set clinic_id = $1, role = 'worker', org_role = $2 where id = $3`, [T.clinicId, orgRole, id])
  await grant(db, T, id, perms)
  return id
}
type Pay = { seq: number; kind: string; amount: string; deposit_applied: string; due: string; invoice_id: string | null }
const payments = async (plan: string): Promise<Pay[]> => (await db.query<Pay>(
  `select seq, kind, amount::text, deposit_applied::text, to_char(due, 'YYYY-MM-DD') as due, invoice_id
     from public.treatment_plan_payments where plan_id = $1 order by seq`, [plan])).rows
const reschedule = (who: Actor, plan: string, rows: unknown[], reason: string | null = null) =>
  rowsAs<{ n: number }>(db, who, `select public.reschedule_plan_payments($1, $2::jsonb, $3) as n`, [plan, JSON.stringify(rows), reason])
const sixFrom = (first: string, total: number) => {
  const per = Math.floor(total / 6 * 100) / 100
  return Array.from({ length: 6 }, (_, i) => {
    const d = new Date(`${first}T00:00:00Z`); d.setUTCMonth(d.getUTCMonth() + i)
    return { kind: 'instalment', due: d.toISOString().slice(0, 10), amount: i < 5 ? per : Math.round((total - per * 5) * 100) / 100 }
  })
}

let b: Board
beforeAll(async () => {
  db = await freshDb()
  T = await createTenant(db, 'Riga')
  doctor = await member('Dr Kask', 'doctor', ['treatment_plans.read', 'treatment_plans.write', 'visits.read'])
  reception = await member('Reception', 'assistant', ['treatment_plans.read', 'payments.read', 'payments.write'])
  anna = (await db.query<{ id: string }>(`insert into public.patients (nimi, clinic_id) values ('Anna Aavik', $1) returning id`, [T.clinicId])).rows[0].id
  b = await makeBoard(db, { id: doctor }, T.clinicId, anna, doctor)
  await rowsAs(db, { id: doctor }, `select public.present_treatment_plan($1)`, [b.plan])
  await rowsAs(db, fresh(doctor), `select public.accept_treatment_plan($1, $2, 'per_visit', null, true)`, [b.plan, b.option])
}, 120_000)

describe('a new schedule for what is not invoiced yet (D3)', () => {
  it('the accepted schedule: the deposit, then 678 / 0 / 988 / 798', async () => {
    const p = await payments(b.plan)
    expect(p.map(r => [r.kind, Number(r.amount)])).toEqual([['deposit', 500], ['visit', 678], ['visit', 0], ['visit', 988], ['visit', 798]])
  })

  it('needs Edit payments and the second factor; the total cannot move; a draft is not rescheduled', async () => {
    const rows = [{ kind: 'all', due: '2026-12-14', amount: 2464 }]
    expect(await errorAs(db, { id: doctor }, `select public.reschedule_plan_payments($1, $2::jsonb)`, [b.plan, JSON.stringify(rows)])).toMatch(/Edit payments/)
    expect(await errorAs(db, { id: reception, mfa: false }, `select public.reschedule_plan_payments($1, $2::jsonb)`, [b.plan, JSON.stringify(rows)])).toMatch(/second factor/)
    expect(await errorAs(db, { id: reception }, `select public.reschedule_plan_payments($1, $2::jsonb)`,
      [b.plan, JSON.stringify([{ kind: 'all', due: '2026-12-14', amount: 2000 }])])).toMatch(/add up to/)
    expect(await errorAs(db, { id: reception }, `select public.reschedule_plan_payments($1, $2::jsonb)`,
      [b.plan, JSON.stringify([{ kind: 'all', due: '2026-12-14', amount: 2464.001 }])])).toMatch(/in cents/)
    expect(await errorAs(db, { id: reception }, `select public.reschedule_plan_payments($1, $2::jsonb)`,
      [b.plan, JSON.stringify([{ kind: 'deposit', due: '2026-12-14', amount: 2464 }])])).toMatch(/visit, an instalment/)
    const draft = await makeBoard(db, { id: doctor }, T.clinicId, anna, doctor)
    expect(await errorAs(db, { id: reception }, `select public.reschedule_plan_payments($1, $2::jsonb)`, [draft.plan, JSON.stringify(rows)])).toMatch(/accepted/)
  })

  it('half at surgery, the other half in 6 instalments; the deposit stays taken off the first', async () => {
    const half = 1232
    await reschedule({ id: reception }, b.plan, [{ kind: 'visit', due: '2026-12-14', amount: half, plan_visit_id: b.visits[0] }, ...sixFrom('2027-01-14', half)], 'Patient asked')
    const p = await payments(b.plan)
    expect(p[0]).toMatchObject({ kind: 'deposit', amount: '500.00' })
    expect(p.slice(1).map(r => r.kind)).toEqual(['visit', 'instalment', 'instalment', 'instalment', 'instalment', 'instalment', 'instalment'])
    expect(Number(p[1].deposit_applied)).toBe(500)
    expect(p.slice(2).map(r => Number(r.amount))).toEqual([205.33, 205.33, 205.33, 205.33, 205.33, 205.35])
    expect(p.slice(2, 4).map(r => r.due)).toEqual(['2027-01-14', '2027-02-14'])

    // Audited: before and after, a reason only as "set".
    const { rows: [a] } = await db.query<{ detail: { before: unknown[]; after: unknown[]; reason: string } }>(
      `select detail from public.audit_log where action = 'plan_schedule' and object = $1 order by at desc limit 1`, [`treatment_plan:${b.plan}`])
    expect(a.detail.before).toHaveLength(4)
    expect(a.detail.after).toHaveLength(7)
    expect(a.detail.reason).toBe('set')
    expect(JSON.stringify(a.detail)).not.toContain('Patient asked')
  })

  it('an instalment is invoiced like a visit, and is kept when the rest is changed again', async () => {
    const inst = (await payments(b.plan)).find(r => r.kind === 'instalment')!
    const { rows: [{ id }] } = await db.query<{ id: string }>(`select id from public.treatment_plan_payments where plan_id = $1 and seq = $2`, [b.plan, inst.seq])
    const [{ inv }] = await rowsAs<{ inv: string }>(db, { id: reception }, `select public.invoice_plan_payment($1) as inv`, [id])
    const { rows: lines } = await db.query<{ description: string }>(`select description from public.invoice_lines where invoice_id = $1 order by sort_order`, [inv])
    expect(lines[0].description).toMatch(/1\/6$/)

    // The whole remaining work at once: everything not invoiced, one row; the invoiced instalment stays.
    const left = (await payments(b.plan)).filter(r => r.kind !== 'deposit' && !r.invoice_id).reduce((s, r) => s + Number(r.amount), 0)
    await reschedule({ id: reception }, b.plan, [{ kind: 'all', due: '2027-02-01', amount: Math.round(left * 100) / 100 }])
    const p = await payments(b.plan)
    expect(p.filter(r => r.invoice_id).map(r => r.kind)).toEqual(['deposit', 'instalment'])
    expect(p.filter(r => !r.invoice_id).map(r => [r.kind, Number(r.amount)])).toEqual([['all', Math.round(left * 100) / 100]])
  })

  it('nobody changes an accepted plan\'s payments directly', async () => {
    const before = await payments(b.plan)
    for (const who of [reception, doctor]) {
      // Refused, or nothing to delete through the row rules: either way nothing changes.
      await errorAs(db, { id: who }, `delete from public.treatment_plan_payments where plan_id = $1 and invoice_id is null`, [b.plan])
      await errorAs(db, { id: who }, `update public.treatment_plan_payments set amount = 1 where plan_id = $1 and invoice_id is null`, [b.plan])
    }
    expect(await payments(b.plan)).toEqual(before)
    // Even as the table's owner, outside the function: the guard refuses.
    await expect(db.query(`delete from public.treatment_plan_payments where plan_id = $1 and invoice_id is null`, [b.plan])).rejects.toThrow(/no longer be changed/)
  })
})

describe('the read-only check (sql/maintenance/check-plan-reschedule.sql)', () => {
  it('passes on a migrated database', async () => {
    const rows = (await db.query<{ check: string; ok: boolean }>(readFileSync(join(SQL_DIR, 'maintenance', 'check-plan-reschedule.sql'), 'utf8'))).rows
    expect(rows.filter(r => !r.ok)).toEqual([])
    expect(rows.length).toBe(5)
  })
})
