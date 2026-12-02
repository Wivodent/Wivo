/**
 * sql/169: Settings -> Devices. Every installation of a clinic reports itself
 * (report_device_seen); the owner and admins read the list, name and remove a
 * device; nobody else reads it, another clinic sees nothing, anon runs
 * nothing. Written at most once an hour per device unless what it reports
 * changed; a year unseen and it goes; at most 500 per clinic; an old build
 * still reports (app_version_exempt).
 */
import { describe, expect, it, beforeAll } from 'vitest'
import type { PGlite } from '@electric-sql/pglite'
import { freshDb, createTenant, rowsAs, errorAs, type Tenant } from './harness'

let db: PGlite
let T: Tenant
let other: Tenant

type Device = { id: string; kind: string; version: string; build: string; update_source: string | null; platform: string; name: string | null }
const report = (who: string, id: string, version = '2.4.1', more: Partial<{ kind: string; build: string; source: string | null; platform: string }> = {}) =>
  rowsAs<{ written: boolean }>(db, { id: who },
    `select public.report_device_seen($1, $2, $3, $4, $5, $6) as written`,
    [id, more.kind ?? 'desktop', version, more.build ?? 'dentiks', more.source === undefined ? 'github.com/Wivodent/wivo-dentiks-releases' : more.source, more.platform ?? 'win32'])
    .then(r => r[0].written)
const list = (who: string) => rowsAs<Device>(db, { id: who }, `select * from public.app_device_seen order by last_seen_at desc`)
const id = () => crypto.randomUUID()

beforeAll(async () => {
  db = await freshDb()
  T = await createTenant(db, 'Fakeville')
  other = await createTenant(db, 'Elsewhere')
  await db.query(`update public.profiles set org_role = 'admin' where id = (select id from public.profiles where clinic_id = $1 and role = 'worker')`, [other.clinicId])
}, 120_000)

describe('report_device_seen (sql/169)', () => {
  it('any member reports their installation; the owner reads it, a worker does not, another clinic does not', async () => {
    const pc = id()
    expect(await report(T.workerId, pc)).toBe(true)
    const rows = await list(T.ownerId)
    expect(rows.find(r => r.id === pc)).toMatchObject({ kind: 'desktop', version: '2.4.1', build: 'dentiks', platform: 'win32', update_source: 'github.com/Wivodent/wivo-dentiks-releases' })
    expect(await list(T.workerId)).toEqual([])
    expect((await list(other.ownerId)).some(r => r.id === pc)).toBe(false)
    expect((await list(other.workerId)).some(r => r.id === pc)).toBe(false) // an admin of another clinic
    expect(await errorAs(db, 'anon', `select public.report_device_seen($1, 'desktop', '2.4.1', 'dentiks', null, 'win32')`, [id()])).not.toBeNull()
  })

  it('two reports in an hour are one write; a new version is written at once', async () => {
    const pc = id()
    expect(await report(T.ownerId, pc)).toBe(true)
    expect(await report(T.ownerId, pc)).toBe(false)
    const { rows: [a] } = await db.query<{ last_seen_at: string }>(`select last_seen_at from public.app_device_seen where id = $1`, [pc])
    // An hour later: written again.
    await db.query(`update public.app_device_seen set last_seen_at = now() - interval '61 minutes' where id = $1`, [pc])
    expect(await report(T.ownerId, pc)).toBe(true)
    // Updated to the next version within the hour: written, so the move is seen at once.
    expect(await report(T.ownerId, pc, '2.4.2')).toBe(true)
    expect((await list(T.ownerId)).find(r => r.id === pc)!.version).toBe('2.4.2')
    expect(a.last_seen_at).toBeTruthy()
  })

  it('a phone keeps no update source; what is not well formed is refused; no second factor, nothing', async () => {
    const phone = id()
    expect(await report(T.workerId, phone, '2.4.1', { kind: 'phone', platform: 'ios', source: 'github.com/x' })).toBe(true)
    expect((await list(T.ownerId)).find(r => r.id === phone)!.update_source).toBeNull()
    for (const [v, b, s, p] of [['2.4', 'dentiks', null, 'win32'], ['2.4.1', 'Dentiks', null, 'win32'], ['2.4.1', 'dentiks', 'has space', 'win32'], ['2.4.1', 'dentiks', null, 'amiga']]) {
      expect(await errorAs(db, { id: T.workerId }, `select public.report_device_seen($1, 'desktop', $2, $3, $4, $5)`, [id(), v, b, s, p])).not.toBeNull()
    }
    expect(await errorAs(db, { id: T.workerId }, `select public.report_device_seen($1, 'tablet', '2.4.1', 'dentiks', null, 'web')`, [id()])).not.toBeNull()
    expect(await errorAs(db, { id: T.workerId, mfa: false }, `select public.report_device_seen($1, 'desktop', '2.4.1', 'dentiks', null, 'win32')`, [id()])).not.toBeNull()
  })

  it('nobody writes the table directly', async () => {
    expect(await errorAs(db, { id: T.ownerId }, `insert into public.app_device_seen (org_id, id, kind, version, build, platform) values ($1, $2, 'desktop', '2.4.1', 'dentiks', 'win32')`, [T.clinicId, id()])).not.toBeNull()
    expect(await rowsAs(db, { id: T.ownerId }, `update public.app_device_seen set version = '9.9.9' returning 1`).catch(() => [])).toEqual([])
    expect(await rowsAs(db, { id: T.ownerId }, `delete from public.app_device_seen returning 1`).catch(() => [])).toEqual([])
  })

  it('a year unseen and it goes; at most 500 per clinic', async () => {
    const old = id()
    await report(T.ownerId, old)
    await db.query(`update public.app_device_seen set last_seen_at = now() - interval '366 days' where id = $1`, [old])
    await report(T.ownerId, id())
    expect((await list(T.ownerId)).some(r => r.id === old)).toBe(false)

    const full = await createTenant(db, 'Full')
    await db.query(`insert into public.app_device_seen (org_id, id, kind, version, build, platform)
                    select $1, gen_random_uuid(), 'desktop', '2.4.1', 'dentiks', 'win32' from generate_series(1, 500)`, [full.clinicId])
    expect(await report(full.workerId, id())).toBe(false)
    const known = (await db.query<{ id: string }>(`select id from public.app_device_seen where org_id = $1 limit 1`, [full.clinicId])).rows[0].id
    await db.query(`update public.app_device_seen set last_seen_at = now() - interval '2 hours' where id = $1`, [known])
    expect(await report(full.workerId, known)).toBe(true)
  })

  it('an old build still reports: report_device_seen is exempt from the minimum version', async () => {
    const { rows } = await db.query<{ ok: boolean }>(`select 'report_device_seen' = any (public.app_version_exempt()) and 'save_push_subscription' = any (public.app_version_exempt()) as ok`)
    expect(rows[0].ok).toBe(true)
  })
})

describe('naming and removing a device (sql/169)', () => {
  it('the owner and an admin name and remove; a worker cannot; another clinic touches nothing', async () => {
    const pc = id()
    await report(T.workerId, pc)
    expect(await errorAs(db, { id: T.workerId }, `select public.set_device_name($1, 'Reception PC')`, [pc])).not.toBeNull()
    expect(await errorAs(db, { id: T.workerId }, `select public.remove_device($1)`, [pc])).not.toBeNull()

    await rowsAs(db, { id: T.ownerId }, `select public.set_device_name($1, '  Reception PC  ')`, [pc])
    expect((await list(T.ownerId)).find(r => r.id === pc)!.name).toBe('Reception PC')
    expect(await errorAs(db, { id: T.ownerId }, `select public.set_device_name($1, $2)`, [pc, 'x'.repeat(61)])).not.toBeNull()

    // An admin of another clinic: no error, and nothing changes here.
    await rowsAs(db, { id: other.workerId }, `select public.set_device_name($1, 'Mine now')`, [pc])
    await rowsAs(db, { id: other.workerId }, `select public.remove_device($1)`, [pc])
    expect((await list(T.ownerId)).find(r => r.id === pc)!.name).toBe('Reception PC')

    await rowsAs(db, { id: T.ownerId }, `select public.set_device_name($1, '')`, [pc])
    expect((await list(T.ownerId)).find(r => r.id === pc)!.name).toBeNull()
    await rowsAs(db, { id: T.ownerId }, `select public.remove_device($1)`, [pc])
    expect((await list(T.ownerId)).some(r => r.id === pc)).toBe(false)
    // Recorded in the clinic's audit log, with no name in it.
    const { rows } = await db.query<{ action: string; detail: Record<string, string> }>(
      `select action, detail from public.audit_log where org_id = $1 and object = $2 order by id`, [T.clinicId, `device:${pc}`])
    expect(rows.map(r => r.action)).toEqual(['edit', 'edit', 'delete'])
    expect(JSON.stringify(rows)).not.toContain('Reception')
  })
})
