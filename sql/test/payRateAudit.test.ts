/**
 * sql/187: every pay rate added, changed or removed leaves an audit entry,
 * written by the database (a trigger on step_rate), so no build and no way of
 * saving leaves it out. A bulk add or a copy is marked by the x-wivo-batch
 * header the app sends with each rule (2.4.3 on); an older build's save is
 * logged just the same, without the batch. The amounts are shown only to
 * someone who manages payroll.
 */
import { describe, it, expect, beforeAll } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { PGlite } from '@electric-sql/pglite'
import { freshDb, createTenant, createUser, rowsAs, errorAs, grant, type Tenant } from './harness'

let db: PGlite
let A: Tenant
let B: Tenant
let anna: string
let mari: string
let jaan: string
let admin: string
let bookkeeper: string

const check = readFileSync(join(__dirname, '..', 'maintenance', 'check-pay-rate-audit.sql'), 'utf8')

const BULK = '11111111-2222-4333-8444-555555555555'
const COPY = '66666666-7777-4888-8999-aaaaaaaaaaaa'

type Entry = { user_id: string | null; actor_name: string | null; object: string; detail: Record<string, any> }

async function member(d: PGlite, t: Tenant, name: string, perms: string[], orgRole = 'technician'): Promise<string> {
  const id = await createUser(d, name)
  await d.query(`update public.profiles set clinic_id = $1, role = 'worker', org_role = $3 where id = $2`, [t.clinicId, id, orgRole])
  await grant(d, t, id, perms)
  return id
}

/** As PostgREST passes a request's headers to the database. */
async function withHeader<T>(batch: string | null, fn: () => Promise<T>): Promise<T> {
  await db.query(`select set_config('request.headers', $1, false)`, [batch === null ? '' : JSON.stringify({ 'x-wivo-batch': batch })])
  try { return await fn() } finally { await db.query(`select set_config('request.headers', '', false)`) }
}

const addRate = (actor: string, stage: string, profile: string | null, workType: string | null = null, amount = 10, org = A.clinicId) =>
  rowsAs<{ id: string }>(db, { id: actor },
    `insert into public.step_rate (org_id, stage_key, work_type, profile_id, unit, amount) values ($1, $2, $3, $4, 'tooth', $5) returning id`,
    [org, stage, workType, profile, amount])

/** Entries for one rate, oldest first, as stored. */
const entriesFor = async (rateId: string) => (await db.query<Entry>(
  `select user_id, actor_name, object, detail from public.audit_log where action = 'pay_rate' and detail ->> 'rate' = $1 order by id`,
  [rateId])).rows

const count = async () => Number((await db.query<{ n: string }>(`select count(*) as n from public.audit_log where action = 'pay_rate'`)).rows[0].n)

beforeAll(async () => {
  db = await freshDb()
  A = await createTenant(db, 'Riga')
  B = await createTenant(db, 'Elsewhere')
  anna = await member(db, A, 'Anna Ozola', ['jobs.read', 'jobs.write'])
  mari = await member(db, A, 'Mari Kalnina', ['jobs.read', 'jobs.write'])
  jaan = await member(db, A, 'Jaan Berzins', ['jobs.read', 'jobs.write'])
  admin = await member(db, A, 'Ilze Admin', ['jobs.read'], 'admin')
  bookkeeper = await member(db, A, 'Liga Gramatvede', ['payroll.manage'])
}, 120_000)

describe('a single own rate', () => {
  it('an add (an older build: no header) is one entry under the person, with the step, work type, unit and amount, and no batch', async () => {
    const [r] = await addRate(A.ownerId, 'disain', anna, 'Crown', 12.5)
    const [e] = await entriesFor(r.id)
    expect(e).toMatchObject({
      user_id: A.ownerId, actor_name: 'Riga owner', object: `user:${anna}`,
      detail: { change: 'add', rate: r.id, stage: 'disain', work_type: 'Crown', unit: 'tooth', amount: 12.5 },
    })
    expect(e.detail.names).toEqual({ [anna]: 'Anna Ozola' })
    expect(e.detail.batch).toBeUndefined()
    expect(e.detail.changes).toBeUndefined()
  })

  it('a change of amount or unit is an edit, old -> new; a save that changes neither writes nothing', async () => {
    const [r] = await addRate(bookkeeper, 'freesimine', mari, null, 8)
    await rowsAs(db, { id: bookkeeper }, `update public.step_rate set amount = 9.5, unit = 'job', updated_at = now() where id = $1 returning 1`, [r.id])
    const before = await count()
    await rowsAs(db, { id: bookkeeper }, `update public.step_rate set amount = 9.5, updated_at = now() where id = $1 returning 1`, [r.id])
    expect(await count()).toBe(before)
    const es = await entriesFor(r.id)
    expect(es.map(e => e.detail.change)).toEqual(['add', 'edit'])
    expect(es[1]).toMatchObject({
      user_id: bookkeeper, object: `user:${mari}`,
      detail: { work_type: null, amount: 9.5, unit: 'job', changes: { amount: { old: 8, new: 9.5 }, unit: { old: 'tooth', new: 'job' } } },
    })
  })

  it('a removal is an entry with what the rule paid', async () => {
    const [r] = await addRate(A.ownerId, 'glasuur', jaan, 'Inlay', 4)
    await rowsAs(db, { id: A.ownerId }, `delete from public.step_rate where id = $1 returning 1`, [r.id])
    const es = await entriesFor(r.id)
    expect(es.map(e => e.detail.change)).toEqual(['add', 'remove'])
    expect(es[1]).toMatchObject({ object: `user:${jaan}`, detail: { stage: 'glasuur', work_type: 'Inlay', amount: 4, unit: 'tooth' } })
  })

  it('a cell of the clinic\'s own table is logged too, under the table', async () => {
    const [r] = await addRate(A.ownerId, 'disain', null, null, 7)
    expect(await entriesFor(r.id)).toMatchObject([{ object: 'pay_rates', detail: { change: 'add', amount: 7 } }])
  })
})

describe('a bulk add and a copy', () => {
  it('a bulk add: one entry per rule, each with the batch', async () => {
    const ids = await withHeader(`bulk:${BULK}`, async () => [
      ...(await addRate(A.ownerId, 'skaneerimine', anna)),
      ...(await addRate(A.ownerId, 'skaneerimine', mari)),
      ...(await addRate(A.ownerId, 'skaneerimine', jaan)),
    ])
    for (const { id } of ids) {
      expect(await entriesFor(id)).toMatchObject([{ detail: { change: 'add', batch: { kind: 'bulk', id: BULK } } }])
    }
    const { rows } = await db.query(`select 1 from public.audit_log where detail -> 'batch' ->> 'id' = $1`, [BULK])
    expect(rows).toHaveLength(3)
  })

  it('a copy: each rule with the batch and whom it was copied from, by name', async () => {
    const ids = await withHeader(`copy:${COPY}:${anna}`, async () => [
      ...(await addRate(A.ownerId, 'portselan', mari, 'Crown')),
      ...(await addRate(A.ownerId, 'portselan', jaan, 'Crown')),
    ])
    for (const { id } of ids) {
      const [e] = await entriesFor(id)
      expect(e.detail.batch).toEqual({ kind: 'copy', id: COPY, from: anna, from_name: 'Anna Ozola' })
    }
  })

  it('the header is only a label: a broken one, or a "from" outside the clinic, is left out; the rule is still logged', async () => {
    const [bad] = await withHeader('bulk:not-a-uuid', () => addRate(A.ownerId, 'mudel', anna))
    expect((await entriesFor(bad.id))[0].detail.batch).toBeUndefined()
    const [stranger] = await withHeader(`copy:${COPY}:${B.ownerId}`, () => addRate(A.ownerId, 'mudel', mari))
    expect((await entriesFor(stranger.id))[0].detail.batch).toEqual({ kind: 'copy', id: COPY })
  })
})

describe('what writes nothing', () => {
  it('a refused save writes no entry', async () => {
    const before = await count()
    expect(await errorAs(db, { id: anna },
      `insert into public.step_rate (org_id, stage_key, profile_id, unit, amount) values ($1, 'disain', $2, 'tooth', 99)`, [A.clinicId, anna]))
      .toMatch(/row-level security/)
    expect(await count()).toBe(before)
  })

  it('nothing done with nobody signed in (the SQL Editor), and no cascade from a deleted member', async () => {
    const before = await count()
    await db.query(`insert into public.step_rate (org_id, stage_key, profile_id, unit, amount) values ($1, 'sql', $2, 'tooth', 1)`, [A.clinicId, anna])
    expect(await count()).toBe(before)
    const leaving = await member(db, A, 'Lahkuja', ['jobs.read'])
    await addRate(A.ownerId, 'disain', leaving)
    const after = await count()
    // The owner deletes the account: its rates go with it, under that deletion's own entry.
    expect(await errorAs(db, { id: A.ownerId }, `select public.admin_delete_worker($1)`, [leaving])).toBeNull()
    expect((await db.query(`select 1 from public.step_rate where profile_id = $1`, [leaving])).rows).toEqual([])
    expect(await count()).toBe(after)
  })

  it('a clinic deleted with its rates: the deletion goes through, no entry is attempted', async () => {
    const C = await createTenant(db, 'Closing')
    await addRate(C.ownerId, 'disain', C.workerId, null, 5, C.clinicId)
    // Deleted with someone signed in (claims set, as a function the owner ran would have them).
    await db.query(`update public.profiles set clinic_id = null where clinic_id = $1`, [C.clinicId])
    await db.query(`select set_config('request.jwt.claims', $1, false)`, [JSON.stringify({ sub: C.ownerId, role: 'authenticated' })])
    try {
      await db.query(`delete from public.clinics where id = $1`, [C.clinicId])
    } finally {
      await db.query(`select set_config('request.jwt.claims', '', false)`)
    }
    expect((await db.query(`select 1 from public.step_rate where org_id = $1`, [C.clinicId])).rows).toEqual([])
  })
})

describe('who reads them', () => {
  it('the owner sees the amounts', async () => {
    const rows = await rowsAs<{ detail: Record<string, any> }>(db, { id: A.ownerId },
      `select detail from public.audit_search(p_action => 'pay_rate', p_limit => 1000)`)
    expect(rows.length).toBeGreaterThan(5)
    expect(rows.every(r => 'amount' in r.detail && !r.detail.amount_hidden)).toBe(true)
  })

  it('an admin who does not manage payroll sees who changed which step for whom, never what it pays', async () => {
    const rows = await rowsAs<{ object: string; detail: Record<string, any> }>(db, { id: admin },
      `select object, detail from public.audit_search(p_action => 'pay_rate', p_limit => 1000)`)
    expect(rows.length).toBeGreaterThan(5)
    for (const r of rows) {
      expect(r.detail.amount_hidden).toBe(true)
      expect(r.detail).not.toHaveProperty('amount')
      expect(r.detail).not.toHaveProperty('unit')
      expect(JSON.stringify(r.detail.changes ?? {})).not.toMatch(/amount|unit/)
      expect(r.detail.stage).toBeTruthy()
    }
    const edit = rows.find(r => r.detail.change === 'edit')!
    expect(edit.object).toBe(`user:${mari}`)
    // Older builds read audit_entries: the same.
    const old = await rowsAs<{ detail: Record<string, any> }>(db, { id: admin },
      `select detail from public.audit_entries(1000, 'pay_rate')`)
    expect(old.length).toBe(rows.length)
    for (const r of old) expect(r.detail).not.toHaveProperty('amount')
    // The table itself: no pay_rate row at all; the rest of the log as before.
    expect(await rowsAs(db, { id: admin }, `select 1 from public.audit_log where action = 'pay_rate'`)).toEqual([])
    expect((await rowsAs(db, { id: A.ownerId }, `select 1 from public.audit_log where action = 'pay_rate'`)).length).toBe(rows.length)
  })

  it('a technician, and a payroll manager who is not an admin, do not read the log (as before)', async () => {
    expect(await errorAs(db, { id: anna }, `select * from public.audit_search()`)).toMatch(/admin/)
    expect(await errorAs(db, { id: bookkeeper }, `select * from public.audit_search()`)).toMatch(/admin/)
    expect(await rowsAs(db, { id: bookkeeper }, `select 1 from public.audit_log`)).toEqual([])
  })

  it('another clinic sees nothing of it', async () => {
    expect(await rowsAs(db, { id: B.ownerId }, `select * from public.audit_search(p_action => 'pay_rate')`)).toEqual([])
    expect(await rowsAs(db, { id: B.ownerId }, `select 1 from public.audit_log where org_id = $1`, [A.clinicId])).toEqual([])
    // and its own rates are its own entries
    const [r] = await addRate(B.ownerId, 'disain', B.workerId, null, 3, B.clinicId)
    expect(await rowsAs(db, { id: B.ownerId }, `select object from public.audit_search(p_action => 'pay_rate')`))
      .toEqual([{ object: `user:${B.workerId}` }])
    expect(await rowsAs(db, { id: A.ownerId }, `select 1 from public.audit_search(p_action => 'pay_rate') where detail ->> 'rate' = $1`, [r.id]))
      .toEqual([])
  })

  it('nobody calls the helpers', async () => {
    expect(await errorAs(db, { id: A.ownerId }, `select public.pay_rate_batch($1)`, [A.clinicId])).toMatch(/permission denied/)
    expect(await errorAs(db, { id: A.ownerId }, `select public.audit_detail_for_reader('pay_rate', '{}')`)).toMatch(/permission denied/)
  })
})

describe('the read-only check (sql/maintenance/check-pay-rate-audit.sql)', () => {
  it('passes, changes nothing, and names no amount or person', async () => {
    const before = await count()
    const rows = (await db.query<{ check: string; ok: boolean }>(check)).rows
    expect(rows.filter(r => !r.ok)).toEqual([])
    expect(rows.length).toBeGreaterThan(9)
    expect(rows.map(r => r.check).join(' | ')).toMatch(/clinic Riga: \d+ pay rate entr\(y\/ies\) so far/)
    expect(rows.map(r => r.check).join(' | ')).not.toMatch(/Anna|Mari|Jaan/)
    expect(await count()).toBe(before)
  })
})
