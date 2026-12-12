/**
 * sql/189: the clinic's case lists (2.4.3) survive an older build's save.
 * 2.4.3 keeps every list in clinic_settings.pricing.caseCatalog (the sections
 * older builds know, plus connections, methods, designModes, machines and
 * `listed`) and the shown materials / machines in their columns. An older
 * build writes `pricing` from its own copy, without what it does not know:
 * the trigger keeps it. A key that is sent is taken as sent; the columns are
 * as sent (2.4.3 reads such a change against `listed`).
 */
import { describe, it, expect, beforeAll } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { PGlite } from '@electric-sql/pglite'
import { freshDb, createTenant, rowsAs, prepareMigration, type Tenant } from './harness'

let db: PGlite
let A: Tenant
let B: Tenant

const check = readFileSync(join(__dirname, '..', 'maintenance', 'check-case-lists-keep.sql'), 'utf8')
const MIGRATION = join(__dirname, '..', '189_case_lists_keep.sql')

/** What 2.4.3 saves: every section, and the columns as it wrote them. */
const SAVED = {
  materials: [
    { id: 'clinic:Zirkoon', manufacturer: '', product: 'Zirkoon', category: 'zirconia', methods: [] },
    { id: 'ivoclar-emax-cad', manufacturer: 'Ivoclar', product: 'IPS e.max CAD', category: 'lithium_disilicate', methods: ['milled'], archived: true },
  ],
  implantSystems: [{ id: 'straumann-blx', manufacturer: 'Straumann', line: 'BLX', platforms: ['RB', 'WB', 'NB'] }],
  tiBases: [], scanBodies: [], mapping: [],
  connections: [{ id: 'ti_base' }, { id: 'screw_crown' }, { id: 'own-locator', label: 'Locator' }, { id: 'abutment_ti', archived: true }],
  methods: [{ id: 'printed' }, { id: 'milled' }],
  designModes: [{ id: 'copy' }],
  machines: [{ id: 'machine-pro2', label: 'Pro2' }, { id: 'machine-midas', label: 'Midas', archived: true }],
  listed: { materials: ['Zirkoon'], machines: ['Pro2'] },
}
/** What 2.4.2 knows of it, and sends back with any price change. */
const OLD_KNOWS = ['materials', 'implantSystems', 'tiBases', 'scanBodies', 'mapping']
const asOldBuild = (catalog: Record<string, unknown>) => Object.fromEntries(Object.entries(catalog).filter(([k]) => OLD_KNOWS.includes(k)))

const row = async (t: Tenant = A) => (await db.query<{ pricing: Record<string, any>; materials: string[]; machines: string[] }>(
  `select pricing, materials, machines from public.clinic_settings where clinic_id = $1`, [t.clinicId])).rows[0]

async function save243(t: Tenant = A) {
  await rowsAs(db, { id: t.ownerId },
    `update public.clinic_settings set pricing = $2::jsonb, materials = $3::jsonb, machines = $4::jsonb where clinic_id = $1`,
    [t.clinicId, JSON.stringify({ designFee: 10, caseCatalog: SAVED }), JSON.stringify(['Zirkoon']), JSON.stringify(['Pro2'])])
}

beforeAll(async () => {
  db = await freshDb()
  A = await createTenant(db, 'Riga')
  B = await createTenant(db, 'Elsewhere')
  for (const t of [A, B]) {
    await db.query(`insert into public.clinic_settings (clinic_id, pricing, materials, machines) values ($1, '{"designFee": 0}'::jsonb, '["Zirkoon"]'::jsonb, '["Pro2"]'::jsonb)`, [t.clinicId])
  }
}, 120_000)

describe('an older build saving `pricing`', () => {
  it('2.4.3 saves every list as sent', async () => {
    await save243()
    const r = await row()
    expect(r.pricing.caseCatalog).toEqual(SAVED)
    expect(r.materials).toEqual(['Zirkoon'])
  })

  it('2.4.2 (a price change, its copy of the catalog) keeps the new lists and `listed`; what it knows is as it sent', async () => {
    await save243()
    const theirs = { ...asOldBuild(SAVED), implantSystems: [{ id: 'straumann-blx', manufacturer: 'Straumann', line: 'BLX', platforms: ['RB'] }] }
    await rowsAs(db, { id: A.ownerId }, `update public.clinic_settings set pricing = $2::jsonb where clinic_id = $1`,
      [A.clinicId, JSON.stringify({ designFee: 25, caseCatalog: theirs })])
    const r = await row()
    expect(r.pricing.designFee).toBe(25)
    expect(r.pricing.caseCatalog.implantSystems).toEqual(theirs.implantSystems)
    for (const k of ['connections', 'methods', 'designModes', 'machines', 'listed']) {
      expect(r.pricing.caseCatalog[k]).toEqual((SAVED as Record<string, unknown>)[k])
    }
  })

  it('a build before 2.3 (no caseCatalog at all) keeps the whole catalog', async () => {
    await save243()
    await rowsAs(db, { id: A.ownerId }, `update public.clinic_settings set pricing = '{"designFee": 30}'::jsonb where clinic_id = $1`, [A.clinicId])
    const r = await row()
    expect(r.pricing).toEqual({ designFee: 30, caseCatalog: SAVED })
  })

  it('a key that is sent is taken as sent, null included', async () => {
    await save243()
    const sent = { ...SAVED, connections: null, methods: [{ id: 'milled' }] }
    await rowsAs(db, { id: A.ownerId }, `update public.clinic_settings set pricing = $2::jsonb where clinic_id = $1`,
      [A.clinicId, JSON.stringify({ caseCatalog: sent })])
    const r = await row()
    expect(r.pricing.caseCatalog.connections).toBeNull()
    expect(r.pricing.caseCatalog.methods).toEqual([{ id: 'milled' }])
    // A caseCatalog sent as null is taken as sent too.
    await rowsAs(db, { id: A.ownerId }, `update public.clinic_settings set pricing = '{"caseCatalog": null}'::jsonb where clinic_id = $1`, [A.clinicId])
    expect((await row()).pricing).toEqual({ caseCatalog: null })
  })

  it('Settings -> Materials in an older build writes only the column: as sent, the catalog untouched', async () => {
    await save243()
    await rowsAs(db, { id: A.ownerId }, `update public.clinic_settings set materials = '["Zirkoon", "Emax"]'::jsonb where clinic_id = $1`, [A.clinicId])
    const r = await row()
    expect(r.materials).toEqual(['Zirkoon', 'Emax'])
    expect(r.pricing.caseCatalog).toEqual(SAVED)
  })

  it('a row with no catalog yet: nothing is added', async () => {
    await rowsAs(db, { id: B.ownerId }, `update public.clinic_settings set pricing = '{"designFee": 3}'::jsonb where clinic_id = $1`, [B.clinicId])
    expect((await row(B)).pricing).toEqual({ designFee: 3 })
  })
})

describe('who may change the lists: unchanged (the owner only, sql/019)', () => {
  it('a worker changes nothing; another clinic\'s owner changes nothing', async () => {
    await save243()
    await rowsAs(db, { id: A.workerId }, `update public.clinic_settings set pricing = '{"designFee": 99}'::jsonb where clinic_id = $1`, [A.clinicId])
    await rowsAs(db, { id: B.ownerId }, `update public.clinic_settings set pricing = '{"designFee": 98}'::jsonb where clinic_id = $1`, [A.clinicId])
    expect((await row()).pricing.designFee).toBe(10)
  })
})

describe('the read-only check (sql/maintenance/check-case-lists-keep.sql)', () => {
  it('is all ok after sql/189, counts the clinics 2.4.3 saved, and changes nothing', async () => {
    expect(check).not.toMatch(/\b(insert|update|delete|alter|create|drop|grant|revoke)\b/i)
    await save243()
    const rows = (await db.query<{ check: string; ok: boolean }>(check)).rows
    expect(rows).toHaveLength(5)
    expect(rows.filter(r => !r.ok)).toEqual([])
    expect(rows[4].check).toMatch(/clinics whose case lists 2\.4\.3 has saved: 1 of 2/)
  })

  it('finds a database without sql/189', async () => {
    await db.exec(`drop trigger clinic_settings_keep_case_lists on public.clinic_settings; drop function public.clinic_settings_keep_case_lists();`)
    try {
      const rows = (await db.query<{ check: string; ok: boolean }>(check)).rows
      expect(rows.filter(r => !r.ok).map(r => r.check)).toEqual([
        'the function clinic_settings_keep_case_lists() exists',
        'its trigger runs before each change to clinic_settings',
        'it keeps caseCatalog and each of its sections',
      ])
    } finally {
      await db.exec(prepareMigration(readFileSync(MIGRATION, 'utf8')))
    }
  })
})
